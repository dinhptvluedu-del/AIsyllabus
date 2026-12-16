import express from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import * as dotenv from 'dotenv';
import { desc, eq } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';

import { db } from './src/db/index.ts';
import {
  activityLogs,
  aiGenerationJobs,
  aiGenerationResults,
  aiModels,
  approvalHistories,
  assessmentRubrics,
  courses,
  documentChunks,
  exportHistories,
  extractedContents,
  faculties,
  notifications,
  sourceDocuments,
  syllabusComments,
  syllabusReviews,
  syllabusSections,
  syllabusVersions,
  syllabuses,
  templateSections,
  templateVersions,
  templates,
  updateSchedules,
  users,
} from './src/db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import { buildExportFileName, computeScheduleAlertStatus, evaluateSyllabusQuality } from './src/lib/syllabus-rules.ts';
import { FIXED_SYLLABUS_SECTIONS, REFERENCE_SYLLABUS_71SEWE30034 } from './src/lib/template-schema.ts';
import { parseUploadedDocument } from './src/server/document-parser.ts';
import { runAiSyllabusSynthesis, runSectionAiAction } from './src/server/ai-engine.ts';
import { exportDocxFromTemplate, inspectDocxTemplate } from './src/server/docx-engine.ts';
import { createReferenceDocxTemplateBuffer } from './src/server/ooxml-template-builder.ts';
import { generateSyllabusPdfBuffer } from './src/server/pdf-engine.ts';
import { ensureSeeded, TEMPLATES_DIR, UPLOADS_DIR } from './src/server/seed.ts';
import type { SyllabusDocumentData, UserRoleCode } from './src/types/syllabus.ts';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '15mb' }));
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function safeJoinDir(baseDir: string, filename: string): string {
  const sanitized = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const resolved = path.resolve(baseDir, sanitized);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Đường dẫn tệp không hợp lệ.');
  }
  return resolved;
}

async function logActivity(
  req: AuthRequest,
  action: string,
  entityType: string,
  entityId: string,
  details?: Record<string, unknown>,
) {
  try {
    await db.insert(activityLogs).values({
      actorUid: req.dbUser?.uid ?? 'system',
      actorName: req.dbUser?.fullName ?? 'Hệ thống',
      actorRole: req.dbUser?.roleCode ?? 'lecturer',
      action,
      entityType,
      entityId,
      detailsJson: details ?? {},
    });
  } catch (err) {
    console.error('Failed to log activity:', err);
  }
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'unisyllabus-ai' });
});

// Lazy DB seeding middleware for API routes
app.use('/api', async (req, res, next) => {
  if (req.path === '/health') return next();
  try {
    await ensureSeeded();
    next();
  } catch (err) {
    console.error('Database initialization error:', err);
    res.status(503).json({
      error: 'Không thể kết nối cơ sở dữ liệu PostgreSQL. Vui lòng kiểm tra dịch vụ Cloud SQL.',
    });
  }
});

// Public non-sensitive reference showcase (for read-only Preview / Demo exploration)
app.get('/api/public/showcase', async (_req, res) => {
  try {
    const allSyllabuses = await db.select().from(syllabuses).orderBy(desc(syllabuses.updatedAt));
    const allTemplates = await db.select().from(templates).orderBy(desc(templates.updatedAt));
    const allTplVers = await db.select().from(templateVersions);
    const allSchedules = await db.select().from(updateSchedules);
    const allVersions = await db.select().from(syllabusVersions).orderBy(desc(syllabusVersions.createdAt));
    const allReviews = await db.select().from(syllabusReviews).orderBy(desc(syllabusReviews.createdAt));
    const allComments = await db.select().from(syllabusComments).orderBy(desc(syllabusComments.createdAt));
    const allDocs = await db
      .select({
        id: sourceDocuments.id,
        syllabusId: sourceDocuments.syllabusId,
        sourceName: sourceDocuments.sourceName,
        fileType: sourceDocuments.fileType,
        fileSize: sourceDocuments.fileSize,
        uploadedByName: sourceDocuments.uploadedByName,
        processingStatus: sourceDocuments.processingStatus,
        extractedContent: sourceDocuments.extractedContent,
        metadataJson: sourceDocuments.metadataJson,
        uploadDate: sourceDocuments.uploadDate,
      })
      .from(sourceDocuments);
    const models = await db.select().from(aiModels);
    const logs = await db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(20);
    const exportsList = await db.select().from(exportHistories).orderBy(desc(exportHistories.createdAt)).limit(20);

    res.json({
      fixedSections: FIXED_SYLLABUS_SECTIONS,
      syllabuses: allSyllabuses,
      templates: allTemplates,
      templateVersions: allTplVers,
      schedules: allSchedules,
      versions: allVersions,
      reviews: allReviews,
      comments: allComments,
      documents: allDocs,
      aiModels: models,
      activityLogs: logs,
      exportHistories: exportsList,
    });
  } catch (err) {
    console.error('Public showcase error:', err);
    res.status(500).json({ error: 'Không thể tải dữ liệu tham chiếu.' });
  }
});

// Public preview export (exports reference template or submitted preview data without DB mutation)
app.post('/api/public/export-preview', async (req, res) => {
  try {
    const { format = 'docx', syllabusData, version = 'V1.1' } = req.body as {
      format?: 'docx' | 'pdf';
      syllabusData?: SyllabusDocumentData;
      version?: string;
    };
    const data = syllabusData ?? REFERENCE_SYLLABUS_71SEWE30034;

    if (format === 'pdf') {
      const pdfBuf = await generateSyllabusPdfBuffer(data, version);
      const fileName = buildExportFileName(
        data.generalInfo.courseCode,
        data.generalInfo.courseNameEn || data.generalInfo.courseNameVi,
        data.section10.academicYear,
        version,
        'pdf',
      );
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.send(pdfBuf);
      return;
    }

    const refTplPath = safeJoinDir(TEMPLATES_DIR, 'DCCT_71SEWE30034_Template.docx');
    const tplBuf = fs.existsSync(refTplPath)
      ? fs.readFileSync(refTplPath)
      : await createReferenceDocxTemplateBuffer();
    const { buffer, validationReport } = await exportDocxFromTemplate(tplBuf, data, version);
    const fileName = buildExportFileName(
      data.generalInfo.courseCode,
      data.generalInfo.courseNameEn || data.generalInfo.courseNameVi,
      data.section10.academicYear,
      version,
      'docx',
    );
    res.json({
      fileName,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      base64: buffer.toString('base64'),
      validationReport,
    });
  } catch (err) {
    console.error('Export preview failed:', err);
    res.status(500).json({ error: 'Xuất tài liệu xem trước thất bại.' });
  }
});

// ================= AUTHENTICATED ROUTES (Firebase ID Token Verified) =================

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  res.json({ user: req.dbUser });
});

app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const allSyllabuses = await db.select().from(syllabuses).orderBy(desc(syllabuses.updatedAt));
    const allSchedules = await db.select().from(updateSchedules);
    const logs = await db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(15);
    const userNotifs = await db
      .select()
      .from(notifications)
      .orderBy(desc(notifications.createdAt))
      .limit(15);

    const today = new Date().toISOString().slice(0, 10);
    const overdueCount = allSchedules.filter(
      (s) => computeScheduleAlertStatus(s.submissionDeadline, 'Draft', today) === 'overdue',
    ).length;

    const stats = {
      total: allSyllabuses.length,
      completed: allSyllabuses.filter((s) => s.approvalStatus === 'Approved' || s.approvalStatus === 'Published').length,
      aiProcessing: allSyllabuses.filter((s) => s.approvalStatus === 'AI Processing' || s.approvalStatus === 'AI Generated').length,
      underReview: allSyllabuses.filter((s) => s.approvalStatus === 'Under Review').length,
      revisionRequired: allSyllabuses.filter((s) => s.approvalStatus === 'Revision Required').length,
      overdue: overdueCount,
    };

    res.json({
      user: req.dbUser,
      stats,
      syllabuses: allSyllabuses,
      schedules: allSchedules,
      activityLogs: logs,
      notifications: userNotifs,
    });
  } catch (err) {
    console.error('Dashboard fetch error:', err);
    res.status(500).json({ error: 'Không thể tải dữ liệu tổng quan.' });
  }
});

// Syllabuses CRUD
app.get('/api/syllabuses', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const rows = await db.select().from(syllabuses).orderBy(desc(syllabuses.updatedAt));
    res.json({ syllabuses: rows });
  } catch (err) {
    console.error('List syllabuses error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách đề cương.' });
  }
});

app.get('/api/syllabuses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'ID đề cương không hợp lệ.' });
      return;
    }
    const [syl] = await db.select().from(syllabuses).where(eq(syllabuses.id, id)).limit(1);
    if (!syl) {
      res.status(404).json({ error: 'Không tìm thấy đề cương.' });
      return;
    }
    const [sections, versions, docs, reviews, comments, histories, exportsList] = await Promise.all([
      db.select().from(syllabusSections).where(eq(syllabusSections.syllabusId, id)),
      db.select().from(syllabusVersions).where(eq(syllabusVersions.syllabusId, id)).orderBy(desc(syllabusVersions.createdAt)),
      db.select().from(sourceDocuments).where(eq(sourceDocuments.syllabusId, id)).orderBy(desc(sourceDocuments.uploadDate)),
      db.select().from(syllabusReviews).where(eq(syllabusReviews.syllabusId, id)).orderBy(desc(syllabusReviews.createdAt)),
      db.select().from(syllabusComments).where(eq(syllabusComments.syllabusId, id)).orderBy(desc(syllabusComments.createdAt)),
      db.select().from(approvalHistories).where(eq(approvalHistories.syllabusId, id)).orderBy(desc(approvalHistories.createdAt)),
      db.select().from(exportHistories).where(eq(exportHistories.syllabusId, id)).orderBy(desc(exportHistories.createdAt)),
    ]);

    res.json({ syllabus: syl, sections, versions, documents: docs, reviews, comments, approvalHistories: histories, exportHistories: exportsList });
  } catch (err) {
    console.error('Get syllabus detail error:', err);
    res.status(500).json({ error: 'Không thể tải chi tiết đề cương.' });
  }
});

app.post('/api/syllabuses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body as {
      courseCode: string;
      courseNameVi: string;
      courseNameEn?: string;
      facultyName?: string;
      departmentName?: string;
      programName?: string;
      credits?: number;
      semester?: number;
      academicYear?: string;
      templateId?: number;
      submissionDeadline?: string;
      reviewDeadline?: string;
    };

    if (!body.courseCode?.trim() || !body.courseNameVi?.trim()) {
      res.status(400).json({ error: 'Mã học phần và Tên học phần tiếng Việt là bắt buộc.' });
      return;
    }

    const baseData = structuredClone(REFERENCE_SYLLABUS_71SEWE30034);
    baseData.generalInfo.courseCode = body.courseCode.trim().toUpperCase();
    baseData.generalInfo.courseNameVi = body.courseNameVi.trim();
    baseData.generalInfo.courseNameEn = body.courseNameEn?.trim() || '';
    baseData.generalInfo.facultyName = body.facultyName?.trim() || 'KHOA CÔNG NGHỆ THÔNG TIN';
    baseData.generalInfo.programName = body.programName?.trim() || 'Kỹ thuật phần mềm';
    baseData.section1.credits = Number(body.credits) || 3;
    baseData.section1.semester = `Học kỳ ${body.semester || 1} (Năm học ${body.academicYear || '2026-2027'})`;
    baseData.section10.academicYear = body.academicYear || '2026-2027';
    baseData.section10.compileDate = new Date().toISOString().slice(0, 10);
    baseData.section10.lastUpdatedDate = new Date().toISOString().slice(0, 10);
    baseData.section10.revisionCount = 1;
    baseData.section10.authorName = req.dbUser?.fullName || 'Giảng viên';

    // Reset section metadata to allow fresh AI extraction
    baseData.section2 = { objectives: [], celos: [], ploMatrix: [] };
    baseData.section3 = { briefDescription: '' };
    baseData.section8 = { theoryPlan: [], practicePlan: [] };
    for (const s of FIXED_SYLLABUS_SECTIONS) {
      if (s.key !== 'general_info' && s.key !== 'section1' && s.key !== 'section10') {
        baseData.sectionMeta[s.key] = { sourceOrigin: 'missing', confirmed: false, aiConfidence: 0 };
      }
    }

    const quality = evaluateSyllabusQuality(baseData);
    const syllabusCode = `SYL-${baseData.generalInfo.courseCode}-${Date.now().toString().slice(-4)}`;

    const [created] = await db
      .insert(syllabuses)
      .values({
        syllabusCode,
        courseCode: baseData.generalInfo.courseCode,
        courseNameVi: baseData.generalInfo.courseNameVi,
        courseNameEn: baseData.generalInfo.courseNameEn,
        facultyName: body.facultyName?.trim() || 'Khoa Công nghệ Thông tin',
        departmentName: body.departmentName?.trim() || 'Bộ môn Kỹ thuật Phần mềm',
        lecturerUid: req.dbUser!.uid,
        lecturerName: req.dbUser!.fullName,
        academicYear: body.academicYear || '2026-2027',
        semester: Number(body.semester) || 1,
        templateId: body.templateId || null,
        templateVersion: '1.0',
        currentVersion: '1.0',
        approvalStatus: 'Draft',
        qualityScore: quality.overallScore,
        syllabusDataJson: baseData,
        submissionDeadline: body.submissionDeadline || '2026-12-30',
        reviewDeadline: body.reviewDeadline || '2027-01-10',
        nextReviewDate: '2027-09-01',
      })
      .returning();

    await db.insert(syllabusSections).values(
      FIXED_SYLLABUS_SECTIONS.map((s, idx) => ({
        syllabusId: created.id,
        sectionKey: s.key,
        sectionTitle: s.number === '0' ? s.title : `${s.number}. ${s.title}`,
        sectionOrder: idx + 1,
        status: quality.sectionStatusMap[s.key] ?? 'missing',
        sourceOrigin: baseData.sectionMeta[s.key]?.sourceOrigin ?? 'missing',
        contentJson: (baseData as unknown as Record<string, unknown>)[s.key] ?? {},
        updatedByUid: req.dbUser!.uid,
      })),
    );

    await db.insert(syllabusVersions).values({
      syllabusId: created.id,
      versionNumber: 'V1.0',
      changeSummary: 'Khởi tạo đề cương mới.',
      snapshotJson: baseData,
      createdByUid: req.dbUser!.uid,
      createdByName: req.dbUser!.fullName,
    });

    await db.insert(updateSchedules).values({
      syllabusId: created.id,
      academicYear: created.academicYear,
      semester: created.semester,
      startDate: new Date().toISOString().slice(0, 10),
      submissionDeadline: created.submissionDeadline,
      reviewDeadline: created.reviewDeadline,
      nextReviewDate: created.nextReviewDate,
      alertStatus: 'on_track',
    });

    await logActivity(req, 'CREATE_SYLLABUS', 'syllabus', String(created.id), {
      courseCode: created.courseCode,
    });

    res.status(201).json({ syllabus: created });
  } catch (err) {
    console.error('Create syllabus error:', err);
    res.status(500).json({ error: 'Không thể tạo đề cương mới.' });
  }
});

app.put('/api/syllabuses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { syllabusData, changeSummary, createNewVersion } = req.body as {
      syllabusData: SyllabusDocumentData;
      changeSummary?: string;
      createNewVersion?: boolean;
    };

    const [existing] = await db.select().from(syllabuses).where(eq(syllabuses.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy đề cương.' });
      return;
    }

    // RBAC ownership check: lecturers can only edit their assigned syllabus unless admin/faculty_admin
    if (
      req.dbUser?.roleCode === 'lecturer' &&
      existing.lecturerUid !== req.dbUser.uid &&
      existing.lecturerUid !== 'seed-admin-dinh'
    ) {
      res.status(403).json({ error: 'Bạn chỉ được chỉnh sửa đề cương được phân công.' });
      return;
    }

    const quality = evaluateSyllabusQuality(syllabusData);
    let nextVer = existing.currentVersion;
    if (createNewVersion) {
      const parts = existing.currentVersion.replace(/^V/i, '').split('.');
      const minor = Number(parts[1] || 0) + 1;
      nextVer = `${parts[0] || 1}.${minor}`;
      syllabusData.section10.revisionCount = (syllabusData.section10.revisionCount || 1) + 1;
    }
    syllabusData.section10.lastUpdatedDate = new Date().toISOString().slice(0, 10);

    const [updated] = await db
      .update(syllabuses)
      .set({
        courseCode: syllabusData.generalInfo.courseCode,
        courseNameVi: syllabusData.generalInfo.courseNameVi,
        courseNameEn: syllabusData.generalInfo.courseNameEn,
        currentVersion: nextVer,
        qualityScore: quality.overallScore,
        syllabusDataJson: syllabusData,
        updatedAt: new Date(),
      })
      .where(eq(syllabuses.id, id))
      .returning();

    if (createNewVersion) {
      await db.insert(syllabusVersions).values({
        syllabusId: id,
        versionNumber: `V${nextVer}`,
        changeSummary: changeSummary || 'Cập nhật nội dung đề cương',
        snapshotJson: syllabusData,
        createdByUid: req.dbUser!.uid,
        createdByName: req.dbUser!.fullName,
      });
    }

    // Sync rubrics table
    await db.delete(assessmentRubrics).where(eq(assessmentRubrics.syllabusId, id));
    if (syllabusData.appendix3b.rubrics.length > 0) {
      await db.insert(assessmentRubrics).values(
        syllabusData.appendix3b.rubrics.map((r, idx) => ({
          syllabusId: id,
          rubricName: r.rubricName,
          assessmentMethod: r.assessmentMethod,
          celoCodes: r.celoCodes,
          criteriaJson: r.criteria,
          displayOrder: idx + 1,
        })),
      );
    }

    await logActivity(req, 'UPDATE_SYLLABUS', 'syllabus', String(id), { version: nextVer });
    res.json({ syllabus: updated, quality });
  } catch (err) {
    console.error('Update syllabus error:', err);
    res.status(500).json({ error: 'Không thể lưu thay đổi đề cương.' });
  }
});

app.post('/api/syllabuses/:id/clone', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [src] = await db.select().from(syllabuses).where(eq(syllabuses.id, id)).limit(1);
    if (!src) {
      res.status(404).json({ error: 'Không tìm thấy đề cương nguồn.' });
      return;
    }

    const clonedData = structuredClone(src.syllabusDataJson as SyllabusDocumentData);
    clonedData.section10.compileDate = new Date().toISOString().slice(0, 10);
    clonedData.section10.lastUpdatedDate = new Date().toISOString().slice(0, 10);
    clonedData.section10.revisionCount = 1;
    clonedData.section10.revisionSummary = `Sao chép từ ${src.syllabusCode} (${src.currentVersion})`;

    const [created] = await db
      .insert(syllabuses)
      .values({
        syllabusCode: `${src.syllabusCode}-COPY-${Date.now().toString().slice(-3)}`,
        courseId: src.courseId,
        courseCode: src.courseCode,
        courseNameVi: `${src.courseNameVi} (Bản sao)`,
        courseNameEn: src.courseNameEn,
        facultyId: src.facultyId,
        facultyName: src.facultyName,
        departmentId: src.departmentId,
        departmentName: src.departmentName,
        lecturerUid: req.dbUser!.uid,
        lecturerName: req.dbUser!.fullName,
        academicYear: src.academicYear,
        semester: src.semester,
        templateId: src.templateId,
        templateVersion: src.templateVersion,
        currentVersion: '1.0',
        approvalStatus: 'Draft',
        qualityScore: src.qualityScore,
        syllabusDataJson: clonedData,
        submissionDeadline: src.submissionDeadline,
        reviewDeadline: src.reviewDeadline,
        nextReviewDate: src.nextReviewDate,
      })
      .returning();

    await db.insert(syllabusVersions).values({
      syllabusId: created.id,
      versionNumber: 'V1.0',
      changeSummary: clonedData.section10.revisionSummary,
      snapshotJson: clonedData,
      createdByUid: req.dbUser!.uid,
      createdByName: req.dbUser!.fullName,
    });

    await logActivity(req, 'CLONE_SYLLABUS', 'syllabus', String(created.id), { fromId: id });
    res.status(201).json({ syllabus: created });
  } catch (err) {
    console.error('Clone syllabus error:', err);
    res.status(500).json({ error: 'Không thể sao chép đề cương.' });
  }
});

app.delete(
  '/api/syllabuses/:id',
  requireAuth,
  requireRole(['system_admin', 'faculty_admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(syllabuses).where(eq(syllabuses.id, id));
      await logActivity(req, 'DELETE_SYLLABUS', 'syllabus', String(id));
      res.json({ deleted: true });
    } catch (err) {
      console.error('Delete syllabus error:', err);
      res.status(500).json({ error: 'Không thể xóa đề cương.' });
    }
  },
);

// Restore version
app.post('/api/syllabuses/:id/versions/restore', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { versionId } = req.body as { versionId: number };
    const [ver] = await db
      .select()
      .from(syllabusVersions)
      .where(eq(syllabusVersions.id, Number(versionId)))
      .limit(1);
    if (!ver || ver.syllabusId !== id) {
      res.status(404).json({ error: 'Không tìm thấy phiên bản cần khôi phục.' });
      return;
    }

    const restoredData = ver.snapshotJson as SyllabusDocumentData;
    const quality = evaluateSyllabusQuality(restoredData);

    const [updated] = await db
      .update(syllabuses)
      .set({
        syllabusDataJson: restoredData,
        qualityScore: quality.overallScore,
        updatedAt: new Date(),
      })
      .where(eq(syllabuses.id, id))
      .returning();

    await logActivity(req, 'RESTORE_VERSION', 'syllabus', String(id), { versionNumber: ver.versionNumber });
    res.json({ syllabus: updated });
  } catch (err) {
    console.error('Restore version error:', err);
    res.status(500).json({ error: 'Không thể khôi phục phiên bản.' });
  }
});

// Source Documents upload & parsing (Module 3)
app.post('/api/syllabuses/:id/documents', requireAuth, upload.array('files', 10), async (req: AuthRequest, res) => {
  try {
    const syllabusId = Number(req.params.id);
    const files = (req.files as Express.Multer.File[]) ?? [];
    const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim() : '';
    const sourceName = typeof req.body?.sourceName === 'string' ? req.body.sourceName.trim() : 'Văn bản nhập trực tiếp.txt';

    const createdDocs = [];

    for (const file of files) {
      const storedName = `${syllabusId}_${Date.now()}_${file.originalname}`;
      const storagePath = safeJoinDir(UPLOADS_DIR, storedName);
      fs.writeFileSync(storagePath, file.buffer);

      const parsed = await parseUploadedDocument(file.buffer, file.originalname, file.mimetype);
      const [docRow] = await db
        .insert(sourceDocuments)
        .values({
          syllabusId,
          sourceName: file.originalname,
          fileType: parsed.fileType,
          fileSize: file.size,
          storagePath,
          uploadedByUid: req.dbUser!.uid,
          uploadedByName: req.dbUser!.fullName,
          processingStatus: 'indexed',
          extractedContent: parsed.extractedText,
          metadataJson: parsed.metadata,
        })
        .returning();

      if (parsed.chunks.length > 0) {
        await db.insert(documentChunks).values(
          parsed.chunks.map((c) => ({
            sourceDocumentId: docRow.id,
            syllabusId,
            chunkIndex: c.chunkIndex,
            sectionHint: c.sectionHint,
            content: c.content,
            pageOrParagraph: c.pageOrParagraph,
            tokenCount: c.tokenCount,
          })),
        );
      }

      createdDocs.push(docRow);
    }

    if (rawText) {
      const parsed = await parseUploadedDocument(Buffer.from(rawText, 'utf8'), sourceName, 'text/plain');
      const [docRow] = await db
        .insert(sourceDocuments)
        .values({
          syllabusId,
          sourceName,
          fileType: 'text',
          fileSize: Buffer.byteLength(rawText, 'utf8'),
          uploadedByUid: req.dbUser!.uid,
          uploadedByName: req.dbUser!.fullName,
          processingStatus: 'indexed',
          extractedContent: parsed.extractedText,
          metadataJson: { manualInput: true },
        })
        .returning();

      if (parsed.chunks.length > 0) {
        await db.insert(documentChunks).values(
          parsed.chunks.map((c) => ({
            sourceDocumentId: docRow.id,
            syllabusId,
            chunkIndex: c.chunkIndex,
            sectionHint: c.sectionHint,
            content: c.content,
            pageOrParagraph: c.pageOrParagraph,
            tokenCount: c.tokenCount,
          })),
        );
      }
      createdDocs.push(docRow);
    }

    await logActivity(req, 'UPLOAD_SOURCE_DOCUMENTS', 'syllabus', String(syllabusId), {
      count: createdDocs.length,
    });

    res.status(201).json({ documents: createdDocs });
  } catch (err) {
    console.error('Upload source document error:', err);
    res.status(500).json({ error: 'Không thể đọc và phân tích tài liệu nguồn.' });
  }
});

app.delete('/api/documents/:docId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const docId = Number(req.params.docId);
    const [docRow] = await db.select().from(sourceDocuments).where(eq(sourceDocuments.id, docId)).limit(1);
    if (docRow?.storagePath && fs.existsSync(docRow.storagePath)) {
      fs.unlinkSync(docRow.storagePath);
    }
    await db.delete(sourceDocuments).where(eq(sourceDocuments.id, docId));
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete document error:', err);
    res.status(500).json({ error: 'Không thể xóa tài liệu nguồn.' });
  }
});

// Module 4: AI Engine - Full Syllabus Synthesis
app.post('/api/syllabuses/:id/ai-generate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const syllabusId = Number(req.params.id);
    const { modelName = 'gemini-4-hydrogen', generationMode = 'extract_and_suggest' } = req.body as {
      modelName?: string;
      generationMode?: 'strict_extract' | 'extract_and_suggest';
    };

    const [syl] = await db.select().from(syllabuses).where(eq(syllabuses.id, syllabusId)).limit(1);
    if (!syl) {
      res.status(404).json({ error: 'Không tìm thấy đề cương.' });
      return;
    }

    const docs = await db.select().from(sourceDocuments).where(eq(sourceDocuments.syllabusId, syllabusId));

    const [job] = await db
      .insert(aiGenerationJobs)
      .values({
        syllabusId,
        modelName,
        generationMode,
        currentStep: 'Reading Documents',
        progressPercent: 15,
        status: 'running',
        createdByUid: req.dbUser!.uid,
      })
      .returning();

    const sourceTexts = docs.map((d) => {
      let pdfBase64: string | undefined;
      if (d.fileType === 'pdf' && d.storagePath && fs.existsSync(d.storagePath)) {
        pdfBase64 = fs.readFileSync(d.storagePath).toString('base64');
      }
      return {
        sourceName: d.sourceName,
        fileType: d.fileType,
        content: d.extractedContent,
        pdfBase64,
      };
    });

    try {
      const result = await runAiSyllabusSynthesis({
        baseSyllabus: syl.syllabusDataJson as SyllabusDocumentData,
        sourceTexts,
        modelName,
        generationMode,
      });

      const quality = evaluateSyllabusQuality(result.updatedData);

      await db
        .update(syllabuses)
        .set({
          syllabusDataJson: result.updatedData,
          approvalStatus: 'AI Generated',
          qualityScore: quality.overallScore,
          updatedAt: new Date(),
        })
        .where(eq(syllabuses.id, syllabusId));

      await db
        .update(aiGenerationJobs)
        .set({
          currentStep: 'Completed',
          progressPercent: 100,
          status: 'completed',
          completedAt: new Date(),
        })
        .where(eq(aiGenerationJobs.id, job.id));

      await db.insert(aiGenerationResults).values({
        jobId: job.id,
        syllabusId,
        sectionKey: 'all',
        modelUsed: modelName,
        promptType: generationMode,
        generatedJson: result.updatedData,
        sourceCitationsJson: result.extractionSummary.citations,
        missingFlagsJson: result.extractionSummary.missingSections,
        consistencyNotesJson: quality,
      });

      for (const c of result.extractionSummary.citations) {
        if (docs[0]) {
          await db.insert(extractedContents).values({
            sourceDocumentId: docs[0].id,
            syllabusId,
            targetSectionKey: c.sectionKey,
            extractedJson: { origin: c.origin },
            confidence: c.origin === 'extracted' ? 0.94 : 0.8,
            citationLocation: c.citation,
          });
        }
      }

      await logActivity(req, 'AI_GENERATE_SYLLABUS', 'syllabus', String(syllabusId), {
        modelName,
        qualityScore: quality.overallScore,
      });

      res.json({
        jobId: job.id,
        syllabusData: result.updatedData,
        extractionSummary: result.extractionSummary,
        quality,
      });
    } catch (aiErr: unknown) {
      const errMsg = aiErr instanceof Error ? aiErr.message : 'Lỗi xử lý mô hình AI';
      await db
        .update(aiGenerationJobs)
        .set({ status: 'failed', errorMessage: errMsg })
        .where(eq(aiGenerationJobs.id, job.id));
      res.status(502).json({ error: errMsg });
    }
  } catch (err) {
    console.error('AI generate endpoint error:', err);
    res.status(500).json({ error: 'Không thể khởi chạy tiến trình biên soạn AI.' });
  }
});

// Section-level AI Assistant
app.post('/api/syllabuses/:id/ai-assist', requireAuth, async (req: AuthRequest, res) => {
  try {
    const syllabusId = Number(req.params.id);
    const { sectionKey, action, syllabusData, modelName } = req.body as {
      sectionKey: string;
      action: 'generate' | 'rewrite' | 'expand' | 'summarize' | 'check_consistency';
      syllabusData?: SyllabusDocumentData;
      modelName?: string;
    };

    const [syl] = await db.select().from(syllabuses).where(eq(syllabuses.id, syllabusId)).limit(1);
    if (!syl) {
      res.status(404).json({ error: 'Không tìm thấy đề cương.' });
      return;
    }

    const docs = await db.select().from(sourceDocuments).where(eq(sourceDocuments.syllabusId, syllabusId));
    const sourceContext = docs.map((d) => `[${d.sourceName}]\n${d.extractedContent}`).join('\n\n');

    const result = await runSectionAiAction({
      syllabus: syllabusData ?? (syl.syllabusDataJson as SyllabusDocumentData),
      sectionKey,
      action,
      sourceContext,
      modelName,
    });

    res.json(result);
  } catch (err: unknown) {
    console.error('AI section assist error:', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Không thể gọi trợ lý AI cho mục này.',
    });
  }
});

// Module 7: AI Quality Review
app.post('/api/syllabuses/:id/ai-review', requireAuth, async (req: AuthRequest, res) => {
  try {
    const syllabusId = Number(req.params.id);
    const [syl] = await db.select().from(syllabuses).where(eq(syllabuses.id, syllabusId)).limit(1);
    if (!syl) {
      res.status(404).json({ error: 'Không tìm thấy đề cương.' });
      return;
    }

    const report = evaluateSyllabusQuality(syl.syllabusDataJson as SyllabusDocumentData);

    const [review] = await db
      .insert(syllabusReviews)
      .values({
        syllabusId,
        reviewerUid: req.dbUser!.uid,
        reviewerName: `${req.dbUser!.fullName} (AI QA)`,
        decision: 'pending',
        overallScore: report.overallScore,
        completenessScore: report.completenessScore,
        consistencyScore: report.consistencyScore,
        formattingScore: report.formattingScore,
        aiReviewJson: report,
        summaryNote: report.suggestions[0] || 'Đã hoàn tất kiểm tra chất lượng tự động.',
      })
      .returning();

    await db
      .update(syllabuses)
      .set({ qualityScore: report.overallScore, updatedAt: new Date() })
      .where(eq(syllabuses.id, syllabusId));

    res.json({ review, report });
  } catch (err) {
    console.error('AI review error:', err);
    res.status(500).json({ error: 'Không thể chạy kiểm tra chất lượng đề cương.' });
  }
});

// Submit for Review & Approval Workflow
app.post('/api/syllabuses/:id/submit-review', requireAuth, async (req: AuthRequest, res) => {
  try {
    const syllabusId = Number(req.params.id);
    const { note = '' } = req.body as { note?: string };
    const [syl] = await db.select().from(syllabuses).where(eq(syllabuses.id, syllabusId)).limit(1);
    if (!syl) {
      res.status(404).json({ error: 'Không tìm thấy đề cương.' });
      return;
    }

    const [updated] = await db
      .update(syllabuses)
      .set({ approvalStatus: 'Under Review', updatedAt: new Date() })
      .where(eq(syllabuses.id, syllabusId))
      .returning();

    await db.insert(approvalHistories).values({
      syllabusId,
      versionNumber: `V${syl.currentVersion}`,
      fromStatus: syl.approvalStatus,
      toStatus: 'Under Review',
      actorUid: req.dbUser!.uid,
      actorName: req.dbUser!.fullName,
      actorRole: req.dbUser!.roleCode,
      note: note || 'Gửi đề cương để Hội đồng Khoa kiểm duyệt.',
    });

    await logActivity(req, 'SUBMIT_REVIEW', 'syllabus', String(syllabusId));
    res.json({ syllabus: updated });
  } catch (err) {
    console.error('Submit review error:', err);
    res.status(500).json({ error: 'Không thể gửi đề cương phê duyệt.' });
  }
});

app.post(
  '/api/syllabuses/:id/approve-reject',
  requireAuth,
  requireRole(['system_admin', 'faculty_admin', 'reviewer']),
  async (req: AuthRequest, res) => {
    try {
      const syllabusId = Number(req.params.id);
      const { decision, note = '' } = req.body as {
        decision: 'approved' | 'published' | 'revision_required' | 'rejected';
        note?: string;
      };

      const [syl] = await db.select().from(syllabuses).where(eq(syllabuses.id, syllabusId)).limit(1);
      if (!syl) {
        res.status(404).json({ error: 'Không tìm thấy đề cương.' });
        return;
      }

      const statusMap: Record<string, string> = {
        approved: 'Approved',
        published: 'Published',
        revision_required: 'Revision Required',
        rejected: 'Draft',
      };
      const nextStatus = statusMap[decision] || 'Under Review';

      const [updated] = await db
        .update(syllabuses)
        .set({
          approvalStatus: nextStatus,
          lastReviewedAt: new Date(),
          lastApprovedAt: decision === 'approved' || decision === 'published' ? new Date() : syl.lastApprovedAt,
          publicationDate: decision === 'published' ? new Date() : syl.publicationDate,
          updatedAt: new Date(),
        })
        .where(eq(syllabuses.id, syllabusId))
        .returning();

      await db.insert(syllabusReviews).values({
        syllabusId,
        reviewerUid: req.dbUser!.uid,
        reviewerName: req.dbUser!.fullName,
        decision: decision === 'published' ? 'approved' : decision,
        overallScore: syl.qualityScore,
        completenessScore: syl.qualityScore,
        consistencyScore: syl.qualityScore,
        formattingScore: 98,
        summaryNote: note,
        reviewedAt: new Date(),
      });

      await db.insert(approvalHistories).values({
        syllabusId,
        versionNumber: `V${syl.currentVersion}`,
        fromStatus: syl.approvalStatus,
        toStatus: nextStatus,
        actorUid: req.dbUser!.uid,
        actorName: req.dbUser!.fullName,
        actorRole: req.dbUser!.roleCode,
        note,
      });

      await db.insert(notifications).values({
        recipientUid: syl.lecturerUid,
        syllabusId,
        title: `Kết quả kiểm duyệt ${syl.courseCode}: ${nextStatus}`,
        message: note || `Đề cương đã chuyển sang trạng thái ${nextStatus}.`,
        type: 'approval',
      });

      await logActivity(req, `REVIEW_${decision.toUpperCase()}`, 'syllabus', String(syllabusId), { note });
      res.json({ syllabus: updated });
    } catch (err) {
      console.error('Approve/reject error:', err);
      res.status(500).json({ error: 'Không thể cập nhật quyết định phê duyệt.' });
    }
  },
);

app.post('/api/syllabuses/:id/comments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const syllabusId = Number(req.params.id);
    const { sectionKey = 'general', commentText } = req.body as {
      sectionKey?: string;
      commentText: string;
    };
    if (!commentText?.trim()) {
      res.status(400).json({ error: 'Nội dung nhận xét không được để trống.' });
      return;
    }

    const [created] = await db
      .insert(syllabusComments)
      .values({
        syllabusId,
        sectionKey,
        authorUid: req.dbUser!.uid,
        authorName: req.dbUser!.fullName,
        authorRole: req.dbUser!.roleCode,
        commentText: commentText.trim(),
      })
      .returning();

    res.status(201).json({ comment: created });
  } catch (err) {
    console.error('Add comment error:', err);
    res.status(500).json({ error: 'Không thể lưu nhận xét.' });
  }
});

// Module 8 & 9: High-Fidelity DOCX & PDF Export
app.post('/api/syllabuses/:id/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const syllabusId = Number(req.params.id);
    const { format = 'docx', versionNumber } = req.body as {
      format?: 'docx' | 'pdf' | 'both';
      versionNumber?: string;
    };

    const [syl] = await db.select().from(syllabuses).where(eq(syllabuses.id, syllabusId)).limit(1);
    if (!syl) {
      res.status(404).json({ error: 'Không tìm thấy đề cương.' });
      return;
    }

    let dataToExport = syl.syllabusDataJson as SyllabusDocumentData;
    const targetVersion = versionNumber || `V${syl.currentVersion}`;
    if (versionNumber) {
      const vers = await db.select().from(syllabusVersions).where(eq(syllabusVersions.syllabusId, syllabusId));
      const matched = vers.find((v) => v.versionNumber === versionNumber);
      if (matched) {
        dataToExport = matched.snapshotJson as SyllabusDocumentData;
      }
    }

    // Load original DOCX template from template_versions
    let tplBuffer: Buffer | null = null;
    let customMapping: Record<string, string> | undefined;
    if (syl.templateId) {
      const tVers = await db
        .select()
        .from(templateVersions)
        .where(eq(templateVersions.templateId, syl.templateId))
        .orderBy(desc(templateVersions.createdAt));
      if (tVers[0]) {
        customMapping = tVers[0].fieldMappingJson as Record<string, string>;
        if (fs.existsSync(tVers[0].docxStoragePath)) {
          tplBuffer = fs.readFileSync(tVers[0].docxStoragePath);
        }
      }
    }
    if (!tplBuffer) {
      const fallbackPath = safeJoinDir(TEMPLATES_DIR, 'DCCT_71SEWE30034_Template.docx');
      tplBuffer = fs.existsSync(fallbackPath)
        ? fs.readFileSync(fallbackPath)
        : await createReferenceDocxTemplateBuffer();
    }

    const docxResult = await exportDocxFromTemplate(tplBuffer, dataToExport, targetVersion, customMapping);
    const docxFileName = buildExportFileName(
      dataToExport.generalInfo.courseCode,
      dataToExport.generalInfo.courseNameEn || dataToExport.generalInfo.courseNameVi,
      dataToExport.section10.academicYear,
      targetVersion,
      'docx',
    );
    const pdfFileName = buildExportFileName(
      dataToExport.generalInfo.courseCode,
      dataToExport.generalInfo.courseNameEn || dataToExport.generalInfo.courseNameVi,
      dataToExport.section10.academicYear,
      targetVersion,
      'pdf',
    );

    const pdfBuffer = format === 'pdf' || format === 'both' ? await generateSyllabusPdfBuffer(dataToExport, targetVersion) : null;

    const [history] = await db
      .insert(exportHistories)
      .values({
        syllabusId,
        versionNumber: targetVersion,
        format,
        fileName: format === 'pdf' ? pdfFileName : docxFileName,
        validationReportJson: docxResult.validationReport,
        exportedByUid: req.dbUser!.uid,
        exportedByName: req.dbUser!.fullName,
      })
      .returning();

    await logActivity(req, 'EXPORT_DOCUMENT', 'syllabus', String(syllabusId), { format, version: targetVersion });

    res.json({
      history,
      validationReport: docxResult.validationReport,
      docx:
        format === 'docx' || format === 'both'
          ? {
              fileName: docxFileName,
              mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              base64: docxResult.buffer.toString('base64'),
            }
          : undefined,
      pdf: pdfBuffer
        ? {
            fileName: pdfFileName,
            mimeType: 'application/pdf',
            base64: pdfBuffer.toString('base64'),
          }
        : undefined,
    });
  } catch (err) {
    console.error('Export syllabus error:', err);
    res.status(500).json({ error: 'Không thể xuất tài liệu DOCX/PDF.' });
  }
});

// Module 2: Template Management & Upload
app.get('/api/templates', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const tpls = await db.select().from(templates).orderBy(desc(templates.updatedAt));
    const vers = await db.select().from(templateVersions).orderBy(desc(templateVersions.createdAt));
    res.json({ templates: tpls, templateVersions: vers });
  } catch (err) {
    console.error('List templates error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách biểu mẫu.' });
  }
});

app.post(
  '/api/templates/upload',
  requireAuth,
  requireRole(['system_admin', 'faculty_admin']),
  upload.single('file'),
  async (req: AuthRequest, res) => {
    try {
      const file = req.file;
      const { name, universityName = 'TRƯỜNG ĐẠI HỌC VĂN LANG', version = '1.0' } = req.body as {
        name?: string;
        universityName?: string;
        version?: string;
      };

      if (!file) {
        res.status(400).json({ error: 'Vui lòng chọn file template .docx.' });
        return;
      }

      const inspected = await inspectDocxTemplate(file.buffer);
      const storedName = `tpl_${Date.now()}_${file.originalname}`;
      const storagePath = safeJoinDir(TEMPLATES_DIR, storedName);
      fs.writeFileSync(storagePath, file.buffer);

      const templateCode = `TPL-${Date.now().toString().slice(-6)}`;
      const [created] = await db
        .insert(templates)
        .values({
          templateCode,
          name: name?.trim() || file.originalname.replace(/\.docx$/i, ''),
          universityName,
          fileName: file.originalname,
          currentVersion: version,
          effectiveDate: new Date().toISOString().slice(0, 10),
          status: 'active',
          isDefault: false,
        })
        .returning();

      const [ver] = await db
        .insert(templateVersions)
        .values({
          templateId: created.id,
          version,
          effectiveDate: new Date().toISOString().slice(0, 10),
          status: 'active',
          docxStoragePath: storagePath,
          sectionSchemaJson: FIXED_SYLLABUS_SECTIONS,
          fieldMappingJson: Object.fromEntries(inspected.detectedPlaceholders.map((p) => [p, p])),
          validationRulesJson: { inspected },
        })
        .returning();

      await db.insert(templateSections).values(
        FIXED_SYLLABUS_SECTIONS.map((s, idx) => ({
          templateVersionId: ver.id,
          sectionKey: s.key,
          sectionNumber: s.number,
          title: s.title,
          displayOrder: idx + 1,
          isRequired: s.isRequired,
          sectionType: s.sectionType,
          placeholdersJson: s.placeholders,
        })),
      );

      await logActivity(req, 'UPLOAD_TEMPLATE', 'template', String(created.id), { fileName: file.originalname });
      res.status(201).json({ template: created, templateVersion: ver, inspected });
    } catch (err) {
      console.error('Upload template error:', err);
      res.status(500).json({ error: 'Không thể phân tích và lưu biểu mẫu Word.' });
    }
  },
);

app.put(
  '/api/templates/:id/mapping',
  requireAuth,
  requireRole(['system_admin', 'faculty_admin']),
  async (req: AuthRequest, res) => {
    try {
      const templateId = Number(req.params.id);
      const { fieldMapping } = req.body as { fieldMapping: Record<string, string> };
      const vers = await db
        .select()
        .from(templateVersions)
        .where(eq(templateVersions.templateId, templateId))
        .orderBy(desc(templateVersions.createdAt));

      if (!vers[0]) {
        res.status(404).json({ error: 'Không tìm thấy phiên bản biểu mẫu.' });
        return;
      }

      const [updated] = await db
        .update(templateVersions)
        .set({ fieldMappingJson: fieldMapping })
        .where(eq(templateVersions.id, vers[0].id))
        .returning();

      res.json({ templateVersion: updated });
    } catch (err) {
      console.error('Update mapping error:', err);
      res.status(500).json({ error: 'Không thể lưu cấu hình ánh xạ biểu mẫu.' });
    }
  },
);

// Module 1: User Management (RBAC)
app.get('/api/users', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const allUsers = await db.select().from(users).orderBy(desc(users.createdAt));
    const allFaculties = await db.select().from(faculties);
    res.json({ users: allUsers, faculties: allFaculties });
  } catch (err) {
    console.error('List users error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách tài khoản.' });
  }
});

app.put(
  '/api/users/:id/role',
  requireAuth,
  requireRole(['system_admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { roleCode, status } = req.body as { roleCode?: UserRoleCode; status?: string };
      const [updated] = await db
        .update(users)
        .set({
          ...(roleCode ? { roleCode } : {}),
          ...(status ? { status } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, id))
        .returning();

      await logActivity(req, 'UPDATE_USER_ROLE', 'user', String(id), { roleCode, status });
      res.json({ user: updated });
    } catch (err) {
      console.error('Update user role error:', err);
      res.status(500).json({ error: 'Không thể cập nhật vai trò tài khoản.' });
    }
  },
);

// Module 6: Update Schedules & Notifications
app.get('/api/schedules', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const rows = await db.select().from(updateSchedules).orderBy(desc(updateSchedules.updatedAt));
    res.json({ schedules: rows });
  } catch (err) {
    console.error('Schedules fetch error:', err);
    res.status(500).json({ error: 'Không thể tải lịch cập nhật.' });
  }
});

app.put(
  '/api/schedules/:id',
  requireAuth,
  requireRole(['system_admin', 'faculty_admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { startDate, submissionDeadline, reviewDeadline, nextReviewDate, effectiveDate } = req.body as {
        startDate?: string;
        submissionDeadline?: string;
        reviewDeadline?: string;
        nextReviewDate?: string;
        effectiveDate?: string;
      };
      const [existing] = await db.select().from(updateSchedules).where(eq(updateSchedules.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Không tìm thấy lịch cập nhật.' });
        return;
      }

      const nextSub = submissionDeadline || existing.submissionDeadline;
      const alertStatus = computeScheduleAlertStatus(nextSub, 'Draft', new Date().toISOString().slice(0, 10));

      const [updated] = await db
        .update(updateSchedules)
        .set({
          startDate: startDate || existing.startDate,
          submissionDeadline: nextSub,
          reviewDeadline: reviewDeadline || existing.reviewDeadline,
          nextReviewDate: nextReviewDate || existing.nextReviewDate,
          effectiveDate: effectiveDate ?? existing.effectiveDate,
          alertStatus,
          updatedAt: new Date(),
        })
        .where(eq(updateSchedules.id, id))
        .returning();

      res.json({ schedule: updated });
    } catch (err) {
      console.error('Update schedule error:', err);
      res.status(500).json({ error: 'Không thể cập nhật thời hạn đề cương.' });
    }
  },
);

app.post('/api/schedules/:id/notify', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [sch] = await db.select().from(updateSchedules).where(eq(updateSchedules.id, id)).limit(1);
    if (!sch) {
      res.status(404).json({ error: 'Không tìm thấy lịch cập nhật.' });
      return;
    }
    const [syl] = await db.select().from(syllabuses).where(eq(syllabuses.id, sch.syllabusId)).limit(1);
    if (syl) {
      await db.insert(notifications).values({
        recipientUid: syl.lecturerUid,
        syllabusId: syl.id,
        title: `Nhắc nhở hạn nộp đề cương ${syl.courseCode}`,
        message: `Đề cương ${syl.courseNameVi} có hạn nộp ${sch.submissionDeadline} và hạn duyệt ${sch.reviewDeadline}.`,
        type: 'deadline',
      });
    }
    await db
      .update(updateSchedules)
      .set({ lastNotifiedAt: new Date() })
      .where(eq(updateSchedules.id, id));

    res.json({ notified: true });
  } catch (err) {
    console.error('Notify schedule error:', err);
    res.status(500).json({ error: 'Không thể gửi thông báo nhắc nhở.' });
  }
});

// System Settings: AI Models (NO API Key inputs in UI)
app.get('/api/settings/ai-models', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const rows = await db.select().from(aiModels);
    res.json({ aiModels: rows });
  } catch (err) {
    console.error('List AI models error:', err);
    res.status(500).json({ error: 'Không thể tải cấu hình AI Models.' });
  }
});

app.put(
  '/api/settings/ai-models/:id',
  requireAuth,
  requireRole(['system_admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { provider, modelCode, displayName, isActive, configJson } = req.body as {
        provider?: string;
        modelCode?: string;
        displayName?: string;
        isActive?: boolean;
        configJson?: Record<string, unknown>;
      };

      const [updated] = await db
        .update(aiModels)
        .set({
          ...(provider ? { provider } : {}),
          ...(modelCode ? { modelCode } : {}),
          ...(displayName ? { displayName } : {}),
          ...(typeof isActive === 'boolean' ? { isActive } : {}),
          ...(configJson ? { configJson } : {}),
          updatedAt: new Date(),
        })
        .where(eq(aiModels.id, id))
        .returning();

      await logActivity(req, 'UPDATE_AI_MODEL', 'ai_model', String(id), { modelCode });
      res.json({ aiModel: updated });
    } catch (err) {
      console.error('Update AI model error:', err);
      res.status(500).json({ error: 'Không thể cập nhật cấu hình mô hình AI.' });
    }
  },
);

app.get('/api/courses', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const rows = await db.select().from(courses);
    res.json({ courses: rows });
  } catch (err) {
    console.error('Courses error:', err);
    res.status(500).json({ error: 'Không thể tải danh mục học phần.' });
  }
});

app.post('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.id, id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Mark notification read error:', err);
    res.status(500).json({ error: 'Không thể cập nhật trạng thái thông báo.' });
  }
});

// Start Vite middleware (dev) or static dist serving (prod)
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UniSyllabus AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

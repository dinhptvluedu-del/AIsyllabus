import fs from 'fs';
import path from 'path';
import { count } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  activityLogs,
  aiModels,
  approvalHistories,
  assessmentRubrics,
  courses,
  departments,
  faculties,
  notifications,
  permissions,
  roles,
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
} from '../db/schema.ts';
import { FIXED_SYLLABUS_SECTIONS, REFERENCE_SYLLABUS_71SEWE30034 } from '../lib/template-schema.ts';
import { evaluateSyllabusQuality } from '../lib/syllabus-rules.ts';
import { createReferenceDocxTemplateBuffer } from './ooxml-template-builder.ts';
import type { SyllabusDocumentData } from '../types/syllabus.ts';

export const STORAGE_ROOT = path.resolve(process.cwd(), 'storage');
export const TEMPLATES_DIR = path.join(STORAGE_ROOT, 'templates');
export const UPLOADS_DIR = path.join(STORAGE_ROOT, 'uploads');

export function ensureStorageDirs(): void {
  fs.mkdirSync(TEMPLATES_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function buildDemoSyllabuses(): Array<{
  syllabusCode: string;
  courseCode: string;
  courseNameVi: string;
  courseNameEn: string;
  facultyName: string;
  departmentName: string;
  lecturerName: string;
  academicYear: string;
  semester: number;
  currentVersion: string;
  approvalStatus: string;
  submissionDeadline: string;
  reviewDeadline: string;
  nextReviewDate: string;
  data: SyllabusDocumentData;
}> {
  const s1 = structuredClone(REFERENCE_SYLLABUS_71SEWE30034);

  const s2 = structuredClone(REFERENCE_SYLLABUS_71SEWE30034);
  s2.generalInfo = {
    universityName: 'TRƯỜNG ĐẠI HỌC VĂN LANG',
    facultyName: 'KHOA CÔNG NGHỆ THÔNG TIN',
    programName: 'Kỹ thuật phần mềm (Chương trình chuẩn)',
    courseNameVi: 'Phân tích và Thiết kế Hệ thống Thông tin',
    courseNameEn: 'Information Systems Analysis and Design',
    courseCode: '71SEAD30012',
  };
  s2.section1 = {
    ...s2.section1,
    credits: 3,
    theoryCredits: 2,
    practiceCredits: 1,
    theoryHours: 30,
    practiceHours: 30,
    selfStudyHours: 90,
    knowledgeBlock: 'Kiến thức ngành',
    prerequisiteCourses: '71ITDS20101 - Cơ sở dữ liệu',
    semester: 'Học kỳ 4 (Năm học 2026-2027)',
  };
  s2.section3.briefDescription =
    'Học phần trang bị phương pháp luận phân tích nghiệp vụ, mô hình hóa yêu cầu bằng UML (Use Case, Activity, Sequence, Class Diagram), thiết kế kiến trúc hệ thống và đặc tả giao diện dữ liệu cho các hệ thống thông tin doanh nghiệp.';
  s2.section10.authorName = 'TS. Nguyễn Hoàng Minh';
  s2.section10.revisionCount = 1;
  s2.section10.lastUpdatedDate = '2026-12-12';
  s2.sectionMeta.section3 = {
    sourceOrigin: 'ai_suggested',
    sourceCitation: 'Đề cương khung CTĐT KTPM 2026 · Trang 14',
    confirmed: false,
    aiConfidence: 0.87,
  };

  const s3 = structuredClone(REFERENCE_SYLLABUS_71SEWE30034);
  s3.generalInfo = {
    universityName: 'TRƯỜNG ĐẠI HỌC VĂN LANG',
    facultyName: 'KHOA CÔNG NGHỆ THÔNG TIN',
    programName: 'Khoa học Dữ liệu & Trí tuệ Nhân tạo',
    courseNameVi: 'Trí tuệ Nhân tạo Ứng dụng',
    courseNameEn: 'Applied Artificial Intelligence',
    courseCode: '71SEAI40021',
  };
  s3.section1 = {
    ...s3.section1,
    credits: 3,
    theoryCredits: 2,
    practiceCredits: 1,
    theoryHours: 30,
    practiceHours: 30,
    selfStudyHours: 90,
    knowledgeBlock: 'Kiến thức chuyên ngành',
    prerequisiteCourses: '71ITDS20202 - Cấu trúc dữ liệu & Giải thuật',
    semester: 'Học kỳ 5 (Năm học 2026-2027)',
  };
  s3.section3.briefDescription =
    'Học phần giới thiệu các thuật toán tìm kiếm heuristic, biểu diễn tri thức, học máy có giám sát, mạng nơ-ron và ứng dụng mô hình ngôn ngữ lớn (LLM) trong giải quyết bài toán thực tiễn.';
  s3.section6.assessments = [
    { component: 'Chuyên cần & Thảo luận', tool: 'Điểm danh & Quiz', timing: 'Tuần 1–15', celoCodes: 'CELO4', weightPercent: 10 },
    { component: 'Thực hành Python/ML', tool: 'Lab Notebook (Rubric 1)', timing: 'Tuần 2–12', celoCodes: 'CELO1, CELO2', weightPercent: 30 },
    { component: 'Đồ án AI cuối kỳ', tool: 'Mã nguồn + Báo cáo (Rubric 3)', timing: 'Tuần 15', celoCodes: 'CELO2, CELO3, CELO4', weightPercent: 60 },
  ];
  s3.section10.authorName = 'TS. Võ Thanh Tùng';
  s3.section10.lastUpdatedDate = '2026-11-28';

  return [
    {
      syllabusCode: 'SYL-71SEWE30034-2026',
      courseCode: '71SEWE30034',
      courseNameVi: 'Thiết kế Web',
      courseNameEn: 'Web Design',
      facultyName: 'Khoa Công nghệ Thông tin',
      departmentName: 'Bộ môn Kỹ thuật Phần mềm',
      lecturerName: 'ThS. Phạm Thành Định',
      academicYear: '2026-2027',
      semester: 1,
      currentVersion: '1.1',
      approvalStatus: 'Published',
      submissionDeadline: '2026-08-15',
      reviewDeadline: '2026-08-25',
      nextReviewDate: '2027-06-01',
      data: s1,
    },
    {
      syllabusCode: 'SYL-71SEAD30012-2026',
      courseCode: '71SEAD30012',
      courseNameVi: 'Phân tích và Thiết kế Hệ thống Thông tin',
      courseNameEn: 'Information Systems Analysis and Design',
      facultyName: 'Khoa Công nghệ Thông tin',
      departmentName: 'Bộ môn Kỹ thuật Phần mềm',
      lecturerName: 'TS. Nguyễn Hoàng Minh',
      academicYear: '2026-2027',
      semester: 2,
      currentVersion: '1.0',
      approvalStatus: 'Under Review',
      submissionDeadline: '2026-12-22',
      reviewDeadline: '2026-12-29',
      nextReviewDate: '2027-08-01',
      data: s2,
    },
    {
      syllabusCode: 'SYL-71SEAI40021-2026',
      courseCode: '71SEAI40021',
      courseNameVi: 'Trí tuệ Nhân tạo Ứng dụng',
      courseNameEn: 'Applied Artificial Intelligence',
      facultyName: 'Khoa Công nghệ Thông tin',
      departmentName: 'Bộ môn Khoa học Máy tính',
      lecturerName: 'TS. Võ Thanh Tùng',
      academicYear: '2026-2027',
      semester: 2,
      currentVersion: '1.0',
      approvalStatus: 'Revision Required',
      submissionDeadline: '2026-12-01',
      reviewDeadline: '2026-12-10',
      nextReviewDate: '2027-05-15',
      data: s3,
    },
  ];
}

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  ensureStorageDirs();

  // Ensure reference DOCX template file always exists on disk
  const refTemplatePath = path.join(TEMPLATES_DIR, 'DCCT_71SEWE30034_Template.docx');
  if (!fs.existsSync(refTemplatePath)) {
    const buf = await createReferenceDocxTemplateBuffer();
    fs.writeFileSync(refTemplatePath, buf);
  }

  const [{ value: roleCount }] = await db.select({ value: count() }).from(roles);
  if (Number(roleCount) > 0) {
    return;
  }

  // 1. Seed roles & permissions
  const insertedRoles = await db
    .insert(roles)
    .values([
      { code: 'system_admin', name: 'Quản trị hệ thống', description: 'Quản lý toàn bộ tài khoản, biểu mẫu, AI models và nhật ký hệ thống.' },
      { code: 'faculty_admin', name: 'Quản trị khoa', description: 'Quản lý học phần thuộc khoa, phân công giảng viên và phê duyệt đề cương.' },
      { code: 'lecturer', name: 'Giảng viên', description: 'Biên soạn đề cương, upload nguồn dữ liệu, chạy AI và xuất DOCX/PDF.' },
      { code: 'reviewer', name: 'Người kiểm duyệt', description: 'Kiểm tra chất lượng, nhận xét và phê duyệt hoặc yêu cầu chỉnh sửa.' },
    ])
    .returning();

  const roleMap = new Map(insertedRoles.map((r) => [r.code, r.id]));
  await db.insert(permissions).values([
    { roleId: roleMap.get('system_admin')!, resource: 'all', action: 'manage', allowed: true },
    { roleId: roleMap.get('faculty_admin')!, resource: 'syllabuses', action: 'approve', allowed: true },
    { roleId: roleMap.get('lecturer')!, resource: 'syllabuses', action: 'edit', allowed: true },
    { roleId: roleMap.get('reviewer')!, resource: 'reviews', action: 'review', allowed: true },
  ]);

  // 2. Seed faculties & departments
  const [faculty] = await db
    .insert(faculties)
    .values({
      code: 'FIT',
      name: 'Khoa Công nghệ Thông tin',
      universityName: 'TRƯỜNG ĐẠI HỌC VĂN LANG',
    })
    .returning();

  const [deptSe, deptCs] = await db
    .insert(departments)
    .values([
      { facultyId: faculty.id, code: 'SE', name: 'Bộ môn Kỹ thuật Phần mềm', headName: 'TS. Nguyễn Hoàng Minh' },
      { facultyId: faculty.id, code: 'CS', name: 'Bộ môn Khoa học Máy tính', headName: 'TS. Võ Thanh Tùng' },
    ])
    .returning();

  // 3. Seed sample staff users
  await db
    .insert(users)
    .values([
      {
        uid: 'seed-admin-dinh',
        email: 'dinh.pt.vlu.edu@gmail.com',
        fullName: 'ThS. Phạm Thành Định',
        roleCode: 'system_admin',
        roleId: roleMap.get('system_admin'),
        facultyId: faculty.id,
        departmentId: deptSe.id,
        academicRank: 'ThS. · Giảng viên chính',
        phone: '(028) 7109 9221',
        status: 'active',
      },
      {
        uid: 'seed-faculty-minh',
        email: 'minh.nh@vlu.edu.vn',
        fullName: 'TS. Nguyễn Hoàng Minh',
        roleCode: 'faculty_admin',
        roleId: roleMap.get('faculty_admin'),
        facultyId: faculty.id,
        departmentId: deptSe.id,
        academicRank: 'TS. · Trưởng bộ môn',
        phone: '(028) 7109 9222',
        status: 'active',
      },
      {
        uid: 'seed-reviewer-bao',
        email: 'bao.tq@vlu.edu.vn',
        fullName: 'PGS.TS. Trần Quốc Bảo',
        roleCode: 'reviewer',
        roleId: roleMap.get('reviewer'),
        facultyId: faculty.id,
        departmentId: deptSe.id,
        academicRank: 'PGS.TS. · Trưởng khoa',
        phone: '(028) 7109 9200',
        status: 'active',
      },
      {
        uid: 'seed-lecturer-tung',
        email: 'tung.vt@vlu.edu.vn',
        fullName: 'TS. Võ Thanh Tùng',
        roleCode: 'lecturer',
        roleId: roleMap.get('lecturer'),
        facultyId: faculty.id,
        departmentId: deptCs.id,
        academicRank: 'TS. · Giảng viên',
        phone: '(028) 7109 9230',
        status: 'active',
      },
    ])
    .onConflictDoNothing();

  // 4. Seed courses
  const insertedCourses = await db
    .insert(courses)
    .values([
      {
        code: '71SEWE30034',
        nameVi: 'Thiết kế Web',
        nameEn: 'Web Design',
        credits: 3,
        theoryHours: 30,
        practiceHours: 30,
        selfStudyHours: 90,
        knowledgeBlock: 'Kiến thức cơ sở ngành',
        prerequisiteCode: '71ITBS10103',
        corequisiteCode: 'Không',
        semester: 3,
        programName: 'Kỹ thuật phần mềm',
        facultyId: faculty.id,
        departmentId: deptSe.id,
      },
      {
        code: '71SEAD30012',
        nameVi: 'Phân tích và Thiết kế Hệ thống Thông tin',
        nameEn: 'Information Systems Analysis and Design',
        credits: 3,
        theoryHours: 30,
        practiceHours: 30,
        selfStudyHours: 90,
        knowledgeBlock: 'Kiến thức ngành',
        prerequisiteCode: '71ITDS20101',
        corequisiteCode: 'Không',
        semester: 4,
        programName: 'Kỹ thuật phần mềm',
        facultyId: faculty.id,
        departmentId: deptSe.id,
      },
      {
        code: '71SEAI40021',
        nameVi: 'Trí tuệ Nhân tạo Ứng dụng',
        nameEn: 'Applied Artificial Intelligence',
        credits: 3,
        theoryHours: 30,
        practiceHours: 30,
        selfStudyHours: 90,
        knowledgeBlock: 'Kiến thức chuyên ngành',
        prerequisiteCode: '71ITDS20202',
        corequisiteCode: 'Không',
        semester: 5,
        programName: 'Khoa học Dữ liệu & AI',
        facultyId: faculty.id,
        departmentId: deptCs.id,
      },
    ])
    .returning();

  const courseByCode = new Map(insertedCourses.map((c) => [c.code, c]));

  // 5. Seed reference template
  const [tpl] = await db
    .insert(templates)
    .values({
      templateCode: 'TPL-DCCT-VLU-2026',
      name: 'Mẫu chuẩn ĐCCT_71SEWE30034 (10 Mục + Phụ lục 3A/3B)',
      universityName: 'TRƯỜNG ĐẠI HỌC VĂN LANG',
      fileName: 'ĐCCT_71SEWE30034-Thiết Kế Web.docx',
      currentVersion: '1.0',
      effectiveDate: '2026-09-01',
      status: 'active',
      isDefault: true,
    })
    .returning();

  const [tplVer] = await db
    .insert(templateVersions)
    .values({
      templateId: tpl.id,
      version: '1.0',
      effectiveDate: '2026-09-01',
      status: 'active',
      docxStoragePath: refTemplatePath,
      sectionSchemaJson: FIXED_SYLLABUS_SECTIONS,
      fieldMappingJson: {
        '{{COURSE_CODE}}': 'generalInfo.courseCode',
        '{{COURSE_NAME_VI}}': 'generalInfo.courseNameVi',
        '{{COURSE_NAME_EN}}': 'generalInfo.courseNameEn',
        '{{CREDITS_DETAIL}}': 'section1.credits',
        '{{COURSE_OBJECTIVES}}': 'section2.objectives',
        '{{CELO_CODE}}': 'section2.celos[].code',
        '{{ASSESS_COMP}}': 'section6.assessments[].component',
        '{{TH_WEEK}}': 'section8.theoryPlan[].week',
        '{{PR_WEEK}}': 'section8.practicePlan[].week',
        '{{RUB_CRITERION}}': 'appendix3b.rubrics[].criteria[].criterion',
      },
      validationRulesJson: {
        requireTotalAssessmentWeight100: true,
        requireAll10Sections: true,
        preserveOriginalTables: true,
      },
    })
    .returning();

  await db.insert(templateSections).values(
    FIXED_SYLLABUS_SECTIONS.map((s, idx) => ({
      templateVersionId: tplVer.id,
      sectionKey: s.key,
      sectionNumber: s.number,
      title: s.title,
      displayOrder: idx + 1,
      isRequired: s.isRequired,
      sectionType: s.sectionType,
      placeholdersJson: s.placeholders,
    })),
  );

  // 6. Seed AI Models configuration
  await db.insert(aiModels).values([
    { provider: 'Google Gemini', modelCode: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen (Parsing & Extraction)', taskType: 'document_parsing', isActive: true, isDefault: true, configJson: { thinkingLevel: 'low' } },
    { provider: 'Google Gemini', modelCode: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen (JSON Extraction)', taskType: 'info_extraction', isActive: true, isDefault: true, configJson: { thinkingLevel: 'medium' } },
    { provider: 'Google Gemini', modelCode: 'gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash Lite (Classification)', taskType: 'section_classification', isActive: true, isDefault: false, configJson: { thinkingLevel: 'minimal' } },
    { provider: 'Google Gemini', modelCode: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen (Academic Writing)', taskType: 'content_generation', isActive: true, isDefault: true, configJson: { thinkingLevel: 'high' } },
    { provider: 'Google Gemini', modelCode: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen (Quality Review)', taskType: 'academic_review', isActive: true, isDefault: true, configJson: { thinkingLevel: 'high' } },
    { provider: 'Google Gemini', modelCode: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen (Consistency Check)', taskType: 'consistency_checking', isActive: true, isDefault: true, configJson: { thinkingLevel: 'medium' } },
    { provider: 'Google Gemini', modelCode: 'gemini-embedding-2', displayName: 'Gemini Embedding 2 (RAG Vector)', taskType: 'text_embedding', isActive: true, isDefault: true, configJson: { dimensions: 768 } },
  ]);

  // 7. Seed 3 Syllabuses + sections + versions + rubrics + schedules + reviews + logs
  const demoList = buildDemoSyllabuses();
  for (const item of demoList) {
    const course = courseByCode.get(item.courseCode);
    const quality = evaluateSyllabusQuality(item.data);

    const [syl] = await db
      .insert(syllabuses)
      .values({
        syllabusCode: item.syllabusCode,
        courseId: course?.id,
        courseCode: item.courseCode,
        courseNameVi: item.courseNameVi,
        courseNameEn: item.courseNameEn,
        facultyId: faculty.id,
        facultyName: item.facultyName,
        departmentId: course?.departmentId ?? deptSe.id,
        departmentName: item.departmentName,
        lecturerUid: 'seed-admin-dinh',
        lecturerName: item.lecturerName,
        academicYear: item.academicYear,
        semester: item.semester,
        templateId: tpl.id,
        templateVersion: '1.0',
        currentVersion: item.currentVersion,
        approvalStatus: item.approvalStatus,
        qualityScore: quality.overallScore,
        syllabusDataJson: item.data,
        submissionDeadline: item.submissionDeadline,
        reviewDeadline: item.reviewDeadline,
        nextReviewDate: item.nextReviewDate,
        lastReviewedAt: item.approvalStatus === 'Published' ? new Date('2026-12-08T09:00:00Z') : null,
        lastApprovedAt: item.approvalStatus === 'Published' ? new Date('2026-12-10T14:30:00Z') : null,
        publicationDate: item.approvalStatus === 'Published' ? new Date('2026-12-10T15:00:00Z') : null,
      })
      .returning();

    // Section rows
    await db.insert(syllabusSections).values(
      FIXED_SYLLABUS_SECTIONS.map((s, idx) => ({
        syllabusId: syl.id,
        sectionKey: s.key,
        sectionTitle: s.number === '0' ? s.title : `${s.number}. ${s.title}`,
        sectionOrder: idx + 1,
        status: quality.sectionStatusMap[s.key] ?? 'complete',
        sourceOrigin: item.data.sectionMeta[s.key]?.sourceOrigin ?? 'extracted',
        contentJson: (item.data as unknown as Record<string, unknown>)[s.key] ?? {},
        aiConfidence: item.data.sectionMeta[s.key]?.aiConfidence ?? 0.96,
        updatedByUid: 'seed-admin-dinh',
      })),
    );

    // Versions (V1.0 and V1.1 for 71SEWE30034)
    const v1Data = structuredClone(item.data);
    v1Data.section10.revisionCount = 1;
    v1Data.section3.briefDescription =
      'Học phần Thiết kế Web cung cấp kiến thức nền tảng về HTML, CSS và JavaScript cơ bản giúp sinh viên xây dựng trang web tĩnh và tương tác.';

    await db.insert(syllabusVersions).values([
      {
        syllabusId: syl.id,
        versionNumber: 'V1.0',
        changeSummary: 'Khởi tạo đề cương từ biểu mẫu ĐCCT_71SEWE30034 và tài liệu khung CTĐT.',
        snapshotJson: v1Data,
        createdByUid: 'seed-admin-dinh',
        createdByName: item.lecturerName,
        createdAt: new Date('2026-08-05T10:00:00Z'),
      },
      ...(item.currentVersion === '1.1'
        ? [
            {
              syllabusId: syl.id,
              versionNumber: 'V1.1',
              changeSummary: item.data.section10.revisionSummary,
              snapshotJson: item.data,
              createdByUid: 'seed-admin-dinh',
              createdByName: item.lecturerName,
              createdAt: new Date('2026-12-10T14:00:00Z'),
            },
          ]
        : []),
    ]);

    // Rubrics
    if (item.data.appendix3b.rubrics.length > 0) {
      await db.insert(assessmentRubrics).values(
        item.data.appendix3b.rubrics.map((r, idx) => ({
          syllabusId: syl.id,
          rubricName: r.rubricName,
          assessmentMethod: r.assessmentMethod,
          celoCodes: r.celoCodes,
          criteriaJson: r.criteria,
          displayOrder: idx + 1,
        })),
      );
    }

    // Source Document
    await db.insert(sourceDocuments).values({
      syllabusId: syl.id,
      sourceName: `TaiLieuNguon_${item.courseCode}.docx`,
      fileType: 'docx',
      fileSize: 48200,
      uploadedByUid: 'seed-admin-dinh',
      uploadedByName: item.lecturerName,
      processingStatus: 'indexed',
      extractedContent: `${item.data.section3.briefDescription}\n\nCELOs:\n${item.data.section2.celos.map((c) => `${c.code}: ${c.description} (${c.ploCode})`).join('\n')}`,
      metadataJson: { pages: 12, tables: 9 },
    });

    // Update Schedule
    const alertStatus =
      item.approvalStatus === 'Published'
        ? 'on_track'
        : item.approvalStatus === 'Revision Required'
          ? 'overdue'
          : 'due_soon';

    await db.insert(updateSchedules).values({
      syllabusId: syl.id,
      academicYear: item.academicYear,
      semester: item.semester,
      startDate: '2026-07-15',
      submissionDeadline: item.submissionDeadline,
      reviewDeadline: item.reviewDeadline,
      approvalDate: item.approvalStatus === 'Published' ? '2026-12-10' : '',
      effectiveDate: item.approvalStatus === 'Published' ? '2026-09-01' : '',
      nextReviewDate: item.nextReviewDate,
      alertStatus,
    });

    // Review & comments
    await db.insert(syllabusReviews).values({
      syllabusId: syl.id,
      reviewerUid: 'seed-reviewer-bao',
      reviewerName: 'PGS.TS. Trần Quốc Bảo',
      decision:
        item.approvalStatus === 'Published'
          ? 'approved'
          : item.approvalStatus === 'Revision Required'
            ? 'revision_required'
            : 'pending',
      overallScore: quality.overallScore,
      completenessScore: quality.completenessScore,
      consistencyScore: quality.consistencyScore,
      formattingScore: quality.formattingScore,
      aiReviewJson: quality,
      summaryNote:
        item.approvalStatus === 'Published'
          ? 'Đề cương đạt chuẩn cấu trúc 10 mục, bảng CELO-PLO và Rubric rõ ràng. Đồng ý xuất bản.'
          : item.approvalStatus === 'Revision Required'
            ? 'Cần bổ sung chi tiết bài thực hành Lab 04 và xác nhận lại liên kết CELO3 với bài thi cuối kỳ.'
            : 'Đang chờ Hội đồng Khoa kiểm duyệt nội dung cập nhật học kỳ 2.',
      reviewedAt: item.approvalStatus === 'Published' ? new Date('2026-12-10T14:30:00Z') : null,
    });

    if (item.approvalStatus === 'Revision Required') {
      await db.insert(syllabusComments).values({
        syllabusId: syl.id,
        sectionKey: 'section8',
        authorUid: 'seed-reviewer-bao',
        authorName: 'PGS.TS. Trần Quốc Bảo',
        authorRole: 'reviewer',
        commentText: 'Đề nghị giảng viên rà soát lại phân bổ tuần thực hành và bổ sung tiêu chí đánh giá Rubric 3.',
        isResolved: false,
      });
    }

    await db.insert(approvalHistories).values({
      syllabusId: syl.id,
      versionNumber: `V${item.currentVersion}`,
      fromStatus: 'Draft',
      toStatus: item.approvalStatus,
      actorUid: 'seed-reviewer-bao',
      actorName: item.approvalStatus === 'Published' ? 'PGS.TS. Trần Quốc Bảo' : item.lecturerName,
      actorRole: item.approvalStatus === 'Published' ? 'reviewer' : 'lecturer',
      note: `Cập nhật trạng thái sang ${item.approvalStatus}`,
    });
  }

  await db.insert(notifications).values([
    {
      recipientUid: 'seed-admin-dinh',
      title: 'Cảnh báo quá hạn cập nhật: 71SEAI40021',
      message: 'Đề cương Trí tuệ Nhân tạo Ứng dụng đã quá hạn nộp (2026-12-01) và đang ở trạng thái Yêu cầu chỉnh sửa.',
      type: 'deadline',
      isRead: false,
    },
    {
      recipientUid: 'seed-admin-dinh',
      title: 'Đề cương 71SEAD30012 chờ phê duyệt',
      message: 'TS. Nguyễn Hoàng Minh đã gửi đề cương Phân tích và Thiết kế Hệ thống Thông tin chờ kiểm duyệt trước 2026-12-29.',
      type: 'approval',
      isRead: false,
    },
  ]);

  await db.insert(activityLogs).values([
    {
      actorUid: 'seed-reviewer-bao',
      actorName: 'PGS.TS. Trần Quốc Bảo',
      actorRole: 'reviewer',
      action: 'APPROVE_SYLLABUS',
      entityType: 'syllabus',
      entityId: '71SEWE30034',
      detailsJson: { version: 'V1.1', note: 'Phê duyệt xuất bản đề cương Thiết kế Web' },
    },
    {
      actorUid: 'seed-faculty-minh',
      actorName: 'TS. Nguyễn Hoàng Minh',
      actorRole: 'faculty_admin',
      action: 'SUBMIT_REVIEW',
      entityType: 'syllabus',
      entityId: '71SEAD30012',
      detailsJson: { version: 'V1.0' },
    },
  ]);
}

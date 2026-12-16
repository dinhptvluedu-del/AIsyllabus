import type { ApprovalStatus, SyllabusDocumentData, UserRoleCode } from './syllabus.ts';

export type PageKey =
  | 'dashboard'
  | 'syllabuses'
  | 'create'
  | 'ai_processing'
  | 'editor'
  | 'review'
  | 'versions'
  | 'templates'
  | 'users'
  | 'schedules'
  | 'settings';

export interface AppUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  roleCode: UserRoleCode;
  facultyId?: number | null;
  departmentId?: number | null;
  academicRank?: string;
  phone?: string;
  status?: string;
}

export interface SyllabusRecord {
  id: number;
  syllabusCode: string;
  courseCode: string;
  courseNameVi: string;
  courseNameEn: string;
  facultyName: string;
  departmentName: string;
  lecturerUid: string;
  lecturerName: string;
  academicYear: string;
  semester: number;
  templateId: number | null;
  templateVersion: string;
  currentVersion: string;
  approvalStatus: ApprovalStatus | string;
  qualityScore: number;
  syllabusDataJson: SyllabusDocumentData;
  submissionDeadline: string;
  reviewDeadline: string;
  nextReviewDate: string;
  updatedAt: string;
  createdAt: string;
}

export interface TemplateRecord {
  id: number;
  templateCode: string;
  name: string;
  universityName: string;
  fileName: string;
  currentVersion: string;
  effectiveDate: string;
  status: string;
  isDefault: boolean;
}

export interface TemplateVersionRecord {
  id: number;
  templateId: number;
  version: string;
  effectiveDate: string;
  status: string;
  docxStoragePath: string;
  sectionSchemaJson: unknown;
  fieldMappingJson: Record<string, string>;
  validationRulesJson: Record<string, unknown>;
}

export interface SyllabusVersionRecord {
  id: number;
  syllabusId: number;
  versionNumber: string;
  changeSummary: string;
  snapshotJson: SyllabusDocumentData;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
}

export interface SourceDocumentRecord {
  id: number;
  syllabusId: number;
  sourceName: string;
  fileType: string;
  fileSize: number;
  uploadedByName: string;
  processingStatus: string;
  extractedContent: string;
  metadataJson?: Record<string, unknown>;
  uploadDate: string;
}

export interface ScheduleRecord {
  id: number;
  syllabusId: number;
  academicYear: string;
  semester: number;
  startDate: string;
  submissionDeadline: string;
  reviewDeadline: string;
  approvalDate: string;
  effectiveDate: string;
  nextReviewDate: string;
  alertStatus: string;
  lastNotifiedAt?: string | null;
}

export interface ReviewRecord {
  id: number;
  syllabusId: number;
  reviewerUid: string;
  reviewerName: string;
  decision: string;
  overallScore: number;
  completenessScore: number;
  consistencyScore: number;
  formattingScore: number;
  summaryNote: string;
  reviewedAt?: string | null;
  createdAt: string;
}

export interface CommentRecord {
  id: number;
  syllabusId: number;
  sectionKey: string;
  authorUid: string;
  authorName: string;
  authorRole: string;
  commentText: string;
  isResolved: boolean;
  createdAt: string;
}

export interface AiModelRecord {
  id: number;
  provider: string;
  modelCode: string;
  displayName: string;
  taskType: string;
  isActive: boolean;
  isDefault: boolean;
  configJson?: Record<string, unknown>;
}

export interface ActivityLogRecord {
  id: number;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
}

export interface ExportHistoryRecord {
  id: number;
  syllabusId: number;
  versionNumber: string;
  format: string;
  fileName: string;
  exportedByName: string;
  createdAt: string;
}

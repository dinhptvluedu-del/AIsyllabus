export type SourceOrigin = 'extracted' | 'ai_suggested' | 'manual' | 'missing';

export type ApprovalStatus =
  | 'Draft'
  | 'AI Processing'
  | 'AI Generated'
  | 'Under Review'
  | 'Revision Required'
  | 'Approved'
  | 'Published'
  | 'Archived';

export type UserRoleCode = 'system_admin' | 'faculty_admin' | 'lecturer' | 'reviewer';

export interface SectionMetadata {
  sourceOrigin: SourceOrigin;
  sourceCitation?: string;
  confirmed: boolean;
  aiConfidence?: number;
  missingFields?: string[];
}

export interface CeloItem {
  code: string;
  description: string;
  domain: 'Kiến thức' | 'Kỹ năng' | 'Thái độ và phẩm chất đạo đức';
  ploCode: string;
  sourceOrigin?: SourceOrigin;
  sourceCitation?: string;
  confirmed?: boolean;
}

export interface PloMatrixEntry {
  celoCode: string;
  ploCode: string;
  level: 'I' | 'P' | 'M' | '';
}

export interface TeachingMethodItem {
  method: string;
  description: string;
  celoCodes: string;
}

export interface LearningMethodItem {
  method: string;
  description: string;
}

export interface AssessmentPlanItem {
  component: string;
  tool: string;
  timing: string;
  celoCodes: string;
  weightPercent: number;
}

export interface ReferenceItem {
  title: string;
  author: string;
  publisher: string;
  year: string;
  isbnOrUrl: string;
}

export interface TheoryPlanRow {
  week: string;
  classContent: string;
  discussionContent: string;
  selfStudyContent: string;
  assessmentActivity: string;
  celoCodes: string;
}

export interface PracticePlanRow {
  week: string;
  labTitle: string;
  labContent: string;
  selfStudyContent: string;
  assessmentMethod: string;
  celoCodes: string;
}

export interface LecturerInfoRow {
  roleType: 'Giảng viên cơ hữu' | 'Giảng viên thỉnh giảng' | 'Trợ giảng';
  fullName: string;
  titleDegree: string;
  officeAddress: string;
  phone: string;
  email: string;
  website: string;
  contactMethod: string;
}

export interface RubricCriterionRow {
  criterion: string;
  weightPercent: number;
  excellent: string;
  good: string;
  average: string;
  poor: string;
}

export interface RubricBlock {
  id: string;
  rubricName: string;
  assessmentMethod: string;
  celoCodes: string;
  criteria: RubricCriterionRow[];
}

export interface SyllabusDocumentData {
  generalInfo: {
    universityName: string;
    facultyName: string;
    programName: string;
    courseNameVi: string;
    courseNameEn: string;
    courseCode: string;
  };
  section1: {
    credits: number;
    theoryCredits: number;
    practiceCredits: number;
    theoryHours: number;
    practiceHours: number;
    selfStudyHours: number;
    knowledgeBlock: string;
    prerequisiteCourses: string;
    corequisiteCourses: string;
    semester: string;
    languageAndMaterials: string;
    managingUnit: string;
  };
  section2: {
    objectives: string[];
    celos: CeloItem[];
    ploMatrix: PloMatrixEntry[];
  };
  section3: {
    briefDescription: string;
  };
  section4: {
    teachingMethods: TeachingMethodItem[];
    learningMethods: LearningMethodItem[];
  };
  section5: {
    attendance: string;
    participation: string;
    preparation: string;
    discussion: string;
    practice: string;
    teamwork: string;
    assignmentsAndProject: string;
  };
  section6: {
    gradingScale: string;
    rubricSummary: string;
    assessments: AssessmentPlanItem[];
  };
  section7: {
    learningMaterials: ReferenceItem[];
    mainTextbooks: ReferenceItem[];
    otherReferences: ReferenceItem[];
  };
  section8: {
    theoryPlan: TheoryPlanRow[];
    practicePlan: PracticePlanRow[];
  };
  section9: {
    classroom: string;
    equipment: string;
    software: string;
    teachingAids: string;
    learningConditions: string;
  };
  section10: {
    academicYear: string;
    compileDate: string;
    revisionCount: number;
    lastUpdatedDate: string;
    revisionSummary: string;
    authorName: string;
    departmentHeadName: string;
    deanName: string;
  };
  appendix3a: {
    lecturers: LecturerInfoRow[];
  };
  appendix3b: {
    rubrics: RubricBlock[];
  };
  sectionMeta: Record<string, SectionMetadata>;
}

export interface QualityIssue {
  severity: 'error' | 'warning' | 'info';
  sectionKey: string;
  code: string;
  message: string;
  suggestion: string;
}

export interface QualityReviewReport {
  overallScore: number;
  completenessScore: number;
  consistencyScore: number;
  formattingScore: number;
  errors: QualityIssue[];
  warnings: QualityIssue[];
  suggestions: string[];
  sectionStatusMap: Record<string, 'complete' | 'ai_suggested' | 'missing' | 'warning'>;
}

export interface ExportValidationReport {
  exportStatus: 'passed' | 'passed_with_warnings' | 'failed';
  formattingPreservationStatus: 'preserved' | 'partial';
  missingFields: string[];
  brokenTables: string[];
  layoutWarnings: string[];
  unresolvedPlaceholders: string[];
  unicodeVerified: boolean;
  headerFooterPreserved: boolean;
  exportedFileVersion: string;
  exportTimestamp: string;
  checks: Array<{
    name: string;
    requirement: string;
    passed: boolean;
    detail: string;
  }>;
}

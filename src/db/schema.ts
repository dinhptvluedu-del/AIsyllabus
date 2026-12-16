import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. roles
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // system_admin | faculty_admin | lecturer | reviewer
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. permissions
export const permissions = pgTable(
  'permissions',
  {
    id: serial('id').primaryKey(),
    roleId: integer('role_id')
      .references(() => roles.id, { onDelete: 'cascade' })
      .notNull(),
    resource: text('resource').notNull(),
    action: text('action').notNull(),
    allowed: boolean('allowed').notNull().default(true),
  },
  (t) => [index('permissions_role_idx').on(t.roleId)],
);

// 3. faculties
export const faculties = pgTable('faculties', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  universityName: text('university_name').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. departments
export const departments = pgTable(
  'departments',
  {
    id: serial('id').primaryKey(),
    facultyId: integer('faculty_id')
      .references(() => faculties.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    headName: text('head_name').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('departments_faculty_idx').on(t.facultyId)],
);

// 5. users
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    fullName: text('full_name').notNull().default(''),
    roleCode: text('role_code').notNull().default('lecturer'),
    roleId: integer('role_id').references(() => roles.id),
    facultyId: integer('faculty_id').references(() => faculties.id),
    departmentId: integer('department_id').references(() => departments.id),
    academicRank: text('academic_rank').notNull().default('ThS.'),
    phone: text('phone').notNull().default(''),
    status: text('status').notNull().default('active'), // active | inactive
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('users_email_idx').on(t.email)],
);

// 6. courses
export const courses = pgTable(
  'courses',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    nameVi: text('name_vi').notNull(),
    nameEn: text('name_en').notNull().default(''),
    credits: integer('credits').notNull().default(3),
    theoryHours: integer('theory_hours').notNull().default(30),
    practiceHours: integer('practice_hours').notNull().default(30),
    selfStudyHours: integer('self_study_hours').notNull().default(90),
    knowledgeBlock: text('knowledge_block').notNull().default('Kiến thức chuyên ngành'),
    prerequisiteCode: text('prerequisite_code').notNull().default('Không'),
    corequisiteCode: text('corequisite_code').notNull().default('Không'),
    semester: integer('semester').notNull().default(4),
    programName: text('program_name').notNull().default('Kỹ thuật phần mềm'),
    facultyId: integer('faculty_id').references(() => faculties.id),
    departmentId: integer('department_id').references(() => departments.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('courses_faculty_idx').on(t.facultyId)],
);

// 7. templates
export const templates = pgTable('templates', {
  id: serial('id').primaryKey(),
  templateCode: text('template_code').notNull().unique(),
  name: text('name').notNull(),
  universityName: text('university_name').notNull(),
  fileName: text('file_name').notNull(),
  currentVersion: text('current_version').notNull().default('1.0'),
  effectiveDate: text('effective_date').notNull().default('2026-09-01'),
  status: text('status').notNull().default('active'), // active | draft | archived
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 8. template_versions
export const templateVersions = pgTable(
  'template_versions',
  {
    id: serial('id').primaryKey(),
    templateId: integer('template_id')
      .references(() => templates.id, { onDelete: 'cascade' })
      .notNull(),
    version: text('version').notNull(),
    effectiveDate: text('effective_date').notNull(),
    status: text('status').notNull().default('active'),
    docxStoragePath: text('docx_storage_path').notNull(),
    sectionSchemaJson: jsonb('section_schema_json').notNull(),
    fieldMappingJson: jsonb('field_mapping_json').notNull(),
    validationRulesJson: jsonb('validation_rules_json').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('template_versions_tpl_idx').on(t.templateId)],
);

// 9. template_sections
export const templateSections = pgTable(
  'template_sections',
  {
    id: serial('id').primaryKey(),
    templateVersionId: integer('template_version_id')
      .references(() => templateVersions.id, { onDelete: 'cascade' })
      .notNull(),
    sectionKey: text('section_key').notNull(),
    sectionNumber: text('section_number').notNull(),
    title: text('title').notNull(),
    parentKey: text('parent_key').notNull().default(''),
    displayOrder: integer('display_order').notNull().default(0),
    isRequired: boolean('is_required').notNull().default(true),
    sectionType: text('section_type').notNull().default('rich_text'), // form | rich_text | table | matrix | rubric
    tableSchemaJson: jsonb('table_schema_json'),
    placeholdersJson: jsonb('placeholders_json'),
  },
  (t) => [index('template_sections_ver_idx').on(t.templateVersionId)],
);

// 10. syllabuses
export const syllabuses = pgTable(
  'syllabuses',
  {
    id: serial('id').primaryKey(),
    syllabusCode: text('syllabus_code').notNull().unique(),
    courseId: integer('course_id').references(() => courses.id),
    courseCode: text('course_code').notNull(),
    courseNameVi: text('course_name_vi').notNull(),
    courseNameEn: text('course_name_en').notNull().default(''),
    facultyId: integer('faculty_id').references(() => faculties.id),
    facultyName: text('faculty_name').notNull(),
    departmentId: integer('department_id').references(() => departments.id),
    departmentName: text('department_name').notNull().default(''),
    lecturerUid: text('lecturer_uid').notNull(),
    lecturerName: text('lecturer_name').notNull(),
    academicYear: text('academic_year').notNull().default('2026-2027'),
    semester: integer('semester').notNull().default(1),
    templateId: integer('template_id').references(() => templates.id),
    templateVersion: text('template_version').notNull().default('1.0'),
    currentVersion: text('current_version').notNull().default('1.0'),
    approvalStatus: text('approval_status').notNull().default('Draft'), // Draft | AI Processing | AI Generated | Under Review | Revision Required | Approved | Published | Archived
    qualityScore: integer('quality_score').notNull().default(0),
    syllabusDataJson: jsonb('syllabus_data_json').notNull(),
    submissionDeadline: text('submission_deadline').notNull().default('2026-08-15'),
    reviewDeadline: text('review_deadline').notNull().default('2026-08-25'),
    nextReviewDate: text('next_review_date').notNull().default('2027-06-01'),
    lastReviewedAt: timestamp('last_reviewed_at'),
    lastApprovedAt: timestamp('last_approved_at'),
    publicationDate: timestamp('publication_date'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('syllabuses_course_idx').on(t.courseCode),
    index('syllabuses_status_idx').on(t.approvalStatus),
    index('syllabuses_lecturer_idx').on(t.lecturerUid),
  ],
);

// 11. syllabus_sections
export const syllabusSections = pgTable(
  'syllabus_sections',
  {
    id: serial('id').primaryKey(),
    syllabusId: integer('syllabus_id')
      .references(() => syllabuses.id, { onDelete: 'cascade' })
      .notNull(),
    sectionKey: text('section_key').notNull(),
    sectionTitle: text('section_title').notNull(),
    sectionOrder: integer('section_order').notNull().default(0),
    status: text('status').notNull().default('empty'), // complete | ai_suggested | missing | empty
    sourceOrigin: text('source_origin').notNull().default('manual'), // extracted | ai_suggested | manual | missing
    contentJson: jsonb('content_json').notNull(),
    aiConfidence: real('ai_confidence').notNull().default(1.0),
    updatedByUid: text('updated_by_uid').notNull().default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('syllabus_sections_syl_idx').on(t.syllabusId)],
);

// 12. syllabus_fields
export const syllabusFields = pgTable(
  'syllabus_fields',
  {
    id: serial('id').primaryKey(),
    syllabusId: integer('syllabus_id')
      .references(() => syllabuses.id, { onDelete: 'cascade' })
      .notNull(),
    sectionKey: text('section_key').notNull(),
    fieldKey: text('field_key').notNull(),
    fieldLabel: text('field_label').notNull(),
    fieldValue: text('field_value').notNull().default(''),
    fieldType: text('field_type').notNull().default('text'),
    sourceOrigin: text('source_origin').notNull().default('manual'),
    sourceCitation: text('source_citation').notNull().default(''),
    isConfirmed: boolean('is_confirmed').notNull().default(true),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('syllabus_fields_syl_idx').on(t.syllabusId)],
);

// 13. syllabus_versions
export const syllabusVersions = pgTable(
  'syllabus_versions',
  {
    id: serial('id').primaryKey(),
    syllabusId: integer('syllabus_id')
      .references(() => syllabuses.id, { onDelete: 'cascade' })
      .notNull(),
    versionNumber: text('version_number').notNull(),
    changeSummary: text('change_summary').notNull().default(''),
    snapshotJson: jsonb('snapshot_json').notNull(),
    createdByUid: text('created_by_uid').notNull(),
    createdByName: text('created_by_name').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('syllabus_versions_syl_idx').on(t.syllabusId)],
);

// 14. source_documents
export const sourceDocuments = pgTable(
  'source_documents',
  {
    id: serial('id').primaryKey(),
    syllabusId: integer('syllabus_id').references(() => syllabuses.id, { onDelete: 'cascade' }),
    sourceName: text('source_name').notNull(),
    fileType: text('file_type').notNull(), // docx | pdf | text
    fileSize: integer('file_size').notNull().default(0),
    storagePath: text('storage_path').notNull().default(''),
    uploadedByUid: text('uploaded_by_uid').notNull(),
    uploadedByName: text('uploaded_by_name').notNull().default(''),
    processingStatus: text('processing_status').notNull().default('indexed'), // pending | parsing | indexed | failed
    extractedContent: text('extracted_content').notNull().default(''),
    metadataJson: jsonb('metadata_json'),
    uploadDate: timestamp('upload_date').defaultNow().notNull(),
  },
  (t) => [index('source_documents_syl_idx').on(t.syllabusId)],
);

// 15. extracted_contents
export const extractedContents = pgTable(
  'extracted_contents',
  {
    id: serial('id').primaryKey(),
    sourceDocumentId: integer('source_document_id')
      .references(() => sourceDocuments.id, { onDelete: 'cascade' })
      .notNull(),
    syllabusId: integer('syllabus_id').references(() => syllabuses.id, { onDelete: 'cascade' }),
    targetSectionKey: text('target_section_key').notNull(),
    extractedJson: jsonb('extracted_json').notNull(),
    confidence: real('confidence').notNull().default(0.9),
    citationLocation: text('citation_location').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('extracted_contents_doc_idx').on(t.sourceDocumentId)],
);

// 16. document_chunks
export const documentChunks = pgTable(
  'document_chunks',
  {
    id: serial('id').primaryKey(),
    sourceDocumentId: integer('source_document_id')
      .references(() => sourceDocuments.id, { onDelete: 'cascade' })
      .notNull(),
    syllabusId: integer('syllabus_id').references(() => syllabuses.id, { onDelete: 'cascade' }),
    chunkIndex: integer('chunk_index').notNull(),
    sectionHint: text('section_hint').notNull().default('general'),
    content: text('content').notNull(),
    pageOrParagraph: text('page_or_paragraph').notNull().default(''),
    tokenCount: integer('token_count').notNull().default(0),
    embeddingJson: jsonb('embedding_json'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('document_chunks_doc_idx').on(t.sourceDocumentId)],
);

// 17. ai_generation_jobs
export const aiGenerationJobs = pgTable(
  'ai_generation_jobs',
  {
    id: serial('id').primaryKey(),
    syllabusId: integer('syllabus_id')
      .references(() => syllabuses.id, { onDelete: 'cascade' })
      .notNull(),
    modelName: text('model_name').notNull().default('gemini-4-hydrogen'),
    generationMode: text('generation_mode').notNull().default('strict_extract_and_suggest'),
    currentStep: text('current_step').notNull().default('Reading Documents'),
    progressPercent: integer('progress_percent').notNull().default(0),
    status: text('status').notNull().default('pending'), // pending | running | completed | failed
    errorMessage: text('error_message').notNull().default(''),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
    createdByUid: text('created_by_uid').notNull(),
  },
  (t) => [index('ai_jobs_syl_idx').on(t.syllabusId)],
);

// 18. ai_generation_results
export const aiGenerationResults = pgTable(
  'ai_generation_results',
  {
    id: serial('id').primaryKey(),
    jobId: integer('job_id')
      .references(() => aiGenerationJobs.id, { onDelete: 'cascade' })
      .notNull(),
    syllabusId: integer('syllabus_id')
      .references(() => syllabuses.id, { onDelete: 'cascade' })
      .notNull(),
    sectionKey: text('section_key').notNull(),
    modelUsed: text('model_used').notNull(),
    promptType: text('prompt_type').notNull(),
    generatedJson: jsonb('generated_json').notNull(),
    sourceCitationsJson: jsonb('source_citations_json'),
    missingFlagsJson: jsonb('missing_flags_json'),
    consistencyNotesJson: jsonb('consistency_notes_json'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('ai_results_job_idx').on(t.jobId)],
);

// 19. ai_models
export const aiModels = pgTable('ai_models', {
  id: serial('id').primaryKey(),
  provider: text('provider').notNull(), // Google Gemini | OpenAI | Anthropic | OpenAI-Compatible | Local LLM
  modelCode: text('model_code').notNull(),
  displayName: text('display_name').notNull(),
  taskType: text('task_type').notNull().unique(), // document_parsing | info_extraction | section_classification | content_generation | academic_review | consistency_checking | text_embedding
  isActive: boolean('is_active').notNull().default(true),
  isDefault: boolean('is_default').notNull().default(false),
  configJson: jsonb('config_json'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 20. assessment_rubrics
export const assessmentRubrics = pgTable(
  'assessment_rubrics',
  {
    id: serial('id').primaryKey(),
    syllabusId: integer('syllabus_id')
      .references(() => syllabuses.id, { onDelete: 'cascade' })
      .notNull(),
    rubricName: text('rubric_name').notNull(),
    assessmentMethod: text('assessment_method').notNull().default(''),
    celoCodes: text('celo_codes').notNull().default(''),
    criteriaJson: jsonb('criteria_json').notNull(),
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('assessment_rubrics_syl_idx').on(t.syllabusId)],
);

// 21. syllabus_reviews
export const syllabusReviews = pgTable(
  'syllabus_reviews',
  {
    id: serial('id').primaryKey(),
    syllabusId: integer('syllabus_id')
      .references(() => syllabuses.id, { onDelete: 'cascade' })
      .notNull(),
    reviewerUid: text('reviewer_uid').notNull(),
    reviewerName: text('reviewer_name').notNull(),
    decision: text('decision').notNull().default('pending'), // pending | approved | rejected | revision_required
    overallScore: integer('overall_score').notNull().default(0),
    completenessScore: integer('completeness_score').notNull().default(0),
    consistencyScore: integer('consistency_score').notNull().default(0),
    formattingScore: integer('formatting_score').notNull().default(0),
    aiReviewJson: jsonb('ai_review_json'),
    summaryNote: text('summary_note').notNull().default(''),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('syllabus_reviews_syl_idx').on(t.syllabusId)],
);

// 22. syllabus_comments
export const syllabusComments = pgTable(
  'syllabus_comments',
  {
    id: serial('id').primaryKey(),
    syllabusId: integer('syllabus_id')
      .references(() => syllabuses.id, { onDelete: 'cascade' })
      .notNull(),
    reviewId: integer('review_id').references(() => syllabusReviews.id, { onDelete: 'set null' }),
    sectionKey: text('section_key').notNull().default('general'),
    authorUid: text('author_uid').notNull(),
    authorName: text('author_name').notNull(),
    authorRole: text('author_role').notNull().default('reviewer'),
    commentText: text('comment_text').notNull(),
    isResolved: boolean('is_resolved').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('syllabus_comments_syl_idx').on(t.syllabusId)],
);

// 23. update_schedules
export const updateSchedules = pgTable(
  'update_schedules',
  {
    id: serial('id').primaryKey(),
    syllabusId: integer('syllabus_id')
      .references(() => syllabuses.id, { onDelete: 'cascade' })
      .notNull(),
    academicYear: text('academic_year').notNull(),
    semester: integer('semester').notNull().default(1),
    startDate: text('start_date').notNull(),
    submissionDeadline: text('submission_deadline').notNull(),
    reviewDeadline: text('review_deadline').notNull(),
    approvalDate: text('approval_date').notNull().default(''),
    effectiveDate: text('effective_date').notNull().default(''),
    nextReviewDate: text('next_review_date').notNull(),
    alertStatus: text('alert_status').notNull().default('on_track'), // on_track | due_soon | overdue | needs_update
    lastNotifiedAt: timestamp('last_notified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('update_schedules_syl_idx').on(t.syllabusId)],
);

// 24. notifications
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    recipientUid: text('recipient_uid').notNull(),
    syllabusId: integer('syllabus_id').references(() => syllabuses.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    message: text('message').notNull(),
    type: text('type').notNull().default('info'), // info | warning | deadline | approval
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('notifications_recipient_idx').on(t.recipientUid)],
);

// 25. activity_logs
export const activityLogs = pgTable(
  'activity_logs',
  {
    id: serial('id').primaryKey(),
    actorUid: text('actor_uid').notNull(),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    detailsJson: jsonb('details_json'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('activity_logs_created_idx').on(t.createdAt)],
);

// 26. approval_histories
export const approvalHistories = pgTable(
  'approval_histories',
  {
    id: serial('id').primaryKey(),
    syllabusId: integer('syllabus_id')
      .references(() => syllabuses.id, { onDelete: 'cascade' })
      .notNull(),
    versionNumber: text('version_number').notNull(),
    fromStatus: text('from_status').notNull(),
    toStatus: text('to_status').notNull(),
    actorUid: text('actor_uid').notNull(),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').notNull(),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('approval_histories_syl_idx').on(t.syllabusId)],
);

// 27. export_histories (Module 9.8 Document History)
export const exportHistories = pgTable(
  'export_histories',
  {
    id: serial('id').primaryKey(),
    syllabusId: integer('syllabus_id')
      .references(() => syllabuses.id, { onDelete: 'cascade' })
      .notNull(),
    versionNumber: text('version_number').notNull(),
    format: text('format').notNull(), // docx | pdf | both
    fileName: text('file_name').notNull(),
    validationReportJson: jsonb('validation_report_json').notNull(),
    exportedByUid: text('exported_by_uid').notNull(),
    exportedByName: text('exported_by_name').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('export_histories_syl_idx').on(t.syllabusId)],
);

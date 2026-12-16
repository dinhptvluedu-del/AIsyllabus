import type { QualityIssue, QualityReviewReport, SyllabusDocumentData } from '../types/syllabus.ts';
import { FIXED_SYLLABUS_SECTIONS } from './template-schema.ts';

export function calculateAssessmentTotalWeight(data: SyllabusDocumentData): number {
  return data.section6.assessments.reduce((sum, item) => sum + (Number(item.weightPercent) || 0), 0);
}

export function validateCreditHours(data: SyllabusDocumentData): {
  valid: boolean;
  expectedMinHours: number;
  actualTotalHours: number;
  message: string;
} {
  const { credits, theoryHours, practiceHours, selfStudyHours } = data.section1;
  const actualTotalHours = (Number(theoryHours) || 0) + (Number(practiceHours) || 0) + (Number(selfStudyHours) || 0);
  // Standard Vietnamese university credit rule: 1 credit >= 45–50 total learning hours (15 theory / 30 practice + self-study)
  const expectedMinHours = (Number(credits) || 0) * 45;
  const valid = credits > 0 && actualTotalHours >= expectedMinHours;
  return {
    valid,
    expectedMinHours,
    actualTotalHours,
    message: valid
      ? `Khối lượng ${actualTotalHours} giờ đạt chuẩn cho ${credits} tín chỉ.`
      : `Tổng số giờ (${actualTotalHours}h) thấp hơn ngưỡng chuẩn ${expectedMinHours}h cho ${credits} tín chỉ.`,
  };
}

export function evaluateSyllabusQuality(data: SyllabusDocumentData): QualityReviewReport {
  const errors: QualityIssue[] = [];
  const warnings: QualityIssue[] = [];
  const suggestions: string[] = [];
  const sectionStatusMap: Record<string, 'complete' | 'ai_suggested' | 'missing' | 'warning'> = {};

  // 1. Check general info completeness
  const gi = data.generalInfo;
  if (!gi.universityName || !gi.facultyName || !gi.courseCode || !gi.courseNameVi) {
    errors.push({
      severity: 'error',
      sectionKey: 'general_info',
      code: 'MISSING_GENERAL_INFO',
      message: 'Thiếu thông tin chung bắt buộc (Trường, Khoa, Mã học phần hoặc Tên học phần).',
      suggestion: 'Điền đầy đủ các trường thông tin định danh học phần ở Phần Thông tin chung.',
    });
    sectionStatusMap['general_info'] = 'missing';
  } else {
    sectionStatusMap['general_info'] = 'complete';
  }

  // 2. Section 1 credit & hours consistency
  const creditCheck = validateCreditHours(data);
  if (data.section1.credits <= 0) {
    errors.push({
      severity: 'error',
      sectionKey: 'section1',
      code: 'INVALID_CREDITS',
      message: 'Số tín chỉ phải lớn hơn 0.',
      suggestion: 'Cập nhật số tín chỉ hợp lệ tại Mục 1.1.',
    });
    sectionStatusMap['section1'] = 'missing';
  } else if (!creditCheck.valid) {
    warnings.push({
      severity: 'warning',
      sectionKey: 'section1',
      code: 'HOURS_MISMATCH',
      message: creditCheck.message,
      suggestion: 'Kiểm tra lại phân bổ giờ lý thuyết, thực hành và tự học tại Mục 1.2.',
    });
    sectionStatusMap['section1'] = 'warning';
  } else {
    sectionStatusMap['section1'] = 'complete';
  }

  // 3. Section 2 CELO-PLO alignment
  const celoCodes = new Set(data.section2.celos.map((c) => c.code.trim()).filter(Boolean));
  if (data.section2.objectives.length === 0 || data.section2.celos.length === 0) {
    errors.push({
      severity: 'error',
      sectionKey: 'section2',
      code: 'MISSING_CELO',
      message: 'Chưa có mục tiêu học phần hoặc bảng chuẩn đầu ra CELO.',
      suggestion: 'Bổ sung mục tiêu (2.1) và bảng chuẩn đầu ra CELO (2.2).',
    });
    sectionStatusMap['section2'] = 'missing';
  } else {
    const unmappedCelos = data.section2.celos.filter((c) => !c.ploCode?.trim());
    if (unmappedCelos.length > 0) {
      warnings.push({
        severity: 'warning',
        sectionKey: 'section2',
        code: 'CELO_MISSING_PLO',
        message: `Có ${unmappedCelos.length} chuẩn CELO chưa ánh xạ mã PLO tương ứng.`,
        suggestion: 'Xác nhận mã PLO từ khung chương trình đào tạo hoặc đánh dấu kiểm tra.',
      });
      sectionStatusMap['section2'] = 'warning';
    } else if (data.section2.celos.some((c) => c.sourceOrigin === 'ai_suggested' && !c.confirmed)) {
      sectionStatusMap['section2'] = 'ai_suggested';
      suggestions.push('Có chuẩn đầu ra CELO do AI đề xuất chưa được giảng viên xác nhận.');
    } else {
      sectionStatusMap['section2'] = 'complete';
    }
  }

  // 4. Section 3 brief description
  if (!data.section3.briefDescription || data.section3.briefDescription.trim().length < 40) {
    errors.push({
      severity: 'error',
      sectionKey: 'section3',
      code: 'SHORT_DESCRIPTION',
      message: 'Mô tả vắn tắt học phần quá ngắn hoặc chưa có nội dung.',
      suggestion: 'Viết đoạn mô tả tổng quan từ 40 ký tự trở lên nêu rõ phạm vi kiến thức và kỹ năng.',
    });
    sectionStatusMap['section3'] = 'missing';
  } else {
    sectionStatusMap['section3'] =
      data.sectionMeta['section3']?.sourceOrigin === 'ai_suggested' && !data.sectionMeta['section3']?.confirmed
        ? 'ai_suggested'
        : 'complete';
  }

  // 5. Section 4 & 5
  sectionStatusMap['section4'] =
    data.section4.teachingMethods.length > 0 && data.section4.learningMethods.length > 0
      ? 'complete'
      : 'missing';
  if (sectionStatusMap['section4'] === 'missing') {
    warnings.push({
      severity: 'warning',
      sectionKey: 'section4',
      code: 'MISSING_METHODS',
      message: 'Thiếu phương pháp giảng dạy hoặc phương pháp học tập.',
      suggestion: 'Bổ sung ít nhất 1 phương pháp giảng dạy (4.1) và 1 phương pháp học tập (4.2).',
    });
  }

  const s5Values = Object.values(data.section5).filter((v) => v && v.trim().length > 0);
  sectionStatusMap['section5'] = s5Values.length >= 5 ? 'complete' : 'warning';
  if (s5Values.length < 5) {
    warnings.push({
      severity: 'warning',
      sectionKey: 'section5',
      code: 'INCOMPLETE_STUDENT_TASKS',
      message: 'Nhiệm vụ của sinh viên chưa đầy đủ cả 7 tiêu chí theo mẫu.',
      suggestion: 'Kiểm tra đủ các mục: chuyên cần, tham gia, chuẩn bị bài, thảo luận, thực hành, làm việc nhóm, bài tập/đồ án.',
    });
  }

  // 6. Section 6 Assessment 100% weight & CELO alignment
  const totalWeight = calculateAssessmentTotalWeight(data);
  if (data.section6.assessments.length === 0) {
    errors.push({
      severity: 'error',
      sectionKey: 'section6',
      code: 'MISSING_ASSESSMENTS',
      message: 'Chưa có kế hoạch đánh giá và trọng số điểm thành phần.',
      suggestion: 'Thêm các thành phần đánh giá tại Mục 6.3 sao cho tổng trọng số bằng 100%.',
    });
    sectionStatusMap['section6'] = 'missing';
  } else if (totalWeight !== 100) {
    errors.push({
      severity: 'error',
      sectionKey: 'section6',
      code: 'ASSESSMENT_WEIGHT_NOT_100',
      message: `Tổng trọng số đánh giá hiện là ${totalWeight}% (bắt buộc phải bằng 100%).`,
      suggestion: 'Điều chỉnh cột Trọng số (%) trong bảng Kế hoạch đánh giá 6.3 để tổng đúng 100%.',
    });
    sectionStatusMap['section6'] = 'warning';
  } else {
    // Check if every CELO is assessed at least once
    const assessedText = data.section6.assessments.map((a) => a.celoCodes).join(' ');
    const unassessed = [...celoCodes].filter((code) => !assessedText.includes(code));
    if (unassessed.length > 0) {
      warnings.push({
        severity: 'warning',
        sectionKey: 'section6',
        code: 'UNASSESSED_CELO',
        message: `Các chuẩn đầu ra chưa xuất hiện trong kế hoạch đánh giá: ${unassessed.join(', ')}.`,
        suggestion: 'Gắn đầy đủ các mã CELO vào thành phần đánh giá tương ứng.',
      });
      sectionStatusMap['section6'] = 'warning';
    } else {
      sectionStatusMap['section6'] = 'complete';
    }
  }

  // 7. Section 7 References
  const totalRefs =
    data.section7.learningMaterials.length +
    data.section7.mainTextbooks.length +
    data.section7.otherReferences.length;
  if (data.section7.mainTextbooks.length === 0) {
    warnings.push({
      severity: 'warning',
      sectionKey: 'section7',
      code: 'MISSING_MAIN_TEXTBOOK',
      message: 'Chưa có Giáo trình chính tại Mục 7.2.',
      suggestion: 'Thêm ít nhất 1 giáo trình chính có đầy đủ tác giả, nhà xuất bản và năm xuất bản.',
    });
    sectionStatusMap['section7'] = totalRefs > 0 ? 'warning' : 'missing';
  } else {
    sectionStatusMap['section7'] = 'complete';
  }

  // 8. Section 8 Theory & Practice Plans
  if (data.section8.theoryPlan.length === 0) {
    errors.push({
      severity: 'error',
      sectionKey: 'section8',
      code: 'MISSING_THEORY_PLAN',
      message: 'Chưa có bảng kế hoạch giảng dạy phần lý thuyết (8.1).',
      suggestion: 'Bổ sung chi tiết nội dung giảng dạy theo tuần/buổi ở Mục 8.1.',
    });
    sectionStatusMap['section8'] = 'missing';
  } else if (data.section1.practiceHours > 0 && data.section8.practicePlan.length === 0) {
    warnings.push({
      severity: 'warning',
      sectionKey: 'section8',
      code: 'MISSING_PRACTICE_PLAN',
      message: `Học phần có ${data.section1.practiceHours} tiết thực hành nhưng bảng 8.2 đang trống.`,
      suggestion: 'Bổ sung các bài thực hành tại phòng thí nghiệm vào Mục 8.2.',
    });
    sectionStatusMap['section8'] = 'warning';
  } else {
    sectionStatusMap['section8'] = 'complete';
  }

  // 9. Section 9 & 10
  sectionStatusMap['section9'] =
    data.section9.classroom && data.section9.software ? 'complete' : 'warning';
  sectionStatusMap['section10'] =
    data.section10.authorName && data.section10.academicYear ? 'complete' : 'warning';

  // 10. Appendix 3A & 3B
  sectionStatusMap['appendix3a'] = data.appendix3a.lecturers.length > 0 ? 'complete' : 'missing';
  if (data.appendix3a.lecturers.length === 0) {
    warnings.push({
      severity: 'warning',
      sectionKey: 'appendix3a',
      code: 'MISSING_LECTURER',
      message: 'Chưa có thông tin giảng viên phụ trách ở Phụ lục 3A.',
      suggestion: 'Thêm thông tin giảng viên cơ hữu / thỉnh giảng / trợ giảng.',
    });
  }

  if (data.appendix3b.rubrics.length === 0) {
    warnings.push({
      severity: 'warning',
      sectionKey: 'appendix3b',
      code: 'MISSING_RUBRIC',
      message: 'Chưa có Rubric đánh giá chi tiết tại Phụ lục 3B.',
      suggestion: 'Tạo ít nhất 1 Rubric với 4 mức: Giỏi, Khá, Trung bình, Yếu.',
    });
    sectionStatusMap['appendix3b'] = 'missing';
  } else {
    const invalidRubrics = data.appendix3b.rubrics.filter((r) => {
      const w = r.criteria.reduce((s, c) => s + (Number(c.weightPercent) || 0), 0);
      return r.criteria.length === 0 || w !== 100;
    });
    if (invalidRubrics.length > 0) {
      warnings.push({
        severity: 'warning',
        sectionKey: 'appendix3b',
        code: 'RUBRIC_WEIGHT_MISMATCH',
        message: `${invalidRubrics.length} Rubric có tổng trọng số tiêu chí chưa bằng 100%.`,
        suggestion: 'Điều chỉnh trọng số các tiêu chí trong Phụ lục 3B để mỗi Rubric đạt 100%.',
      });
      sectionStatusMap['appendix3b'] = 'warning';
    } else {
      sectionStatusMap['appendix3b'] = 'complete';
    }
  }

  // Respect unconfirmed AI suggestions in sectionMeta
  for (const sec of FIXED_SYLLABUS_SECTIONS) {
    const meta = data.sectionMeta?.[sec.key];
    if (meta?.sourceOrigin === 'ai_suggested' && !meta.confirmed && sectionStatusMap[sec.key] === 'complete') {
      sectionStatusMap[sec.key] = 'ai_suggested';
    }
  }

  const totalSections = FIXED_SYLLABUS_SECTIONS.length;
  const completeCount = Object.values(sectionStatusMap).filter((s) => s === 'complete').length;
  const partialCount = Object.values(sectionStatusMap).filter((s) => s === 'ai_suggested' || s === 'warning').length;

  const completenessScore = Math.round(((completeCount + partialCount * 0.6) / totalSections) * 100);
  const consistencyScore = Math.max(0, 100 - errors.length * 18 - warnings.length * 6);
  const formattingScore =
    data.section8.theoryPlan.length > 0 && data.appendix3b.rubrics.length > 0 ? 98 : 82;
  const overallScore = Math.round(completenessScore * 0.4 + consistencyScore * 0.4 + formattingScore * 0.2);

  if (errors.length === 0 && warnings.length === 0) {
    suggestions.push('Đề cương đã đáp ứng đầy đủ cấu trúc 10 mục và 2 phụ lục theo biểu mẫu chuẩn.');
  } else {
    for (const err of errors) suggestions.push(err.suggestion);
    for (const warn of warnings) suggestions.push(warn.suggestion);
  }

  return {
    overallScore,
    completenessScore,
    consistencyScore,
    formattingScore,
    errors,
    warnings,
    suggestions: Array.from(new Set(suggestions)),
    sectionStatusMap,
  };
}

export interface VersionDiffItem {
  sectionKey: string;
  sectionTitle: string;
  changed: boolean;
  beforeSummary: string;
  afterSummary: string;
}

export function diffSyllabusVersions(
  before: SyllabusDocumentData,
  after: SyllabusDocumentData,
): VersionDiffItem[] {
  const summarize = (key: string, doc: SyllabusDocumentData): string => {
    switch (key) {
      case 'general_info':
        return `${doc.generalInfo.courseCode} – ${doc.generalInfo.courseNameVi} (${doc.generalInfo.programName})`;
      case 'section1':
        return `${doc.section1.credits} TC (${doc.section1.theoryHours}h LT / ${doc.section1.practiceHours}h TH / ${doc.section1.selfStudyHours}h Tự học)`;
      case 'section2':
        return `${doc.section2.objectives.length} mục tiêu, ${doc.section2.celos.length} CELO, ${doc.section2.ploMatrix.length} ánh xạ PLO`;
      case 'section3':
        return doc.section3.briefDescription.slice(0, 160) + (doc.section3.briefDescription.length > 160 ? '...' : '');
      case 'section4':
        return `${doc.section4.teachingMethods.length} PP giảng dạy, ${doc.section4.learningMethods.length} PP học tập`;
      case 'section5':
        return `Chuyên cần: ${doc.section5.attendance.slice(0, 90)}`;
      case 'section6':
        return `${doc.section6.assessments.length} thành phần (Tổng ${calculateAssessmentTotalWeight(doc)}%)`;
      case 'section7':
        return `${doc.section7.mainTextbooks.length} giáo trình chính, ${doc.section7.otherReferences.length} tài liệu tham khảo`;
      case 'section8':
        return `${doc.section8.theoryPlan.length} tuần lý thuyết, ${doc.section8.practicePlan.length} bài thực hành`;
      case 'section9':
        return `Phần mềm: ${doc.section9.software}`;
      case 'section10':
        return `Lần sửa ${doc.section10.revisionCount} (${doc.section10.lastUpdatedDate}) – ${doc.section10.revisionSummary}`;
      case 'appendix3a':
        return `${doc.appendix3a.lecturers.length} giảng viên phụ trách`;
      case 'appendix3b':
        return `${doc.appendix3b.rubrics.length} bảng Rubric đánh giá`;
      default:
        return '';
    }
  };

  return FIXED_SYLLABUS_SECTIONS.map((sec) => {
    const bVal = JSON.stringify((before as unknown as Record<string, unknown>)[sec.key] ?? {});
    const aVal = JSON.stringify((after as unknown as Record<string, unknown>)[sec.key] ?? {});
    return {
      sectionKey: sec.key,
      sectionTitle: sec.number === '0' ? sec.title : `${sec.number}. ${sec.title}`,
      changed: bVal !== aVal,
      beforeSummary: summarize(sec.key, before),
      afterSummary: summarize(sec.key, after),
    };
  });
}

export function computeScheduleAlertStatus(
  submissionDeadline: string,
  approvalStatus: string,
  todayIso: string,
): 'on_track' | 'due_soon' | 'overdue' | 'needs_update' {
  if (approvalStatus === 'Published' || approvalStatus === 'Approved') {
    return 'on_track';
  }
  const deadlineMs = Date.parse(submissionDeadline);
  const todayMs = Date.parse(todayIso);
  if (Number.isNaN(deadlineMs) || Number.isNaN(todayMs)) return 'on_track';
  const diffDays = Math.ceil((deadlineMs - todayMs) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'overdue';
  if (diffDays <= 14) return 'due_soon';
  return 'on_track';
}

export function buildExportFileName(
  courseCode: string,
  courseNameEnOrVi: string,
  academicYear: string,
  version: string,
  ext: 'docx' | 'pdf',
): string {
  const cleanCode = (courseCode || 'COURSE').replace(/[^A-Za-z0-9_-]/g, '');
  const cleanName = (courseNameEnOrVi || 'Syllabus')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]+/g, '')
    .slice(0, 32);
  const cleanYear = (academicYear || '2026-2027').replace(/[^0-9-]/g, '');
  const cleanVer = version.startsWith('V') || version.startsWith('v') ? version.toUpperCase() : `V${version}`;
  return `${cleanCode}_${cleanName}_${cleanYear}_${cleanVer}.${ext}`;
}

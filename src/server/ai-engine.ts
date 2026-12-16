import { GoogleGenAI } from '@google/genai';
import type { SyllabusDocumentData } from '../types/syllabus.ts';
import { evaluateSyllabusQuality } from '../lib/syllabus-rules.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập trong Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const VALID_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
]);

function resolveModel(requested?: string): string {
  if (requested && VALID_MODELS.has(requested)) return requested;
  return 'gemini-4-hydrogen';
}

export interface AiSynthesisResult {
  updatedData: SyllabusDocumentData;
  extractionSummary: {
    extractedSections: string[];
    aiSuggestedSections: string[];
    missingSections: string[];
    citations: Array<{ sectionKey: string; citation: string; origin: string }>;
  };
}

export async function runAiSyllabusSynthesis(params: {
  baseSyllabus: SyllabusDocumentData;
  sourceTexts: Array<{ sourceName: string; fileType: string; content: string; pdfBase64?: string }>;
  modelName?: string;
  generationMode: 'strict_extract' | 'extract_and_suggest';
}): Promise<AiSynthesisResult> {
  const ai = getGeminiClient();
  const model = resolveModel(params.modelName);

  const combinedSources = params.sourceTexts
    .map(
      (s, i) =>
        `=== NGUỒN ${i + 1}: ${s.sourceName} (${s.fileType.toUpperCase()}) ===\n${s.content.slice(0, 18000)}`,
    )
    .join('\n\n');

  const systemInstruction = `Bạn là Chuyên gia Thiết kế Chương trình Đào tạo Đại học (Curriculum Architect) tại Việt Nam.
Nhiệm vụ: Đọc kỹ các tài liệu nguồn được cung cấp và trích xuất, phân loại, chuẩn hóa nội dung vào cấu trúc Đề cương chi tiết học phần cố định (10 mục + Phụ lục 3A + Phụ lục 3B).

NGUYÊN TẮC BẮT BUỘC:
1. Không thay đổi cấu trúc các mục cố định.
2. Phân biệt rõ: thông tin trích xuất trực tiếp từ nguồn ('extracted') vs nội dung AI đề xuất bổ sung ('ai_suggested') vs thông tin còn thiếu ('missing').
3. KHÔNG tự bịa đặt mã PLO, số tín chỉ, quy định học thuật hoặc trọng số nếu không có căn cứ từ tài liệu nguồn hoặc thông tin học phần hiện có.
4. Đối với Bảng kế hoạch đánh giá (section6.assessments), kiểm tra tổng trọng số phải bằng 100% nếu có đủ căn cứ.
5. Nếu nguồn là tiếng Anh hoặc sơ sài, dịch/chuẩn hóa sang văn phong học thuật tiếng Việt chuẩn mực, giữ nguyên thuật ngữ chuyên ngành.`;

  const promptText = `Thông tin khung học phần hiện tại:
${JSON.stringify(
  {
    generalInfo: params.baseSyllabus.generalInfo,
    section1: params.baseSyllabus.section1,
  },
  null,
  2,
)}

Chế độ xử lý: ${
    params.generationMode === 'strict_extract'
      ? 'Chỉ trích xuất từ nguồn, đánh dấu Missing nếu thiếu'
      : 'Trích xuất từ nguồn và đề xuất nội dung học thuật cho các mục còn thiếu (đánh dấu ai_suggested)'
  }

Tài liệu nguồn đầu vào:
${combinedSources || '(Không có tài liệu đính kèm — hãy đề xuất khung học thuật hợp lý dựa trên thông tin học phần nếu ở chế độ extract_and_suggest)'}

Hãy trả về JSON hợp lệ khớp cấu trúc sau:
{
  "section1": { "credits": number, "theoryCredits": number, "practiceCredits": number, "theoryHours": number, "practiceHours": number, "selfStudyHours": number, "knowledgeBlock": string, "prerequisiteCourses": string, "corequisiteCourses": string, "semester": string, "languageAndMaterials": string, "managingUnit": string },
  "section2": {
    "objectives": string[],
    "celos": [{ "code": "CELO1", "description": string, "domain": "Kiến thức"|"Kỹ năng"|"Thái độ và phẩm chất đạo đức", "ploCode": string, "sourceOrigin": "extracted"|"ai_suggested", "sourceCitation": string }],
    "ploMatrix": [{ "celoCode": string, "ploCode": string, "level": "I"|"P"|"M" }]
  },
  "section3": { "briefDescription": string },
  "section4": {
    "teachingMethods": [{ "method": string, "description": string, "celoCodes": string }],
    "learningMethods": [{ "method": string, "description": string }]
  },
  "section5": { "attendance": string, "participation": string, "preparation": string, "discussion": string, "practice": string, "teamwork": string, "assignmentsAndProject": string },
  "section6": {
    "gradingScale": string,
    "rubricSummary": string,
    "assessments": [{ "component": string, "tool": string, "timing": string, "celoCodes": string, "weightPercent": number }]
  },
  "section7": {
    "learningMaterials": [{ "title": string, "author": string, "publisher": string, "year": string, "isbnOrUrl": string }],
    "mainTextbooks": [{ "title": string, "author": string, "publisher": string, "year": string, "isbnOrUrl": string }],
    "otherReferences": [{ "title": string, "author": string, "publisher": string, "year": string, "isbnOrUrl": string }]
  },
  "section8": {
    "theoryPlan": [{ "week": string, "classContent": string, "discussionContent": string, "selfStudyContent": string, "assessmentActivity": string, "celoCodes": string }],
    "practicePlan": [{ "week": string, "labTitle": string, "labContent": string, "selfStudyContent": string, "assessmentMethod": string, "celoCodes": string }]
  },
  "section9": { "classroom": string, "equipment": string, "software": string, "teachingAids": string, "learningConditions": string },
  "appendix3b": {
    "rubrics": [{
      "id": string,
      "rubricName": string,
      "assessmentMethod": string,
      "celoCodes": string,
      "criteria": [{ "criterion": string, "weightPercent": number, "excellent": string, "good": string, "average": string, "poor": string }]
    }]
  },
  "sectionOrigins": {
    "section1": { "origin": "extracted"|"ai_suggested"|"missing", "citation": string },
    "section2": { "origin": "extracted"|"ai_suggested"|"missing", "citation": string },
    "section3": { "origin": "extracted"|"ai_suggested"|"missing", "citation": string },
    "section4": { "origin": "extracted"|"ai_suggested"|"missing", "citation": string },
    "section5": { "origin": "extracted"|"ai_suggested"|"missing", "citation": string },
    "section6": { "origin": "extracted"|"ai_suggested"|"missing", "citation": string },
    "section7": { "origin": "extracted"|"ai_suggested"|"missing", "citation": string },
    "section8": { "origin": "extracted"|"ai_suggested"|"missing", "citation": string },
    "section9": { "origin": "extracted"|"ai_suggested"|"missing", "citation": string },
    "appendix3b": { "origin": "extracted"|"ai_suggested"|"missing", "citation": string }
  }
}`;

  const inputBlocks: Array<{ type: 'document'; mime_type: string; data: string } | { type: 'text'; text: string }> = [];
  for (const src of params.sourceTexts) {
    if (src.pdfBase64 && src.content.length < 400) {
      inputBlocks.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: src.pdfBase64,
      });
    }
  }
  inputBlocks.push({ type: 'text', text: promptText });

  const interaction = await ai.interactions.create({
    model,
    input: inputBlocks.length === 1 ? promptText : inputBlocks,
    system_instruction: systemInstruction,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Mô hình AI không trả về dữ liệu.');
  }

  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  const updated = structuredClone(params.baseSyllabus);

  if (parsed.section1 && typeof parsed.section1 === 'object') {
    updated.section1 = { ...updated.section1, ...(parsed.section1 as object) };
  }
  if (parsed.section2 && typeof parsed.section2 === 'object') {
    const s2 = parsed.section2 as Partial<SyllabusDocumentData['section2']>;
    if (Array.isArray(s2.objectives) && s2.objectives.length > 0) updated.section2.objectives = s2.objectives;
    if (Array.isArray(s2.celos) && s2.celos.length > 0) {
      updated.section2.celos = s2.celos.map((c) => ({ ...c, confirmed: c.sourceOrigin === 'extracted' }));
    }
    if (Array.isArray(s2.ploMatrix) && s2.ploMatrix.length > 0) updated.section2.ploMatrix = s2.ploMatrix;
  }
  if (parsed.section3 && typeof parsed.section3 === 'object') {
    const s3 = parsed.section3 as Partial<SyllabusDocumentData['section3']>;
    if (s3.briefDescription) updated.section3.briefDescription = s3.briefDescription;
  }
  if (parsed.section4 && typeof parsed.section4 === 'object') {
    const s4 = parsed.section4 as Partial<SyllabusDocumentData['section4']>;
    if (Array.isArray(s4.teachingMethods) && s4.teachingMethods.length > 0) updated.section4.teachingMethods = s4.teachingMethods;
    if (Array.isArray(s4.learningMethods) && s4.learningMethods.length > 0) updated.section4.learningMethods = s4.learningMethods;
  }
  if (parsed.section5 && typeof parsed.section5 === 'object') {
    updated.section5 = { ...updated.section5, ...(parsed.section5 as object) };
  }
  if (parsed.section6 && typeof parsed.section6 === 'object') {
    const s6 = parsed.section6 as Partial<SyllabusDocumentData['section6']>;
    if (s6.gradingScale) updated.section6.gradingScale = s6.gradingScale;
    if (s6.rubricSummary) updated.section6.rubricSummary = s6.rubricSummary;
    if (Array.isArray(s6.assessments) && s6.assessments.length > 0) updated.section6.assessments = s6.assessments;
  }
  if (parsed.section7 && typeof parsed.section7 === 'object') {
    const s7 = parsed.section7 as Partial<SyllabusDocumentData['section7']>;
    if (Array.isArray(s7.learningMaterials)) updated.section7.learningMaterials = s7.learningMaterials;
    if (Array.isArray(s7.mainTextbooks)) updated.section7.mainTextbooks = s7.mainTextbooks;
    if (Array.isArray(s7.otherReferences)) updated.section7.otherReferences = s7.otherReferences;
  }
  if (parsed.section8 && typeof parsed.section8 === 'object') {
    const s8 = parsed.section8 as Partial<SyllabusDocumentData['section8']>;
    if (Array.isArray(s8.theoryPlan) && s8.theoryPlan.length > 0) updated.section8.theoryPlan = s8.theoryPlan;
    if (Array.isArray(s8.practicePlan) && s8.practicePlan.length > 0) updated.section8.practicePlan = s8.practicePlan;
  }
  if (parsed.section9 && typeof parsed.section9 === 'object') {
    updated.section9 = { ...updated.section9, ...(parsed.section9 as object) };
  }
  if (parsed.appendix3b && typeof parsed.appendix3b === 'object') {
    const a3b = parsed.appendix3b as Partial<SyllabusDocumentData['appendix3b']>;
    if (Array.isArray(a3b.rubrics) && a3b.rubrics.length > 0) updated.appendix3b.rubrics = a3b.rubrics;
  }

  const origins = (parsed.sectionOrigins ?? {}) as Record<string, { origin?: string; citation?: string }>;
  const extractedSections: string[] = [];
  const aiSuggestedSections: string[] = [];
  const missingSections: string[] = [];
  const citations: Array<{ sectionKey: string; citation: string; origin: string }> = [];

  for (const [secKey, info] of Object.entries(origins)) {
    const origin = (info?.origin as 'extracted' | 'ai_suggested' | 'missing') || 'ai_suggested';
    const citation = info?.citation || 'Phân tích tổng hợp từ tài liệu nguồn';
    updated.sectionMeta[secKey] = {
      sourceOrigin: origin,
      sourceCitation: citation,
      confirmed: origin === 'extracted',
      aiConfidence: origin === 'extracted' ? 0.94 : 0.82,
    };
    if (origin === 'extracted') extractedSections.push(secKey);
    else if (origin === 'ai_suggested') aiSuggestedSections.push(secKey);
    else missingSections.push(secKey);
    citations.push({ sectionKey: secKey, citation, origin });
  }

  return {
    updatedData: updated,
    extractionSummary: {
      extractedSections,
      aiSuggestedSections,
      missingSections,
      citations,
    },
  };
}

export async function runSectionAiAction(params: {
  syllabus: SyllabusDocumentData;
  sectionKey: string;
  action: 'generate' | 'rewrite' | 'expand' | 'summarize' | 'check_consistency';
  sourceContext: string;
  modelName?: string;
}): Promise<{
  suggestionText: string;
  patchData?: unknown;
  consistencyIssues?: ReturnType<typeof evaluateSyllabusQuality>;
}> {
  if (params.action === 'check_consistency') {
    const report = evaluateSyllabusQuality(params.syllabus);
    return {
      suggestionText:
        report.errors.length === 0 && report.warnings.length === 0
          ? `Kiểm tra nhất quán hoàn tất: Đề cương đạt ${report.overallScore}/100 điểm, không có lỗi cấu trúc hoặc xung đột học thuật.`
          : `Phát hiện ${report.errors.length} lỗi nghiêm trọng và ${report.warnings.length} cảnh báo cần rà soát.`,
      consistencyIssues: report,
    };
  }

  const ai = getGeminiClient();
  const model = resolveModel(params.modelName);
  const currentSection = (params.syllabus as unknown as Record<string, unknown>)[params.sectionKey];

  const actionInstructionMap = {
    generate: 'Biên soạn nội dung học thuật đầy đủ, chuẩn xác cho mục này dựa trên tài liệu nguồn và thông tin học phần.',
    rewrite: 'Diễn đạt lại nội dung mục này theo văn phong học thuật chuẩn đại học, súc tích và rõ ràng hơn nhưng giữ nguyên ý nghĩa chuyên môn.',
    expand: 'Mở rộng chi tiết chuyên môn và ví dụ minh họa cho mục này mà không bịa đặt số liệu sai lệch.',
    summarize: 'Tóm tắt cô đọng những ý cốt lõi nhất của mục này để dễ theo dõi.',
  };

  const interaction = await ai.interactions.create({
    model,
    system_instruction:
      'Bạn là trợ lý biên soạn Đề cương chi tiết học phần đại học. Trả lời bằng tiếng Việt học thuật chuẩn mực, ngắn gọn và chính xác.',
    input: `Học phần: ${params.syllabus.generalInfo.courseCode} - ${params.syllabus.generalInfo.courseNameVi}
Mục đang chỉnh sửa: ${params.sectionKey}
Yêu cầu: ${actionInstructionMap[params.action]}

Nội dung hiện tại:
${JSON.stringify(currentSection, null, 2)}

Ngữ cảnh tài liệu nguồn:
${params.sourceContext.slice(0, 8000) || '(Không có tài liệu bổ sung)'}

Trả về JSON gồm: { "suggestionText": string, "updatedSection": object_hoac_null_neu_chi_goi_y }`,
    store: false,
    response_format: { type: 'text', mime_type: 'application/json' },
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as { suggestionText?: string; updatedSection?: unknown };
  return {
    suggestionText: parsed.suggestionText || 'Đã hoàn tất phân tích gợi ý cho mục này.',
    patchData: parsed.updatedSection ?? undefined,
  };
}

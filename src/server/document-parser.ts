import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';
import { inspectDocxTemplate } from './docx-engine.ts';

export interface ParsedSourceDocument {
  extractedText: string;
  fileType: 'docx' | 'pdf' | 'text';
  chunks: Array<{
    chunkIndex: number;
    sectionHint: string;
    content: string;
    pageOrParagraph: string;
    tokenCount: number;
  }>;
  metadata: {
    tableCount?: number;
    paragraphCount?: number;
    pageCount?: number;
    needsOcrFallback?: boolean;
    headings?: string[];
  };
}

function classifySectionHint(text: string): string {
  const lower = text.toLowerCase();
  if (/mã học phần|số tín chỉ|tiên quyết|học kỳ|đơn vị phụ trách/.test(lower)) return 'section1';
  if (/mục tiêu|celo|plo|elo|chuẩn đầu ra/.test(lower)) return 'section2';
  if (/mô tả vắn tắt|tổng quan học phần|course description/.test(lower)) return 'section3';
  if (/phương pháp giảng dạy|phương pháp học tập|teaching method/.test(lower)) return 'section4';
  if (/nhiệm vụ của sinh viên|chuyên cần|thái độ/.test(lower)) return 'section5';
  if (/đánh giá|thang điểm|trọng số|assessment|thi giữa kỳ|cuối kỳ/.test(lower)) return 'section6';
  if (/giáo trình|tài liệu tham khảo|textbook|reference/.test(lower)) return 'section7';
  if (/tuần|buổi|lý thuyết|thực hành|phòng thí nghiệm|lab|weekly/.test(lower)) return 'section8';
  if (/phòng học|thiết bị|phần mềm|yêu cầu/.test(lower)) return 'section9';
  if (/biên soạn|cập nhật|trưởng khoa|bộ môn/.test(lower)) return 'section10';
  if (/giảng viên cơ hữu|thỉnh giảng|trợ giảng|phụ lục 3a/.test(lower)) return 'appendix3a';
  if (/rubric|mức giỏi|mức khá|tiêu chí đánh giá|phụ lục 3b/.test(lower)) return 'appendix3b';
  return 'general_info';
}

export function chunkTextIntoSections(
  text: string,
  sourceName: string,
): ParsedSourceDocument['chunks'] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/).filter((b) => b.trim().length > 0);
  const chunks: ParsedSourceDocument['chunks'] = [];
  let buffer = '';
  let idx = 0;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i].trim();
    if (buffer.length + block.length > 1100 && buffer.length > 0) {
      chunks.push({
        chunkIndex: idx,
        sectionHint: classifySectionHint(buffer),
        content: buffer,
        pageOrParagraph: `${sourceName} · Đoạn ${idx + 1}`,
        tokenCount: Math.ceil(buffer.split(/\s+/).length * 1.3),
      });
      idx++;
      buffer = block;
    } else {
      buffer = buffer ? `${buffer}\n\n${block}` : block;
    }
  }

  if (buffer) {
    chunks.push({
      chunkIndex: idx,
      sectionHint: classifySectionHint(buffer),
      content: buffer,
      pageOrParagraph: `${sourceName} · Đoạn ${idx + 1}`,
      tokenCount: Math.ceil(buffer.split(/\s+/).length * 1.3),
    });
  }

  return chunks;
}

export async function parseUploadedDocument(
  buffer: Buffer,
  fileName: string,
  mimeType: string,
): Promise<ParsedSourceDocument> {
  const lowerName = fileName.toLowerCase();

  if (lowerName.endsWith('.docx') || mimeType.includes('wordprocessingml')) {
    const raw = await mammoth.extractRawText({ buffer });
    let inspectedMeta: ParsedSourceDocument['metadata'] = {};
    try {
      const inspected = await inspectDocxTemplate(buffer);
      inspectedMeta = {
        tableCount: inspected.tableCount,
        paragraphCount: inspected.paragraphCount,
        headings: inspected.headingsPreview,
      };
    } catch {
      // Non-fatal if DOCX structure inspection hits an unusual zip layout
    }

    const extractedText = raw.value.trim();
    return {
      extractedText,
      fileType: 'docx',
      chunks: chunkTextIntoSections(extractedText, fileName),
      metadata: inspectedMeta,
    };
  }

  if (lowerName.endsWith('.pdf') || mimeType.includes('pdf')) {
    const uint8 = new Uint8Array(buffer);
    const pdf = await getDocumentProxy(uint8);
    const result = await extractText(pdf, { mergePages: false });
    const pages = Array.isArray(result.text) ? result.text : [String(result.text ?? '')];
    const extractedText = pages
      .map((pageTxt, idx) => `[Trang ${idx + 1}]\n${pageTxt.trim()}`)
      .join('\n\n')
      .trim();

    return {
      extractedText,
      fileType: 'pdf',
      chunks: chunkTextIntoSections(extractedText, fileName),
      metadata: {
        pageCount: result.totalPages ?? pages.length,
        needsOcrFallback: extractedText.replace(/\[Trang \d+\]/g, '').trim().length < 80,
      },
    };
  }

  const text = buffer.toString('utf8').trim();
  return {
    extractedText: text,
    fileType: 'text',
    chunks: chunkTextIntoSections(text, fileName),
    metadata: {},
  };
}

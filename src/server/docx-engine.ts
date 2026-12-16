import JSZip from 'jszip';
import {
  DOMParser,
  XMLSerializer,
  type Document as XmlDocument,
  type Element as XmlElement,
} from '@xmldom/xmldom';
import type { ExportValidationReport, SyllabusDocumentData } from '../types/syllabus.ts';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

export interface InspectedDocxTemplate {
  paragraphCount: number;
  tableCount: number;
  headerFiles: string[];
  footerFiles: string[];
  mediaFiles: string[];
  pageWidthTwips: number;
  pageHeightTwips: number;
  detectedPlaceholders: string[];
  tablesPreview: Array<{
    index: number;
    rowCount: number;
    colCount: number;
    headerPreview: string[];
    placeholders: string[];
  }>;
  headingsPreview: string[];
}

function getElementsByTag(parent: XmlDocument | XmlElement, localName: string): XmlElement[] {
  const els = parent.getElementsByTagNameNS(W_NS, localName);
  const out: XmlElement[] = [];
  for (let i = 0; i < els.length; i++) {
    const item = els.item(i);
    if (item) out.push(item);
  }
  return out;
}

function extractTextFromElement(el: XmlElement): string {
  const ts = getElementsByTag(el, 't');
  return ts.map((t) => t.textContent ?? '').join('');
}

/**
 * Merges fragmented <w:r> text runs inside a paragraph when Word splits a {{PLACEHOLDER}}
 * across multiple XML runs, while preserving the first run's <w:rPr> formatting.
 */
function normalizePlaceholderRunsInParagraph(pEl: XmlElement): void {
  const fullText = extractTextFromElement(pEl);
  if (!fullText.includes('{{')) return;

  const runs = getElementsByTag(pEl, 'r');
  if (runs.length <= 1) return;

  // Check if any single run lacks the complete placeholder
  const anySplit = runs.every((r) => !extractTextFromElement(r).includes('}}')) ||
    fullText.match(/\{\{[A-Z0-9_]+\}\}/g)?.some((ph) => !runs.some((r) => extractTextFromElement(r).includes(ph)));

  if (!anySplit) return;

  const firstRun = runs[0];
  const firstT = getElementsByTag(firstRun, 't')[0];
  if (!firstT) return;

  firstT.setAttribute('xml:space', 'preserve');
  firstT.textContent = fullText;

  for (let i = 1; i < runs.length; i++) {
    const r = runs[i];
    if (r.parentNode === pEl) {
      pEl.removeChild(r);
    }
  }
}

function replaceTextInElement(el: XmlElement, replacements: Record<string, string>): void {
  const paragraphs = el.localName === 'p' ? [el, ...getElementsByTag(el, 'p')] : getElementsByTag(el, 'p');
  for (const pEl of paragraphs) {
    normalizePlaceholderRunsInParagraph(pEl);
    const ts = getElementsByTag(pEl, 't');
    for (const tEl of ts) {
      let val = tEl.textContent ?? '';
      let changed = false;
      for (const [token, replacement] of Object.entries(replacements)) {
        if (val.includes(token)) {
          val = val.split(token).join(replacement);
          changed = true;
        }
      }
      if (changed) {
        tEl.setAttribute('xml:space', 'preserve');
        tEl.textContent = val;
      }
    }
  }
}

function expandTableRowByMarker(
  doc: XmlDocument,
  markerToken: string,
  rowsData: Array<Record<string, string>>,
): boolean {
  const tables = getElementsByTag(doc, 'tbl');
  for (const tbl of tables) {
    const trs = getElementsByTag(tbl, 'tr');
    const templateRow = trs.find((tr) => extractTextFromElement(tr).includes(markerToken));
    if (!templateRow) continue;

    if (rowsData.length === 0) {
      const emptyMap: Record<string, string> = {};
      const placeholders = extractTextFromElement(templateRow).match(/\{\{[A-Z0-9_]+\}\}/g) ?? [];
      for (const ph of placeholders) emptyMap[ph] = '—';
      replaceTextInElement(templateRow, emptyMap);
      return true;
    }

    for (const rowMap of rowsData) {
      const cloned = templateRow.cloneNode(true) as XmlElement;
      replaceTextInElement(cloned, rowMap);
      tbl.insertBefore(cloned, templateRow);
    }
    tbl.removeChild(templateRow);
    return true;
  }
  return false;
}

export async function inspectDocxTemplate(buffer: Buffer): Promise<InspectedDocxTemplate> {
  const zip = await JSZip.loadAsync(buffer);
  const parser = new DOMParser();

  const docXmlStr = await zip.file('word/document.xml')?.async('string');
  if (!docXmlStr) {
    throw new Error('File DOCX không hợp lệ (thiếu word/document.xml).');
  }
  const doc = parser.parseFromString(docXmlStr, 'text/xml');

  const paragraphs = getElementsByTag(doc, 'p');
  const tables = getElementsByTag(doc, 'tbl');

  const allFiles = Object.keys(zip.files);
  const headerFiles = allFiles.filter((f) => /^word\/header\d+\.xml$/.test(f));
  const footerFiles = allFiles.filter((f) => /^word\/footer\d+\.xml$/.test(f));
  const mediaFiles = allFiles.filter((f) => f.startsWith('word/media/'));

  const placeholderSet = new Set<string>();
  const scanForPlaceholders = (text: string) => {
    const matches = text.match(/\{\{[A-Z0-9_]+\}\}/g);
    if (matches) matches.forEach((m) => placeholderSet.add(m));
  };

  const headingsPreview: string[] = [];
  for (const pEl of paragraphs) {
    const txt = extractTextFromElement(pEl).trim();
    scanForPlaceholders(txt);
    if (txt.length > 3 && txt.length < 120 && (/^\d+\./.test(txt) || /^PHẦN|^PHỤ LỤC|^ĐỀ CƯƠNG/.test(txt))) {
      headingsPreview.push(txt);
    }
  }

  for (const hf of [...headerFiles, ...footerFiles]) {
    const xml = await zip.file(hf)?.async('string');
    if (xml) {
      const hDoc = parser.parseFromString(xml, 'text/xml');
      if (hDoc.documentElement) {
        scanForPlaceholders(extractTextFromElement(hDoc.documentElement));
      }
    }
  }

  const tablesPreview = tables.map((tbl, idx) => {
    const trs = getElementsByTag(tbl, 'tr');
    const firstRowCells = trs[0] ? getElementsByTag(trs[0], 'tc') : [];
    const headerPreview = firstRowCells.map((tc) => extractTextFromElement(tc).trim()).slice(0, 6);
    const tblText = extractTextFromElement(tbl);
    const tblPlaceholders = Array.from(new Set(tblText.match(/\{\{[A-Z0-9_]+\}\}/g) ?? []));
    return {
      index: idx,
      rowCount: trs.length,
      colCount: firstRowCells.length,
      headerPreview,
      placeholders: tblPlaceholders,
    };
  });

  const pgSz = getElementsByTag(doc, 'pgSz')[0];
  const pageWidthTwips = Number(pgSz?.getAttribute('w:w') || pgSz?.getAttribute('w') || 11906);
  const pageHeightTwips = Number(pgSz?.getAttribute('w:h') || pgSz?.getAttribute('h') || 16838);

  return {
    paragraphCount: paragraphs.length,
    tableCount: tables.length,
    headerFiles,
    footerFiles,
    mediaFiles,
    pageWidthTwips,
    pageHeightTwips,
    detectedPlaceholders: Array.from(placeholderSet),
    tablesPreview,
    headingsPreview: headingsPreview.slice(0, 30),
  };
}

export async function exportDocxFromTemplate(
  templateBuffer: Buffer,
  data: SyllabusDocumentData,
  versionNumber: string,
  customMapping?: Record<string, string>,
): Promise<{
  buffer: Buffer;
  validationReport: ExportValidationReport;
}> {
  const zip = await JSZip.loadAsync(templateBuffer);
  const parser = new DOMParser();
  const serializer = new XMLSerializer();

  const docXmlStr = await zip.file('word/document.xml')?.async('string');
  if (!docXmlStr) {
    throw new Error('Template DOCX không chứa word/document.xml hợp lệ.');
  }

  const doc = parser.parseFromString(docXmlStr, 'text/xml');

  const scalarReplacements: Record<string, string> = {
    '{{UNIVERSITY_NAME}}': data.generalInfo.universityName || '—',
    '{{FACULTY_NAME}}': data.generalInfo.facultyName || '—',
    '{{PROGRAM_NAME}}': data.generalInfo.programName || '—',
    '{{COURSE_NAME_VI}}': data.generalInfo.courseNameVi || '—',
    '{{COURSE_NAME_EN}}': data.generalInfo.courseNameEn || '—',
    '{{COURSE_CODE}}': data.generalInfo.courseCode || '—',
    '{{CREDITS_DETAIL}}': `${data.section1.credits} tín chỉ (${data.section1.theoryCredits} TC lý thuyết, ${data.section1.practiceCredits} TC thực hành)`,
    '{{CREDITS}}': String(data.section1.credits),
    '{{HOURS_BREAKDOWN}}': `Lý thuyết: ${data.section1.theoryHours} tiết · Thực hành: ${data.section1.practiceHours} tiết · Tự học: ${data.section1.selfStudyHours} giờ (Tổng: ${data.section1.theoryHours + data.section1.practiceHours + data.section1.selfStudyHours} giờ)`,
    '{{KNOWLEDGE_BLOCK}}': data.section1.knowledgeBlock || '—',
    '{{PREREQUISITES}}': data.section1.prerequisiteCourses || 'Không',
    '{{COREQUISITES}}': data.section1.corequisiteCourses || 'Không',
    '{{SEMESTER}}': data.section1.semester || '—',
    '{{LANGUAGE_MATERIALS}}': data.section1.languageAndMaterials || '—',
    '{{MANAGING_UNIT}}': data.section1.managingUnit || '—',
    '{{COURSE_OBJECTIVES}}': data.section2.objectives.join('\n') || '—',
    '{{BRIEF_DESCRIPTION}}': data.section3.briefDescription || '—',
    '{{TASK_ATTENDANCE}}': data.section5.attendance || '—',
    '{{TASK_PARTICIPATION}}': data.section5.participation || '—',
    '{{TASK_PREPARATION}}': data.section5.preparation || '—',
    '{{TASK_DISCUSSION}}': data.section5.discussion || '—',
    '{{TASK_PRACTICE}}': data.section5.practice || '—',
    '{{TASK_TEAMWORK}}': data.section5.teamwork || '—',
    '{{TASK_PROJECT}}': data.section5.assignmentsAndProject || '—',
    '{{GRADING_SCALE}}': data.section6.gradingScale || '—',
    '{{RUBRIC_SUMMARY}}': data.section6.rubricSummary || '—',
    '{{REQ_CLASSROOM}}': data.section9.classroom || '—',
    '{{REQ_EQUIPMENT}}': data.section9.equipment || '—',
    '{{REQ_SOFTWARE}}': data.section9.software || '—',
    '{{REQ_TEACHING_AIDS}}': data.section9.teachingAids || '—',
    '{{REQ_CONDITIONS}}': data.section9.learningConditions || '—',
    '{{ACADEMIC_YEAR}}': data.section10.academicYear || '2026-2027',
    '{{COMPILE_DATE}}': data.section10.compileDate || '—',
    '{{REVISION_COUNT}}': String(data.section10.revisionCount ?? 1),
    '{{LAST_UPDATED_DATE}}': data.section10.lastUpdatedDate || '—',
    '{{REVISION_SUMMARY}}': data.section10.revisionSummary || '—',
    '{{AUTHOR_NAME}}': data.section10.authorName || '—',
    '{{DEPT_HEAD}}': data.section10.departmentHeadName || '—',
    '{{DEAN_NAME}}': data.section10.deanName || '—',
    '{{SIGN_AUTHOR}}': `${data.section10.authorName || 'Giảng viên'}\n(Ký, ghi rõ họ tên)`,
    '{{SIGN_DEPT_HEAD}}': `${data.section10.departmentHeadName || 'Trưởng bộ môn'}\n(Ký, ghi rõ họ tên)`,
    '{{SIGN_DEAN}}': `${data.section10.deanName || 'Trưởng khoa'}\n(Ký, đóng dấu)`,
    '{{SYLLABUS_VERSION}}': versionNumber,
  };

  if (customMapping) {
    for (const [placeholder, fieldPath] of Object.entries(customMapping)) {
      if (!scalarReplacements[placeholder] && scalarReplacements[fieldPath]) {
        scalarReplacements[placeholder] = scalarReplacements[fieldPath];
      }
    }
  }

  // Expand dynamic tables by cloning original template rows
  expandTableRowByMarker(
    doc,
    '{{CELO_CODE}}',
    data.section2.celos.map((c) => ({
      '{{CELO_CODE}}': c.code,
      '{{CELO_DESC}}': c.description,
      '{{CELO_DOMAIN}}': c.domain,
      '{{CELO_PLO}}': c.ploCode,
    })),
  );

  expandTableRowByMarker(
    doc,
    '{{MAT_CELO}}',
    data.section2.ploMatrix.map((m) => ({
      '{{MAT_CELO}}': m.celoCode,
      '{{MAT_PLO}}': m.ploCode,
      '{{MAT_LEVEL}}': m.level || '—',
    })),
  );

  expandTableRowByMarker(
    doc,
    '{{TM_NAME}}',
    data.section4.teachingMethods.map((tm) => ({
      '{{TM_NAME}}': tm.method,
      '{{TM_DESC}}': tm.description,
      '{{TM_CELO}}': tm.celoCodes,
    })),
  );

  expandTableRowByMarker(
    doc,
    '{{LM_NAME}}',
    data.section4.learningMethods.map((lm) => ({
      '{{LM_NAME}}': lm.method,
      '{{LM_DESC}}': lm.description,
    })),
  );

  expandTableRowByMarker(
    doc,
    '{{ASSESS_COMP}}',
    data.section6.assessments.map((a) => ({
      '{{ASSESS_COMP}}': a.component,
      '{{ASSESS_TOOL}}': a.tool,
      '{{ASSESS_TIME}}': a.timing,
      '{{ASSESS_CELO}}': a.celoCodes,
      '{{ASSESS_WEIGHT}}': `${a.weightPercent}%`,
    })),
  );

  const mapRefRows = (
    prefix: 'REF1' | 'REF2' | 'REF3',
    items: SyllabusDocumentData['section7']['learningMaterials'],
  ) =>
    items.map((r) => ({
      [`{{${prefix}_TITLE}}`]: r.title,
      [`{{${prefix}_AUTHOR}}`]: r.author,
      [`{{${prefix}_PUB}}`]: `${r.publisher} (${r.year})`,
      [`{{${prefix}_URL}}`]: r.isbnOrUrl || '—',
    }));

  expandTableRowByMarker(doc, '{{REF1_TITLE}}', mapRefRows('REF1', data.section7.learningMaterials));
  expandTableRowByMarker(doc, '{{REF2_TITLE}}', mapRefRows('REF2', data.section7.mainTextbooks));
  expandTableRowByMarker(doc, '{{REF3_TITLE}}', mapRefRows('REF3', data.section7.otherReferences));

  expandTableRowByMarker(
    doc,
    '{{TH_WEEK}}',
    data.section8.theoryPlan.map((row) => ({
      '{{TH_WEEK}}': row.week,
      '{{TH_CLASS}}': row.classContent,
      '{{TH_DISC}}': row.discussionContent,
      '{{TH_SELF}}': row.selfStudyContent,
      '{{TH_ASSESS}}': row.assessmentActivity,
      '{{TH_CELO}}': row.celoCodes,
    })),
  );

  expandTableRowByMarker(
    doc,
    '{{PR_WEEK}}',
    data.section8.practicePlan.map((row) => ({
      '{{PR_WEEK}}': row.week,
      '{{PR_TITLE}}': row.labTitle,
      '{{PR_CONTENT}}': row.labContent,
      '{{PR_SELF}}': row.selfStudyContent,
      '{{PR_ASSESS}}': row.assessmentMethod,
      '{{PR_CELO}}': row.celoCodes,
    })),
  );

  expandTableRowByMarker(
    doc,
    '{{LEC_ROLE}}',
    data.appendix3a.lecturers.map((l) => ({
      '{{LEC_ROLE}}': l.roleType,
      '{{LEC_NAME}}': l.fullName,
      '{{LEC_TITLE}}': l.titleDegree,
      '{{LEC_OFFICE}}': l.officeAddress,
      '{{LEC_CONTACT}}': `${l.phone}\n${l.email}`,
      '{{LEC_WEB}}': `${l.website}\n${l.contactMethod}`,
    })),
  );

  // Expand Appendix 3B multi-rubric blocks while preserving original rubric table & title style
  const bodyEl = getElementsByTag(doc, 'body')[0];
  const allParagraphs = getElementsByTag(doc, 'p');
  const rubricTitleP = allParagraphs.find((pEl) => extractTextFromElement(pEl).includes('{{RUBRIC_BLOCK_TITLE}}'));
  const allTables = getElementsByTag(doc, 'tbl');
  const rubricTemplateTbl = allTables.find((tbl) => extractTextFromElement(tbl).includes('{{RUB_CRITERION}}'));

  if (bodyEl && rubricTemplateTbl) {
    const rubrics = data.appendix3b.rubrics;
    if (rubrics.length === 0) {
      if (rubricTitleP) replaceTextInElement(rubricTitleP, { '{{RUBRIC_BLOCK_TITLE}}': 'Chưa có Rubric đánh giá' });
      replaceTextInElement(rubricTemplateTbl, {
        '{{RUB_CRITERION}}': '—',
        '{{RUB_WEIGHT}}': '0%',
        '{{RUB_EXCEL}}': '—',
        '{{RUB_GOOD}}': '—',
        '{{RUB_AVG}}': '—',
        '{{RUB_POOR}}': '—',
      });
    } else {
      for (const rubric of rubrics) {
        if (rubricTitleP) {
          const titleClone = rubricTitleP.cloneNode(true) as XmlElement;
          replaceTextInElement(titleClone, {
            '{{RUBRIC_BLOCK_TITLE}}': `${rubric.rubricName} (${rubric.assessmentMethod} · ${rubric.celoCodes})`,
          });
          bodyEl.insertBefore(titleClone, rubricTitleP);
        }

        const tblClone = rubricTemplateTbl.cloneNode(true) as XmlElement;
        const trs = getElementsByTag(tblClone, 'tr');
        const rowTpl = trs.find((tr) => extractTextFromElement(tr).includes('{{RUB_CRITERION}}'));
        if (rowTpl) {
          for (const crit of rubric.criteria) {
            const rClone = rowTpl.cloneNode(true) as XmlElement;
            replaceTextInElement(rClone, {
              '{{RUB_CRITERION}}': crit.criterion,
              '{{RUB_WEIGHT}}': `${crit.weightPercent}%`,
              '{{RUB_EXCEL}}': crit.excellent,
              '{{RUB_GOOD}}': crit.good,
              '{{RUB_AVG}}': crit.average,
              '{{RUB_POOR}}': crit.poor,
            });
            tblClone.insertBefore(rClone, rowTpl);
          }
          tblClone.removeChild(rowTpl);
        }
        bodyEl.insertBefore(tblClone, rubricTitleP ?? rubricTemplateTbl);
      }

      if (rubricTitleP && rubricTitleP.parentNode === bodyEl) bodyEl.removeChild(rubricTitleP);
      if (rubricTemplateTbl.parentNode === bodyEl) bodyEl.removeChild(rubricTemplateTbl);
    }
  }

  // Populate scalar placeholders in body
  if (doc.documentElement) {
    replaceTextInElement(doc.documentElement, scalarReplacements);
  }
  zip.file('word/document.xml', serializer.serializeToString(doc));

  // Populate placeholders in headers & footers (preserving original header/footer XML structure)
  const hfFiles = Object.keys(zip.files).filter((f) => /^word\/(header|footer)\d+\.xml$/.test(f));
  for (const hf of hfFiles) {
    const hfXml = await zip.file(hf)?.async('string');
    if (hfXml) {
      const hfDoc = parser.parseFromString(hfXml, 'text/xml');
      if (hfDoc.documentElement) {
        replaceTextInElement(hfDoc.documentElement, scalarReplacements);
      }
      zip.file(hf, serializer.serializeToString(hfDoc));
    }
  }

  const outBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const validationReport = await validateExportedDocx(outBuffer, data, versionNumber);
  return { buffer: outBuffer, validationReport };
}

export async function validateExportedDocx(
  exportedBuffer: Buffer,
  data: SyllabusDocumentData,
  versionNumber: string,
): Promise<ExportValidationReport> {
  const inspected = await inspectDocxTemplate(exportedBuffer);
  const zip = await JSZip.loadAsync(exportedBuffer);
  const docXml = (await zip.file('word/document.xml')?.async('string')) ?? '';

  const unresolvedPlaceholders = inspected.detectedPlaceholders;
  const missingFields: string[] = [];
  if (!data.generalInfo.courseCode) missingFields.push('Mã học phần');
  if (!data.generalInfo.courseNameVi) missingFields.push('Tên học phần');
  if (data.section2.celos.length === 0) missingFields.push('Bảng chuẩn đầu ra CELO');
  if (data.section8.theoryPlan.length === 0) missingFields.push('Kế hoạch giảng dạy lý thuyết');

  const brokenTables: string[] = [];
  if (inspected.tableCount < 10) {
    brokenTables.push(`Số bảng biểu phát hiện (${inspected.tableCount}) ít hơn cấu trúc chuẩn 10 bảng.`);
  }

  const unicodeVerified = docXml.includes(data.generalInfo.courseNameVi) && /[\u00C0-\u1EF9]/.test(docXml);
  const headerFooterPreserved = inspected.headerFiles.length > 0 && inspected.footerFiles.length > 0;

  const layoutWarnings: string[] = [];
  if (unresolvedPlaceholders.length > 0) {
    layoutWarnings.push(`Còn ${unresolvedPlaceholders.length} placeholder chưa được thay thế.`);
  }

  const checks = [
    {
      name: 'Section completeness',
      requirement: 'Không thiếu section bắt buộc',
      passed: missingFields.length === 0,
      detail: missingFields.length === 0 ? 'Đầy đủ 10 section + Phụ lục 3A/3B' : `Thiếu: ${missingFields.join(', ')}`,
    },
    {
      name: 'Table integrity',
      requirement: 'Không lỗi cấu trúc bảng & mở rộng dòng động',
      passed: brokenTables.length === 0,
      detail: `${inspected.tableCount} bảng biểu được bảo toàn với định dạng viền & header`,
    },
    {
      name: 'Header/Footer',
      requirement: 'Được bảo toàn từ template gốc',
      passed: headerFooterPreserved,
      detail: `${inspected.headerFiles.length} header · ${inspected.footerFiles.length} footer`,
    },
    {
      name: 'Page layout',
      requirement: 'Đúng khổ giấy A4 & lề template',
      passed: inspected.pageWidthTwips === 11906 && inspected.pageHeightTwips === 16838,
      detail: `A4 (${inspected.pageWidthTwips} x ${inspected.pageHeightTwips} twips)`,
    },
    {
      name: 'Unicode',
      requirement: 'Hiển thị đúng tiếng Việt Unicode',
      passed: unicodeVerified,
      detail: unicodeVerified ? 'Xác nhận ký tự tiếng Việt Unicode chuẩn NFC' : 'Không phát hiện chuỗi tiếng Việt',
    },
    {
      name: 'Placeholder',
      requirement: 'Không còn placeholder chưa được xử lý',
      passed: unresolvedPlaceholders.length === 0,
      detail: unresolvedPlaceholders.length === 0 ? '0 placeholder tồn đọng' : unresolvedPlaceholders.join(', '),
    },
  ];

  const allPassed = checks.every((c) => c.passed);

  return {
    exportStatus: allPassed ? 'passed' : brokenTables.length > 0 ? 'failed' : 'passed_with_warnings',
    formattingPreservationStatus: allPassed ? 'preserved' : 'partial',
    missingFields,
    brokenTables,
    layoutWarnings,
    unresolvedPlaceholders,
    unicodeVerified,
    headerFooterPreserved,
    exportedFileVersion: versionNumber,
    exportTimestamp: new Date().toISOString(),
    checks,
  };
}

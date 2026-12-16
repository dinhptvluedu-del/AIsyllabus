import test from 'node:test';
import assert from 'node:assert/strict';
import { REFERENCE_SYLLABUS_71SEWE30034 } from '../lib/template-schema.ts';
import { createReferenceDocxTemplateBuffer } from './ooxml-template-builder.ts';
import { exportDocxFromTemplate, inspectDocxTemplate } from './docx-engine.ts';
import { generateSyllabusPdfBuffer } from './pdf-engine.ts';

test('OOXML template preservation exports valid DOCX with 0 unresolved placeholders', async () => {
  const tplBuf = await createReferenceDocxTemplateBuffer();
  const inspected = await inspectDocxTemplate(tplBuf);
  assert.ok(inspected.tableCount >= 12);
  assert.ok(inspected.detectedPlaceholders.includes('{{COURSE_CODE}}'));

  const { buffer, validationReport } = await exportDocxFromTemplate(
    tplBuf,
    REFERENCE_SYLLABUS_71SEWE30034,
    'V1.0',
  );
  assert.ok(buffer.length > 5000);
  assert.equal(validationReport.exportStatus, 'passed');
  assert.equal(validationReport.unresolvedPlaceholders.length, 0);
  assert.equal(validationReport.unicodeVerified, true);
  assert.equal(validationReport.headerFooterPreserved, true);
});

test('PDF generator produces valid Unicode PDF buffer', async () => {
  const pdfBuf = await generateSyllabusPdfBuffer(REFERENCE_SYLLABUS_71SEWE30034, 'V1.0');
  assert.ok(pdfBuf.length > 5000);
  assert.equal(pdfBuf.subarray(0, 5).toString('utf8'), '%PDF-');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { REFERENCE_SYLLABUS_71SEWE30034 } from './template-schema.ts';
import {
  buildExportFileName,
  calculateAssessmentTotalWeight,
  computeScheduleAlertStatus,
  diffSyllabusVersions,
  evaluateSyllabusQuality,
  validateCreditHours,
} from './syllabus-rules.ts';

test('reference syllabus 71SEWE30034 passes assessment 100% and credit-hour consistency', () => {
  const weight = calculateAssessmentTotalWeight(REFERENCE_SYLLABUS_71SEWE30034);
  assert.equal(weight, 100);

  const hours = validateCreditHours(REFERENCE_SYLLABUS_71SEWE30034);
  assert.equal(hours.valid, true);
  assert.equal(hours.actualTotalHours, 150);

  const quality = evaluateSyllabusQuality(REFERENCE_SYLLABUS_71SEWE30034);
  assert.equal(quality.errors.length, 0);
  assert.ok(quality.overallScore >= 90);
});

test('quality evaluator catches assessment weight != 100% and missing CELOs', () => {
  const broken = structuredClone(REFERENCE_SYLLABUS_71SEWE30034);
  broken.section6.assessments[0].weightPercent = 5; // total becomes 95%
  broken.section2.celos = [];

  const quality = evaluateSyllabusQuality(broken);
  assert.ok(quality.errors.some((e) => e.code === 'ASSESSMENT_WEIGHT_NOT_100'));
  assert.ok(quality.errors.some((e) => e.code === 'MISSING_CELO'));
});

test('diffSyllabusVersions identifies modified sections accurately', () => {
  const updated = structuredClone(REFERENCE_SYLLABUS_71SEWE30034);
  updated.section3.briefDescription = 'Mô tả học phần đã được cập nhật cho năm học mới 2026-2027 với chuẩn đầu ra mới.';

  const diffs = diffSyllabusVersions(REFERENCE_SYLLABUS_71SEWE30034, updated);
  const sec3 = diffs.find((d) => d.sectionKey === 'section3');
  const sec1 = diffs.find((d) => d.sectionKey === 'section1');
  assert.equal(sec3?.changed, true);
  assert.equal(sec1?.changed, false);
});

test('schedule alert status and export filename formatting work deterministically', () => {
  assert.equal(computeScheduleAlertStatus('2026-12-01', 'Draft', '2026-12-15'), 'overdue');
  assert.equal(computeScheduleAlertStatus('2026-12-20', 'Draft', '2026-12-15'), 'due_soon');
  assert.equal(computeScheduleAlertStatus('2026-12-01', 'Published', '2026-12-15'), 'on_track');

  const fileName = buildExportFileName('71SEWE30034', 'Web Design', '2026-2027', '1.0', 'docx');
  assert.equal(fileName, '71SEWE30034_WebDesign_2026-2027_V1.0.docx');
});

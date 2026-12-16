import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FilePlus2,
  History,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FIXED_SYLLABUS_SECTIONS } from '../lib/template-schema.ts';
import { calculateAssessmentTotalWeight, evaluateSyllabusQuality, validateCreditHours } from '../lib/syllabus-rules.ts';
import type { SyllabusDocumentData } from '../types/syllabus.ts';
import type { SourceDocumentRecord, SyllabusRecord, SyllabusVersionRecord } from '../types/app.ts';

interface SyllabusEditorViewProps {
  syllabus: SyllabusRecord;
  versions: SyllabusVersionRecord[];
  documents: SourceDocumentRecord[];
  isAuthenticated: boolean;
  onSaveData: (data: SyllabusDocumentData, opts?: { createNewVersion?: boolean; changeSummary?: string }) => Promise<void>;
  onSubmitReview: () => Promise<void>;
  onOpenExport: () => void;
  onUploadSource: (files: File[], rawText: string) => Promise<void>;
  onRunAiSectionAction: (
    sectionKey: string,
    action: 'generate' | 'rewrite' | 'expand' | 'summarize' | 'check_consistency',
    currentData: SyllabusDocumentData,
  ) => Promise<{ suggestionText: string; patchData?: unknown }>;
}

export const SyllabusEditorView: React.FC<SyllabusEditorViewProps> = ({
  syllabus,
  versions,
  documents,
  isAuthenticated,
  onSaveData,
  onSubmitReview,
  onOpenExport,
  onUploadSource,
  onRunAiSectionAction,
}) => {
  const [data, setData] = useState<SyllabusDocumentData>(() => structuredClone(syllabus.syllabusDataJson));
  const [activeSection, setActiveSection] = useState<string>('general_info');
  const [saveState, setSaveState] = useState<'saved' | 'dirty' | 'saving'>('saved');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiOutput, setAiOutput] = useState<string | null>(null);
  const [aiPatch, setAiPatch] = useState<unknown>(null);
  const [versionNote, setVersionNote] = useState('');
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [extraSourceText, setExtraSourceText] = useState('');

  useEffect(() => {
    setData(structuredClone(syllabus.syllabusDataJson));
    setSaveState('saved');
    setAiOutput(null);
    setAiPatch(null);
  }, [syllabus.id, syllabus.currentVersion]);

  const quality = useMemo(() => evaluateSyllabusQuality(data), [data]);
  const totalAssessmentWeight = useMemo(() => calculateAssessmentTotalWeight(data), [data]);
  const creditCheck = useMemo(() => validateCreditHours(data), [data]);

  const updateDoc = (updater: (draft: SyllabusDocumentData) => void) => {
    setData((prev) => {
      const next = structuredClone(prev);
      updater(next);
      return next;
    });
    setSaveState('dirty');
  };

  // Debounced autosave when authenticated
  useEffect(() => {
    if (saveState !== 'dirty' || !isAuthenticated) return;
    const timer = setTimeout(async () => {
      setSaveState('saving');
      try {
        await onSaveData(data);
        setSaveState('saved');
      } catch {
        setSaveState('dirty');
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [data, saveState, isAuthenticated, onSaveData]);

  const handleManualSave = async () => {
    setSaveState('saving');
    try {
      await onSaveData(data);
      setSaveState('saved');
    } catch {
      setSaveState('dirty');
    }
  };

  const handleCreateVersion = async () => {
    setSaveState('saving');
    await onSaveData(data, {
      createNewVersion: true,
      changeSummary: versionNote.trim() || 'Lưu phiên bản cập nhật mới từ trình soạn thảo',
    });
    setSaveState('saved');
    setVersionNote('');
    setShowVersionModal(false);
  };

  const handleConfirmSection = () => {
    updateDoc((d) => {
      d.sectionMeta[activeSection] = {
        ...(d.sectionMeta[activeSection] ?? { sourceOrigin: 'manual' }),
        confirmed: true,
      };
    });
  };

  const handleAiButton = async (action: 'generate' | 'rewrite' | 'expand' | 'summarize' | 'check_consistency') => {
    setAiBusy(true);
    setAiOutput(null);
    setAiPatch(null);
    try {
      const res = await onRunAiSectionAction(activeSection, action, data);
      setAiOutput(res.suggestionText);
      if (res.patchData) setAiPatch(res.patchData);
    } catch (err) {
      setAiOutput(err instanceof Error ? err.message : 'Không thể xử lý yêu cầu AI.');
    } finally {
      setAiBusy(false);
    }
  };

  const applyAiPatch = () => {
    if (!aiPatch || typeof aiPatch !== 'object') return;
    updateDoc((d) => {
      const rec = d as unknown as Record<string, unknown>;
      if (rec[activeSection] && typeof rec[activeSection] === 'object') {
        rec[activeSection] = { ...(rec[activeSection] as object), ...(aiPatch as object) };
      }
      d.sectionMeta[activeSection] = {
        sourceOrigin: 'ai_suggested',
        sourceCitation: 'AI Assistant · Đã áp dụng vào bản thảo',
        confirmed: false,
      };
    });
    setAiPatch(null);
  };

  const activeDef = FIXED_SYLLABUS_SECTIONS.find((s) => s.key === activeSection) ?? FIXED_SYLLABUS_SECTIONS[0];
  const activeMeta = data.sectionMeta[activeSection];
  const sectionIssues = [
    ...quality.errors.filter((e) => e.sectionKey === activeSection),
    ...quality.warnings.filter((w) => w.sectionKey === activeSection),
  ];

  return (
    <div className="space-y-4">
      {/* Editor Top Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-sm font-bold text-[#0F2A4A]">{data.generalInfo.courseCode}</span>
            <h1 className="text-lg font-bold text-[#0F172A]">{data.generalInfo.courseNameVi}</h1>
          </div>
          <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
            <span>Phiên bản V{syllabus.currentVersion}</span>
            <span>·</span>
            <span>Trạng thái: {syllabus.approvalStatus}</span>
            <span>·</span>
            <span className="font-mono tabular-nums">Chất lượng QA: {quality.overallScore}/100</span>
            <span>·</span>
            <span className={saveState === 'saved' ? 'text-emerald-700' : 'text-amber-700'}>
              {saveState === 'saving' ? 'Đang lưu...' : saveState === 'dirty' ? 'Có thay đổi chưa lưu' : 'Đã lưu'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleManualSave}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            Lưu nháp
          </button>
          <button
            type="button"
            onClick={() => setShowVersionModal(true)}
            className="px-3 py-1.5 text-xs font-medium text-[#0F2A4A] bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
          >
            <History className="w-3.5 h-3.5" />
            <span>Lưu phiên bản</span>
          </button>
          <button
            type="button"
            onClick={onSubmitReview}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-lg flex items-center gap-1.5 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Gửi phê duyệt</span>
          </button>
          <button
            type="button"
            onClick={onOpenExport}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F2A4A] hover:bg-[#1B365D] rounded-lg flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>EXPORT DOCUMENT</span>
          </button>
        </div>
      </div>

      {/* 3-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Fixed 10-Section + Appendix Navigation */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-3 space-y-1">
          <div className="px-2.5 py-2 text-xs font-semibold text-slate-500 border-b border-slate-100 mb-1">
            Cấu trúc Đề cương Chuẩn (Cố định)
          </div>
          {FIXED_SYLLABUS_SECTIONS.map((sec) => {
            const st = quality.sectionStatusMap[sec.key] ?? 'complete';
            const active = activeSection === sec.key;
            const statusText =
              st === 'complete'
                ? 'Đủ'
                : st === 'ai_suggested'
                  ? 'AI gợi ý'
                  : st === 'warning'
                    ? 'Cảnh báo'
                    : 'Thiếu';
            const statusColor =
              st === 'complete'
                ? 'text-emerald-700'
                : st === 'ai_suggested'
                  ? 'text-blue-700'
                  : st === 'warning'
                    ? 'text-amber-700'
                    : 'text-red-600';

            return (
              <div key={sec.key}>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection(sec.key);
                    setAiOutput(null);
                    setAiPatch(null);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 ${
                    active ? 'bg-[#0F2A4A] text-white font-semibold' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">
                    {sec.number === '0' ? sec.title : `${sec.number}. ${sec.title}`}
                  </span>
                  <span className={`shrink-0 text-[11px] ${active ? 'text-teal-300' : statusColor}`}>
                    {statusText}
                  </span>
                </button>
                {active && sec.subsections.length > 0 && (
                  <div className="ml-4 mt-1 mb-1 pl-2.5 border-l border-slate-200 space-y-1">
                    {sec.subsections.map((sub) => (
                      <div key={sub.key} className="text-[11px] text-slate-500 py-0.5 truncate">
                        {sub.number}. {sub.title}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </aside>

        {/* CENTER COLUMN: Structured Section & Table Editor */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-[#0F2A4A]">
                {activeDef.number === '0' ? activeDef.title : `${activeDef.number}. ${activeDef.title}`}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Nguồn: {activeMeta?.sourceOrigin === 'extracted' ? 'Trích xuất từ tài liệu' : activeMeta?.sourceOrigin === 'ai_suggested' ? 'AI đề xuất' : activeMeta?.sourceOrigin === 'missing' ? 'Thiếu dữ liệu' : 'Giảng viên biên soạn'}
                {activeMeta?.sourceCitation ? ` · ${activeMeta.sourceCitation}` : ''}
              </p>
            </div>
            {activeMeta?.sourceOrigin === 'ai_suggested' && !activeMeta?.confirmed && (
              <button
                type="button"
                onClick={handleConfirmSection}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-lg whitespace-nowrap"
              >
                Xác nhận nội dung AI
              </button>
            )}
          </div>

          {/* SECTION 0: GENERAL INFO */}
          {activeSection === 'general_info' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên trường đại học</label>
                <input
                  type="text"
                  value={data.generalInfo.universityName}
                  onChange={(e) => updateDoc((d) => { d.generalInfo.universityName = e.target.value; })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Khoa / Viện</label>
                <input
                  type="text"
                  value={data.generalInfo.facultyName}
                  onChange={(e) => updateDoc((d) => { d.generalInfo.facultyName = e.target.value; })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Chương trình đào tạo</label>
                <input
                  type="text"
                  value={data.generalInfo.programName}
                  onChange={(e) => updateDoc((d) => { d.generalInfo.programName = e.target.value; })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên học phần tiếng Việt</label>
                <input
                  type="text"
                  value={data.generalInfo.courseNameVi}
                  onChange={(e) => updateDoc((d) => { d.generalInfo.courseNameVi = e.target.value; })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên học phần tiếng Anh</label>
                <input
                  type="text"
                  value={data.generalInfo.courseNameEn}
                  onChange={(e) => updateDoc((d) => { d.generalInfo.courseNameEn = e.target.value; })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã học phần</label>
                <input
                  type="text"
                  value={data.generalInfo.courseCode}
                  onChange={(e) => updateDoc((d) => { d.generalInfo.courseCode = e.target.value; })}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          )}

          {/* SECTION 1 */}
          {activeSection === 'section1' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">1.1 Tổng tín chỉ</label>
                  <input
                    type="number"
                    value={data.section1.credits}
                    onChange={(e) => updateDoc((d) => { d.section1.credits = Number(e.target.value); })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">TC Lý thuyết</label>
                  <input
                    type="number"
                    value={data.section1.theoryCredits}
                    onChange={(e) => updateDoc((d) => { d.section1.theoryCredits = Number(e.target.value); })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">TC Thực hành</label>
                  <input
                    type="number"
                    value={data.section1.practiceCredits}
                    onChange={(e) => updateDoc((d) => { d.section1.practiceCredits = Number(e.target.value); })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">1.2 Giờ lý thuyết</label>
                  <input
                    type="number"
                    value={data.section1.theoryHours}
                    onChange={(e) => updateDoc((d) => { d.section1.theoryHours = Number(e.target.value); })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Giờ thực hành</label>
                  <input
                    type="number"
                    value={data.section1.practiceHours}
                    onChange={(e) => updateDoc((d) => { d.section1.practiceHours = Number(e.target.value); })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Giờ tự học</label>
                  <input
                    type="number"
                    value={data.section1.selfStudyHours}
                    onChange={(e) => updateDoc((d) => { d.section1.selfStudyHours = Number(e.target.value); })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className={`text-xs px-3 py-2 rounded-lg border ${creditCheck.valid ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                {creditCheck.message}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">1.3 Khối kiến thức</label>
                  <input
                    type="text"
                    value={data.section1.knowledgeBlock}
                    onChange={(e) => updateDoc((d) => { d.section1.knowledgeBlock = e.target.value; })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">1.4 Học phần tiên quyết</label>
                  <input
                    type="text"
                    value={data.section1.prerequisiteCourses}
                    onChange={(e) => updateDoc((d) => { d.section1.prerequisiteCourses = e.target.value; })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">1.5 Học phần học trước</label>
                  <input
                    type="text"
                    value={data.section1.corequisiteCourses}
                    onChange={(e) => updateDoc((d) => { d.section1.corequisiteCourses = e.target.value; })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">1.6 Học kỳ giảng dạy</label>
                  <input
                    type="text"
                    value={data.section1.semester}
                    onChange={(e) => updateDoc((d) => { d.section1.semester = e.target.value; })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">1.7 Ngôn ngữ & tài liệu</label>
                  <input
                    type="text"
                    value={data.section1.languageAndMaterials}
                    onChange={(e) => updateDoc((d) => { d.section1.languageAndMaterials = e.target.value; })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">1.8 Đơn vị phụ trách</label>
                  <input
                    type="text"
                    value={data.section1.managingUnit}
                    onChange={(e) => updateDoc((d) => { d.section1.managingUnit = e.target.value; })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: OBJECTIVES, CELO TABLE, PLO I/P/M MATRIX */}
          {activeSection === 'section2' && (
            <div className="space-y-6">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">2.1. Mục tiêu học phần</h3>
                  <button
                    type="button"
                    onClick={() => updateDoc((d) => { d.section2.objectives.push(`CO${d.section2.objectives.length + 1}: `); })}
                    className="text-xs font-medium text-[#0D9488] hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm mục tiêu
                  </button>
                </div>
                <div className="space-y-2">
                  {data.section2.objectives.map((obj, idx) => (
                    <div key={idx} className="flex gap-2">
                      <textarea
                        rows={2}
                        value={obj}
                        onChange={(e) => updateDoc((d) => { d.section2.objectives[idx] = e.target.value; })}
                        className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        aria-label={`Xóa mục tiêu ${idx + 1}`}
                        onClick={() => updateDoc((d) => { d.section2.objectives.splice(idx, 1); })}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg self-start"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">2.2. Bảng Chuẩn đầu ra (CELOs) & PLO</h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateDoc((d) => {
                        d.section2.celos.push({
                          code: `CELO${d.section2.celos.length + 1}`,
                          description: '',
                          domain: 'Kiến thức',
                          ploCode: 'PLO1',
                          sourceOrigin: 'manual',
                          confirmed: true,
                        });
                      })
                    }
                    className="text-xs font-medium text-[#0D9488] hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm CELO
                  </button>
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="p-2 text-left border-b border-slate-200 w-20">Mã CELO</th>
                        <th className="p-2 text-left border-b border-slate-200">Nội dung chuẩn đầu ra</th>
                        <th className="p-2 text-left border-b border-slate-200 w-36">Miền năng lực</th>
                        <th className="p-2 text-left border-b border-slate-200 w-24">Mã PLO</th>
                        <th className="p-2 border-b border-slate-200 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.section2.celos.map((c, idx) => (
                        <tr key={idx}>
                          <td className="p-2 align-top">
                            <input
                              type="text"
                              value={c.code}
                              onChange={(e) => updateDoc((d) => { d.section2.celos[idx].code = e.target.value; })}
                              className="w-full px-2 py-1 font-mono border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 align-top">
                            <textarea
                              rows={2}
                              value={c.description}
                              onChange={(e) => updateDoc((d) => { d.section2.celos[idx].description = e.target.value; })}
                              className="w-full px-2 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 align-top">
                            <select
                              value={c.domain}
                              onChange={(e) =>
                                updateDoc((d) => {
                                  d.section2.celos[idx].domain = e.target.value as 'Kiến thức' | 'Kỹ năng' | 'Thái độ và phẩm chất đạo đức';
                                })
                              }
                              className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                            >
                              <option value="Kiến thức">Kiến thức</option>
                              <option value="Kỹ năng">Kỹ năng</option>
                              <option value="Thái độ và phẩm chất đạo đức">Thái độ & phẩm chất</option>
                            </select>
                          </td>
                          <td className="p-2 align-top">
                            <input
                              type="text"
                              value={c.ploCode}
                              onChange={(e) => updateDoc((d) => { d.section2.celos[idx].ploCode = e.target.value; })}
                              className="w-full px-2 py-1 font-mono border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 align-top text-center">
                            <button
                              type="button"
                              aria-label={`Xóa ${c.code}`}
                              onClick={() => updateDoc((d) => { d.section2.celos.splice(idx, 1); })}
                              className="text-red-600 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">2.3. Ma trận mức độ đóng góp (I / P / M)</h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateDoc((d) => {
                        d.section2.ploMatrix.push({ celoCode: 'CELO1', ploCode: 'PLO1', level: 'I' });
                      })
                    }
                    className="text-xs font-medium text-[#0D9488] hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm dòng ma trận
                  </button>
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="p-2 text-left border-b border-slate-200">Mã CELO</th>
                        <th className="p-2 text-left border-b border-slate-200">Mã PLO</th>
                        <th className="p-2 text-left border-b border-slate-200">Mức đóng góp (I / P / M)</th>
                        <th className="p-2 border-b border-slate-200 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.section2.ploMatrix.map((m, idx) => (
                        <tr key={idx}>
                          <td className="p-2">
                            <input
                              type="text"
                              value={m.celoCode}
                              onChange={(e) => updateDoc((d) => { d.section2.ploMatrix[idx].celoCode = e.target.value; })}
                              className="w-full px-2 py-1 font-mono border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={m.ploCode}
                              onChange={(e) => updateDoc((d) => { d.section2.ploMatrix[idx].ploCode = e.target.value; })}
                              className="w-full px-2 py-1 font-mono border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2">
                            <select
                              value={m.level}
                              onChange={(e) =>
                                updateDoc((d) => {
                                  d.section2.ploMatrix[idx].level = e.target.value as 'I' | 'P' | 'M' | '';
                                })
                              }
                              className="w-full px-2 py-1 font-mono border border-slate-300 rounded bg-white"
                            >
                              <option value="I">I – Introduce</option>
                              <option value="P">P – Practice</option>
                              <option value="M">M – Master</option>
                            </select>
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              aria-label={`Xóa dòng ma trận ${m.celoCode}-${m.ploCode}`}
                              onClick={() => updateDoc((d) => { d.section2.ploMatrix.splice(idx, 1); })}
                              className="text-red-600 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3 */}
          {activeSection === 'section3' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Mô tả tổng quan về phạm vi, kiến thức, kỹ năng, nội dung và ứng dụng của học phần
              </label>
              <textarea
                rows={8}
                value={data.section3.briefDescription}
                onChange={(e) => updateDoc((d) => { d.section3.briefDescription = e.target.value; })}
                className="w-full px-3.5 py-2.5 text-sm leading-relaxed border border-slate-300 rounded-lg"
              />
            </div>
          )}

          {/* SECTION 4 */}
          {activeSection === 'section4' && (
            <div className="space-y-6">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">4.1. Phương pháp giảng dạy</h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateDoc((d) => {
                        d.section4.teachingMethods.push({ method: '', description: '', celoCodes: 'CELO1' });
                      })
                    }
                    className="text-xs font-medium text-[#0D9488] hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm phương pháp
                  </button>
                </div>
                <div className="space-y-2.5">
                  {data.section4.teachingMethods.map((tm, idx) => (
                    <div key={idx} className="p-3 border border-slate-200 rounded-lg space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={tm.method}
                          placeholder="Tên phương pháp"
                          onChange={(e) => updateDoc((d) => { d.section4.teachingMethods[idx].method = e.target.value; })}
                          className="flex-1 px-2.5 py-1.5 text-sm border border-slate-300 rounded"
                        />
                        <input
                          type="text"
                          value={tm.celoCodes}
                          placeholder="CELO"
                          onChange={(e) => updateDoc((d) => { d.section4.teachingMethods[idx].celoCodes = e.target.value; })}
                          className="w-36 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={tm.description}
                        onChange={(e) => updateDoc((d) => { d.section4.teachingMethods[idx].description = e.target.value; })}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">4.2. Phương pháp học tập</h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateDoc((d) => {
                        d.section4.learningMethods.push({ method: '', description: '' });
                      })
                    }
                    className="text-xs font-medium text-[#0D9488] hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm phương pháp
                  </button>
                </div>
                <div className="space-y-2.5">
                  {data.section4.learningMethods.map((lm, idx) => (
                    <div key={idx} className="p-3 border border-slate-200 rounded-lg space-y-2">
                      <input
                        type="text"
                        value={lm.method}
                        onChange={(e) => updateDoc((d) => { d.section4.learningMethods[idx].method = e.target.value; })}
                        className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded"
                      />
                      <textarea
                        rows={2}
                        value={lm.description}
                        onChange={(e) => updateDoc((d) => { d.section4.learningMethods[idx].description = e.target.value; })}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 5 */}
          {activeSection === 'section5' && (
            <div className="space-y-3">
              {[
                { key: 'attendance', label: 'Chuyên cần' },
                { key: 'participation', label: 'Tham gia học tập' },
                { key: 'preparation', label: 'Chuẩn bị bài' },
                { key: 'discussion', label: 'Thảo luận' },
                { key: 'practice', label: 'Thực hành' },
                { key: 'teamwork', label: 'Làm việc nhóm' },
                { key: 'assignmentsAndProject', label: 'Hoàn thành bài tập và đồ án' },
              ].map((item) => (
                <div key={item.key}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{item.label}</label>
                  <textarea
                    rows={2}
                    value={(data.section5 as Record<string, string>)[item.key] || ''}
                    onChange={(e) =>
                      updateDoc((d) => {
                        (d.section5 as Record<string, string>)[item.key] = e.target.value;
                      })
                    }
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              ))}
            </div>
          )}

          {/* SECTION 6: ASSESSMENT & 100% WEIGHT */}
          {activeSection === 'section6' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">6.1. Thang điểm</label>
                <textarea
                  rows={2}
                  value={data.section6.gradingScale}
                  onChange={(e) => updateDoc((d) => { d.section6.gradingScale = e.target.value; })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">6.2. Tổng quan Rubric đánh giá</label>
                <textarea
                  rows={2}
                  value={data.section6.rubricSummary}
                  onChange={(e) => updateDoc((d) => { d.section6.rubricSummary = e.target.value; })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <h3 className="text-sm font-bold text-[#0F172A]">6.3. Kế hoạch đánh giá & Trọng số</h3>
                    <span
                      className={`text-xs font-mono font-semibold ${
                        totalAssessmentWeight === 100 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      Tổng: {totalAssessmentWeight}% / 100%
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateDoc((d) => {
                        d.section6.assessments.push({
                          component: 'Thành phần mới',
                          tool: '',
                          timing: '',
                          celoCodes: 'CELO1',
                          weightPercent: 0,
                        });
                      })
                    }
                    className="text-xs font-medium text-[#0D9488] hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm thành phần
                  </button>
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="p-2 text-left border-b border-slate-200">Thành phần</th>
                        <th className="p-2 text-left border-b border-slate-200">Công cụ</th>
                        <th className="p-2 text-left border-b border-slate-200">Thời điểm</th>
                        <th className="p-2 text-left border-b border-slate-200">CELO</th>
                        <th className="p-2 text-right border-b border-slate-200 w-20">Trọng số (%)</th>
                        <th className="p-2 border-b border-slate-200 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.section6.assessments.map((a, idx) => (
                        <tr key={idx}>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={a.component}
                              onChange={(e) => updateDoc((d) => { d.section6.assessments[idx].component = e.target.value; })}
                              className="w-full px-2 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={a.tool}
                              onChange={(e) => updateDoc((d) => { d.section6.assessments[idx].tool = e.target.value; })}
                              className="w-full px-2 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={a.timing}
                              onChange={(e) => updateDoc((d) => { d.section6.assessments[idx].timing = e.target.value; })}
                              className="w-full px-2 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={a.celoCodes}
                              onChange={(e) => updateDoc((d) => { d.section6.assessments[idx].celoCodes = e.target.value; })}
                              className="w-full px-2 py-1 font-mono border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              value={a.weightPercent}
                              onChange={(e) =>
                                updateDoc((d) => { d.section6.assessments[idx].weightPercent = Number(e.target.value); })
                              }
                              className="w-full px-2 py-1 font-mono text-right border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5 text-center">
                            <button
                              type="button"
                              aria-label={`Xóa thành phần đánh giá ${a.component || idx + 1}`}
                              onClick={() => updateDoc((d) => { d.section6.assessments.splice(idx, 1); })}
                              className="text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 7: REFERENCES */}
          {activeSection === 'section7' && (
            <div className="space-y-5">
              {(
                [
                  { key: 'learningMaterials', title: '7.1. Tài liệu học tập' },
                  { key: 'mainTextbooks', title: '7.2. Giáo trình chính' },
                  { key: 'otherReferences', title: '7.3. Giáo trình và tài liệu tham khảo khác' },
                ] as const
              ).map((group) => (
                <div key={group.key}>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-bold text-[#0F172A]">{group.title}</h3>
                    <button
                      type="button"
                      onClick={() =>
                        updateDoc((d) => {
                          d.section7[group.key].push({ title: '', author: '', publisher: '', year: '2026', isbnOrUrl: '' });
                        })
                      }
                      className="text-xs font-medium text-[#0D9488] hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Thêm tài liệu
                    </button>
                  </div>
                  <div className="space-y-2">
                    {data.section7[group.key].map((r, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 border border-slate-200 rounded-lg text-xs">
                        <input
                          type="text"
                          value={r.title}
                          placeholder="Tên tài liệu"
                          onChange={(e) => updateDoc((d) => { d.section7[group.key][idx].title = e.target.value; })}
                          className="sm:col-span-5 px-2 py-1 border border-slate-300 rounded"
                        />
                        <input
                          type="text"
                          value={r.author}
                          placeholder="Tác giả"
                          onChange={(e) => updateDoc((d) => { d.section7[group.key][idx].author = e.target.value; })}
                          className="sm:col-span-3 px-2 py-1 border border-slate-300 rounded"
                        />
                        <input
                          type="text"
                          value={r.publisher}
                          placeholder="NXB"
                          onChange={(e) => updateDoc((d) => { d.section7[group.key][idx].publisher = e.target.value; })}
                          className="sm:col-span-2 px-2 py-1 border border-slate-300 rounded"
                        />
                        <input
                          type="text"
                          value={r.year}
                          placeholder="Năm"
                          onChange={(e) => updateDoc((d) => { d.section7[group.key][idx].year = e.target.value; })}
                          className="sm:col-span-1 px-2 py-1 font-mono border border-slate-300 rounded"
                        />
                        <button
                          type="button"
                          aria-label={`Xóa tài liệu ${r.title || idx + 1}`}
                          onClick={() => updateDoc((d) => { d.section7[group.key].splice(idx, 1); })}
                          className="sm:col-span-1 text-red-600 flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* SECTION 8: THEORY & PRACTICE PLANS */}
          {activeSection === 'section8' && (
            <div className="space-y-6">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">8.1. Kế hoạch giảng dạy phần Lý thuyết</h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateDoc((d) => {
                        d.section8.theoryPlan.push({
                          week: `Tuần ${d.section8.theoryPlan.length + 1}`,
                          classContent: '',
                          discussionContent: '',
                          selfStudyContent: '',
                          assessmentActivity: '',
                          celoCodes: 'CELO1',
                        });
                      })
                    }
                    className="text-xs font-medium text-[#0D9488] hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm tuần
                  </button>
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="p-2 text-left border-b border-slate-200 w-20">Tuần</th>
                        <th className="p-2 text-left border-b border-slate-200">Nội dung giảng dạy</th>
                        <th className="p-2 text-left border-b border-slate-200">Thảo luận</th>
                        <th className="p-2 text-left border-b border-slate-200">Tự học</th>
                        <th className="p-2 text-left border-b border-slate-200">Đánh giá</th>
                        <th className="p-2 text-left border-b border-slate-200 w-20">CELO</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.section8.theoryPlan.map((row, idx) => (
                        <tr key={idx}>
                          <td className="p-1.5 align-top">
                            <input
                              type="text"
                              value={row.week}
                              onChange={(e) => updateDoc((d) => { d.section8.theoryPlan[idx].week = e.target.value; })}
                              className="w-full px-1.5 py-1 font-mono border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <textarea
                              rows={2}
                              value={row.classContent}
                              onChange={(e) => updateDoc((d) => { d.section8.theoryPlan[idx].classContent = e.target.value; })}
                              className="w-full px-1.5 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <textarea
                              rows={2}
                              value={row.discussionContent}
                              onChange={(e) => updateDoc((d) => { d.section8.theoryPlan[idx].discussionContent = e.target.value; })}
                              className="w-full px-1.5 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <textarea
                              rows={2}
                              value={row.selfStudyContent}
                              onChange={(e) => updateDoc((d) => { d.section8.theoryPlan[idx].selfStudyContent = e.target.value; })}
                              className="w-full px-1.5 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <input
                              type="text"
                              value={row.assessmentActivity}
                              onChange={(e) => updateDoc((d) => { d.section8.theoryPlan[idx].assessmentActivity = e.target.value; })}
                              className="w-full px-1.5 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <input
                              type="text"
                              value={row.celoCodes}
                              onChange={(e) => updateDoc((d) => { d.section8.theoryPlan[idx].celoCodes = e.target.value; })}
                              className="w-full px-1.5 py-1 font-mono border border-slate-300 rounded"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">8.2. Kế hoạch phần Thực hành</h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateDoc((d) => {
                        d.section8.practicePlan.push({
                          week: `Tuần ${d.section8.practicePlan.length * 2 + 2}`,
                          labTitle: '',
                          labContent: '',
                          selfStudyContent: '',
                          assessmentMethod: '',
                          celoCodes: 'CELO2',
                        });
                      })
                    }
                    className="text-xs font-medium text-[#0D9488] hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm bài Lab
                  </button>
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="p-2 text-left border-b border-slate-200 w-20">Tuần</th>
                        <th className="p-2 text-left border-b border-slate-200">Tên bài thực hành</th>
                        <th className="p-2 text-left border-b border-slate-200">Nội dung thực hành</th>
                        <th className="p-2 text-left border-b border-slate-200">Tự học</th>
                        <th className="p-2 text-left border-b border-slate-200">Đánh giá</th>
                        <th className="p-2 text-left border-b border-slate-200 w-20">CELO</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.section8.practicePlan.map((row, idx) => (
                        <tr key={idx}>
                          <td className="p-1.5 align-top">
                            <input
                              type="text"
                              value={row.week}
                              onChange={(e) => updateDoc((d) => { d.section8.practicePlan[idx].week = e.target.value; })}
                              className="w-full px-1.5 py-1 font-mono border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <textarea
                              rows={2}
                              value={row.labTitle}
                              onChange={(e) => updateDoc((d) => { d.section8.practicePlan[idx].labTitle = e.target.value; })}
                              className="w-full px-1.5 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <textarea
                              rows={2}
                              value={row.labContent}
                              onChange={(e) => updateDoc((d) => { d.section8.practicePlan[idx].labContent = e.target.value; })}
                              className="w-full px-1.5 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <textarea
                              rows={2}
                              value={row.selfStudyContent}
                              onChange={(e) => updateDoc((d) => { d.section8.practicePlan[idx].selfStudyContent = e.target.value; })}
                              className="w-full px-1.5 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <input
                              type="text"
                              value={row.assessmentMethod}
                              onChange={(e) => updateDoc((d) => { d.section8.practicePlan[idx].assessmentMethod = e.target.value; })}
                              className="w-full px-1.5 py-1 border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <input
                              type="text"
                              value={row.celoCodes}
                              onChange={(e) => updateDoc((d) => { d.section8.practicePlan[idx].celoCodes = e.target.value; })}
                              className="w-full px-1.5 py-1 font-mono border border-slate-300 rounded"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 9 */}
          {activeSection === 'section9' && (
            <div className="space-y-3">
              {[
                { key: 'classroom', label: 'Phòng học' },
                { key: 'equipment', label: 'Thiết bị' },
                { key: 'software', label: 'Phần mềm' },
                { key: 'teachingAids', label: 'Phương tiện giảng dạy' },
                { key: 'learningConditions', label: 'Điều kiện phục vụ học tập' },
              ].map((item) => (
                <div key={item.key}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{item.label}</label>
                  <textarea
                    rows={2}
                    value={(data.section9 as Record<string, string>)[item.key] || ''}
                    onChange={(e) =>
                      updateDoc((d) => {
                        (d.section9 as Record<string, string>)[item.key] = e.target.value;
                      })
                    }
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              ))}
            </div>
          )}

          {/* SECTION 10 */}
          {activeSection === 'section10' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Năm học biên soạn</label>
                <input
                  type="text"
                  value={data.section10.academicYear}
                  onChange={(e) => updateDoc((d) => { d.section10.academicYear = e.target.value; })}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày biên soạn</label>
                <input
                  type="text"
                  value={data.section10.compileDate}
                  onChange={(e) => updateDoc((d) => { d.section10.compileDate = e.target.value; })}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số lần chỉnh sửa</label>
                <input
                  type="number"
                  value={data.section10.revisionCount}
                  onChange={(e) => updateDoc((d) => { d.section10.revisionCount = Number(e.target.value); })}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày cập nhật gần nhất</label>
                <input
                  type="text"
                  value={data.section10.lastUpdatedDate}
                  onChange={(e) => updateDoc((d) => { d.section10.lastUpdatedDate = e.target.value; })}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nội dung chỉnh sửa</label>
                <textarea
                  rows={2}
                  value={data.section10.revisionSummary}
                  onChange={(e) => updateDoc((d) => { d.section10.revisionSummary = e.target.value; })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Người biên soạn</label>
                <input
                  type="text"
                  value={data.section10.authorName}
                  onChange={(e) => updateDoc((d) => { d.section10.authorName = e.target.value; })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Người phụ trách bộ môn</label>
                <input
                  type="text"
                  value={data.section10.departmentHeadName}
                  onChange={(e) => updateDoc((d) => { d.section10.departmentHeadName = e.target.value; })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Trưởng khoa</label>
                <input
                  type="text"
                  value={data.section10.deanName}
                  onChange={(e) => updateDoc((d) => { d.section10.deanName = e.target.value; })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          )}

          {/* APPENDIX 3A */}
          {activeSection === 'appendix3a' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-bold text-[#0F172A]">Danh sách Giảng viên phụ trách học phần</h3>
                <button
                  type="button"
                  onClick={() =>
                    updateDoc((d) => {
                      d.appendix3a.lecturers.push({
                        roleType: 'Giảng viên thỉnh giảng',
                        fullName: '',
                        titleDegree: '',
                        officeAddress: '',
                        phone: '',
                        email: '',
                        website: '',
                        contactMethod: '',
                      });
                    })
                  }
                  className="text-xs font-medium text-[#0D9488] hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm giảng viên
                </button>
              </div>
              {data.appendix3a.lecturers.map((l, idx) => (
                <div key={idx} className="p-4 border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <select
                    value={l.roleType}
                    onChange={(e) =>
                      updateDoc((d) => {
                        d.appendix3a.lecturers[idx].roleType = e.target.value as 'Giảng viên cơ hữu' | 'Giảng viên thỉnh giảng' | 'Trợ giảng';
                      })
                    }
                    className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    <option value="Giảng viên cơ hữu">Giảng viên cơ hữu</option>
                    <option value="Giảng viên thỉnh giảng">Giảng viên thỉnh giảng</option>
                    <option value="Trợ giảng">Trợ giảng</option>
                  </select>
                  <input
                    type="text"
                    value={l.fullName}
                    placeholder="Họ tên"
                    onChange={(e) => updateDoc((d) => { d.appendix3a.lecturers[idx].fullName = e.target.value; })}
                    className="px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={l.titleDegree}
                    placeholder="Học hàm, học vị"
                    onChange={(e) => updateDoc((d) => { d.appendix3a.lecturers[idx].titleDegree = e.target.value; })}
                    className="px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={l.email}
                    placeholder="Email"
                    onChange={(e) => updateDoc((d) => { d.appendix3a.lecturers[idx].email = e.target.value; })}
                    className="px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={l.phone}
                    placeholder="Điện thoại"
                    onChange={(e) => updateDoc((d) => { d.appendix3a.lecturers[idx].phone = e.target.value; })}
                    className="px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={l.website}
                    placeholder="Website"
                    onChange={(e) => updateDoc((d) => { d.appendix3a.lecturers[idx].website = e.target.value; })}
                    className="px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={l.officeAddress}
                    placeholder="Địa chỉ cơ quan"
                    onChange={(e) => updateDoc((d) => { d.appendix3a.lecturers[idx].officeAddress = e.target.value; })}
                    className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={l.contactMethod}
                    placeholder="Cách thức liên hệ"
                    onChange={(e) => updateDoc((d) => { d.appendix3a.lecturers[idx].contactMethod = e.target.value; })}
                    className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                </div>
              ))}
            </div>
          )}

          {/* APPENDIX 3B: MULTI-RUBRIC EDITOR */}
          {activeSection === 'appendix3b' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-bold text-[#0F172A]">Bộ Rubric đánh giá ({data.appendix3b.rubrics.length})</h3>
                <button
                  type="button"
                  onClick={() =>
                    updateDoc((d) => {
                      d.appendix3b.rubrics.push({
                        id: `rubric-${Date.now()}`,
                        rubricName: `Rubric ${d.appendix3b.rubrics.length + 1}: Đánh giá mới`,
                        assessmentMethod: 'Đánh giá quá trình',
                        celoCodes: 'CELO1',
                        criteria: [
                          {
                            criterion: 'Tiêu chí 1',
                            weightPercent: 100,
                            excellent: '9.0–10.0đ',
                            good: '7.0–8.9đ',
                            average: '5.0–6.9đ',
                            poor: '< 5.0đ',
                          },
                        ],
                      });
                    })
                  }
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0D9488] rounded-lg flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm Rubric
                </button>
              </div>

              {data.appendix3b.rubrics.map((rubric, rIdx) => (
                <div key={rubric.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <input
                      type="text"
                      value={rubric.rubricName}
                      onChange={(e) => updateDoc((d) => { d.appendix3b.rubrics[rIdx].rubricName = e.target.value; })}
                      className="sm:col-span-2 px-2.5 py-1.5 font-semibold border border-slate-300 rounded"
                    />
                    <input
                      type="text"
                      value={rubric.celoCodes}
                      placeholder="CELO đánh giá"
                      onChange={(e) => updateDoc((d) => { d.appendix3b.rubrics[rIdx].celoCodes = e.target.value; })}
                      className="px-2.5 py-1.5 font-mono border border-slate-300 rounded"
                    />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] border-collapse">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="p-1.5 text-left border border-slate-200">Tiêu chí</th>
                          <th className="p-1.5 text-right border border-slate-200 w-14">TL (%)</th>
                          <th className="p-1.5 text-left border border-slate-200">Mức Giỏi</th>
                          <th className="p-1.5 text-left border border-slate-200">Mức Khá</th>
                          <th className="p-1.5 text-left border-slate-200">Trung bình</th>
                          <th className="p-1.5 text-left border-slate-200">Mức Yếu</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rubric.criteria.map((c, cIdx) => (
                          <tr key={cIdx}>
                            <td className="p-1 border border-slate-200">
                              <input
                                type="text"
                                value={c.criterion}
                                onChange={(e) =>
                                  updateDoc((d) => { d.appendix3b.rubrics[rIdx].criteria[cIdx].criterion = e.target.value; })
                                }
                                className="w-full px-1 py-0.5 border border-slate-200 rounded"
                              />
                            </td>
                            <td className="p-1 border border-slate-200">
                              <input
                                type="number"
                                value={c.weightPercent}
                                onChange={(e) =>
                                  updateDoc((d) => {
                                    d.appendix3b.rubrics[rIdx].criteria[cIdx].weightPercent = Number(e.target.value);
                                  })
                                }
                                className="w-full px-1 py-0.5 text-right font-mono border border-slate-200 rounded"
                              />
                            </td>
                            <td className="p-1 border border-slate-200">
                              <textarea
                                rows={2}
                                value={c.excellent}
                                onChange={(e) =>
                                  updateDoc((d) => { d.appendix3b.rubrics[rIdx].criteria[cIdx].excellent = e.target.value; })
                                }
                                className="w-full px-1 py-0.5 border border-slate-200 rounded"
                              />
                            </td>
                            <td className="p-1 border border-slate-200">
                              <textarea
                                rows={2}
                                value={c.good}
                                onChange={(e) =>
                                  updateDoc((d) => { d.appendix3b.rubrics[rIdx].criteria[cIdx].good = e.target.value; })
                                }
                                className="w-full px-1 py-0.5 border border-slate-200 rounded"
                              />
                            </td>
                            <td className="p-1 border border-slate-200">
                              <textarea
                                rows={2}
                                value={c.average}
                                onChange={(e) =>
                                  updateDoc((d) => { d.appendix3b.rubrics[rIdx].criteria[cIdx].average = e.target.value; })
                                }
                                className="w-full px-1 py-0.5 border border-slate-200 rounded"
                              />
                            </td>
                            <td className="p-1 border border-slate-200">
                              <textarea
                                rows={2}
                                value={c.poor}
                                onChange={(e) =>
                                  updateDoc((d) => { d.appendix3b.rubrics[rIdx].criteria[cIdx].poor = e.target.value; })
                                }
                                className="w-full px-1 py-0.5 border border-slate-200 rounded"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: AI Assistant, Source Citations & Consistency Alerts */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F2A4A]">
              <Sparkles className="w-4 h-4 text-[#0D9488]" />
              <span>Trợ lý AI Biên soạn</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => handleAiButton('generate')}
                className="px-2.5 py-1.5 text-xs font-medium bg-[#0F2A4A] text-white hover:bg-[#1B365D] rounded-lg disabled:opacity-50"
              >
                Generate Section
              </button>
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => handleAiButton('rewrite')}
                className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 text-slate-800 hover:bg-slate-200 rounded-lg disabled:opacity-50"
              >
                Rewrite
              </button>
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => handleAiButton('expand')}
                className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 text-slate-800 hover:bg-slate-200 rounded-lg disabled:opacity-50"
              >
                Expand
              </button>
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => handleAiButton('summarize')}
                className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 text-slate-800 hover:bg-slate-200 rounded-lg disabled:opacity-50"
              >
                Summarize
              </button>
            </div>
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => handleAiButton('check_consistency')}
              className="w-full px-3 py-2 text-xs font-semibold text-[#0D9488] border border-[#0D9488]/40 bg-teal-50/40 hover:bg-teal-50 rounded-lg"
            >
              {aiBusy ? 'Đang phân tích...' : 'Check Consistency (Kiểm tra nhất quán)'}
            </button>

            {aiOutput && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-2">
                <p className="leading-relaxed whitespace-pre-wrap">{aiOutput}</p>
                {aiPatch !== null && (
                  <button
                    type="button"
                    onClick={applyAiPatch}
                    className="w-full py-1.5 text-xs font-semibold text-white bg-[#0D9488] rounded-md"
                  >
                    Áp dụng đề xuất vào mục này
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Consistency Warnings */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <h3 className="text-xs font-bold text-[#0F172A]">Kiểm tra Nhất quán ({quality.errors.length + quality.warnings.length})</h3>
            {sectionIssues.length === 0 && quality.errors.length === 0 ? (
              <div className="text-xs text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Mục hiện tại hợp lệ và đồng bộ chuẩn đầu ra.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {(sectionIssues.length > 0 ? sectionIssues : [...quality.errors, ...quality.warnings].slice(0, 3)).map((iss, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-lg border text-xs ${
                      iss.severity === 'error'
                        ? 'bg-red-50 border-red-200 text-red-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    <div className="font-semibold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{iss.code}</span>
                    </div>
                    <p className="mt-1">{iss.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Source Citations & Quick Supplement */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-xs font-bold text-[#0F172A]">Nguồn dữ liệu tham chiếu ({documents.length})</h3>
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {documents.map((doc) => (
                <div key={doc.id} className="p-2 rounded bg-slate-50 border border-slate-200 text-xs">
                  <div className="font-medium text-slate-800 truncate">{doc.sourceName}</div>
                  <div className="text-slate-500 mt-0.5 line-clamp-2">{doc.extractedContent}</div>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <textarea
                rows={2}
                value={extraSourceText}
                onChange={(e) => setExtraSourceText(e.target.value)}
                placeholder="Bổ sung nhanh đoạn văn bản nguồn..."
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <div className="flex items-center gap-2">
                <label className="flex-1 text-center py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                  + File Word/PDF
                  <input
                    type="file"
                    accept=".docx,.pdf,.txt"
                    className="sr-only"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        onUploadSource(Array.from(e.target.files), '');
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={!extraSourceText.trim()}
                  onClick={async () => {
                    await onUploadSource([], extraSourceText);
                    setExtraSourceText('');
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2A4A] rounded-lg disabled:opacity-40 flex items-center gap-1"
                >
                  <FilePlus2 className="w-3.5 h-3.5" /> Nạp
                </button>
              </div>
            </div>
          </div>

          {versions.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <h3 className="text-xs font-bold text-[#0F172A]">Phiên bản đã lưu ({versions.length})</h3>
              <div className="space-y-1.5 text-xs">
                {versions.slice(0, 3).map((v) => (
                  <div key={v.id} className="text-slate-600">
                    <span className="font-mono font-semibold text-[#0F2A4A]">{v.versionNumber}</span> · {v.changeSummary}
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Save Version Modal */}
      {showVersionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0F172A]">Lưu phiên bản đề cương mới</h3>
            <textarea
              rows={3}
              value={versionNote}
              onChange={(e) => setVersionNote(e.target.value)}
              placeholder="Mô tả tóm tắt nội dung chỉnh sửa trong phiên bản này..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowVersionModal(false)}
                className="px-3 py-1.5 text-sm text-slate-600 border border-slate-300 rounded-lg"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleCreateVersion}
                className="px-4 py-1.5 text-sm font-semibold text-white bg-[#0F2A4A] rounded-lg"
              >
                Xác nhận lưu phiên bản
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

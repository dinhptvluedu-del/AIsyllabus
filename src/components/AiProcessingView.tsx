import React from 'react';
import { CheckCircle2, FileText, Loader2, ArrowRight, AlertCircle } from 'lucide-react';
import type { SourceDocumentRecord } from '../types/app.ts';

interface AiProcessingViewProps {
  courseCode: string;
  courseNameVi: string;
  currentStageIndex: number;
  isComplete: boolean;
  errorMessage: string | null;
  documents: SourceDocumentRecord[];
  extractionSummary?: {
    extractedSections: string[];
    aiSuggestedSections: string[];
    missingSections: string[];
    citations: Array<{ sectionKey: string; citation: string; origin: string }>;
  } | null;
  onOpenEditor: () => void;
}

const PIPELINE_STAGES = [
  'Reading Documents',
  'Extracting Information',
  'Understanding Content',
  'Mapping Sections',
  'Generating Content',
  'Validating Consistency',
  'Completed',
];

export const AiProcessingView: React.FC<AiProcessingViewProps> = ({
  courseCode,
  courseNameVi,
  currentStageIndex,
  isComplete,
  errorMessage,
  documents,
  extractionSummary,
  onOpenEditor,
}) => {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Tiến trình AI Xử lý & Biên soạn Đề cương</h1>
        <p className="text-sm text-slate-600 mt-1">
          Học phần <strong className="font-mono text-[#0F2A4A]">{courseCode}</strong> – {courseNameVi}
        </p>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Quá trình xử lý AI gặp sự cố</div>
            <p className="text-xs mt-1">{errorMessage}</p>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F172A]">Chuỗi xử lý tài liệu 7 bước</h2>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            {isComplete ? '100%' : `${Math.min(95, Math.round(((currentStageIndex + 1) / PIPELINE_STAGES.length) * 100))}%`}
          </span>
        </div>

        <div className="space-y-2.5">
          {PIPELINE_STAGES.map((stage, idx) => {
            const done = isComplete || idx < currentStageIndex;
            const active = !isComplete && idx === currentStageIndex && !errorMessage;
            return (
              <div
                key={stage}
                className={`flex items-center justify-between px-4 py-3 rounded-lg border ${
                  done
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : active
                      ? 'border-[#0D9488] bg-teal-50/40'
                      : 'border-slate-200 bg-slate-50/40'
                }`}
              >
                <div className="flex items-center gap-3">
                  {done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : active ? (
                    <Loader2 className="w-4 h-4 text-[#0D9488] animate-spin" />
                  ) : (
                    <div className="w-4 h-4 rounded-full border border-slate-300" />
                  )}
                  <span className="text-sm font-medium text-slate-800">{stage}</span>
                </div>
                <span className="text-xs text-slate-500">
                  {done ? 'Hoàn thành' : active ? 'Đang xử lý...' : 'Chờ xử lý'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-sm font-bold text-[#0F172A] mb-3">Tài liệu nguồn đã đọc ({documents.length})</h3>
          <div className="divide-y divide-slate-100">
            {documents.map((doc) => (
              <div key={doc.id} className="py-2.5 flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium text-slate-800">
                  <FileText className="w-4 h-4 text-[#0F2A4A]" />
                  {doc.sourceName}
                </span>
                <span className="font-mono text-slate-500 uppercase">{doc.fileType}</span>
              </div>
            ))}
            {documents.length === 0 && (
              <p className="text-xs text-slate-500 py-2">Sử dụng thông tin khung học phần đầu vào.</p>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-sm font-bold text-[#0F172A] mb-3">Kết quả ánh xạ 10 Section</h3>
          {extractionSummary ? (
            <div className="space-y-2 text-xs">
              <div>
                <span className="text-emerald-700 font-semibold">Trích xuất trực tiếp: </span>
                <span className="text-slate-700">{extractionSummary.extractedSections.join(', ') || '—'}</span>
              </div>
              <div>
                <span className="text-blue-700 font-semibold">AI đề xuất bổ sung: </span>
                <span className="text-slate-700">{extractionSummary.aiSuggestedSections.join(', ') || '—'}</span>
              </div>
              <div>
                <span className="text-amber-700 font-semibold">Thiếu thông tin: </span>
                <span className="text-slate-700">{extractionSummary.missingSections.join(', ') || 'Không'}</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Đang tổng hợp kết quả phân loại vào cấu trúc mẫu...</p>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onOpenEditor}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2A4A] hover:bg-[#1B365D] rounded-lg flex items-center gap-2 whitespace-nowrap"
        >
          <span>Mở trình soạn thảo 3 cột (Syllabus Editor)</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { CheckCircle2, MessageSquare, RotateCcw, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import { evaluateSyllabusQuality } from '../lib/syllabus-rules.ts';
import type { CommentRecord, ReviewRecord, SyllabusRecord } from '../types/app.ts';

interface ReviewApprovalViewProps {
  syllabuses: SyllabusRecord[];
  reviews: ReviewRecord[];
  comments: CommentRecord[];
  onRunAiReview: (syllabusId: number) => Promise<void>;
  onDecision: (
    syllabusId: number,
    decision: 'approved' | 'published' | 'revision_required' | 'rejected',
    note: string,
  ) => Promise<void>;
  onAddComment: (syllabusId: number, sectionKey: string, text: string) => Promise<void>;
  onOpenEditor: (syllabusId: number) => void;
}

export const ReviewApprovalView: React.FC<ReviewApprovalViewProps> = ({
  syllabuses,
  reviews,
  comments,
  onRunAiReview,
  onDecision,
  onAddComment,
  onOpenEditor,
}) => {
  const [selectedId, setSelectedId] = useState<number>(
    () => syllabuses.find((s) => s.approvalStatus === 'Under Review')?.id ?? syllabuses[0]?.id ?? 0,
  );
  const [note, setNote] = useState('');
  const [commentText, setCommentText] = useState('');
  const [commentSection, setCommentSection] = useState('section2');
  const [busy, setBusy] = useState(false);

  const selected = useMemo(
    () => syllabuses.find((s) => s.id === selectedId) ?? syllabuses[0],
    [syllabuses, selectedId],
  );

  const qualityReport = useMemo(
    () => (selected ? evaluateSyllabusQuality(selected.syllabusDataJson) : null),
    [selected],
  );

  const syllabusComments = useMemo(
    () => comments.filter((c) => c.syllabusId === selected?.id),
    [comments, selected],
  );

  const syllabusReviews = useMemo(
    () => reviews.filter((r) => r.syllabusId === selected?.id),
    [reviews, selected],
  );

  const handleDecision = async (decision: 'approved' | 'published' | 'revision_required' | 'rejected') => {
    if (!selected) return;
    setBusy(true);
    try {
      await onDecision(selected.id, decision, note);
      setNote('');
    } finally {
      setBusy(false);
    }
  };

  const handleComment = async () => {
    if (!selected || !commentText.trim()) return;
    setBusy(true);
    try {
      await onAddComment(selected.id, commentSection, commentText);
      setCommentText('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Kiểm duyệt & Phê duyệt Đề cương</h1>
        <p className="text-sm text-slate-600 mt-1">
          Đánh giá chất lượng tự động (AI QA), nhận xét theo từng mục và ra quyết định phê duyệt xuất bản.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Queue List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          <div className="p-4 text-xs font-semibold text-slate-600 bg-slate-50 rounded-t-xl">
            Danh sách đề cương ({syllabuses.length})
          </div>
          {syllabuses.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelectedId(s.id)}
              className={`w-full text-left p-4 transition-colors ${
                selected?.id === s.id ? 'bg-teal-50/50' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-mono font-bold text-[#0F2A4A]">{s.courseCode}</span>
                <span className="text-slate-600 font-medium">{s.approvalStatus}</span>
              </div>
              <div className="text-sm font-semibold text-slate-900">{s.courseNameVi}</div>
              <div className="text-xs text-slate-500 mt-1">
                {s.lecturerName} · Điểm QA: <span className="font-mono">{s.qualityScore}/100</span>
              </div>
            </button>
          ))}
        </div>

        {/* Review Workspace */}
        {selected && qualityReport && (
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <h2 className="text-lg font-bold text-[#0F2A4A]">
                    {selected.courseCode} – {selected.courseNameVi}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Giảng viên: {selected.lecturerName} · Phiên bản V{selected.currentVersion} · Trạng thái: {selected.approvalStatus}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenEditor(selected.id)}
                    className="px-3 py-1.5 text-xs font-medium text-[#0F2A4A] border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Xem toàn văn
                  </button>
                  <button
                    type="button"
                    onClick={() => onRunAiReview(selected.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2A4A] hover:bg-[#1B365D] rounded-lg flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Chạy AI Review</span>
                  </button>
                </div>
              </div>

              {/* AI Quality Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Điểm tổng thể', val: qualityReport.overallScore },
                  { label: 'Độ đầy đủ', val: qualityReport.completenessScore },
                  { label: 'Tính nhất quán', val: qualityReport.consistencyScore },
                  { label: 'Định dạng bảng', val: qualityReport.formattingScore },
                ].map((m) => (
                  <div key={m.label} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-xs text-slate-500">{m.label}</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-[#0F2A4A] mt-1">{m.val}/100</div>
                  </div>
                ))}
              </div>

              <div className="space-y-2 text-xs">
                <div className="font-semibold text-slate-700">
                  Kết quả kiểm tra tự động ({qualityReport.errors.length} lỗi · {qualityReport.warnings.length} cảnh báo):
                </div>
                {qualityReport.errors.map((e, i) => (
                  <div key={i} className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-800">
                    <strong>[{e.sectionKey}]</strong> {e.message} — <em>{e.suggestion}</em>
                  </div>
                ))}
                {qualityReport.warnings.map((w, i) => (
                  <div key={i} className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-800">
                    <strong>[{w.sectionKey}]</strong> {w.message} — <em>{w.suggestion}</em>
                  </div>
                ))}
                {qualityReport.errors.length === 0 && qualityReport.warnings.length === 0 && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800">
                    Đề cương đạt đầy đủ các tiêu chí kiểm tra cấu trúc, chuẩn đầu ra CELO–PLO và trọng số đánh giá 100%.
                  </div>
                )}
              </div>

              {/* Approval Decision Box */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Ý kiến kết luận của Người kiểm duyệt / Hội đồng Khoa:
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Nhập ghi chú phê duyệt hoặc nội dung cần giảng viên chỉnh sửa..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDecision('approved')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Approve (Phê duyệt)
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDecision('published')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-lg flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-4 h-4" /> Publish (Xuất bản chính thức)
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDecision('revision_required')}
                    className="px-4 py-2 text-xs font-semibold text-amber-800 bg-amber-100 hover:bg-amber-200 rounded-lg flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4" /> Request Revision
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDecision('rejected')}
                    className="px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg flex items-center gap-1.5"
                  >
                    <XCircle className="w-4 h-4" /> Reject
                  </button>
                </div>
              </div>
            </div>

            {/* Section Comments */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <MessageSquare className="w-4 h-4 text-[#0D9488]" />
                <span>Nhận xét chi tiết theo mục ({syllabusComments.length})</span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={commentSection}
                  onChange={(e) => setCommentSection(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="general">Tổng quát</option>
                  <option value="section2">Mục 2: CELO & PLO</option>
                  <option value="section6">Mục 6: Đánh giá</option>
                  <option value="section8">Mục 8: Kế hoạch giảng dạy</option>
                  <option value="appendix3b">Phụ lục 3B: Rubric</option>
                </select>
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Viết nhận xét cho giảng viên..."
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  disabled={busy || !commentText.trim()}
                  onClick={handleComment}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2A4A] rounded-lg disabled:opacity-40 whitespace-nowrap"
                >
                  Gửi nhận xét
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {syllabusComments.map((c) => (
                  <div key={c.id} className="py-3 text-xs">
                    <div className="flex items-center justify-between text-slate-500">
                      <span className="font-semibold text-slate-800">{c.authorName} · [{c.sectionKey}]</span>
                      <span className="font-mono">{new Date(c.createdAt).toLocaleDateString('vi-VN')}</span>
                    </div>
                    <p className="text-slate-700 mt-1">{c.commentText}</p>
                  </div>
                ))}
                {syllabusReviews.map((r) => (
                  <div key={`rev-${r.id}`} className="py-3 text-xs text-slate-600">
                    <span className="font-semibold text-[#0F2A4A]">{r.reviewerName}</span> ({r.decision}) · Điểm QA {r.overallScore}/100: {r.summaryNote}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

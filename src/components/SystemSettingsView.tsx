import React, { useState } from 'react';
import { Cpu, ShieldCheck } from 'lucide-react';
import type { AiModelRecord } from '../types/app.ts';

interface SystemSettingsViewProps {
  aiModels: AiModelRecord[];
  onUpdateModel: (id: number, patch: { provider: string; modelCode: string; isActive: boolean }) => Promise<void>;
}

const TASK_LABELS: Record<string, string> = {
  document_parsing: 'Đọc & Phân tích tài liệu (Document Parsing)',
  info_extraction: 'Trích xuất cấu trúc JSON (Information Extraction)',
  section_classification: 'Phân loại nội dung 10 mục (Section Classification)',
  content_generation: 'Biên soạn nội dung học thuật (Content Generation)',
  academic_review: 'Kiểm định chất lượng Đề cương (Academic Review)',
  consistency_checking: 'Kiểm tra nhất quán chéo (Consistency Checking)',
  text_embedding: 'Nhúng vector RAG (Text Embedding)',
};

export const SystemSettingsView: React.FC<SystemSettingsViewProps> = ({ aiModels, onUpdateModel }) => {
  const [antiHallucination, setAntiHallucination] = useState(true);
  const [requireLecturerConfirm, setRequireLecturerConfirm] = useState(true);
  const [noTrainingPolicy, setNoTrainingPolicy] = useState(true);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Cấu hình Hệ thống & Multi-LLM Routing</h1>
        <p className="text-sm text-slate-600 mt-1">
          Phân công mô hình AI theo từng tác vụ chuyên biệt và thiết lập chính sách bảo toàn dữ liệu học thuật.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-[#0F2A4A]">
          <Cpu className="w-5 h-5 text-[#0D9488]" />
          <span>Bảng điều phối Mô hình AI theo Tác vụ</span>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-sm border-collapse">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="p-3 text-left border-b border-slate-200">Tác vụ AI</th>
                <th className="p-3 text-left border-b border-slate-200">Nhà cung cấp</th>
                <th className="p-3 text-left border-b border-slate-200">Mã mô hình</th>
                <th className="p-3 text-left border-b border-slate-200">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {aiModels.map((m) => (
                <tr key={m.id}>
                  <td className="p-3 font-medium text-slate-800">{TASK_LABELS[m.taskType] ?? m.taskType}</td>
                  <td className="p-3">
                    <select
                      value={m.provider}
                      onChange={(e) => onUpdateModel(m.id, { provider: e.target.value, modelCode: m.modelCode, isActive: m.isActive })}
                      className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                    >
                      <option value="Google Gemini">Google Gemini</option>
                      <option value="OpenAI">OpenAI</option>
                      <option value="Anthropic">Anthropic Claude</option>
                      <option value="Local LLM">Local LLM (Nội bộ)</option>
                    </select>
                  </td>
                  <td className="p-3">
                    <select
                      value={m.modelCode}
                      onChange={(e) => onUpdateModel(m.id, { provider: m.provider, modelCode: e.target.value, isActive: m.isActive })}
                      className="px-2.5 py-1.5 font-mono border border-slate-300 rounded bg-white"
                    >
                      <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                      <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                      <option value="gemini-embedding-2">gemini-embedding-2</option>
                    </select>
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={() => onUpdateModel(m.id, { provider: m.provider, modelCode: m.modelCode, isActive: !m.isActive })}
                      className={`font-semibold ${m.isActive ? 'text-emerald-700' : 'text-slate-400'}`}
                    >
                      {m.isActive ? 'Đang kích hoạt' : 'Tạm tắt'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-[#0F2A4A]">
          <ShieldCheck className="w-5 h-5 text-[#0D9488]" />
          <span>Chính sách Kiểm soát Nội dung & An toàn Học thuật</span>
        </div>

        <div className="space-y-3 text-sm">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={antiHallucination}
              onChange={(e) => setAntiHallucination(e.target.checked)}
              className="mt-1"
            />
            <div>
              <div className="font-medium text-slate-900">Chống bịa đặt dữ liệu định lượng (Anti-Hallucination Guard)</div>
              <div className="text-xs text-slate-500">Không tự ý tạo mã PLO, số tín chỉ hoặc trọng số đánh giá nếu không có căn cứ trong tài liệu nguồn.</div>
            </div>
          </label>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={requireLecturerConfirm}
              onChange={(e) => setRequireLecturerConfirm(e.target.checked)}
              className="mt-1"
            />
            <div>
              <div className="font-medium text-slate-900">Yêu cầu giảng viên xác nhận nội dung AI đề xuất</div>
              <div className="text-xs text-slate-500">Mọi mục được đánh dấu AI Suggested phải được xác nhận trước khi gửi phê duyệt chính thức.</div>
            </div>
          </label>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={noTrainingPolicy}
              onChange={(e) => setNoTrainingPolicy(e.target.checked)}
              className="mt-1"
            />
            <div>
              <div className="font-medium text-slate-900">Bảo mật tài liệu học thuật nội bộ</div>
              <div className="text-xs text-slate-500">Không sử dụng tài liệu đề cương của trường để huấn luyện mô hình công khai.</div>
            </div>
          </label>
        </div>
      </div>
    </div>
  );
};

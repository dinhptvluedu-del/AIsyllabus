import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, FileText, Sparkles, Upload } from 'lucide-react';
import type { TemplateRecord } from '../types/app.ts';

interface CreateSyllabusWizardProps {
  templates: TemplateRecord[];
  isAuthenticated: boolean;
  onCancel: () => void;
  onSubmitWizard: (payload: {
    courseCode: string;
    courseNameVi: string;
    courseNameEn: string;
    facultyName: string;
    programName: string;
    credits: number;
    semester: number;
    academicYear: string;
    templateId: number | null;
    modelName: string;
    generationMode: 'strict_extract' | 'extract_and_suggest';
    files: File[];
    rawText: string;
  }) => Promise<void>;
}

const STEPS = [
  '1. Thông tin học phần',
  '2. Nguồn dữ liệu',
  '3. Chọn biểu mẫu',
  '4. Chọn mô hình AI',
  '5. Chế độ biên soạn',
  '6. Khởi tạo Đề cương',
];

export const CreateSyllabusWizard: React.FC<CreateSyllabusWizardProps> = ({
  templates,
  isAuthenticated,
  onCancel,
  onSubmitWizard,
}) => {
  const [step, setStep] = useState(0);
  const [courseCode, setCourseCode] = useState('71SEWD40055');
  const [courseNameVi, setCourseNameVi] = useState('Kiến trúc Phần mềm Hiện đại');
  const [courseNameEn, setCourseNameEn] = useState('Modern Software Architecture');
  const [facultyName, setFacultyName] = useState('Khoa Công nghệ Thông tin');
  const [programName, setProgramName] = useState('Kỹ thuật phần mềm');
  const [credits, setCredits] = useState(3);
  const [semester, setSemester] = useState(5);
  const [academicYear, setAcademicYear] = useState('2026-2027');

  const [files, setFiles] = useState<File[]>([]);
  const [rawText, setRawText] = useState('');
  const [templateId, setTemplateId] = useState<number | null>(templates[0]?.id ?? null);
  const [modelName, setModelName] = useState('gemini-4-hydrogen');
  const [generationMode, setGenerationMode] = useState<'strict_extract' | 'extract_and_suggest'>('extract_and_suggest');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
    }
  };

  const handleGenerate = async () => {
    if (!courseCode.trim() || !courseNameVi.trim()) {
      setError('Vui lòng nhập đầy đủ Mã học phần và Tên học phần.');
      setStep(0);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmitWizard({
        courseCode,
        courseNameVi,
        courseNameEn,
        facultyName,
        programName,
        credits,
        semester,
        academicYear,
        templateId,
        modelName,
        generationMode,
        files,
        rawText,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể khởi tạo đề cương.');
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Tạo Đề cương Học phần Mới</h1>
          <p className="text-sm text-slate-600 mt-1">
            Quy trình 6 bước từ dữ liệu nguồn (Word, PDF, văn bản) ánh xạ tự động vào biểu mẫu 10 mục chuẩn.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 text-sm text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg bg-white whitespace-nowrap"
        >
          Hủy bỏ
        </button>
      </div>

      {/* Stepper */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-6 gap-2">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx)}
            className={`px-2.5 py-2 rounded-lg text-xs font-medium text-left transition-colors ${
              step === idx
                ? 'bg-[#0F2A4A] text-white'
                : idx < step
                  ? 'bg-teal-50 text-teal-800'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {!isAuthenticated && (
        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
          Bạn đang ở chế độ xem trước. Để lưu đề cương mới vào PostgreSQL và chạy Gemini AI trực tiếp, vui lòng đăng nhập bằng tài khoản Google ở thanh trên cùng.
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
      )}

      {/* Step Content */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        {step === 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mã học phần *</label>
              <input
                type="text"
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Số tín chỉ</label>
              <input
                type="number"
                min={1}
                max={10}
                value={credits}
                onChange={(e) => setCredits(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tên học phần (Tiếng Việt) *</label>
              <input
                type="text"
                value={courseNameVi}
                onChange={(e) => setCourseNameVi(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tên học phần (Tiếng Anh)</label>
              <input
                type="text"
                value={courseNameEn}
                onChange={(e) => setCourseNameEn(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Khoa / Viện</label>
              <input
                type="text"
                value={facultyName}
                onChange={(e) => setFacultyName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Chương trình đào tạo</label>
              <input
                type="text"
                value={programName}
                onChange={(e) => setProgramName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Năm học</label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Học kỳ</label>
              <select
                value={semester}
                onChange={(e) => setSemester(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value={1}>Học kỳ 1</option>
                <option value={2}>Học kỳ 2</option>
                <option value={3}>Học kỳ 3</option>
                <option value={4}>Học kỳ 4</option>
                <option value={5}>Học kỳ 5</option>
              </select>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center bg-slate-50/50">
              <Upload className="w-8 h-8 text-[#0F2A4A] mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-800">
                Tải lên tài liệu Word (.docx) hoặc PDF (.pdf)
              </p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Hỗ trợ chọn nhiều tệp cùng lúc để hệ thống phân tách cấu trúc, bảng biểu và OCR PDF.
              </p>
              <label className="inline-block px-4 py-2 text-xs font-semibold text-white bg-[#0F2A4A] hover:bg-[#1B365D] rounded-lg cursor-pointer">
                Chọn tệp từ máy tính
                <input
                  type="file"
                  accept=".docx,.pdf,.txt"
                  multiple
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            {files.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">Tài liệu đã chọn ({files.length}):</div>
                {files.map((f, idx) => (
                  <div key={`${f.name}-${idx}`} className="flex items-center justify-between text-xs bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                    <span className="flex items-center gap-2 font-medium text-slate-800">
                      <FileText className="w-4 h-4 text-[#0D9488]" />
                      {f.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-red-600 hover:underline"
                    >
                      Gỡ bỏ
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Hoặc dán trực tiếp nội dung đề cương / giáo trình nguồn:
              </label>
              <textarea
                rows={5}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Dán mục tiêu học phần, chuẩn đầu ra CELO, kế hoạch giảng dạy theo tuần hoặc danh mục giáo trình..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              Chọn biểu mẫu Word gốc làm khung cố định (giữ nguyên 10 section, bảng biểu và phụ lục khi xuất bản):
            </p>
            <div className="space-y-2.5">
              {templates.map((tpl) => (
                <label
                  key={tpl.id}
                  className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer ${
                    templateId === tpl.id ? 'border-[#0D9488] bg-teal-50/40' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="template"
                    checked={templateId === tpl.id}
                    onChange={() => setTemplateId(tpl.id)}
                    className="mt-1"
                  />
                  <div>
                    <div className="text-sm font-semibold text-[#0F2A4A]">{tpl.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {tpl.fileName} · Phiên bản {tpl.currentVersion} · Hiệu lực {tpl.effectiveDate}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">Chọn mô hình AI xử lý trích xuất và biên soạn nội dung:</p>
            {[
              { code: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen (Mặc định)', desc: 'Cân bằng tốc độ, đọc tài liệu dài & trích xuất JSON chuẩn xác' },
              { code: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash Lite', desc: 'Tối ưu tốc độ cho phân loại đoạn văn bản & tóm tắt nhanh' },
            ].map((m) => (
              <label
                key={m.code}
                className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer ${
                  modelName === m.code ? 'border-[#0D9488] bg-teal-50/40' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="model"
                  checked={modelName === m.code}
                  onChange={() => setModelName(m.code)}
                  className="mt-1"
                />
                <div>
                  <div className="text-sm font-semibold text-[#0F2A4A]">{m.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{m.desc}</div>
                </div>
              </label>
            ))}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">Chế độ kiểm soát nội dung AI (Chống bịa đặt học thuật):</p>
            <label
              className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer ${
                generationMode === 'extract_and_suggest' ? 'border-[#0D9488] bg-teal-50/40' : 'border-slate-200'
              }`}
            >
              <input
                type="radio"
                name="mode"
                checked={generationMode === 'extract_and_suggest'}
                onChange={() => setGenerationMode('extract_and_suggest')}
                className="mt-1"
              />
              <div>
                <div className="text-sm font-semibold text-[#0F2A4A]">Trích xuất từ nguồn & Đề xuất phần còn thiếu</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  AI trích xuất thông tin có căn cứ, đồng thời đề xuất nội dung cho mục thiếu (đánh dấu rõ để giảng viên xác nhận).
                </div>
              </div>
            </label>
            <label
              className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer ${
                generationMode === 'strict_extract' ? 'border-[#0D9488] bg-teal-50/40' : 'border-slate-200'
              }`}
            >
              <input
                type="radio"
                name="mode"
                checked={generationMode === 'strict_extract'}
                onChange={() => setGenerationMode('strict_extract')}
                className="mt-1"
              />
              <div>
                <div className="text-sm font-semibold text-[#0F2A4A]">Chỉ trích xuất nghiêm ngặt từ tài liệu nguồn</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Không tự đề xuất mục còn thiếu; đánh dấu "Missing Information" cho dữ liệu không tìm thấy trong nguồn.
                </div>
              </div>
            </label>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[#0F2A4A] font-semibold text-base">
              <CheckCircle2 className="w-5 h-5 text-[#0D9488]" />
              <span>Xác nhận cấu hình khởi tạo Đề cương</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div><span className="text-slate-500">Học phần:</span> <strong className="font-mono">{courseCode}</strong> – {courseNameVi}</div>
              <div><span className="text-slate-500">Tín chỉ / Năm học:</span> {credits} TC · {academicYear} (HK{semester})</div>
              <div><span className="text-slate-500">Tài liệu nguồn:</span> {files.length} tệp đính kèm {rawText ? '+ văn bản trực tiếp' : ''}</div>
              <div><span className="text-slate-500">Mô hình AI:</span> <span className="font-mono">{modelName}</span></div>
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại</span>
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#0F2A4A] hover:bg-[#1B365D] rounded-lg flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Tiếp tục</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 rounded-lg flex items-center gap-2 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>{submitting ? 'Đang xử lý...' : 'Generate Syllabus'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

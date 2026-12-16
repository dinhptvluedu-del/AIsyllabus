import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileText, X, AlertCircle } from 'lucide-react';
import type { ExportValidationReport, SyllabusDocumentData } from '../types/syllabus.ts';
import type { SyllabusVersionRecord } from '../types/app.ts';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  syllabusId: number;
  syllabusData: SyllabusDocumentData;
  currentVersion: string;
  versions: SyllabusVersionRecord[];
  isAuthenticated: boolean;
  onExportRequest: (opts: { format: 'docx' | 'pdf' | 'both'; versionNumber: string }) => Promise<{
    validationReport?: ExportValidationReport;
    docx?: { fileName: string; mimeType: string; base64: string };
    pdf?: { fileName: string; mimeType: string; base64: string };
  }>;
}

function downloadBase64File(base64: string, mimeType: string, fileName: string) {
  const byteChars = atob(base64);
  const byteNumbers = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteNumbers[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([new Uint8Array(byteNumbers)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  syllabusId,
  syllabusData,
  currentVersion,
  versions,
  onExportRequest,
}) => {
  const normalizedCurrentVersion = `V${currentVersion.replace(/^V/i, '')}`;
  const [format, setFormat] = useState<'docx' | 'pdf' | 'both'>('docx');
  const [selectedVersion, setSelectedVersion] = useState(normalizedCurrentVersion);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    fileNames: string[];
    timestamp: string;
    validationReport?: ExportValidationReport;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedVersion(`V${currentVersion.replace(/^V/i, '')}`);
      setResult(null);
      setError(null);
    }
  }, [isOpen, syllabusId, currentVersion]);

  if (!isOpen) return null;

  const handleExport = async () => {
    setExporting(true);
    setError(null);
    try {
      const res = await onExportRequest({ format, versionNumber: selectedVersion });
      const fileNames: string[] = [];
      if (res.docx) {
        downloadBase64File(res.docx.base64, res.docx.mimeType, res.docx.fileName);
        fileNames.push(res.docx.fileName);
      }
      if (res.pdf) {
        downloadBase64File(res.pdf.base64, res.pdf.mimeType, res.pdf.fileName);
        fileNames.push(res.pdf.fileName);
      }
      setResult({
        fileNames,
        timestamp: new Date().toLocaleString('vi-VN'),
        validationReport: res.validationReport,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xuất tài liệu thất bại.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">Xuất Đề cương Chi tiết (EXPORT DOCUMENT)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {syllabusData.generalInfo.courseCode} – {syllabusData.generalInfo.courseNameVi} · Sử dụng trực tiếp Template DOCX gốc
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại xuất tài liệu"
            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-5 space-y-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">1. Chọn định dạng xuất</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { id: 'docx', label: 'Word (.docx)', desc: 'Giữ nguyên template gốc' },
                { id: 'pdf', label: 'PDF (.pdf)', desc: 'Chuẩn in ấn Unicode A4' },
                { id: 'both', label: 'Cả Word và PDF', desc: 'Xuất đồng thời 2 định dạng' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormat(opt.id as 'docx' | 'pdf' | 'both')}
                  className={`p-3 text-left rounded-lg border transition-colors ${
                    format === opt.id
                      ? 'border-[#0D9488] bg-teal-50/50 text-[#0F2A4A]'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="text-sm font-semibold">{opt.label}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="export-version-select" className="block text-xs font-semibold text-slate-700 mb-2">
              2. Chọn phiên bản đề cương
            </label>
            <select
              id="export-version-select"
              value={selectedVersion}
              onChange={(e) => setSelectedVersion(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value={`V${currentVersion.replace(/^V/i, '')}`}>
                Phiên bản hiện tại (V{currentVersion.replace(/^V/i, '')})
              </option>
              {versions.map((v) => (
                <option key={v.id} value={v.versionNumber}>
                  {v.versionNumber} – {v.changeSummary}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-emerald-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Đã xuất thành công lúc {result.timestamp}</span>
                </span>
                <span className="font-mono text-slate-600">{result.fileNames.join(' · ')}</span>
              </div>

              {result.validationReport && (
                <div className="pt-2 border-t border-slate-200">
                  <div className="text-xs font-semibold text-[#0F2A4A] mb-2">
                    Báo cáo Kiểm tra Chất lượng Xuất bản (DOCX QA):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {result.validationReport.checks.map((chk) => (
                      <div key={chk.name} className="text-xs flex items-start gap-2 bg-white p-2 rounded border border-slate-200">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                            chk.passed ? 'text-emerald-600' : 'text-amber-600'
                          }`}
                        />
                        <div>
                          <div className="font-medium text-slate-800">{chk.name}</div>
                          <div className="text-slate-500">{chk.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#0F2A4A] hover:bg-[#1B365D] disabled:opacity-60 rounded-lg flex items-center gap-2 whitespace-nowrap"
          >
            {exporting ? (
              <span>Đang tạo tài liệu...</span>
            ) : (
              <>
                {format === 'pdf' ? <FileText className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                <span>Tải xuống ngay</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

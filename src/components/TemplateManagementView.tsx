import React, { useState } from 'react';
import { FileCode2, Save, Upload } from 'lucide-react';
import { FIXED_SYLLABUS_SECTIONS } from '../lib/template-schema.ts';
import type { TemplateRecord, TemplateVersionRecord } from '../types/app.ts';

interface TemplateManagementViewProps {
  templates: TemplateRecord[];
  templateVersions: TemplateVersionRecord[];
  onUploadTemplate: (file: File, name: string) => Promise<void>;
  onSaveMapping: (templateId: number, mapping: Record<string, string>) => Promise<void>;
}

export const TemplateManagementView: React.FC<TemplateManagementViewProps> = ({
  templates,
  templateVersions,
  onUploadTemplate,
  onSaveMapping,
}) => {
  const [selectedTplId, setSelectedTplId] = useState<number>(templates[0]?.id ?? 0);
  const [newTplName, setNewTplName] = useState('');
  const [uploading, setUploading] = useState(false);

  const selectedTpl = templates.find((t) => t.id === selectedTplId) ?? templates[0];
  const selectedVer = templateVersions.find((v) => v.templateId === selectedTpl?.id);
  const [mapping, setMapping] = useState<Record<string, string>>(
    () => (selectedVer?.fieldMappingJson as Record<string, string>) ?? {},
  );

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await onUploadTemplate(file, newTplName || file.name.replace(/\.docx$/i, ''));
      setNewTplName('');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Quản lý Biểu mẫu Đề cương (Template Engine)</h1>
          <p className="text-sm text-slate-600 mt-1">
            Quản lý file Word (.docx) gốc, cấu trúc 10 mục cố định và ánh xạ Placeholder OOXML.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newTplName}
            onChange={(e) => setNewTplName(e.target.value)}
            placeholder="Tên biểu mẫu mới..."
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          />
          <label className="px-4 py-2 text-sm font-semibold text-white bg-[#0F2A4A] hover:bg-[#1B365D] rounded-lg cursor-pointer flex items-center gap-2 whitespace-nowrap">
            <Upload className="w-4 h-4" />
            <span>{uploading ? 'Đang đọc DOCX...' : 'Upload Template .docx'}</span>
            <input type="file" accept=".docx" className="sr-only" onChange={handleUpload} />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <div className="p-4 text-xs font-semibold text-slate-600 bg-slate-50 rounded-t-xl">
              Biểu mẫu trong hệ thống ({templates.length})
            </div>
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedTplId(t.id);
                  const ver = templateVersions.find((v) => v.templateId === t.id);
                  setMapping((ver?.fieldMappingJson as Record<string, string>) ?? {});
                }}
                className={`w-full text-left p-4 ${selectedTpl?.id === t.id ? 'bg-teal-50/40' : 'hover:bg-slate-50'}`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-[#0F2A4A]">{t.templateCode}</span>
                  <span className="text-emerald-700 font-medium">{t.isDefault ? 'Mặc định' : t.status}</span>
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1">{t.name}</div>
                <div className="text-xs text-slate-500 mt-1">
                  File: {t.fileName} · Phiên bản V{t.currentVersion} · Hiệu lực {t.effectiveDate}
                </div>
              </button>
            ))}
          </div>

          {/* Mapping Editor */}
          {selectedTpl && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F2A4A]">
                  <FileCode2 className="w-4 h-4 text-[#0D9488]" />
                  <span>Template Mapping Editor</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSaveMapping(selectedTpl.id, mapping)}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0D9488] rounded-lg flex items-center gap-1"
                >
                  <Save className="w-3.5 h-3.5" /> Lưu Mapping
                </button>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
                {Object.entries(mapping).map(([token, targetPath]) => (
                  <div key={token} className="grid grid-cols-2 gap-2 items-center">
                    <span className="font-mono text-[#0F2A4A] bg-slate-50 px-2 py-1.5 rounded border border-slate-200 truncate">
                      {token}
                    </span>
                    <input
                      type="text"
                      value={targetPath}
                      onChange={(e) => setMapping((prev) => ({ ...prev, [token]: e.target.value }))}
                      className="px-2 py-1.5 font-mono border border-slate-300 rounded"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Fixed Section Schema */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0F172A]">
            Cấu trúc Section Cố định & Quy tắc Dữ liệu ({FIXED_SYLLABUS_SECTIONS.length} phần)
          </h2>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-2.5 text-left border-b border-slate-200">Mục</th>
                  <th className="p-2.5 text-left border-b border-slate-200">Tên Section</th>
                  <th className="p-2.5 text-left border-b border-slate-200">Kiểu dữ liệu</th>
                  <th className="p-2.5 text-left border-b border-slate-200">Placeholder OOXML</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {FIXED_SYLLABUS_SECTIONS.map((s) => (
                  <tr key={s.key}>
                    <td className="p-2.5 font-mono font-semibold text-[#0F2A4A]">{s.number}</td>
                    <td className="p-2.5 font-medium text-slate-800">{s.title}</td>
                    <td className="p-2.5 font-mono text-slate-600">{s.sectionType}</td>
                    <td className="p-2.5 font-mono text-[11px] text-slate-500">
                      {s.placeholders.join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

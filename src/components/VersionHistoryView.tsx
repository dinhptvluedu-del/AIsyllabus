import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, History, RotateCcw } from 'lucide-react';
import { diffSyllabusVersions } from '../lib/syllabus-rules.ts';
import type { SyllabusRecord, SyllabusVersionRecord } from '../types/app.ts';

interface VersionHistoryViewProps {
  syllabuses: SyllabusRecord[];
  versions: SyllabusVersionRecord[];
  onRestoreVersion: (syllabusId: number, versionId: number) => Promise<void>;
}

export const VersionHistoryView: React.FC<VersionHistoryViewProps> = ({
  syllabuses,
  versions,
  onRestoreVersion,
}) => {
  const [selectedSylId, setSelectedSylId] = useState<number>(syllabuses[0]?.id ?? 0);

  const sylVersions = useMemo(
    () => versions.filter((v) => v.syllabusId === selectedSylId),
    [versions, selectedSylId],
  );

  const [leftVerId, setLeftVerId] = useState<number>(0);
  const [rightVerId, setRightVerId] = useState<number>(0);

  const leftVer = sylVersions.find((v) => v.id === leftVerId) ?? sylVersions[sylVersions.length - 1];
  const rightVer = sylVersions.find((v) => v.id === rightVerId) ?? sylVersions[0];

  const diffs = useMemo(() => {
    if (!leftVer || !rightVer) return [];
    return diffSyllabusVersions(leftVer.snapshotJson, rightVer.snapshotJson);
  }, [leftVer, rightVer]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Lịch sử Phiên bản & So sánh Thay đổi</h1>
          <p className="text-sm text-slate-600 mt-1">
            Lưu trữ snapshot đầy đủ từng phiên bản đề cương, so sánh khác biệt giữa 2 phiên bản và khôi phục khi cần.
          </p>
        </div>

        <select
          value={selectedSylId}
          onChange={(e) => setSelectedSylId(Number(e.target.value))}
          aria-label="Chọn học phần xem lịch sử"
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          {syllabuses.map((s) => (
            <option key={s.id} value={s.id}>
              {s.courseCode} – {s.courseNameVi}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0F2A4A]">
            <History className="w-4 h-4 text-[#0D9488]" />
            <span>Các phiên bản đã lưu ({sylVersions.length})</span>
          </div>
          <div className="divide-y divide-slate-100">
            {sylVersions.map((v) => (
              <div key={v.id} className="py-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-[#0F2A4A]">{v.versionNumber}</span>
                  <span className="text-xs font-mono text-slate-500">
                    {new Date(v.createdAt).toLocaleDateString('vi-VN')}
                  </span>
                </div>
                <p className="text-xs text-slate-700">{v.changeSummary}</p>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-500">Tác giả: {v.createdByName}</span>
                  <button
                    type="button"
                    onClick={() => onRestoreVersion(selectedSylId, v.id)}
                    className="text-xs font-medium text-[#0D9488] hover:underline flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Khôi phục
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
              <ArrowLeftRight className="w-4 h-4 text-[#0D9488]" />
              <span>So sánh hai phiên bản</span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <select
                value={leftVer?.id ?? 0}
                onChange={(e) => setLeftVerId(Number(e.target.value))}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
              >
                {sylVersions.map((v) => (
                  <option key={v.id} value={v.id}>{v.versionNumber}</option>
                ))}
              </select>
              <span className="text-slate-400">vs</span>
              <select
                value={rightVer?.id ?? 0}
                onChange={(e) => setRightVerId(Number(e.target.value))}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
              >
                {sylVersions.map((v) => (
                  <option key={v.id} value={v.id}>{v.versionNumber}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {diffs.map((d) => (
              <div
                key={d.sectionKey}
                className={`py-3 px-3 rounded-lg ${d.changed ? 'bg-amber-50/50' : ''}`}
              >
                <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                  <span className="text-[#0F2A4A]">{d.sectionTitle}</span>
                  <span className={d.changed ? 'text-amber-700' : 'text-slate-400'}>
                    {d.changed ? 'Có thay đổi' : 'Không đổi'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
                  <div className="p-2 bg-slate-50 border border-slate-200 rounded">
                    <div className="font-mono text-[10px] text-slate-400 mb-0.5">{leftVer?.versionNumber}</div>
                    {d.beforeSummary}
                  </div>
                  <div className="p-2 bg-white border border-slate-200 rounded">
                    <div className="font-mono text-[10px] text-teal-600 mb-0.5">{rightVer?.versionNumber}</div>
                    {d.afterSummary}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

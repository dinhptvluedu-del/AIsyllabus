import React, { useMemo, useState } from 'react';
import { Copy, Download, Edit3, Search, Trash2 } from 'lucide-react';
import type { SyllabusRecord } from '../types/app.ts';

interface SyllabusListViewProps {
  syllabuses: SyllabusRecord[];
  onOpenEditor: (syllabusId: number) => void;
  onCreateNew: () => void;
  onClone: (syllabusId: number) => void;
  onDelete: (syllabusId: number) => void;
  onQuickExport: (syllabus: SyllabusRecord) => void;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  Draft: { label: 'Bản nháp', color: 'text-slate-600' },
  'AI Processing': { label: 'AI đang xử lý', color: 'text-blue-700' },
  'AI Generated': { label: 'AI đã biên soạn', color: 'text-teal-700' },
  'Under Review': { label: 'Chờ phê duyệt', color: 'text-amber-700' },
  'Revision Required': { label: 'Yêu cầu sửa', color: 'text-red-700' },
  Approved: { label: 'Đã phê duyệt', color: 'text-emerald-700' },
  Published: { label: 'Đã xuất bản', color: 'text-emerald-800 font-semibold' },
  Archived: { label: 'Lưu trữ', color: 'text-slate-400' },
};

export const SyllabusListView: React.FC<SyllabusListViewProps> = ({
  syllabuses,
  onOpenEditor,
  onCreateNew,
  onClone,
  onDelete,
  onQuickExport,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [facultyFilter, setFacultyFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [semesterFilter, setSemesterFilter] = useState('all');

  const faculties = useMemo(
    () => Array.from(new Set(syllabuses.map((s) => s.facultyName).filter(Boolean))),
    [syllabuses],
  );
  const years = useMemo(
    () => Array.from(new Set(syllabuses.map((s) => s.academicYear).filter(Boolean))),
    [syllabuses],
  );

  const filtered = useMemo(() => {
    return syllabuses.filter((s) => {
      const q = search.trim().toLowerCase();
      const matchQuery =
        !q ||
        s.courseCode.toLowerCase().includes(q) ||
        s.courseNameVi.toLowerCase().includes(q) ||
        s.lecturerName.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'all' || s.approvalStatus === statusFilter;
      const matchFaculty = facultyFilter === 'all' || s.facultyName === facultyFilter;
      const matchYear = yearFilter === 'all' || s.academicYear === yearFilter;
      const matchSemester = semesterFilter === 'all' || String(s.semester) === semesterFilter;
      return matchQuery && matchStatus && matchFaculty && matchYear && matchSemester;
    });
  }, [syllabuses, search, statusFilter, facultyFilter, yearFilter, semesterFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Quản lý Đề cương Học phần</h1>
          <p className="text-sm text-slate-600 mt-1">
            Tìm kiếm, lọc theo khoa, học kỳ, năm học, trạng thái và thao tác biên soạn hoặc nhân bản.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="px-4 py-2 text-sm font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Tạo đề cương mới
        </button>
      </div>

      {/* Filters bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-5 gap-3">
        <div className="md:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo mã học phần, tên học phần, giảng viên..."
            aria-label="Tìm kiếm đề cương"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
          />
        </div>

        <select
          value={facultyFilter}
          onChange={(e) => setFacultyFilter(e.target.value)}
          aria-label="Lọc theo khoa"
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">Tất cả Khoa/Viện</option>
          {faculties.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>

        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          aria-label="Lọc theo năm học"
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">Tất cả Năm học</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            aria-label="Lọc theo học kỳ"
            className="w-1/2 px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">Học kỳ</option>
            <option value="1">HK 1</option>
            <option value="2">HK 2</option>
            <option value="3">HK 3</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Lọc theo trạng thái"
            className="w-1/2 px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">Trạng thái</option>
            {Object.entries(STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4">Mã học phần</th>
              <th className="py-3 px-4">Tên học phần</th>
              <th className="py-3 px-4">Giảng viên</th>
              <th className="py-3 px-4">Năm học · HK</th>
              <th className="py-3 px-4">Phiên bản</th>
              <th className="py-3 px-4">Điểm QA</th>
              <th className="py-3 px-4">Trạng thái</th>
              <th className="py-3 px-4">Cập nhật</th>
              <th className="py-3 px-4 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filtered.map((s) => {
              const st = STATUS_LABELS[s.approvalStatus] ?? { label: s.approvalStatus, color: 'text-slate-700' };
              return (
                <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#0F2A4A]">
                    {s.courseCode}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{s.courseNameVi}</div>
                    <div className="text-xs text-slate-500">{s.facultyName}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{s.lecturerName}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                    {s.academicYear} · HK{s.semester}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-700">V{s.currentVersion}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-800">{s.qualityScore}/100</td>
                  <td className={`py-3 px-4 text-xs ${st.color}`}>{st.label}</td>
                  <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500">
                    {new Date(s.updatedAt).toLocaleDateString('vi-VN')}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenEditor(s.id)}
                        title={`Chỉnh sửa ${s.courseCode}`}
                        aria-label={`Chỉnh sửa ${s.courseCode}`}
                        className="p-1.5 text-[#0F2A4A] hover:bg-slate-100 rounded-md"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onQuickExport(s)}
                        title={`Xuất DOCX ${s.courseCode}`}
                        aria-label={`Xuất DOCX ${s.courseCode}`}
                        className="p-1.5 text-teal-700 hover:bg-teal-50 rounded-md"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onClone(s.id)}
                        title={`Sao chép ${s.courseCode}`}
                        aria-label={`Sao chép ${s.courseCode}`}
                        className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(s.id)}
                        title={`Xóa ${s.courseCode}`}
                        aria-label={`Xóa ${s.courseCode}`}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-md"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={9} className="py-10 text-center text-sm text-slate-500">
                  Không tìm thấy đề cương nào khớp điều kiện lọc.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

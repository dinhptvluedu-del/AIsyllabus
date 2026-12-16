import React, { useState } from 'react';
import { Bell, CalendarClock } from 'lucide-react';
import type { ScheduleRecord, SyllabusRecord } from '../types/app.ts';

interface UpdateScheduleViewProps {
  schedules: ScheduleRecord[];
  syllabuses: SyllabusRecord[];
  onUpdateSchedule: (scheduleId: number, patch: { submissionDeadline: string; reviewDeadline: string; nextReviewDate: string }) => Promise<void>;
  onSendReminder: (scheduleId: number) => Promise<void>;
}

export const UpdateScheduleView: React.FC<UpdateScheduleViewProps> = ({
  schedules,
  syllabuses,
  onUpdateSchedule,
  onSendReminder,
}) => {
  const [periodView, setPeriodView] = useState<'month' | 'quarter' | 'year'>('year');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [subDeadline, setSubDeadline] = useState('');
  const [revDeadline, setRevDeadline] = useState('');
  const [nextDate, setNextDate] = useState('');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Lịch Cập nhật & Cảnh báo Thời hạn</h1>
          <p className="text-sm text-slate-600 mt-1">
            Theo dõi hạn biên soạn, hạn kiểm duyệt, ngày áp dụng và gửi cảnh báo đến giảng viên.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'month', label: 'Theo Tháng' },
            { id: 'quarter', label: 'Theo Quý' },
            { id: 'year', label: 'Năm học' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriodView(tab.id as 'month' | 'quarter' | 'year')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                periodView === tab.id ? 'bg-white text-[#0F2A4A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4">Học phần</th>
              <th className="py-3 px-4">Bắt đầu</th>
              <th className="py-3 px-4">Hạn nộp ĐCCT</th>
              <th className="py-3 px-4">Hạn kiểm duyệt</th>
              <th className="py-3 px-4">Kỳ rà soát tiếp</th>
              <th className="py-3 px-4">Cảnh báo</th>
              <th className="py-3 px-4 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {schedules.map((sc) => {
              const syl = syllabuses.find((s) => s.id === sc.syllabusId);
              const isEditing = editingId === sc.id;
              return (
                <tr key={sc.id}>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#0F2A4A]">
                      {syl ? `${syl.courseCode} – ${syl.courseNameVi}` : `#${sc.syllabusId}`}
                    </div>
                    <div className="text-xs text-slate-500">
                      {syl?.lecturerName} · {sc.academicYear} (HK{sc.semester})
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600">{sc.startDate}</td>
                  <td className="py-3 px-4 font-mono text-xs">
                    {isEditing ? (
                      <input
                        type="date"
                        value={subDeadline}
                        onChange={(e) => setSubDeadline(e.target.value)}
                        className="px-2 py-1 border border-slate-300 rounded"
                      />
                    ) : (
                      sc.submissionDeadline
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">
                    {isEditing ? (
                      <input
                        type="date"
                        value={revDeadline}
                        onChange={(e) => setRevDeadline(e.target.value)}
                        className="px-2 py-1 border border-slate-300 rounded"
                      />
                    ) : (
                      sc.reviewDeadline
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">
                    {isEditing ? (
                      <input
                        type="date"
                        value={nextDate}
                        onChange={(e) => setNextDate(e.target.value)}
                        className="px-2 py-1 border border-slate-300 rounded"
                      />
                    ) : (
                      sc.nextReviewDate
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    {sc.alertStatus === 'overdue' ? (
                      <span className="text-red-700">Quá hạn</span>
                    ) : sc.alertStatus === 'due_soon' ? (
                      <span className="text-amber-700">Sắp đến hạn</span>
                    ) : (
                      <span className="text-emerald-700">Đúng tiến độ</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                    {isEditing ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await onUpdateSchedule(sc.id, {
                            submissionDeadline: subDeadline,
                            reviewDeadline: revDeadline,
                            nextReviewDate: nextDate,
                          });
                          setEditingId(null);
                        }}
                        className="px-2.5 py-1 text-xs font-semibold text-white bg-[#0D9488] rounded"
                      >
                        Lưu
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(sc.id);
                          setSubDeadline(sc.submissionDeadline);
                          setRevDeadline(sc.reviewDeadline);
                          setNextDate(sc.nextReviewDate);
                        }}
                        className="px-2.5 py-1 text-xs text-slate-700 border border-slate-300 rounded hover:bg-slate-50 inline-flex items-center gap-1"
                      >
                        <CalendarClock className="w-3.5 h-3.5" /> Đặt hạn
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSendReminder(sc.id)}
                      className="px-2.5 py-1 text-xs font-medium text-[#0F2A4A] bg-slate-100 hover:bg-slate-200 rounded inline-flex items-center gap-1"
                    >
                      <Bell className="w-3.5 h-3.5" /> Nhắc nhở
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

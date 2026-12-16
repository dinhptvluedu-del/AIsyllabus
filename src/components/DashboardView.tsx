import React from 'react';
import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock, FileSpreadsheet, Sparkles } from 'lucide-react';
import type { ActivityLogRecord, PageKey, ScheduleRecord, SyllabusRecord } from '../types/app.ts';

interface DashboardViewProps {
  syllabuses: SyllabusRecord[];
  schedules: ScheduleRecord[];
  activityLogs: ActivityLogRecord[];
  onNavigate: (page: PageKey) => void;
  onOpenEditor: (syllabusId: number) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  syllabuses,
  schedules,
  activityLogs,
  onNavigate,
  onOpenEditor,
}) => {
  const total = syllabuses.length;
  const completed = syllabuses.filter((s) => s.approvalStatus === 'Published' || s.approvalStatus === 'Approved').length;
  const aiProcessing = syllabuses.filter((s) => s.approvalStatus === 'AI Processing' || s.approvalStatus === 'AI Generated').length;
  const underReview = syllabuses.filter((s) => s.approvalStatus === 'Under Review').length;
  const overdue = schedules.filter((sc) => sc.alertStatus === 'overdue').length;

  const kpis = [
    { label: 'Tổng số đề cương', value: total, note: 'Năm học 2026-2027', icon: FileSpreadsheet, tone: 'text-[#0F2A4A]' },
    { label: 'Đã hoàn thành & Xuất bản', value: completed, note: `${total ? Math.round((completed / total) * 100) : 0}% tổng số`, icon: CheckCircle2, tone: 'text-emerald-700' },
    { label: 'Đang xử lý / AI biên soạn', value: aiProcessing, note: 'Cần giảng viên rà soát', icon: Sparkles, tone: 'text-teal-700' },
    { label: 'Đang chờ phê duyệt', value: underReview, note: 'Tại Hội đồng Khoa', icon: Clock, tone: 'text-amber-700' },
    { label: 'Quá hạn cập nhật', value: overdue, note: 'Cần nhắc nhở gấp', icon: AlertTriangle, tone: 'text-red-700' },
  ];

  const statusBreakdown = [
    { label: 'Đã xuất bản (Published)', count: syllabuses.filter((s) => s.approvalStatus === 'Published').length, color: 'bg-emerald-600' },
    { label: 'Đã phê duyệt (Approved)', count: syllabuses.filter((s) => s.approvalStatus === 'Approved').length, color: 'bg-teal-600' },
    { label: 'Đang kiểm duyệt (Under Review)', count: underReview, color: 'bg-amber-500' },
    { label: 'Yêu cầu chỉnh sửa (Revision Required)', count: syllabuses.filter((s) => s.approvalStatus === 'Revision Required').length, color: 'bg-red-600' },
    { label: 'Bản nháp / AI (Draft / AI)', count: syllabuses.filter((s) => ['Draft', 'AI Generated', 'AI Processing'].includes(s.approvalStatus)).length, color: 'bg-slate-400' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Tổng quan tiến độ Đề cương Học phần</h1>
          <p className="text-sm text-slate-600 mt-1">
            Theo dõi trạng thái biên soạn, chất lượng chuẩn đầu ra và lịch cập nhật định kỳ theo năm học.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('syllabuses')}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Xem danh sách đề cương
          </button>
          <button
            type="button"
            onClick={() => onNavigate('create')}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Tạo đề cương mới
          </button>
        </div>
      </div>

      {/* 5-column KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
                <span>{kpi.label}</span>
                <Icon className={`w-4 h-4 ${kpi.tone}`} />
              </div>
              <div className={`text-3xl font-bold font-mono tabular-nums ${kpi.tone}`}>{kpi.value}</div>
              <div className="text-xs text-slate-500 mt-2">{kpi.note}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Progress Breakdown Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">Phân bổ trạng thái phê duyệt</h2>
              <p className="text-xs text-slate-500 mt-0.5">Tỷ lệ hoàn thành trên tổng số {total} học phần đang quản lý</p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600">Năm học 2026-2027</span>
          </div>

          <div className="space-y-4">
            {statusBreakdown.map((item) => {
              const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
              return (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{item.label}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {item.count} học phần · {pct}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full ${item.color} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-8 pt-6 border-t border-slate-100">
            <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Đề cương trọng tâm cần chú ý</h3>
            <div className="divide-y divide-slate-100">
              {syllabuses.map((s) => (
                <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0F2A4A] truncate">
                      <span className="font-mono tabular-nums mr-2">{s.courseCode}</span>
                      {s.courseNameVi}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {s.lecturerName} · Phiên bản {s.currentVersion} · Điểm QA {s.qualityScore}/100
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenEditor(s.id)}
                    className="px-3 py-1.5 text-xs font-medium text-[#0F2A4A] bg-slate-100 hover:bg-slate-200 rounded-md flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <span>Mở trình soạn thảo</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Upcoming Schedule & Recent Activity */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#0F172A]">Lịch cập nhật & Hạn nộp</h2>
              <button
                type="button"
                onClick={() => onNavigate('schedules')}
                className="text-xs font-medium text-[#0D9488] hover:underline whitespace-nowrap"
              >
                Xem tất cả
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {schedules.map((sc) => {
                const syl = syllabuses.find((x) => x.id === sc.syllabusId);
                const alertText =
                  sc.alertStatus === 'overdue'
                    ? 'Quá hạn nộp'
                    : sc.alertStatus === 'due_soon'
                      ? 'Sắp đến hạn'
                      : 'Đúng tiến độ';
                const alertColor =
                  sc.alertStatus === 'overdue'
                    ? 'text-red-700'
                    : sc.alertStatus === 'due_soon'
                      ? 'text-amber-700'
                      : 'text-emerald-700';

                return (
                  <div key={sc.id} className="py-3 flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-slate-900">
                        {syl ? `${syl.courseCode} – ${syl.courseNameVi}` : `Đề cương #${sc.syllabusId}`}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        Nộp: {sc.submissionDeadline} · Duyệt: {sc.reviewDeadline}
                      </div>
                    </div>
                    <span className={`text-xs font-semibold whitespace-nowrap ${alertColor}`}>
                      {alertText}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-bold text-[#0F172A] mb-4">Hoạt động gần đây</h2>
            <div className="divide-y divide-slate-100">
              {activityLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="py-2.5 text-xs">
                  <div className="font-medium text-slate-800">
                    {log.actorName} <span className="text-slate-500 font-normal">({log.action})</span>
                  </div>
                  <div className="text-slate-500 mt-0.5 font-mono tabular-nums">
                    {log.entityType} #{log.entityId} · {new Date(log.createdAt).toLocaleDateString('vi-VN')}
                  </div>
                </div>
              ))}
              {activityLogs.length === 0 && (
                <p className="text-xs text-slate-500 py-2">Chưa có hoạt động nào được ghi nhận.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

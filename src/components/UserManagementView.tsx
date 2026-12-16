import React from 'react';
import { Shield } from 'lucide-react';
import type { AppUser } from '../types/app.ts';
import type { UserRoleCode } from '../types/syllabus.ts';

interface UserManagementViewProps {
  users: AppUser[];
  currentUserRole: UserRoleCode;
  onChangeRole: (userId: number, roleCode: UserRoleCode) => Promise<void>;
}

const ROLE_LABELS: Record<UserRoleCode, string> = {
  system_admin: 'Quản trị hệ thống',
  faculty_admin: 'Quản trị khoa',
  lecturer: 'Giảng viên',
  reviewer: 'Người kiểm duyệt',
};

export const UserManagementView: React.FC<UserManagementViewProps> = ({
  users,
  currentUserRole,
  onChangeRole,
}) => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Quản lý Người dùng & Phân quyền RBAC</h1>
        <p className="text-sm text-slate-600 mt-1">
          Phân vai trò truy cập theo 4 cấp: Quản trị hệ thống, Quản trị khoa, Giảng viên và Người kiểm duyệt.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {(Object.entries(ROLE_LABELS) as Array<[UserRoleCode, string]>).map(([code, name]) => (
          <div key={code} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0F2A4A] mb-1">
              <Shield className="w-4 h-4 text-[#0D9488]" />
              <span>{name}</span>
            </div>
            <div className="text-xs text-slate-500 font-mono">{code}</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-2">
              {users.filter((u) => u.roleCode === code).length} tài khoản
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4">Họ và tên</th>
              <th className="py-3 px-4">Email</th>
              <th className="py-3 px-4">Học hàm / Học vị</th>
              <th className="py-3 px-4">Vai trò RBAC</th>
              <th className="py-3 px-4">Trạng thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="py-3 px-4 font-medium text-slate-900">{u.fullName}</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-600">{u.email}</td>
                <td className="py-3 px-4 text-xs text-slate-600">{u.academicRank || '—'}</td>
                <td className="py-3 px-4">
                  <select
                    value={u.roleCode}
                    disabled={currentUserRole !== 'system_admin'}
                    onChange={(e) => onChangeRole(u.id, e.target.value as UserRoleCode)}
                    aria-label={`Vai trò của ${u.fullName}`}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white disabled:opacity-60"
                  >
                    {Object.entries(ROLE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    ))}
                  </select>
                </td>
                <td className="py-3 px-4 text-xs font-medium text-emerald-700">
                  {u.status === 'inactive' ? 'Tạm khóa' : 'Đang hoạt động'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

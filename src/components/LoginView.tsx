import React from 'react';
import { ArrowRight, BookOpenCheck, FileCheck2, ShieldCheck } from 'lucide-react';

interface LoginViewProps {
  onGoogleLogin: () => void;
  onEnterPreview: () => void;
  authLoading: boolean;
  authError: string | null;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onGoogleLogin,
  onEnterPreview,
  authLoading,
  authError,
}) => {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 px-6">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 bg-[#0F2A4A] text-white rounded-xl p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 text-teal-300 text-sm font-medium mb-6">
              <BookOpenCheck className="w-5 h-5" />
              <span>Hệ thống Quản trị Học thuật Đại học</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight leading-tight text-balance mb-4">
              Biên soạn & Chuẩn hóa Đề cương Chi tiết Học phần bằng AI
            </h1>
            <p className="text-slate-300 text-sm leading-relaxed max-w-xl">
              Bảo toàn 100% cấu trúc 10 mục và Phụ lục 3A/3B theo biểu mẫu Word chuẩn (ĐCCT_71SEWE30034). Tự động trích xuất dữ liệu từ tài liệu Word/PDF, kiểm tra nhất quán CELO–PLO và xuất bản DOCX/PDF giữ nguyên định dạng gốc.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-8 mt-8 border-t border-white/15">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white mb-1">
                <FileCheck2 className="w-4 h-4 text-teal-300" />
                <span>Bảo toàn Template OOXML</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Ghi dữ liệu trực tiếp vào file Word mẫu gốc, mở rộng hàng bảng biểu và giữ nguyên Header/Footer.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white mb-1">
                <ShieldCheck className="w-4 h-4 text-teal-300" />
                <span>Phân quyền RBAC & Kiểm duyệt</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Quản trị hệ thống · Quản trị khoa · Giảng viên · Người kiểm duyệt cùng lịch sử phiên bản đầy đủ.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-10 flex flex-col justify-center">
          <div className="mb-8">
            <h2 className="text-xl font-bold text-[#0F172A] mb-2">Đăng nhập hệ thống</h2>
            <p className="text-sm text-slate-600">
              Sử dụng tài khoản Google trường đại học để đồng bộ dữ liệu đề cương vào cơ sở dữ liệu PostgreSQL.
            </p>
          </div>

          {authError && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
              {authError}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={onGoogleLogin}
              disabled={authLoading}
              className="w-full py-2.5 px-4 bg-[#0F2A4A] hover:bg-[#1B365D] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2.5 whitespace-nowrap"
            >
              <span>{authLoading ? 'Đang xác thực...' : 'Đăng nhập với Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="relative py-3 flex items-center">
              <div className="flex-grow border-t border-slate-200" />
              <span className="px-3 text-xs text-slate-400">hoặc</span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <button
              type="button"
              onClick={onEnterPreview}
              className="w-full py-2.5 px-5 bg-white hover:bg-slate-50 text-[#0F2A4A] border border-slate-300 text-[13px] leading-snug font-medium rounded-lg transition-colors flex items-center justify-center gap-2 text-center"
            >
              <span>Khám phá Không gian Mẫu (ĐCCT 71SEWE30034)</span>
            </button>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-100 text-xs text-slate-500 space-y-1.5">
            <p className="font-medium text-slate-700">Vai trò được hỗ trợ:</p>
            <p>Quản trị hệ thống · Quản trị khoa · Giảng viên · Người kiểm duyệt</p>
          </div>
        </div>
      </div>
    </div>
  );
};

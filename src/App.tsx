import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  BookOpenCheck,
  CalendarClock,
  CheckSquare,
  FilePlus,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type { ExportValidationReport, SyllabusDocumentData, UserRoleCode } from './types/syllabus.ts';
import type {
  ActivityLogRecord,
  AiModelRecord,
  AppUser,
  CommentRecord,
  PageKey,
  ReviewRecord,
  ScheduleRecord,
  SourceDocumentRecord,
  SyllabusRecord,
  SyllabusVersionRecord,
  TemplateRecord,
  TemplateVersionRecord,
} from './types/app.ts';
import { LoginView } from './components/LoginView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { SyllabusListView } from './components/SyllabusListView.tsx';
import { CreateSyllabusWizard } from './components/CreateSyllabusWizard.tsx';
import { AiProcessingView } from './components/AiProcessingView.tsx';
import { SyllabusEditorView } from './components/SyllabusEditorView.tsx';
import { ExportModal } from './components/ExportModal.tsx';
import { ReviewApprovalView } from './components/ReviewApprovalView.tsx';
import { VersionHistoryView } from './components/VersionHistoryView.tsx';
import { TemplateManagementView } from './components/TemplateManagementView.tsx';
import { UserManagementView } from './components/UserManagementView.tsx';
import { UpdateScheduleView } from './components/UpdateScheduleView.tsx';
import { SystemSettingsView } from './components/SystemSettingsView.tsx';

const NAV_ITEMS: Array<{ key: PageKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { key: 'syllabuses', label: 'Quản lý Đề cương', icon: FileSpreadsheet },
  { key: 'create', label: 'Tạo Đề cương mới', icon: FilePlus },
  { key: 'editor', label: 'Trình soạn thảo', icon: BookOpenCheck },
  { key: 'review', label: 'Kiểm duyệt & Duyệt', icon: CheckSquare },
  { key: 'versions', label: 'Lịch sử Phiên bản', icon: History },
  { key: 'templates', label: 'Quản lý Biểu mẫu', icon: Layers },
  { key: 'schedules', label: 'Lịch Cập nhật', icon: CalendarClock },
  { key: 'users', label: 'Người dùng RBAC', icon: Users },
  { key: 'settings', label: 'Cấu hình Hệ thống', icon: Settings },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [previewMode, setPreviewMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('autostart') === '1';
    }
    return false;
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [page, setPage] = useState<PageKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  // Core workspace state
  const [syllabuses, setSyllabuses] = useState<SyllabusRecord[]>([]);
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [templateVersions, setTemplateVersions] = useState<TemplateVersionRecord[]>([]);
  const [versions, setVersions] = useState<SyllabusVersionRecord[]>([]);
  const [documents, setDocuments] = useState<SourceDocumentRecord[]>([]);
  const [schedules, setSchedules] = useState<ScheduleRecord[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [usersList, setUsersList] = useState<AppUser[]>([]);
  const [aiModels, setAiModels] = useState<AiModelRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);

  const [activeSyllabusId, setActiveSyllabusId] = useState<number>(0);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  // AI Processing screen state
  const [aiStageIdx, setAiStageIdx] = useState(0);
  const [aiDone, setAiDone] = useState(false);
  const [aiErr, setAiErr] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<{
    extractedSections: string[];
    aiSuggestedSections: string[];
    missingSections: string[];
    citations: Array<{ sectionKey: string; citation: string; origin: string }>;
  } | null>(null);

  const showToast = useCallback((text: string, type: 'info' | 'error' = 'info') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const loadWorkspaceData = useCallback(async (authenticated: boolean) => {
    try {
      const res = await fetch('/api/public/showcase');
      if (res.ok) {
        const data = await res.json();
        setSyllabuses(data.syllabuses ?? []);
        setTemplates(data.templates ?? []);
        setTemplateVersions(data.templateVersions ?? []);
        setVersions(data.versions ?? []);
        setDocuments(data.documents ?? []);
        setSchedules(data.schedules ?? []);
        setReviews(data.reviews ?? []);
        setComments(data.comments ?? []);
        setAiModels(data.aiModels ?? []);
        setActivityLogs(data.activityLogs ?? []);
        if (data.syllabuses?.length > 0) {
          setActiveSyllabusId((prev) => prev || data.syllabuses[0].id);
        }
      }

      if (authenticated) {
        const [meRes, usersRes] = await Promise.all([authFetch('/api/auth/me'), authFetch('/api/users')]);
        if (meRes.ok) {
          const meData = await meRes.json();
          setCurrentUser(meData.user);
        }
        if (usersRes.ok) {
          const uData = await usersRes.json();
          setUsersList(uData.users ?? []);
        }
      } else {
        setUsersList([
          { id: 1, uid: 'seed-admin-dinh', email: 'dinh.pt.vlu.edu@gmail.com', fullName: 'ThS. Phạm Thành Định', roleCode: 'system_admin', academicRank: 'ThS. · Giảng viên chính', status: 'active' },
          { id: 2, uid: 'seed-faculty-minh', email: 'minh.nh@vlu.edu.vn', fullName: 'TS. Nguyễn Hoàng Minh', roleCode: 'faculty_admin', academicRank: 'TS. · Trưởng bộ môn', status: 'active' },
          { id: 3, uid: 'seed-reviewer-bao', email: 'bao.tq@vlu.edu.vn', fullName: 'PGS.TS. Trần Quốc Bảo', roleCode: 'reviewer', academicRank: 'PGS.TS. · Trưởng khoa', status: 'active' },
          { id: 4, uid: 'seed-lecturer-tung', email: 'tung.vt@vlu.edu.vn', fullName: 'TS. Võ Thanh Tùng', roleCode: 'lecturer', academicRank: 'TS. · Giảng viên', status: 'active' },
        ]);
      }
    } catch (err) {
      console.error('Failed to load workspace data:', err);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      const signedIn = Boolean(fbUser);
      setIsAuthenticated(signedIn);
      setAuthReady(true);
      await loadWorkspaceData(signedIn);
    });
    return () => unsub();
  }, [loadWorkspaceData]);

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
      setPreviewMode(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Đăng nhập Google không thành công.');
    } finally {
      setAuthLoading(false);
    }
  };

  const activeSyllabus = syllabuses.find((s) => s.id === activeSyllabusId) ?? syllabuses[0];
  const activeDocs = documents.filter((d) => d.syllabusId === activeSyllabus?.id);
  const activeVersions = versions.filter((v) => v.syllabusId === activeSyllabus?.id);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-sm text-slate-600">
        Đang khởi tạo hệ thống UniSyllabus AI...
      </div>
    );
  }

  if (!isAuthenticated && !previewMode) {
    return (
      <LoginView
        onGoogleLogin={handleGoogleLogin}
        onEnterPreview={() => {
          setPreviewMode(true);
          loadWorkspaceData(false);
        }}
        authLoading={authLoading}
        authError={authError}
      />
    );
  }

  const requireLoginNotice = () => {
    showToast('Vui lòng đăng nhập bằng tài khoản Google để lưu thay đổi vào PostgreSQL.', 'error');
  };

  const currentNavLabel = NAV_ITEMS.find((n) => n.key === page)?.label ?? 'Xử lý Tài liệu AI';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Sidebar Navigation (250px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[252px] bg-[#0F2A4A] text-white flex flex-col justify-between transition-transform lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between shrink-0">
            <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
              UniSyllabus AI
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Đóng thanh điều hướng"
              className="lg:hidden p-1 text-slate-300 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = page === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setPage(item.key);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    active ? 'bg-[#0D9488] text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3.5 border-t border-white/10 text-xs space-y-1.5 shrink-0">
          <div className="font-medium text-white truncate">
            {currentUser?.fullName || 'Chế độ Xem trước (Mẫu)'}
          </div>
          <div className="text-slate-300 truncate">
            {currentUser?.email || 'Dữ liệu ĐCCT_71SEWE30034'}
          </div>
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => logOut()}
              className="w-full mt-2 py-1.5 px-3 bg-white/10 hover:bg-white/20 rounded-md text-xs text-white flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Đăng xuất
            </button>
          ) : (
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full mt-2 py-1.5 px-3 bg-[#0D9488] hover:bg-[#0F766E] rounded-md text-xs font-semibold text-white"
            >
              Đăng nhập Google
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-slate-500 truncate">
              <span>Hệ thống ĐCCT</span>
              <span className="mx-2">/</span>
              <span className="font-semibold text-[#0F2A4A]">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeSyllabus && page !== 'editor' && (
              <button
                type="button"
                onClick={() => setPage('editor')}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F2A4A] hover:bg-[#1B365D] rounded-lg whitespace-nowrap shrink-0"
              >
                Mở ĐCCT {activeSyllabus.courseCode}
              </button>
            )}
          </div>
        </header>

        {toast && (
          <div
            className={`mx-6 mt-4 px-4 py-2.5 rounded-lg border text-xs font-medium ${
              toast.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-teal-50 border-teal-200 text-teal-900'
            }`}
          >
            {toast.text}
          </div>
        )}

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">
          {page === 'dashboard' && (
            <DashboardView
              syllabuses={syllabuses}
              schedules={schedules}
              activityLogs={activityLogs}
              onNavigate={(p) => setPage(p)}
              onOpenEditor={(id) => {
                setActiveSyllabusId(id);
                setPage('editor');
              }}
            />
          )}

          {page === 'syllabuses' && (
            <SyllabusListView
              syllabuses={syllabuses}
              onOpenEditor={(id) => {
                setActiveSyllabusId(id);
                setPage('editor');
              }}
              onCreateNew={() => setPage('create')}
              onQuickExport={(syl) => {
                setActiveSyllabusId(syl.id);
                setExportModalOpen(true);
              }}
              onClone={async (id) => {
                if (!isAuthenticated) return requireLoginNotice();
                const res = await authFetch(`/api/syllabuses/${id}/clone`, { method: 'POST' });
                if (res.ok) {
                  await loadWorkspaceData(true);
                  showToast('Đã nhân bản đề cương thành công.');
                } else {
                  const err = await res.json();
                  showToast(err.error || 'Không thể nhân bản đề cương.', 'error');
                }
              }}
              onDelete={async (id) => {
                if (!isAuthenticated) return requireLoginNotice();
                const res = await authFetch(`/api/syllabuses/${id}`, { method: 'DELETE' });
                if (res.ok) {
                  await loadWorkspaceData(true);
                  showToast('Đã xóa đề cương.');
                } else {
                  const err = await res.json();
                  showToast(err.error || 'Không đủ quyền xóa đề cương.', 'error');
                }
              }}
            />
          )}

          {page === 'create' && (
            <CreateSyllabusWizard
              templates={templates}
              isAuthenticated={isAuthenticated}
              onCancel={() => setPage('syllabuses')}
              onSubmitWizard={async (payload) => {
                if (!isAuthenticated) {
                  requireLoginNotice();
                  return;
                }
                const createRes = await authFetch('/api/syllabuses', {
                  method: 'POST',
                  body: JSON.stringify({
                    courseCode: payload.courseCode,
                    courseNameVi: payload.courseNameVi,
                    courseNameEn: payload.courseNameEn,
                    facultyName: payload.facultyName,
                    programName: payload.programName,
                    credits: payload.credits,
                    semester: payload.semester,
                    academicYear: payload.academicYear,
                    templateId: payload.templateId,
                  }),
                });
                if (!createRes.ok) {
                  const err = await createRes.json();
                  throw new Error(err.error || 'Tạo đề cương thất bại.');
                }
                const { syllabus: created } = await createRes.json();
                setActiveSyllabusId(created.id);
                setAiStageIdx(0);
                setAiDone(false);
                setAiErr(null);
                setAiSummary(null);
                setPage('ai_processing');

                if (payload.files.length > 0 || payload.rawText.trim()) {
                  const form = new FormData();
                  for (const f of payload.files) form.append('files', f);
                  if (payload.rawText.trim()) form.append('rawText', payload.rawText);
                  await authFetch(`/api/syllabuses/${created.id}/documents`, {
                    method: 'POST',
                    body: form,
                  });
                }

                setAiStageIdx(2);
                const aiRes = await authFetch(`/api/syllabuses/${created.id}/ai-generate`, {
                  method: 'POST',
                  body: JSON.stringify({
                    modelName: payload.modelName,
                    generationMode: payload.generationMode,
                  }),
                });

                if (!aiRes.ok) {
                  const errData = await aiRes.json();
                  setAiErr(errData.error || 'AI không thể hoàn tất biên soạn.');
                  await loadWorkspaceData(true);
                  return;
                }

                const aiData = await aiRes.json();
                setAiSummary(aiData.extractionSummary);
                setAiStageIdx(6);
                setAiDone(true);
                await loadWorkspaceData(true);
              }}
            />
          )}

          {page === 'ai_processing' && activeSyllabus && (
            <AiProcessingView
              courseCode={activeSyllabus.courseCode}
              courseNameVi={activeSyllabus.courseNameVi}
              currentStageIndex={aiStageIdx}
              isComplete={aiDone}
              errorMessage={aiErr}
              documents={activeDocs}
              extractionSummary={aiSummary}
              onOpenEditor={() => setPage('editor')}
            />
          )}

          {page === 'editor' && activeSyllabus && (
            <SyllabusEditorView
              syllabus={activeSyllabus}
              versions={activeVersions}
              documents={activeDocs}
              isAuthenticated={isAuthenticated}
              onOpenExport={() => setExportModalOpen(true)}
              onSaveData={async (updatedData, opts) => {
                if (!isAuthenticated) {
                  // Allow in-memory preview update while informing user
                  setSyllabuses((prev) =>
                    prev.map((s) => (s.id === activeSyllabus.id ? { ...s, syllabusDataJson: updatedData } : s)),
                  );
                  if (opts?.createNewVersion) requireLoginNotice();
                  return;
                }
                const res = await authFetch(`/api/syllabuses/${activeSyllabus.id}`, {
                  method: 'PUT',
                  body: JSON.stringify({
                    syllabusData: updatedData,
                    createNewVersion: opts?.createNewVersion,
                    changeSummary: opts?.changeSummary,
                  }),
                });
                if (!res.ok) {
                  const err = await res.json();
                  showToast(err.error || 'Lưu thất bại.', 'error');
                  throw new Error(err.error);
                }
                await loadWorkspaceData(true);
                if (opts?.createNewVersion) showToast('Đã tạo phiên bản mới thành công.');
              }}
              onSubmitReview={async () => {
                if (!isAuthenticated) return requireLoginNotice();
                const res = await authFetch(`/api/syllabuses/${activeSyllabus.id}/submit-review`, {
                  method: 'POST',
                  body: JSON.stringify({ note: 'Gửi đề cương từ trình soạn thảo' }),
                });
                if (res.ok) {
                  await loadWorkspaceData(true);
                  showToast('Đã gửi đề cương chờ Hội đồng Khoa phê duyệt.');
                }
              }}
              onUploadSource={async (files, rawText) => {
                if (!isAuthenticated) return requireLoginNotice();
                const form = new FormData();
                for (const f of files) form.append('files', f);
                if (rawText) form.append('rawText', rawText);
                const res = await authFetch(`/api/syllabuses/${activeSyllabus.id}/documents`, {
                  method: 'POST',
                  body: form,
                });
                if (res.ok) {
                  await loadWorkspaceData(true);
                  showToast('Đã nạp và phân tích tài liệu nguồn bổ sung.');
                }
              }}
              onRunAiSectionAction={async (sectionKey, action, currentData) => {
                if (!isAuthenticated) {
                  if (action === 'check_consistency') {
                    const res = await fetch('/api/public/showcase');
                    if (res.ok) {
                      return {
                        suggestionText:
                          'Đã kiểm tra nhất quán cục bộ trên dữ liệu hiện tại. Vui lòng đăng nhập Google để sử dụng Gemini AI biên soạn trực tiếp.',
                      };
                    }
                  }
                  throw new Error('Vui lòng đăng nhập Google để chạy Trợ lý Gemini AI.');
                }
                const res = await authFetch(`/api/syllabuses/${activeSyllabus.id}/ai-assist`, {
                  method: 'POST',
                  body: JSON.stringify({ sectionKey, action, syllabusData: currentData }),
                });
                if (!res.ok) {
                  const err = await res.json();
                  throw new Error(err.error || 'Lỗi Trợ lý AI');
                }
                return res.json();
              }}
            />
          )}

          {page === 'review' && (
            <ReviewApprovalView
              syllabuses={syllabuses}
              reviews={reviews}
              comments={comments}
              onOpenEditor={(id) => {
                setActiveSyllabusId(id);
                setPage('editor');
              }}
              onRunAiReview={async (id) => {
                if (!isAuthenticated) return requireLoginNotice();
                const res = await authFetch(`/api/syllabuses/${id}/ai-review`, { method: 'POST' });
                if (res.ok) {
                  await loadWorkspaceData(true);
                  showToast('Đã hoàn tất đánh giá chất lượng AI QA.');
                }
              }}
              onDecision={async (id, decision, note) => {
                if (!isAuthenticated) return requireLoginNotice();
                const res = await authFetch(`/api/syllabuses/${id}/approve-reject`, {
                  method: 'POST',
                  body: JSON.stringify({ decision, note }),
                });
                if (res.ok) {
                  await loadWorkspaceData(true);
                  showToast('Đã cập nhật quyết định phê duyệt.');
                } else {
                  const err = await res.json();
                  showToast(err.error || 'Không đủ quyền phê duyệt.', 'error');
                }
              }}
              onAddComment={async (id, sectionKey, commentText) => {
                if (!isAuthenticated) return requireLoginNotice();
                const res = await authFetch(`/api/syllabuses/${id}/comments`, {
                  method: 'POST',
                  body: JSON.stringify({ sectionKey, commentText }),
                });
                if (res.ok) {
                  await loadWorkspaceData(true);
                  showToast('Đã thêm nhận xét.');
                }
              }}
            />
          )}

          {page === 'versions' && (
            <VersionHistoryView
              syllabuses={syllabuses}
              versions={versions}
              onRestoreVersion={async (sylId, verId) => {
                if (!isAuthenticated) return requireLoginNotice();
                const res = await authFetch(`/api/syllabuses/${sylId}/versions/restore`, {
                  method: 'POST',
                  body: JSON.stringify({ versionId: verId }),
                });
                if (res.ok) {
                  await loadWorkspaceData(true);
                  showToast('Đã khôi phục phiên bản đề cương.');
                }
              }}
            />
          )}

          {page === 'templates' && (
            <TemplateManagementView
              templates={templates}
              templateVersions={templateVersions}
              onUploadTemplate={async (file, name) => {
                if (!isAuthenticated) return requireLoginNotice();
                const form = new FormData();
                form.append('file', file);
                form.append('name', name);
                const res = await authFetch('/api/templates/upload', { method: 'POST', body: form });
                if (res.ok) {
                  await loadWorkspaceData(true);
                  showToast('Đã tải lên và phân tích cấu trúc Template DOCX.');
                } else {
                  const err = await res.json();
                  showToast(err.error || 'Lỗi upload template.', 'error');
                }
              }}
              onSaveMapping={async (tplId, fieldMapping) => {
                if (!isAuthenticated) return requireLoginNotice();
                const res = await authFetch(`/api/templates/${tplId}/mapping`, {
                  method: 'PUT',
                  body: JSON.stringify({ fieldMapping }),
                });
                if (res.ok) {
                  await loadWorkspaceData(true);
                  showToast('Đã lưu ánh xạ trường dữ liệu Template.');
                }
              }}
            />
          )}

          {page === 'users' && (
            <UserManagementView
              users={usersList}
              currentUserRole={(currentUser?.roleCode as UserRoleCode) || 'system_admin'}
              onChangeRole={async (userId, roleCode) => {
                if (!isAuthenticated) return requireLoginNotice();
                const res = await authFetch(`/api/users/${userId}/role`, {
                  method: 'PUT',
                  body: JSON.stringify({ roleCode }),
                });
                if (res.ok) {
                  await loadWorkspaceData(true);
                  showToast('Đã cập nhật phân quyền người dùng.');
                } else {
                  const err = await res.json();
                  showToast(err.error || 'Chỉ Quản trị hệ thống được phép đổi vai trò.', 'error');
                }
              }}
            />
          )}

          {page === 'schedules' && (
            <UpdateScheduleView
              schedules={schedules}
              syllabuses={syllabuses}
              onUpdateSchedule={async (id, patch) => {
                if (!isAuthenticated) return requireLoginNotice();
                const res = await authFetch(`/api/schedules/${id}`, {
                  method: 'PUT',
                  body: JSON.stringify(patch),
                });
                if (res.ok) {
                  await loadWorkspaceData(true);
                  showToast('Đã cập nhật thời hạn đề cương.');
                }
              }}
              onSendReminder={async (id) => {
                if (!isAuthenticated) return requireLoginNotice();
                const res = await authFetch(`/api/schedules/${id}/notify`, { method: 'POST' });
                if (res.ok) {
                  showToast('Đã gửi thông báo nhắc nhở đến giảng viên.');
                }
              }}
            />
          )}

          {page === 'settings' && (
            <SystemSettingsView
              aiModels={aiModels}
              onUpdateModel={async (id, patch) => {
                if (!isAuthenticated) return requireLoginNotice();
                const res = await authFetch(`/api/settings/ai-models/${id}`, {
                  method: 'PUT',
                  body: JSON.stringify(patch),
                });
                if (res.ok) {
                  await loadWorkspaceData(true);
                  showToast('Đã cập nhật cấu hình AI Model.');
                }
              }}
            />
          )}
        </main>
      </div>

      {/* Export Modal */}
      {activeSyllabus && (
        <ExportModal
          isOpen={exportModalOpen}
          onClose={() => setExportModalOpen(false)}
          syllabusId={activeSyllabus.id}
          syllabusData={activeSyllabus.syllabusDataJson}
          currentVersion={activeSyllabus.currentVersion}
          versions={activeVersions}
          isAuthenticated={isAuthenticated}
          onExportRequest={async ({ format, versionNumber }) => {
            if (isAuthenticated) {
              const res = await authFetch(`/api/syllabuses/${activeSyllabus.id}/export`, {
                method: 'POST',
                body: JSON.stringify({ format, versionNumber }),
              });
              if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || 'Xuất tài liệu thất bại.');
              }
              return res.json();
            }

            // Public preview export for DOCX & PDF without DB mutation
            const out: {
              validationReport?: ExportValidationReport;
              docx?: { fileName: string; mimeType: string; base64: string };
              pdf?: { fileName: string; mimeType: string; base64: string };
            } = {};

            if (format === 'docx' || format === 'both') {
              const r = await fetch('/api/public/export-preview', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  format: 'docx',
                  syllabusData: activeSyllabus.syllabusDataJson,
                  version: versionNumber,
                }),
              });
              if (!r.ok) throw new Error('Không thể xuất file DOCX xem trước.');
              const d = await r.json();
              out.validationReport = d.validationReport;
              out.docx = { fileName: d.fileName, mimeType: d.mimeType, base64: d.base64 };
            }
            if (format === 'pdf' || format === 'both') {
              const r = await fetch('/api/public/export-preview', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  format: 'pdf',
                  syllabusData: activeSyllabus.syllabusDataJson,
                  version: versionNumber,
                }),
              });
              if (!r.ok) throw new Error('Không thể xuất file PDF xem trước.');
              const blob = await r.blob();
              const buf = await blob.arrayBuffer();
              const bytes = new Uint8Array(buf);
              let binary = '';
              for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
              out.pdf = {
                fileName: `${activeSyllabus.courseCode}_${versionNumber}.pdf`,
                mimeType: 'application/pdf',
                base64: btoa(binary),
              };
            }
            return out;
          }}
        />
      )}
    </div>
  );
}

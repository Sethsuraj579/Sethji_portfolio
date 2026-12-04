import React, { useEffect, useState } from 'react';
import { type User } from 'firebase/auth';
import { Cloud, CloudOff, ExternalLink, LogIn, LogOut, RotateCcw, Save, X } from 'lucide-react';
import {
  CONTAINER_SPECS,
  DEFAULT_PROFILE,
  PROFILE_LIMITS,
  RESUME_PDF_PATH,
  type DepotMode,
  type DepotProgressData,
  type UserProfileData,
} from '../profileData';

interface ProfileDrawerProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  authReady: boolean;
  profile: UserProfileData;
  progress: DepotProgressData;
  syncStatus: 'idle' | 'saving' | 'synced' | 'error';
  syncError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveProfile: (next: UserProfileData) => Promise<void>;
  onResetProgress: () => Promise<void>;
  onJumpToContainer: (id: string) => void;
}

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({
  open,
  onClose,
  user,
  authReady,
  profile,
  progress,
  syncStatus,
  syncError,
  onSignIn,
  onSignOut,
  onSaveProfile,
  onResetProgress,
  onJumpToContainer,
}) => {
  const [form, setForm] = useState<UserProfileData>(profile);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const updateField = <K extends keyof UserProfileData>(key: K, value: UserProfileData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveProfile(form);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2400);
  };

  const handleRestoreDefaults = () => {
    setForm((prev) => ({
      ...DEFAULT_PROFILE,
      depotMode: prev.depotMode,
    }));
  };

  const openedCount = progress.openedContainers.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-black/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex h-full w-full max-w-2xl flex-col overflow-hidden bg-[#F6EDE1] text-[#1A1D2B] shadow-2xl sm:h-[min(92vh,860px)] sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1A1D2B]/12 px-6 py-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#1F2E5C]/75">
              Portfolio Profile &amp; Cloud Sync
            </p>
            <h2
              id="profile-drawer-title"
              className="mt-0.5 text-xl font-extrabold tracking-tight text-[#1F2E5C]"
            >
              {form.fullName || 'Profile Details'}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={RESUME_PDF_PATH}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#1F2E5C]/25 px-3.5 py-2 text-xs font-bold text-[#1F2E5C] transition-colors hover:bg-[#1F2E5C]/10"
            >
              Resume PDF
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile drawer"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#1A1D2B]/15 text-[#1F2E5C] transition-colors hover:bg-[#1F2E5C]/10 focus-visible:outline-2 focus-visible:outline-[#1F2E5C]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Cloud Sync & Auth Bar */}
          <section className="rounded-xl border border-[#1A1D2B]/12 bg-white/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1F2E5C]/10 text-[#1F2E5C]">
                  {user ? <Cloud className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}
                </div>
                <div>
                  <p className="text-sm font-bold text-[#1F2E5C]">
                    {user
                      ? `Synced as ${user.displayName || user.email}`
                      : authReady
                        ? 'Local Storage Mode (Sign in to sync across devices)'
                        : 'Checking sync session...'}
                  </p>
                  <p className="text-xs text-[#1A1D2B]/70">
                    {syncStatus === 'saving'
                      ? 'Saving changes to Firestore...'
                      : syncStatus === 'synced'
                        ? 'Profile and container progress synced to cloud.'
                        : user
                          ? user.email
                          : 'Changes save locally until you sign in with Google.'}
                  </p>
                </div>
              </div>

              {user ? (
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#1F2E5C]/25 px-4 py-2 text-xs font-bold text-[#1F2E5C] transition-colors hover:bg-[#1F2E5C]/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  disabled={!authReady}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#1F2E5C] px-4 py-2 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign In with Google
                </button>
              )}
            </div>

            {syncError && (
              <p className="mt-3 rounded-lg bg-[#F0653F]/12 px-3 py-2 text-xs font-semibold text-[#B53717]">
                {syncError}
              </p>
            )}
          </section>

          {/* Depot Progress & Mode */}
          <section className="rounded-xl border border-[#1A1D2B]/12 bg-white/80 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#1F2E5C]">
                  Depot Exploration Progress ({openedCount} / {CONTAINER_SPECS.length})
                </h3>
                <p className="text-xs text-[#1A1D2B]/70">
                  Select any container below to inspect it with the gantry crane.
                </p>
              </div>
              {openedCount > 0 && (
                <button
                  type="button"
                  onClick={() => void onResetProgress()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#1A1D2B]/15 px-3 py-1.5 text-xs font-bold text-[#1F2E5C] hover:bg-[#1F2E5C]/8"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Progress
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {CONTAINER_SPECS.map((spec) => {
                const visited = progress.openedContainers.includes(spec.id);
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => {
                      onJumpToContainer(spec.id);
                      onClose();
                    }}
                    className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                      visited
                        ? 'border-[#1F2E5C] bg-[#1F2E5C] text-white'
                        : 'border-[#1A1D2B]/20 bg-[#F6EDE1]/60 text-[#1F2E5C] hover:bg-[#1F2E5C]/10'
                    }`}
                  >
                    {spec.label.replace('\n', ' ')}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1A1D2B]/10 pt-3">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#1F2E5C]">
                  3D Container Card Content
                </p>
                <p className="text-xs text-[#1A1D2B]/70">
                  Display your synced resume inside the containers or switch to the demo preset.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-[#1A1D2B]/8 p-1">
                {(['profile', 'nadia'] as DepotMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateField('depotMode', mode)}
                    className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                      form.depotMode === mode
                        ? 'bg-[#1F2E5C] text-white'
                        : 'text-[#1F2E5C] hover:bg-white/60'
                    }`}
                  >
                    {mode === 'profile' ? 'My Resume' : 'Nadia Preset'}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Profile Form */}
          <form id="profile-sync-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                  Full Name *
                </span>
                <input
                  type="text"
                  required
                  maxLength={PROFILE_LIMITS.fullName}
                  value={form.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                  Headline / Role
                </span>
                <input
                  type="text"
                  maxLength={PROFILE_LIMITS.headline}
                  value={form.headline}
                  onChange={(e) => updateField('headline', e.target.value)}
                  className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                  Email
                </span>
                <input
                  type="email"
                  maxLength={PROFILE_LIMITS.email}
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                  Phone
                </span>
                <input
                  type="text"
                  maxLength={PROFILE_LIMITS.phone}
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                Location
              </span>
              <input
                type="text"
                maxLength={PROFILE_LIMITS.location}
                value={form.location}
                onChange={(e) => updateField('location', e.target.value)}
                className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                  LinkedIn
                </span>
                <input
                  type="text"
                  maxLength={PROFILE_LIMITS.linkedin}
                  value={form.linkedin}
                  onChange={(e) => updateField('linkedin', e.target.value)}
                  className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                  GitHub
                </span>
                <input
                  type="text"
                  maxLength={PROFILE_LIMITS.github}
                  value={form.github}
                  onChange={(e) => updateField('github', e.target.value)}
                  className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                  Wikimedia
                </span>
                <input
                  type="text"
                  maxLength={PROFILE_LIMITS.wikimedia}
                  value={form.wikimedia}
                  onChange={(e) => updateField('wikimedia', e.target.value)}
                  className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                Summary
              </span>
              <textarea
                rows={3}
                maxLength={PROFILE_LIMITS.summary}
                value={form.summary}
                onChange={(e) => updateField('summary', e.target.value)}
                className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                Education
              </span>
              <input
                type="text"
                maxLength={PROFILE_LIMITS.education}
                value={form.education}
                onChange={(e) => updateField('education', e.target.value)}
                className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                Technical Skills
              </span>
              <textarea
                rows={2}
                maxLength={PROFILE_LIMITS.skills}
                value={form.skills}
                onChange={(e) => updateField('skills', e.target.value)}
                className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                Work Experience
              </span>
              <textarea
                rows={2}
                maxLength={PROFILE_LIMITS.workExperience}
                value={form.workExperience}
                onChange={(e) => updateField('workExperience', e.target.value)}
                className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                Open-Source Experience
              </span>
              <textarea
                rows={2}
                maxLength={PROFILE_LIMITS.openSource}
                value={form.openSource}
                onChange={(e) => updateField('openSource', e.target.value)}
                className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                Projects
              </span>
              <textarea
                rows={2}
                maxLength={PROFILE_LIMITS.projects}
                value={form.projects}
                onChange={(e) => updateField('projects', e.target.value)}
                className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[#1F2E5C]">
                Certifications &amp; Skill Badges
              </span>
              <textarea
                rows={2}
                maxLength={PROFILE_LIMITS.certifications}
                value={form.certifications}
                onChange={(e) => updateField('certifications', e.target.value)}
                className="w-full rounded-lg border border-[#1A1D2B]/20 bg-white px-3 py-2.5 text-sm font-medium text-[#1A1D2B] focus:border-[#1F2E5C] focus:outline-none"
              />
            </label>
          </form>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1A1D2B]/12 bg-white/70 px-6 py-4">
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#1A1D2B]/20 px-4 py-2 text-xs font-bold text-[#1F2E5C] transition-colors hover:bg-[#1F2E5C]/8"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Load Resume Defaults
          </button>

          <div className="flex items-center gap-3">
            {savedToast && (
              <span className="text-xs font-bold text-[#1F2E5C]">
                {user ? 'Saved & synced' : 'Saved locally'}
              </span>
            )}
            <button
              type="submit"
              form="profile-sync-form"
              disabled={syncStatus === 'saving'}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F0653F] px-6 py-2.5 text-sm font-extrabold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {user ? 'Save & Sync' : 'Save Progress'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

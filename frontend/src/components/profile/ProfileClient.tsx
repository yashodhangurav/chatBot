'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Pencil,
  Sun,
} from 'lucide-react';
import { SafeUserDTO, ThemePreference } from '@/types/user';
import { AiModelInfo, AiProvider } from '@/types/chat';
import { ChatMode } from '@/types/agent';
import { apiAi, apiAuth, ApiClientError, apiUsers } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { useTheme } from '@/components/providers/ThemeProvider';
import {
  GlassButton,
  GlassCard,
  GlassInput,
  GlassTabs,
  GlassToast,
} from '@/components/glass';

interface ProfileClientProps {
  initialUser: SafeUserDTO;
}

const FALLBACK_MODELS: AiModelInfo[] = [
  {
    id: 'gemini:gemini-2.5-flash',
    name: 'Google Gemini',
    subtitle: 'gemini-2.5-flash',
    provider: 'gemini',
    model: 'gemini-2.5-flash',
    type: 'Cloud AI',
    tag: 'Multimodal & Reasoning',
    status: 'available',
  },
  {
    id: 'groq:openai/gpt-oss-20b',
    name: 'Groq LLaMA / GPT-OSS',
    subtitle: 'openai/gpt-oss-20b',
    provider: 'groq',
    model: 'openai/gpt-oss-20b',
    type: 'Fast Cloud AI',
    tag: 'Low-Latency Inference',
    status: 'available',
  },
  {
    id: 'ollama:qwen3.5:4b',
    name: 'Qwen 3.5 4B',
    subtitle: 'Local AI · Ollama',
    provider: 'ollama',
    model: 'qwen3.5:4b',
    type: 'Local AI',
    tag: 'Ollama',
    status: 'available',
  },
];

function formatDateSafe(value: string | number | Date, mounted: boolean): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  if (!mounted) {
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeZone: 'UTC',
    }).format(d);
  }
  return d.toLocaleDateString(undefined, { dateStyle: 'medium' });
}

export function ProfileClient({ initialUser }: ProfileClientProps) {
  const router = useRouter();
  const { setTheme: applyGlobalTheme, mounted } = useTheme();

  const [user, setUser] = useState<SafeUserDTO>(initialUser);
  const [models, setModels] = useState<AiModelInfo[]>([]);

  // Inline Edit Profile state
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(initialUser.name);
  const [savingName, setSavingName] = useState(false);

  // Preferences state
  const [theme, setTheme] = useState<ThemePreference>(initialUser.preferences.theme || 'system');
  const [preferredProvider, setPreferredProvider] = useState<AiProvider>(
    initialUser.preferences.preferredProvider || 'gemini'
  );
  const [preferredModel, setPreferredModel] = useState<string>(
    initialUser.preferences.preferredModel || 'gemini-2.5-flash'
  );
  const [preferredChatMode, setPreferredChatMode] = useState<ChatMode>(
    initialUser.preferences.preferredChatMode || 'ask'
  );
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [toastNotice, setToastNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Security & password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Discreet account deletion disclosure
  const [dangerExpanded, setDangerExpanded] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiAi.getModelsList();
        if (!cancelled && Array.isArray(data?.models) && data.models.length > 0) {
          setModels(data.models);
        }
      } catch {
        // Use fallback models quietly
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const displayModels = models.length > 0 ? models : FALLBACK_MODELS;

  const hasUnsavedPreferences = useMemo(() => {
    const prefs = user.preferences;
    return (
      theme !== (prefs.theme || 'system') ||
      preferredProvider !== (prefs.preferredProvider || 'gemini') ||
      preferredModel !== (prefs.preferredModel || 'gemini-2.5-flash') ||
      preferredChatMode !== (prefs.preferredChatMode || 'ask')
    );
  }, [user.preferences, theme, preferredProvider, preferredModel, preferredChatMode]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) {
      setToastNotice({ type: 'err', text: 'Display name cannot be empty.' });
      return;
    }

    setSavingName(true);
    setToastNotice(null);
    try {
      const data = await apiUsers.updateProfile({ name: trimmed });
      if (data?.user) {
        setUser(data.user);
        setDraftName(data.user.name);
      }
      setIsEditingName(false);
      setToastNotice({ type: 'ok', text: 'Profile updated.' });
      router.refresh();
    } catch (err) {
      setToastNotice({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Unable to update display name.',
      });
    } finally {
      setSavingName(false);
    }
  };

  const handleThemePick = (next: ThemePreference) => {
    setTheme(next);
    applyGlobalTheme(next);
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    setToastNotice(null);

    try {
      const data = await apiUsers.updateProfile({
        preferences: {
          theme,
          preferredProvider,
          preferredModel,
          preferredChatMode,
        },
      });
      if (data?.user) {
        setUser(data.user);
      }
      applyGlobalTheme(theme);
      setToastNotice({ type: 'ok', text: 'Preferences saved.' });
      router.refresh();
    } catch (err) {
      setToastNotice({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Unable to save preferences.',
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordNotice(null);

    if (newPassword.length < 12) {
      setPasswordNotice({ type: 'err', text: 'New password must be at least 12 characters.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordNotice({ type: 'err', text: 'New passwords do not match.' });
      return;
    }

    setSavingPassword(true);
    try {
      await apiUsers.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordNotice({
        type: 'ok',
        text: 'Password updated. Other active sessions have been signed out.',
      });
    } catch (err) {
      setPasswordNotice({
        type: 'err',
        text: err instanceof ApiClientError ? err.message : 'Unable to update password.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiAuth.logout();
    } catch {
      // Proceed to login redirect regardless
    } finally {
      router.push('/login');
      router.refresh();
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);

    if (deleteConfirmText !== 'DELETE') {
      setDeleteError('Type DELETE in uppercase to confirm account removal.');
      return;
    }

    setDeletingAccount(true);
    try {
      await apiUsers.deleteAccount({
        password: deletePassword,
        confirmation: 'DELETE',
      });
      router.push('/login');
      router.refresh();
    } catch (err) {
      setDeleteError(
        err instanceof ApiClientError ? err.message : 'Unable to delete account.'
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  const initials =
    user.name
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'Y';

  const selectedModelComposite = `${preferredProvider}::${preferredModel}`;

  return (
    <div className="min-h-screen yindra-canvas text-[var(--text-primary)]">
      {/* Subtle Minimal Navigation Bar matching Main Chat Header */}
      <header className="sticky top-0 z-20 px-4 sm:px-6 pt-3 pb-2">
        <div className="max-w-2xl mx-auto h-13 px-4 glass-surface rounded-[22px] flex items-center justify-between">
          <Link
            href="/"
            className="yindra-press yindra-focus flex items-center gap-2.5 rounded-[12px] py-1"
          >
            <span className="size-8 rounded-full glass-surface-subtle flex items-center justify-center">
              <YindraLogo size={18} />
            </span>
            <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              YINDRA
            </span>
          </Link>

          <Link href="/">
            <GlassButton variant="glass" size="sm">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Chat</span>
            </GlassButton>
          </Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-4 pb-16 space-y-5">
        {toastNotice && (
          <div className="fixed bottom-5 right-5 z-50">
            <GlassToast
              tone={toastNotice.type === 'ok' ? 'success' : 'danger'}
              onDismiss={() => setToastNotice(null)}
            >
              {toastNotice.text}
            </GlassToast>
          </div>
        )}

        {/* 1. Profile Header */}
        <GlassCard surface="main" radius="card" className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="size-14 rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] text-base font-semibold flex items-center justify-center flex-shrink-0 shadow-[var(--shadow-glass-pill)]">
                {initials}
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] truncate">
                  {user.name}
                </h1>
                <p className="text-sm text-[var(--text-secondary)] truncate mt-0.5">
                  {user.email}
                </p>
              </div>
            </div>

            {!isEditingName && (
              <GlassButton
                variant="glass"
                size="sm"
                onClick={() => {
                  setDraftName(user.name);
                  setIsEditingName(true);
                }}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit profile</span>
              </GlassButton>
            )}
          </div>

          {isEditingName && (
            <form
              onSubmit={handleSaveName}
              className="mt-5 pt-5 border-t border-[var(--glass-divider)] flex flex-col sm:flex-row sm:items-end gap-3"
            >
              <div className="flex-1 min-w-0">
                <label
                  htmlFor="profile-display-name"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Display name
                </label>
                <GlassInput
                  id="profile-display-name"
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={80}
                  autoFocus
                  required
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <GlassButton
                  type="button"
                  variant="glass"
                  size="sm"
                  onClick={() => {
                    setDraftName(user.name);
                    setIsEditingName(false);
                  }}
                >
                  Cancel
                </GlassButton>
                <GlassButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={savingName || !draftName.trim() || draftName.trim() === user.name}
                >
                  {savingName && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save</span>
                </GlassButton>
              </div>
            </form>
          )}
        </GlassCard>

        {/* 2. Account Information */}
        <GlassCard surface="main" radius="card" className="p-6">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">
            Account information
          </h2>
          <dl className="divide-y divide-[var(--glass-divider)] text-sm">
            <div className="py-3 first:pt-0 flex items-center justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">Full name</dt>
              <dd className="font-medium text-[var(--text-primary)] text-right truncate">
                {user.name}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">Email address</dt>
              <dd className="font-medium text-[var(--text-primary)] text-right truncate">
                {user.email}
              </dd>
            </div>
            <div className="py-3 last:pb-0 flex items-center justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">Member since</dt>
              <dd className="font-medium text-[var(--text-primary)] text-right tabular-nums">
                {formatDateSafe(user.createdAt, mounted)}
              </dd>
            </div>
          </dl>
        </GlassCard>

        {/* 3. Account Preferences */}
        <GlassCard surface="main" radius="card" className="p-6">
          <div className="mb-5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Preferences</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Customize appearance and default chat behavior.
            </p>
          </div>

          <form onSubmit={handleSavePreferences} className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">Appearance</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Choose light, dark, or match your system.
                </p>
              </div>
              <GlassTabs<ThemePreference>
                size="sm"
                ariaLabel="Theme preference"
                value={theme}
                onChange={handleThemePick}
                items={[
                  { value: 'light', label: 'Light', icon: <Sun className="w-3.5 h-3.5" /> },
                  { value: 'dark', label: 'Dark', icon: <Moon className="w-3.5 h-3.5" /> },
                  { value: 'system', label: 'System', icon: <Monitor className="w-3.5 h-3.5" /> },
                ]}
              />
            </div>

            <div className="pt-5 border-t border-[var(--glass-divider)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label
                  htmlFor="profile-default-model"
                  className="text-sm font-medium text-[var(--text-primary)]"
                >
                  Default model
                </label>
                <p className="text-xs text-[var(--text-secondary)]">
                  Used when starting new conversations.
                </p>
              </div>
              <select
                id="profile-default-model"
                value={selectedModelComposite}
                onChange={(e) => {
                  const [provider, ...modelParts] = e.target.value.split('::');
                  const modelId = modelParts.join('::');
                  if (provider && modelId) {
                    setPreferredProvider(provider as AiProvider);
                    setPreferredModel(modelId);
                  }
                }}
                className="yindra-focus h-10 sm:w-64 rounded-[14px] border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
              >
                {displayModels.map((item) => (
                  <option key={item.id} value={`${item.provider}::${item.model}`}>
                    {item.name} · {item.model}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-5 border-t border-[var(--glass-divider)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">Default chat mode</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Ask for concise answers or Agent for repository tasks.
                </p>
              </div>
              <GlassTabs<ChatMode>
                size="sm"
                ariaLabel="Default chat mode"
                value={preferredChatMode}
                onChange={setPreferredChatMode}
                items={[
                  { value: 'ask', label: 'Ask' },
                  { value: 'agent', label: 'Agent' },
                ]}
              />
            </div>

            <div className="pt-4 border-t border-[var(--glass-divider)] flex justify-end">
              <GlassButton
                type="submit"
                variant="primary"
                size="sm"
                disabled={savingPrefs || !hasUnsavedPreferences}
              >
                {savingPrefs && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save preferences</span>
              </GlassButton>
            </div>
          </form>
        </GlassCard>

        {/* 4. Security */}
        <GlassCard surface="main" radius="card" className="p-6 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Security</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Update your password or manage your active session.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowPasswords((prev) => !prev)}
              className="yindra-press yindra-focus inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2.5 py-1.5 rounded-[10px] hover:bg-[var(--glass-hover)] cursor-pointer"
            >
              {showPasswords ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hide</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Show</span>
                </>
              )}
            </button>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label
                htmlFor="current-password"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Current password
              </label>
              <GlassInput
                id="current-password"
                type={showPasswords ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="new-password"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  New password
                </label>
                <GlassInput
                  id="new-password"
                  type={showPasswords ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="At least 12 characters"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-new-password"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Confirm new password
                </label>
                <GlassInput
                  id="confirm-new-password"
                  type={showPasswords ? 'text' : 'password'}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  required
                />
              </div>
            </div>

            {passwordNotice && (
              <div
                className={cn(
                  'rounded-[14px] px-3.5 py-2.5 text-xs border',
                  passwordNotice.type === 'ok'
                    ? 'bg-[var(--status-online-soft)] text-[var(--status-online)] border-[var(--status-online)]/25'
                    : 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/25'
                )}
              >
                {passwordNotice.text}
              </div>
            )}

            <div className="flex justify-end">
              <GlassButton type="submit" variant="primary" size="sm" disabled={savingPassword}>
                {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Update password</span>
              </GlassButton>
            </div>
          </form>

          {/* Session Sign Out */}
          <div className="pt-5 border-t border-[var(--glass-divider)] flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">Sign out</p>
              <p className="text-xs text-[var(--text-secondary)]">
                End your YINDRA session on this device.
              </p>
            </div>
            <GlassButton variant="glass" size="sm" onClick={handleLogout}>
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </GlassButton>
          </div>

          {/* Discreet Account Deletion Disclosure */}
          <div className="pt-4 border-t border-[var(--glass-divider)]">
            <button
              type="button"
              onClick={() => setDangerExpanded((prev) => !prev)}
              className="yindra-focus w-full flex items-center justify-between text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--danger)] py-1 cursor-pointer transition-colors"
            >
              <span>Delete account</span>
              <ChevronDown
                className={cn(
                  'w-4 h-4 transition-transform duration-200',
                  dangerExpanded && 'rotate-180'
                )}
              />
            </button>

            {dangerExpanded && (
              <form
                onSubmit={handleDeleteAccount}
                className="mt-4 pt-4 border-t border-[var(--glass-divider)] space-y-3.5"
              >
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Permanently remove your account and all conversation history. This action cannot be undone.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="delete-account-password"
                      className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                    >
                      Password
                    </label>
                    <GlassInput
                      id="delete-account-password"
                      type="password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="delete-account-confirm"
                      className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                    >
                      Type DELETE to confirm
                    </label>
                    <GlassInput
                      id="delete-account-confirm"
                      type="text"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="DELETE"
                      required
                    />
                  </div>
                </div>

                {deleteError && (
                  <p className="text-xs text-[var(--danger)]">{deleteError}</p>
                )}

                <div className="flex justify-end">
                  <GlassButton
                    type="submit"
                    variant="destructive"
                    size="sm"
                    disabled={deletingAccount || deleteConfirmText !== 'DELETE'}
                  >
                    {deletingAccount && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Delete account</span>
                  </GlassButton>
                </div>
              </form>
            )}
          </div>
        </GlassCard>
      </main>
    </div>
  );
}

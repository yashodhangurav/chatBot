'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  User as UserIcon,
  Shield,
  KeyRound,
  Trash2,
  LogOut,
  Loader2,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { SafeUserDTO, ThemePreference } from '@/types/user';
import { AiModelInfo, AiProvider } from '@/types/chat';
import { ChatMode } from '@/types/agent';
import { apiAi, apiAuth, ApiClientError, apiUsers } from '@/lib/api/client';
import { YindraLogo } from '@/components/ui/YindraLogo';
import { ThemeToggle } from '@/components/chat/ThemeToggle';
import { useTheme } from '@/components/providers/ThemeProvider';
import { Button } from '@/components/ui/button';

interface ProfileClientProps {
  initialUser: SafeUserDTO;
}

function formatDateSafe(value: string | number | Date, includeTime: boolean, mounted: boolean): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  if (!mounted) {
    // Deterministic UTC string ensures identical SSR and initial client HTML
    return includeTime
      ? new Intl.DateTimeFormat('en-US', {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'UTC',
        }).format(d) + ' UTC'
      : new Intl.DateTimeFormat('en-US', {
          dateStyle: 'medium',
          timeZone: 'UTC',
        }).format(d);
  }
  return includeTime ? d.toLocaleString() : d.toLocaleDateString();
}

export function ProfileClient({ initialUser }: ProfileClientProps) {
  const router = useRouter();
  const { setTheme: applyGlobalTheme, mounted } = useTheme();

  const [user, setUser] = useState<SafeUserDTO>(initialUser);
  const [models, setModels] = useState<AiModelInfo[]>([]);

  // Profile fields
  const [name, setName] = useState(initialUser.name);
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
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Password change fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Account deletion fields
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiAi.getModelsList();
        if (!cancelled && Array.isArray(data?.models)) {
          setModels(data.models);
        }
      } catch {
        // Optional model list enhancement
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileNotice(null);
    setSavingProfile(true);

    try {
      const data = await apiUsers.updateProfile({
        name: name.trim(),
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
      setProfileNotice({ type: 'ok', text: 'Profile and preferences saved.' });
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setProfileNotice({ type: 'err', text: err.message });
      } else {
        setProfileNotice({ type: 'err', text: 'Network error while saving profile.' });
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordNotice(null);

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
        text: 'Password updated. All other active sessions have been signed out.',
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setPasswordNotice({ type: 'err', text: err.message });
      } else {
        setPasswordNotice({ type: 'err', text: 'Network error while updating password.' });
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiAuth.logout();
    } catch {
      // Ignore network issues on logout redirect
    } finally {
      router.push('/login');
      router.refresh();
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);

    if (deleteConfirmText !== 'DELETE') {
      setDeleteError('Please type DELETE in uppercase to confirm account removal.');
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
      if (err instanceof ApiClientError) {
        setDeleteError(err.message);
      } else {
        setDeleteError('Network error while deleting account.');
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  const initials = user.name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="min-h-screen w-full bg-[var(--bg-primary)] text-[var(--text-primary)] transition-colors duration-200">
      <header className="sticky top-0 z-20 h-14 border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]">
        <div className="max-w-3xl mx-auto h-full px-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="yindra-press yindra-focus inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Chat</span>
            </Link>
            <YindraLogo size={22} showWordmark={true} />
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle
              variant="segmented"
              onThemeChange={(nextTheme) => {
                setTheme(nextTheme);
                void apiUsers.updateProfile({ preferences: { theme: nextTheme } }).catch(() => {});
              }}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="h-8 text-xs font-medium"
            >
              <LogOut className="w-3.5 h-3.5 mr-1.5" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="yindra-app-enter max-w-3xl mx-auto px-4 py-8 space-y-6">
        {/* Account Overview */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-6 shadow-[var(--shadow-xs)] yindra-surface">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-[var(--text-primary)] text-[var(--bg-primary)] flex items-center justify-center font-semibold text-base flex-shrink-0">
                {initials || <UserIcon className="w-5 h-5" />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-semibold text-[var(--text-primary)]">
                    {user.name}
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[11px] font-mono uppercase text-[var(--text-secondary)]">
                    <Shield className="w-3 h-3 text-[var(--accent-primary)]" />
                    {user.role}
                  </span>
                </div>
                <p className="text-sm text-[var(--text-secondary)]">{user.email}</p>
              </div>
            </div>

            <div className="text-xs text-[var(--text-secondary)] sm:text-right space-y-0.5">
              <p>Member since {formatDateSafe(user.createdAt, false, mounted)}</p>
              {user.lastLoginAt && (
                <p>Last sign-in {formatDateSafe(user.lastLoginAt, true, mounted)}</p>
              )}
            </div>
          </div>
        </section>

        {/* Profile & Model Preferences */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-6 shadow-[var(--shadow-xs)] yindra-surface">
          <div className="flex items-center gap-2 mb-4">
            <UserIcon className="w-4 h-4 text-[var(--text-secondary)]" />
            <h2 className="text-sm font-semibold">Profile & Preferences</h2>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            {profileNotice && (
              <div
                className={`rounded-lg px-3.5 py-2.5 text-xs border ${
                  profileNotice.type === 'ok'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
                }`}
              >
                {profileNotice.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-xs font-medium mb-1.5 text-[var(--text-primary)]"
                >
                  Display name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="yindra-focus w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-theme"
                  className="block text-xs font-medium mb-1.5 text-[var(--text-primary)]"
                >
                  Preferred theme
                </label>
                <select
                  id="profile-theme"
                  value={theme}
                  onChange={(e) => {
                    const next = e.target.value as ThemePreference;
                    setTheme(next);
                    applyGlobalTheme(next);
                  }}
                  className="yindra-focus w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-sm text-[var(--text-primary)]"
                >
                  <option value="system">System default</option>
                  <option value="light">Light mode</option>
                  <option value="dark">Dark mode</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="profile-model"
                  className="block text-xs font-medium mb-1.5 text-[var(--text-primary)]"
                >
                  Default AI model
                </label>
                <select
                  id="profile-model"
                  value={`${preferredProvider}:${preferredModel}`}
                  onChange={(e) => {
                    const [prov, ...rest] = e.target.value.split(':');
                    const mod = rest.join(':');
                    setPreferredProvider(prov as AiProvider);
                    setPreferredModel(mod);
                  }}
                  className="yindra-focus w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-sm text-[var(--text-primary)]"
                >
                  {models.length > 0 ? (
                    models.map((m) => (
                      <option key={`${m.provider}:${m.model}`} value={`${m.provider}:${m.model}`}>
                        {m.name} ({m.model}) — {m.type}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="gemini:gemini-2.5-flash">Google Gemini (gemini-2.5-flash)</option>
                      <option value="groq:openai/gpt-oss-20b">Groq (openai/gpt-oss-20b)</option>
                      <option value="ollama:gamma3:1b">Gamma 3.1B (gamma3:1b)</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="profile-mode"
                  className="block text-xs font-medium mb-1.5 text-[var(--text-primary)]"
                >
                  Default assistant mode
                </label>
                <select
                  id="profile-mode"
                  value={preferredChatMode}
                  onChange={(e) => setPreferredChatMode(e.target.value as ChatMode)}
                  className="yindra-focus w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-sm text-[var(--text-primary)]"
                >
                  <option value="ask">Ask Mode (Fast Q&A)</option>
                  <option value="agent">Agent Mode (Tools & Workspace)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                disabled={savingProfile}
                size="sm"
                className="h-9 px-4 text-xs font-medium"
              >
                {savingProfile ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5 mr-1.5" />
                    Save preferences
                  </>
                )}
              </Button>
            </div>
          </form>
        </section>

        {/* Security & Password Change */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-6 shadow-[var(--shadow-xs)] yindra-surface">
          <div className="flex items-center gap-2 mb-4">
            <KeyRound className="w-4 h-4 text-[var(--text-secondary)]" />
            <h2 className="text-sm font-semibold">Security & Password</h2>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4">
            {passwordNotice && (
              <div
                className={`rounded-lg px-3.5 py-2.5 text-xs border ${
                  passwordNotice.type === 'ok'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
                }`}
              >
                {passwordNotice.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="pw-current" className="block text-xs font-medium mb-1.5">
                  Current password
                </label>
                <input
                  id="pw-current"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="yindra-focus w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="pw-new" className="block text-xs font-medium mb-1.5">
                  New password
                </label>
                <input
                  id="pw-new"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 12 chars"
                  className="yindra-focus w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="pw-confirm" className="block text-xs font-medium mb-1.5">
                  Confirm new password
                </label>
                <input
                  id="pw-confirm"
                  type="password"
                  required
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="yindra-focus w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="outline" size="sm" disabled={savingPassword} className="h-9 px-4 text-xs font-medium">
                {savingPassword ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Updating...
                  </>
                ) : (
                  'Update password'
                )}
              </Button>
            </div>
          </form>
        </section>

        {/* Danger Zone: Delete Account */}
        <section className="rounded-xl border border-[var(--danger-border)] bg-[var(--bg-sidebar)] p-6 shadow-[var(--shadow-xs)] yindra-surface">
          <div className="flex items-center gap-2 mb-2 text-[var(--danger)]">
            <AlertTriangle className="w-4 h-4" />
            <h2 className="text-sm font-semibold">Delete Account</h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mb-4 leading-relaxed">
            Permanently remove your YINDRA account, all saved conversations, messages, and active
            sessions from MongoDB. This cannot be undone.
          </p>

          <form onSubmit={handleDeleteAccount} className="space-y-3">
            {deleteError && (
              <div
                role="alert"
                className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]"
              >
                {deleteError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="delete-password" className="block text-xs font-medium mb-1.5">
                  Verify password
                </label>
                <input
                  id="delete-password"
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  className="yindra-focus w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="delete-confirm" className="block text-xs font-medium mb-1.5">
                  Type DELETE to confirm
                </label>
                <input
                  id="delete-confirm"
                  type="text"
                  required
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className="yindra-focus w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 font-mono text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={deletingAccount}
                className="h-9 px-4 text-xs font-medium"
              >
                {deletingAccount ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Deleting account...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                    Permanently delete account
                  </>
                )}
              </Button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}

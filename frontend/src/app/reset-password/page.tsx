'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Loader2, Check, Circle, ArrowLeft } from 'lucide-react';
import { AuthCardShell } from '@/components/auth/AuthCardShell';
import { GlassButton, GlassInput, GlassToast } from '@/components/glass';
import { apiAuth, ApiClientError } from '@/lib/api/client';

function ResetPasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenFromUrl = searchParams.get('token') || '';

  const [token, setToken] = useState(tokenFromUrl);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const checks = [
    { label: 'At least 12 characters', met: password.length >= 12 },
    { label: 'Uppercase & lowercase letter', met: /[A-Z]/.test(password) && /[a-z]/.test(password) },
    { label: 'At least one number', met: /[0-9]/.test(password) },
    { label: 'At least one special character', met: /[^A-Za-z0-9]/.test(password) },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!token.trim()) {
      setError('Reset token is missing. Please open the link from your reset request.');
      return;
    }

    if (checks.some((c) => !c.met)) {
      setError('Please meet all password strength requirements.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const data = await apiAuth.resetPassword({ token: token.trim(), password });

      setSuccessMsg(data?.message || 'Password reset complete. Redirecting to sign in...');
      setTimeout(() => {
        router.push('/login');
      }, 1400);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Network error while resetting password.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthCardShell
      title="Set a new password"
      subtitle="Choose a strong password for your YINDRA account."
      footer={
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)] hover:opacity-75"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <GlassToast tone="danger">{error}</GlassToast>}
        {successMsg && <GlassToast tone="success">{successMsg}</GlassToast>}

        {!tokenFromUrl && (
          <div>
            <label
              htmlFor="reset-token"
              className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
            >
              Reset token
            </label>
            <GlassInput
              id="reset-token"
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste your reset token"
              className="font-mono text-xs"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="reset-password"
            className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
          >
            New password
          </label>
          <div className="relative">
            <GlassInput
              id="reset-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 12 characters"
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <ul className="mt-2.5 space-y-1">
            {checks.map((check) => (
              <li
                key={check.label}
                className={`flex items-center gap-1.5 text-[11px] ${
                  check.met ? 'text-[var(--status-online)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                {check.met ? <Check className="w-3 h-3" /> : <Circle className="w-3 h-3" />}
                <span>{check.label}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <label
            htmlFor="reset-confirm"
            className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
          >
            Confirm new password
          </label>
          <GlassInput
            id="reset-confirm"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter your new password"
          />
        </div>

        <GlassButton
          type="submit"
          variant="primary"
          size="lg"
          disabled={isSubmitting}
          className="w-full font-semibold"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Updating password...</span>
            </>
          ) : (
            <span>Reset password</span>
          )}
        </GlassButton>
      </form>
    </AuthCardShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen yindra-canvas" />}>
      <ResetPasswordInner />
    </Suspense>
  );
}

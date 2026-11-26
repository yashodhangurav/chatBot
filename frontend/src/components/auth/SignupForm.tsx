'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2, ArrowRight, Check, Circle } from 'lucide-react';
import { AuthCardShell } from '@/components/auth/AuthCardShell';
import { Button } from '@/components/ui/button';
import { apiAuth, ApiClientError } from '@/lib/api/client';

export function SignupForm() {
  const router = useRouter();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checks = [
    { label: 'At least 12 characters', met: password.length >= 12 },
    { label: 'Uppercase & lowercase letter', met: /[A-Z]/.test(password) && /[a-z]/.test(password) },
    { label: 'At least one number', met: /[0-9]/.test(password) },
    { label: 'At least one special character', met: /[^A-Za-z0-9]/.test(password) },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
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
      await apiAuth.register({
        name: name.trim(),
        email: email.trim(),
        password,
      });

      router.push('/');
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Network error while creating account. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthCardShell
      title="Create your YINDRA account"
      subtitle="Get private conversation history, synced model preferences, and Agent workspace tools."
      footer={
        <span>
          Already have an account?{' '}
          <Link
            href="/login"
            className="font-medium text-[var(--text-primary)] underline underline-offset-4 hover:text-[var(--accent-primary)] dark:hover:text-[var(--accent-lavender)]"
          >
            Sign in
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]"
          >
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="signup-name"
            className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
          >
            Full name
          </label>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Rivera"
            className="yindra-focus w-full h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
          />
        </div>

        <div>
          <label
            htmlFor="signup-email"
            className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
          >
            Email address
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="developer@example.com"
            className="yindra-focus w-full h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
          />
        </div>

        <div>
          <label
            htmlFor="signup-password"
            className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 12 characters"
              className="yindra-focus w-full h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] pl-3 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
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
                  check.met
                    ? 'text-[var(--status-online)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {check.met ? (
                  <Check className="w-3 h-3 flex-shrink-0" />
                ) : (
                  <Circle className="w-3 h-3 flex-shrink-0" />
                )}
                <span>{check.label}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <label
            htmlFor="signup-confirm"
            className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
          >
            Confirm password
          </label>
          <input
            id="signup-confirm"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter your password"
            className="yindra-focus w-full h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          disabled={isSubmitting}
          className="w-full h-10 text-sm font-medium"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Creating account...
            </>
          ) : (
            <>
              Create account
              <ArrowRight className="w-4 h-4 ml-2" />
            </>
          )}
        </Button>
      </form>
    </AuthCardShell>
  );
}

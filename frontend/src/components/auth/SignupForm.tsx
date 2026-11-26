'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2, ArrowRight, Check, Circle } from 'lucide-react';
import { AuthCardShell } from '@/components/auth/AuthCardShell';
import { GlassButton, GlassInput, GlassToast } from '@/components/glass';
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
            className="font-semibold text-[var(--text-primary)] underline underline-offset-4 hover:opacity-75"
          >
            Sign in
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <GlassToast tone="danger">{error}</GlassToast>}

        <div>
          <label
            htmlFor="signup-name"
            className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
          >
            Full name
          </label>
          <GlassInput
            id="signup-name"
            type="text"
            autoComplete="name"
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Rivera"
          />
        </div>

        <div>
          <label
            htmlFor="signup-email"
            className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
          >
            Email address
          </label>
          <GlassInput
            id="signup-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="developer@example.com"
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
            <GlassInput
              id="signup-password"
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
          <GlassInput
            id="signup-confirm"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter your password"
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
              <span>Creating account...</span>
            </>
          ) : (
            <>
              <span>Create account</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </GlassButton>
      </form>
    </AuthCardShell>
  );
}

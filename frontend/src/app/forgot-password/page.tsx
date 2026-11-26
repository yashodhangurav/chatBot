'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Loader2, Mail, ArrowLeft } from 'lucide-react';
import { AuthCardShell } from '@/components/auth/AuthCardShell';
import { GlassButton, GlassInput, GlassToast } from '@/components/glass';
import { apiAuth, ApiClientError } from '@/lib/api/client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (!email.trim()) {
      setError('Please enter your account email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const data = await apiAuth.forgotPassword({ email: email.trim() });

      setStatusMessage(
        data?.message ||
          'If an account exists for that email address, password reset instructions have been processed.'
      );
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Network error while requesting password reset.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthCardShell
      title="Reset your password"
      subtitle="Enter the email address associated with your YINDRA account."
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
        {statusMessage && <GlassToast tone="success">{statusMessage}</GlassToast>}

        <div>
          <label
            htmlFor="forgot-email"
            className="block text-xs font-medium text-[var(--text-primary)] mb-1.5"
          >
            Email address
          </label>
          <GlassInput
            id="forgot-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="developer@example.com"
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
              <span>Sending instructions...</span>
            </>
          ) : (
            <>
              <Mail className="w-4 h-4" />
              <span>Send reset link</span>
            </>
          )}
        </GlassButton>
      </form>
    </AuthCardShell>
  );
}

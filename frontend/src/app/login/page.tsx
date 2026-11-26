import React, { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getServerCurrentUser } from '@/lib/api/serverAuth';
import { LoginForm } from '@/components/auth/LoginForm';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const user = await getServerCurrentUser();
  if (user) {
    redirect('/');
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-primary)]" />}>
      <LoginForm />
    </Suspense>
  );
}

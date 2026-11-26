import React from 'react';
import { redirect } from 'next/navigation';
import { getServerCurrentUser } from '@/lib/api/serverAuth';
import { SignupForm } from '@/components/auth/SignupForm';

export const dynamic = 'force-dynamic';

export default async function SignupPage() {
  const user = await getServerCurrentUser();
  if (user) {
    redirect('/');
  }

  return <SignupForm />;
}

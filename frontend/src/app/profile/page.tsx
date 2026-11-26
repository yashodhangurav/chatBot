import React from 'react';
import { redirect } from 'next/navigation';
import { getServerCurrentUser } from '@/lib/api/serverAuth';
import { ProfileClient } from '@/components/profile/ProfileClient';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const user = await getServerCurrentUser();
  if (!user) {
    redirect('/login?next=/profile');
  }

  return <ProfileClient initialUser={user} />;
}

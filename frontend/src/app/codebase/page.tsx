import React from 'react';
import { redirect } from 'next/navigation';
import { getServerCurrentUser } from '@/lib/api/serverAuth';
import { CodebaseWorkspace } from '@/components/codebase/CodebaseWorkspace';

export const dynamic = 'force-dynamic';

export default async function CodebasePage() {
  const user = await getServerCurrentUser();
  if (!user) {
    redirect('/login?next=/codebase');
  }

  return <CodebaseWorkspace initialUser={user} />;
}

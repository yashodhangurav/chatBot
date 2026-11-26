import { redirect } from 'next/navigation';
import { getServerCurrentUser } from '@/lib/api/serverAuth';
import { ChatLayout } from '@/components/chat/ChatLayout';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const user = await getServerCurrentUser();
  if (!user) {
    redirect('/login');
  }

  return (
    <main className="h-screen w-full overflow-hidden">
      <ChatLayout initialUser={user} />
    </main>
  );
}

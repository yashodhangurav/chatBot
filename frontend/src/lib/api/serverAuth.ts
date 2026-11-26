import { cookies } from 'next/headers';
import { SafeUserDTO } from '@/types/user';

const SESSION_COOKIE_NAME = 'yindra_session';

function getServerBackendApiBase(): string {
  const raw =
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:5001/api';
  return raw.trim().replace(/\/+$/, '');
}

/**
 * Verifies the user's session server-side against the Express backend
 * by forwarding the browser's HttpOnly yindra_session cookie.
 */
export async function getServerCurrentUser(): Promise<SafeUserDTO | null> {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionToken) {
    return null;
  }

  try {
    const res = await fetch(`${getServerBackendApiBase()}/auth/me`, {
      method: 'GET',
      headers: {
        Cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      return null;
    }

    const data = await res.json();
    return (data?.user as SafeUserDTO) || null;
  } catch {
    return null;
  }
}

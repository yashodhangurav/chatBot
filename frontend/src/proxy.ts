import { NextRequest, NextResponse } from 'next/server';

const SESSION_COOKIE_NAME = 'yindra_session';
const PROTECTED_PAGE_PREFIXES = ['/profile', '/codebase'];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const hasSessionCookie = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  const isProtectedRoot = pathname === '/';
  const isProtectedSubpage = PROTECTED_PAGE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if ((isProtectedRoot || isProtectedSubpage) && !hasSessionCookie) {
    const loginUrl = new URL('/login', request.url);
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|favicon.svg|.*\\.png$).*)'],
};

// Optimistic check only: send visitors without a session cookie to the login page.
// Pages and server actions still verify the session themselves.
import { NextResponse, type NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  if (!request.cookies.get('pgcrm_session')) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Public: login, the enquiry form, provider webhooks, Next internals, static files
  matcher: ['/((?!login|enquire|api/webhooks|_next/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)'],
};

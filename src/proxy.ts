import { NextResponse, type NextRequest } from 'next/server';

// Resumes are personal data, so a deployed copy is closed unless a password is configured.
export function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) {
    // Fail closed: without a password only this computer may use the app.
    const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.get('host') ?? '');
    return local ? NextResponse.next() : new NextResponse('APP_PASSWORD is not configured', { status: 503 });
  }
  const [scheme, value] = (request.headers.get('authorization') ?? '').split(' ');
  if (scheme === 'Basic' && value && atob(value).split(':').slice(1).join(':') === password) return NextResponse.next();
  return new NextResponse('Password required', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="Hiring review"' } });
}

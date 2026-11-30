import { NextRequest, NextResponse } from 'next/server';
import { AUTHORIZED_ADMIN_GMAIL } from '@/lib/questionBankStore';
import { rateLimiter, sanitizeInput } from '@/lib/security/rateLimiter';
import {
  ADMIN_SESSION_COOKIE_NAME,
  createAdminSessionToken,
  getVerifiedQuestionBankAdmin,
  verifyAdminCredentials,
} from '@/lib/security/adminSession';

export async function GET() {
  try {
    const { isAdmin, email } = await getVerifiedQuestionBankAdmin();
    return NextResponse.json({
      isAdmin,
      isAuthenticated: isAdmin,
      email,
      name: isAdmin ? 'Trilok Oswal (Admin)' : null,
    });
  } catch (err: any) {
    console.error('Admin auth check error:', err);
    return NextResponse.json(
      { isAdmin: false, isAuthenticated: false, error: 'Failed to verify administrator session.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const rawEmail = typeof body?.email === 'string' ? body.email : '';
    const rawPassword = typeof body?.password === 'string' ? body.password : '';

    const sanitizedEmail = sanitizeInput(rawEmail).toLowerCase();
    const rateKey = `qb-admin:${sanitizedEmail || 'anonymous'}`;

    const lockout = rateLimiter.isLockedOut(rateKey);
    if (lockout.locked) {
      return NextResponse.json(
        {
          isAdmin: false,
          error: `Too many failed attempts. Please wait ${lockout.remainingSeconds}s before trying again.`,
        },
        { status: 429 }
      );
    }

    const verification = await verifyAdminCredentials(sanitizedEmail, rawPassword);
    if (!verification.ok) {
      const lockStatus = rateLimiter.recordFailedAttempt(rateKey);
      const errorMessage = lockStatus.locked
        ? `Too many failed attempts. Question Bank access temporarily locked for ${lockStatus.remainingSeconds}s.`
        : verification.error || 'Invalid administrator email or password.';

      return NextResponse.json(
        { isAdmin: false, error: errorMessage },
        { status: lockStatus.locked ? 429 : 401 }
      );
    }

    rateLimiter.resetAttempts(rateKey);

    const token = createAdminSessionToken(AUTHORIZED_ADMIN_GMAIL);
    const response = NextResponse.json({
      isAdmin: true,
      isAuthenticated: true,
      email: AUTHORIZED_ADMIN_GMAIL,
      name: 'Trilok Oswal (Admin)',
    });

    response.cookies.set(ADMIN_SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
    });

    return response;
  } catch (err: any) {
    console.error('Admin auth login error:', err);
    return NextResponse.json(
      { isAdmin: false, error: 'Failed to authenticate administrator.' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({
    isAdmin: false,
    isAuthenticated: false,
  });

  response.cookies.set(ADMIN_SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    secure: process.env.NODE_ENV === 'production',
  });

  return response;
}

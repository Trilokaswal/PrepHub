import crypto from 'crypto';
import { cookies } from 'next/headers';
import { createClient as createSupabaseJsClient } from '@supabase/supabase-js';
import { AUTHORIZED_ADMIN_GMAIL } from '@/lib/questionBankStore';
import { DEMO_CREDENTIALS } from '@/lib/authStore';

export const ADMIN_SESSION_COOKIE_NAME = 'prephub_qb_admin';
const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 4; // 4 hours max lifetime per unlock

interface AdminTokenPayload {
  email: string;
  iat: number;
  exp: number;
}

function getSigningKey(): Buffer {
  const rawSecret =
    process.env.ADMIN_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    `${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'prephub-dev-fallback'}::prephub-qb-admin-v1`;
  return crypto.createHash('sha256').update(rawSecret).digest();
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function isSupabaseServerConfigured(): { configured: boolean; url?: string; anonKey?: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  const configured = Boolean(
    url &&
      anonKey &&
      !url.includes('your-project-id') &&
      !url.includes('placeholder')
  );

  return { configured, url, anonKey };
}

/**
 * Create an HMAC-SHA256 signed token exclusively for the Question Bank Admin console.
 */
export function createAdminSessionToken(email: string): string {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload: AdminTokenPayload = {
    email: email.trim().toLowerCase(),
    iat: nowSeconds,
    exp: nowSeconds + ADMIN_SESSION_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningKey())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

/**
 * Verify an HMAC-SHA256 signed Question Bank admin token.
 */
export function verifyAdminSessionToken(token?: string): { valid: boolean; email?: string } {
  if (!token) return { valid: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) return { valid: false };

  const expectedSignature = crypto
    .createHmac('sha256', getSigningKey())
    .update(encodedPayload)
    .digest('base64url');

  if (!constantTimeStringEqual(providedSignature, expectedSignature)) {
    return { valid: false };
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf-8')
    ) as AdminTokenPayload;

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (!payload.email || typeof payload.exp !== 'number' || payload.exp < nowSeconds) {
      return { valid: false };
    }

    if (payload.email.trim().toLowerCase() !== AUTHORIZED_ADMIN_GMAIL.toLowerCase()) {
      return { valid: false };
    }

    return { valid: true, email: payload.email };
  } catch {
    return { valid: false };
  }
}

/**
 * Check whether the current request carries a dedicated, server-signed Question Bank admin cookie.
 * Intentionally decoupled from the main website login session.
 */
export async function getVerifiedQuestionBankAdmin(): Promise<{
  isAdmin: boolean;
  email: string | null;
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value;
  const result = verifyAdminSessionToken(token);
  if (!result.valid || !result.email) {
    return { isAdmin: false, email: null };
  }
  return { isAdmin: true, email: result.email };
}

/**
 * Verify Question Bank administrator email and password on the server.
 */
export async function verifyAdminCredentials(
  emailInput: string,
  passwordInput: string
): Promise<{ ok: boolean; error?: string }> {
  const normalizedEmail = (emailInput || '').trim().toLowerCase();
  const password = passwordInput || '';

  if (normalizedEmail !== AUTHORIZED_ADMIN_GMAIL.toLowerCase()) {
    return {
      ok: false,
      error: 'Access denied. This account does not have Question Bank administrator permissions.',
    };
  }

  if (!password.trim()) {
    return { ok: false, error: 'Administrator password is required.' };
  }

  const configuredAdminPassword = process.env.ADMIN_QUESTION_BANK_PASSWORD;
  if (configuredAdminPassword && configuredAdminPassword.length > 0) {
    if (constantTimeStringEqual(password, configuredAdminPassword)) {
      return { ok: true };
    }
    return { ok: false, error: 'Invalid administrator email or password.' };
  }

  const supabaseConfig = isSupabaseServerConfigured();
  if (supabaseConfig.configured && supabaseConfig.url && supabaseConfig.anonKey) {
    try {
      // Stateless client: validates credentials without overwriting the main site's session cookies
      const supabase = createSupabaseJsClient(supabaseConfig.url, supabaseConfig.anonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (!error && data.user?.email?.toLowerCase() === AUTHORIZED_ADMIN_GMAIL.toLowerCase()) {
        return { ok: true };
      }
      return { ok: false, error: 'Invalid administrator email or password.' };
    } catch {
      return { ok: false, error: 'Unable to verify administrator credentials right now.' };
    }
  }

  // Local-only prototype mode (when Supabase is not configured)
  if (constantTimeStringEqual(password, DEMO_CREDENTIALS.admin.password)) {
    return { ok: true };
  }

  return { ok: false, error: 'Invalid administrator email or password.' };
}

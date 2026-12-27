import 'server-only';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { DEMO_USERS } from './constants';
import { hasSupabaseConfig, isDemoAuthEnabled } from './env';
import { createServerSupabase } from './supabase/server';
import { getAdminSupabase } from './supabase/admin';
import type { Campus, SessionUser } from './types';

export const DEMO_COOKIE_NAME = 'uniloop_demo_session';

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

function getDemoSecret(): string {
  const configured = process.env.DEMO_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('DEMO_SESSION_SECRET must be set to use demo auth in production.');
  }
  return EPHEMERAL_DEV_SECRET;
}

function signPayload(payload: string): string {
  return crypto
    .createHmac('sha256', getDemoSecret())
    .update(payload)
    .digest('base64url');
}

export function createDemoCookieValue(account: 'buyer' | 'seller'): string {
  const payload = Buffer.from(
    JSON.stringify({
      account,
      exp: Date.now() + 24 * 60 * 60 * 1000,
    }),
    'utf8'
  ).toString('base64url');
  const sig = signPayload(payload);
  return `${payload}.${sig}`;
}

export function verifyDemoCookieValue(raw?: string | null): SessionUser | null {
  if (!raw || !isDemoAuthEnabled()) return null;
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  let expected: string;
  try {
    expected = signPayload(payload);
  } catch {
    return null;
  }

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      account?: 'buyer' | 'seller';
      exp?: number;
    };
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    if (decoded.account !== 'buyer' && decoded.account !== 'seller') return null;
    const demo = DEMO_USERS[decoded.account];
    return {
      id: demo.id,
      email: demo.email,
      name: demo.name,
      campus: demo.campus,
      avatar_url: null,
      mode: 'demo',
    };
  } catch {
    return null;
  }
}

/**
 * Always resolves the authenticated user strictly from server-verified cookies/sessions.
 * NEVER trusts any user ID supplied in request body, query params, or custom headers.
 */
export async function getAuthenticatedUser(): Promise<SessionUser | null> {
  // 1. Prefer real Supabase Auth session when configured.
  if (hasSupabaseConfig()) {
    const supabase = createServerSupabase();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        let name =
          (typeof user.user_metadata?.name === 'string' && user.user_metadata.name.trim()) ||
          user.email?.split('@')[0] ||
          'Student';
        let campus: Campus = 'North Campus';
        let avatarUrl: string | null = null;

        try {
          const admin = getAdminSupabase();
          const { data: profile } = await admin
            .from('profiles')
            .select('name, campus, avatar_url')
            .eq('id', user.id)
            .maybeSingle();

          if (profile) {
            name = profile.name || name;
            campus = (profile.campus as Campus) || campus;
            avatarUrl = profile.avatar_url || null;
          }
        } catch {
          // Use auth metadata fallback if profile read fails transiently.
        }

        return {
          id: user.id,
          email: user.email || '',
          name,
          campus,
          avatar_url: avatarUrl,
          mode: 'supabase',
        };
      }
    }
  }

  // 2. Fall back to cryptographically signed demo session cookie ONLY when demo auth is enabled.
  if (isDemoAuthEnabled()) {
    const rawCookie = cookies().get(DEMO_COOKIE_NAME)?.value;
    const demoUser = verifyDemoCookieValue(rawCookie);
    if (demoUser) return demoUser;
  }

  return null;
}

export async function requireAuthenticatedUser(): Promise<SessionUser> {
  const user = await getAuthenticatedUser();
  if (!user) {
    const err = new Error('Please sign in to continue.');
    (err as { status?: number }).status = 401;
    throw err;
  }
  return user;
}

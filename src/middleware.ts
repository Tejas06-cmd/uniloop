import type { NextRequest } from 'next/server';
import { refreshSupabaseSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  return refreshSupabaseSession(request);
}

export const config = {
  matcher: [
    /*
     * Refresh Supabase session cookies for pages and API routes
     * except static assets and Stripe webhooks (webhooks must stay untouched).
     */
    '/((?!_next/static|_next/image|favicon.ico|api/stripe/webhook|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};

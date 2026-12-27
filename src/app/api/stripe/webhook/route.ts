import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import {
  confirmOrderPayment,
  hasProcessedWebhookEvent,
  markOrderRefunded,
  recordWebhookEvent,
  releaseListingReservation,
} from '@/lib/db-store';
import { hasStripeConfig, hasStripeWebhookSecret } from '@/lib/env';
import { safeErrorMessage } from '@/lib/security';
import { getStripeClient } from '@/lib/stripe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function extractSessionRefs(session: Stripe.Checkout.Session) {
  const orderId = session.metadata?.order_id || session.client_reference_id || null;
  const listingId = session.metadata?.listing_id || null;
  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id || null;
  return { orderId, listingId, paymentIntentId };
}

export async function POST(req: NextRequest) {
  if (!hasStripeConfig() || !hasStripeWebhookSecret()) {
    return NextResponse.json(
      { error: 'Stripe webhook endpoint is not configured.' },
      { status: 503 }
    );
  }

  const signature = req.headers.get('stripe-signature');
  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature header.' }, { status: 400 });
  }

  // Always read the exact raw request body bytes BEFORE verifying the Stripe signature.
  const rawBody = await req.text();

  let event: Stripe.Event;
  try {
    const stripe = getStripeClient();
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!.trim()
    );
  } catch {
    return NextResponse.json({ error: 'Invalid Stripe webhook signature.' }, { status: 400 });
  }

  try {
    // Idempotency guard: acknowledge duplicate webhook deliveries immediately.
    if (await hasProcessedWebhookEvent(event.id)) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const { orderId, listingId, paymentIntentId } = extractSessionRefs(session);

        if (!orderId || !listingId) {
          await recordWebhookEvent(event.id, event.type, 'ignored', { reason: 'missing_metadata' });
          return NextResponse.json({ received: true, ignored: true });
        }

        // Only mark paid when Stripe confirms payment_status === 'paid'.
        // Delayed/async payment methods arrive as 'unpaid' and confirm on async_payment_succeeded.
        if (session.payment_status !== 'paid') {
          await recordWebhookEvent(event.id, event.type, 'processed', {
            orderId,
            listingId,
            paymentStatus: session.payment_status,
            action: 'awaiting_async_payment',
          });
          return NextResponse.json({ received: true, awaitingAsyncPayment: true });
        }

        const result = await confirmOrderPayment({
          orderId,
          listingId,
          sessionId: session.id,
          paymentIntentId,
          amountMinor: session.amount_total ?? null,
          currency: session.currency ?? null,
        });

        if (!result.ok) {
          if (result.code === 'DUPLICATE_PURCHASE' || result.code === 'AMOUNT_MISMATCH' || result.code === 'CURRENCY_MISMATCH') {
            await recordWebhookEvent(event.id, event.type, 'ignored', {
              orderId,
              listingId,
              reason: result.code,
            });
            return NextResponse.json({ received: true, rejected: result.code });
          }
          return NextResponse.json({ error: result.error || 'Payment confirmation failed.' }, { status: 500 });
        }

        await recordWebhookEvent(event.id, event.type, 'processed', {
          orderId,
          listingId,
          alreadyPaid: Boolean(result.already_paid),
        });
        return NextResponse.json({ received: true, paid: true, alreadyPaid: Boolean(result.already_paid) });
      }

      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object as Stripe.Checkout.Session;
        const { orderId, listingId, paymentIntentId } = extractSessionRefs(session);

        if (!orderId || !listingId) {
          await recordWebhookEvent(event.id, event.type, 'ignored', { reason: 'missing_metadata' });
          return NextResponse.json({ received: true, ignored: true });
        }

        const result = await confirmOrderPayment({
          orderId,
          listingId,
          sessionId: session.id,
          paymentIntentId,
          amountMinor: session.amount_total ?? null,
          currency: session.currency ?? null,
        });

        if (!result.ok && result.code !== 'DUPLICATE_PURCHASE') {
          return NextResponse.json({ error: result.error || 'Async confirmation failed.' }, { status: 500 });
        }

        await recordWebhookEvent(event.id, event.type, 'processed', {
          orderId,
          listingId,
          asyncSucceeded: true,
        });
        return NextResponse.json({ received: true, paid: result.ok });
      }

      case 'checkout.session.async_payment_failed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const { orderId, listingId } = extractSessionRefs(session);
        if (orderId && listingId) {
          await releaseListingReservation(listingId, orderId, 'failed');
        }
        await recordWebhookEvent(event.id, event.type, 'processed', { orderId, listingId, action: 'released_failed' });
        return NextResponse.json({ received: true, released: true });
      }

      case 'checkout.session.expired': {
        const session = event.data.object as Stripe.Checkout.Session;
        const { orderId, listingId } = extractSessionRefs(session);
        if (orderId && listingId) {
          await releaseListingReservation(listingId, orderId, 'expired');
        }
        await recordWebhookEvent(event.id, event.type, 'processed', { orderId, listingId, action: 'released_expired' });
        return NextResponse.json({ received: true, released: true });
      }

      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge;
        const paymentIntentId =
          typeof charge.payment_intent === 'string'
            ? charge.payment_intent
            : charge.payment_intent?.id || null;
        if (paymentIntentId) {
          await markOrderRefunded(paymentIntentId);
        }
        await recordWebhookEvent(event.id, event.type, 'processed', { paymentIntentId, action: 'refunded' });
        return NextResponse.json({ received: true, refunded: true });
      }

      default: {
        await recordWebhookEvent(event.id, event.type, 'ignored', { reason: 'unhandled_event_type' });
        return NextResponse.json({ received: true, ignored: true });
      }
    }
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Webhook processing failed.') },
      { status: 500 }
    );
  }
}

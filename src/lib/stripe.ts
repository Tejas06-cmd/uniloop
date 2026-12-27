import 'server-only';
import Stripe from 'stripe';

let stripeClient: Stripe | null = null;

export function getStripeClient(): Stripe {
  if (stripeClient) return stripeClient;
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error('Stripe is not configured. Add STRIPE_SECRET_KEY to your environment.');
  }
  stripeClient = new Stripe(secretKey, {
    typescript: true,
    appInfo: {
      name: 'UniLoop Campus Marketplace',
      version: '1.0.0',
    },
  });
  return stripeClient;
}

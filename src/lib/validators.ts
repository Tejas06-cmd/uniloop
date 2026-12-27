import { z } from 'zod';
import { CAMPUSES, CATS, CONDITIONS } from './constants';

export const SAFE_IMAGE_URL_REGEX = /^(https?:\/\/[^\s<>"']+|\/images\/[a-zA-Z0-9._-]+|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/i;
export const MAX_DATA_IMAGE_LENGTH = 500_000; // ~375KB binary JPEG/PNG/WebP

export function isSafeImageUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  if (url.length > MAX_DATA_IMAGE_LENGTH) return false;
  if (!SAFE_IMAGE_URL_REGEX.test(url)) return false;
  if (url.toLowerCase().startsWith('http')) {
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }
  return true;
}

const optionalImageSchema = z
  .union([z.string().trim(), z.null(), z.undefined()])
  .transform((v) => (v ? v : null))
  .refine((v) => isSafeImageUrl(v), {
    message: 'Image must be an http(s) URL, a local /images/ path, or a JPEG/PNG/WebP upload under 375 KB.',
  });

export const createListingSchema = z
  .object({
    title: z.string().trim().min(2, 'Title must be at least 2 characters.').max(120),
    description: z.string().trim().min(5, 'Description must be at least 5 characters.').max(2000),
    price_minor: z.number().int().positive('Price must be greater than zero.').max(100_000_000),
    original_price_minor: z
      .union([z.number().int().positive().max(100_000_000), z.null(), z.undefined()])
      .transform((v) => (v == null ? null : v)),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    category: z.enum(CATS as [string, ...string[]]),
    condition: z.enum(CONDITIONS as [string, ...string[]]),
    pickup_location: z.string().trim().min(2, 'Enter a pickup location.').max(120),
    campus: z.enum(CAMPUSES as [string, ...string[]]),
    image_url: optionalImageSchema,
  })
  .strict();

export const updateListingSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().min(5).max(2000).optional(),
    price_minor: z.number().int().positive().max(100_000_000).optional(),
    original_price_minor: z
      .union([z.number().int().positive().max(100_000_000), z.null()])
      .optional(),
    category: z.enum(CATS as [string, ...string[]]).optional(),
    condition: z.enum(CONDITIONS as [string, ...string[]]).optional(),
    pickup_location: z.string().trim().min(2).max(120).optional(),
    campus: z.enum(CAMPUSES as [string, ...string[]]).optional(),
    image_url: optionalImageSchema.optional(),
  })
  .strict()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one field to update.',
  });

export const checkoutSchema = z
  .object({
    listingId: z.string().trim().min(1, 'listingId is required.').max(80),
  })
  .strict();

export const wishlistSchema = z
  .object({
    listingId: z.string().trim().min(1, 'listingId is required.').max(80),
  })
  .strict();

export const pickupUpdateSchema = z
  .discriminatedUnion('action', [
    z
      .object({
        action: z.literal('schedule'),
        pickupLocation: z.string().trim().min(2, 'Select a valid pickup location.').max(120),
        pickupTime: z.string().datetime({ offset: true }).or(z.string().min(10).max(40)),
      })
      .strict(),
    z
      .object({
        action: z.literal('collect'),
      })
      .strict(),
  ]);

export const signInSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address.').max(180),
    password: z.string().min(6, 'Password must be at least 6 characters.').max(128).optional(),
    mode: z.enum(['password', 'magic']).optional().default('password'),
  })
  .strict();

export const signUpSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address.').max(180),
    password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    name: z.string().trim().min(1, 'Enter your name.').max(100),
    campus: z.enum(CAMPUSES as [string, ...string[]]).default('North Campus'),
  })
  .strict();

export const demoSignInSchema = z
  .object({
    account: z.enum(['buyer', 'seller']),
  })
  .strict();

export const supportSchema = z
  .object({
    topic: z.string().trim().min(1).max(80),
    message: z.string().trim().min(5, 'Write a short message (at least 5 characters).').max(2000),
  })
  .strict();

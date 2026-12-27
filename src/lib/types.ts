export type Category = 'Books' | 'Electronics' | 'Hostel' | 'Clothing' | 'Other';
export type Condition = 'Like new' | 'Good' | 'Fair';
export type Campus = 'North Campus' | 'City Campus' | 'Lakeside Campus';
export type ListingStatus = 'available' | 'reserved' | 'sold';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'refunded';
export type PickupStatus = 'pending' | 'scheduled' | 'collected';

export interface Profile {
  id: string;
  name: string;
  campus: Campus;
  avatar_url: string | null;
  created_at: string;
}

export interface Listing {
  id: string;
  seller_id: string;
  seller_name: string;
  seller_campus?: Campus;
  title: string;
  description: string;
  price_minor: number;
  original_price_minor: number | null;
  currency: string;
  category: Category;
  condition: Condition;
  image_url: string | null;
  pickup_location: string;
  campus: Campus;
  status: ListingStatus;
  reserved_until?: string | null;
  created_at: string;
  is_owner?: boolean;
}

export interface Order {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  amount_minor: number;
  currency: string;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  payment_status: PaymentStatus;
  pickup_status: PickupStatus;
  pickup_location: string;
  pickup_time: string | null;
  created_at: string;
  listing?: Pick<
    Listing,
    'id' | 'title' | 'price_minor' | 'original_price_minor' | 'currency' | 'category' | 'condition' | 'image_url' | 'pickup_location' | 'campus' | 'status'
  >;
  buyer_name?: string;
  seller_name?: string;
  role?: 'buyer' | 'seller';
}

export interface ImpactMetrics {
  confirmedPurchases: number;
  collectedItems: number;
  estimatedSavingsMinor: number;
  currency: string;
  popularCategories: { category: Category; count: number }[];
  recentActivity: { label: string; date: string; count: number }[];
  marketplace: {
    availableCount: number;
    potentialSavingsMinor: number;
    pickupSpotsCount: number;
  };
  note: string;
  source: 'supabase' | 'local-demo';
}

export interface NotificationItem {
  id: string;
  user_id: string;
  text: string;
  is_read: boolean;
  created_at: string;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  campus: Campus;
  avatar_url: string | null;
  mode: 'supabase' | 'demo';
}

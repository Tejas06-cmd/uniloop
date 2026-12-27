import type {
  Campus,
  Category,
  Condition,
  ImpactMetrics,
  Listing,
  NotificationItem,
  Order,
  SessionUser,
} from './types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  });

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    const message = data?.error || `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}

export const apiClient = {
  getSession: () =>
    request<{ user: SessionUser | null; demoAuthEnabled: boolean; supabaseConfigured: boolean }>(
      '/api/auth/session'
    ),

  signIn: (body: { email: string; password?: string; mode?: 'password' | 'magic' }) =>
    request<{ user?: SessionUser; message?: string }>('/api/auth/signin', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  signUp: (body: { email: string; password: string; name: string; campus: Campus }) =>
    request<{ user?: SessionUser; message?: string }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  signInDemo: (account: 'buyer' | 'seller') =>
    request<{ user: SessionUser }>('/api/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ account }),
    }),

  signOut: () =>
    request<{ ok: true }>('/api/auth/session', {
      method: 'DELETE',
    }),

  getListings: (params: {
    q?: string;
    category?: string;
    campus?: string;
    sort?: string;
    mine?: boolean;
  }) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.category && params.category !== 'All') sp.set('category', params.category);
    if (params.campus && params.campus !== 'All campuses') sp.set('campus', params.campus);
    if (params.sort) sp.set('sort', params.sort);
    if (params.mine) sp.set('mine', '1');
    const qs = sp.toString();
    return request<{ listings: Listing[] }>(`/api/listings${qs ? `?${qs}` : ''}`);
  },

  getListing: (id: string) => request<{ listing: Listing }>(`/api/listings/${encodeURIComponent(id)}`),

  createListing: (body: {
    title: string;
    description: string;
    price_minor: number;
    original_price_minor: number | null;
    category: Category;
    condition: Condition;
    pickup_location: string;
    campus: Campus;
    image_url: string | null;
  }) =>
    request<{ listing: Listing }>('/api/listings', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateListing: (
    id: string,
    body: Partial<{
      title: string;
      description: string;
      price_minor: number;
      original_price_minor: number | null;
      category: Category;
      condition: Condition;
      pickup_location: string;
      campus: Campus;
      image_url: string | null;
    }>
  ) =>
    request<{ listing: Listing }>(`/api/listings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  deleteListing: (id: string) =>
    request<{ ok: true }>(`/api/listings/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  startCheckout: (listingId: string) =>
    request<{ url: string; orderId: string; sessionId: string }>('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({ listingId }),
    }),

  getOrders: () => request<{ orders: Order[] }>('/api/orders'),

  getOrder: (id: string) => request<{ order: Order }>(`/api/orders/${encodeURIComponent(id)}`),

  updatePickup: (
    orderId: string,
    payload: { action: 'schedule'; pickupLocation: string; pickupTime: string } | { action: 'collect' }
  ) =>
    request<{ order: Order }>(`/api/orders/${encodeURIComponent(orderId)}/pickup`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getWishlist: () => request<{ listings: Listing[] }>('/api/wishlist'),

  addWishlist: (listingId: string) =>
    request<{ ok: true; duplicate: boolean }>('/api/wishlist', {
      method: 'POST',
      body: JSON.stringify({ listingId }),
    }),

  removeWishlist: (listingId: string) =>
    request<{ ok: true }>(`/api/wishlist/${encodeURIComponent(listingId)}`, {
      method: 'DELETE',
    }),

  getImpact: () => request<ImpactMetrics>('/api/impact'),

  getNotifications: () => request<{ notifications: NotificationItem[] }>('/api/notifications'),

  markNotificationsRead: () =>
    request<{ ok: true }>('/api/notifications', { method: 'PATCH' }),

  sendSupport: (topic: string, message: string) =>
    request<{ ok: true; message: string }>('/api/support', {
      method: 'POST',
      body: JSON.stringify({ topic, message }),
    }),
};

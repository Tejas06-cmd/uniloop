'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient, ApiError } from '@/lib/api-client';
import { CAMPUSES, CATS, TIPS } from '@/lib/constants';
import { computeDiscountPct, formatMinorMoney, isFreshDrop } from '@/lib/money';
import type {
  Campus,
  ImpactMetrics,
  Listing,
  NotificationItem,
  Order,
  SessionUser,
} from '@/lib/types';
import { AuthModal } from './AuthModal';
import { CheckoutModal } from './CheckoutModal';
import { HelpModal } from './HelpModal';
import { ActivityCharts, ImpactSection } from './ImpactSection';
import { ListingCard, ListingPic, ListingPrice } from './ListingCard';
import { Logo } from './Logo';
import { ScheduleModal } from './ScheduleModal';
import { SellModal } from './SellModal';
import { Themes } from './Themes';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export default function UniLoopApp() {
  // Auth & config state
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [demoAuthEnabled, setDemoAuthEnabled] = useState(false);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  // Navigation & filters
  const [page, setPage] = useState<'home' | 'dash' | 'saved' | 'seller'>('home');
  const [campus, setCampus] = useState<string>('All campuses');
  const [cat, setCat] = useState<string>('All');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [sort, setSort] = useState('new');
  const [onlySaved, setOnlySaved] = useState(false);
  const [selId, setSelId] = useState<string | null>(null);
  const [sellerView, setSellerView] = useState<{ id: string; name: string } | null>(null);
  const [recentIds, setRecentIds] = useState<string[]>([]);

  // Backend data state
  const [listings, setListings] = useState<Listing[]>([]);
  const [allListings, setAllListings] = useState<Listing[]>([]);
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [wishlist, setWishlist] = useState<Listing[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [impact, setImpact] = useState<ImpactMetrics | null>(null);

  // Loading & error state
  const [listingsLoading, setListingsLoading] = useState(true);
  const [listingsError, setListingsError] = useState('');
  const [impactLoading, setImpactLoading] = useState(true);
  const [dashLoading, setDashLoading] = useState(false);

  // Modals & transient feedback
  const [sellOpen, setSellOpen] = useState(false);
  const [editingListing, setEditingListing] = useState<Listing | undefined>(undefined);
  const [buyListing, setBuyListing] = useState<Listing | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [planOrderId, setPlanOrderId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [checkoutBanner, setCheckoutBanner] = useState<{
    kind: 'info' | 'ok' | 'warn' | 'error';
    text: string;
    orderId?: string;
  } | null>(null);

  const showToast = useCallback((text: string) => setToast(text), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  // Debounce search input for smooth API querying
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);

  // Close modals on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSellOpen(false);
        setEditingListing(undefined);
        setBuyListing(null);
        setHelpOpen(false);
        setAuthOpen(false);
        setPlanOrderId(null);
        setBellOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Load recent IDs from localStorage safely
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('uniloop-recent') || '[]');
      if (Array.isArray(saved)) setRecentIds(saved.slice(0, 6));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const loadSession = useCallback(async () => {
    try {
      const data = await apiClient.getSession();
      setUser(data.user);
      setDemoAuthEnabled(data.demoAuthEnabled);
      setSupabaseConfigured(data.supabaseConfigured);
    } catch {
      setUser(null);
    } finally {
      setAuthLoaded(true);
    }
  }, []);

  const loadListings = useCallback(async () => {
    setListingsLoading(true);
    setListingsError('');
    try {
      const [filteredRes, allRes] = await Promise.all([
        apiClient.getListings({ q: debouncedQ, category: cat, campus, sort }),
        apiClient.getListings({ sort: 'new' }),
      ]);
      setListings(filteredRes.listings);
      setAllListings(allRes.listings);
    } catch (err) {
      setListingsError(err instanceof ApiError ? err.message : 'Failed to load campus listings.');
    } finally {
      setListingsLoading(false);
    }
  }, [debouncedQ, cat, campus, sort]);

  const loadImpact = useCallback(async () => {
    setImpactLoading(true);
    try {
      const data = await apiClient.getImpact();
      setImpact(data);
    } catch {
      // Keep prior state on transient error
    } finally {
      setImpactLoading(false);
    }
  }, []);

  const loadPrivateData = useCallback(async () => {
    if (!user) {
      setOrders([]);
      setWishlist([]);
      setMyListings([]);
      setNotifications([]);
      return;
    }
    setDashLoading(true);
    try {
      const [ordersRes, wishRes, mineRes, notesRes] = await Promise.all([
        apiClient.getOrders(),
        apiClient.getWishlist(),
        apiClient.getListings({ mine: true }),
        apiClient.getNotifications(),
      ]);
      setOrders(ordersRes.orders);
      setWishlist(wishRes.listings);
      setMyListings(mineRes.listings);
      setNotifications(notesRes.notifications);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not refresh account data.');
    } finally {
      setDashLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  useEffect(() => {
    loadImpact();
  }, [loadImpact]);

  useEffect(() => {
    if (authLoaded) {
      loadPrivateData();
    }
  }, [authLoaded, loadPrivateData]);

  // Handle Stripe Checkout return URL — NEVER mark order paid from URL redirect!
  // Poll GET /api/orders/[id] to wait for verified Stripe webhook confirmation.
  useEffect(() => {
    if (!authLoaded) return;
    const sp = new URLSearchParams(window.location.search);
    const checkoutState = sp.get('checkout');
    const orderId = sp.get('order_id');
    if (!checkoutState) return;

    // Clean query string cleanly without reload
    const cleanUrl = window.location.pathname;
    window.history.replaceState({}, '', cleanUrl);

    if (checkoutState === 'cancelled') {
      setCheckoutBanner({
        kind: 'warn',
        text: 'Checkout cancelled. Your reservation will be released automatically if unpaid.',
        orderId: orderId || undefined,
      });
      loadListings();
      return;
    }

    if (checkoutState === 'success' && orderId) {
      setPage('dash');
      setCheckoutBanner({
        kind: 'info',
        text: 'Returned from Stripe Checkout. Waiting for verified payment confirmation from Stripe webhook…',
        orderId,
      });

      if (!user) return;
      let attempts = 0;
      const poll = async () => {
        attempts += 1;
        try {
          const { order } = await apiClient.getOrder(orderId);
          if (order.payment_status === 'paid') {
            setCheckoutBanner({
              kind: 'ok',
              text: `Payment verified by Stripe webhook! Order for ${order.listing?.title || 'your item'} is confirmed.`,
              orderId: order.id,
            });
            showToast('Deal secured! Payment confirmed.');
            loadPrivateData();
            loadListings();
            loadImpact();
            return;
          }
          if (order.payment_status === 'failed' || order.payment_status === 'expired') {
            setCheckoutBanner({
              kind: 'error',
              text: `Payment was ${order.payment_status}. The listing has been released back to the marketplace.`,
              orderId: order.id,
            });
            loadListings();
            return;
          }
        } catch {
          // Keep polling briefly while webhook settles
        }
        if (attempts < 8) {
          setTimeout(poll, 2000);
        } else {
          setCheckoutBanner({
            kind: 'warn',
            text: 'Still awaiting webhook confirmation. Ensure Stripe CLI webhook forwarding is running (stripe listen --forward-to localhost:3000/api/stripe/webhook).',
            orderId,
          });
        }
      };
      poll();
    }
  }, [authLoaded, user, loadListings, loadPrivateData, loadImpact, showToast]);

  const savedIds = useMemo(() => new Set(wishlist.map((l) => l.id)), [wishlist]);

  const shownListings = useMemo(() => {
    if (!onlySaved) return listings;
    return listings.filter((l) => savedIds.has(l.id));
  }, [listings, onlySaved, savedIds]);

  const openListing = useCallback(async (id: string) => {
    setPage('home');
    setSelId(id);
    window.scrollTo(0, 0);
    setRecentIds((prev) => {
      const next = [id, ...prev.filter((x) => x !== id)].slice(0, 6);
      try {
        localStorage.setItem('uniloop-recent', JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
    const localMatch =
      listings.find((l) => l.id === id) ||
      allListings.find((l) => l.id === id) ||
      myListings.find((l) => l.id === id) ||
      wishlist.find((l) => l.id === id) ||
      null;
    setSelectedListing(localMatch);
    try {
      const res = await apiClient.getListing(id);
      setSelectedListing(res.listing);
    } catch (err) {
      if (!localMatch) {
        showToast(err instanceof ApiError ? err.message : 'Listing not found.');
        setSelId(null);
      }
    }
  }, [listings, allListings, myListings, wishlist, showToast]);

  const go = (target: 'home' | 'dash' | 'saved' | 'seller') => {
    setPage(target);
    setSelId(null);
    setSelectedListing(null);
    setBellOpen(false);
    window.scrollTo(0, 0);
  };

  const explore = () => {
    go('home');
    setTimeout(() => document.getElementById('market')?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  const requireAuth = (actionLabel: string): boolean => {
    if (user) return true;
    showToast(`Sign in to ${actionLabel}.`);
    setAuthOpen(true);
    return false;
  };

  const toggleWishlist = async (listingId: string) => {
    if (!requireAuth('save items to your wishlist')) return;
    const isSaved = savedIds.has(listingId);
    try {
      if (isSaved) {
        await apiClient.removeWishlist(listingId);
        setWishlist((prev) => prev.filter((l) => l.id !== listingId));
        showToast('Removed from saved');
      } else {
        await apiClient.addWishlist(listingId);
        const match =
          allListings.find((l) => l.id === listingId) ||
          selectedListing ||
          myListings.find((l) => l.id === listingId);
        if (match) setWishlist((prev) => [match, ...prev.filter((l) => l.id !== listingId)]);
        showToast('Saved for later');
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not update wishlist.');
    }
  };

  const openSell = (existing?: Listing) => {
    if (!requireAuth(existing ? 'edit your listing' : 'sell an item')) return;
    setEditingListing(existing);
    setSellOpen(true);
  };

  const openBuy = (listing: Listing) => {
    if (!requireAuth('buy this item')) return;
    setBuyListing(listing);
  };

  const removeListing = async (id: string) => {
    try {
      await apiClient.deleteListing(id);
      showToast('Listing removed');
      await Promise.all([loadListings(), loadPrivateData(), loadImpact()]);
      go('dash');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not remove listing.');
    }
  };

  const markCollected = async (orderId: string) => {
    try {
      const { order } = await apiClient.updatePickup(orderId, { action: 'collect' });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? order : o)));
      showToast('Marked as collected!');
      loadImpact();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not mark collected.');
    }
  };

  const markAllRead = async () => {
    if (!user) return;
    try {
      await apiClient.markNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // Ignore
    }
  };

  const handleSignOut = async () => {
    try {
      await apiClient.signOut();
      setUser(null);
      setOrders([]);
      setWishlist([]);
      setMyListings([]);
      setNotifications([]);
      setCheckoutBanner(null);
      showToast('Signed out.');
      if (page === 'dash' || page === 'saved') go('home');
    } catch {
      showToast('Could not sign out.');
    }
  };

  const renderCard = (l: Listing) => (
    <ListingCard
      key={l.id}
      listing={l}
      open={() => openListing(l.id)}
      fav={savedIds.has(l.id)}
      onFav={() => toggleWishlist(l.id)}
    />
  );

  const renderStrip = (title: string, items: Listing[]) =>
    items.length > 0 && (
      <section>
        <h2>{title}</h2>
        <div className="strip">{items.map(renderCard)}</div>
      </section>
    );

  const availForCampus = useMemo(
    () =>
      allListings.filter(
        (l) => l.status === 'available' && (campus === 'All campuses' || l.campus === campus)
      ),
    [allListings, campus]
  );

  const freshDrops = availForCampus.filter((l) => isFreshDrop(l.created_at)).slice(0, 6);
  const featured = availForCampus.filter((_, i) => i % 2 === 0).slice(0, 4);
  const bestDeals = availForCampus
    .filter((l) => computeDiscountPct(l.price_minor, l.original_price_minor) >= 30)
    .sort(
      (a, b) =>
        computeDiscountPct(b.price_minor, b.original_price_minor) -
        computeDiscountPct(a.price_minor, a.original_price_minor)
    )
    .slice(0, 4);
  const recentlyViewed = recentIds
    .map((id) => allListings.find((l) => l.id === id))
    .filter((l): l is Listing => Boolean(l));

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const plannedOrder = orders.find((o) => o.id === planOrderId) || null;
  const defaultCampus: Campus =
    campus === 'City Campus' || campus === 'Lakeside Campus' ? campus : 'North Campus';

  const buyerOrders = orders.filter((o) => o.role === 'buyer');
  const sellerOrders = orders.filter((o) => o.role === 'seller');

  const paymentBadge = (status: Order['payment_status']) => {
    if (status === 'paid') return <span className="badge ok">Paid</span>;
    if (status === 'pending') return <span className="badge warn">Pending webhook</span>;
    return <span className="badge bad">{status}</span>;
  };

  return (
    <>
      <nav>
        <div className="wrap">
          <button type="button" className="logo" onClick={() => go('home')}>
            <Logo />
            UniLoop
          </button>
          <button type="button" className="link" onClick={explore}>
            Explore
          </button>
          <button
            type="button"
            className={`link ${page === 'dash' ? 'on' : ''}`}
            onClick={() => (user ? go('dash') : setAuthOpen(true))}
          >
            My Dashboard
          </button>
          <button
            type="button"
            className={`link ${page === 'saved' ? 'on' : ''}`}
            onClick={() => (user ? go('saved') : setAuthOpen(true))}
          >
            ♥ Saved Finds ({wishlist.length})
          </button>
          <select
            className="campus"
            aria-label="Campus"
            value={campus}
            onChange={(e) => setCampus(e.target.value)}
          >
            {['All campuses', ...CAMPUSES].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button
            type="button"
            className="link"
            aria-label={`Notifications, ${unreadCount} unread`}
            aria-expanded={bellOpen}
            onClick={() => setBellOpen((v) => !v)}
          >
            🔔{unreadCount > 0 && <span className="badge">{unreadCount}</span>}
          </button>
          {bellOpen && (
            <div className="panel drop">
              <h3>Notifications</h3>
              {notifications.map((n) => (
                <p key={n.id} className={n.is_read ? 'mute' : ''} style={{ marginTop: 8 }}>
                  {n.is_read ? '' : '● '}
                  {n.text}
                </p>
              ))}
              {!notifications.length && (
                <p className="mute" style={{ marginTop: 8 }}>
                  {user ? 'Nothing yet.' : 'Sign in to see order updates.'}
                </p>
              )}
              {user && unreadCount > 0 && (
                <button type="button" className="link on" style={{ marginTop: 8 }} onClick={markAllRead}>
                  Mark all as read
                </button>
              )}
            </div>
          )}
          <button type="button" className="link" onClick={() => setHelpOpen(true)}>
            Help
          </button>
          <Themes />
          <button type="button" className="btn" onClick={() => openSell()}>
            Sell an Item
          </button>
          {user ? (
            <button
              type="button"
              className="avatar"
              aria-label={`${user.name}: open dashboard`}
              title={`${user.name} (${user.mode === 'demo' ? 'Demo' : 'Signed in'})`}
              onClick={() => go('dash')}
            >
              {initials(user.name)}
            </button>
          ) : (
            <button type="button" className="btn alt" onClick={() => setAuthOpen(true)}>
              Sign in
            </button>
          )}
        </div>
      </nav>

      <main className="wrap">
        {checkoutBanner && (
          <div
            className={`banner ${checkoutBanner.kind === 'error' ? 'error' : ''}`}
            role="status"
          >
            <span>{checkoutBanner.text}</span>
            <button type="button" className="link" onClick={() => setCheckoutBanner(null)}>
              Dismiss
            </button>
          </div>
        )}

        {page === 'dash' ? (
          <div style={{ paddingTop: 32 }}>
            {!user ? (
              <div className="panel empty">
                <b>🔐</b>
                <h3>Sign in to open your UniLoop dashboard</h3>
                <button type="button" className="btn" onClick={() => setAuthOpen(true)}>
                  Sign in
                </button>
              </div>
            ) : (
              <>
                <header className="profile">
                  <span className="avatar">{initials(user.name)}</span>
                  <div>
                    <h1>Hi, {user.name}</h1>
                    <p>
                      {myListings.length} listed, {buyerOrders.length} bought,{' '}
                      {sellerOrders.length} sold · {user.campus}
                      {user.mode === 'demo' && ' · Demo session'}
                    </p>
                  </div>
                  <div className="row">
                    <button type="button" className="btn" onClick={() => openSell()}>
                      Sell an Item
                    </button>
                    <button type="button" className="btn alt" onClick={handleSignOut}>
                      Sign out
                    </button>
                  </div>
                </header>

                <ImpactSection impact={impact} loading={impactLoading} />
                <ActivityCharts impact={impact} />

                <section className="panel">
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                    <h2 style={{ margin: 0 }}>My Purchases &amp; Sales</h2>
                    <button type="button" className="link on" onClick={() => { loadPrivateData(); loadImpact(); }}>
                      Refresh
                    </button>
                  </div>
                  {dashLoading && <p className="mute">Loading orders…</p>}
                  {!dashLoading && orders.length === 0 ? (
                    <p>
                      No orders yet.{' '}
                      <button type="button" className="link on" onClick={explore}>
                        Explore the marketplace
                      </button>
                    </p>
                  ) : (
                    orders.map((o) => {
                      const canSchedule =
                        o.payment_status === 'paid' && o.pickup_status !== 'collected';
                      const canCollect =
                        o.role === 'seller' &&
                        o.payment_status === 'paid' &&
                        o.pickup_status !== 'collected';
                      return (
                        <div className="item" key={o.id}>
                          <div>
                            <div className="row" style={{ gap: 8 }}>
                              <b>{o.listing?.title || 'Campus item'}</b>
                              <span className="badge">{o.role === 'seller' ? 'Sale' : 'Purchase'}</span>
                              {paymentBadge(o.payment_status)}
                            </div>
                            <div className="mute" style={{ fontSize: 13 }}>
                              Order {o.id.slice(0, 8)} ·{' '}
                              {new Date(o.created_at).toLocaleDateString('en-IN')} ·{' '}
                              {formatMinorMoney(o.amount_minor, o.currency)}
                            </div>
                            <div style={{ fontSize: 13 }}>
                              Pickup: <b>{o.pickup_status}</b> at {o.pickup_location}
                              {o.pickup_time &&
                                ` (${new Date(o.pickup_time).toLocaleString('en-IN', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })})`}
                            </div>
                          </div>
                          <div className="row">
                            {canSchedule && (
                              <button
                                type="button"
                                className="btn alt"
                                onClick={() => setPlanOrderId(o.id)}
                              >
                                {o.pickup_status === 'scheduled' ? 'Reschedule' : 'Schedule pickup'}
                              </button>
                            )}
                            {canCollect && (
                              <button
                                type="button"
                                className="btn"
                                onClick={() => markCollected(o.id)}
                              >
                                Mark collected
                              </button>
                            )}
                            {o.pickup_status === 'collected' && (
                              <span className="badge ok">Collected</span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </section>

                <section>
                  <h2>My listings</h2>
                  {myListings.length ? (
                    <div className="grid">{myListings.map(renderCard)}</div>
                  ) : (
                    <div className="panel">
                      Nothing listed yet.{' '}
                      <button type="button" className="link on" onClick={() => openSell()}>
                        Sell your first item
                      </button>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        ) : page === 'saved' ? (
          <div style={{ paddingBlock: 28 }}>
            <h2>Saved Finds</h2>
            {!user ? (
              <div className="panel empty">
                <b>♡</b>
                <h3>Sign in to view your saved campus finds.</h3>
                <button type="button" className="btn" onClick={() => setAuthOpen(true)}>
                  Sign in
                </button>
              </div>
            ) : wishlist.length ? (
              <div className="grid">{wishlist.map(renderCard)}</div>
            ) : (
              <div className="panel empty">
                <b>♡</b>
                <h3>No finds saved yet. Go explore!</h3>
                <button type="button" className="btn" onClick={explore}>
                  Explore Deals
                </button>
              </div>
            )}
          </div>
        ) : page === 'seller' && sellerView ? (
          <div style={{ paddingBlock: 28 }}>
            <header className="profile">
              <span className="avatar">{initials(sellerView.name)}</span>
              <div>
                <h1>{sellerView.name}</h1>
                <p>Campus student seller on UniLoop</p>
              </div>
              <button type="button" className="btn" onClick={explore}>
                Back to marketplace
              </button>
            </header>
            <div className="grid">
              {allListings.filter((l) => l.seller_id === sellerView.id).map(renderCard)}
            </div>
          </div>
        ) : selId && selectedListing ? (
          <div style={{ paddingBlock: 24 }}>
            <button type="button" className="link on" onClick={explore}>
              ← Back to marketplace
            </button>
            <div className="split">
              <div>
                <ListingPic listing={selectedListing} />
              </div>
              <div style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
                <span className="row">
                  <span className="badge">{selectedListing.condition}</span>
                  <span className="badge">{selectedListing.category}</span>
                  {selectedListing.status !== 'available' && (
                    <span className="badge warn">{selectedListing.status}</span>
                  )}
                </span>
                <h2 style={{ fontSize: 40, margin: 0 }}>{selectedListing.title}</h2>
                <ListingPrice listing={selectedListing} />
                <p>{selectedListing.description}</p>
                <div className="panel">
                  <p>
                    Seller:{' '}
                    <button
                      type="button"
                      className="link on"
                      onClick={() => {
                        setSellerView({
                          id: selectedListing.seller_id,
                          name: selectedListing.seller_name,
                        });
                        go('seller');
                      }}
                    >
                      {selectedListing.seller_name}
                    </button>
                  </p>
                  <p>
                    Campus: <b>{selectedListing.campus}</b>
                  </p>
                  <p>
                    Pickup: <b>{selectedListing.pickup_location}</b>
                  </p>
                </div>
                <button
                  type="button"
                  className="btn"
                  disabled={selectedListing.status !== 'available' || Boolean(selectedListing.is_owner)}
                  onClick={() => openBuy(selectedListing)}
                >
                  {selectedListing.status === 'sold'
                    ? 'Sold'
                    : selectedListing.status === 'reserved'
                      ? 'Reserved in checkout'
                      : selectedListing.is_owner
                        ? 'This is your listing'
                        : 'Buy Now'}
                </button>
                <button
                  type="button"
                  className="btn alt"
                  onClick={() => toggleWishlist(selectedListing.id)}
                >
                  {savedIds.has(selectedListing.id) ? '♥ Saved' : '♡ Save for later'}
                </button>
                {selectedListing.is_owner && selectedListing.status === 'available' && (
                  <div className="row">
                    <button
                      type="button"
                      className="link on"
                      onClick={() => openSell(selectedListing)}
                    >
                      Edit my listing
                    </button>
                    <button
                      type="button"
                      className="link"
                      onClick={() => removeListing(selectedListing.id)}
                    >
                      Remove my listing
                    </button>
                  </div>
                )}
              </div>
            </div>
            {renderStrip(
              'Related items',
              allListings
                .filter((l) => l.id !== selectedListing.id && l.status === 'available')
                .sort(
                  (a, b) =>
                    Number(b.category === selectedListing.category) -
                    Number(a.category === selectedListing.category)
                )
                .slice(0, 4)
            )}
          </div>
        ) : (
          <>
            <header className="hero">
              <div>
                <span className="kicker">Your Campus Marketplace</span>
                <h1>
                  Campus deals just <em>hit different.</em>
                </h1>
                <p className="tagline">Keep good stuff in the loop.</p>
                <p>Buy, sell, and score student essentials on your campus through Stripe Checkout.</p>
                <div className="search">
                  <input
                    aria-label="Search products"
                    placeholder="Looking for something? Search here..."
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && explore()}
                  />
                  {q.trim() && (
                    <div className="suggest">
                      {shownListings.slice(0, 4).map((l) => (
                        <button key={l.id} type="button" onClick={() => openListing(l.id)}>
                          {l.title}
                          <b>{formatMinorMoney(l.price_minor, l.currency)}</b>
                        </button>
                      ))}
                      {!shownListings.length && !listingsLoading && (
                        <p>No matches. Try “lamp” or “books”, or change campus.</p>
                      )}
                    </div>
                  )}
                </div>
                <div className="row">
                  <button type="button" className="btn" onClick={explore}>
                    Explore Deals
                  </button>
                  <button type="button" className="btn alt" onClick={() => openSell()}>
                    Sell an Item
                  </button>
                </div>
                <div className="row try">
                  Popular:
                  {['Calculator', 'Lamp', 'Kettle'].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setQ(t);
                        setCat('All');
                        explore();
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="edit">
                {allListings.slice(0, 3).map((l) => (
                  <button key={l.id} type="button" onClick={() => openListing(l.id)}>
                    <ListingPic listing={l} />
                    <span>
                      {l.title}, {formatMinorMoney(l.price_minor, l.currency)}
                    </span>
                  </button>
                ))}
              </div>
            </header>

            <div className="facts">
              <div>
                <b>{impact?.marketplace.availableCount ?? availForCampus.length}</b>items available
              </div>
              <div>
                <b>
                  {formatMinorMoney(
                    impact?.marketplace.potentialSavingsMinor ?? 0,
                    impact?.currency || 'INR'
                  )}
                </b>
                below original prices
              </div>
              <div>
                <b>{impact?.marketplace.pickupSpotsCount ?? 0}</b>campus pickup spots
              </div>
            </div>

            <section id="market" style={{ scrollMarginTop: 90 }}>
              <h2>Explore all deals</h2>
              <div className="row chips">
                {['All', ...CATS].map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={cat === c}
                    className={`chip ${cat === c ? 'on' : ''}`}
                    onClick={() => setCat(c)}
                  >
                    {c}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={onlySaved}
                  className={`chip ${onlySaved ? 'on' : ''}`}
                  onClick={() => {
                    if (!onlySaved && !requireAuth('filter by saved finds')) return;
                    setOnlySaved((v) => !v);
                  }}
                >
                  ♥ Saved ({wishlist.filter((l) => l.status === 'available').length})
                </button>
                <select
                  className="sort"
                  aria-label="Sort items"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="new">Newest first</option>
                  <option value="low">Price: low to high</option>
                  <option value="high">Price: high to low</option>
                  <option value="save">Biggest savings</option>
                </select>
              </div>

              {listingsError && (
                <div className="banner error" style={{ marginBottom: 20 }}>
                  <span>{listingsError}</span>
                  <button type="button" className="btn alt" onClick={loadListings}>
                    Retry
                  </button>
                </div>
              )}

              {listingsLoading ? (
                <div className="grid">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="skeleton" aria-hidden="true" />
                  ))}
                </div>
              ) : shownListings.length ? (
                <div className="grid">{shownListings.map(renderCard)}</div>
              ) : (
                <div className="panel">
                  <p>No items match. Try another word, category, or campus.</p>
                  <button
                    type="button"
                    className="btn alt"
                    style={{ marginTop: 12 }}
                    onClick={() => {
                      setQ('');
                      setCat('All');
                      setCampus('All campuses');
                      setOnlySaved(false);
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </section>

            {!q && cat === 'All' && !listingsLoading && (
              <>
                {freshDrops.length > 0 && renderStrip('Fresh Drops', freshDrops)}
                {renderStrip('Campus Hot Picks', featured)}
                {renderStrip('The Steal Zone', bestDeals)}
                {renderStrip('Recently Viewed', recentlyViewed)}
              </>
            )}

            <section>
              <h2>How it works</h2>
              <ol className="info">
                {[
                  ['Find it', 'Search or filter verified items listed across campus.'],
                  ['Reserve & pay', 'Complete test payment securely on Stripe Checkout.'],
                  ['Collect it', 'Schedule pickup on campus and mark it collected.'],
                ].map(([t, d]) => (
                  <li className="panel" key={t}>
                    <h3>{t}</h3>
                    <p className="mute">{d}</p>
                  </li>
                ))}
              </ol>
            </section>

            <section>
              <h2>Trade safely</h2>
              <div className="info">
                {TIPS.map(([t, d]) => (
                  <div className="panel" key={t}>
                    <h3>{t}</h3>
                    <p className="mute">{d}</p>
                  </div>
                ))}
              </div>
            </section>

            <ImpactSection impact={impact} loading={impactLoading} />
          </>
        )}

        <footer>
          <Logo />
          <b>UniLoop</b>
          <span>Campus deals. Second chances.</span>
          <span style={{ marginLeft: 'auto' }} />
          <button type="button" className="link" onClick={explore}>
            Explore
          </button>
          <button type="button" className="link" onClick={() => (user ? go('dash') : setAuthOpen(true))}>
            My Dashboard
          </button>
          <button type="button" className="link" onClick={() => setHelpOpen(true)}>
            Help and support
          </button>
        </footer>
      </main>

      {authOpen && (
        <AuthModal
          close={() => setAuthOpen(false)}
          demoAuthEnabled={demoAuthEnabled}
          supabaseConfigured={supabaseConfigured}
          onSignedIn={(signedInUser, message) => {
            setUser(signedInUser);
            setAuthOpen(false);
            showToast(message);
          }}
        />
      )}

      {plannedOrder && (
        <ScheduleModal
          order={plannedOrder}
          close={() => setPlanOrderId(null)}
          places={[
            ...new Set([
              plannedOrder.pickup_location,
              ...allListings
                .filter((l) => l.campus === plannedOrder.listing?.campus)
                .map((l) => l.pickup_location),
            ]),
          ]}
          onSaved={(updated) => {
            setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
            setPlanOrderId(null);
            showToast('Pickup scheduled!');
            loadPrivateData();
          }}
        />
      )}

      {helpOpen && <HelpModal close={() => setHelpOpen(false)} />}

      {sellOpen && (
        <SellModal
          defaultCampus={defaultCampus}
          existing={editingListing}
          close={() => {
            setSellOpen(false);
            setEditingListing(undefined);
          }}
          onSaved={(saved, isEdit) => {
            setSellOpen(false);
            setEditingListing(undefined);
            showToast(isEdit ? 'Listing updated!' : 'Your listing is live!');
            loadListings();
            loadPrivateData();
            loadImpact();
            if (isEdit) {
              setSelectedListing(saved);
            } else {
              setCampus(saved.campus);
              setQ('');
              setCat('All');
              setOnlySaved(false);
              explore();
            }
          }}
        />
      )}

      {buyListing && (
        <CheckoutModal
          listing={buyListing}
          close={() => setBuyListing(null)}
          onRefresh={() => {
            loadListings();
            if (selectedListing) openListing(selectedListing.id);
          }}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}

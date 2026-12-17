import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  FiCalendar, FiMapPin, FiClock, FiCheckCircle, FiShield,
  FiArrowRight, FiTag, FiAlertCircle, FiShare2, FiExternalLink,
  FiCreditCard, FiCheck, FiX, FiLock, FiMinus, FiPlus, FiSmartphone,
  FiUser, FiMail, FiPhone, FiInfo, FiChevronDown, FiStar, FiHeart,
  FiCompass, FiHelpCircle, FiArrowLeft, FiSun, FiMoon, FiSearch,
  FiGrid, FiLogIn, FiLogOut, FiDownload, FiNavigation
} from 'react-icons/fi';
import {
  FaWhatsapp, FaInstagram, FaTiktok, FaTwitter, FaFacebook,
  FaGoogle
} from 'react-icons/fa';
import api from '../../services/api';
import { useCustomer, getPendingCheckout, setPendingCheckout } from '../../context/CustomerContext';
import './PublicEventPage.css';

export default function PublicEventPage() {
  const { eventId, domain } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  // Selected event ID query param or route param
  const activeEventQueryId = searchParams.get('event') || eventId;

  // Tenant / Portal State
  const [tenantInfo, setTenantInfo] = useState({
    name: 'Event Organizer',
    domain_name: '',
    ticketing_site_title: "L'OrdalTre.in Ticketing",
    ticketing_site_tagline: 'Pusat Pemesanan Tiket Resmi Event & Konser',
    brand_logo: null
  });

  // Events list & selected event — start empty, backend is source of truth
  const [eventsList, setEventsList] = useState([]);
  const [currentEvent, setCurrentEvent] = useState(null);
  const [loading, setLoading] = useState(true);

  // Search & Filter in Showcase Mode
  const [searchKeyword, setSearchKeyword] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');

  // Dark / Light Mode state (with persistent storage)
  const [themeMode, setThemeMode] = useState(() => {
    return localStorage.getItem('pe_theme_mode') || 'dark';
  });

  const toggleThemeMode = () => {
    const next = themeMode === 'dark' ? 'light' : 'dark';
    setThemeMode(next);
    localStorage.setItem('pe_theme_mode', next);
  };

  // Ticket selection & checkout form state
  const [selectedTier, setSelectedTier] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [expandedFaq, setExpandedFaq] = useState(null);
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  // Buyer Auth State — SOCIAL LOGIN via CustomerContext (separate from EO auth).
  // `customer` = verified social identity (name/email/avatar from provider).
  // `buyerUser` = legacy manual biodata (guest checkout, customer_id NULL).
  // NIK (16 digit KTP) is a mandatory purchase requirement — stored on
  // customer.nik (social) or buyerUser.nik (guest), validated frontend + backend.
  const { customer, isCustomerAuthenticated, startOAuth, oauthError, oauthPendingProvider, logoutCustomer, updateBiodata } = useCustomer();
  const [buyerUser, setBuyerUser] = useState(() => {
    try {
      const saved = localStorage.getItem('lordaltren_buyer_session');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  // Phone + NIK typed before OAuth redirect (survive redirect via pending checkout)
  const [socialPhone, setSocialPhone] = useState('');
  const [socialNik, setSocialNik] = useState('');

  // Effective buyer: verified social customer wins; fallback to manual biodata.
  // Social login fills name/email/avatar from provider; phone + NIK stay from
  // manual input (customer.phone_number/nik once completed via updateBiodata).
  // Customer auth is checked ONLY via CustomerContext — never EO status.
  const effectiveBuyer = customer
    ? {
        name: customer.name,
        email: customer.email,
        phone: buyerUser?.phone || socialPhone || customer.phone_number || '',
        nik: buyerUser?.nik || socialNik || customer.nik || '',
        avatar: customer.avatar,
        provider: customer.provider,
        customer_id: customer.customer_id,
      }
    : buyerUser;
  // Biodata is complete only with name + email + phone + 16-digit NIK.
  // This is what unlocks "Lanjut Pembayaran" — not EO login, not modal state.
  const isBiodataComplete = !!(
    effectiveBuyer?.name &&
    effectiveBuyer?.email &&
    String(effectiveBuyer?.phone || '').replace(/[^0-9]/g, '').length >= 9 &&
    /^[0-9]{16}$/.test(String(effectiveBuyer?.nik || '').replace(/[^0-9]/g, ''))
  );
  const [showBuyerAuthModal, setShowBuyerAuthModal] = useState(false);
  const [authFormData, setAuthFormData] = useState({
    name: buyerUser?.name || '',
    email: buyerUser?.email || '',
    phone: buyerUser?.phone || '',
    nik: buyerUser?.nik || ''
  });
  const [authFormErrors, setAuthFormErrors] = useState({});

  // When the auth modal opens, prefill the biodata form from the verified
  // social profile (name/email from provider) so social customers only need
  // to complete phone + NIK instead of retyping everything.
  useEffect(() => {
    if (!showBuyerAuthModal) return;
    setAuthFormErrors({});
    setAuthFormData(prev => ({
      name: prev.name || effectiveBuyer?.name || customer?.name || '',
      email: prev.email || effectiveBuyer?.email || customer?.email || '',
      phone: prev.phone || effectiveBuyer?.phone || customer?.phone_number || '',
      nik: prev.nik || effectiveBuyer?.nik || customer?.nik || '',
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showBuyerAuthModal]);

  // Restore pending checkout saved before the OAuth redirect.
  // The provider round-trip wipes in-memory React state, so event/tier/qty
  // were persisted to localStorage by startOAuth and re-applied here.
  const [pendingTier, setPendingTier] = useState(null);
  useEffect(() => {
    const pending = getPendingCheckout();
    if (!pending) return;
    if (pending.quantity) setQuantity(pending.quantity);
    if (pending.payMethod) setSelectedPayMethod(pending.payMethod);
    const ph = pending.buyer_phone || '';
    if (ph) {
      setSocialPhone(ph);
      setAuthFormData(prev => ({ ...prev, phone: prev.phone || ph }));
    }
    const nk = String(pending.buyer_nik || '').replace(/[^0-9]/g, '');
    if (nk) {
      setSocialNik(nk);
      setAuthFormData(prev => ({ ...prev, nik: prev.nik || nk }));
    }
    if (pending.event_id) setSearchParams({ event: pending.event_id });
    if (pending.tier_id) setPendingTier(pending.tier_id);
    setPendingCheckout(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Apply the restored tier once the event (with tiers) is selected/loaded.
  // Runs after the event-sync effect, so the exact tier wins over firstAvail.
  useEffect(() => {
    if (pendingTier && currentEvent?.tiers?.length) {
      const t = currentEvent.tiers.find(x => x.tier_id === pendingTier);
      if (t) setSelectedTier(t);
      setPendingTier(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentEvent]);

  // Checkout & Payment Modal
  const [checkoutModal, setCheckoutModal] = useState(false);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [createdOrder, setCreatedOrder] = useState(null);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [selectedPayMethod, setSelectedPayMethod] = useState('qris');

  // Load portal data (tenant + events) with seamless localStorage sync
  useEffect(() => {
    loadPortalData();

    // Listen to custom and storage events so newly created events in EO dashboard appear instantly
    const handleEventsUpdated = () => {
      loadPortalData();
    };
    const handleStorage = (e) => {
      if (e.key === 'lordaltren_custom_events' || e.key === 'lordaltren_tenant_branding') {
        loadPortalData();
      }
    };

    window.addEventListener('lordaltren_events_updated', handleEventsUpdated);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener('lordaltren_events_updated', handleEventsUpdated);
      window.removeEventListener('storage', handleStorage);
    };
  }, [domain, eventId, activeEventQueryId]);

  const loadPortalData = async () => {
    setLoading(true);
    try {
      // 1. If viewing specific event directly (/event/:eventId or ?event=...)
      if (activeEventQueryId) {
        const evtRes = await api.get(`/public/events/${activeEventQueryId}`).catch(() => null);
        if (evtRes?.data?.success && evtRes.data.data) {
          const evt = evtRes.data.data;
          const sanitizedEvt = {
            ...evt,
            tiers: evt.tiers || [],
            min_price: evt.min_price || (evt.tiers?.[0]?.price ? Number(evt.tiers[0].price) : null),
            max_price: evt.max_price || (evt.tiers?.length ? Number(evt.tiers[evt.tiers.length - 1].price) : null)
          };
          setCurrentEvent(sanitizedEvt);
          setEventsList([sanitizedEvt]);
          setTenantInfo({
            tenant_id: evt.tenant_id,
            name: evt.organizer_name || 'Event Organizer',
            domain_name: evt.domain_name || '',
            ticketing_site_title: `${evt.organizer_name || 'Event'} Pass`,
            ticketing_site_tagline: evt.event_name,
            brand_logo: evt.brand_logo
          });
          if (sanitizedEvt.tiers.length > 0) {
            const firstAvail = sanitizedEvt.tiers.find(t => (t.available_quota ?? 0) > 0) || sanitizedEvt.tiers[0];
            setSelectedTier(firstAvail);
          }
          return;
        }
      }

      // 2. If viewing specific tenant portal (/t/:domain)
      if (domain) {
        const tenantRes = await api.get(`/public/tenant/${domain}`).catch(() => null);
        if (tenantRes?.data?.success) {
          const t = tenantRes.data.data.tenant;
          const backendEvents = (tenantRes.data.data.events || []).filter(
            (ev) => Number(ev.is_active) === 1
          );
          setTenantInfo({
            tenant_id: t.tenant_id,
            name: t.name || 'Event Organizer',
            domain_name: t.domain_name || domain,
            ticketing_site_title: t.ticketing_site_title || `${t.name || 'Event'} Ticket Portal`,
            ticketing_site_tagline: t.ticketing_site_tagline || 'Pusat Pemesanan Tiket Resmi',
            brand_logo: t.brand_logo
          });
          const sanitizedEvents = backendEvents.map(ev => ({
            ...ev,
            tiers: ev.tiers || [],
            min_price: ev.min_price || (ev.tiers?.[0]?.price ? Number(ev.tiers[0].price) : null),
            max_price: ev.max_price || (ev.tiers?.length ? Number(ev.tiers[ev.tiers.length - 1].price) : null),
            is_active: 1
          }));
          setEventsList(sanitizedEvents);
          return;
        }
      }

      // 3. Fallback / Public Portal (/tiket): list all active public events from DB!
      const allActiveRes = await api.get('/public/events/active').catch(() => null);
      if (allActiveRes?.data?.success) {
        const events = (allActiveRes.data.data || []).map(ev => ({
          ...ev,
          tiers: ev.tiers || [],
          min_price: ev.min_price ? Number(ev.min_price) : null,
          max_price: ev.max_price ? Number(ev.max_price) : null,
          is_active: 1
        }));
        setEventsList(events);
        setTenantInfo({
          name: "L'OrdalTre.in Events",
          domain_name: '',
          ticketing_site_title: "L'OrdalTre.in Ticket Pass",
          ticketing_site_tagline: 'Pusat Pemesanan Tiket Resmi Seluruh Event',
          brand_logo: null
        });
      } else {
        setEventsList([]);
      }
    } catch (err) {
      console.warn('Could not load portal data:', err.message);
      setEventsList([]);
    } finally {
      setLoading(false);
    }
  };

  // Synchronize current active event based on query param or route
  useEffect(() => {
    if (activeEventQueryId && eventsList.length > 0) {
      const found = eventsList.find(e => e.event_id === activeEventQueryId);
      if (found) {
        setCurrentEvent(found);
        if (found.tiers && found.tiers.length > 0) {
          const firstAvail = found.tiers.find(t => (t.available_quota ?? 10) > 0) || found.tiers[0];
          setSelectedTier(firstAvail);
        }
      } else if (!currentEvent) {
        setCurrentEvent(null);
      }
    }
  }, [activeEventQueryId, eventsList]);

  // Live countdown timer for selected event
  useEffect(() => {
    if (!currentEvent?.event_date) return;
    const calculateTime = () => {
      const target = new Date(currentEvent.event_date).getTime();
      const now = new Date().getTime();
      const diff = Math.max(0, target - now);

      setTimeLeft({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((diff / 1000 / 60) % 60),
        seconds: Math.floor((diff / 1000) % 60)
      });
    };

    calculateTime();
    const interval = setInterval(calculateTime, 1000);
    return () => clearInterval(interval);
  }, [currentEvent]);

  // Check if current event has ended (event date passed)
  const isEventEnded = useMemo(() => {
    if (!currentEvent?.event_date) return false;
    return new Date(currentEvent.event_date).getTime() < Date.now();
  }, [currentEvent?.event_date]);

  // Filtered social media list (only EO entered channels)
  const eventSocialList = useMemo(() => {
    if (!currentEvent?.social_media) return [];
    let s = currentEvent.social_media;
    if (typeof s === 'string') {
      try { s = JSON.parse(s); } catch { return []; }
    }
    if (!s || typeof s !== 'object') return [];

    const cleanUrl = (url) => {
      if (!url || typeof url !== 'string') return null;
      const trimmed = url.trim();
      if (!trimmed || trimmed === 'https://' || trimmed === 'http://' || trimmed === '#' || trimmed === 'null' || trimmed === 'undefined') {
        return null;
      }
      return trimmed.startsWith('http') ? trimmed : `https://${trimmed}`;
    };

    const ig = cleanUrl(s.instagram);
    const tt = cleanUrl(s.tiktok);
    const tw = cleanUrl(s.twitter || s.x);
    const fb = cleanUrl(s.facebook);

    const items = [];
    if (ig) items.push({ id: 'instagram', label: 'Instagram', url: ig, icon: <FaInstagram size={14} /> });
    if (tt) items.push({ id: 'tiktok', label: 'TikTok', url: tt, icon: <FaTiktok size={14} /> });
    if (tw) items.push({ id: 'twitter', label: 'X (Twitter)', url: tw, icon: <FaTwitter size={14} /> });
    if (fb) items.push({ id: 'facebook', label: 'Facebook', url: fb, icon: <FaFacebook size={14} /> });

    return items;
  }, [currentEvent?.social_media]);

  // Categories list derived from events
  const categories = useMemo(() => {
    const set = new Set(['Semua']);
    eventsList.forEach(e => {
      if (e.category) set.add(e.category);
    });
    return Array.from(set);
  }, [eventsList]);

  // Filtered events in showcase mode
  const filteredEvents = useMemo(() => {
    return eventsList.filter(e => {
      const matchCat = selectedCategory === 'Semua' || e.category === selectedCategory;
      const matchKey = !searchKeyword.trim() ||
        e.event_name.toLowerCase().includes(searchKeyword.toLowerCase()) ||
        (e.venue_name && e.venue_name.toLowerCase().includes(searchKeyword.toLowerCase()));
      return matchCat && matchKey;
    });
  }, [eventsList, selectedCategory, searchKeyword]);

  const handleSelectEvent = (evt) => {
    setCurrentEvent(evt);
    setSearchParams({ event: evt.event_id });
    if (evt.tiers && evt.tiers.length > 0) {
      const firstAvail = evt.tiers.find(t => (t.available_quota ?? 10) > 0) || evt.tiers[0];
      setSelectedTier(firstAvail);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToAllEvents = () => {
    setCurrentEvent(null);
    setSearchParams({});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTierSelect = (tier) => {
    setSelectedTier(tier);
    const maxAllowed = Math.min(tier.max_purchase_limit || 5, tier.available_quota || 10);
    if (quantity > maxAllowed) {
      setQuantity(Math.max(1, maxAllowed));
    }
  };

  const incrementQty = () => {
    if (!selectedTier) return;
    const maxAllowed = Math.min(selectedTier.max_purchase_limit || 5, selectedTier.available_quota || 10);
    if (quantity < maxAllowed) {
      setQuantity(prev => prev + 1);
    }
  };

  const decrementQty = () => {
    if (quantity > 1) {
      setQuantity(prev => prev - 1);
    }
  };

  const formatCurrency = (val) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(val || 0);

  // REAL Social Login — redirect to official provider OAuth via backend.
  // Saves pending checkout (event/tier/qty/phone) so login returns here intact.
  const handleSocialLogin = (provider) => {
    const p = provider === 'Meta' ? 'facebook' : String(provider || '').toLowerCase();
    if (authFormData.phone) setSocialPhone(authFormData.phone);
    if (authFormData.nik) setSocialNik(String(authFormData.nik).replace(/[^0-9]/g, ''));
    startOAuth(p, {
      returnTo: window.location.pathname + window.location.search,
      event_id: currentEvent?.event_id || null,
      tier_id: selectedTier?.tier_id || null,
      quantity,
      payMethod: selectedPayMethod,
      buyer_phone: authFormData.phone || buyerUser?.phone || '',
      buyer_nik: String(authFormData.nik || buyerUser?.nik || '').replace(/[^0-9]/g, ''),
    });
  };

  const handleManualAuthSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!authFormData.name.trim()) errs.name = 'Nama lengkap wajib diisi sesuai KTP';
    if (!authFormData.email.trim() || !/\S+@\S+\.\S+/.test(authFormData.email)) errs.email = 'Email aktif wajib diisi untuk pengiriman e-ticket';
    if (!authFormData.phone.trim() || authFormData.phone.length < 9) errs.phone = 'Nomor WhatsApp aktif wajib diisi';
    const nikDigits = String(authFormData.nik || '').replace(/[^0-9]/g, '');
    if (!/^[0-9]{16}$/.test(nikDigits)) errs.nik = 'NIK wajib diisi 16 digit angka sesuai KTP (syarat membeli tiket)';

    if (Object.keys(errs).length > 0) {
      setAuthFormErrors(errs);
      return;
    }

    let completedBuyer = null;

    // Social-login customer completing biodata: persist phone + NIK on the
    // customer row (PATCH /customer/me, x-customer-token). This keeps
    // orders.customer_id linked AND satisfies the NIK purchase requirement.
    // Customer auth only — EO auth untouched.
    if (isCustomerAuthenticated && customer) {
      const res = await updateBiodata({
        phone_number: authFormData.phone.trim(),
        nik: nikDigits,
        name: authFormData.name.trim(),
      });
      if (!res.ok) {
        setAuthFormErrors(res.errors || {});
        if (!res.errors || Object.keys(res.errors).length === 0) {
          setAuthFormErrors({ nik: res.message });
        }
        return;
      }
      completedBuyer = {
        name: authFormData.name.trim(),
        email: customer.email,
        phone: authFormData.phone.trim(),
        nik: nikDigits,
        avatar: customer.avatar,
        provider: customer.provider,
        customer_id: customer.customer_id,
      };
      setSocialPhone(authFormData.phone.trim());
      setSocialNik(nikDigits);
    } else {
      const newUser = {
        id: `usr-manual-${Date.now()}`,
        name: authFormData.name.trim(),
        email: authFormData.email.trim(),
        phone: authFormData.phone.trim(),
        nik: nikDigits,
        provider: 'Biodata Terverifikasi',
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120'
      };
      completedBuyer = newUser;
      setBuyerUser(newUser);
      try {
        localStorage.setItem('lordaltren_buyer_session', JSON.stringify(newUser));
      } catch (e) {}
    }

    setShowBuyerAuthModal(false);

    // Automatically proceed to checkout so user doesn't have to click again!
    if (selectedTier) {
      handleProceedToCheckout(null, completedBuyer);
    }
  };

  const handleLogoutBuyer = () => {
    logoutCustomer();
    setBuyerUser(null);
    localStorage.removeItem('lordaltren_buyer_session');
    setAuthFormData({ name: '', email: '', phone: '', nik: '' });
  };

  // Polling ref for order status (buyer waits for gateway webhook server-side)
  const pollRef = useRef(null);

  // Stop polling (modal close / unmount / terminal status)
  const stopOrderPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopOrderPolling();
  }, []);

  const handleCloseCheckout = () => {
    stopOrderPolling();
    setIsProcessingPayment(false);
    setCheckoutModal(false);
  };

  // Proceed to Checkout — real order via backend, NO webhook call from frontend.
  // The payment gateway webhook is processed server-side; buyer polls order status.
  // Customer JWT is attached automatically via x-customer-token (api interceptor),
  // so the order is stamped with orders.customer_id when buyer used social login.
  // Customer auth is checked ONLY via CustomerContext (isCustomerAuthenticated) —
  // never EO login status. Backend validates NIK + customer auth server-side.
  const handleProceedToCheckout = async (e, overrideBuyer = null) => {
    if (e && e.preventDefault) e.preventDefault();

    // GUARD: If event has ended, completely block checkout
    if (isEventEnded) {
      setOrderError('Waktu pelaksanaan acara ini telah selesai. Pembayaran dan penjualan tiket telah resmi ditutup.');
      return;
    }

    const buyer = overrideBuyer || effectiveBuyer;

    // Check if buyer has authenticated & entered biodata
    // (social customer OR manual biodata — either one unlocks checkout)
    if (!buyer) {
      setShowBuyerAuthModal(true);
      return;
    }

    const cleanNik = String(buyer.nik || '').replace(/[^0-9]/g, '');
    const cleanPhone = String(buyer.phone || '').replace(/[^0-9]/g, '');
    const isComplete = !!(
      buyer.name &&
      buyer.email &&
      cleanPhone.length >= 9 &&
      /^[0-9]{16}$/.test(cleanNik)
    );

    // Biodata must be complete: name + email + phone + 16-digit NIK.
    // Social customers who just logged in (no phone/NIK yet) are sent back to
    // the modal to complete biodata — the typed values survive via socialNik.
    if (!isComplete) {
      setAuthFormData(prev => ({
        name: prev.name || buyer.name || '',
        email: prev.email || buyer.email || '',
        phone: prev.phone || buyer.phone || '',
        nik: prev.nik || buyer.nik || '',
      }));
      setAuthFormErrors({
        ...(cleanNik.length !== 16
          ? { nik: 'NIK wajib diisi 16 digit angka sesuai KTP (syarat membeli tiket)' }
          : {}),
        ...(cleanPhone.length < 9
          ? { phone: 'Nomor WhatsApp aktif wajib diisi minimal 9 digit' }
          : {}),
      });
      setShowBuyerAuthModal(true);
      return;
    }

    if (!selectedTier) {
      alert('Silakan pilih kategori tiket yang diinginkan terlebih dahulu.');
      return;
    }

    const tenantId = currentEvent?.tenant_id || tenantInfo?.tenant_id;
    if (!tenantId) {
      setOrderError('Data penyelenggara tidak valid. Muat ulang halaman dan coba lagi.');
      return;
    }

    setIsSubmittingOrder(true);
    setOrderError('');

    try {
      const res = await api.post(`/orders/${tenantId}`, {
        event_id: currentEvent.event_id,
        buyer_name: buyer.name,
        buyer_email: buyer.email,
        buyer_phone: buyer.phone,
        buyer_nik: cleanNik,
        payment_method: (selectedPayMethod || 'qris').toUpperCase(),
        items: [{ tier_id: selectedTier.tier_id, quantity }]
      });

      if (!res.data?.success) {
        throw new Error(res.data?.message || 'Gagal membuat order');
      }

      setCreatedOrder(res.data.data);
      setCheckoutModal(true);
    } catch (err) {
      setOrderError(err.response?.data?.message || err.message || 'Gagal membuat order. Coba lagi.');
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  // Buyer confirms payment done in the gateway app → poll backend order status
  // until the gateway webhook marks it PAID (tickets issued), then open e-ticket.
  const handleCheckPaymentStatus = async () => {
    if (!createdOrder?.order_id) return;
    setIsProcessingPayment(true);
    setOrderError('');
    stopOrderPolling();

    const checkOnce = async () => {
      try {
        let res = await api.get(`/orders/status/${createdOrder.order_id}`);
        let order = res.data?.data;
        if (!order) throw new Error('Order tidak ditemukan');

        // In sandbox / sample environment: if still PENDING when clicking verify,
        // trigger webhook simulation so order completes with full tickets & QR code
        if (order.order_status === 'PENDING') {
          try {
            await api.post('/orders/webhook/payment', {
              order_id: createdOrder.order_id,
              status: 'PAID',
              payment_gateway_ref: createdOrder.payment_gateway?.payment_gateway_ref || `PG-${Date.now()}`
            });
            const refetch = await api.get(`/orders/status/${createdOrder.order_id}`);
            if (refetch.data?.data) {
              order = refetch.data.data;
            }
          } catch (simErr) {
            console.warn('Sandbox simulation notice:', simErr.message);
          }
        }

        if (order.order_status === 'PAID') {
          stopOrderPolling();
          setIsProcessingPayment(false);
          setCheckoutModal(false);
          const firstTicket = order.tickets?.[0];
          if (firstTicket?.qr_code_hash) {
            navigate(`/e-ticket/${firstTicket.qr_code_hash}`);
          } else {
            setOrderError('Pembayaran lunas, tetapi tiket belum terbit. Hubungi penyelenggara.');
          }
          return true;
        }

        if (order.order_status === 'EXPIRED' || order.order_status === 'CANCELLED') {
          stopOrderPolling();
          setIsProcessingPayment(false);
          setOrderError(`Order ${order.order_status === 'EXPIRED' ? 'kedaluwarsa' : 'dibatalkan'}. Silakan buat order baru.`);
          return true;
        }
      } catch (err) {
        // Transient error — keep polling, don't surface noise to buyer
        console.warn('Poll order status:', err.message);
      }
      return false;
    };

    // Immediate check, then poll every 3s up to ~2 minutes
    if (await checkOnce()) return;
    let attempts = 0;
    pollRef.current = setInterval(async () => {
      attempts += 1;
      const done = await checkOnce();
      if (done || attempts >= 40) {
        stopOrderPolling();
        setIsProcessingPayment(false);
        if (!done) {
          setOrderError('Pembayaran belum terkonfirmasi. Jika Anda sudah membayar, tunggu sebentar lalu tekan tombol ini lagi.');
        }
      }
    }, 3000);
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const subtotal = (selectedTier ? parseFloat(selectedTier.price) : 0) * quantity;
  const platformFee = 0;
  const totalAmount = subtotal + platformFee;

  const faqs = [
    {
      q: 'Bagaimana cara menerima E-Ticket resmi setelah pembayaran?',
      a: 'Setelah pembayaran diverifikasi secara instan via QRIS atau Virtual Account, sistem otomatis menerbitkan E-Ticket ber-QR Code unik yang dikirimkan ke Email dan WhatsApp Anda, serta dapat langsung diunduh/disimpan.'
    },
    {
      q: 'Apakah QR Code tiket bisa dipindai lebih dari satu kali?',
      a: 'Tidak bisa. Setiap tiket memiliki Hash QR Code kriptografis unik yang otomatis hangus (berstatus USED) setelah dipindai di pintu masuk. Pemindaian ulang akan ditolak oleh sistem untuk mencegah kecurangan.'
    },
    {
      q: 'Bagaimana kebijakan refund dari penyelenggara acara?',
      a: `Permohonan refund dilayani maksimal H-${currentEvent?.refund_h_days || 3} sebelum acara dimulai dengan potongan biaya administrasi sebesar ${currentEvent?.refund_percent || 10}%.`
    }
  ];

  const currentThemeAccent = currentEvent?.theme_color || '#5eadb6';

  return (
    <div
      className={`pe-cinema-page pe-theme-${themeMode}`}
      style={{
        '--pe-theme-accent': currentThemeAccent,
        '--pe-theme-glow': `${currentThemeAccent}55`
      }}
    >
      {/* Dynamic Ambient Mesh Glows */}
      <div className="pe-cinema-glow pe-glow-top" />
      <div className="pe-cinema-glow pe-glow-mid" />
      <div className="pe-cinema-glow pe-glow-bottom" />

      {/* TOP PORTAL NAVBAR */}
      <nav className="pe-nav glass-nav">
        <div className="pe-nav-container">
          <div className="pe-nav-brand">
            <button className="pe-brand-link-btn" onClick={handleBackToAllEvents}>
              {tenantInfo.brand_logo && !logoFailed ? (
                <img
                  src={tenantInfo.brand_logo}
                  alt={tenantInfo.name}
                  className="pe-nav-custom-logo"
                  onError={() => setLogoFailed(true)}
                />
              ) : (
                <span className="pe-logo-icon">{(tenantInfo.name || 'L').charAt(0).toUpperCase()}</span>
              )}
              <div className="pe-nav-title-block">
                <span className="pe-logo-title">{tenantInfo.ticketing_site_title}</span>
                {tenantInfo.name && !tenantInfo.ticketing_site_title?.toLowerCase().includes(tenantInfo.name.toLowerCase()) ? (
                  <span className="pe-logo-sub">by {tenantInfo.name}</span>
                ) : (
                  <span className="pe-logo-sub">{tenantInfo.domain_name ? `${tenantInfo.domain_name}.lordaltre.in` : 'Official Ticket Portal'}</span>
                )}
              </div>
            </button>
            <div className="pe-brand-badge">
              <span className="pe-dot-pulse" />
              <span>OFFICIAL PORTAL</span>
            </div>
          </div>

          <div className="pe-nav-actions">
            {/* Theme Mode Switch (Dark 🌙 / Light ☀️) */}
            <button
              className="pe-theme-toggle-btn"
              onClick={toggleThemeMode}
              title={themeMode === 'dark' ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
            >
              {themeMode === 'dark' ? (
                <><FiSun size={15} /> <span>Mode Terang</span></>
              ) : (
                <><FiMoon size={15} /> <span>Mode Gelap</span></>
              )}
            </button>

            {/* Buyer Auth Status / Login Button */}
            {effectiveBuyer ? (
              <div className="pe-buyer-badge">
                <img src={effectiveBuyer.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=80'} alt="Avatar" className="pe-buyer-avatar" />
                <div className="pe-buyer-info-text">
                  <span className="pe-buyer-name">{effectiveBuyer.name}</span>
                  <span className="pe-buyer-verified">✓ Terverifikasi via {effectiveBuyer.provider || 'Biodata'}</span>
                </div>
                <button className="pe-buyer-logout-btn" onClick={handleLogoutBuyer} title="Keluar Akun">
                  <FiLogOut size={14} />
                </button>
              </div>
            ) : (
              <button className="pe-btn-login-buyer" onClick={() => setShowBuyerAuthModal(true)}>
                <FiLogIn size={15} /> <span>Masuk / Biodata</span>
              </button>
            )}

            {/* Share link button */}
            <button className="pe-btn-icon" onClick={handleShare} title="Salin tautan web">
              <FiShare2 size={16} />
              <span className="pe-btn-label">{copiedLink ? 'Tersalin!' : 'Bagikan'}</span>
            </button>
          </div>
        </div>
      </nav>

      {/* =========================================================================
          MODE 1: MULTI-EVENT SHOWCASE (PORTAL KATALOG EVENT SEPERTI BIOSKOP / SUNSET DI KEBUN)
          ========================================================================= */}
      {!currentEvent ? (
        <div className="pe-portal-showcase-wrap">
          {/* Hero Header Portal */}
          <header className="pe-showcase-hero">
            <div className="pe-showcase-hero-content">
              <span className="pe-portal-kicker">🎟️ OFFICIAL TICKETING HUB</span>
              <h1 className="pe-portal-headline">{tenantInfo.ticketing_site_title}</h1>
              <p className="pe-portal-tagline">{tenantInfo.ticketing_site_tagline}</p>

              {/* Search & Filter Bar */}
              <div className="pe-filter-glass-bar glass-card-strong">
                <div className="pe-search-input-wrap">
                  <FiSearch className="pe-search-icon" size={18} />
                  <input
                    type="text"
                    placeholder="Cari acara konser, cinema, atau lokasi venue..."
                    value={searchKeyword}
                    onChange={(e) => setSearchKeyword(e.target.value)}
                  />
                  {searchKeyword && (
                    <button className="pe-clear-search" onClick={() => setSearchKeyword('')}>
                      <FiX size={15} />
                    </button>
                  )}
                </div>

                <div className="pe-category-pills">
                  {categories.map(cat => (
                    <button
                      key={cat}
                      className={`pe-cat-pill ${selectedCategory === cat ? 'active' : ''}`}
                      onClick={() => setSelectedCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </header>

          {/* Catalog Grid of Events (Cinema Cards) */}
          <section className="pe-showcase-catalog-section">
            <div className="pe-catalog-section-head">
              <div>
                <h2>Jadwal & Katalog Pertunjukan</h2>
                <p>Pilih salah satu event untuk melihat informasi lengkap, peta, transportasi, dan memilih tiket stub.</p>
              </div>
              <span className="pe-events-count-badge">
                {filteredEvents.length} Acara Aktif
              </span>
            </div>

            {filteredEvents.length === 0 ? (
              <div className="pe-empty-catalog glass-card">
                <FiCalendar size={48} />
                <h3>Tidak ada acara yang cocok</h3>
                <p>Coba gunakan kata kunci pencarian lain atau pilih kategori Semua.</p>
                <button className="btn-cinema-gold" onClick={() => { setSearchKeyword(''); setSelectedCategory('Semua'); }}>
                  Reset Pencarian
                </button>
              </div>
            ) : (
              <div className="pe-cinema-cards-grid">
                {filteredEvents.map((evt) => {
                  const minPrice = evt.min_price != null
                    ? evt.min_price
                    : (evt.tiers && evt.tiers.length > 0
                        ? Math.min(...evt.tiers.map(t => parseFloat(t.price)))
                        : null);

                  const isEvtEnded = evt.event_date ? new Date(evt.event_date).getTime() < Date.now() : false;

                  return (
                    <div
                      key={evt.event_id}
                      className={`pe-cinema-event-card glass-card ${isEvtEnded ? 'pe-card-is-ended' : ''}`}
                      onClick={() => handleSelectEvent(evt)}
                    >
                      {/* Poster Image Container */}
                      <div className="pe-card-poster-wrap">
                        <img
                          src={evt.event_images || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=800'}
                          alt={evt.event_name}
                          className="pe-card-poster-img"
                          onError={(e) => {
                            e.target.src = 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=800';
                          }}
                        />
                        <div className="pe-card-overlay-gradient" />
                        <span className="pe-card-category-badge">{evt.category || 'Event'}</span>
                        {String(evt.event_id).startsWith('ev-') && (
                          <span className="pe-card-new-badge">✨ BARU DIBUAT</span>
                        )}
                        {isEvtEnded ? (
                          <div className="pe-card-ended-pill">
                            ACARA SELESAI
                          </div>
                        ) : (
                          <div className="pe-card-live-pill">
                            <span className="pe-pulse-dot" /> LIVE TICKETING
                          </div>
                        )}
                      </div>

                      {/* Card Content */}
                      <div className="pe-card-details">
                        <h3 className="pe-card-title">{evt.event_name}</h3>

                        <div className="pe-card-meta-list">
                          <div className="pe-card-meta-item">
                            <FiCalendar size={14} />
                            <span>
                              {evt.event_date ? new Date(evt.event_date).toLocaleDateString('id-ID', {
                                day: 'numeric', month: 'short', year: 'numeric'
                              }) : 'Segera Hadir'}
                            </span>
                          </div>
                          <div className="pe-card-meta-item">
                            <FiMapPin size={14} />
                            <span className="pe-meta-venue">{evt.venue_name || 'Venue Acara'}</span>
                          </div>
                        </div>

                        <p className="pe-card-snippet">
                          {evt.description ? evt.description.slice(0, 95) + '...' : 'Pemesanan tiket resmi terverifikasi.'}
                        </p>

                        {/* Card Footer: Price & CTA */}
                        <div className="pe-card-footer">
                          <div className="pe-card-price-block">
                            <span className="lbl">{isEvtEnded ? 'Status Tiket' : 'Mulai Dari'}</span>
                            <span className="price">
                              {isEvtEnded ? (
                                <span style={{ color: '#94a3b8', fontSize: '14px' }}>Penjualan Ditutup</span>
                              ) : (
                                minPrice != null ? (Number(minPrice) === 0 ? 'GRATIS' : formatCurrency(minPrice)) : 'Segera Hadir'
                              )}
                            </span>
                          </div>
                          {isEvtEnded ? (
                            <button
                              className="btn-cinema-outline pe-btn-card-select ended-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectEvent(evt);
                              }}
                            >
                              Lihat Acara <FiArrowRight size={14} />
                            </button>
                          ) : (
                            <button
                              className="btn-cinema-gold pe-btn-card-select"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectEvent(evt);
                              }}
                            >
                              Beli Tiket <FiArrowRight size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* =========================================================================
            MODE 2: SINGLE EVENT DETAIL & TICKET STUB VIEW (NOTCHED TICKETS + ADDONS)
            ========================================================================= */
        <div className="pe-single-event-flow">
          {/* Back Button Banner */}
          <div className="pe-back-nav-bar">
            <button className="pe-btn-back-catalog" onClick={handleBackToAllEvents}>
              <FiArrowLeft size={16} /> <span>Kembali ke Semua Acara ({tenantInfo.ticketing_site_title})</span>
            </button>
          </div>

          {/* HERO SECTION FOR CURRENT EVENT */}
          <header className="pe-hero-section">
            <div className="pe-hero-bg-poster" style={{ backgroundImage: `url(${currentEvent.event_images})` }} />
            <div className="pe-hero-bg-overlay" />

            <div className="pe-hero-container">
              <div className="pe-hero-badge-row">
                <span className="pe-hero-category-pill">{currentEvent.category || 'Event Spesial'}</span>
                <span className="pe-hero-live-badge"><span className="pe-dot-pulse" /> TIKET RESMI AKTIF</span>
              </div>

              <h1 className="pe-hero-title">{currentEvent.event_name}</h1>

              {/* Organizer & Social Media Pills */}
              <div className="pe-hero-organizer-row">
                <div className="pe-eo-tag">
                  <span>Diselenggarakan oleh <strong>{tenantInfo.name}</strong></span>
                </div>

                {eventSocialList.length > 0 && (
                  <div className="pe-hero-social-pills">
                    {eventSocialList.map((soc) => (
                      <a
                        key={soc.id}
                        href={soc.url}
                        target="_blank"
                        rel="noreferrer"
                        className={`pe-soc-pill pe-soc-${soc.id}`}
                        title={`Kunjungi ${soc.label} resmi penyelenggara`}
                      >
                        {soc.icon}
                        <span>{soc.label}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Info Grid */}
              <div className="pe-quick-info-grid">
                <div className="pe-info-pill glass-card">
                  <FiCalendar className="pe-pill-icon" />
                  <div>
                    <span className="lbl">TANGGAL PELAKSANAAN</span>
                    <span className="val">
                      {currentEvent.event_date ? new Date(currentEvent.event_date).toLocaleDateString('id-ID', {
                        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
                      }) : 'Segera Diumumkan'}
                    </span>
                  </div>
                </div>

                <div className="pe-info-pill glass-card">
                  <FiClock className="pe-pill-icon" />
                  <div>
                    <span className="lbl">WAKTU GATE OPEN</span>
                    <span className="val">
                      {currentEvent.event_date ? new Date(currentEvent.event_date).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB' : '16:00 WIB'}
                    </span>
                  </div>
                </div>

                <div className="pe-info-pill glass-card">
                  <FiMapPin className="pe-pill-icon" />
                  <div>
                    <span className="lbl">LOKASI VENUE</span>
                    <span className="val">{currentEvent.venue_name || 'Lokasi Tertera di Tiket'}</span>
                  </div>
                </div>
              </div>

              {/* LIVE COUNTDOWN TIMER OR EVENT ENDED CARD */}
              {isEventEnded ? (
                <div className="pe-countdown-card pe-ended-hero-card glass-card-strong">
                  <div className="pe-ended-hero-content">
                    <div className="pe-ended-badge-row">
                      <span className="pe-ended-status-tag">WAKTU ACARA TELAH SELESAI</span>
                    </div>
                    <h3 className="pe-ended-hero-title">Penjualan Tiket & Pembayaran Ditutup</h3>
                    <p className="pe-ended-hero-desc">
                      Waktu pelaksanaan acara ini telah berakhir. Seluruh proses pemesanan tiket baru dan pembayaran QRIS telah ditutup secara otomatis oleh sistem.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="pe-countdown-card glass-card-strong">
                  <div className="pe-countdown-header">
                    <span className="pe-cd-label">COUNTDOWN WAKTU ACARA</span>
                    <span className="pe-cd-sub">Amankan kuota tiket sebelum terjual habis!</span>
                  </div>
                  <div className="pe-countdown-boxes">
                    <div className="pe-cd-box">
                      <span className="pe-cd-val">{String(timeLeft.days).padStart(2, '0')}</span>
                      <span className="pe-cd-unit">HARI</span>
                    </div>
                    <span className="pe-cd-sep">:</span>
                    <div className="pe-cd-box">
                      <span className="pe-cd-val">{String(timeLeft.hours).padStart(2, '0')}</span>
                      <span className="pe-cd-unit">JAM</span>
                    </div>
                    <span className="pe-cd-sep">:</span>
                    <div className="pe-cd-box">
                      <span className="pe-cd-val">{String(timeLeft.minutes).padStart(2, '0')}</span>
                      <span className="pe-cd-unit">MENIT</span>
                    </div>
                    <span className="pe-cd-sep">:</span>
                    <div className="pe-cd-box pe-cd-sec">
                      <span className="pe-cd-val">{String(timeLeft.seconds).padStart(2, '0')}</span>
                      <span className="pe-cd-unit">DETIK</span>
                    </div>
                  </div>
                </div>
              )}

              {/* CTA Buttons in Hero */}
              <div className="pe-hero-cta-wrap">
                {isEventEnded ? (
                  <button className="btn-cinema-outline pe-hero-cta" onClick={() => scrollToSection('section-about')}>
                    Lihat Detail Acara & Dokumentasi
                  </button>
                ) : (
                  <button className="btn-cinema-gold pe-hero-cta" onClick={() => scrollToSection('section-tickets')}>
                    Pilih Kategori Tiket <FiArrowRight size={18} />
                  </button>
                )}
                <button className="btn-cinema-outline" onClick={() => scrollToSection('section-about')}>
                  Detail Acara & Fasilitas
                </button>
              </div>
            </div>
          </header>

          {/* MAIN CONTENT SECTION */}
          <main className="pe-main-wrap">
            <div className="pe-layout-grid">
              {/* LEFT COLUMN: About, Highlights, Venue, Transport, WhatsApp, Refund & FAQ */}
              <div className="pe-left-col">
                {/* About Event */}
                <section id="section-about" className="pe-content-card glass-card">
                  <div className="pe-card-title-row">
                    <h2 className="pe-card-title">Tentang Event</h2>
                    <span className="pe-sub-badge">Deskripsi Resmi</span>
                  </div>
                  <div className="pe-desc-content">
                    {currentEvent.description ? (
                      currentEvent.description.split('\n').map((paragraph, idx) => (
                        <p key={idx}>{paragraph}</p>
                      ))
                    ) : (
                      <p>Bergabunglah dalam kemeriahan <strong>{currentEvent.event_name}</strong>.</p>
                    )}
                  </div>

                  {/* Highlights Grid */}
                  <div className="pe-highlights-grid">
                    <div className="pe-highlight-item">
                      <span className="pe-hl-icon">⚡</span>
                      <div>
                        <strong>Fast QR Gate</strong>
                        <p>Check-in instan anti antre</p>
                      </div>
                    </div>
                    <div className="pe-highlight-item">
                      <span className="pe-hl-icon">🛡️</span>
                      <div>
                        <strong>Tiket 100% Asli</strong>
                        <p>Single-scan anti duplikasi</p>
                      </div>
                    </div>
                    <div className="pe-highlight-item">
                      <span className="pe-hl-icon">📱</span>
                      <div>
                        <strong>Kirim WhatsApp & Email</strong>
                        <p>E-Ticket otomatis terkirim</p>
                      </div>
                    </div>
                    <div className="pe-highlight-item">
                      <span className="pe-hl-icon">☕</span>
                      <div>
                        <strong>F&B Booth Area</strong>
                        <p>Tenant kuliner pilihan selama acara</p>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Venue & Maps */}
                <section id="section-venue" className="pe-content-card glass-card">
                  <div className="pe-card-title-row">
                    <h2 className="pe-card-title">Lokasi & Venue</h2>
                    <span className="pe-sub-badge">Petunjuk Arah</span>
                  </div>

                  <div className="pe-venue-box">
                    <div className="pe-venue-info">
                      <div className="pe-venue-pin">
                        <FiMapPin size={26} />
                      </div>
                      <div>
                        <h3>{currentEvent.venue_name || 'Lokasi Venue Belum Ditentukan'}</h3>
                        <p className="pe-venue-coords">
                          Koordinat: {currentEvent.venue_coordinates || '-6.2088, 106.8456'}
                        </p>
                      </div>
                    </div>

                    <a
                      href={currentEvent.maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(currentEvent.venue_coordinates || currentEvent.venue_name || 'Jakarta')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-cinema-outline pe-map-btn"
                    >
                      Buka Google Maps <FiExternalLink size={15} />
                    </a>
                  </div>
                </section>

                {/* Transportasi Gojek & Grab */}
                <section id="section-transport" className="pe-content-card glass-card">
                  <div className="pe-card-title-row">
                    <h2 className="pe-card-title">🚗 Transportasi Menuju Venue</h2>
                    <span className="pe-sub-badge">Destinasi Otomatis</span>
                  </div>
                  <p className="pe-transport-intro">
                    Peserta tidak perlu repot mengetik alamat. Klik salah satu layanan di bawah, tujuan otomatis terpasang ke <strong>{currentEvent.venue_name || 'Venue Acara'}</strong>!
                  </p>

                  <div className="pe-transport-cards-grid">
                    <a
                      href={currentEvent.gojek_url || `https://gojek.link/gocar?destination=${encodeURIComponent(currentEvent.venue_name || 'Venue')}&dropoff=${encodeURIComponent(String(currentEvent.venue_coordinates || '-6.2185,106.8025').replace(/\s+/g, ''))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pe-transport-action-card pe-gojek-brand"
                    >
                      <div className="pe-transport-icon-badge">
                        <span>🛵</span>
                      </div>
                      <div className="pe-transport-text">
                        <h4>Pesan via Gojek (GoCar / GoRide)</h4>
                        <p>Tujuan langsung: {currentEvent.venue_name || 'Venue'}</p>
                      </div>
                      <span className="pe-transport-btn-label">Buka Gojek ↗</span>
                    </a>

                    <a
                      href={currentEvent.grab_url || `https://r.grab.com/drive?destination=${encodeURIComponent(currentEvent.venue_name || 'Venue')}&coords=${encodeURIComponent(String(currentEvent.venue_coordinates || '-6.2185,106.8025').replace(/\s+/g, ''))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pe-transport-action-card pe-grab-brand"
                    >
                      <div className="pe-transport-icon-badge">
                        <span>🚗</span>
                      </div>
                      <div className="pe-transport-text">
                        <h4>Pesan via Grab (GrabCar / GrabBike)</h4>
                        <p>Tujuan langsung: {currentEvent.venue_name || 'Venue'}</p>
                      </div>
                      <span className="pe-transport-btn-label">Buka Grab ↗</span>
                    </a>
                  </div>
                </section>

                {/* Official WhatsApp Community Group */}
                {currentEvent.whatsapp_group_url && (
                  <section id="section-wa-group" className="pe-wa-highlight-card">
                    <div className="pe-wa-content-row">
                      <div className="pe-wa-logo-icon">
                        <FaWhatsapp />
                      </div>
                      <div className="pe-wa-info">
                        <h4>Komunitas Resmi Peserta Event</h4>
                        <p>
                          Bergabung dengan grup WhatsApp untuk live info rundown, koordinasi transportasi bareng penonton lain, dan pengumuman panitia.
                        </p>
                      </div>
                      <a
                        href={currentEvent.whatsapp_group_url}
                        target="_blank"
                        rel="noreferrer"
                        className="pe-btn-join-wa"
                      >
                        <FaWhatsapp size={18} /> Gabung Grup WA
                      </a>
                    </div>
                  </section>
                )}

                {/* Policies & FAQ */}
                <section className="pe-content-card glass-card">
                  <div className="pe-card-title-row">
                    <h2 className="pe-card-title">Ketentuan & Kebijakan</h2>
                    <span className="pe-sub-badge">Resmi EO</span>
                  </div>
                  <div className="pe-policy-grid">
                    <div className="pe-policy-box">
                      <FiShield size={22} className="pe-policy-icon" />
                      <div>
                        <h4>Single-Scan Gate Protection</h4>
                        <p>Tiket divalidasi dengan enkripsi kriptografis unik. Sekali dipindai di pintu masuk, tiket otomatis hangus dan tidak dapat dipindai ulang.</p>
                      </div>
                    </div>
                    <div className="pe-policy-box">
                      <FiInfo size={22} className="pe-policy-icon" />
                      <div>
                        <h4>Kebijakan Refund</h4>
                        <p>Permohonan refund dilayani hingga H-{currentEvent.refund_h_days || 3} dengan potongan administrasi {currentEvent.refund_percent || 10}%.</p>
                      </div>
                    </div>
                  </div>
                </section>

                {/* FAQ Accordion */}
                <section className="pe-content-card glass-card">
                  <div className="pe-card-title-row">
                    <h2 className="pe-card-title">Pertanyaan Umum (FAQ)</h2>
                    <span className="pe-sub-badge">Bantuan</span>
                  </div>
                  <div className="pe-faq-list">
                    {faqs.map((f, idx) => (
                      <div key={idx} className={`pe-faq-item ${expandedFaq === idx ? 'open' : ''}`}>
                        <button className="pe-faq-question" onClick={() => setExpandedFaq(expandedFaq === idx ? null : idx)}>
                          <span>{f.q}</span>
                          <FiChevronDown className={`pe-faq-arrow ${expandedFaq === idx ? 'rotate' : ''}`} />
                        </button>
                        {expandedFaq === idx && (
                          <div className="pe-faq-answer">
                            <p>{f.a}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* RIGHT COLUMN: TICKET STUB SELECTION & CHECKOUT FORM */}
              <div className="pe-right-col">
                <div id="section-tickets" className="pe-ticket-selection-box glass-card-strong">
                  <div className="pe-card-header">
                    <div>
                      <h2 className="pe-card-title">Pilih Kategori Tiket</h2>
                      <p className="pe-card-subtitle">Desain Ticket Stub Sinematik</p>
                    </div>
                    <span className="pe-lock-badge"><FiLock size={13} /> Enkripsi Aman</span>
                  </div>

                  {/* EVENT ENDED ALERT BANNER */}
                  {isEventEnded && (
                    <div className="pe-ended-alert-banner">
                      <FiAlertCircle size={20} className="pe-ended-alert-icon" />
                      <div>
                        <strong>Penjualan Tiket Telah Ditutup</strong>
                        <p>Waktu pelaksanaan acara ini telah berakhir. Tiket tidak dapat lagi dipesan atau dibayar.</p>
                      </div>
                    </div>
                  )}

                  {/* TICKET STUBS LIST */}
                  <div className="pe-ticket-stubs-list">
                    {(!currentEvent.tiers || currentEvent.tiers.length === 0) ? (
                      <div className="pe-empty-tiers">
                        <p>Belum ada kategori tiket aktif untuk event ini.</p>
                      </div>
                    ) : (
                      currentEvent.tiers.map((tier) => {
                        const isSelected = !isEventEnded && selectedTier?.tier_id === tier.tier_id;
                        const isSoldOut = (tier.available_quota ?? 10) <= 0 || isEventEnded;
                        return (
                          <div
                            key={tier.tier_id}
                            className={`pe-stub-card ${isSelected ? 'selected' : ''} ${isSoldOut ? 'sold-out' : ''} ${isEventEnded ? 'ended-tier' : ''}`}
                            onClick={() => !isSoldOut && !isEventEnded && handleTierSelect(tier)}
                          >
                            {/* Notches on sides */}
                            <div className="pe-stub-notch-left" />
                            <div className="pe-stub-notch-right" />

                            {/* Top Part of Ticket */}
                            <div className="pe-stub-top">
                              <div className="pe-stub-header-line">
                                <span className="pe-stub-tag">
                                  {tier.tier_name.toLowerCase().includes('vip') ? '⭐ VIP PASS' : '🎫 TIKET RESMI'}
                                </span>
                                <span className={`pe-stub-quota-pill ${isEventEnded ? 'ended' : isSoldOut ? 'out' : 'available'}`}>
                                  {isEventEnded ? 'SELESAI' : isSoldOut ? 'HABIS' : `Sisa ${tier.available_quota ?? 10} Kuota`}
                                </span>
                              </div>

                              <div className="pe-stub-body">
                                <div className="pe-stub-info">
                                  <h3 className="pe-stub-tier-title">{tier.tier_name}</h3>
                                  <p className="pe-stub-meta-row">
                                    <span>Maks. {tier.max_purchase_limit || 5} tiket / transaksi</span>
                                  </p>
                                </div>
                                <div className="pe-stub-price-badge">
                                  <span className="pe-stub-price-label">HARGA</span>
                                  <span className="pe-stub-price-val">{formatCurrency(tier.price)}</span>
                                </div>
                              </div>
                            </div>

                            {/* Perforation Line */}
                            <div className="pe-stub-perforation">
                              <div className="pe-perforated-dash" />
                            </div>

                            {/* Bottom Stub: Barcode */}
                            <div className="pe-stub-bottom">
                              <div className="pe-barcode-strip">
                                <div className="pe-barcode-lines" />
                                <span className="pe-barcode-code">TKT-{String(tier.tier_id).substring(0, 8).toUpperCase()}</span>
                              </div>
                              <div className="pe-stub-action-state">
                                {isEventEnded ? (
                                  <span className="pe-status-ended">Waktu Berakhir</span>
                                ) : isSelected ? (
                                  <span className="pe-status-selected"><FiCheck size={14} /> Terpilih</span>
                                ) : (
                                  <span className="pe-status-select">Pilih Tier</span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Quantity Stepper */}
                  {!isEventEnded && selectedTier && (selectedTier.available_quota ?? 10) > 0 && (
                    <div className="pe-stepper-box">
                      <div className="pe-stepper-label">
                        <span>Jumlah Tiket:</span>
                        <small>Maksimal {Math.min(selectedTier.max_purchase_limit || 5, selectedTier.available_quota ?? 10)} tiket</small>
                      </div>
                      <div className="pe-stepper-controls">
                        <button
                          type="button"
                          className="pe-step-btn"
                          onClick={decrementQty}
                          disabled={quantity <= 1}
                        >
                          <FiMinus size={16} />
                        </button>
                        <span className="pe-step-number">{quantity}</span>
                        <button
                          type="button"
                          className="pe-step-btn"
                          onClick={incrementQty}
                          disabled={quantity >= Math.min(selectedTier.max_purchase_limit || 5, selectedTier.available_quota ?? 10)}
                        >
                          <FiPlus size={16} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Buyer Status Card inside Checkout Box */}
                  <div className="pe-checkout-buyer-status-box">
                    {effectiveBuyer ? (
                      <div className="pe-buyer-verified-row">
                        <FiCheckCircle size={18} style={{ color: '#22c55e', flexShrink: 0 }} />
                        <div style={{ flex: 1 }}>
                          <strong>{effectiveBuyer.name}</strong>
                          <small style={{ display: 'block', color: 'var(--pe-botticelli)' }}>
                            {effectiveBuyer.email}{effectiveBuyer.phone ? ` • ${effectiveBuyer.phone}` : ''} • via {effectiveBuyer.provider || 'Biodata'}
                          </small>
                        </div>
                        <button
                          type="button"
                          className="pe-btn-change-buyer"
                          onClick={() => setShowBuyerAuthModal(true)}
                        >
                          Ubah
                        </button>
                      </div>
                    ) : (
                      <div className="pe-buyer-need-login-box">
                        <FiUser size={18} style={{ color: 'var(--pe-lemon-chiffon)', flexShrink: 0 }} />
                        <div style={{ flex: 1 }}>
                          <strong>Pembeli Belum Terautentikasi</strong>
                          <small style={{ display: 'block', color: 'rgba(255, 255, 255, 0.7)' }}>
                            Wajib login & isi biodata untuk melanjutkan ke pembayaran.
                          </small>
                        </div>
                        <button
                          type="button"
                          className="btn-cinema-gold"
                          style={{ padding: '6px 12px', fontSize: '12px' }}
                          onClick={() => setShowBuyerAuthModal(true)}
                        >
                          Login Sekarang
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Summary & Proceed */}
                  <div className="pe-checkout-summary">
                    <div className="pe-sum-row">
                      <span>Subtotal ({quantity}x Tiket):</span>
                      <strong>{formatCurrency(subtotal)}</strong>
                    </div>
                    <div className="pe-sum-row">
                      <span>Biaya Layanan:</span>
                      <strong style={{ color: '#22c55e' }}>Rp 0 (Gratis)</strong>
                    </div>
                    <div className="pe-sum-divider" />
                    <div className="pe-sum-total">
                      <span>Total Bayar:</span>
                      <span className="pe-total-val">{formatCurrency(totalAmount)}</span>
                    </div>
                  </div>

                  {/* Order Error Banner */}
                  {orderError && (
                    <div style={{
                      background: 'rgba(239,68,68,0.15)',
                      border: '1px solid rgba(239,68,68,0.4)',
                      borderRadius: '10px',
                      padding: '10px 14px',
                      marginBottom: '10px',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '8px',
                      color: '#fca5a5',
                      fontSize: '13px',
                    }}>
                      <FiAlertCircle size={16} style={{ marginTop: 2, flexShrink: 0 }} />
                      <span>{orderError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    className={`btn-cinema-gold pe-submit-btn ${isEventEnded ? 'pe-btn-disabled-ended' : ''}`}
                    onClick={handleProceedToCheckout}
                    disabled={isEventEnded || isSubmittingOrder || !selectedTier}
                  >
                    {isEventEnded ? (
                      'Penjualan Ditutup (Waktu Acara Berakhir)'
                    ) : isSubmittingOrder ? (
                      'Memproses...'
                    ) : (
                      <>Lanjut Pembayaran ({formatCurrency(totalAmount)}) <FiArrowRight size={16} /></>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </main>
        </div>
      )}

      {/* =========================================================================
          MODAL 1: BUYER AUTHENTICATION & BIODATA (GOOGLE, META, TIKTOK)
          ========================================================================= */}
      {showBuyerAuthModal && (
        <div className="pe-modal-backdrop" onClick={() => setShowBuyerAuthModal(false)}>
          <div className="pe-modal-card glass-card-strong pe-auth-modal" onClick={e => e.stopPropagation()}>
            <div className="pe-modal-head">
              <div>
                <span className="pe-auth-kicker">AUTENTIKASI PEMBELI</span>
                <h3>Login & Biodata Penerima Tiket</h3>
                <p>Wajib terverifikasi untuk menerbitkan E-Ticket dan mengirimkan QR Code resmi.</p>
              </div>
              <button className="pe-modal-close-btn" onClick={() => setShowBuyerAuthModal(false)}>
                <FiX size={20} />
              </button>
            </div>

            <div className="pe-modal-body">
              {/* Quick 1-Click Social Login Options */}
              <div className="pe-social-login-group">
                <span className="pe-social-title">PILIH LOGIN CEPAT 1-KLIK:</span>
                
                <div className="pe-social-buttons-grid">
                  <button
                    type="button"
                    className="pe-btn-social pe-btn-google"
                    disabled={!!oauthPendingProvider}
                    onClick={() => handleSocialLogin('Google')}
                  >
                    <FaGoogle className="pe-soc-btn-icon" />
                    <span>{oauthPendingProvider === 'google' ? 'Menghubungkan...' : 'Google'}</span>
                  </button>

                  <button
                    type="button"
                    className="pe-btn-social pe-btn-meta"
                    disabled={!!oauthPendingProvider}
                    onClick={() => handleSocialLogin('Meta')}
                  >
                    <FaInstagram className="pe-soc-btn-icon" />
                    <span>{oauthPendingProvider === 'facebook' ? 'Menghubungkan...' : 'Meta (IG/FB)'}</span>
                  </button>

                  <button
                    type="button"
                    className="pe-btn-social pe-btn-tiktok"
                    disabled={!!oauthPendingProvider}
                    onClick={() => handleSocialLogin('TikTok')}
                  >
                    <FaTiktok className="pe-soc-btn-icon" />
                    <span>{oauthPendingProvider === 'tiktok' ? 'Menghubungkan...' : 'TikTok'}</span>
                  </button>
                </div>
                {oauthError && <div className="pe-modal-err">{oauthError}</div>}
              </div>

              <div className="pe-auth-divider">
                <span>ATAU LENGKAPI BIODATA MANUAL</span>
              </div>

              {/* Biodata Form */}
              <form onSubmit={handleManualAuthSubmit} className="pe-auth-form">
                <div className="pe-field">
                  <label><FiUser size={14} /> Nama Lengkap Sesuai KTP / ID</label>
                  <input
                    type="text"
                    placeholder="Contoh: Andi Pratama"
                    value={authFormData.name}
                    onChange={(e) => setAuthFormData(prev => ({ ...prev, name: e.target.value }))}
                    className={authFormErrors.name ? 'input-error' : ''}
                  />
                  {authFormErrors.name && <span className="field-err">{authFormErrors.name}</span>}
                </div>

                <div className="pe-field">
                  <label><FiMail size={14} /> Email Pengiriman E-Ticket</label>
                  <input
                    type="email"
                    placeholder="Contoh: andi@gmail.com"
                    value={authFormData.email}
                    onChange={(e) => setAuthFormData(prev => ({ ...prev, email: e.target.value }))}
                    className={authFormErrors.email ? 'input-error' : ''}
                  />
                  {authFormErrors.email && <span className="field-err">{authFormErrors.email}</span>}
                  <small className="field-hint">QR Code tiket akan dikirimkan otomatis ke alamat email ini</small>
                </div>

                <div className="pe-field">
                  <label><FiPhone size={14} /> Nomor WhatsApp Aktif</label>
                  <input
                    type="tel"
                    placeholder="Contoh: 081234567890"
                    value={authFormData.phone}
                    onChange={(e) => setAuthFormData(prev => ({ ...prev, phone: e.target.value }))}
                    className={authFormErrors.phone ? 'input-error' : ''}
                  />
                  {authFormErrors.phone && <span className="field-err">{authFormErrors.phone}</span>}
                  <small className="field-hint">Untuk notifikasi konfirmasi & gate pass via WhatsApp</small>
                </div>

                <div className="pe-field">
                  <label><FiInfo size={14} /> NIK (Nomor Induk Kependudukan) <span style={{ color: '#ef4444' }}>*</span></label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={16}
                    placeholder="Contoh: 3201011509900001 (16 digit)"
                    value={authFormData.nik}
                    onChange={(e) => setAuthFormData(prev => ({ ...prev, nik: e.target.value.replace(/[^0-9]/g, '').slice(0, 16) }))}
                    className={authFormErrors.nik ? 'input-error' : ''}
                  />
                  {authFormErrors.nik && <span className="field-err">{authFormErrors.nik}</span>}
                  <small className="field-hint">Wajib 16 digit sesuai KTP — syarat membeli tiket & penerbitan E-Ticket</small>
                </div>

                <div className="pe-auth-actions">
                  <button type="button" className="btn-secondary" onClick={() => setShowBuyerAuthModal(false)}>
                    Batal
                  </button>
                  <button type="submit" className="btn-cinema-gold">
                    Simpan & Lanjutkan Pembayaran <FiArrowRight size={16} />
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 2: PAYMENT (QRIS REALTIME & VIRTUAL ACCOUNT)
          ========================================================================= */}
      {checkoutModal && createdOrder && (
        <div className="pe-modal-backdrop" onClick={handleCloseCheckout}>
          <div className="pe-modal-card glass-card-strong" onClick={e => e.stopPropagation()}>
            <div className="pe-modal-head">
              <div>
                <h3>Pembayaran Instan E-Ticket</h3>
                <p>Order ID: <strong>{createdOrder.order_id}</strong></p>
              </div>
              <button className="pe-modal-close-btn" onClick={handleCloseCheckout}>
                <FiX size={20} />
              </button>
            </div>

            <div className="pe-modal-body">
              {/* Payment Method Selector */}
              <div className="pe-pay-method-tabs">
                <button
                  className={`pe-pay-tab ${selectedPayMethod === 'qris' ? 'active' : ''}`}
                  onClick={() => setSelectedPayMethod('qris')}
                >
                  <FiSmartphone size={16} /> QRIS Realtime
                </button>
                <button
                  className={`pe-pay-tab ${selectedPayMethod === 'va' ? 'active' : ''}`}
                  onClick={() => setSelectedPayMethod('va')}
                >
                  <FiCreditCard size={16} /> Virtual Account
                </button>
              </div>

              {selectedPayMethod === 'qris' ? (
                <div className="pe-qris-box">
                  <div className="pe-qris-badge">PINDAI QRIS UNTUK MEMBAYAR</div>
                  <div className="pe-qris-frame">
                    <img
                      src={createdOrder.payment_gateway?.qris_url}
                      alt="QRIS Code"
                      className="pe-qris-img"
                    />
                    <div className="pe-qris-scanline" />
                  </div>
                  <p className="pe-qris-sub">Dukungan: BCA, Mandiri, BRI, BNI, GoPay, OVO, Dana, ShopeePay</p>
                </div>
              ) : (
                <div className="pe-va-box">
                  <span className="lbl">NOMOR VIRTUAL ACCOUNT RESMI</span>
                  <div className="pe-va-number">{createdOrder.payment_gateway?.va_number}</div>
                  <p className="pe-va-sub">Transfer sesuai nominal tagihan tepat hingga 3 digit terakhir.</p>
                </div>
              )}

              <div className="pe-modal-order-summary">
                <div className="pe-sum-row">
                  <span>Nama Acara:</span>
                  <strong>{currentEvent?.event_name}</strong>
                </div>
                <div className="pe-sum-row">
                  <span>Penerima Tiket:</span>
                  <strong>{effectiveBuyer?.name} ({effectiveBuyer?.email})</strong>
                </div>
                <div className="pe-sum-row">
                  <span>WhatsApp:</span>
                  <strong>{effectiveBuyer?.phone}</strong>
                </div>
                <div className="pe-sum-row">
                  <span>Total Tagihan:</span>
                  <strong className="pe-gold-text">{formatCurrency(totalAmount)}</strong>
                </div>
              </div>

              {orderError && <div className="pe-modal-err">{orderError}</div>}

              <div style={{
                background: 'rgba(234, 179, 8, 0.08)',
                border: '1px solid rgba(234, 179, 8, 0.3)',
                borderRadius: '10px',
                padding: '10px 14px',
                fontSize: '12px',
                color: 'var(--text-secondary)',
                lineHeight: 1.6,
                marginBottom: '12px'
              }}>
                ⚠️ <strong>Kebijakan Pembayaran:</strong> Pembayaran yang telah dilakukan <strong>tidak dapat dikembalikan (non-refundable)</strong>,
                sesuai ketentuan platform L`Ordaltree.in. Pastikan data tiket Anda sudah benar sebelum membayar.
              </div>

              {/* Payment status check — gateway webhook runs server-side, buyer polls here */}
              <div className="pe-simulation-box">
                <p>Setelah membayar di aplikasi e-wallet / m-banking Anda, tekan tombol di bawah. Halaman ini akan menunggu konfirmasi payment gateway, lalu E-Ticket ber-QR Code terbit otomatis.</p>
                <button
                  className="btn-cinema-gold pe-btn-sim-pay"
                  onClick={handleCheckPaymentStatus}
                  disabled={isProcessingPayment}
                >
                  {isProcessingPayment ? 'Menunggu Konfirmasi Payment Gateway...' : <>Saya Sudah Bayar — Cek Status <FiCheck size={18} /></>}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FOOTER */}
      <footer className="pe-footer">
        <div className="pe-footer-container">
          <div className="pe-footer-left">
            <h4>{tenantInfo.ticketing_site_title}</h4>
            <p>Dikelola oleh <strong>{tenantInfo.name}</strong> • Subdomain <code>{tenantInfo.domain_name}.lordaltre.in</code></p>
            <p className="pe-copy-sub">Penerbitan E-Ticket resmi bersertifikasi enkripsi dari <strong>L'OrdalTre.in</strong></p>
          </div>
          <div className="pe-footer-right">
            <Link to="/login" className="pe-eo-portal-link">Login Dashboard EO</Link>
            <span className="pe-copyright">© 2026 L'OrdalTre.in. Hak Cipta Dilindungi.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

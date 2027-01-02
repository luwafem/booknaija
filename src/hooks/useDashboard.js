// src/hooks/useDashboard.js
import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useBusiness } from './useBusiness';
import { uid, optimizeCloudinaryUrl, CLOUD_NAME, UPLOAD_PRESET } from '../lib/dashboardHelpers';
import { getCsrfToken } from '../lib/csrf';
import { getDiff } from '../lib/diff';
import { useDialogs } from '../components/ui/dialogContext';

export function useDashboard() {
  const { notice } = useDialogs();
  const { slug } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { business: initialBiz, loading, refetch } = useBusiness(slug, { includeChildren: true });

  const [biz, setBiz] = useState(null);
  const [activeTab, setActiveTab] = useState('info');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [showToggles, setShowToggles] = useState(false);
  const clickCount = useRef(0);
  const clickTimer = useRef(null);

  // Guard so the renewal-return effect only runs once per reference,
  // even under React StrictMode double-mount or biz refetches.
  const subscriptionVerifyRef = useRef('');

  const [copied, setCopied] = useState(false);
  const [urlCopied, setUrlCopied] = useState(false);

  const [showMapPicker, setShowMapPicker] = useState(false);

  const [subLoading, setSubLoading] = useState(false);
  const [subMsg, setSubMsg] = useState('');

  const [bankUpdating, setBankUpdating] = useState(false);
  const [bankUpdateError, setBankUpdateError] = useState('');
  const [bankUpdateSuccess, setBankUpdateSuccess] = useState(false);
  const [bankName, setBankName] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [bankAcc, setBankAcc] = useState('');
  const [banks, setBanks] = useState([]);

  const [offlineBookings, setOfflineBookings] = useState([]);
  const [offlineLoading, setOfflineLoading] = useState(false);

  // ─── Subscription history ───
  const [subscriptionHistory, setSubscriptionHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // ─── Refresh function ───
  const refreshBusiness = useCallback(async () => {
    const result = await refetch();
    if (result.data) {
      setBiz(JSON.parse(JSON.stringify(result.data)));
    }
    return result;
  }, [refetch]);

  // Load banks
  useEffect(() => {
    fetch('/.netlify/functions/list-banks')
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setBanks(data); })
      .catch(console.error);
  }, []);

  // ─── Auth check ───
  // Two-stage: sessionStorage fast path, then a server round-trip to
  // verify the JWT cookie is still valid.
  //
  // Why the server check matters: sessionStorage survives tab navigation
  // but NOT page reloads within the same origin after 24h+ (actually it
  // survives reloads, but NOT browser restarts). More importantly, even
  // if sessionStorage still says "auth" the JWT cookie may have expired
  // on the server. Without the server check, a user who left the tab
  // open overnight would see a fully-functional dashboard whose every
  // save call silently 401s - very confusing.
  //
  // `cancelled` guard prevents the fetch from firing navigate() after
  // unmount (e.g. if the user navigates away mid-check).
  useEffect(() => {
    if (loading || !biz) return;

    const authStatus = sessionStorage.getItem('biz_auth_' + slug);
    if (!authStatus) {
      navigate('/dashboard');
      return;
    }

    let cancelled = false;
    fetch('/.netlify/functions/verify-dashboard')
      .then((r) => {
        if (cancelled) return;
        if (!r.ok) {
          sessionStorage.removeItem('biz_auth_' + slug);
          navigate('/dashboard');
        }
      })
      .catch(() => {
        if (!cancelled) navigate('/dashboard');
      });

    return () => {
      cancelled = true;
    };
  }, [loading, biz, slug, navigate]);

  // Sync initial data. Only reset the active tab once per business slug so a
  // background refetch (e.g. after ad-free payment verification) doesn't kick
  // the owner off the tab they are working on. When Paystack redirects back
  // with ?adfree_ref=SUCCESS we land directly on the Ad-free tab, whose
  // mount effect verifies the payment with the server.
  const initialSyncSlugRef = useRef('');
  useEffect(() => {
    if (initialBiz) {
      setBiz(JSON.parse(JSON.stringify(initialBiz)));
      if (initialSyncSlugRef.current !== slug) {
        initialSyncSlugRef.current = slug;
        const params = new URLSearchParams(window.location.search);
        const isAdFreeReturn = params.get('adfree_ref') === 'SUCCESS';
        setActiveTab(isAdFreeReturn ? 'ad-free' : 'info');
        setShowToggles(false);
        clickCount.current = 0;
      }
    }
  }, [initialBiz, slug]);

  // Load offline bookings when tab is active
  useEffect(() => {
    if (activeTab === 'offline-payments' && biz) {
      setOfflineLoading(true);
      fetch(`/.netlify/functions/get-offline-bookings?slug=${biz.slug}`)
        .then(res => res.json())
        .then(data => setOfflineBookings(data.bookings || []))
        .catch(console.error)
        .finally(() => setOfflineLoading(false));
    }
  }, [activeTab, biz]);

  // ─── Fetch subscription history ───
  const fetchSubscriptionHistory = useCallback(async () => {
    if (!biz || !biz.slug) return;
    setHistoryLoading(true);
    try {
      const res = await fetch(`/.netlify/functions/get-subscription-history?slug=${biz.slug}`, {
        headers: {
          'X-CSRF-Token': getCsrfToken(),
        },
      });
      const data = await res.json();
      if (res.ok && data.history) {
        setSubscriptionHistory(data.history);
      } else {
        console.error('Failed to fetch subscription history:', data.error);
      }
    } catch (err) {
      console.error('Error fetching subscription history:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, [biz]);

  // ─── Fetch history when subscription tab is active ───
  useEffect(() => {
    if (activeTab === 'subscription' && biz) {
      fetchSubscriptionHistory();
    }
  }, [activeTab, biz, fetchSubscriptionHistory]);

  // ─── Handle subscription payment return ───
  // Paystack redirects to `.../dashboard/:slug?sub_ref=SUCCESS&reference=XXX&trxref=XXX`.
  // `sub_ref` is just a marker we set ourselves in initialize-subscription.cjs.
  // The actual Paystack reference is in `reference` (or `trxref` as a fallback).
  // Earlier code mistakenly sent the literal "SUCCESS" string as the reference,
  // which caused every renewal to show a false failure message.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isSubReturn = params.get('sub_ref') === 'SUCCESS';
    const actualRef = params.get('reference') || params.get('trxref');

    if (!isSubReturn || !actualRef || !biz) return;

    // Guard against StrictMode double-mount and re-renders
    if (subscriptionVerifyRef.current === actualRef) return;
    subscriptionVerifyRef.current = actualRef;

    setSubLoading(true);
    setSubMsg('');

    fetch('/.netlify/functions/verify-subscription', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': getCsrfToken(),
      },
      body: JSON.stringify({ reference: actualRef, slug }),
    })
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          setSubMsg('Payment successful! Subscription extended by 30 days.');
          queryClient.invalidateQueries({ queryKey: ['business', slug] });
          setTimeout(() => {
            fetchSubscriptionHistory();
            window.location.reload();
          }, 2000);
        } else {
          setSubMsg('Payment verification failed. Contact support.');
        }
      })
      .catch(() => setSubMsg('Network error verifying payment.'))
      .finally(() => setSubLoading(false));

    // Clean the URL so a manual refresh doesn't re-trigger verification.
    // Only strip the Paystack params - preserve any others (e.g. ?tab=...).
    // Previously this call wiped the entire query string, which silently
    // broke any deep-linked dashboard state.
    const cleanParams = new URLSearchParams(window.location.search);
    cleanParams.delete('sub_ref');
    cleanParams.delete('reference');
    cleanParams.delete('trxref');
    const newSearch = cleanParams.toString();
    window.history.replaceState(
      {},
      '',
      window.location.pathname + (newSearch ? `?${newSearch}` : '')
    );
  }, [biz, slug, fetchSubscriptionHistory, queryClient]);

  // Load Cloudinary widget
  useEffect(() => {
    if (!window.cloudinary) {
      const script = document.createElement('script');
      script.src = 'https://widget.cloudinary.com/v2.0/global/all.js';
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  // ── Handlers ──
  const handleNameClick = () => {
    clickCount.current++;
    clearTimeout(clickTimer.current);
    clickTimer.current = setTimeout(() => { clickCount.current = 0; }, 500);
    if (clickCount.current >= 3) {
      clickCount.current = 0;
      setShowToggles(prev => !prev);
    }
  };

  const handleCopyReferralLink = () => {
    const url = window.location.origin + '/signup?ref=' + biz.slug;
    navigator.clipboard.writeText(url)
      .then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); })
      .catch(() => {
        const ta = document.createElement('textarea');
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
  };

  const handleCopyPageUrl = () => {
    const url = window.location.origin + '/' + biz.slug;
    navigator.clipboard.writeText(url)
      .then(() => { setUrlCopied(true); setTimeout(() => setUrlCopied(false), 2500); })
      .catch(() => {
        const ta = document.createElement('textarea');
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setUrlCopied(true);
        setTimeout(() => setUrlCopied(false), 2500);
      });
  };

  const handlePaySubscription = async () => {
    setSubLoading(true);
    setSubMsg('');
    try {
      const res = await fetch('/.netlify/functions/initialize-subscription', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        // Only send slug. The server reads the owner's email from the DB
        // rather than trusting the client, which prevents receipt-spoofing.
        body: JSON.stringify({ slug }),
      });
      const data = await res.json();
      if (data.authorization_url) {
        window.location.href = data.authorization_url;
      } else {
        setSubMsg(data.error || 'Failed to initialize payment.');
        setSubLoading(false);
      }
    } catch {
      setSubMsg('Network error.');
      setSubLoading(false);
    }
  };

  const handleUpdateBank = async () => {
    if (!bankName.trim()) { setBankUpdateError('Enter account name.'); return; }
    if (!bankCode) { setBankUpdateError('Select a bank.'); return; }
    if (!/^[0-9]{10}$/.test(bankAcc)) { setBankUpdateError('Account number must be 10 digits.'); return; }

    setBankUpdating(true);
    setBankUpdateError('');
    setBankUpdateSuccess(false);
    try {
      const res = await fetch('/.netlify/functions/update-subaccount', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({
          slug: biz.slug,
          business_name: biz.name,
          settlement_bank: bankCode,
          account_number: bankAcc,
          account_name: bankName,
          email: biz.email || '',
          phone: biz.phone || ''
        })
      });
      const data = await res.json();
      if (res.ok && (data.ok || data.subaccount_code)) {
        setBankUpdateSuccess(true);
        setBiz(prev => ({ ...prev, subaccount_code: data.subaccount_code || prev.subaccount_code }));
        setTimeout(() => window.location.reload(), 1500);
      } else {
        setBankUpdateError(data.error || 'Verification failed.');
      }
    } catch {
      setBankUpdateError('Network error.');
    } finally {
      setBankUpdating(false);
    }
  };

  const handleVerifyOfflinePayment = async (bookingId) => {
    setOfflineLoading(true);
    try {
      const res = await fetch('/.netlify/functions/verify-offline-booking', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({ id: bookingId, slug: biz.slug })
      });
      let data = null;
      try { data = await res.json(); } catch { /* non-JSON error body */ }
      if (res.ok) {
        setOfflineBookings(prev =>
          prev.map(b => b.id === bookingId ? { ...b, status: 'verified' } : b)
        );
        return { ok: true };
      }
      return { ok: false, error: data?.error || 'Verification failed. Please try again.' };
    } catch {
      return { ok: false, error: 'Network error. Please try again.' };
    } finally {
      setOfflineLoading(false);
    }
  };

  // ── CRUD helpers ──
  const setField = (field, value) => setBiz(prev => ({ ...prev, [field]: value }));
  const setNested = (arrName, id, updates) => {
    setBiz(prev => ({
      ...prev,
      [arrName]: prev[arrName].map(item => item.id === id ? { ...item, ...updates } : item)
    }));
  };
  const addItem = (arrName, template) => {
    setBiz(prev => ({ ...prev, [arrName]: [...prev[arrName], template] }));
  };
  const removeItem = (arrName, id) => {
    setBiz(prev => ({ ...prev, [arrName]: prev[arrName].filter(i => i.id !== id) }));
  };

  // ── Image upload wrapper ──
  const uploadImage = (onSuccess, isMultiple = true, maxImages = 10, maxWidth = 1200) => {
    if (!window.cloudinary) {
      notice({ title: 'Uploader still loading', description: 'The image uploader is still loading. Please try again in a moment.', tone: 'info' });
      return;
    }
    const urls = [];
    const widget = window.cloudinary.createUploadWidget(
      {
        cloudName: CLOUD_NAME,
        uploadPreset: UPLOAD_PRESET,
        sources: ['local', 'url', 'camera'],
        multiple: isMultiple,
        maxFiles: maxImages,
        maxImageFileSize: 10000000,
        clientAllowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
        transformation: [{ width: maxWidth, crop: 'limit' }]
      },
      (err, res) => {
        if (err) return;
        if (!isMultiple && res.event === 'success' && res.info?.secure_url) {
          onSuccess(optimizeCloudinaryUrl(res.info.secure_url));
        }
        if (isMultiple && res.event === 'success') {
          const u = res.info?.secure_url;
          if (u && !urls.includes(u)) {
            urls.push(u);
            onSuccess(optimizeCloudinaryUrl(u));
          }
        }
        if (isMultiple && res.event === 'upload-finish' && res.info?.files) {
          res.info.files.forEach(f => {
            const u2 = f.uploadInfo?.secure_url;
            if (u2 && !urls.includes(u2)) {
              urls.push(u2);
              onSuccess(optimizeCloudinaryUrl(u2));
            }
          });
        }
      }
    );
    widget.open();
  };

  // ── Save changes with CSRF protection (full payload) ──
  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);

    try {
      const changes = getDiff(initialBiz, biz);

      if (Object.keys(changes).length === 0) {
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
        setSaving(false);
        return;
      }

      const payload = {
        ...biz,
        slug: biz.slug,
        account_name: biz.accountName || biz.account_name || '',
        account_number: biz.accountNumber || biz.account_number || '',
        settlement_bank: biz.settlementBank || biz.settlement_bank || ''
      };

      const res = await fetch('/.netlify/functions/save-business', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
      } else {
        throw new Error(data.error || 'Failed to save');
      }
    } catch (err) {
      setError(err.message || 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  // ── Derived values ──
  const subEndsAt = biz?.subscription_ends_at ? new Date(biz.subscription_ends_at) : null;
  const now = new Date();

  const isActive = biz?.active === true && subEndsAt && subEndsAt > now;
  const isExpired = !isActive;
  const daysLeft = subEndsAt ? Math.ceil((subEndsAt - now) / (1000 * 60 * 60 * 24)) : null;
  const isWarning = isActive && daysLeft !== null && daysLeft <= 5;

  const getMapsReadiness = () => {
    const issues = [];
    if (!biz?.name) issues.push('Business Name');
    if (!biz?.phone) issues.push('Phone Number');
    if (!biz?.location) issues.push('Location');
    if (!biz?.email) issues.push('Email');
    return { ready: issues.length === 0, issues };
  };

  const getVisibleTabs = () => {
    if (!biz) return [];
    const base = [
      { id: 'info', label: 'Info' },
      { id: 'subscription', label: 'Subscription' },
      { id: 'ad-free', label: 'Ad-free' },
      { id: 'custom-domain', label: 'Custom Domain' },
      { id: 'security', label: 'Security' },
      { id: 'gallery', label: 'Gallery' },
      { id: 'offline-payments', label: 'Bank Payments' },
      { id: 'support', label: 'Support' },
    ];
    if (biz.servicesEnabled) base.push({ id: 'services', label: 'Services' });
    if (biz.productsEnabled) base.push({ id: 'products', label: 'Products' });
    if (biz.carsEnabled) base.push({ id: 'cars', label: 'Cars' });
    if (biz.foodEnabled) base.push({ id: 'food', label: 'Food' });
    if (biz.propertiesEnabled) base.push({ id: 'properties', label: 'Properties' });
    if (biz.estatesEnabled) base.push({ id: 'estates', label: 'Estates' });
    return base;
  };

  const resolveBankName = (code) => {
    if (!code) return '';
    if (/^\d{2,6}$/.test(code)) {
      const found = banks.find(b => b.code === code);
      return found ? found.name : code;
    }
    return code;
  };

  const resolveBankCode = (name) => {
    if (!name) return '';
    if (/^\d{2,6}$/.test(name)) return name;
    const found = banks.find(b => b.name === name);
    return found ? found.code : '';
  };

  return {
    // State
    biz,
    setBiz,
    activeTab,
    setActiveTab,
    saving,
    saved,
    error,
    showToggles,
    copied,
    urlCopied,
    showMapPicker,
    setShowMapPicker,
    subLoading,
    subMsg,
    bankUpdating,
    bankUpdateError,
    bankUpdateSuccess,
    bankName,
    setBankName,
    bankCode,
    setBankCode,
    bankAcc,
    setBankAcc,
    banks,
    offlineBookings,
    offlineLoading,
    loading,
    slug,
    accent: biz?.accent || '#c8a97e',
    // ─── Subscription history ───
    subscriptionHistory,
    historyLoading,
    fetchSubscriptionHistory,
    // ─── Refresh ───
    refreshBusiness,
    // Derived
    isExpired,
    isWarning,
    daysLeft,
    getMapsReadiness,
    getVisibleTabs,
    resolveBankName,
    resolveBankCode,
    // Handlers
    handleNameClick,
    handleCopyReferralLink,
    handleCopyPageUrl,
    handlePaySubscription,
    handleUpdateBank,
    handleVerifyOfflinePayment,
    handleSave,
    uploadImage,
    setField,
    setNested,
    addItem,
    removeItem,
    // Helpers
    uid,
    optimizeCloudinaryUrl,
  };
}
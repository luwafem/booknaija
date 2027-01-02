// src/hooks/useAdminState.js
import { useState, useEffect, useCallback } from 'react';
import { useAdminApi } from './useAdminApi';
import { useDialogs } from '../components/ui/dialogContext';
import * as Sentry from '@sentry/react';

export function useAdminState(enabled = true) {
  const { safeFetch, exportCSV } = useAdminApi();
  const { confirm, notice, prompt } = useDialogs();

  // ─── Tabs ────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState('overview');

  // ─── Data ────────────────────────────────────────────────
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({});
  const [revenue, setRevenue] = useState(null);
  const [growthData, setGrowthData] = useState(null);
  const [geoData, setGeoData] = useState(null);
  const [churnData, setChurnData] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [affiliates, setAffiliates] = useState([]);
  const [failedPayouts, setFailedPayouts] = useState([]);
  const [logs, setLogs] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [settings, setSettings] = useState({});
  const [health, setHealth] = useState(null);
  const [reportResult, setReportResult] = useState(null);

  // ─── Filter / Pagination ─────────────────────────────────
  const [businessFilter, setBusinessFilterRaw] = useState('all');
  const [businessTypeFilter, setBusinessTypeFilterRaw] = useState('');
  const [subscriptionFilter, setSubscriptionFilterRaw] = useState('all');
  const [search, setSearchRaw] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedSlugs, setSelectedSlugs] = useState([]);
  const [logLevel, setLogLevelRaw] = useState('all');

  // ─── Filter setters that auto-reset page ─────────────────
  //
  // The admin dashboard passes these into BusinessesTab, which reads
  // them as controlled inputs. When any filter or the search term
  // changes, we must snap back to page 1 - otherwise a user on page 3
  // who switches from "All" to "Expiring Soon" (which may only have
  // one page of results) lands on an empty page and has to manually
  // click back. Same for search: typing a new query from page 2+
  // would otherwise filter a page that no longer has enough rows.
  //
  // We do NOT reset inside fetchBusinesses(), because that would also
  // fire when the user clicks "Next" (which sets page directly) and
  // would immediately undo the click.
  const setBusinessFilter = useCallback((value) => {
    setPage(1);
    setBusinessFilterRaw(value);
  }, []);

  const setBusinessTypeFilter = useCallback((value) => {
    setPage(1);
    setBusinessTypeFilterRaw(value);
  }, []);

  const setSubscriptionFilter = useCallback((value) => {
    setPage(1);
    setSubscriptionFilterRaw(value);
  }, []);

  const setSearch = useCallback((value) => {
    setPage(1);
    setSearchRaw(value);
  }, []);

  const setLogLevel = useCallback((value) => {
    setPage(1);
    setLogLevelRaw(value);
  }, []);

  // ─── Affiliates ──────────────────────────────────────────
  const [showReferralModal, setShowReferralModal] = useState(false);
  const [selectedAffiliate, setSelectedAffiliate] = useState(null);
  const [affiliateReferrals, setAffiliateReferrals] = useState([]);
  const [manualPayoutAffiliate, setManualPayoutAffiliate] = useState('');
  const [manualPayoutAmount, setManualPayoutAmount] = useState('');
  const [manualPayoutReason, setManualPayoutReason] = useState('');
  const [commissionOverride, setCommissionOverride] = useState({});

  // ─── Manual Payment ──────────────────────────────────────
  const [manualSlug, setManualSlug] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [manualLoading, setManualLoading] = useState(false);

  // ─── Reports ─────────────────────────────────────────────
  const [reportStart, setReportStart] = useState('');
  const [reportEnd, setReportEnd] = useState('');
  const [reportMetrics, setReportMetrics] = useState([]);

  // ─── Action Loading ──────────────────────────────────────
  const [actionLoading, setActionLoading] = useState({});

  // ─── Edit Business Modal ────────────────────────────────
  const [selectedBusiness, setSelectedBusiness] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({});

  // ─── Helper: log errors silently (Sentry + console) ────
  const logError = useCallback((source, err, metadata = {}) => {
    console.error(`[Admin Error] ${source}:`, err);
    Sentry.captureException(err, {
      tags: { source, component: 'AdminDashboard' },
      extra: { ...metadata, errorMessage: err.message || String(err) },
    });
  }, []);

  // ─── Data Fetchers (memoized, stable) ──────────────────
  const fetchStats = useCallback(async () => {
    try {
      setStats(await safeFetch('/.netlify/functions/admin-stats'));
    } catch (err) {
      logError('fetchStats', err);
    }
  }, [safeFetch, logError]);

  const fetchRevenue = useCallback(async () => {
    try {
      setRevenue(await safeFetch('/.netlify/functions/admin-revenue'));
    } catch (err) {
      logError('fetchRevenue', err);
    }
  }, [safeFetch, logError]);

  const fetchGrowth = useCallback(async () => {
    try {
      setGrowthData(await safeFetch('/.netlify/functions/admin-growth'));
    } catch (err) {
      logError('fetchGrowth', err);
    }
  }, [safeFetch, logError]);

  const fetchGeo = useCallback(async () => {
    try {
      setGeoData(await safeFetch('/.netlify/functions/admin-geo'));
    } catch (err) {
      logError('fetchGeo', err);
    }
  }, [safeFetch, logError]);

  const fetchChurn = useCallback(async () => {
    try {
      setChurnData(await safeFetch('/.netlify/functions/admin-churn'));
    } catch (err) {
      logError('fetchChurn', err);
    }
  }, [safeFetch, logError]);

  // ─── fetchBusinesses ─────────────────────────────────────
  // Server-side subscription filtering (see prior session).
  // Filters and search now reset page to 1 via their setters above,
  // so this function can trust `page` to be valid for the current filter.
  const fetchBusinesses = useCallback(async () => {
    setLoading(true);
    try {
      let url = `/.netlify/functions/admin-businesses?page=${page}&limit=20`;
      if (search) url += `&search=${encodeURIComponent(search)}`;
      if (businessFilter === 'active') url += '&active=true';
      else if (businessFilter === 'inactive') url += '&active=false';
      if (businessTypeFilter) url += `&businessType=${encodeURIComponent(businessTypeFilter)}`;
      if (subscriptionFilter && subscriptionFilter !== 'all') {
        url += `&subscriptionStatus=${encodeURIComponent(subscriptionFilter)}`;
      }

      const data = await safeFetch(url);
      setBusinesses(data.businesses || []);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      logError('fetchBusinesses', err, { page, search, businessFilter, businessTypeFilter, subscriptionFilter });
    } finally {
      setLoading(false);
    }
  }, [page, search, businessFilter, businessTypeFilter, subscriptionFilter, safeFetch, logError]);

  const fetchAffiliates = useCallback(async () => {
    setLoading(true);
    try {
      let url = `/.netlify/functions/admin-affiliates?page=${page}&limit=20`;
      if (search) url += `&search=${encodeURIComponent(search)}`;
      const data = await safeFetch(url);
      setAffiliates(data.affiliates || []);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      logError('fetchAffiliates', err, { page, search });
    } finally {
      setLoading(false);
    }
  }, [page, search, safeFetch, logError]);

  const fetchFailedPayouts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await safeFetch(`/.netlify/functions/admin-failed-payouts?page=${page}&limit=20`);
      setFailedPayouts(data.payouts || []);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      logError('fetchFailedPayouts', err, { page });
    } finally {
      setLoading(false);
    }
  }, [page, safeFetch, logError]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      let url = `/.netlify/functions/admin-logs?page=${page}&limit=50`;
      if (logLevel !== 'all') url += `&level=${logLevel}`;
      const data = await safeFetch(url);
      setLogs(data.logs || []);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      logError('fetchLogs', err, { page, logLevel });
    } finally {
      setLoading(false);
    }
  }, [page, logLevel, safeFetch, logError]);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await safeFetch(`/.netlify/functions/admin-webhooks?page=${page}&limit=20`);
      setTransactions(data.webhooks || []);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      logError('fetchTransactions', err, { page });
    } finally {
      setLoading(false);
    }
  }, [page, safeFetch, logError]);

  const fetchSettings = useCallback(async () => {
    try {
      setSettings(await safeFetch('/.netlify/functions/admin-settings'));
    } catch (err) {
      logError('fetchSettings', err);
    }
  }, [safeFetch, logError]);

  const fetchHealth = useCallback(async () => {
    try {
      setHealth(await safeFetch('/.netlify/functions/admin-health'));
    } catch (err) {
      logError('fetchHealth', err);
    }
  }, [safeFetch, logError]);

  const fetchAffiliateReferrals = useCallback(async (affiliateId) => {
    try {
      setAffiliateReferrals((await safeFetch(`/.netlify/functions/admin-affiliate-referrals?affiliateId=${affiliateId}`)).referrals || []);
    } catch (err) {
      logError('fetchAffiliateReferrals', err, { affiliateId });
      setAffiliateReferrals([]);
    }
  }, [safeFetch, logError]);

  // ─── Unified Data Loader ────────────────────────────────
  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      switch (activeTab) {
        case 'overview':
          await Promise.all([
            fetchStats(),
            fetchRevenue(),
            fetchGrowth(),
            fetchGeo(),
            fetchChurn(),
            fetchLogs(),
          ]);
          break;
        case 'revenue':
          await Promise.all([fetchRevenue(), fetchChurn()]);
          break;
        case 'growth':
          await fetchGrowth();
          break;
        case 'geo':
          await fetchGeo();
          break;
        case 'businesses':
          await fetchBusinesses();
          break;
        case 'affiliates':
          await fetchAffiliates();
          break;
        case 'payouts':
          await fetchFailedPayouts();
          break;
        case 'logs':
          await fetchLogs();
          break;
        case 'transactions':
          await fetchTransactions();
          break;
        case 'settings':
          await fetchSettings();
          break;
        case 'system':
          await Promise.all([fetchHealth(), fetchLogs()]);
          break;
        default:
          break;
      }
    } catch (err) {
      logError('loadData', err);
      setError('Failed to load data. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [
    activeTab,
    fetchStats, fetchRevenue, fetchGrowth, fetchGeo, fetchChurn,
    fetchBusinesses, fetchAffiliates, fetchFailedPayouts, fetchLogs,
    fetchTransactions, fetchSettings, fetchHealth, logError,
  ]);

  // ─── Effect ──────────────────────────────────────────────
  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    (async () => {
      await loadData();
      if (cancelled) return;
    })();

    return () => {
      cancelled = true;
    };
  }, [loadData, enabled]);

  // ─── Actions ─────────────────────────────────────────────
  // (Unchanged from the previous version - see notes below.)
  // ...handleBusinessAction, handleBulkAction, handleRetryPayout,
  // handleEditBusiness, handleSaveEdit, handleManualPayment,
  // toggleSetting, generateReport, handleManualPayout,
  // handleCommissionOverride, handleRefund, handleAffiliateVerify,
  // handleDomainAction, handleToggleAds - all identical.

  const handleBusinessAction = async (slug, action, extra = {}) => {
    const confirmed = await confirm({
      title: action === 'toggle_active'
        ? `Toggle whether ${slug} is active?`
        : `Apply "${action}" to ${slug}?`,
      description: action === 'toggle_active'
        ? 'Active businesses are visible on the public site; inactive ones are hidden.'
        : 'The change takes effect on the business immediately.',
      confirmLabel: 'Apply change',
      tone: 'primary',
    });
    if (!confirmed) return;
    setActionLoading(prev => ({ ...prev, [slug]: true }));
    try {
      await safeFetch('/.netlify/functions/admin-businesses', {
        method: 'POST',
        body: JSON.stringify({ slug, action, ...extra }),
      });
      await fetchBusinesses();
      await fetchStats();
    } catch (err) {
      logError('handleBusinessAction', err, { slug, action });
    } finally {
      setActionLoading(prev => ({ ...prev, [slug]: false }));
    }
  };

  const handleBulkAction = async (action) => {
    if (!selectedSlugs.length) return;
    const confirmed = await confirm({
      title: `Apply "${action}" to ${selectedSlugs.length} business${selectedSlugs.length === 1 ? '' : 'es'}?`,
      description: 'Each selected business will be updated immediately.',
      confirmLabel: action === 'deactivate' ? 'Deactivate all' : 'Apply to all',
      tone: action === 'deactivate' ? 'danger' : 'primary',
    });
    if (!confirmed) return;
    try {
      await safeFetch('/.netlify/functions/admin-businesses-bulk', {
        method: 'POST',
        body: JSON.stringify({ slugs: selectedSlugs, action }),
      });
      await fetchBusinesses();
      await fetchStats();
      setSelectedSlugs([]);
      await notice({
        title: 'Bulk action completed',
        description: `"${action}" was applied to ${selectedSlugs.length} business${selectedSlugs.length === 1 ? '' : 'es'}.`,
        tone: 'success',
      });
    } catch (err) {
      logError('handleBulkAction', err, { action, count: selectedSlugs.length });
    }
  };

  const handleRetryPayout = async (payoutId) => {
    const confirmed = await confirm({
      title: 'Retry this payout?',
      description: 'Paystack will be asked to process the transfer again.',
      confirmLabel: 'Retry payout',
      tone: 'primary',
    });
    if (!confirmed) return;
    const key = 'payout-' + payoutId;
    setActionLoading(prev => ({ ...prev, [key]: true }));
    try {
      await safeFetch('/.netlify/functions/admin-retry-payout', {
        method: 'POST',
        body: JSON.stringify({ payoutId }),
      });
      await notice({ title: 'Payout retried', description: 'The payout was retried successfully.', tone: 'success' });
      await fetchFailedPayouts();
      await fetchStats();
    } catch (err) {
      logError('handleRetryPayout', err, { payoutId });
    } finally {
      setActionLoading(prev => ({ ...prev, [key]: false }));
    }
  };

  const handleEditBusiness = (biz) => {
    setSelectedBusiness(biz);
    setEditForm({
      name: biz.name,
      email: biz.email,
      phone: biz.phone,
      location: biz.location,
      tagline: biz.tagline,
      bio: biz.bio,
      business_type: biz.business_type || '',
    });
    setShowEditModal(true);
  };

  const handleSaveEdit = async () => {
    if (!selectedBusiness) return;
    const key = 'edit-' + selectedBusiness.slug;
    setActionLoading(prev => ({ ...prev, [key]: true }));
    try {
      await safeFetch('/.netlify/functions/admin-businesses', {
        method: 'POST',
        body: JSON.stringify({
          slug: selectedBusiness.slug,
          action: 'update',
          data: editForm,
        }),
      });
      setShowEditModal(false);
      setSelectedBusiness(null);
      setEditForm({});
      await fetchBusinesses();
      await fetchStats();
      await notice({ title: 'Business updated', description: 'Your changes have been saved.', tone: 'success' });
    } catch (err) {
      logError('handleSaveEdit', err, { slug: selectedBusiness.slug });
    } finally {
      setActionLoading(prev => ({ ...prev, [key]: false }));
    }
  };

  const handleManualPayment = async (e) => {
    e.preventDefault();
    const amountNum = Number(manualAmount);
    if (!manualSlug || !amountNum || amountNum <= 0 || isNaN(amountNum)) {
      await notice({
        title: 'Check the payment details',
        description: 'Please enter a valid business slug and a positive amount.',
        tone: 'error',
      });
      return;
    }
    setManualLoading(true);
    try {
      const data = await safeFetch('/.netlify/functions/admin-manual-payment', {
        method: 'POST',
        body: JSON.stringify({
          businessSlug: manualSlug,
          amount: Math.floor(amountNum),
          note: manualNote,
        }),
      });
      await notice({
        title: 'Payment recorded',
        description: `The subscription now runs until ${new Date(data.new_end_date).toLocaleDateString()}.`,
        tone: 'success',
      });
      setManualSlug('');
      setManualAmount('');
      setManualNote('');
      await fetchTransactions();
      await fetchRevenue();
      await fetchStats();
    } catch (err) {
      logError('handleManualPayment', err, { manualSlug, manualAmount });
    } finally {
      setManualLoading(false);
    }
  };

  const toggleSetting = async (key, value) => {
    try {
      await safeFetch('/.netlify/functions/admin-settings', {
        method: 'POST',
        body: JSON.stringify({ key, value }),
      });
      await fetchSettings();
    } catch (err) {
      logError('toggleSetting', err, { key, value });
    }
  };

  const generateReport = async () => {
    try {
      const data = await safeFetch('/.netlify/functions/admin-report', {
        method: 'POST',
        body: JSON.stringify({
          startDate: reportStart,
          endDate: reportEnd,
          metrics: reportMetrics.length ? reportMetrics : ['businesses', 'revenue', 'affiliates'],
        }),
      });
      setReportResult(data);
    } catch (err) {
      logError('generateReport', err, { reportStart, reportEnd, reportMetrics });
    }
  };

  const handleManualPayout = async () => {
    const amountNum = Number(manualPayoutAmount);
    if (!manualPayoutAffiliate || !amountNum || amountNum <= 0 || isNaN(amountNum)) {
      await notice({
        title: 'Check the payout details',
        description: 'Please enter an affiliate ID and a valid amount.',
        tone: 'error',
      });
      return;
    }
    setActionLoading(prev => ({ ...prev, ['manualPayout']: true }));
    try {
      await safeFetch('/.netlify/functions/admin-manual-payout', {
        method: 'POST',
        body: JSON.stringify({
          affiliateId: manualPayoutAffiliate,
          amount: Math.floor(amountNum),
          reason: manualPayoutReason || 'Manual admin payout',
        }),
      });
      await notice({ title: 'Payout sent', description: 'The manual payout was submitted successfully.', tone: 'success' });
      setManualPayoutAffiliate('');
      setManualPayoutAmount('');
      setManualPayoutReason('');
      await fetchAffiliates();
    } catch (err) {
      logError('handleManualPayout', err, { manualPayoutAffiliate, manualPayoutAmount });
      await notice({ title: 'Payout failed', description: err.message || 'The payout could not be sent.', tone: 'error' });
    } finally {
      setActionLoading(prev => ({ ...prev, ['manualPayout']: false }));
    }
  };

  const handleCommissionOverride = async (affiliateId) => {
    const rate = await prompt({
      title: 'Set commission rate',
      description: 'Enter a new commission rate for this affiliate.',
      label: 'Commission rate (%)',
      eyebrow: 'Affiliates',
      inputType: 'number',
      inputMode: 'decimal',
      defaultValue: commissionOverride[affiliateId] || '',
      confirmLabel: 'Save rate',
      hint: 'A whole number between 0 and 100.',
      validate: (value) => {
        const num = Number(value);
        if (value === '' || Number.isNaN(num) || num < 0 || num > 100) {
          return 'Please enter a valid number between 0 and 100.';
        }
        return '';
      },
    });
    if (rate === null) return;
    const numRate = parseInt(rate, 10);
    try {
      await safeFetch('/.netlify/functions/admin-affiliate-commission', {
        method: 'POST',
        body: JSON.stringify({ affiliateId, commissionRate: numRate }),
      });
      setCommissionOverride(prev => ({ ...prev, [affiliateId]: numRate }));
      await fetchAffiliates();
      await notice({ title: 'Commission rate updated', description: `The rate is now ${numRate}%.`, tone: 'success' });
    } catch (err) {
      logError('handleCommissionOverride', err, { affiliateId, rate: numRate });
      await notice({ title: 'Update failed', description: err.message || 'The commission rate could not be updated.', tone: 'error' });
    }
  };

  const handleRefund = async (reference) => {
    const confirmed = await confirm({
      title: 'Refund this transaction?',
      description: `Transaction ${reference} will be refunded through Paystack.`,
      confirmLabel: 'Continue',
      tone: 'danger',
    });
    if (!confirmed) return;
    const amount = await prompt({
      title: 'Refund amount',
      description: `Refund for transaction ${reference}. Leave blank to refund the full amount.`,
      label: 'Amount (optional)',
      eyebrow: 'Refunds',
      inputType: 'number',
      inputMode: 'decimal',
      confirmLabel: 'Refund',
      hint: 'Enter a positive amount, or leave blank for the full refund.',
      validate: (value) => {
        if (value === '') return '';
        const num = Number(value);
        if (!Number.isFinite(num) || num <= 0) return 'Enter a positive amount, or leave blank.';
        return '';
      },
    });
    if (amount === null) return;
    try {
      await safeFetch('/.netlify/functions/admin-refund', {
        method: 'POST',
        body: JSON.stringify({
          transactionReference: reference,
          amount: amount ? parseInt(amount, 10) : undefined,
          reason: 'Admin refund',
        }),
      });
      await notice({ title: 'Refund processed', description: `The refund for ${reference} was processed.`, tone: 'success' });
      await fetchTransactions();
    } catch (err) {
      logError('handleRefund', err, { reference });
      await notice({ title: 'Refund failed', description: err.message || 'The refund could not be processed.', tone: 'error' });
    }
  };

  const handleAffiliateVerify = async (affiliateId, currentVerified) => {
    const newVerified = !currentVerified;
    const confirmed = await confirm({
      title: `${newVerified ? 'Verify' : 'Unverify'} this affiliate?`,
      description: newVerified
        ? 'Verified affiliates appear as trusted partners and can receive payouts.'
        : 'Unverified affiliates cannot receive payouts until they are verified again.',
      confirmLabel: newVerified ? 'Verify' : 'Unverify',
      tone: newVerified ? 'primary' : 'danger',
    });
    if (!confirmed) return;

    const key = 'verify-' + affiliateId;
    setActionLoading(prev => ({ ...prev, [key]: true }));
    try {
      await safeFetch('/.netlify/functions/admin-affiliate-verify', {
        method: 'POST',
        body: JSON.stringify({ affiliateId, verified: newVerified }),
      });
      await fetchAffiliates();
      await notice({
        title: newVerified ? 'Affiliate verified' : 'Affiliate unverified',
        description: `The affiliate was ${newVerified ? 'verified' : 'unverified'} successfully.`,
        tone: 'success',
      });
    } catch (err) {
      logError('handleAffiliateVerify', err, { affiliateId, newVerified });
      await notice({ title: 'Update failed', description: 'Failed to update verification status.', tone: 'error' });
    } finally {
      setActionLoading(prev => ({ ...prev, [key]: false }));
    }
  };

  const handleDomainAction = async (biz) => {
    const action = await prompt({
      title: 'Domain action',
      description: `Choose what to do with the custom domain for ${biz.name}.`,
      label: 'Action',
      eyebrow: 'Custom domains',
      defaultValue: 'approve',
      confirmLabel: 'Continue',
      hint: 'One of: approve, reject, verify.',
      validate: (value) => {
        if (!['approve', 'reject', 'verify'].includes(value)) {
          return 'Invalid action. Please enter approve, reject, or verify.';
        }
        return '';
      },
    });
    if (!action) return;

    const notesRaw = await prompt({
      title: 'Admin note',
      description: `Optional note for the domain action on ${biz.name}.`,
      label: 'Note',
      eyebrow: 'Custom domains',
      multiline: true,
      rows: 3,
      confirmLabel: 'Continue',
      cancelLabel: 'Skip',
    });
    const notes = notesRaw === null ? '' : notesRaw;

    let dnsRecords = null;
    if (action === 'approve') {
      const recordsInput = await prompt({
        title: 'DNS records',
        description: 'Enter DNS records as JSON, either a single object or an array of objects.',
        label: 'DNS records (JSON)',
        eyebrow: 'Custom domains',
        multiline: true,
        rows: 6,
        confirmLabel: 'Continue',
        hint: 'Single: {"type":"CNAME","name":"www","value":"five9.netlify.app"}',
        validate: (value) => {
          if (value === '') return '';
          try {
            JSON.parse(value);
            return '';
          } catch {
            return 'Invalid JSON. Please enter a valid JSON object or array.';
          }
        },
      });
      if (recordsInput === null) return;
      if (recordsInput) {
        const parsed = JSON.parse(recordsInput);
        dnsRecords = Array.isArray(parsed) ? parsed : [parsed];
      }
    }

    const key = 'domain-' + biz.slug;
    setActionLoading(prev => ({ ...prev, [key]: true }));

    try {
      await safeFetch('/.netlify/functions/admin-businesses', {
        method: 'POST',
        body: JSON.stringify({
          slug: biz.slug,
          action: 'domain_action',
          domainAction: action,
          dnsRecords,
          notes,
        }),
      });
      await fetchBusinesses();
      await fetchStats();
      await notice({ title: 'Domain updated', description: `The domain was ${action}d successfully.`, tone: 'success' });
    } catch (err) {
      logError('handleDomainAction', err, { slug: biz.slug, action });
      await notice({ title: 'Domain update failed', description: 'Failed to update domain status.', tone: 'error' });
    } finally {
      setActionLoading(prev => ({ ...prev, [key]: false }));
    }
  };

  const handleToggleAds = async (biz) => {
    const newValue = biz.ads_enabled === false;

    const confirmed = await confirm({
      title: `${newValue ? 'Enable' : 'Disable'} ads for "${biz.name}"?`,
      description: newValue
        ? 'Ads will show on this business storefront again.'
        : 'This business storefront will stop showing ads while disabled.',
      confirmLabel: newValue ? 'Enable ads' : 'Disable ads',
      tone: newValue ? 'primary' : 'danger',
    });
    if (!confirmed) return;

    const key = 'ads-' + biz.slug;
    setActionLoading(prev => ({ ...prev, [key]: true }));
    try {
      await safeFetch('/.netlify/functions/admin-businesses', {
        method: 'POST',
        body: JSON.stringify({
          slug: biz.slug,
          action: 'update',
          data: { ads_enabled: newValue },
        }),
      });
      await fetchBusinesses();
    } catch (err) {
      logError('handleToggleAds', err, { slug: biz.slug, newValue });
      await notice({ title: 'Update failed', description: 'Failed to update ads setting.', tone: 'error' });
    } finally {
      setActionLoading(prev => ({ ...prev, [key]: false }));
    }
  };

  // ─── Return ──────────────────────────────────────────────
  return {
    activeTab, setActiveTab,
    loading, error,
    stats, revenue, growthData, geoData, churnData,
    businesses, affiliates, failedPayouts, logs, transactions, settings, health,
    businessFilter, setBusinessFilter,
    businessTypeFilter, setBusinessTypeFilter,
    subscriptionFilter, setSubscriptionFilter,
    search, setSearch,
    page, setPage,
    totalPages,
    selectedSlugs, setSelectedSlugs,
    logLevel, setLogLevel,
    showReferralModal, setShowReferralModal,
    selectedAffiliate, setSelectedAffiliate,
    affiliateReferrals,
    manualPayoutAffiliate, setManualPayoutAffiliate,
    manualPayoutAmount, setManualPayoutAmount,
    manualPayoutReason, setManualPayoutReason,
    commissionOverride,
    manualSlug, setManualSlug,
    manualAmount, setManualAmount,
    manualNote, setManualNote,
    manualLoading,
    reportStart, setReportStart,
    reportEnd, setReportEnd,
    reportMetrics, setReportMetrics,
    reportResult,
    actionLoading,
    selectedBusiness,
    showEditModal, setShowEditModal,
    editForm, setEditForm,
    fetchStats, fetchRevenue, fetchGrowth, fetchGeo, fetchChurn,
    fetchBusinesses, fetchAffiliates, fetchFailedPayouts, fetchLogs, fetchTransactions,
    fetchSettings, fetchHealth, fetchAffiliateReferrals,
    handleBusinessAction, handleBulkAction, handleRetryPayout,
    handleEditBusiness, handleSaveEdit,
    handleManualPayment, toggleSetting, generateReport,
    handleManualPayout, handleCommissionOverride, handleRefund,
    handleAffiliateVerify,
    handleDomainAction,
    handleToggleAds,
    loadData,
    exportCSV,
  };
}
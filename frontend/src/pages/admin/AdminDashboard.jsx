import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiShield, FiUsers, FiClock, FiDollarSign, FiCheckCircle,
  FiXCircle, FiAlertTriangle, FiSend, FiCopy, FiExternalLink,
  FiRefreshCw, FiLogOut, FiSearch, FiCheck, FiLock, FiGlobe, FiLayers,
  FiUserPlus, FiKey, FiActivity, FiEye, FiSmartphone, FiSun, FiMoon, FiGrid,
  FiMail, FiPhone, FiCalendar, FiCreditCard, FiFileText
} from 'react-icons/fi';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import { useTheme } from '../../context/ThemeContext';
import GlassSelect from '../../components/GlassSelect';
import './AdminDashboard.css';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { showConfirm } = useUiFeedback();
  const { theme, toggleTheme } = useTheme();
  const [admin, setAdmin] = useState(null);
  const [stats, setStats] = useState(null);
  const [pendingTenants, setPendingTenants] = useState([]);
  const [allTenants, setAllTenants] = useState([]);
  const [buyersAudit, setBuyersAudit] = useState({ summary: {}, tickets: [] });
  const [historyLogs, setHistoryLogs] = useState([]);
  const [historyFilter, setHistoryFilter] = useState('ALL');
  const [historySearch, setHistorySearch] = useState('');
  const [wrConfig, setWrConfig] = useState({ enabled: true, maxConcurrent: 50, totalActive: 0, totalWaiting: 0 });
  const [wrMaxInput, setWrMaxInput] = useState('50');
  const [wrSaving, setWrSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'audit' | 'pending' | 'tenants' | 'packages'

  // Buyer Audit filter & detail modal state
  const [auditSearch, setAuditSearch] = useState('');
  const [auditRiskFilter, setAuditRiskFilter] = useState('ALL'); // 'ALL' | 'ISSUES' | 'HIGH' | 'SAFE'
  const [auditTenantFilter, setAuditTenantFilter] = useState('');
  const [selectedAudit, setSelectedAudit] = useState(null);

  // Create Tenant Account & Reset Password Modal state
  const [createTenantModal, setCreateTenantModal] = useState(false);
  const [newTenantForm, setNewTenantForm] = useState({
    name: '', email: '', domain_name: '', tenant_username: '', password: '', package_id: 'PACKAGE_1'
  });
  const [creatingTenant, setCreatingTenant] = useState(false);
  const [createTenantError, setCreateTenantError] = useState('');
  const [credentialModal, setCredentialModal] = useState(null);
  const [credCopied, setCredCopied] = useState(false);

  // Provisioning Modal State
  const [provisionModal, setProvisionModal] = useState(false);
  const [selectedApplicant, setSelectedApplicant] = useState(null);
  const [customDomainInput, setCustomDomainInput] = useState('');
  const [manualMode, setManualMode] = useState(false);
  const [subdomainInput, setSubdomainInput] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [provisionError, setProvisionError] = useState('');

  // Reject Modal State
  const [rejectModal, setRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectError, setRejectError] = useState('');

  // EO Detail Modal State
  const [detailModal, setDetailModal] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Block Modal State
  const [blockModal, setBlockModal] = useState(false);
  const [blockTarget, setBlockTarget] = useState(null);
  const [blockReason, setBlockReason] = useState('');
  const [blockNote, setBlockNote] = useState('');
  const [isBlocking, setIsBlocking] = useState(false);
  const [blockError, setBlockError] = useState('');

  // Dispatch Confirmation Modal State
  const [dispatchModal, setDispatchModal] = useState(false);
  const [dispatchData, setDispatchData] = useState(null);
  const [copied, setCopied] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendError, setResendError] = useState('');

  // Filter state for All Tenants tab
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const adminData = localStorage.getItem('lordaltren-admin');
    const adminToken = localStorage.getItem('lordaltren-admin-token');
    if (!adminToken) {
      navigate('/admin/login');
      return;
    }
    if (adminData) {
      setAdmin(JSON.parse(adminData));
    }
    fetchData();
  }, [navigate]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3200);
  };

  const fetchData = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setLoading(true);
    try {
      const ts = { params: { _t: Date.now() } };
      const [statsRes, pendingRes, tenantsRes, auditRes, wrRes, historyRes] = await Promise.all([
        api.get('/admin/stats', ts),
        api.get('/admin/pending', ts),
        api.get('/admin/tenants', ts),
        api.get('/admin/buyers-audit', ts).catch(() => ({ data: { data: { summary: {}, tickets: [] } } })),
        api.get('/admin/waiting-room/config', ts).catch(() => ({ data: { data: null } })),
        api.get('/admin/history', ts).catch(() => ({ data: { data: [] } }))
      ]);

      setStats(statsRes.data.data);
      setPendingTenants(pendingRes.data.data || []);
      setAllTenants(tenantsRes.data.data || []);
      setBuyersAudit(auditRes.data?.data || { summary: {}, tickets: [] });
      setHistoryLogs(historyRes.data?.data || []);
      if (wrRes.data?.data) {
        setWrConfig(wrRes.data.data);
        setWrMaxInput(String(wrRes.data.data.maxConcurrent ?? 50));
      }
      setLastUpdated(new Date());
      if (isManual) showToast('✅ Semua data Super Admin berhasil diperbarui!');
    } catch (err) {
      console.error('Fetch admin data error:', err);
      if (isManual) showToast('⚠️ Gagal refresh data: ' + (err.response?.data?.message || err.message));
      if (err.response?.status === 401 || err.response?.status === 403) {
        navigate('/admin/login');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleCreateTenantSubmit = async (e) => {
    e.preventDefault();
    setCreateTenantError('');
    setCreatingTenant(true);
    try {
      const res = await api.post('/admin/tenants/create-account', newTenantForm);
      if (res.data.success) {
        setCreateTenantModal(false);
        setNewTenantForm({ name: '', email: '', domain_name: '', tenant_username: '', password: '', package_id: 'PACKAGE_1' });
        setCredentialModal({ title: 'Akun Tenant Berhasil Dibuat!', ...res.data.data });
        fetchData();
      }
    } catch (err) {
      setCreateTenantError(err.response?.data?.message || 'Gagal membuat akun tenant');
    } finally {
      setCreatingTenant(false);
    }
  };

  const handleUpdateWaitingRoom = async (nextEnabled, nextMax) => {
    setWrSaving(true);
    try {
      const res = await api.put('/admin/waiting-room/config', {
        enabled: nextEnabled,
        maxConcurrent: parseInt(nextMax, 10) || 50,
      });
      if (res.data?.success && res.data.data) {
        setWrConfig(res.data.data);
        setWrMaxInput(String(res.data.data.maxConcurrent));
        showToast(`✅ Waiting List diperbarui (${res.data.data.enabled ? `Aktif • Maks ${res.data.data.maxConcurrent} pengunjung` : 'Nonaktif'})`);
      }
    } catch (err) {
      showToast('⚠️ ' + (err.response?.data?.message || 'Gagal memperbarui Waiting List'));
    } finally {
      setWrSaving(false);
    }
  };

  const handleResetTenantPassword = async (t) => {
    const ok = await showConfirm({
      title: 'Reset Password Tenant?',
      message: `Reset password untuk akun tenant "${t.business_name}"? Password sementara baru akan dibuat.`,
      confirmText: 'Ya, Reset Password',
      cancelText: 'Batal',
      variant: 'warning'
    });
    if (!ok) return;
    try {
      const res = await api.post(`/admin/tenants/${t.tenant_id}/reset-password`);
      if (res.data.success) {
        setCredentialModal({ title: 'Password Tenant Berhasil Direset!', ...res.data.data });
        showToast(`🔑 Password ${t.business_name} berhasil direset!`);
      }
    } catch (err) {
      showToast('⚠️ ' + (err.response?.data?.message || 'Gagal reset password tenant'));
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  // Open Provisioning Modal — backend auto-generates @ordaldalam.in username +
  // random temp password on approve; manual override optional.
  const openProvisionModal = (applicant) => {
    setSelectedApplicant(applicant);
    setProvisionError('');
    setManualMode(false);

    const rawClean = (applicant.business_name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 20);

    setSubdomainInput('');
    setUsernameInput('');
    setPasswordInput('');
    setCustomDomainInput('');
    setProvisionModal(true);
    void rawClean;
  };

  // Submit Provisioning (auto mode: empty body -> backend generates everything)
  const handleProvisionSubmit = async (e) => {
    e.preventDefault();
    setProvisionError('');
    setIsProvisioning(true);

    try {
      const body = manualMode
        ? {
            subdomain: subdomainInput || undefined,
            username: usernameInput || undefined,
            temporary_password: passwordInput || undefined,
            custom_domain: customDomainInput || undefined
          }
        : { custom_domain: customDomainInput || undefined };
      const res = await api.post(`/admin/tenants/${selectedApplicant.tenant_id}/provision`, body);

      setProvisionModal(false);
      setDispatchData(res.data.data);
      setDispatchModal(true);
      fetchData(); // Refresh lists
    } catch (err) {
      if (err.response?.status === 409 || err.response?.data?.code === 'ALREADY_PROVISIONED') {
        setProvisionModal(false);
        setToastMsg(`Tenant ${selectedApplicant.business_name} sudah berstatus ACTIVE. Daftar diperbarui.`);
        setTimeout(() => setToastMsg(''), 4000);
        fetchData();
      } else {
        setProvisionError(err.response?.data?.message || 'Gagal memprovisi tenant.');
      }
    } finally {
      setIsProvisioning(false);
    }
  };

  // Resend approval email — mints a FRESH temp password server-side
  // (original is unrecoverable bcrypt hash) and emails it to the EO.
  const handleResendEmail = async () => {
    if (!dispatchData?.tenant_id) return;
    setResendError('');
    setResendLoading(true);
    try {
      const res = await api.post(`/admin/tenants/${dispatchData.tenant_id}/resend-approval`);
      setDispatchData((prev) => ({ ...prev, ...res.data.data }));
      fetchData();
    } catch (err) {
      setResendError(err.response?.data?.message || 'Gagal mengirim ulang email.');
    } finally {
      setResendLoading(false);
    }
  };

  // Reject registration
  const openRejectModal = (applicant) => {
    setSelectedApplicant(applicant);
    setRejectReason('');
    setRejectError('');
    setRejectModal(true);
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    setRejectError('');
    setIsRejecting(true);
    try {
      await api.post(`/admin/tenants/${selectedApplicant.tenant_id}/reject`, {
        reason: rejectReason || undefined
      });
      setRejectModal(false);
      setProvisionModal(false);
      fetchData();
    } catch (err) {
      setRejectError(err.response?.data?.message || 'Gagal mereject pendaftaran.');
    } finally {
      setIsRejecting(false);
    }
  };

  // EO Detail
  const openDetailModal = async (t) => {
    setDetailModal(true);
    setDetailLoading(true);
    setDetailData(null);
    try {
      const res = await api.get(`/admin/tenants/${t.tenant_id}`);
      setDetailData(res.data.data);
    } catch (err) {
      setDetailData({ error: err.response?.data?.message || 'Gagal memuat detail EO.' });
    } finally {
      setDetailLoading(false);
    }
  };

  // Block / Reactivate EO
  const openBlockModal = (t) => {
    setBlockTarget(t);
    setBlockReason('');
    setBlockNote('');
    setBlockError('');
    setBlockModal(true);
  };

  const handleBlockSubmit = async (e) => {
    e.preventDefault();
    setBlockError('');
    setIsBlocking(true);
    try {
      await api.put(`/admin/tenants/${blockTarget.tenant_id}/status`, {
        status: 'BLOCKED',
        reason: blockReason,
        note: blockNote || undefined
      });
      setBlockModal(false);
      fetchData();
    } catch (err) {
      setBlockError(err.response?.data?.message || 'Gagal memblokir EO.');
    } finally {
      setIsBlocking(false);
    }
  };

  const handleReactivate = async (t) => {
    try {
      await api.put(`/admin/tenants/${t.tenant_id}/status`, { status: 'ACTIVE' });
      fetchData();
    } catch (err) {
      console.error('Reactivate error:', err.response?.data?.message || err.message);
    }
  };

  const copyDispatchMessage = () => {
    if (dispatchData?.dispatch?.message) {
      navigator.clipboard.writeText(dispatchData.dispatch.message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const formatCurrency = (val) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(val || 0);

  const filteredTenants = allTenants.filter(t => {
    const matchesStatus = !statusFilter || t.tenant_status === statusFilter;
    const matchesSearch = !searchQuery ||
      t.business_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.domain_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.email?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const filteredAuditTickets = (buyersAudit.tickets || []).filter((item) => {
    if (auditRiskFilter === 'ISSUES' && (!item.issues || item.issues.length === 0)) return false;
    if (auditRiskFilter === 'HIGH' && item.risk_level !== 'HIGH') return false;
    if (auditRiskFilter === 'SAFE' && item.risk_level !== 'SAFE') return false;
    if (auditTenantFilter && item.tenant_id !== auditTenantFilter) return false;
    if (auditSearch.trim()) {
      const q = auditSearch.toLowerCase();
      const hay = [
        item.customer_name, item.customer_email, item.customer_phone,
        item.qr_code_hash, item.event_name, item.tenant_name,
        item.scanner_name, item.order_id, item.ticket_status
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="adm-shell">
      {/* Floating Frosted Glass Pill Side Rail */}
      <aside className="adm-rail">
        <div className="adm-rail-orb" title="L'OrdalTre.in Super Admin">
          <FiShield size={20} />
        </div>

        <nav className="adm-rail-nav">
          <button
            type="button"
            className={`adm-rail-btn ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
            data-tooltip="Overview & Traffic Guard"
          >
            <FiGrid size={19} />
          </button>

          <button
            type="button"
            className={`adm-rail-btn ${activeTab === 'audit' ? 'active' : ''}`}
            onClick={() => setActiveTab('audit')}
            data-tooltip="Audit Pembeli & Anti-Kecurangan"
          >
            <FiActivity size={19} />
            {(buyersAudit.summary?.flagged_issues || 0) > 0 && (
              <span className="adm-rail-dot-badge">{buyersAudit.summary.flagged_issues}</span>
            )}
          </button>

          <button
            type="button"
            className={`adm-rail-btn ${activeTab === 'pending' ? 'active' : ''}`}
            onClick={() => setActiveTab('pending')}
            data-tooltip="Pending Approvals"
          >
            <FiClock size={19} />
            {pendingTenants.length > 0 && (
              <span className="adm-rail-dot-badge" style={{ background: '#eab308', color: '#0f172a' }}>
                {pendingTenants.length}
              </span>
            )}
          </button>

          <button
            type="button"
            className={`adm-rail-btn ${activeTab === 'tenants' ? 'active' : ''}`}
            onClick={() => setActiveTab('tenants')}
            data-tooltip={`Akun Tenant (${allTenants.length})`}
          >
            <FiUsers size={19} />
          </button>

          <button
            type="button"
            className={`adm-rail-btn ${activeTab === 'packages' ? 'active' : ''}`}
            onClick={() => setActiveTab('packages')}
            data-tooltip="Paket & Limit Aturan"
          >
            <FiLayers size={19} />
          </button>

          <button
            type="button"
            className={`adm-rail-btn ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
            data-tooltip="Riwayat Aktivitas"
          >
            <FiFileText size={19} />
          </button>
        </nav>

        <div className="adm-rail-footer">
          <button
            type="button"
            className="adm-rail-btn"
            onClick={toggleTheme}
            data-tooltip={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
          >
            {theme === 'dark' ? <FiSun size={18} /> : <FiMoon size={18} />}
          </button>
          <button
            type="button"
            className="adm-rail-btn"
            onClick={handleLogout}
            data-tooltip="Keluar"
            style={{ color: '#ef4444' }}
          >
            <FiLogOut size={18} />
          </button>
        </div>
      </aside>

      <div className="adm-content-col">
      {toastMsg && (
        <div style={{
          position: 'fixed',
          top: '76px',
          right: '24px',
          zIndex: 9999,
          background: '#0f172a',
          color: '#ffffff',
          padding: '12px 18px',
          borderRadius: '12px',
          fontSize: '13px',
          fontWeight: '600',
          boxShadow: '0 12px 32px rgba(15, 23, 42, 0.25)',
          border: '1px solid rgba(94, 173, 182, 0.4)'
        }}>
          {toastMsg}
        </div>
      )}
      {/* Top Navbar */}
      <header className="adm-header">
        <div className="adm-brand">
          <div className="adm-brand-icon">
            <FiShield size={21} />
          </div>
          <div>
            <h1 className="adm-brand-title">
              <span>L'OrdalTre.in</span>
              <span className="adm-role-pill">SUPER ADMIN</span>
            </h1>
            <span className="adm-brand-sub">
              Anti-Fraud Audit, Credential Provisioning & Tenant Control Center
            </span>
          </div>
        </div>

        <div className="adm-header-actions">
          <button
            type="button"
            className="adm-btn-ghost"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
          >
            {theme === 'dark' ? <><FiSun size={14} /> Mode Terang</> : <><FiMoon size={14} /> Mode Gelap</>}
          </button>

          <button
            type="button"
            className="adm-btn-ghost"
            onClick={() => fetchData(true)}
            disabled={loading || refreshing}
          >
            <FiRefreshCw size={14} className={(loading || refreshing) ? 'animate-spin' : ''} />
            <span>{(loading || refreshing) ? 'Memuat...' : 'Refresh Data'}</span>
            {lastUpdated && !loading && (
              <span style={{ fontSize: '10.5px', opacity: 0.7 }}>
                ({lastUpdated.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })})
              </span>
            )}
          </button>

          <div className="adm-admin-chip">
            <span className="adm-dot-online" />
            <span>{admin?.username || 'superadmin'}</span>
          </div>

          <button type="button" className="adm-btn-logout" onClick={handleLogout}>
            <FiLogOut size={15} /> Keluar
          </button>
        </div>
      </header>

      {/* Main Content — 1 Side Nav Icon = 1 Dedicated Module */}
      <main className="adm-main">
        {/* Mobile-only module switcher (on desktop, left glass rail controls navigation) */}
        <div className="adm-tabs adm-mobile-tabs">
          <button onClick={() => setActiveTab('overview')} className={`adm-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}>
            <FiGrid size={15} /> Overview
          </button>
          <button onClick={() => setActiveTab('audit')} className={`adm-tab-btn ${activeTab === 'audit' ? 'active' : ''}`}>
            <FiActivity size={15} /> Audit Pembeli
          </button>
          <button onClick={() => setActiveTab('pending')} className={`adm-tab-btn ${activeTab === 'pending' ? 'active' : ''}`}>
            <FiClock size={15} /> Pending ({pendingTenants.length})
          </button>
          <button onClick={() => setActiveTab('tenants')} className={`adm-tab-btn ${activeTab === 'tenants' ? 'active' : ''}`}>
            <FiUsers size={15} /> Tenant ({allTenants.length})
          </button>
          <button onClick={() => setActiveTab('packages')} className={`adm-tab-btn ${activeTab === 'packages' ? 'active' : ''}`}>
            <FiLayers size={15} /> Paket
          </button>
          <button onClick={() => setActiveTab('history')} className={`adm-tab-btn ${activeTab === 'history' ? 'active' : ''}`}>
            <FiFileText size={15} /> Riwayat
          </button>
        </div>

        {/* MODULE 0: OVERVIEW & TRAFFIC GUARD */}
        {activeTab === 'overview' && (
        <div className="animate-fadeInUp">
          <div className="adm-module-head">
            <h2>Overview Platform</h2>
            <p>Ringkasan performa SaaS, status antrean, dan kontrol Ruang Tunggu Virtual secara real-time.</p>
          </div>
        {/* KPI Stats Cards Grid */}
        <div className="adm-kpi-grid">
          {/* Pending Approvals Card */}
          <div className="glass-card" style={{
            padding: '20px',
            border: pendingTenants.length > 0 ? '1px solid rgba(234, 179, 8, 0.5)' : '1px solid var(--border-glass)',
            background: pendingTenants.length > 0 ? 'rgba(234, 179, 8, 0.06)' : undefined
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '600' }}>ANTREAN PROVISI</span>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(234, 179, 8, 0.15)',
                color: '#eab308',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <FiClock size={16} />
              </div>
            </div>
            <div style={{ fontSize: '28px', fontWeight: '800', color: pendingTenants.length > 0 ? '#eab308' : 'var(--text-primary)' }}>
              {pendingTenants.length}
            </div>
            <span style={{ fontSize: '11px', color: pendingTenants.length > 0 ? '#facc15' : 'var(--text-muted)' }}>
              {pendingTenants.length > 0 ? 'Perlu tindakan Super Admin Segera' : 'Semua tenant telah diprovisi'}
            </span>
          </div>

          {/* Active Tenants Card */}
          <div className="glass-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '600' }}>TENANT AKTIF</span>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(34, 197, 94, 0.15)',
                color: '#22c55e',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <FiCheckCircle size={16} />
              </div>
            </div>
            <div style={{ fontSize: '28px', fontWeight: '800' }}>
              {stats?.tenants?.active_tenants || 0}
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Total terdaftar: {stats?.tenants?.total_tenants || 0} tenant
            </span>
          </div>

          {/* Revenue Card */}
          <div className="glass-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '600' }}>PENDAPATAN SAAS</span>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(59, 130, 246, 0.15)',
                color: '#3b82f6',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <FiDollarSign size={16} />
              </div>
            </div>
            <div style={{ fontSize: '22px', fontWeight: '800', color: 'var(--accent-primary)' }}>
              {formatCurrency(stats?.revenue?.total_revenue)}
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {stats?.revenue?.paid_invoices || 0} invoice berlangganan terbayar
            </span>
          </div>

          {/* Active Events across platform */}
          <div className="glass-card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '600' }}>EVENT AKTIF PLATFORM</span>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(155, 122, 240, 0.15)',
                color: '#9b7af0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <FiLayers size={16} />
              </div>
            </div>
            <div style={{ fontSize: '28px', fontWeight: '800' }}>
              {stats?.platform?.active_events || 0}
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {stats?.platform?.total_tickets_issued || 0} tiket diterbitkan
            </span>
          </div>
        </div>

        {/* Virtual Waiting Room (Waiting List) Traffic Control Bar */}
        <div className="glass-card" style={{
          padding: '16px 20px',
          marginBottom: '22px',
          borderRadius: 'var(--radius-lg)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
          borderLeft: `4px solid ${wrConfig.enabled ? '#22c55e' : '#94a3b8'}`
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '14px' }}>
              <FiClock size={16} color="var(--accent-primary)" />
              <span>Ruang Tunggu Virtual (Waiting List Traffic Guard)</span>
              <span style={{
                padding: '2px 8px',
                borderRadius: '99px',
                fontSize: '11px',
                fontWeight: '700',
                background: wrConfig.enabled ? 'rgba(34, 197, 94, 0.14)' : 'rgba(148, 163, 184, 0.18)',
                color: wrConfig.enabled ? '#15803d' : 'var(--text-secondary)'
              }}>
                {wrConfig.enabled ? 'AKTIF' : 'NONAKTIF'}
              </span>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '3px' }}>
              Saat ini: <strong>{wrConfig.totalActive}</strong> pengunjung aktif • <strong>{wrConfig.totalWaiting}</strong> sedang antre • Batas: <strong>{wrConfig.maxConcurrent}</strong> orang/event
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-secondary)' }}>
              <span>Maks Aktif:</span>
              <input
                type="number"
                min={1}
                max={100000}
                value={wrMaxInput}
                onChange={(e) => setWrMaxInput(e.target.value)}
                style={{
                  width: '74px',
                  padding: '6px 8px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-glass)',
                  background: 'var(--bg-primary)',
                  color: 'var(--text-primary)',
                  fontSize: '12.5px',
                  fontWeight: '700'
                }}
              />
            </label>
            <button
              type="button"
              className="btn-outline"
              disabled={wrSaving}
              onClick={() => handleUpdateWaitingRoom(wrConfig.enabled, wrMaxInput)}
              style={{ padding: '7px 12px', fontSize: '12px' }}
            >
              Simpan Batas
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={wrSaving}
              onClick={() => handleUpdateWaitingRoom(!wrConfig.enabled, wrMaxInput)}
              style={{
                padding: '7px 14px',
                fontSize: '12px',
                background: wrConfig.enabled ? '#64748b' : undefined
              }}
            >
              {wrConfig.enabled ? 'Nonaktifkan' : 'Aktifkan'}
            </button>
          </div>
        </div>
        </div>
        )}

        {/* MODULE 1: Buyer Audit & Anti-Fraud Monitoring */}
        {activeTab === 'audit' && (
          <div className="animate-fadeInUp">
            <div className="adm-module-head">
              <h2>Audit Pembeli & Anti-Kecurangan</h2>
              <p>Pantau setiap transaksi tiket, petugas staff yang melakukan scan, dan deteksi otomatis anomali/kecurangan.</p>
            </div>
            {/* Audit KPI Strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '18px' }}>
              <div className="glass-card" style={{ padding: '16px 18px', borderRadius: 'var(--radius-lg)' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Total Tiket Diaudit</div>
                <div style={{ fontSize: '24px', fontWeight: '800', marginTop: '4px' }}>{buyersAudit.summary?.total_tickets || 0}</div>
              </div>
              <div className="glass-card" style={{ padding: '16px 18px', borderRadius: 'var(--radius-lg)' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Sudah Check-In (Gate)</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#2563eb', marginTop: '4px' }}>{buyersAudit.summary?.checked_in || 0}</div>
              </div>
              <div className="glass-card" style={{ padding: '16px 18px', borderRadius: 'var(--radius-lg)', borderLeft: '3px solid #f59e0b' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Terdeteksi Anomali / Masalah</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#d97706', marginTop: '4px' }}>{buyersAudit.summary?.flagged_issues || 0}</div>
              </div>
              <div className="glass-card" style={{ padding: '16px 18px', borderRadius: 'var(--radius-lg)', borderLeft: '3px solid #ef4444' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Risiko Tinggi (Indikasi Curang)</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#dc2626', marginTop: '4px' }}>{buyersAudit.summary?.high_risk || 0}</div>
              </div>
            </div>

            {/* Audit Filter Bar */}
            <div className="adm-filter-bar">
              <div className="adm-search-box">
                <FiSearch size={16} color="var(--text-tertiary)" />
                <input
                  type="text"
                  placeholder="Cari nama pembeli, email, QR, nama staff scanner, event..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                />
              </div>

              <GlassSelect
                value={auditRiskFilter}
                onChange={setAuditRiskFilter}
                options={[
                  { value: 'ALL', label: 'Semua Kondisi Audit', dotColor: '#64748b' },
                  { value: 'ISSUES', label: 'Ada Masalah / Anomali', dotColor: '#f59e0b' },
                  { value: 'HIGH', label: 'Risiko Tinggi (Curang)', dotColor: '#ef4444' },
                  { value: 'SAFE', label: 'Aman / Normal', dotColor: '#22c55e' },
                ]}
              />

              <GlassSelect
                value={auditTenantFilter}
                onChange={setAuditTenantFilter}
                options={[
                  { value: '', label: 'Semua Tenant (EO)' },
                  ...allTenants.map((t) => ({ value: t.tenant_id, label: t.business_name })),
                ]}
              />
            </div>

            {/* Audit Table */}
            <div className="adm-table-card">
              <div className="adm-table-scroll">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Pembeli & Kontak</th>
                      <th>Event & EO</th>
                      <th>Tiket & Pembayaran</th>
                      <th>Petugas Scanner (Siapa yang Scan)</th>
                      <th>Status Audit / Masalah</th>
                      <th style={{ textAlign: 'right' }}>Aksi</th>
                    </tr>
                  </thead>
                <tbody>
                  {filteredAuditTickets.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        Belum ada data tiket pembeli yang cocok dengan filter audit.
                      </td>
                    </tr>
                  ) : filteredAuditTickets.map((item) => (
                    <tr key={item.ticket_id} style={{ borderBottom: '1px solid var(--border-glass)' }}>
                      <td style={{ padding: '13px 14px' }}>
                        <div style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{item.customer_name}</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>{item.customer_email}</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-tertiary)' }}>{item.customer_phone || '—'}</div>
                      </td>
                      <td style={{ padding: '13px 14px' }}>
                        <div style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{item.event_name}</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--accent-primary)', fontWeight: '600' }}>
                          {item.tier_name} • {formatCurrency(item.unit_price)}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>EO: {item.tenant_name}</div>
                      </td>
                      <td style={{ padding: '13px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                          <code style={{ fontSize: '11px', padding: '2px 6px', borderRadius: '5px', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontWeight: '600' }}>
                            {item.qr_code_hash}
                          </code>
                          <span style={{
                            padding: '2px 7px',
                            borderRadius: '99px',
                            fontSize: '10.5px',
                            fontWeight: '700',
                            background: item.ticket_status === 'USED' ? 'rgba(37, 99, 235, 0.14)' : item.ticket_status === 'VALID' ? 'rgba(22, 163, 74, 0.14)' : 'rgba(220, 38, 38, 0.14)',
                            color: item.ticket_status === 'USED' ? '#2563eb' : item.ticket_status === 'VALID' ? '#15803d' : '#dc2626'
                          }}>
                            {item.ticket_status}
                          </span>
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                          Order: <strong>{item.order_status}</strong> ({item.payment_method || 'QRIS'})
                        </div>
                      </td>
                      <td style={{ padding: '13px 14px' }}>
                        {item.scanner_name ? (
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', color: 'var(--text-primary)' }}>
                              <FiSmartphone size={13} color="var(--accent-primary)" />
                              <span>{item.scanner_name}</span>
                              <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '4px', background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}>
                                {item.scanner_role || 'SCANNER'}
                              </span>
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                              {item.scanned_at ? new Date(item.scanned_at).toLocaleString('id-ID') : '—'} • {item.scan_mode || 'ONLINE'} ({item.scan_count}x scan)
                            </div>
                          </div>
                        ) : (
                          <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                            Belum di-scan staff
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '13px 14px' }}>
                        {item.issues && item.issues.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {item.issues.map((iss, idx) => (
                              <span key={idx} style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontSize: '11px',
                                fontWeight: '700',
                                width: 'fit-content',
                                background: iss.severity === 'HIGH' ? 'rgba(220, 38, 38, 0.14)' : 'rgba(217, 119, 6, 0.14)',
                                color: iss.severity === 'HIGH' ? '#dc2626' : '#b45309',
                                border: `1px solid ${iss.severity === 'HIGH' ? 'rgba(220, 38, 38, 0.3)' : 'rgba(217, 119, 6, 0.3)'}`
                              }}>
                                <FiAlertTriangle size={11} /> {iss.label}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '3px 9px',
                            borderRadius: '99px',
                            fontSize: '11px',
                            fontWeight: '700',
                            background: 'rgba(22, 163, 74, 0.12)',
                            color: '#15803d',
                            border: '1px solid rgba(22, 163, 74, 0.28)'
                          }}>
                            <FiCheckCircle size={11} /> AMAN
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '13px 14px', textAlign: 'right' }}>
                        <button
                          type="button"
                          className="adm-btn-sm"
                          onClick={() => setSelectedAudit(item)}
                        >
                          <FiEye size={13} /> Detail Audit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        )}

        {/* MODULE 2: Pending Approvals Queue */}
        {activeTab === 'pending' && (
          <div className="animate-fadeInUp">
            <div className="adm-module-head">
              <h2>Antrean Pending Approvals</h2>
              <p>Verifikasi pendaftaran Event Organizer baru, setujui akun otomatis, atau tolak pengajuan.</p>
            </div>
            <div style={{
              background: 'rgba(94, 173, 182, 0.05)',
              border: '1px solid rgba(94, 173, 182, 0.2)',
              borderRadius: 'var(--radius-md)',
              padding: '14px 18px',
              marginBottom: '20px',
              fontSize: '13px',
              color: 'var(--text-secondary)',
              lineHeight: 1.5
            }}>
              <strong>📌 Alur Kerja Super Admin:</strong> Di bawah ini adalah daftar pemesan (Budi & EO lainnya) yang telah mengisi formulir publik dan membayar langganan.
              Sebagai Super Admin, klik tombol <strong>"Provisi Kredensial & Setujui"</strong> untuk menetapkan subdomain unik, membuat username & kata sandi sementara, serta mengirimkan pesan dispatch ke WhatsApp & Email mereka.
            </div>

            {pendingTenants.length === 0 ? (
              <div className="glass-card" style={{ padding: '48px', textAlign: 'center' }}>
                <FiCheckCircle size={48} style={{ color: '#22c55e', marginBottom: '14px' }} />
                <h3 style={{ fontSize: '18px', fontWeight: '600', marginBottom: '6px' }}>
                  Tidak ada antrean pending!
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '13px', maxWidth: '400px', margin: '0 auto 16px' }}>
                  Semua permohonan onboarding telah disetujui dan diprovisi oleh Super Admin.
                </p>
                <a
                  href="/#pricing"
                  target="_blank"
                  rel="noreferrer"
                  className="btn-outline"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  <FiExternalLink size={14} /> Buat Demo Onboarding Baru di Landing Page
                </a>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '16px' }}>
                {pendingTenants.map((applicant) => (
                  <div
                    key={applicant.tenant_id}
                    className="glass-card"
                    style={{
                      padding: '24px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '16px',
                      borderLeft: '4px solid #eab308'
                    }}
                  >
                    <div className="adm-pending-info">
                      <div className="adm-pending-head">
                        <h3 className="adm-pending-title">
                          {applicant.business_name}
                        </h3>
                        <span className="adm-st-badge adm-st-pending">
                          PENDING PROVISION
                        </span>
                        <span className="adm-pending-pkg-pill">
                          {applicant.package_id} · Maks {applicant.max_event_limit} Event
                        </span>
                      </div>

                      <div className="adm-pending-meta">
                        <a
                          href={`mailto:${applicant.email}`}
                          className="adm-meta-chip adm-meta-link"
                          title="Kirim Email ke EO"
                        >
                          <FiMail size={14} className="adm-meta-ico" />
                          <span className="adm-meta-lbl">Email</span>
                          <strong>{applicant.email}</strong>
                        </a>
                        <a
                          href={`https://wa.me/${String(applicant.whatsapp_number || '').replace(/\D/g, '').replace(/^0/, '62')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="adm-meta-chip adm-meta-link"
                          title="Hubungi via WhatsApp"
                        >
                          <FiPhone size={14} className="adm-meta-ico" />
                          <span className="adm-meta-lbl">WhatsApp</span>
                          <strong>{applicant.whatsapp_number}</strong>
                        </a>
                        <div className="adm-meta-chip">
                          <FiCalendar size={14} className="adm-meta-ico" />
                          <span className="adm-meta-lbl">Durasi</span>
                          <strong>{applicant.rental_days_bought} Hari</strong>
                        </div>
                        <div className="adm-meta-chip adm-meta-highlight">
                          <FiCreditCard size={14} className="adm-meta-ico" />
                          <span className="adm-meta-lbl">Pembayaran</span>
                          <strong>{formatCurrency(applicant.amount_paid)}</strong>
                        </div>
                      </div>

                      <div className="adm-pending-time">
                        <FiClock size={12} />
                        <span>Diajukan pada {new Date(applicant.created_at).toLocaleString('id-ID')}</span>
                      </div>
                    </div>

                    <div className="adm-pending-actions">
                      <button
                        type="button"
                        className="btn-primary adm-pending-btn-approve"
                        onClick={() => openProvisionModal(applicant)}
                      >
                        <FiShield size={15} /> Setujui (Auto @ordaldalam.in)
                      </button>
                      <button
                        type="button"
                        className="adm-pending-btn-reject"
                        onClick={() => openRejectModal(applicant)}
                      >
                        <FiXCircle size={15} /> Tolak
                      </button>
                      <button
                        type="button"
                        className="adm-pending-btn-detail"
                        onClick={() => openDetailModal(applicant)}
                      >
                        <FiEye size={15} /> Detail EO
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* MODULE 3: All Tenants Directory */}
        {activeTab === 'tenants' && (
          <div className="animate-fadeInUp">
            <div className="adm-module-head">
              <h2>Manajemen Akun Tenant (EO)</h2>
              <p>Buat akun EO baru, reset password, lihat detail kuota & subdomain, atau blokir/aktifkan akun.</p>
            </div>
            {/* Filter Bar */}
            <div className="adm-filter-bar">
              <div className="adm-search-box">
                <FiSearch size={16} color="var(--text-tertiary)" />
                <input
                  type="text"
                  placeholder="Cari nama bisnis, subdomain, atau email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <GlassSelect
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: '', label: 'Semua Status', dotColor: '#64748b' },
                  { value: 'ACTIVE', label: 'ACTIVE', dotColor: '#22c55e' },
                  { value: 'PENDING_PROVISION', label: 'PENDING_PROVISION', dotColor: '#eab308' },
                  { value: 'EXPIRED', label: 'EXPIRED', dotColor: '#ef4444' },
                  { value: 'BLOCKED_DEPOSIT', label: 'BLOCKED_DEPOSIT', dotColor: '#dc2626' },
                ]}
              />

              <button
                type="button"
                className="btn-primary"
                onClick={() => { setCreateTenantError(''); setCreateTenantModal(true); }}
                style={{ padding: '10px 18px', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '7px' }}
              >
                <FiUserPlus size={15} /> Buat Akun Tenant
              </button>
            </div>

            {/* Tenants Table */}
            <div className="adm-table-card">
              <div className="adm-table-scroll">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Tenant / Bisnis</th>
                      <th>Subdomain</th>
                      <th>Paket & Limit</th>
                      <th>Status</th>
                      <th>Deposit (P1)</th>
                      <th>Masa Sewa</th>
                      <th>Username</th>
                      <th style={{ textAlign: 'right' }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTenants.length === 0 ? (
                      <tr>
                        <td colSpan={8}>
                          <div className="adm-empty-state">
                            <FiUsers size={34} style={{ opacity: 0.35 }} />
                            <h4>Belum Ada Akun Tenant</h4>
                            <p style={{ margin: 0, fontSize: '13px' }}>
                              Klik <strong>"Buat Akun Tenant"</strong> di atas atau setujui pendaftar baru dari tab Pending Approvals.
                            </p>
                          </div>
                        </td>
                      </tr>
                    ) : filteredTenants.map((t) => {
                      const initial = (t.business_name || 'E').trim().charAt(0).toUpperCase();
                      const pkgClass = t.package_id === 'PACKAGE_1' ? 'adm-pkg-1' : t.package_id === 'PACKAGE_2' ? 'adm-pkg-2' : 'adm-pkg-3';
                      const statusClass = t.tenant_status === 'ACTIVE' ? 'adm-st-active' : t.tenant_status === 'PENDING_PROVISION' ? 'adm-st-pending' : 'adm-st-danger';
                      return (
                        <tr key={t.tenant_id}>
                          <td>
                            <div className="adm-tenant-cell">
                              <div className="adm-tenant-avatar">{initial}</div>
                              <div>
                                <span className="adm-tenant-name">{t.business_name}</span>
                                <span className="adm-tenant-email">{t.email}</span>
                              </div>
                            </div>
                          </td>
                          <td>
                            {t.domain_name ? (
                              <span className="adm-subdomain-pill">
                                <FiGlobe size={12} /> {t.domain_name}.lordaltren.in
                              </span>
                            ) : (
                              <span style={{ color: '#d97706', fontStyle: 'italic', fontSize: '12px' }}>Belum Diprovisi</span>
                            )}
                          </td>
                          <td>
                            <span className={`adm-pkg-pill ${pkgClass}`}>
                              {t.package_id} • {t.active_events_count || 0}/{t.max_event_limit} Event
                            </span>
                          </td>
                          <td>
                            <span className={`adm-status-pill ${statusClass}`}>
                              {t.tenant_status}
                            </span>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {t.package_id === 'PACKAGE_1' ? (
                              <span style={{ fontWeight: '700', color: parseFloat(t.current_deposit_balance) > 0 ? '#15803d' : '#dc2626' }}>
                                {formatCurrency(t.current_deposit_balance)}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>Flat Monthly</span>
                            )}
                          </td>
                          <td style={{ fontSize: '12px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                            {t.rental_start_date && t.rental_end_date ? (
                              `${new Date(t.rental_start_date).toLocaleDateString('id-ID')} — ${new Date(t.rental_end_date).toLocaleDateString('id-ID')}`
                            ) : (
                              '—'
                            )}
                          </td>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                            {t.tenant_username || '—'}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div className="adm-actions-row">
                              <button
                                type="button"
                                className="adm-btn-sm"
                                onClick={() => openDetailModal(t)}
                              >
                                <FiEye size={12} /> Detail
                              </button>
                              <button
                                type="button"
                                className="adm-btn-sm"
                                onClick={() => handleResetTenantPassword(t)}
                                title="Reset Password Akun Tenant"
                              >
                                <FiKey size={12} /> Reset PW
                              </button>
                              {t.tenant_status === 'ACTIVE' ? (
                                <button
                                  type="button"
                                  className="adm-btn-sm adm-btn-sm-danger"
                                  onClick={() => openBlockModal(t)}
                                >
                                  <FiLock size={12} /> Block
                                </button>
                              ) : (t.tenant_status === 'BLOCKED' || t.tenant_status === 'EXPIRED') ? (
                                <button
                                  type="button"
                                  className="adm-btn-sm adm-btn-sm-success"
                                  onClick={() => handleReactivate(t)}
                                >
                                  <FiCheck size={12} /> Aktifkan
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* MODULE 4: Package Tiers Definition Overview */}
        {activeTab === 'packages' && (
          <div className="animate-fadeInUp">
            <div className="adm-module-head">
              <h2>Paket & Limit Aturan SaaS</h2>
              <p>Konfigurasi paket langganan, batas kuota event, dan skema potongan biaya platform.</p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
            {/* PACKAGE_1 */}
            <div className="glass-card" style={{ padding: '24px', borderTop: '4px solid #3b82f6' }}>
              <span style={{ color: '#60a5fa', fontSize: '12px', fontWeight: '700' }}>TIER 1</span>
              <h3 style={{ fontSize: '20px', fontWeight: '700', margin: '4px 0 12px' }}>PACKAGE_1 (Standard)</h3>
              <ul style={{ paddingLeft: '18px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.8 }}>
                <li><strong>Model Biaya:</strong> Pay-per-ticket (Rp 2.000 / tiket dari saldo deposit)</li>
                <li><strong>Biaya Sewa Bulanan:</strong> Rp 0 (Gratis)</li>
                <li><strong>Batas Event Aktif:</strong> Maksimal 2 Event</li>
                <li><strong>Mekanisme Deposit:</strong> Auto-block checkout jika saldo deposit ≤ 0</li>
                <li><strong>Cocok untuk:</strong> Komunitas kecil & penyelenggara baru</li>
              </ul>
            </div>

            {/* PACKAGE_2 */}
            <div className="glass-card" style={{ padding: '24px', borderTop: '4px solid #5eadb6' }}>
              <span style={{ color: '#5eadb6', fontSize: '12px', fontWeight: '700' }}>TIER 2 (POPULAR)</span>
              <h3 style={{ fontSize: '20px', fontWeight: '700', margin: '4px 0 12px' }}>PACKAGE_2 (Pro)</h3>
              <ul style={{ paddingLeft: '18px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.8 }}>
                <li><strong>Model Biaya:</strong> Rp 5.000.000 / bulan flat fee</li>
                <li><strong>Fee per Tiket:</strong> Rp 0 (Semua keuntungan milik EO)</li>
                <li><strong>Batas Event Aktif:</strong> Maksimal 6 Event</li>
                <li><strong>Mekanisme Deposit:</strong> Bebas deposit, verifikasi tanggal aktif</li>
                <li><strong>Fitur:</strong> Subdomain + opsi Custom Domain</li>
              </ul>
            </div>

            {/* PACKAGE_3 */}
            <div className="glass-card" style={{ padding: '24px', borderTop: '4px solid #9b7af0' }}>
              <span style={{ color: '#c084fc', fontSize: '12px', fontWeight: '700' }}>TIER 3</span>
              <h3 style={{ fontSize: '20px', fontWeight: '700', margin: '4px 0 12px' }}>PACKAGE_3 (Enterprise)</h3>
              <ul style={{ paddingLeft: '18px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.8 }}>
                <li><strong>Model Biaya:</strong> Flexible monthly duration flat fee</li>
                <li><strong>Fee per Tiket:</strong> Rp 0 (Bebas fee tiket)</li>
                <li><strong>Batas Event Aktif:</strong> Maksimal 10 Event</li>
                <li><strong>Mekanisme Deposit:</strong> Bebas deposit, multi-bulan rate</li>
                <li><strong>Fitur:</strong> Priority support, multi-staff scanner, unlimited kuota</li>
              </ul>
            </div>
            </div>
          </div>
        )}

        {/* MODULE 5: Riwayat Aktivitas Platform (History Log) */}
        {activeTab === 'history' && (() => {
          const filterOptions = [
            { key: 'ALL', label: 'Semua Aktivitas' },
            { key: 'REGISTRATION', label: 'Registrasi EO' },
            { key: 'PROVISION', label: 'Approval / Provisi' },
            { key: 'BLOCK', label: 'Pemblokiran' },
            { key: 'EVENT', label: 'Event Diterbitkan' },
            { key: 'CHECKIN', label: 'Check-In Gate' },
          ];
          const q = historySearch.trim().toLowerCase();
          const filteredLogs = historyLogs.filter((item) => {
            if (historyFilter !== 'ALL' && item.type !== historyFilter) return false;
            if (!q) return true;
            return `${item.title} ${item.detail} ${item.actor} ${item.status}`.toLowerCase().includes(q);
          });

          const renderTypeIcon = (type) => {
            if (type === 'PROVISION') return <FiShield size={16} />;
            if (type === 'BLOCK') return <FiLock size={16} />;
            if (type === 'EVENT') return <FiCalendar size={16} />;
            if (type === 'CHECKIN') return <FiCheckCircle size={16} />;
            return <FiUserPlus size={16} />;
          };

          return (
            <div className="animate-fadeInUp">
              <div className="adm-module-head">
                <h2>Riwayat Aktivitas Platform</h2>
                <p>Catatan kronologis pendaftaran EO, persetujuan akun, pemblokiran, penerbitan event, dan check-in tiket.</p>
              </div>

              {/* Filter Bar */}
              <div className="adm-history-toolbar">
                <div className="adm-history-pills">
                  {filterOptions.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      className={`adm-history-pill ${historyFilter === opt.key ? 'active' : ''}`}
                      onClick={() => setHistoryFilter(opt.key)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="adm-history-search">
                  <FiSearch size={14} />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Cari nama EO, event, atau status..."
                  />
                </div>
              </div>

              {/* Timeline List */}
              {filteredLogs.length === 0 ? (
                <div className="adm-card adm-empty-state">
                  <FiFileText size={32} style={{ color: 'var(--accent-primary)', opacity: 0.7 }} />
                  <h4>Belum ada riwayat aktivitas</h4>
                  <p style={{ fontSize: '13px', margin: 0 }}>
                    {historyFilter !== 'ALL' || historySearch
                      ? 'Tidak ada catatan yang cocok dengan filter saat ini.'
                      : 'Aktivitas registrasi, approval, dan event akan otomatis tercatat di sini.'}
                  </p>
                </div>
              ) : (
                <div className="adm-history-list">
                  {filteredLogs.map((item) => (
                    <div key={item.id} className="adm-history-item">
                      <div className={`adm-history-ico type-${(item.type || '').toLowerCase()}`}>
                        {renderTypeIcon(item.type)}
                      </div>
                      <div className="adm-history-body">
                        <div className="adm-history-top">
                          <strong>{item.title}</strong>
                          <span className={`adm-st-badge ${
                            item.status === 'ACTIVE' || item.status === 'AKTIF' || item.status === 'USED'
                              ? 'adm-st-active'
                              : item.status === 'BLOCKED' || item.status === 'NONAKTIF'
                              ? 'adm-st-danger'
                              : 'adm-st-pending'
                          }`}>
                            {String(item.status || '').replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="adm-history-detail">{item.detail}</p>
                        <div className="adm-history-meta">
                          <span><FiClock size={11} /> {item.timestamp ? new Date(item.timestamp).toLocaleString('id-ID') : '—'}</span>
                          <span>Pelaku: <strong>{item.actor || 'Sistem'}</strong></span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </main>

      {/* ===== PROVISIONING MODAL ===== */}
      {provisionModal && selectedApplicant && (
        <div className="calc-modal-overlay" onClick={() => setProvisionModal(false)}>
          <div className="calc-modal adm-eo-modal animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '580px' }}>
            <button type="button" className="calc-modal-close" onClick={() => setProvisionModal(false)} aria-label="Tutup">✕</button>

            <div className="adm-eo-header" style={{ marginBottom: '18px' }}>
              <div className="adm-eo-avatar" style={{ width: '48px', height: '48px', borderRadius: '16px' }}>
                <FiShield size={22} />
              </div>
              <div className="adm-eo-head-text">
                <h3 style={{ margin: '0 0 3px', fontSize: '19px', fontWeight: '800', color: 'var(--text-primary)' }}>
                  Setujui Pendaftaran EO
                </h3>
                <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  Kredensial <strong>@ordaldalam.in</strong> &amp; password sementara akan dibuat lalu dikirim otomatis ke <strong>{selectedApplicant.email}</strong>.
                </p>
              </div>
            </div>

            {/* Applicant Summary Grid */}
            <div className="adm-eo-grid" style={{ marginBottom: '16px' }}>
              <div className="adm-eo-field">
                <div>
                  <label>Pemesan / EO</label>
                  <strong>{selectedApplicant.business_name}</strong>
                </div>
              </div>
              <div className="adm-eo-field">
                <div>
                  <label>Paket</label>
                  <strong>{selectedApplicant.package_id}</strong>
                </div>
              </div>
              <div className="adm-eo-field">
                <div>
                  <label>Email</label>
                  <strong>{selectedApplicant.email}</strong>
                </div>
              </div>
              <div className="adm-eo-field">
                <div>
                  <label>WhatsApp</label>
                  <strong>{selectedApplicant.whatsapp_number}</strong>
                </div>
              </div>
              <div className="adm-eo-field">
                <div>
                  <label>Durasi Sewa</label>
                  <strong>{selectedApplicant.rental_days_bought} Hari</strong>
                </div>
              </div>
              <div className="adm-eo-field">
                <div>
                  <label>Total Bayar</label>
                  <strong style={{ color: 'var(--accent-primary)' }}>{formatCurrency(selectedApplicant.amount_paid)}</strong>
                </div>
              </div>
            </div>

            {provisionError && (
              <div style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(239, 68, 68, 0.15)',
                color: '#f87171',
                fontSize: '12px',
                marginBottom: '16px'
              }}>
                {provisionError}
              </div>
            )}

            <form onSubmit={handleProvisionSubmit} style={{ textAlign: 'left' }}>
              <div style={{
                background: 'rgba(34, 197, 94, 0.08)',
                border: '1px solid rgba(34, 197, 94, 0.25)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 16px',
                fontSize: '12.5px',
                color: 'var(--text-secondary)',
                marginBottom: '16px',
                lineHeight: 1.6
              }}>
                Sistem otomatis membuat: <strong>username &lt;nama-eo&gt;@ordaldalam.in</strong> (suffix unik jika duplikat)
                + <strong>password acak sementara</strong>. EO wajib ganti password saat login pertama.
                Email approval dikirim otomatis — status pengiriman tercatat untuk admin.
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '16px', cursor: 'pointer' }}>
                <input type="checkbox" checked={manualMode} onChange={(e) => setManualMode(e.target.checked)} />
                Override manual (isi subdomain/username/password sendiri)
              </label>

              {manualMode && (
              <>
              {/* Subdomain Input */}
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Tetapkan Subdomain Platform
                </label>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden'
                }}>
                  <input
                    type="text"
                    value={subdomainInput}
                    onChange={(e) => setSubdomainInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    placeholder="namaeo"
                    required
                    style={{
                      flex: 1,
                      padding: '10px 14px',
                      background: 'none',
                      border: 'none',
                      outline: 'none',
                      color: 'var(--accent-primary)',
                      fontWeight: '700',
                      fontSize: '14px'
                    }}
                  />
                  <span style={{ padding: '10px 14px', background: 'rgba(94, 173, 182, 0.08)', color: 'var(--text-secondary)', fontSize: '13px', fontWeight: '600' }}>
                    .lordaltren.in
                  </span>
                </div>
              </div>

              {/* Username Input */}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Username Login Tenant
                </label>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '10px 14px',
                  background: 'rgba(255, 255, 255, 0.55)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: '14px'
                }}>
                  <input
                    type="text"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="nama_eo"
                    required
                    style={{ flex: 1, background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: '14px' }}
                  />
                </div>
              </div>

              {/* Password Input */}
              <div style={{ marginBottom: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>
                    Password Sementara
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
                      let randStr = '';
                      for (let i = 0; i < 6; i++) randStr += chars.charAt(Math.floor(Math.random() * chars.length));
                      setPasswordInput(`Pass@${randStr}`);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent-primary)',
                      fontSize: '11.5px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <FiRefreshCw size={12} /> Acak Ulang Password
                  </button>
                </div>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '10px 14px',
                  background: 'rgba(255, 255, 255, 0.55)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: '14px'
                }}>
                  <input
                    type="text"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Password sementara"
                    required
                    style={{ flex: 1, background: 'none', border: 'none', outline: 'none', color: 'var(--accent-primary)', fontWeight: '700', fontSize: '14px', fontFamily: 'monospace' }}
                  />
                </div>
              </div>

              {/* Custom Domain (Optional) */}
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Custom Domain Pribadi (Opsional)
                </label>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '10px 14px',
                  background: 'rgba(255, 255, 255, 0.55)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: '14px'
                }}>
                  <input
                    type="text"
                    value={customDomainInput}
                    onChange={(e) => setCustomDomainInput(e.target.value)}
                    placeholder="contoh: tiket.namaevent.com"
                    style={{ flex: 1, background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: '13px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="adm-pending-btn-detail"
                  onClick={() => setProvisionModal(false)}
                  style={{ flex: 1, height: '44px', justifyContent: 'center' }}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={isProvisioning}
                  style={{ flex: 1.5, height: '44px', borderRadius: '999px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
                >
                  {isProvisioning ? 'Memproses...' : <><FiCheck size={16} /> Setujui &amp; Buat Akun</>}
                </button>
              </div>
              </>
              )}
              {!manualMode && (
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="adm-pending-btn-detail"
                    onClick={() => setProvisionModal(false)}
                    style={{ flex: 1, height: '44px', justifyContent: 'center' }}
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={isProvisioning}
                    style={{ flex: 1.5, height: '44px', borderRadius: '999px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
                  >
                    {isProvisioning ? 'Memproses...' : <><FiCheck size={16} /> Setujui &amp; Buat Akun Otomatis</>}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* ===== DISPATCH NOTIFICATION MODAL ===== */}
      {dispatchModal && dispatchData && (
        <div className="calc-modal-overlay" onClick={() => setDispatchModal(false)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '580px' }}>
            <button className="calc-modal-close" onClick={() => setDispatchModal(false)}>✕</button>

            <div style={{ textAlign: 'center', marginBottom: '18px' }}>
              <div style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                background: 'rgba(34, 197, 94, 0.15)',
                color: '#22c55e',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px'
              }}>
                <FiCheckCircle size={32} />
              </div>
              <h3 style={{ fontSize: '20px', fontWeight: '800', margin: '0 0 6px' }}>
                Tenant Berhasil Diprovisi! 🎉
              </h3>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
                Kredensial login telah dibuat di database. Kirimkan pesan resmi di bawah ini ke pemesan.
              </p>
            </div>

            {/* Generated Credentials Highlights */}
            <div style={{
              background: 'rgba(94, 173, 182, 0.08)',
              border: '1px solid rgba(94, 173, 182, 0.25)',
              borderRadius: 'var(--radius-md)',
              padding: '14px 18px',
              fontSize: '13px',
              marginBottom: '16px'
            }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>Subdomain: <strong style={{ color: 'var(--accent-primary)' }}>{dispatchData.domain_name}.lordaltren.in</strong></div>
                <div>Paket: <strong>{dispatchData.package_id}</strong></div>
                <div>Username: <strong style={{ fontFamily: 'monospace' }}>{dispatchData.tenant_username}</strong></div>
                <div>Password: <strong style={{ fontFamily: 'monospace', color: '#60a5fa' }}>{dispatchData.temporary_password}</strong></div>
                <div style={{ gridColumn: '1 / -1' }}>
                  Email approval: <strong style={{ color: dispatchData.email_delivery_status === 'SENT' ? '#22c55e' : '#f87171' }}>
                    {dispatchData.email_delivery_status || 'SKIPPED'}
                  </strong>
                  {dispatchData.email_delivery_error && (
                    <span style={{ color: 'var(--text-muted)' }}> — {dispatchData.email_delivery_error}</span>
                  )}
                    {dispatchData.email_delivery_status === 'FAILED' && (
                      <button type="button" onClick={handleResendEmail} disabled={resendLoading}
                        style={{ marginLeft: '10px', padding: '4px 12px', fontSize: '11px', background: 'rgba(34, 197, 94, 0.15)', border: '1px solid rgba(34, 197, 94, 0.4)', borderRadius: '6px', color: '#22c55e', cursor: resendLoading ? 'wait' : 'pointer', fontWeight: '600' }}>
                        {resendLoading ? 'Mengirim…' : 'Kirim Ulang Email'}
                      </button>
                    )}
                    {resendError && (
                      <span style={{ color: '#f87171', marginLeft: '8px', fontSize: '12px' }}> — {resendError}</span>
                    )}
                </div>
              </div>
            </div>

            {/* Formatted Dispatch Message Preview */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Format Pesan WhatsApp / Email Siap Kirim:
              </label>
              <textarea
                readOnly
                value={dispatchData?.dispatch?.message || ''}
                rows={8}
                style={{
                  width: '100%',
                  padding: '12px',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                  lineHeight: '1.5',
                  fontFamily: 'monospace',
                  resize: 'none',
                  outline: 'none'
                }}
              />
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <a
                href={dispatchData?.dispatch?.wa_click_link}
                target="_blank"
                rel="noreferrer"
                className="btn-primary"
                style={{
                  flex: 1.35,
                  minWidth: '210px',
                  height: '44px',
                  borderRadius: '999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  background: 'linear-gradient(135deg, #25D366 0%, #16a34a 100%)',
                  color: '#ffffff',
                  textDecoration: 'none',
                  padding: '0 20px',
                  fontSize: '13.5px',
                  fontWeight: '700',
                  boxShadow: '0 8px 20px rgba(37, 211, 102, 0.28)'
                }}
              >
                <FiSend size={15} /> Kirim via WhatsApp
              </a>

              <button
                type="button"
                className="adm-pending-btn-detail"
                onClick={copyDispatchMessage}
                style={{
                  flex: 1,
                  minWidth: '150px',
                  height: '44px',
                  justifyContent: 'center',
                  ...(copied ? { borderColor: '#16a34a', color: '#16a34a', background: 'rgba(22, 163, 74, 0.1)' } : {})
                }}
              >
                {copied ? <><FiCheck size={15} /> Pesan Tersalin!</> : <><FiCopy size={15} /> Salin Pesan</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== REJECT MODAL ===== */}
      {rejectModal && selectedApplicant && (
        <div className="calc-modal-overlay" onClick={() => setRejectModal(false)}>
          <div className="calc-modal adm-eo-modal animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <button type="button" className="calc-modal-close" onClick={() => setRejectModal(false)}>✕</button>
            <h3 style={{ margin: '0 0 6px', fontSize: '18px', fontWeight: '800' }}>Tolak Pendaftaran</h3>
            <p style={{ margin: '0 0 16px', fontSize: '12px', color: 'var(--text-muted)' }}>
              {selectedApplicant.business_name} ({selectedApplicant.email}) — kredensial tidak akan dibuat.
            </p>
            {rejectError && (
              <div style={{ padding: '10px 14px', borderRadius: 'var(--radius-md)', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', fontSize: '12px', marginBottom: '16px' }}>
                {rejectError}
              </div>
            )}
            <form onSubmit={handleRejectSubmit}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Alasan penolakan (opsional)
              </label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={3}
                placeholder="Contoh: Dokumen tidak lengkap..."
                style={{ width: '100%', padding: '10px 14px', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', fontSize: '13px', outline: 'none', resize: 'vertical', marginBottom: '16px' }}
              />
              <div style={{ display: 'flex', gap: '12px' }}>
                <button type="button" className="btn-outline" onClick={() => setRejectModal(false)} style={{ flex: 1 }}>Batal</button>
                <button type="submit" className="btn-primary" disabled={isRejecting} style={{ flex: 1.5, background: '#dc2626' }}>
                  {isRejecting ? 'Memproses...' : 'Tolak Pendaftaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===== EO DETAIL MODAL ===== */}
      {detailModal && (
        <div className="calc-modal-overlay" onClick={() => setDetailModal(false)}>
          <div className="calc-modal adm-eo-modal animate-fadeInUp" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="calc-modal-close" onClick={() => setDetailModal(false)} aria-label="Tutup">✕</button>

            {detailLoading && (
              <div className="adm-eo-loading">
                <div className="adm-eo-spinner" />
                <span>Memuat profil Event Organizer...</span>
              </div>
            )}

            {detailData && !detailLoading && detailData.error && (
              <div className="adm-eo-error">
                <FiAlertTriangle size={20} />
                <span>{detailData.error}</span>
              </div>
            )}

            {detailData && !detailLoading && !detailData.error && (
              <div className="adm-eo-sheet">
                {/* Profile Header */}
                <div className="adm-eo-header">
                  <div className="adm-eo-avatar">
                    {(detailData.business_name || 'EO').substring(0, 2).toUpperCase()}
                  </div>
                  <div className="adm-eo-head-text">
                    <div className="adm-eo-head-row">
                      <h3>{detailData.business_name}</h3>
                      <span className={`adm-st-badge ${
                        detailData.tenant_status === 'ACTIVE'
                          ? 'adm-st-active'
                          : detailData.tenant_status === 'BLOCKED'
                          ? 'adm-st-danger'
                          : 'adm-st-pending'
                      }`}>
                        {String(detailData.tenant_status || '').replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p>PIC / Penanggung Jawab: <strong>{detailData.contact_name || '—'}</strong></p>
                  </div>
                </div>

                {/* Activity KPI Strip */}
                <div className="adm-eo-kpis">
                  <div className="adm-eo-kpi">
                    <span>Total Event</span>
                    <strong>{detailData.total_events ?? 0}</strong>
                    <small>{detailData.active_events ?? 0} aktif · {detailData.inactive_events ?? 0} nonaktif</small>
                  </div>
                  <div className="adm-eo-kpi">
                    <span>Order PAID</span>
                    <strong>{detailData.paid_orders ?? 0}</strong>
                    <small>Transaksi lunas</small>
                  </div>
                  <div className="adm-eo-kpi">
                    <span>Tiket Terjual</span>
                    <strong>{detailData.tickets_sold ?? 0}</strong>
                    <small>Total diterbitkan</small>
                  </div>
                </div>

                {/* Identity Grid */}
                <div className="adm-eo-sec-label">Identitas &amp; Kredensial EO</div>
                <div className="adm-eo-grid">
                  <a href={`mailto:${detailData.email}`} className="adm-eo-field adm-eo-field-link">
                    <div className="adm-eo-field-ico"><FiMail size={15} /></div>
                    <div>
                      <label>Email</label>
                      <strong>{detailData.email || '—'}</strong>
                    </div>
                  </a>

                  <a
                    href={detailData.whatsapp_number ? `https://wa.me/${String(detailData.whatsapp_number).replace(/\D/g, '').replace(/^0/, '62')}` : '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="adm-eo-field adm-eo-field-link"
                  >
                    <div className="adm-eo-field-ico"><FiPhone size={15} /></div>
                    <div>
                      <label>WhatsApp</label>
                      <strong>{detailData.whatsapp_number || '—'}</strong>
                    </div>
                  </a>

                  <div className="adm-eo-field">
                    <div className="adm-eo-field-ico"><FiKey size={15} /></div>
                    <div>
                      <label>Username Portal</label>
                      <strong className="mono">{detailData.tenant_username || 'Belum diprovisi'}</strong>
                    </div>
                  </div>

                  <div className="adm-eo-field">
                    <div className="adm-eo-field-ico"><FiCalendar size={15} /></div>
                    <div>
                      <label>Tanggal Registrasi</label>
                      <strong>{detailData.registered_at ? new Date(detailData.registered_at).toLocaleString('id-ID') : '—'}</strong>
                    </div>
                  </div>

                  <div className="adm-eo-field">
                    <div className="adm-eo-field-ico"><FiCheckCircle size={15} /></div>
                    <div>
                      <label>Approval &amp; Email</label>
                      <strong>
                        {detailData.approved_at ? new Date(detailData.approved_at).toLocaleString('id-ID') : 'Menunggu'}
                        {detailData.email_delivery_status ? ` · ${detailData.email_delivery_status}` : ''}
                      </strong>
                    </div>
                  </div>

                  <div className="adm-eo-field">
                    <div className="adm-eo-field-ico"><FiClock size={15} /></div>
                    <div>
                      <label>Login Terakhir</label>
                      <strong>{detailData.last_login_at ? new Date(detailData.last_login_at).toLocaleString('id-ID') : 'Belum pernah'}</strong>
                    </div>
                  </div>
                </div>

                {detailData.tenant_status === 'BLOCKED' && (
                  <div className="adm-eo-block-box">
                    <div className="adm-eo-block-title"><FiLock size={14} /> Informasi Pemblokiran</div>
                    <p>Diblokir oleh <strong>{detailData.blocked_by_username || detailData.blocked_by || '—'}</strong> pada {detailData.blocked_at ? new Date(detailData.blocked_at).toLocaleString('id-ID') : '—'}</p>
                    <p>Alasan: <strong>{detailData.block_reason || '—'}</strong></p>
                    {detailData.block_note && <p>Catatan: {detailData.block_note}</p>}
                  </div>
                )}

                {detailData.recent_events && detailData.recent_events.length > 0 && (
                  <>
                    <div className="adm-eo-sec-label" style={{ marginTop: 18 }}>Event Terbaru</div>
                    <div className="adm-eo-events">
                      {detailData.recent_events.map((ev) => (
                        <div key={ev.event_id} className="adm-eo-event-row">
                          <div>
                            <strong>{ev.event_name}</strong>
                            <span>{ev.tier_count} kategori tiket</span>
                          </div>
                          <span className={`adm-st-badge ${ev.is_active ? 'adm-st-active' : 'adm-st-danger'}`}>
                            {ev.is_active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                <div className="adm-eo-footer">
                  <button type="button" className="adm-pending-btn-detail" onClick={() => setDetailModal(false)}>
                    Tutup
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== BLOCK MODAL ===== */}
      {blockModal && blockTarget && (
        <div className="calc-modal-overlay" onClick={() => setBlockModal(false)}>
          <div className="calc-modal adm-eo-modal animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <button type="button" className="calc-modal-close" onClick={() => setBlockModal(false)}>✕</button>
            <h3 style={{ margin: '0 0 6px', fontSize: '18px', fontWeight: '800' }}>Blokir EO</h3>
            <p style={{ margin: '0 0 16px', fontSize: '12px', color: 'var(--text-muted)' }}>
              {blockTarget.business_name} ({blockTarget.email}) — login & semua aktivitas backend dihentikan. Data tidak dihapus.
            </p>
            {blockError && (
              <div style={{ padding: '10px 14px', borderRadius: 'var(--radius-md)', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', fontSize: '12px', marginBottom: '16px' }}>
                {blockError}
              </div>
            )}
            <form onSubmit={handleBlockSubmit}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Alasan block (wajib)
              </label>
              <textarea
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                rows={3}
                required
                placeholder="Contoh: Manipulasi data tiket / pelanggaran Terms & Conditions..."
                style={{ width: '100%', padding: '10px 14px', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', fontSize: '13px', outline: 'none', resize: 'vertical', marginBottom: '12px' }}
              />
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Catatan admin (opsional)
              </label>
              <textarea
                value={blockNote}
                onChange={(e) => setBlockNote(e.target.value)}
                rows={2}
                placeholder="Catatan internal..."
                style={{ width: '100%', padding: '10px 14px', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', fontSize: '13px', outline: 'none', resize: 'vertical', marginBottom: '16px' }}
              />
              <div style={{ display: 'flex', gap: '12px' }}>
                <button type="button" className="btn-outline" onClick={() => setBlockModal(false)} style={{ flex: 1 }}>Batal</button>
                <button type="submit" className="btn-primary" disabled={isBlocking} style={{ flex: 1.5, background: '#dc2626' }}>
                  {isBlocking ? 'Memproses...' : <><FiLock size={14} /> Blokir EO</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Detail Audit Pembeli & Anti-Kecurangan */}
      {selectedAudit && (
        <div className="calc-modal-overlay" onClick={() => setSelectedAudit(null)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '680px', maxHeight: '88vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', gap: '12px' }}>
              <div>
                <h3 style={{ margin: '0 0 4px 0', fontSize: '18px' }}>Detail Audit Tiket & Anti-Kecurangan</h3>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                  QR: {selectedAudit.qr_code_hash} • Order: {selectedAudit.order_id}
                </div>
              </div>
              <button type="button" className="btn-outline" onClick={() => setSelectedAudit(null)} style={{ padding: '6px 12px', fontSize: '12px' }}>
                Tutup
              </button>
            </div>

            {/* Anti-Fraud Issues Box */}
            <div style={{
              padding: '14px 16px',
              borderRadius: '12px',
              marginBottom: '16px',
              background: selectedAudit.risk_level === 'HIGH' ? 'rgba(220, 38, 38, 0.1)' : selectedAudit.risk_level === 'WARNING' ? 'rgba(217, 119, 6, 0.1)' : 'rgba(22, 163, 74, 0.1)',
              border: `1px solid ${selectedAudit.risk_level === 'HIGH' ? 'rgba(220, 38, 38, 0.35)' : selectedAudit.risk_level === 'WARNING' ? 'rgba(217, 119, 6, 0.35)' : 'rgba(22, 163, 74, 0.35)'}`
            }}>
              <div style={{ fontWeight: '700', fontSize: '13.5px', marginBottom: '6px', color: selectedAudit.risk_level === 'HIGH' ? '#dc2626' : selectedAudit.risk_level === 'WARNING' ? '#b45309' : '#15803d' }}>
                {selectedAudit.issues?.length > 0
                  ? `⚠️ Ditemukan ${selectedAudit.issues.length} Catatan / Indikasi Masalah (${selectedAudit.risk_level})`
                  : '✅ Tidak Ada Indikasi Kecurangan (Tiket & Transaksi Aman)'}
              </div>
              {selectedAudit.issues?.length > 0 ? (
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12.5px', color: 'var(--text-primary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {selectedAudit.issues.map((iss, i) => (
                    <li key={i}><strong>{iss.label}:</strong> {iss.detail}</li>
                  ))}
                </ul>
              ) : (
                <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  Pembayaran lunas, log scanner valid, tidak ada duplikasi scan ataupun anomali pembelian.
                </p>
              )}
            </div>

            {/* Detail Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', padding: '14px', borderRadius: '12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', marginBottom: '16px', fontSize: '13px' }}>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>NAMA PEMBELI</div>
                <strong>{selectedAudit.customer_name}</strong>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>EMAIL & WHATSAPP</div>
                <div>{selectedAudit.customer_email}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{selectedAudit.customer_phone || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>EVENT & EO (TENANT)</div>
                <strong>{selectedAudit.event_name}</strong>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>EO: {selectedAudit.tenant_name} ({selectedAudit.tenant_domain}.lordaltren.in)</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>TIKET & PEMBAYARAN</div>
                <strong>{selectedAudit.tier_name} • {formatCurrency(selectedAudit.unit_price)}</strong>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Status Tiket: {selectedAudit.ticket_status} • Order: {selectedAudit.order_status} ({selectedAudit.payment_method || 'QRIS'})</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>JUMLAH TIKET PEMBELI DI EVENT INI</div>
                <strong>{selectedAudit.buyer_event_ticket_count} Tiket</strong>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>STATUS REFUND</div>
                <strong>{selectedAudit.refund_status || 'Tidak ada pengajuan'}</strong>
                {selectedAudit.refund_reason && <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Alasan: {selectedAudit.refund_reason}</div>}
              </div>
            </div>

            {/* Riwayat Scan Gate (Siapa yang Scan) */}
            <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)' }}>
              <div style={{ fontWeight: '700', fontSize: '13px', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <FiSmartphone size={15} color="var(--accent-primary)" /> Riwayat Scan Gate ({selectedAudit.scan_history?.length || 0} Log)
              </div>
              {selectedAudit.scan_history && selectedAudit.scan_history.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {selectedAudit.scan_history.map((log) => (
                    <div key={log.checkin_id} style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-glass)', fontSize: '12.5px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <strong>{log.staff_name || 'Staff Tidak Dikenal'}</strong>{' '}
                        <span style={{ fontSize: '11px', color: 'var(--accent-primary)' }}>({log.staff_role || 'SCANNER'})</span>
                        <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>Key: {log.staff_key || '—'}</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: '600' }}>{new Date(log.timestamp).toLocaleString('id-ID')}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{log.online_offline} • {log.sync_status}</div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  Belum ada catatan scan dari aplikasi staff untuk tiket ini.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Buat Akun Tenant Baru (Langsung Aktif) */}
      {createTenantModal && (
        <div className="calc-modal-overlay" onClick={() => setCreateTenantModal(false)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
            <h3 style={{ margin: '0 0 6px 0', fontSize: '18px' }}>Buat Akun Tenant (EO) Baru</h3>
            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
              Akun EO langsung berstatus <strong>ACTIVE</strong> dan siap digunakan untuk login & membuat event.
            </p>
            {createTenantError && (
              <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(220, 38, 38, 0.12)', color: '#dc2626', fontSize: '12.5px', marginBottom: '12px' }}>
                {createTenantError}
              </div>
            )}
            <form onSubmit={handleCreateTenantSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>Nama EO / Bisnis *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Nusantara Live Concert"
                  value={newTenantForm.name}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, name: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '13px' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>Email Resmi EO *</label>
                <input
                  type="email"
                  required
                  placeholder="eo@contoh.com"
                  value={newTenantForm.email}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, email: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '13px' }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>Subdomain (opsional)</label>
                  <input
                    type="text"
                    placeholder="nusantara"
                    value={newTenantForm.domain_name}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, domain_name: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>Paket Layanan</label>
                  <GlassSelect
                    fullWidth
                    value={newTenantForm.package_id}
                    onChange={(val) => setNewTenantForm({ ...newTenantForm, package_id: val })}
                    options={[
                      { value: 'PACKAGE_1', label: 'Paket 1 (Standard - Max 2 Event)', dotColor: '#5eadb6' },
                      { value: 'PACKAGE_2', label: 'Paket 2 (Pro - Max 6 Event)', dotColor: '#3d8a93' },
                      { value: 'PACKAGE_3', label: 'Paket 3 (Enterprise - Max 10 Event)', dotColor: '#8b9cf7' },
                    ]}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>Username (opsional)</label>
                  <input
                    type="text"
                    placeholder="otomatis @ordaldalam.in"
                    value={newTenantForm.tenant_username}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, tenant_username: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '4px' }}>Password (opsional)</label>
                  <input
                    type="text"
                    placeholder="kosongkan = acak otomatis"
                    value={newTenantForm.password}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, password: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', borderRadius: '8px', color: 'var(--text-primary)', fontSize: '13px' }}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                <button type="button" className="btn-outline" onClick={() => setCreateTenantModal(false)} style={{ flex: 1 }}>Batal</button>
                <button type="submit" className="btn-primary" disabled={creatingTenant} style={{ flex: 1.5 }}>
                  {creatingTenant ? 'Membuat Akun...' : <><FiUserPlus size={14} /> Buat & Aktifkan Akun</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Kredensial Akun Tenant (Hasil Buat Akun / Reset Password) */}
      {credentialModal && (
        <div className="calc-modal-overlay" onClick={() => setCredentialModal(null)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '460px' }}>
            <h3 style={{ margin: '0 0 6px 0', fontSize: '18px', color: '#15803d' }}>✅ {credentialModal.title}</h3>
            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginBottom: '14px' }}>
              Salin kredensial berikut dan berikan kepada Event Organizer:
            </p>
            <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--bg-primary)', border: '1px solid var(--border-glass)', fontFamily: 'monospace', fontSize: '12.5px', lineHeight: 1.7, marginBottom: '14px' }}>
              <div><strong>EO:</strong> {credentialModal.name}</div>
              <div><strong>Subdomain:</strong> {credentialModal.domain_name}.lordaltren.in</div>
              <div><strong>Username:</strong> {credentialModal.tenant_username}</div>
              <div><strong>Password Sementara:</strong> <span style={{ color: 'var(--accent-primary)', fontWeight: '800' }}>{credentialModal.temp_password}</span></div>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="btn-primary"
                style={{ flex: 1 }}
                onClick={() => {
                  const text = `Akun L'OrdalTre.in EO\nNama: ${credentialModal.name}\nSubdomain: ${credentialModal.domain_name}\nUsername: ${credentialModal.tenant_username}\nPassword: ${credentialModal.temp_password}`;
                  navigator.clipboard.writeText(text);
                  setCredCopied(true);
                  setTimeout(() => setCredCopied(false), 2000);
                }}
              >
                {credCopied ? <><FiCheck size={14} /> Tersalin!</> : <><FiCopy size={14} /> Salin Kredensial</>}
              </button>
              <button type="button" className="btn-outline" onClick={() => setCredentialModal(null)}>Tutup</button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

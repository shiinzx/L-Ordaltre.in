import { useEffect, useRef, useState } from 'react';
import { FiClock, FiUsers, FiShield, FiCheckCircle, FiRefreshCw } from 'react-icons/fi';
import api from '../services/api';
import './WaitingRoomGate.css';

function getOrCreateTabVisitorId() {
  const key = 'lordaltren_wr_visitor_id';
  try {
    let vid = sessionStorage.getItem(key);
    if (!vid) {
      vid = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(key, vid);
    }
    return vid;
  } catch {
    return `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function formatWaitDuration(seconds) {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s < 60) return `± ${s} detik`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `± ${m} menit ${rem} detik` : `± ${m} menit`;
}

/**
 * WaitingRoomGate — Virtual Waiting Room / Waiting List wrapper for high-traffic ticket pages.
 * Automatically queues excess visitors in FIFO order and admits them when active slots free up.
 * Supports `?demo_queue=1` URL query to preview the waiting room UI at any time.
 */
export default function WaitingRoomGate({
  scope = 'global',
  portalTitle = "L'OrdalTre.in Ticket Portal",
  themeMode = 'light',
  themeGradient = 'linear-gradient(135deg, #0ea5e9 0%, #6366f1 100%)',
  themeAccent = '#0ea5e9',
  children,
}) {
  const demoMode = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('demo_queue') === '1';
  const visitorIdRef = useRef(getOrCreateTabVisitorId());
  const [queueState, setQueueState] = useState({
    checked: demoMode,
    status: demoMode ? 'WAITING' : 'ADMITTED',
    position: demoMode ? 3 : 0,
    queueLength: demoMode ? 12 : 0,
    activeCount: demoMode ? 50 : 0,
    maxConcurrent: demoMode ? 50 : 50,
    estimatedWaitSeconds: demoMode ? 45 : 0,
  });
  const [demoAdmitted, setDemoAdmitted] = useState(false);

  // Demo mode smooth countdown simulation (only when ?demo_queue=1 is explicitly in URL)
  useEffect(() => {
    if (!demoMode || demoAdmitted) return undefined;
    const timer = setInterval(() => {
      setQueueState((prev) => {
        if (prev.position <= 1) {
          setDemoAdmitted(true);
          return { ...prev, status: 'ADMITTED', position: 0, estimatedWaitSeconds: 0 };
        }
        return {
          ...prev,
          position: prev.position - 1,
          estimatedWaitSeconds: Math.max(5, prev.estimatedWaitSeconds - 15),
        };
      });
    }, 3500);
    return () => clearInterval(timer);
  }, [demoMode, demoAdmitted]);

  // Real Virtual Waiting Room lifecycle
  useEffect(() => {
    if (demoMode) return undefined;
    let cancelled = false;
    const visitorId = visitorIdRef.current;

    const join = async () => {
      try {
        const res = await api.post('/public/waiting-room/join', { scope, visitorId });
        if (!cancelled && res.data?.success && res.data.data) {
          setQueueState({ checked: true, ...res.data.data });
        }
      } catch {
        // Fail open if waiting room API unreachable
        if (!cancelled) {
          setQueueState((prev) => ({ ...prev, checked: true, status: 'ADMITTED' }));
        }
      }
    };

    join();

    // Release slot cleanly when user closes tab
    const handleUnload = () => {
      try {
        const payload = JSON.stringify({ scope, visitorId });
        if (navigator.sendBeacon) {
          navigator.sendBeacon('/api/public/waiting-room/leave', new Blob([payload], { type: 'application/json' }));
        }
      } catch { /* ignore */ }
    };
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      cancelled = true;
      window.removeEventListener('beforeunload', handleUnload);
      api.post('/public/waiting-room/leave', { scope, visitorId }).catch(() => {});
    };
  }, [scope, demoMode]);

  // Poll rapidly (3s) while WAITING, or send lightweight heartbeat (15s) while ADMITTED
  useEffect(() => {
    if (demoMode || !queueState.checked) return undefined;
    const intervalMs = queueState.status === 'WAITING' ? 3000 : 15000;
    const visitorId = visitorIdRef.current;

    const timer = setInterval(async () => {
      try {
        const res = await api.get('/public/waiting-room/status', {
          params: { scope, visitorId, _t: Date.now() },
        });
        if (res.data?.success && res.data.data) {
          setQueueState((prev) => ({ ...prev, checked: true, ...res.data.data }));
        }
      } catch { /* keep current state */ }
    }, intervalMs);

    return () => clearInterval(timer);
  }, [scope, queueState.status, queueState.checked, demoMode]);

  if (queueState.status !== 'WAITING') {
    return children;
  }

  const totalQ = Math.max(queueState.queueLength || 1, queueState.position || 1);
  const progressPct = Math.max(12, Math.min(95, Math.round(((totalQ - queueState.position + 1) / (totalQ + 1)) * 100)));

  return (
    <div
      className={`wr-screen wr-theme-${themeMode}`}
      style={{
        '--wr-gradient': themeGradient,
        '--wr-accent': themeAccent,
      }}
    >
      <div className="wr-card">
        <div className="wr-top-bar" />

        <div className="wr-badge">
          <span className="wr-pulse" />
          <span>RUANG TUNGGU VIRTUAL (WAITING LIST)</span>
        </div>

        <h1 className="wr-title">Antrean Sedang Ramai</h1>
        <p className="wr-subtitle">
          Banyak pengunjung sedang mengakses <strong>{portalTitle}</strong> secara bersamaan. Anda sudah masuk antrean resmi dan akan otomatis diarahkan masuk saat giliran tiba.
        </p>

        {/* Queue Position Hero */}
        <div className="wr-position-box">
          <span className="wr-pos-label">Nomor Antrean Anda</span>
          <div className="wr-pos-number">#{queueState.position}</div>
          <span className="wr-pos-sub">dari {totalQ} pengunjung dalam antrean</span>

          <div className="wr-progress-track">
            <div className="wr-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        {/* Live Metrics */}
        <div className="wr-metrics">
          <div className="wr-metric-item">
            <FiClock size={18} className="wr-metric-icon" />
            <div>
              <span className="wr-metric-lbl">Estimasi Tunggu</span>
              <strong>{formatWaitDuration(queueState.estimatedWaitSeconds)}</strong>
            </div>
          </div>

          <div className="wr-metric-item">
            <FiUsers size={18} className="wr-metric-icon" />
            <div>
              <span className="wr-metric-lbl">Pengunjung Aktif</span>
              <strong>{queueState.activeCount} / {queueState.maxConcurrent} Slot</strong>
            </div>
          </div>
        </div>

        {/* Info Banner */}
        <div className="wr-notice">
          <FiShield size={16} />
          <span>
            <strong>Jangan tutup halaman ini.</strong> Status antrean diperbarui otomatis setiap 3 detik dengan urutan adil (FIFO) tanpa perlu refresh manual.
          </span>
        </div>

        <div className="wr-footer-status">
          <FiRefreshCw size={13} className="animate-spin" />
          <span>Memantau ketersediaan slot secara real-time...</span>
        </div>

        {demoMode && (
          <button
            type="button"
            className="wr-demo-skip"
            onClick={() => {
              setDemoAdmitted(true);
              setQueueState((prev) => ({ ...prev, status: 'ADMITTED' }));
            }}
          >
            <FiCheckCircle size={14} /> Lewati Simulasi Antrean (Mode Demo)
          </button>
        )}
      </div>
    </div>
  );
}

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import api from '../../services/api';
import GlassSelect from '../../components/GlassSelect';
import { FiPlus, FiCopy, FiTrash2, FiSmartphone, FiCheck, FiAlertTriangle, FiX } from 'react-icons/fi';
import './DashPages.css';

const ATT_LABEL = {
  BELUM_HADIR: { text: 'BELUM HADIR', color: '#94a3b8', bg: 'rgba(148,163,184,0.12)' },
  HADIR: { text: 'HADIR DI VENUE', color: '#22c55e', bg: 'rgba(34,197,94,0.12)' },
  SELESAI: { text: 'SELESAI BERTUGAS', color: '#60a5fa', bg: 'rgba(96,165,250,0.12)' }
};

export default function StaffManager() {
  const { tenant } = useAuth();
  const { showConfirm, showToast } = useUiFeedback();
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('SCANNER');
  const [copiedKey, setCopiedKey] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [submitting, setSubmitting] = useState(false);
  // Attendance state — per event + duty date, from backend (never from account existence)
  const [events, setEvents] = useState([]);
  const [attEventId, setAttEventId] = useState('');
  const [dutyDate, setDutyDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attendance, setAttendance] = useState({});
  const [attLoading, setAttLoading] = useState(false);

  const tenantId = tenant?.tenant_id;

  // Load staff — BACKEND ONLY. New EO sees Total Staff = 0 + empty state.
  const loadStaff = useCallback(async () => {
    if (!tenantId) {
      setStaffList([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const res = await api.get(`/staff/${tenantId}`);
      if (res.data?.success) {
        setStaffList(res.data.data || []);
      } else {
        setStaffList([]);
      }
    } catch (err) {
      console.warn('Load staff gagal:', err.message);
      setStaffList([]);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  // Load EO's events for the attendance picker
  useEffect(() => {
    let alive = true;
    if (!tenantId) return () => { alive = false; };
    (async () => {
      try {
        const res = await api.get(`/events/${tenantId}`);
        if (alive && res.data?.success) {
          const evts = res.data.data || [];
          setEvents(evts);
          if (evts.length > 0 && !attEventId) setAttEventId(evts[0].event_id);
        }
      } catch (e) { /* keep empty */ }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  // Load attendance for selected event + duty date (backend returns rows with attendance_status)
  const loadAttendance = useCallback(async () => {
    if (!tenantId || !attEventId || !dutyDate) return;
    setAttLoading(true);
    try {
      const res = await api.get(`/staff/${tenantId}/attendance`, {
        params: { event_id: attEventId, duty_date: dutyDate }
      });
      if (res.data?.success) {
        const map = {};
        (res.data.data || []).forEach(r => { map[r.staff_id] = r.attendance_status || 'BELUM_HADIR'; });
        setAttendance(map);
      }
    } catch (e) {
      console.warn('Load attendance gagal:', e.message);
    } finally {
      setAttLoading(false);
    }
  }, [tenantId, attEventId, dutyDate]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  // Mark attendance — recorded per (staff, event, duty date), not account existence
  const markAttendance = async (staffId, status) => {
    try {
      await api.post(`/staff/${tenantId}/attendance`, {
        staff_id: staffId,
        event_id: attEventId,
        duty_date: dutyDate,
        status
      });
      setAttendance(prev => ({ ...prev, [staffId]: status }));
      setFeedback({ type: 'success', text: 'Status kehadiran dicatat.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Gagal mencatat kehadiran' });
    }
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    try {
      setSubmitting(true);
      setFeedback({ type: '', text: '' });
      const res = await api.post(`/staff/${tenantId}`, { name, role });
      if (res.data?.success) {
        setFeedback({ type: 'success', text: `Staff ${name} berhasil ditambahkan!` });
        setName('');
        setRole('SCANNER');
        setShowForm(false);
        loadStaff();
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Gagal menambahkan staff' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteStaff = async (staffId, staffName) => {
    const ok = await showConfirm({
      title: 'Hapus Akun Staff?',
      message: `Hapus akses scanner & login untuk staff "${staffName}"?`,
      confirmText: 'Ya, Hapus Staff',
      cancelText: 'Batal',
      variant: 'danger'
    });
    if (!ok) return;

    try {
      await api.delete(`/staff/${tenantId}/${staffId}`);
      const msg = `Staff "${staffName}" berhasil dihapus.`;
      setFeedback({ type: 'success', text: msg });
      showToast(msg, 'success');
      loadStaff();
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Gagal menghapus staff';
      setFeedback({ type: 'error', text: errMsg });
      showToast(errMsg, 'error');
    }
  };

  const copyKey = (key) => {
    navigator.clipboard.writeText(key);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 2500);
  };

  return (
    <div className="dash-page">
      <div className="dp-header">
        <div>
          <h1>Staff & Scanner Manager</h1>
          <p>Kelola kredensial tim lapangan untuk check-in tiket dan validasi barcode di venue event.</p>
        </div>
        <button className="btn-primary" onClick={() => { setShowForm(!showForm); setFeedback({ type: '', text: '' }); }}>
          <FiPlus size={18} /> Tambah Staff
        </button>
      </div>

      {feedback.text && (
        <div className={`dp-alert dp-alert-${feedback.type} animate-fadeIn`}>
          {feedback.type === 'error' ? <FiAlertTriangle size={18} /> : <FiCheck size={18} />}
          <span>{feedback.text}</span>
          <button className="dp-alert-close" onClick={() => setFeedback({ type: '', text: '' })}><FiX size={16} /></button>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreateStaff} className="dp-form glass-card animate-fadeInUp">
          <h3>Tambah Staff Lapangan Baru</h3>
          <div className="dp-form-grid">
            <div className="dp-field">
              <label>Nama Lengkap Staff *</label>
              <input
                type="text"
                placeholder="cth: Siti Rahma"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="dp-field">
              <label>Role Operasional</label>
              <GlassSelect
                fullWidth
                value={role}
                onChange={setRole}
                options={[
                  { value: 'SCANNER', label: 'SCANNER (Pintu Masuk / Gate)', dotColor: '#22c55e' },
                  { value: 'ADMIN', label: 'ADMIN OPERASIONAL', dotColor: '#5eadb6' },
                ]}
              />
            </div>
          </div>
          <div className="dp-form-actions">
            <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Batal</button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Memproses...' : 'Generate Access Key'}
            </button>
          </div>
        </form>
      )}

      {/* ── Kehadiran hari-H: per event + tanggal tugas, bukan dari kepemilikan akun ── */}
      <div className="glass-card" style={{ padding: 20, marginTop: 8, marginBottom: 24 }}>
        <h3 style={{ margin: 0, marginBottom: 4 }}>Kehadiran Staff Hari-H</h3>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 12px' }}>
          Pilih event dan tanggal tugas, lalu tandai status tiap staff: BELUM HADIR / HADIR DI VENUE / SELESAI BERTUGAS.
        </p>
        <div className="dp-form-grid">
          <div className="dp-field">
            <label>Event</label>
            <GlassSelect
              fullWidth
              value={attEventId}
              onChange={setAttEventId}
              placeholder="Belum ada event"
              options={
                events.length === 0
                  ? [{ value: '', label: 'Belum ada event' }]
                  : events.map(ev => ({ value: ev.event_id, label: ev.event_name }))
              }
            />
          </div>
          <div className="dp-field">
            <label>Tanggal Tugas</label>
            <input type="date" value={dutyDate} onChange={(e) => setDutyDate(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="dp-list">
        {staffList.length === 0 && !loading && (
          <div className="glass-card" style={{ padding: 32, textAlign: 'center' }}>
            <FiSmartphone size={36} style={{ opacity: 0.4 }} />
            <h3 style={{ margin: '12px 0 4px' }}>Belum ada staff</h3>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
              EO ini belum membuat akun staff. Klik "Tambah Staff" untuk membuat yang pertama.
            </p>
          </div>
        )}
        {staffList.map(staff => {
          const st = attendance[staff.staff_id] || 'BELUM_HADIR';
          const lbl = ATT_LABEL[st] || ATT_LABEL.BELUM_HADIR;
          return (
          <div key={staff.staff_id} className="dp-card glass-card">
            <div className="dp-card-main">
              <div className="dp-card-info">
                <span className="dp-card-cat"><FiSmartphone size={12} /> {staff.role}</span>
                <h3>{staff.name}</h3>
                <div className="staff-key-row">
                  <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Access Key:</span>
                  <code className="staff-key">{staff.app_access_key}</code>
                  <button
                    className="dp-copy-btn"
                    onClick={() => copyKey(staff.app_access_key)}
                    title="Salin Access Key"
                  >
                    {copiedKey === staff.app_access_key ? <FiCheck size={14} style={{ color: '#22c55e' }} /> : <FiCopy size={14} />}
                  </button>
                  {copiedKey === staff.app_access_key && (
                    <span style={{ fontSize: 11, color: '#22c55e', fontWeight: 600 }}>Tersalin!</span>
                  )}
                </div>
                {/* Kehadiran hari-H: event + tanggal terpilih */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <span style={{
                    fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 999,
                    color: lbl.color, background: lbl.bg, border: `1px solid ${lbl.color}44`
                  }}>
                    {attLoading ? 'MEMUAT…' : lbl.text}
                  </span>
                  <button className="dp-copy-btn" title="Tandai HADIR DI VENUE"
                    disabled={!attEventId || attLoading}
                    onClick={() => markAttendance(staff.staff_id, 'HADIR')}
                    style={{ fontSize: 11 }}>Hadir</button>
                  <button className="dp-copy-btn" title="Tandai SELESAI BERTUGAS"
                    disabled={!attEventId || attLoading}
                    onClick={() => markAttendance(staff.staff_id, 'SELESAI')}
                    style={{ fontSize: 11 }}>Selesai</button>
                </div>
              </div>
            </div>
            <div className="dp-card-actions">
              <button
                className="dp-action-btn dp-danger"
                onClick={() => handleDeleteStaff(staff.staff_id, staff.name)}
              >
                <FiTrash2 size={16} /> Hapus Akun
              </button>
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { FiAlertTriangle, FiCheckCircle, FiInfo, FiTrash2, FiX, FiXCircle } from 'react-icons/fi';
import './UiFeedback.css';

const UiFeedbackContext = createContext(null);

export function UiFeedbackProvider({ children }) {
  const [confirmState, setConfirmState] = useState(null);
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'info', duration = 3600) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message: String(message || ''), type }]);
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showConfirm = useCallback((options) => {
    const opts = typeof options === 'string' ? { message: options } : (options || {});
    return new Promise((resolve) => {
      setConfirmState({
        title: opts.title || 'Konfirmasi Tindakan',
        message: opts.message || 'Apakah Anda yakin ingin melanjutkan?',
        confirmText: opts.confirmText || 'Ya, Lanjutkan',
        cancelText: opts.cancelText || 'Batal',
        variant: opts.variant || 'danger', // 'danger' | 'warning' | 'info'
        resolve,
      });
    });
  }, []);

  const closeConfirm = useCallback((result) => {
    setConfirmState((prev) => {
      if (prev?.resolve) prev.resolve(result);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!confirmState) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') closeConfirm(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmState, closeConfirm]);

  const toastIcon = (type) => {
    if (type === 'success') return <FiCheckCircle size={18} />;
    if (type === 'error') return <FiXCircle size={18} />;
    if (type === 'warning') return <FiAlertTriangle size={18} />;
    return <FiInfo size={18} />;
  };

  return (
    <UiFeedbackContext.Provider value={{ showConfirm, showToast }}>
      {children}

      {/* Floating Modern Toast Stack */}
      {toasts.length > 0 && (
        <div className="uif-toast-stack" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`uif-toast uif-toast-${t.type}`}>
              <span className="uif-toast-icon">{toastIcon(t.type)}</span>
              <span className="uif-toast-msg">{t.message}</span>
              <button type="button" className="uif-toast-close" onClick={() => dismissToast(t.id)} aria-label="Tutup">
                <FiX size={15} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Modern Confirmation Modal */}
      {confirmState && (
        <div className="uif-overlay" onClick={() => closeConfirm(false)}>
          <div className="uif-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <button type="button" className="uif-modal-x" onClick={() => closeConfirm(false)} aria-label="Tutup">
              <FiX size={18} />
            </button>

            <div className={`uif-icon-badge uif-variant-${confirmState.variant}`}>
              {confirmState.variant === 'danger' ? (
                <FiTrash2 size={24} />
              ) : confirmState.variant === 'warning' ? (
                <FiAlertTriangle size={24} />
              ) : (
                <FiInfo size={24} />
              )}
            </div>

            <h3 className="uif-title">{confirmState.title}</h3>
            <p className="uif-message">{confirmState.message}</p>

            <div className="uif-actions">
              <button type="button" className="uif-btn uif-btn-cancel" onClick={() => closeConfirm(false)}>
                {confirmState.cancelText}
              </button>
              <button
                type="button"
                className={`uif-btn uif-btn-confirm uif-btn-${confirmState.variant}`}
                onClick={() => closeConfirm(true)}
                autoFocus
              >
                {confirmState.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </UiFeedbackContext.Provider>
  );
}

export function useUiFeedback() {
  const ctx = useContext(UiFeedbackContext);
  if (!ctx) {
    return {
      showConfirm: async (opts) => window.confirm(typeof opts === 'string' ? opts : opts?.message || 'Lanjutkan?'),
      showToast: (msg) => console.log('[Toast]', msg),
    };
  }
  return ctx;
}

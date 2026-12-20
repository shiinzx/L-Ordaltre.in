import { useEffect, useRef, useState } from 'react';
import { FiCheck, FiChevronDown } from 'react-icons/fi';
import './GlassSelect.css';

/**
 * GlassSelect — Frosted-glass custom dropdown replacing ugly OS native <select>.
 * Supports Light & Dark mode, optional colored status dots, optional left icon,
 * Esc-to-close, and click-outside dismissal.
 */
export default function GlassSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Pilih opsi...',
  icon = null,
  fullWidth = false,
  className = '',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const selectedOption = options.find((o) => String(o.value) === String(value));

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div
      ref={wrapRef}
      className={`gs-wrap ${fullWidth ? 'gs-full' : ''} ${open ? 'gs-open' : ''} ${className}`}
    >
      <button
        type="button"
        className="gs-trigger"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="gs-trigger-left">
          {icon && <span className="gs-left-icon">{icon}</span>}
          {selectedOption?.dotColor && (
            <span className="gs-dot" style={{ background: selectedOption.dotColor }} />
          )}
          <span className={`gs-label ${!selectedOption ? 'gs-placeholder' : ''}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <FiChevronDown size={15} className={`gs-chevron ${open ? 'gs-chevron-rot' : ''}`} />
      </button>

      {open && (
        <div className="gs-menu" role="listbox">
          {options.length === 0 ? (
            <div className="gs-empty">Tidak ada pilihan</div>
          ) : (
            options.map((opt) => {
              const isSelected = String(opt.value) === String(value);
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`gs-option ${isSelected ? 'gs-option-active' : ''}`}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <span className="gs-option-left">
                    {opt.dotColor && (
                      <span className="gs-dot" style={{ background: opt.dotColor }} />
                    )}
                    <span>{opt.label}</span>
                  </span>
                  {isSelected && <FiCheck size={14} className="gs-check" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

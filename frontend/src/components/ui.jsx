import { AlertCircle, Check, LoaderCircle, Search, X } from "lucide-react";

export function PageTitle({ eyebrow, title, description, action }) {
  return (
    <div className="page-title flex items-end justify-between gap-6">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Button({ children, variant = "primary", className = "", ...props }) {
  return (
    <button className={`button button-${variant} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function StatusBadge({ value, label }) {
  const normalized = String(value || "unknown").toLowerCase().replaceAll(" ", "-");
  return <span className={`status-badge status-${normalized}`}>{label || value || "Unknown"}</span>;
}

export function SearchInput({ value, onChange, placeholder }) {
  return (
    <label className="search-input">
      <Search size={16} aria-hidden="true" />
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </label>
  );
}

export function LoadingState({ label = "Memuat data" }) {
  return (
    <div className="state-panel" role="status">
      <LoaderCircle className="spin" size={22} />
      <span>{label}…</span>
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="state-panel empty-state">
      <span className="empty-mark">—</span>
      <strong>{title}</strong>
      <span>{description}</span>
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="state-panel error-state" role="alert">
      <AlertCircle size={20} />
      <strong>Data belum dapat dimuat</strong>
      <span>{message}</span>
      {onRetry && <Button variant="secondary" onClick={onRetry}>Coba lagi</Button>}
    </div>
  );
}

export function Modal({ title, subtitle, onClose, children, wide = false }) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className={`modal ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-header">
          <div>
            <p className="eyebrow">KodePromo studio</p>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button className="icon-button" aria-label="Tutup" onClick={onClose}><X size={19} /></button>
        </header>
        {children}
      </section>
    </div>
  );
}

export function Toast({ toast, onDismiss }) {
  if (!toast) return null;
  return (
    <div className={`toast toast-${toast.type || "success"}`} role="status">
      {toast.type === "error" ? <AlertCircle size={18} /> : <Check size={18} />}
      <span>{toast.message}</span>
      <button className="icon-button" onClick={onDismiss} aria-label="Tutup notifikasi"><X size={16} /></button>
    </div>
  );
}

export function Field({ label, hint, children, className = "" }) {
  return (
    <label className={`field ${className}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function DetailRow({ label, value }) {
  return <div className="detail-row"><span>{label}</span><strong>{value || "—"}</strong></div>;
}

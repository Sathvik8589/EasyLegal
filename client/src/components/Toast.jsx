import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export default function Toast({ toast, onClose }) {
  if (!toast) return null;

  const isSuccess = toast.type === 'success';
  return (
    <div
      className={`fixed bottom-4 right-4 z-50 flex max-w-sm items-start gap-3 rounded-xl border bg-white p-4 shadow-xl ${
        isSuccess ? 'border-emerald-200' : 'border-rose-200'
      }`}
      role={isSuccess ? 'status' : 'alert'}
      aria-live="polite"
    >
      {isSuccess ? (
        <CheckCircle2 className="mt-0.5 shrink-0 text-emerald-600" size={19} />
      ) : (
        <AlertCircle className="mt-0.5 shrink-0 text-rose-600" size={19} />
      )}
      <p className="flex-1 text-sm leading-5 text-slate-700">{toast.message}</p>
      <button
        aria-label="Dismiss notification"
        className="rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        onClick={onClose}
        type="button"
      >
        <X aria-hidden="true" size={16} />
      </button>
    </div>
  );
}

import { Moon, Scale, ShieldCheck, Sun } from 'lucide-react';

export default function Header({ isDark, onToggleDark }) {
  return (
    <header className="border-b border-slate-200/80 bg-white/90">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <a className="flex items-center gap-3" href="/" aria-label="EasyLegal home">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-700 text-white shadow-sm">
            <Scale aria-hidden="true" size={21} />
          </span>
          <span>
            <span className="block text-lg font-bold tracking-tight text-slate-900">
              EasyLegal
            </span>
            <span className="hidden text-xs text-slate-500 sm:block">
              Legal documents, made clearer
            </span>
          </span>
        </a>
        <div className="flex items-center gap-2">
          <button
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={isDark}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700"
            onClick={onToggleDark}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            type="button"
          >
            {isDark ? <Sun aria-hidden="true" size={17} /> : <Moon aria-hidden="true" size={17} />}
            <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
          </button>
          <span className="hidden items-center gap-2 rounded-full bg-teal-50 px-3 py-2 text-xs font-medium text-teal-800 sm:inline-flex">
            <ShieldCheck aria-hidden="true" size={15} />
            Temporary processing
          </span>
        </div>
      </div>
      <div className="border-t border-amber-200 bg-amber-50">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-1.5 text-[11px] leading-4 text-amber-950 sm:px-6 sm:text-xs lg:px-8">
          <ShieldCheck aria-hidden="true" className="shrink-0 text-amber-700" size={14} />
          <p>
            <span className="font-semibold">Information only—not legal advice.</span>{' '}
            OCR may contain errors; check the original and consult a lawyer.
          </p>
        </div>
      </div>
    </header>
  );
}

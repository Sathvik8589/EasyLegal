import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  BadgeCheck,
  BookOpenCheck,
  LockKeyhole,
  MessageCircle,
  Upload,
} from 'lucide-react';
import Header from './components/Header.jsx';
import ResultsView from './components/ResultsView.jsx';
import Toast from './components/Toast.jsx';
import UploadCard from './components/UploadCard.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { useAnalysis } from './hooks/useAnalysis.js';

const privacyAcknowledgementKey = 'easylegal-privacy-acknowledged';

export default function App() {
  const [toast, setToast] = useState(null);
  const [isDark, setIsDark] = useState(false);
  const [privacyState, setPrivacyState] = useState(() => {
    try {
      return {
        acknowledged:
          window.sessionStorage.getItem(privacyAcknowledgementKey) === 'true',
        storageAvailable: true,
      };
    } catch {
      return { acknowledged: false, storageAvailable: false };
    }
  });
  const [maskPersonalDetails, setMaskPersonalDetails] = useState(true);
  const toastTimer = useRef(null);
  const privacyAcknowledged = privacyState.acknowledged;

  function acknowledgePrivacy() {
    try {
      window.sessionStorage.setItem(privacyAcknowledgementKey, 'true');
      setPrivacyState({ acknowledged: true, storageAvailable: true });
    } catch {
      setPrivacyState({ acknowledged: true, storageAvailable: false });
    }
  }

  function notify(message, type = 'error') {
    setToast({ message, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  }

  const workflow = useAnalysis(notify);

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const hasWorkspace = Boolean(workflow.document);

  return (
    <div
      className={`theme-shell min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-teal-50/70 via-slate-50 to-slate-100 text-slate-900 ${
        isDark ? 'dark' : ''
      }`}
    >
      <Header
        isDark={isDark}
        onToggleDark={() => setIsDark((current) => !current)}
      />
      <main className="mx-auto max-w-5xl px-4 pb-14 pt-8 sm:px-6 sm:pt-12 lg:px-8">
        <ErrorBoundary>
        {hasWorkspace ? (
          <ResultsView
            analysis={workflow.analysis}
            analysisErrors={workflow.analysisErrors}
            analysisTasks={workflow.analysisTasks}
            document={workflow.document}
            onAsk={workflow.ask}
            onNotify={notify}
            onReset={workflow.reset}
            onRetryTask={workflow.retryTask}
            suggestions={workflow.suggestions}
            suggestionsError={workflow.suggestionsError}
            suggestionsStatus={workflow.suggestionsStatus}
          />
        ) : (
          <>
            <section className="mx-auto mb-8 max-w-4xl text-center" aria-labelledby="home-hero-title">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-teal-100 bg-white/80 px-3 py-1.5 text-xs font-semibold text-teal-800 shadow-sm">
                <BookOpenCheck aria-hidden="true" size={15} />
                A clearer way to read legal documents
              </div>
              <h1
                className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl lg:text-5xl"
                id="home-hero-title"
              >
                Got a legal paper you don&apos;t understand?{' '}
                <span className="text-teal-800">Upload it and just ask.</span>
              </h1>
              <p className="mx-auto mt-4 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base sm:leading-7">
                EasyLegal reads your agreements, notices and documents and explains them in
                simple words. Spot risky clauses, get answers in your own language.
              </p>

              <ol
                aria-label="How EasyLegal works"
                className="mt-7 grid overflow-hidden rounded-2xl border border-slate-200 bg-white/85 text-left shadow-sm sm:grid-cols-3"
              >
                <li className="flex items-start gap-3 border-b border-slate-100 p-4 sm:border-b-0 sm:border-r">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800">
                    <Upload aria-hidden="true" size={19} />
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-slate-900">Upload</span>
                    <span className="mt-1 block text-xs leading-5 text-slate-600">
                      a PDF, Word file, or a photo of the paper
                    </span>
                  </span>
                </li>
                <li className="flex items-start gap-3 border-b border-slate-100 p-4 sm:border-b-0 sm:border-r">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-800">
                    <MessageCircle aria-hidden="true" size={19} />
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-slate-900">Ask</span>
                    <span className="mt-1 block text-xs leading-5 text-slate-600">
                      type or speak any question
                    </span>
                  </span>
                </li>
                <li className="flex items-start gap-3 p-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800">
                    <BadgeCheck aria-hidden="true" size={19} />
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-slate-900">Understand</span>
                    <span className="mt-1 block text-xs leading-5 text-slate-600">
                      get plain answers with proof from your document
                    </span>
                  </span>
                </li>
              </ol>

              <div
                aria-label="Document types handled"
                className="mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-medium text-slate-600 sm:gap-x-3"
              >
                <span className="font-semibold text-slate-700">We handle:</span>
                {[
                  'Rental agreements',
                  'FIRs',
                  'Court notices',
                  'Loan papers',
                  'Job contracts',
                  'Terms & conditions',
                ].map((type) => (
                  <span className="inline-flex items-center gap-2" key={type}>
                    <span aria-hidden="true" className="text-teal-600">·</span>
                    {type}
                  </span>
                ))}
              </div>
            </section>

            <UploadCard
              document={workflow.document}
              error={workflow.error}
              onFile={workflow.startFile}
              onImages={workflow.startImages}
              onNotify={notify}
              onRetry={workflow.retry}
              onText={workflow.startText}
              privacyAcknowledged={privacyAcknowledged}
              privacyStorageAvailable={privacyState.storageAvailable}
              onAcknowledgePrivacy={acknowledgePrivacy}
              maskPersonalDetails={maskPersonalDetails}
              onMaskPersonalDetailsChange={setMaskPersonalDetails}
              status={workflow.status}
              uploadProgress={workflow.uploadProgress}
            />
            <div className="mt-6 grid gap-3 text-xs leading-5 text-slate-600 sm:grid-cols-3">
              <div className="flex items-start gap-2 rounded-xl border border-white/80 bg-white/60 p-3">
                <LockKeyhole aria-hidden="true" className="mt-0.5 shrink-0 text-teal-700" size={15} />
                <span>
                  Text is sent to the AI provider for analysis and stored temporarily by
                  the hosting service for up to 1 hour, then deleted.
                </span>
              </div>
              <div className="flex items-start gap-2 rounded-xl border border-white/80 bg-white/60 p-3">
                <BookOpenCheck aria-hidden="true" className="mt-0.5 shrink-0 text-teal-700" size={15} />
                <span>Explanations are based on the text you provide.</span>
              </div>
              <div className="flex items-start gap-2 rounded-xl border border-white/80 bg-white/60 p-3">
                <ArrowDown aria-hidden="true" className="mt-0.5 shrink-0 text-teal-700" size={15} />
                <span>Always verify important details and consult a qualified lawyer.</span>
              </div>
            </div>
          </>
        )}
        </ErrorBoundary>
      </main>
      <footer className="border-t border-slate-200/80 bg-white/60">
        <div className="mx-auto max-w-5xl px-4 py-5 text-center text-xs leading-5 text-slate-500 sm:px-6 lg:px-8">
          EasyLegal provides information, not legal advice. OCR may contain errors; compare
          with the original and consult a qualified lawyer before making decisions.
        </div>
      </footer>
      <Toast onClose={() => setToast(null)} toast={toast} />
    </div>
  );
}

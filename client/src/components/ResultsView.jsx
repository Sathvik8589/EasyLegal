import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  ChevronDown,
  Download,
  FileCheck2,
  LoaderCircle,
  MessageCircle,
  MessageSquareText,
  Mic,
  MicOff,
  Quote,
  RefreshCw,
  Send,
  ShieldAlert,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { getApiError, translateDocument } from '../api.js';

const tabs = ['Summary', 'Risky Clauses', 'Key Details', 'Original Text'];

const severityStyles = {
  high: 'bg-rose-100 text-rose-800 ring-rose-200',
  medium: 'bg-amber-100 text-amber-800 ring-amber-200',
  low: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
};

function EmptyState({ children }) {
  return (
    <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
      {children}
    </p>
  );
}

function SummaryTab({ summary }) {
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50 to-white p-5 sm:p-6">
        <div className="flex items-center gap-2 text-sm font-bold text-teal-900">
          <BadgeCheck aria-hidden="true" size={18} />
          In a nutshell
        </div>
        <div className="prose prose-slate mt-3 max-w-none text-sm leading-7">
          <ReactMarkdown>{summary.tldr}</ReactMarkdown>
        </div>
      </section>

      <section>
        <h3 className="mb-3 text-base font-bold text-slate-900">Key points</h3>
        {summary.key_points?.length ? (
          <ul className="space-y-3">
            {summary.key_points.map((point, index) => (
              <li className="flex gap-3 text-sm leading-6 text-slate-700" key={`${index}-${point}`}>
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-teal-50 text-xs font-bold text-teal-800">
                  {index + 1}
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState>No key points were returned.</EmptyState>
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-emerald-900">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Your rights
          </h3>
          {summary.your_rights?.length ? (
            <ul className="space-y-2.5 text-sm leading-6 text-slate-700">
              {summary.your_rights.map((right, index) => (
                <li className="flex gap-2" key={`${index}-${right}`}>
                  <span className="text-emerald-700">•</span>
                  {right}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-600">No rights were listed in the summary.</p>
          )}
        </div>
        <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-5">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-sky-900">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            Your obligations
          </h3>
          {summary.your_obligations?.length ? (
            <ul className="space-y-2.5 text-sm leading-6 text-slate-700">
              {summary.your_obligations.map((obligation, index) => (
                <li className="flex gap-2" key={`${index}-${obligation}`}>
                  <span className="text-sky-700">•</span>
                  {obligation}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-600">No obligations were listed in the summary.</p>
          )}
        </div>
      </section>

      <section>
        <h3 className="mb-3 text-base font-bold text-slate-900">Legal words, simply explained</h3>
        {summary.jargon_explained?.length ? (
          <div className="space-y-2">
            {summary.jargon_explained.map((item, index) => (
              <details
                className="group rounded-xl border border-slate-200 bg-white"
                key={`${index}-${item.term}`}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-sm font-semibold text-slate-800 marker:hidden">
                  <span>{item.term}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className="shrink-0 text-slate-400 transition group-open:rotate-180"
                    size={17}
                  />
                </summary>
                <p className="border-t border-slate-100 px-4 py-3 text-sm leading-6 text-slate-600">
                  {item.meaning}
                </p>
              </details>
            ))}
          </div>
        ) : (
          <EmptyState>No legal terms were listed.</EmptyState>
        )}
      </section>
    </div>
  );
}

function RiskGauge({ score, label }) {
  const color =
    score >= 60 ? '#e11d48' : score >= 30 ? '#d97706' : '#059669';
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div
        className="grid h-20 w-20 shrink-0 place-items-center rounded-full p-2"
        style={{
          background: `conic-gradient(${color} ${score * 3.6}deg, #e2e8f0 0deg)`,
        }}
        role="img"
        aria-label={`Overall risk score ${score} out of 100`}
      >
        <div className="grid h-full w-full place-items-center rounded-full bg-white text-center">
          <span>
            <span className="block text-xl font-bold leading-6 text-slate-900">{score}</span>
            <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">
              / 100
            </span>
          </span>
        </div>
      </div>
      <div>
        <p className="text-sm font-bold text-slate-900">Overall risk level</p>
        <p className="mt-1 text-sm font-semibold" style={{ color }}>
          {label}
        </p>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          A guide to clauses that may deserve a closer look.
        </p>
      </div>
    </div>
  );
}

function RisksTab({ risks, overallRisk, onAskAbout }) {
  const [severityFilter, setSeverityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const categories = [...new Set(risks.map((risk) => risk.category))].sort();
  const filteredRisks = risks.filter(
    (risk) =>
      (severityFilter === 'all' || risk.severity === severityFilter) &&
      (categoryFilter === 'all' || risk.category === categoryFilter),
  );

  return (
    <div className="space-y-5">
      <RiskGauge score={overallRisk?.score ?? 0} label={overallRisk?.label ?? 'Low'} />
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="flex-1 text-xs font-semibold text-slate-600">
          Filter by severity
          <select
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
            onChange={(event) => setSeverityFilter(event.target.value)}
            value={severityFilter}
          >
            <option value="all">All severities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
        <label className="flex-1 text-xs font-semibold text-slate-600">
          Filter by category
          <select
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
            onChange={(event) => setCategoryFilter(event.target.value)}
            value={categoryFilter}
          >
            <option value="all">All categories</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </label>
      </div>
      {filteredRisks.length ? (
        <div className="space-y-4">
          {filteredRisks.map((risk, index) => (
            <article
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              key={`${risk.category}-${risk.clause_text}-${index}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ring-1 ${
                    severityStyles[risk.severity] ?? severityStyles.low
                  }`}
                >
                  {risk.severity} risk
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold capitalize text-slate-600">
                  {risk.category.replaceAll('_', ' ')}
                </span>
              </div>
              <blockquote className="mt-4 border-l-2 border-rose-300 pl-4 text-sm font-medium leading-6 text-slate-800">
                “{risk.clause_text}”
              </blockquote>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Why it may matter
                  </p>
                  <p className="mt-1.5 text-sm leading-6 text-slate-700">{risk.why_risky}</p>
                </div>
                <div className="rounded-xl bg-teal-50/70 p-3.5">
                  <p className="text-xs font-bold uppercase tracking-wide text-teal-800">
                    What you could clarify
                  </p>
                  <p className="mt-1.5 text-sm leading-6 text-slate-700">{risk.suggestion}</p>
                </div>
              </div>
              <button
                className="mt-4 min-h-9 rounded-lg border border-teal-200 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700"
                onClick={() =>
                  onAskAbout(
                    `Can you explain why this clause may be risky: “${risk.clause_text}”?`,
                  )
                }
                type="button"
              >
                Ask about this
              </button>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState>
          {risks.length ? 'No clauses match these filters.' : 'No risks were identified in this document.'}
        </EmptyState>
      )}
    </div>
  );
}

function DataTable({ icon: Icon, title, columns, rows, emptyMessage, onAskAbout }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-4">
        <Icon aria-hidden="true" className="text-teal-700" size={18} />
        <h3 className="font-bold text-slate-900">{title}</h3>
      </div>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {columns.map((column) => (
                  <th className="px-4 py-3 font-semibold" key={column.key} scope="col">
                    {column.label}
                  </th>
                ))}
                <th className="px-4 py-3 font-semibold" scope="col">
                  Ask
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, index) => (
                <tr className="text-slate-700" key={index}>
                  {columns.map((column) => (
                    <td className="px-4 py-3.5" key={column.key}>
                      {row[column.key] || 'Not mentioned'}
                    </td>
                  ))}
                  <td className="px-4 py-3.5">
                    <button
                      className="whitespace-nowrap font-semibold text-teal-800 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700"
                      onClick={() =>
                        onAskAbout(
                          `What does the document say about ${columns
                            .map(({ key, label }) => `${label}: ${row[key] || 'not mentioned'}`)
                            .join(', ')}?`,
                        )
                      }
                      type="button"
                    >
                      Ask about this
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-4 py-5 text-sm text-slate-500">{emptyMessage}</p>
      )}
    </section>
  );
}

function DetailsTab({ classification, summary, onAskAbout }) {
  return (
    <div className="space-y-4">
      <DataTable
        columns={[
          { key: 'name', label: 'Party' },
          { key: 'role', label: 'Role' },
        ]}
        emptyMessage="No parties were clearly identified."
        icon={FileCheck2}
        rows={summary.parties ?? classification.parties?.map((name) => ({ name, role: '' })) ?? []}
        title="People and organisations"
        onAskAbout={onAskAbout}
      />
      <DataTable
        columns={[
          { key: 'label', label: 'What it relates to' },
          { key: 'date', label: 'Date' },
        ]}
        emptyMessage="No important dates were listed."
        icon={CalendarDays}
        rows={summary.important_dates ?? []}
        title="Important dates"
        onAskAbout={onAskAbout}
      />
      <DataTable
        columns={[
          { key: 'label', label: 'What it relates to' },
          { key: 'amount', label: 'Amount' },
        ]}
        emptyMessage="No money amounts were listed."
        icon={Wallet}
        rows={summary.money_involved ?? []}
        title="Money involved"
        onAskAbout={onAskAbout}
      />
    </div>
  );
}

const confidenceStyles = {
  high: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  medium: 'bg-amber-50 text-amber-800 ring-amber-200',
  low: 'bg-slate-100 text-slate-700 ring-slate-200',
};

function welcomeMessage(documentType) {
  const type = documentType?.replaceAll('_', ' ') || 'document';
  return `I've read your document. It looks like a ${type}. Ask me anything about it, for example what it means, what you have to pay, or what happens if you break a rule.`;
}

function speechLanguage(language) {
  const normalized = language?.toLocaleLowerCase() ?? '';
  if (
    normalized.includes('hindi') ||
    normalized === 'hi' ||
    /[\u0900-\u097f]/u.test(language ?? '')
  ) {
    return 'hi-IN';
  }
  if (
    normalized.includes('telugu') ||
    normalized === 'te' ||
    /[\u0c00-\u0c7f]/u.test(language ?? '')
  ) {
    return 'te-IN';
  }
  return 'en-IN';
}

function AskTab({
  documentId,
  documentType,
  documentLanguage,
  lowerConfidence,
  suggestions,
  suggestionsStatus,
  suggestionsError,
  prefill,
  onPrefillConsumed,
  onAsk,
  onNotify,
}) {
  const [messages, setMessages] = useState(() => [
    { id: 0, role: 'assistant', content: welcomeMessage(documentType), welcome: true },
  ]);
  const [question, setQuestion] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const messageId = useRef(0);
  const bottomRef = useRef(null);
  const composerRef = useRef(null);
  const recognitionRef = useRef(null);
  const consumedPrefillRef = useRef(null);

  useEffect(() => {
    setMessages((current) =>
      current.map((message) =>
        message.welcome
          ? { ...message, content: welcomeMessage(documentType) }
          : message,
      ),
    );
  }, [documentType]);

  useEffect(() => {
    composerRef.current?.focus();
    return () => recognitionRef.current?.stop();
  }, []);

  useEffect(() => {
    if (!prefill || consumedPrefillRef.current === prefill.id) return;
    consumedPrefillRef.current = prefill.id;
    setQuestion(prefill.question);
    composerRef.current?.focus();
    onPrefillConsumed(prefill.id);
  }, [prefill, onPrefillConsumed]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [isSending, messages]);

  async function sendQuestion(rawQuestion) {
    const currentQuestion = rawQuestion.trim();
    if (!currentQuestion || isSending) return;

    const currentMessageId = ++messageId.current;
    const history = messages
      .filter((message) => !message.welcome)
      .slice(-12)
      .map(({ role, content }) => ({ role, content }));
    setMessages((current) => [
      ...current,
      { id: currentMessageId, role: 'user', content: currentQuestion },
    ]);
    setQuestion('');
    if (composerRef.current) composerRef.current.style.height = '';
    setIsSending(true);
    try {
      const result = await onAsk(currentQuestion, history);
      const displayedResult = lowerConfidence
        ? {
            ...result,
            confidence:
              { high: 'medium', medium: 'low', low: 'low' }[
                result.confidence?.toLowerCase()
              ] ?? 'low',
          }
        : result;
      setMessages((current) => [
        ...current,
        {
          id: ++messageId.current,
          role: 'assistant',
          content: result.answer,
          result: displayedResult,
        },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current.filter((message) => message.id !== currentMessageId),
        {
          id: ++messageId.current,
          role: 'assistant',
          content: error.message,
        },
      ]);
      setQuestion(currentQuestion);
      if (composerRef.current) {
        composerRef.current.style.height = 'auto';
        composerRef.current.style.height = `${Math.min(
          composerRef.current.scrollHeight,
          144,
        )}px`;
      }
    } finally {
      setIsSending(false);
    }
  }

  function submitQuestion(event) {
    event.preventDefault();
    void sendQuestion(question);
  }

  function handleQuestionChange(event) {
    setQuestion(event.target.value);
    event.target.style.height = 'auto';
    event.target.style.height = `${Math.min(event.target.scrollHeight, 144)}px`;
  }

  function toggleVoiceInput() {
    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }

    const Recognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      onNotify('Voice input is not supported by this browser.');
      return;
    }

    const language = speechLanguage(documentLanguage);
    const recognition = new Recognition();
    recognition.lang = language;
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .slice(event.resultIndex)
        .map((result) => result[0].transcript)
        .join(' ')
        .trim();
      if (!transcript) return;
      setQuestion((current) => `${current}${current.trim() ? ' ' : ''}${transcript}`);
      requestAnimationFrame(() => {
        if (composerRef.current) {
          composerRef.current.style.height = 'auto';
          composerRef.current.style.height = `${Math.min(
            composerRef.current.scrollHeight,
            144,
          )}px`;
        }
      });
    };
    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        onNotify('Voice input could not start. Check microphone permission and try again.');
      }
    };
    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      onNotify('Voice input could not start. Please try again.');
    }
  }

  function handleComposerKeyDown(event) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <div className="flex min-h-[420px] flex-col">
      <div className="mb-4 flex items-center gap-2">
        <MessageCircle aria-hidden="true" className="text-teal-700" size={19} />
        <div>
          <h3 className="font-bold text-slate-900">Ask about this document</h3>
          <p className="text-xs text-slate-500">Answers use the document excerpts only.</p>
          {lowerConfidence && (
            <p className="text-xs text-amber-800">
              Confidence is shown one level lower because OCR warnings were reported.
            </p>
          )}
        </div>
      </div>
      <div
        aria-live="polite"
        className="min-h-[320px] max-h-[min(60vh,520px)] flex-1 space-y-4 overflow-y-auto rounded-2xl bg-slate-50 p-3 sm:p-4"
      >
        {messages.map((message, index) => (
            <div
              className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              key={message.id ?? `${message.role}-${index}`}
            >
              <article
                className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-6 ${
                  message.role === 'user'
                    ? 'rounded-br-md bg-teal-800 text-white'
                    : 'rounded-bl-md border border-slate-200 bg-white text-slate-700'
                }`}
              >
                {message.role === 'user' ? (
                  <p>{message.content}</p>
                ) : (
                  <>
                    <div className="prose prose-sm max-w-none">
                      <ReactMarkdown>{message.content}</ReactMarkdown>
                    </div>
                    {message.result && <details className="group mt-3 border-t border-slate-100 pt-3">
                      <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-slate-600 marker:hidden">
                        <Quote aria-hidden="true" className="text-teal-700" size={14} />
                        Source quotes from document
                        <ChevronDown
                          aria-hidden="true"
                          className="ml-auto text-slate-400 transition group-open:rotate-180"
                          size={15}
                        />
                      </summary>
                      {message.result?.supporting_quotes?.length ? (
                        <div className="mt-2 space-y-1.5">
                        {message.result.supporting_quotes.map((quote, quoteIndex) => (
                          <blockquote
                            className="border-l-2 border-teal-300 pl-2 text-xs italic leading-5 text-slate-600"
                            key={`${quoteIndex}-${quote}`}
                          >
                            “{quote}”
                          </blockquote>
                        ))}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-slate-500">
                          No source quotes were returned for this answer.
                        </p>
                      )}
                    </details>}
                    {message.result && <div className="mt-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ring-1 ${
                          confidenceStyles[message.result?.confidence] ?? confidenceStyles.low
                        }`}
                      >
                        {message.result?.confidence ?? 'low'} confidence
                      </span>
                    </div>}
                    {message.result?.needs_lawyer && (
                      <div className="mt-3 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-950">
                        <MessageSquareText
                          aria-hidden="true"
                          className="mt-0.5 shrink-0 text-amber-800"
                          size={15}
                        />
                        <p>
                          <span className="font-bold">Consult a lawyer.</span> This is not
                          legal advice. Speak with a qualified lawyer before deciding what
                          to do.
                        </p>
                      </div>
                    )}
                  </>
                )}
              </article>
            </div>
          ))}
        {isSending && (
          <div className="flex justify-start" role="status" aria-label="Assistant is thinking">
            <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3.5">
              <span className="sr-only">Looking through the document</span>
              {[0, 1, 2].map((dot) => (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 animate-bounce rounded-full bg-teal-600"
                  key={dot}
                  style={{ animationDelay: `${dot * 140}ms` }}
                />
              ))}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>
      <div className="mt-3">
        {suggestionsStatus === 'loading' && (
          <p className="text-xs text-slate-500" role="status">
            Finding useful questions…
          </p>
        )}
        {suggestionsStatus === 'error' && (
          <p className="text-xs text-slate-500" role="status">
            {suggestionsError || 'Suggested questions are unavailable.'} You can still ask
            anything.
          </p>
        )}
        {suggestions.length > 0 && (
          <div aria-label="Suggested questions" className="flex max-h-24 flex-wrap gap-2 overflow-y-auto">
            {suggestions.map((suggestion) => (
              <button
                className="rounded-full border border-teal-200 bg-white px-3 py-1.5 text-left text-xs leading-5 text-teal-900 transition hover:border-teal-500 hover:bg-teal-50 disabled:opacity-60"
                disabled={isSending}
                key={suggestion}
                onClick={() => void sendQuestion(suggestion)}
                type="button"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
      </div>
      <form className="mt-4 flex gap-2" onSubmit={submitQuestion}>
        <label className="sr-only" htmlFor={`question-${documentId}`}>
          Ask a question. Press Enter to send, or Shift and Enter for a new line.
        </label>
        <textarea
          className="min-h-11 max-h-36 min-w-0 flex-1 resize-none overflow-y-auto rounded-xl border border-slate-300 px-4 py-3 text-sm leading-5 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
          disabled={isSending}
          id={`question-${documentId}`}
          onChange={handleQuestionChange}
          onKeyDown={handleComposerKeyDown}
          placeholder="Ask a question… (Enter to send, Shift+Enter for a new line)"
          ref={composerRef}
          value={question}
          rows={1}
        />
        <button
          aria-label={isListening ? 'Stop voice input' : 'Ask a question by voice'}
          aria-pressed={isListening}
          className={`grid h-11 w-11 shrink-0 place-items-center self-center rounded-xl border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 ${
            isListening
              ? 'border-rose-300 bg-rose-50 text-rose-700'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
          disabled={isSending}
          onClick={toggleVoiceInput}
          type="button"
        >
          {isListening ? <MicOff aria-hidden="true" size={17} /> : <Mic aria-hidden="true" size={17} />}
        </button>
        <button
          aria-label="Send question"
          className="grid h-11 w-11 shrink-0 place-items-center self-center rounded-xl bg-teal-800 text-white transition hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={isSending || !question.trim()}
          type="submit"
        >
          <Send aria-hidden="true" size={17} />
        </button>
      </form>
      <p className="mt-1.5 text-right text-[11px] text-slate-400">
        Enter to send · Shift+Enter for a new line
      </p>
    </div>
  );
}

function OriginalTextTab({ document }) {
  const images = useMemo(
    () =>
      (document.originalImages ?? []).map((file) => ({
        file,
        preview: URL.createObjectURL(file),
      })),
    [document.originalImages],
  );

  useEffect(
    () => () => images.forEach(({ preview }) => URL.revokeObjectURL(preview)),
    [images],
  );

  return (
    <div className="space-y-5">
      {images.length > 0 && (
        <section>
          <h3 className="mb-3 text-sm font-bold text-slate-900">Original page images</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {images.map(({ file, preview }, index) => (
              <figure className="overflow-hidden rounded-xl border border-slate-200 bg-white" key={`${file.name}-${index}`}>
                <img
                  alt={`Original page ${index + 1}: ${file.name}`}
                  className="h-52 w-full bg-slate-50 object-contain"
                  src={preview}
                />
                <figcaption className="truncate border-t border-slate-100 px-3 py-2 text-xs text-slate-600">
                  Page {index + 1}: {file.name}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
      <section>
        <h3 className="mb-3 text-sm font-bold text-slate-900">Text read from your document</h3>
        {document.sourceType === 'image' && (
          <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950">
            This text was read from your image by AI and may contain errors. Please compare
            with your original.
          </p>
        )}
        {document.originalTextLoading ? (
          <p className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-5 text-sm text-slate-600" role="status">
            <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
            Loading the extracted text…
          </p>
        ) : document.originalTextError ? (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-800" role="alert">
            {document.originalTextError}
          </p>
        ) : (
          <pre className="max-h-[65vh] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-700 sm:text-sm">
            {document.originalText || 'No extracted text is available.'}
          </pre>
        )}
      </section>
    </div>
  );
}

function AnalysisTaskNotice({ task, label, tasks, errors, onRetry }) {
  const taskStatus = tasks[task];
  if (taskStatus === 'done') return null;
  if (taskStatus === 'error') {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        <p>{errors[task] || `${label} could not be completed.`}</p>
        <button
          className="mt-2 inline-flex items-center gap-1.5 font-semibold underline underline-offset-2"
          onClick={() => onRetry(task)}
          type="button"
        >
          <RefreshCw aria-hidden="true" size={14} />
          Retry {label.toLowerCase()}
        </button>
      </div>
    );
  }
  return (
    <p className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-5 text-sm text-slate-600" role="status">
      <LoaderCircle aria-hidden="true" className="animate-spin text-teal-700" size={17} />
      {label} is being prepared. You can ask questions while you wait.
    </p>
  );
}

function PrintReport({ document, summary, risks, overallRisk }) {
  return (
    <article aria-hidden="true" className="print-report">
      <header className="mb-8 border-b border-slate-300 pb-4">
        <p className="text-sm font-bold uppercase tracking-widest">EasyLegal</p>
        <h1 className="mt-2 text-2xl font-bold">{document.filename}</h1>
        <p className="mt-1 text-sm">Plain-language document report</p>
      </header>

      <section className="print-section">
        <h2>Summary</h2>
        <p>{summary.tldr}</p>
        <h3>Key points</h3>
        <ul>{summary.key_points.map((point, index) => <li key={index}>{point}</li>)}</ul>
        <div className="print-columns">
          <div>
            <h3>Your rights</h3>
            <ul>{summary.your_rights.map((right, index) => <li key={index}>{right}</li>)}</ul>
          </div>
          <div>
            <h3>Your obligations</h3>
            <ul>
              {summary.your_obligations.map((obligation, index) => (
                <li key={index}>{obligation}</li>
              ))}
            </ul>
          </div>
        </div>
        <h3>People and organisations</h3>
        <ul>
          {summary.parties.map((party, index) => (
            <li key={index}>{party.name} — {party.role}</li>
          ))}
        </ul>
        <h3>Important dates</h3>
        <ul>
          {summary.important_dates.map((item, index) => (
            <li key={index}>{item.label}: {item.date}</li>
          ))}
        </ul>
        <h3>Money involved</h3>
        <ul>
          {summary.money_involved.map((item, index) => (
            <li key={index}>{item.label}: {item.amount}</li>
          ))}
        </ul>
        <h3>Legal words, simply explained</h3>
        <ul>
          {summary.jargon_explained.map((item, index) => (
            <li key={index}>{item.term}: {item.meaning}</li>
          ))}
        </ul>
      </section>

      <section className="print-section">
        <h2>Risk review: {overallRisk.label} ({overallRisk.score}/100)</h2>
        {risks.length ? risks.map((risk, index) => (
          <div className="print-risk" key={index}>
            <h3>{risk.severity.toUpperCase()} · {risk.category.replaceAll('_', ' ')}</h3>
            <blockquote>“{risk.clause_text}”</blockquote>
            <p><strong>Why it may matter:</strong> {risk.why_risky}</p>
            <p><strong>What you could clarify:</strong> {risk.suggestion}</p>
          </div>
        )) : <p>No risks were identified in this document.</p>}
      </section>

      <footer className="mt-8 border-t border-slate-300 pt-3 text-xs">
        This tool provides information, not legal advice. OCR may contain errors; compare
        with the original and consult a qualified lawyer before making decisions.
      </footer>
    </article>
  );
}

export default function ResultsView({
  document,
  analysis,
  analysisTasks,
  analysisErrors,
  suggestions,
  suggestionsStatus,
  suggestionsError,
  onAsk,
  onNotify,
  onReset,
  onRetryTask,
}) {
  const [activeTab, setActiveTab] = useState('Summary');
  const tabRefs = useRef([]);
  const prefillIdRef = useRef(0);
  const [prefill, setPrefill] = useState(null);
  const [language, setLanguage] = useState('English');
  const [translatedSummary, setTranslatedSummary] = useState(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const classification = analysis?.classification;
  const summary = translatedSummary ?? analysis?.summary;
  const risks = analysis?.risks ?? [];
  const overallRisk = analysis?.overallRisk ?? { score: 0, label: 'Low' };
  const tasks = analysisTasks ?? {};
  const errors = analysisErrors ?? {};
  const completedTasks = Object.values(tasks).filter((task) => task === 'done').length;
  const hasRunningTasks = Object.values(tasks).some(
    (task) => task === 'pending' || task === 'running',
  );
  const hasFailedTasks = Object.values(tasks).some((task) => task === 'error');
  const lowerConfidence =
    document.sourceType === 'image' && document.ocrWarnings?.length > 0;

  useEffect(() => {
    setTranslatedSummary(null);
  }, [document.documentId]);

  useEffect(
    () => () => {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    },
    [],
  );

  const handleAskAbout = useCallback((question) => {
    prefillIdRef.current += 1;
    setPrefill({ id: prefillIdRef.current, question });
  }, []);

  const consumePrefill = useCallback((id) => {
    setPrefill((current) => (current?.id === id ? null : current));
  }, []);

  async function changeLanguage(event) {
    const nextLanguage = event.target.value;
    const previousLanguage = language;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setLanguage(nextLanguage);
    setIsTranslating(true);
    try {
      const response = await translateDocument(document.documentId, nextLanguage);
      setTranslatedSummary(response.data.summary);
    } catch (error) {
      setLanguage(previousLanguage);
      onNotify(getApiError(error));
    } finally {
      setIsTranslating(false);
    }
  }

  function toggleReadAloud() {
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      onNotify('Read aloud is not supported by this browser.');
      return;
    }
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const languageCode = { English: 'en-IN', Hindi: 'hi-IN', Telugu: 'te-IN' }[language];
    const utterance = new SpeechSynthesisUtterance(
      [summary.tldr, ...summary.key_points].join('. '),
    );
    utterance.lang = languageCode;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = (event) => {
      setIsSpeaking(false);
      if (event.error !== 'canceled' && event.error !== 'interrupted') {
        onNotify('The browser could not read this summary aloud.');
      }
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setIsSpeaking(true);
  }

  function handleTabKeyDown(event, index) {
    let nextIndex = index;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;

    event.preventDefault();
    setActiveTab(tabs[nextIndex]);
    tabRefs.current[nextIndex]?.focus();
  }

  const label = classification?.type?.replaceAll('_', ' ') ?? 'identifying document type';

  return (
    <>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">
            Workspace
          </p>
          <h1 className="mt-1 truncate text-xl font-bold text-slate-900 sm:text-2xl">
            {document.filename}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {label} · {document.charCount.toLocaleString()} characters
            {classification?.language ? ` · ${classification.language}` : ''}
            {document.pageCount ? ` · ${document.pageCount} pages` : ''}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {document.maskPersonalDetails
              ? `Personal details masked before AI analysis: ${document.maskedItemCount ?? 0}`
              : 'Personal-detail masking was off'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              hasFailedTasks
                ? 'bg-amber-50 text-amber-900'
                : hasRunningTasks
                  ? 'bg-teal-50 text-teal-900'
                  : 'bg-emerald-50 text-emerald-900'
            }`}
            role="status"
          >
            {hasRunningTasks && (
              <LoaderCircle aria-hidden="true" className="animate-spin" size={13} />
            )}
            {hasRunningTasks
              ? `Analyzing… ${completedTasks} of 3 done`
              : hasFailedTasks
                ? `Analysis issue · ${completedTasks} of 3 done`
                : 'Analysis complete'}
          </span>
          <button
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700"
            onClick={onReset}
            type="button"
          >
            <ArrowLeft aria-hidden="true" size={16} />
            Upload another document
          </button>
        </div>
      </header>

      {document.warnings?.length > 0 && (
        <ul aria-label="Document processing warnings" className="mb-4 space-y-2" role="status">
          {document.warnings.map((warning) => (
            <li
              className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950"
              key={warning}
            >
              <ShieldAlert aria-hidden="true" className="mt-0.5 shrink-0" size={15} />
              {warning}
            </li>
          ))}
        </ul>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <section className="no-print min-w-0 overflow-hidden rounded-3xl border border-teal-100 bg-white p-4 shadow-[0_24px_70px_-45px_rgba(15,23,42,0.3)] sm:p-5">
          <AskTab
            documentId={document.documentId}
            documentLanguage={classification?.language}
            documentType={classification?.type}
            lowerConfidence={lowerConfidence}
            onAsk={onAsk}
            onNotify={onNotify}
            onPrefillConsumed={consumePrefill}
            prefill={prefill}
            suggestions={suggestions ?? []}
            suggestionsError={suggestionsError}
            suggestionsStatus={suggestionsStatus}
          />
        </section>

        <section className="min-w-0 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_24px_70px_-45px_rgba(15,23,42,0.3)]">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
            <div>
              <h2 className="font-bold text-slate-900">Your document</h2>
              <p className="mt-1 text-xs text-slate-500">
                Review the explanation and compare it with the original text.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs font-semibold text-slate-600">
                Summary language
                <select
                  aria-label="Summary language"
                  className="mt-1 block min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:opacity-60"
                  disabled={!summary || isTranslating}
                  onChange={changeLanguage}
                  value={language}
                >
                  <option value="English">English</option>
                  <option value="Hindi">Hindi</option>
                  <option value="Telugu">Telugu</option>
                </select>
              </label>
              <button
                aria-label={isSpeaking ? 'Stop reading aloud' : 'Read summary aloud'}
                aria-pressed={isSpeaking}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 disabled:opacity-50"
                disabled={!summary || isTranslating}
                onClick={toggleReadAloud}
                type="button"
              >
                {isSpeaking ? <VolumeX aria-hidden="true" size={15} /> : <Volume2 aria-hidden="true" size={15} />}
                {isSpeaking ? 'Stop' : 'Read aloud'}
              </button>
              <button
                aria-label="Download report as PDF using the print dialog"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 disabled:opacity-50"
                disabled={!summary || !analysis?.risks}
                onClick={() => window.print()}
                type="button"
              >
                <Download aria-hidden="true" size={15} />
                PDF
              </button>
            </div>
          </div>
          {isTranslating && (
            <p className="px-5 pt-3 text-right text-xs text-teal-800" role="status">
              Translating summary…
            </p>
          )}
          <div className="border-b border-slate-200 px-3 sm:px-4">
            <div
              aria-label="Document sections"
              className="-mb-px flex gap-1 overflow-x-auto"
              role="tablist"
            >
              {tabs.map((tab, index) => (
                <button
                  aria-controls="workspace-document-panel"
                  aria-selected={activeTab === tab}
                  className={`shrink-0 border-b-2 px-2.5 py-3 text-xs font-semibold transition sm:px-3 sm:text-sm ${
                    activeTab === tab
                      ? 'border-teal-700 text-teal-800'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                  id={`workspace-tab-${index}`}
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  ref={(element) => {
                    tabRefs.current[index] = element;
                  }}
                  role="tab"
                  tabIndex={activeTab === tab ? 0 : -1}
                  type="button"
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
          <div
            aria-labelledby={`workspace-tab-${tabs.indexOf(activeTab)}`}
            className="min-h-[520px] p-4 sm:p-5"
            id="workspace-document-panel"
            role="tabpanel"
            tabIndex={0}
          >
            {activeTab === 'Summary' &&
              (summary ? (
                <SummaryTab summary={summary} />
              ) : (
                <AnalysisTaskNotice
                  errors={errors}
                  label="Summary"
                  onRetry={onRetryTask}
                  task="summary"
                  tasks={tasks}
                />
              ))}
            {activeTab === 'Risky Clauses' &&
              (tasks.risks === 'done' ? (
                <RisksTab
                  onAskAbout={handleAskAbout}
                  overallRisk={overallRisk}
                  risks={risks}
                />
              ) : (
                <AnalysisTaskNotice
                  errors={errors}
                  label="Risk review"
                  onRetry={onRetryTask}
                  task="risks"
                  tasks={tasks}
                />
              ))}
            {activeTab === 'Key Details' &&
              (summary && classification ? (
                <DetailsTab
                  classification={classification}
                  onAskAbout={handleAskAbout}
                  summary={summary}
                />
              ) : (
                <AnalysisTaskNotice
                  errors={errors}
                  label="Key details"
                  onRetry={() => onRetryTask(summary ? 'classification' : 'summary')}
                  task={summary ? 'classification' : 'summary'}
                  tasks={tasks}
                />
              ))}
            {activeTab === 'Original Text' && <OriginalTextTab document={document} />}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-[11px] text-slate-500 sm:px-5">
            <span className="inline-flex items-center gap-1.5">
              <ShieldAlert aria-hidden="true" size={14} />
              Information only—not legal advice. OCR may contain errors.
            </span>
            {analysis?.verification && (
              <span>
                Verification: {analysis.verification.verifiedQuotedClauses} of{' '}
                {analysis.verification.totalQuotedClauses} quotes checked
              </span>
            )}
          </div>
        </section>
      </div>

      {summary && analysis?.risks && (
        <PrintReport
          document={document}
          overallRisk={overallRisk}
          risks={risks}
          summary={summary}
        />
      )}
    </>
  );
}

import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ExternalLink, FileText, Send, Trash2 } from 'lucide-react';
import { formatUtcTime } from '../lib/format.ts';
import type { ChatMessage, EconomicReport, MarketQuote } from '../shared/types.ts';

const REPORTS_STORAGE_KEY = 'bank_taky_reports_v1';

interface AiAnalystViewProps {
  selectedSymbol: string;
  selectedQuote?: MarketQuote;
  pendingPrompt: string | null;
  onConsumePendingPrompt: () => void;
}

const QUICK_PROMPTS = [
  'Analyze today’s major global market moves and explain why prices are rising or falling.',
  'How are US Treasury yields, the US Dollar Index, and Gold interacting right now?',
  'Summarize the latest central bank outlook across the Fed, ECB, BoJ, and BoE.',
  'Identify key macroeconomic risks and cross-asset trends over the next 30 days.',
];

const REPORT_FOCUSES = [
  'Global Multi-Asset & Macroeconomics',
  'Equities & Technology Sector',
  'Forex, Central Banks & Sovereign Yields',
  'Commodities: Gold, Silver & Crude Oil',
  'Cryptocurrency & Digital Asset Markets',
];

export function AiAnalystView({
  selectedSymbol,
  selectedQuote,
  pendingPrompt,
  onConsumePendingPrompt,
}: AiAnalystViewProps) {
  const [mode, setMode] = useState<'chat' | 'reports'>('chat');

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Reports state
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [focus, setFocus] = useState(REPORT_FOCUSES[0]);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reports, setReports] = useState<EconomicReport[]>(() => {
    try {
      const raw = localStorage.getItem(REPORTS_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as EconomicReport[];
    } catch {
      // ignore
    }
    return [];
  });
  const [activeReportId, setActiveReportId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(reports.slice(0, 12)));
    } catch {
      // ignore
    }
  }, [reports]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || sending) return;

    setMode('chat');
    setChatError(null);
    if (!textOverride) setInput('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: prompt,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setSending(true);

    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          symbol: selectedSymbol,
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const body = (await res.json()) as {
        content?: string;
        sources?: Array<{ url: string; title?: string }>;
        timestamp?: string;
        error?: string;
      };
      if (!res.ok || !body.content) {
        throw new Error(body.error || `HTTP ${res.status}`);
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: body.content,
        sources: body.sources ?? [],
        timestamp: body.timestamp ?? new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to reach AI analyst.');
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (pendingPrompt) {
      const p = pendingPrompt;
      onConsumePendingPrompt();
      void sendMessage(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  const handleGenerateReport = async () => {
    if (generatingReport) return;
    setGeneratingReport(true);
    setReportError(null);
    try {
      const res = await fetch('/api/ai/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timeframe, focus }),
      });
      const body = (await res.json()) as EconomicReport & { error?: string };
      if (!res.ok || !body.content) {
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      setReports((prev) => [body, ...prev]);
      setActiveReportId(body.id);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Unable to generate economic report.');
    } finally {
      setGeneratingReport(false);
    }
  };

  const activeReport = reports.find((r) => r.id === activeReportId) ?? reports[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Header + Mode Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#F4F6FA] tracking-tight">
            Financial Intelligence Analyst
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Live market-grounded analysis, catalyst explanations, and structured daily, weekly, and monthly reports.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-[#0B1220] p-1 rounded-md border border-slate-800 self-start sm:self-auto">
          <button
            onClick={() => setMode('chat')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'chat'
                ? 'bg-[#D4AF37] text-[#05080F]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Analyst Desk
          </button>
          <button
            onClick={() => setMode('reports')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'reports'
                ? 'bg-[#D4AF37] text-[#05080F]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Economic Reports
          </button>
        </div>
      </div>

      {/* Explicit Uncertainty & Risk Banner */}
      <div className="px-4 py-2.5 rounded-md border border-[#D4AF37]/25 bg-[#D4AF37]/[0.05] text-xs text-[#E5D49B]">
        <strong className="font-semibold text-[#E8C964]">Uncertainty & Risk Notice:</strong> Forecasts and scenario commentary reflect current public data and web sources at the time of analysis. Financial markets carry substantial risk and unexpected catalysts; this platform provides informational intelligence only, not personalized investment advice.
      </div>

      {mode === 'chat' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Chat Thread */}
          <div className="lg:col-span-8 bg-[#0B1220] border border-slate-800/80 rounded-lg flex flex-col min-h-[540px] max-h-[700px] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800/70 flex items-center justify-between bg-[#080E1A]">
              <div className="text-xs">
                <span className="font-semibold text-[#F4F6FA]">BANK TAKY Research Desk</span>
                {selectedQuote && (
                  <span className="text-slate-400">
                    {' '}· Context: {selectedQuote.displaySymbol} ({selectedQuote.name})
                  </span>
                )}
              </div>
              {messages.length > 0 && (
                <button
                  onClick={() => setMessages([])}
                  className="text-xs text-slate-400 hover:text-rose-400 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col justify-center items-center text-center px-4 py-8">
                  <h2 className="font-display text-lg font-semibold text-[#F4F6FA]">
                    Ask About Any Market, Asset, or Economy
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-400 max-w-md">
                    Every briefing combines live BANK TAKY price feeds with real-time web verification across central banks, earnings, and economic releases.
                  </p>
                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl">
                    {QUICK_PROMPTS.map((q) => (
                      <button
                        key={q}
                        onClick={() => void sendMessage(q)}
                        className="p-3 rounded-md border border-slate-800 bg-[#080E1A] text-left text-xs text-slate-300 hover:border-[#D4AF37]/50 hover:text-[#F4F6FA] transition-colors cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg p-4 border ${
                      msg.role === 'user'
                        ? 'bg-[#111B30] border-slate-700/70 ml-auto max-w-2xl'
                        : 'bg-[#080E1A] border-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
                      <span className={msg.role === 'assistant' ? 'text-[#E8C964] font-medium' : 'text-slate-200 font-medium'}>
                        {msg.role === 'assistant' ? 'BANK TAKY Intelligence' : 'Inquiry'}
                      </span>
                      <span className="font-mono tabular-nums">{formatUtcTime(msg.timestamp)}</span>
                    </div>
                    {msg.role === 'assistant' ? (
                      <div className="bt-prose">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                      </div>
                    ) : (
                      <p className="text-sm text-[#F4F6FA] whitespace-pre-wrap">{msg.content}</p>
                    )}

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-800/70 flex items-center gap-3 flex-wrap text-[11px] text-slate-400">
                        <span className="text-slate-500">Sources:</span>
                        {msg.sources.map((s, i) => (
                          <a
                            key={`${s.url}-${i}`}
                            href={s.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-slate-300 hover:text-[#E8C964] inline-flex items-center gap-1 underline underline-offset-2"
                          >
                            {s.title || new URL(s.url).hostname}
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}

              {sending && (
                <div className="rounded-lg p-4 border border-slate-800/80 bg-[#080E1A] text-xs font-mono text-[#E8C964]">
                  Cross-referencing live prices and verified economic sources…
                </div>
              )}

              {chatError && (
                <div className="rounded-md p-3 border border-rose-500/40 bg-rose-950/30 text-xs text-rose-300">
                  {chatError}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
              className="p-3 border-t border-slate-800/70 bg-[#080E1A] flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask why a market is moving, macro risks, FX outlook…"
                className="flex-1 px-3.5 py-2.5 text-sm bg-[#05080F] border border-slate-800 rounded-md text-[#F4F6FA] placeholder-slate-500 focus:outline-none focus:border-[#D4AF37]/60"
              />
              <button
                type="submit"
                disabled={sending || input.trim().length < 2}
                className="px-4 py-2.5 rounded-md bg-[#D4AF37] text-[#05080F] text-xs font-semibold hover:bg-[#E8C964] disabled:opacity-40 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          </div>

          {/* Research Context Sidebar */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-[#0B1220] border border-slate-800/80 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-[#F4F6FA] mb-3">Quick Research Briefs</h3>
              <div className="space-y-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={`side-${q}`}
                    onClick={() => void sendMessage(q)}
                    disabled={sending}
                    className="w-full text-left p-2.5 rounded border border-slate-800/80 bg-[#080E1A] text-xs text-slate-300 hover:border-[#D4AF37]/50 hover:text-[#E8C964] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {selectedQuote && (
              <div className="bg-[#0B1220] border border-slate-800/80 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-semibold text-[#F4F6FA]">Focused Instrument</h3>
                <div className="text-xs text-slate-400">
                  <div className="text-[#E8C964] font-semibold">{selectedQuote.displaySymbol}</div>
                  <div>{selectedQuote.name}</div>
                </div>
                <button
                  onClick={() =>
                    void sendMessage(
                      `Give me a concise institutional breakdown of ${selectedQuote.name} (${selectedQuote.displaySymbol}): why it is moving today, key macro drivers, critical levels to watch, and an explicit uncertainty warning.`
                    )
                  }
                  disabled={sending}
                  className="w-full py-2 px-3 rounded-md bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#E8C964] text-xs font-medium hover:bg-[#D4AF37]/25 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Analyze {selectedQuote.displaySymbol} Now
                </button>
              </div>
            )}
          </aside>
        </div>
      ) : (
        /* Reports Generator Mode */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-[#0B1220] border border-slate-800/80 rounded-lg p-4 space-y-4">
              <div>
                <h2 className="text-base font-display font-semibold text-[#F4F6FA]">
                  Generate Economic Report
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Structured multi-asset briefing grounded in live prices and verified global news.
                </p>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Report Horizon</label>
                <div className="grid grid-cols-3 gap-1 bg-[#080E1A] p-1 rounded border border-slate-800">
                  {(['daily', 'weekly', 'monthly'] as const).map((tf) => (
                    <button
                      key={tf}
                      onClick={() => setTimeframe(tf)}
                      className={`py-1.5 text-xs font-medium rounded capitalize transition-colors cursor-pointer ${
                        timeframe === tf
                          ? 'bg-[#D4AF37]/20 text-[#E8C964]'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Focus Area</label>
                <select
                  value={focus}
                  onChange={(e) => setFocus(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#060B15] border border-slate-800 rounded-md text-[#F4F6FA] focus:outline-none focus:border-[#D4AF37]/60"
                >
                  {REPORT_FOCUSES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={() => void handleGenerateReport()}
                disabled={generatingReport}
                className="w-full py-2.5 px-4 rounded-md bg-[#D4AF37] text-[#05080F] text-xs font-semibold hover:bg-[#E8C964] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {generatingReport ? 'Compiling Report…' : `Generate ${timeframe.charAt(0).toUpperCase() + timeframe.slice(1)} Report`}
              </button>

              {reportError && (
                <div className="p-2.5 rounded border border-rose-500/40 bg-rose-950/30 text-xs text-rose-300">
                  {reportError}
                </div>
              )}
            </div>

            {reports.length > 0 && (
              <div className="bg-[#0B1220] border border-slate-800/80 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-800/70 text-xs font-semibold text-[#F4F6FA]">
                  Saved Reports ({reports.length})
                </div>
                <div className="divide-y divide-slate-800/50 max-h-72 overflow-y-auto">
                  {reports.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => setActiveReportId(r.id)}
                      className={`w-full text-left px-4 py-3 text-xs transition-colors cursor-pointer ${
                        activeReport?.id === r.id ? 'bg-[#D4AF37]/10' : 'hover:bg-slate-800/35'
                      }`}
                    >
                      <div className="font-medium text-[#F4F6FA] truncate">{r.focus}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400 capitalize font-mono">
                        {r.timeframe} · {formatUtcTime(r.generatedAt)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>

          <div className="lg:col-span-8 bg-[#0B1220] border border-slate-800/80 rounded-lg p-6 min-h-[520px]">
            {generatingReport ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-2 py-16">
                <FileText className="w-6 h-6 text-[#E8C964]" />
                <div className="text-sm font-medium text-[#F4F6FA]">
                  Preparing BANK TAKY {timeframe} briefing…
                </div>
                <div className="text-xs text-slate-400 font-mono">
                  Synthesizing live quotes, macro trends, and verified web sources
                </div>
              </div>
            ) : activeReport ? (
              <div>
                <div className="pb-4 mb-5 border-b border-slate-800/70 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="text-[11px] font-medium text-[#E8C964] capitalize">
                      {activeReport.timeframe} Institutional Briefing · {formatUtcTime(activeReport.generatedAt)}
                    </div>
                    <h2 className="mt-1 text-xl font-display font-semibold text-[#F4F6FA]">
                      {activeReport.title}
                    </h2>
                  </div>
                  <button
                    onClick={() => {
                      const blob = new Blob([activeReport.content], { type: 'text/markdown' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `bank-taky-${activeReport.timeframe}-report.md`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="px-3 py-1.5 text-xs rounded border border-slate-700 text-slate-200 hover:border-[#D4AF37]/50 hover:text-[#E8C964] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Export Markdown
                  </button>
                </div>

                <div className="bt-prose">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeReport.content}</ReactMarkdown>
                </div>

                {activeReport.sources.length > 0 && (
                  <div className="mt-6 pt-4 border-t border-slate-800/70 flex items-center gap-3 flex-wrap text-[11px] text-slate-400">
                    <span className="text-slate-500">Verified Sources:</span>
                    {activeReport.sources.map((s, i) => (
                      <a
                        key={`${s.url}-${i}`}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-300 hover:text-[#E8C964] inline-flex items-center gap-1 underline underline-offset-2"
                      >
                        {s.title || new URL(s.url).hostname}
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center py-16">
                <FileText className="w-7 h-7 text-slate-600 mb-3" />
                <h2 className="text-base font-display font-semibold text-[#F4F6FA]">
                  No Reports Generated Yet
                </h2>
                <p className="mt-1 text-xs text-slate-400 max-w-sm">
                  Select a horizon and focus area on the left to compile an institutional economic briefing with cited sources and risk disclosures.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

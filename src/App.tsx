import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { DEFAULT_WATCHLIST } from './shared/catalog.ts';
import { useMarketStream } from './hooks/useMarketStream.ts';
import { formatUtcTime } from './lib/format.ts';
import { AiAnalystView } from './components/AiAnalystView.tsx';
import { CalendarView } from './components/CalendarView.tsx';
import { DashboardView, type NavTab } from './components/DashboardView.tsx';
import { EconomyView } from './components/EconomyView.tsx';
import { LiveTickerRibbon } from './components/LiveTickerRibbon.tsx';
import { MarketsView } from './components/MarketsView.tsx';
import { NewsView } from './components/NewsView.tsx';

const WATCHLIST_STORAGE_KEY = 'bank_taky_watchlist_v1';

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'markets', label: 'Markets' },
  { id: 'economy', label: 'Economy' },
  { id: 'news', label: 'News' },
  { id: 'calendar', label: 'Calendar' },
];

export default function App() {
  const {
    quotes,
    quotesBySymbol,
    tickDirections,
    status,
    connectionState,
    lastUpdateAt,
    loading,
    error,
    refreshNow,
  } = useMarketStream();

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('^GSPC');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pendingAiPrompt, setPendingAiPrompt] = useState<string | null>(null);

  const [watchlist, setWatchlist] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_WATCHLIST;
  });

  useEffect(() => {
    try {
      localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(watchlist));
    } catch {
      // ignore
    }
  }, [watchlist]);

  const toggleWatchlist = (symbol: string) => {
    setWatchlist((prev) =>
      prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [symbol, ...prev]
    );
  };

  const handleSelectSymbol = (symbol: string) => {
    setSelectedSymbol(symbol);
    if (activeTab === 'economy' || activeTab === 'news' || activeTab === 'calendar') {
      setActiveTab('markets');
    }
  };

  const handleAskAi = (symbol: string) => {
    const q = quotesBySymbol.get(symbol);
    const label = q ? `${q.name} (${q.displaySymbol})` : symbol;
    setSelectedSymbol(symbol);
    setPendingAiPrompt(
      `Analyze ${label} right now: explain the current move and key drivers (macro, yields, earnings, flows, or geopolitics), outline near-term trends, and include an explicit uncertainty warning.`
    );
    setActiveTab('analyst');
  };

  const handleNavigate = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isLiveStream = connectionState === 'connected' && status.cryptoStream === 'live';

  return (
    <div className="min-h-screen flex flex-col bg-[#05080F] text-[#F4F6FA]">
      {/* Top Bar — 3 clean zones: Brand wordmark, Nav links, Primary action */}
      <header className="sticky top-0 z-40 h-14 bg-[#060A13]/95 backdrop-blur-md border-b border-[#D4AF37]/20">
        <div className="max-w-[1600px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element luxury brand wordmark */}
          <button
            onClick={() => handleNavigate('overview')}
            className="font-display text-lg sm:text-xl font-semibold tracking-[0.14em] text-[#E8C964] hover:text-[#F4F6FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            BANK TAKY
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                onClick={() => handleNavigate(item.id)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 border-b ${
                  activeTab === item.id
                    ? 'text-[#F4F6FA] border-[#D4AF37]'
                    : 'text-slate-400 border-transparent hover:text-[#F4F6FA]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single primary CTA (+ mobile menu button) */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => handleNavigate('analyst')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'analyst'
                  ? 'bg-[#E8C964] text-[#05080F]'
                  : 'bg-[#D4AF37] text-[#05080F] hover:bg-[#E8C964]'
              }`}
            >
              AI Analyst
            </button>

            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-1.5 rounded text-slate-300 hover:text-[#E8C964] cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-[#080D18] border-b border-slate-800 px-4 py-3 flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                onClick={() => handleNavigate(item.id)}
                className={`text-left px-3 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  activeTab === item.id
                    ? 'bg-[#D4AF37]/15 text-[#E8C964]'
                    : 'text-slate-300 hover:bg-slate-800/60'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Live Global Price Ticker Ribbon */}
      <LiveTickerRibbon
        quotesBySymbol={quotesBySymbol}
        onSelectSymbol={handleSelectSymbol}
      />

      {/* Error Notice when initial feed fails */}
      {error && quotes.length === 0 && (
        <div className="max-w-[1600px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="px-4 py-2.5 rounded-md border border-amber-500/35 bg-amber-950/30 text-xs text-amber-200 flex items-center justify-between gap-4">
            <span>Market feed temporarily unavailable ({error}). Automatic reconnection is active.</span>
            <button
              onClick={() => void refreshNow()}
              className="underline font-medium hover:text-white cursor-pointer whitespace-nowrap"
            >
              Retry now
            </button>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'overview' && (
          <DashboardView
            quotes={quotes}
            quotesBySymbol={quotesBySymbol}
            tickDirections={tickDirections}
            watchlist={watchlist}
            onToggleWatchlist={toggleWatchlist}
            selectedSymbol={selectedSymbol}
            onSelectSymbol={handleSelectSymbol}
            onNavigate={handleNavigate}
            onAskAi={handleAskAi}
            lastUpdateAt={lastUpdateAt}
          />
        )}

        {activeTab === 'markets' && (
          <MarketsView
            quotes={quotes}
            quotesBySymbol={quotesBySymbol}
            tickDirections={tickDirections}
            watchlist={watchlist}
            onToggleWatchlist={toggleWatchlist}
            selectedSymbol={selectedSymbol}
            onSelectSymbol={setSelectedSymbol}
            onAskAi={handleAskAi}
            onRefresh={refreshNow}
            loading={loading}
          />
        )}

        {activeTab === 'economy' && <EconomyView />}

        {activeTab === 'news' && <NewsView />}

        {activeTab === 'calendar' && <CalendarView />}

        {activeTab === 'analyst' && (
          <AiAnalystView
            selectedSymbol={selectedSymbol}
            selectedQuote={quotesBySymbol.get(selectedSymbol)}
            pendingPrompt={pendingAiPrompt}
            onConsumePendingPrompt={() => setPendingAiPrompt(null)}
          />
        )}
      </main>

      {/* Quiet Institutional Footer with Real Data Transparency */}
      <footer className="border-t border-slate-800/70 bg-[#060A13] mt-10">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-400">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-display font-semibold tracking-[0.12em] text-[#E8C964]">
              BANK TAKY
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isLiveStream
                    ? 'bg-emerald-400'
                    : connectionState === 'connected'
                      ? 'bg-[#D4AF37]'
                      : 'bg-rose-400'
                }`}
                aria-hidden="true"
              />
              {isLiveStream
                ? `Live stream (${status.cryptoSource})`
                : connectionState === 'connected'
                  ? `Connected (${status.cryptoSource})`
                  : 'Reconnecting'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[11px]">
              {status.loadedInstruments}/{status.totalInstruments || '—'} instruments · Updated {formatUtcTime(lastUpdateAt)}
            </span>
          </div>

          <div className="text-[11px] text-slate-500">
            Data via Yahoo Finance, Coinbase/Binance WS, CoinGecko, ExchangeRate-API, World Bank & international press feeds. Informational intelligence only.
          </div>
        </div>
      </footer>
    </div>
  );
}

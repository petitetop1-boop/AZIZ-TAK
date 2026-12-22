import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookmarkX, ExternalLink } from 'lucide-react';
import {
  formatEventDate,
  formatPercent,
  formatPrice,
  formatRelativeTime,
  formatUtcTime,
} from '../lib/format.ts';
import type { TickDirection } from '../hooks/useMarketStream.ts';
import type { CalendarEvent, MarketQuote, NewsItem } from '../shared/types.ts';
import { MarketHeatmap } from './MarketHeatmap.tsx';
import { Sparkline } from './Sparkline.tsx';
import { TradingChart } from './TradingChart.tsx';

export type NavTab = 'overview' | 'markets' | 'economy' | 'news' | 'calendar' | 'analyst';

const PULSE_SYMBOLS = ['^GSPC', 'BTC-USD', 'GC=F', 'CL=F', 'EURUSD=X', '^TNX'];

interface DashboardViewProps {
  quotes: MarketQuote[];
  quotesBySymbol: Map<string, MarketQuote>;
  tickDirections: Map<string, { dir: TickDirection; seq: number }>;
  watchlist: string[];
  onToggleWatchlist: (symbol: string) => void;
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onNavigate: (tab: NavTab) => void;
  onAskAi: (symbol: string) => void;
  lastUpdateAt: string | null;
}

export function DashboardView({
  quotes,
  quotesBySymbol,
  tickDirections,
  watchlist,
  onToggleWatchlist,
  selectedSymbol,
  onSelectSymbol,
  onNavigate,
  onAskAi,
  lastUpdateAt,
}: DashboardViewProps) {
  const [headlines, setHeadlines] = useState<NewsItem[]>([]);
  const [upcoming, setUpcoming] = useState<CalendarEvent[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/news')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: NewsItem[] } | null) => {
        if (active && data?.items) setHeadlines(data.items.slice(0, 6));
      })
      .catch(() => {});

    fetch('/api/calendar')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { events?: CalendarEvent[] } | null) => {
        if (!active || !data?.events) return;
        const now = Date.now();
        const future = data.events.filter((e) => Date.parse(e.date) >= now - 3600 * 1000);
        setUpcoming((future.length > 0 ? future : data.events).slice(0, 6));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const watchlistSet = useMemo(() => new Set(watchlist), [watchlist]);
  const watchlistQuotes = useMemo(
    () => watchlist.map((s) => quotesBySymbol.get(s)).filter((q): q is MarketQuote => Boolean(q)),
    [watchlist, quotesBySymbol]
  );

  return (
    <div className="space-y-6">
      {/* Executive Header Row */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#F4F6FA] tracking-tight">
            Global Financial Terminal
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Live multi-asset intelligence monitoring worldwide markets, central banks, and breaking macro catalysts.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-400">
          Last update: <span className="text-[#E8C964]">{formatUtcTime(lastUpdateAt)}</span>
        </div>
      </div>

      {/* 6-Instrument Global Pulse Strip */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {PULSE_SYMBOLS.map((sym) => {
          const q = quotesBySymbol.get(sym);
          const up = (q?.changePercent ?? 0) >= 0;
          const active = selectedSymbol === sym;
          const tick = tickDirections.get(sym);
          const flashClass =
            tick?.dir === 'up'
              ? 'bt-flash-up'
              : tick?.dir === 'down'
                ? 'bt-flash-down'
                : '';

          return (
            <button
              key={sym}
              onClick={() => onSelectSymbol(sym)}
              className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer bg-[#0B1220] ${
                active
                  ? 'border-[#D4AF37]/60'
                  : 'border-slate-800/80 hover:border-slate-700'
              } ${flashClass}`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <span className="font-semibold text-[#E8C964]">{q?.displaySymbol ?? sym}</span>
                <span className="text-slate-500 truncate">{q?.name.split(' ')[0] ?? ''}</span>
              </div>
              <div className="mt-2 font-mono tabular-nums text-base font-semibold text-[#F4F6FA]">
                {q ? formatPrice(q.price, q.decimals) : '—'}
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span
                  className={`font-mono tabular-nums text-[11px] font-medium ${
                    !q || q.changePercent === null
                      ? 'text-slate-500'
                      : up
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                  }`}
                >
                  {!q || q.changePercent === null
                    ? '—'
                    : `${up ? '▲' : '▼'} ${formatPercent(q.changePercent)}`}
                </span>
                <Sparkline data={q?.sparkline} positive={up} width={44} height={18} />
              </div>
            </button>
          );
        })}
      </section>

      {/* Main Command Deck: Interactive Chart + Custom Watchlist */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8 min-w-0">
          <TradingChart
            symbol={selectedSymbol}
            quote={quotesBySymbol.get(selectedSymbol)}
            isWatchlisted={watchlistSet.has(selectedSymbol)}
            onToggleWatchlist={onToggleWatchlist}
            onAskAi={onAskAi}
          />
        </div>

        {/* Custom Watchlist Panel */}
        <aside className="xl:col-span-4 bg-[#0B1220] border border-slate-800/80 rounded-lg flex flex-col overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-800/70 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#F4F6FA]">Custom Watchlist</h2>
              <p className="text-[11px] text-slate-400">{watchlist.length} tracked instruments</p>
            </div>
            <button
              onClick={() => onNavigate('markets')}
              className="text-xs text-[#E8C964] hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Add more
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="flex-1 divide-y divide-slate-800/50 overflow-y-auto max-h-[490px]">
            {watchlistQuotes.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No instruments watchlisted yet. Browse Live Markets to add stocks, crypto, FX, or commodities.
              </div>
            ) : (
              watchlistQuotes.map((q) => {
                const up = (q.changePercent ?? 0) >= 0;
                const active = selectedSymbol === q.symbol;
                const tick = tickDirections.get(q.symbol);
                const flashClass =
                  tick?.dir === 'up'
                    ? 'bt-flash-up'
                    : tick?.dir === 'down'
                      ? 'bt-flash-down'
                      : '';

                return (
                  <div
                    key={q.symbol}
                    onClick={() => onSelectSymbol(q.symbol)}
                    className={`px-4 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      active ? 'bg-[#D4AF37]/[0.08]' : 'hover:bg-slate-800/35'
                    } ${flashClass}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-[#F4F6FA]">{q.displaySymbol}</span>
                        {q.liveStream && (
                          <span className="text-[10px] text-[#E8C964]">Live</span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{q.name}</div>
                    </div>

                    <div className="hidden sm:block">
                      <Sparkline data={q.sparkline} positive={up} width={52} height={22} />
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-xs font-medium text-[#F4F6FA]">
                        {formatPrice(q.price, q.decimals)}
                      </div>
                      <div
                        className={`text-[11px] ${
                          q.changePercent === null
                            ? 'text-slate-500'
                            : up
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                        }`}
                      >
                        {q.changePercent === null
                          ? '—'
                          : `${up ? '▲' : '▼'} ${formatPercent(q.changePercent)}`}
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleWatchlist(q.symbol);
                      }}
                      className="p-1 text-slate-600 hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                      title={`Remove ${q.displaySymbol}`}
                      aria-label={`Remove ${q.displaySymbol} from watchlist`}
                    >
                      <BookmarkX className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>

      {/* Market Heatmap */}
      <MarketHeatmap
        quotes={quotes}
        selectedSymbol={selectedSymbol}
        onSelectSymbol={onSelectSymbol}
      />

      {/* Live News + Upcoming Economic Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-[#0B1220] border border-slate-800/80 rounded-lg overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-800/70 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F4F6FA]">Breaking Financial News</h2>
            <button
              onClick={() => onNavigate('news')}
              className="text-xs text-[#E8C964] hover:underline flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              All news
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-slate-800/50 flex-1">
            {headlines.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 font-mono">Loading live news wire…</div>
            ) : (
              headlines.map((item) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block px-4 py-3 hover:bg-slate-800/35 transition-colors group"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mb-1">
                    <span className={item.importance === 'high' ? 'text-[#E8C964] font-medium' : 'text-slate-300'}>
                      {item.source} · {item.market}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 shrink-0">
                      {formatRelativeTime(item.publishedAt)}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-[#F4F6FA] group-hover:text-[#E8C964] transition-colors line-clamp-2 leading-snug">
                      {item.title}
                    </p>
                    <ExternalLink className="w-3 h-3 text-slate-500 group-hover:text-[#E8C964] shrink-0 mt-0.5" />
                  </div>
                </a>
              ))
            )}
          </div>
        </section>

        <section className="bg-[#0B1220] border border-slate-800/80 rounded-lg overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-800/70 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F4F6FA]">Upcoming Economic Events</h2>
            <button
              onClick={() => onNavigate('calendar')}
              className="text-xs text-[#E8C964] hover:underline flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              Full calendar
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-slate-800/50 flex-1">
            {upcoming.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 font-mono">Loading economic calendar…</div>
            ) : (
              upcoming.map((ev) => {
                const dt = formatEventDate(ev.date);
                const impactColor =
                  ev.impact === 'High'
                    ? 'text-rose-400 font-semibold'
                    : ev.impact === 'Medium'
                      ? 'text-amber-400 font-medium'
                      : 'text-slate-400';

                return (
                  <div key={ev.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                        <span className="font-mono text-slate-300">{ev.currency}</span>
                        <span aria-hidden="true">·</span>
                        <span className={impactColor}>{ev.impact}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ev.category}</span>
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-[#F4F6FA] truncate">
                        {ev.title}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-[11px] text-[#E8C964]">{formatRelativeTime(ev.date)}</div>
                      <div className="text-[10px] text-slate-500">{dt.time}</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Bookmark, BookmarkCheck, RefreshCw, Search } from 'lucide-react';
import {
  formatCompactNumber,
  formatPercent,
  formatPrice,
  formatSignedPrice,
  formatUtcTime,
} from '../lib/format.ts';
import type { TickDirection } from '../hooks/useMarketStream.ts';
import type { AssetCategory, MarketQuote } from '../shared/types.ts';
import { Sparkline } from './Sparkline.tsx';
import { TradingChart } from './TradingChart.tsx';

type FilterTab = 'all' | 'watchlist' | AssetCategory;
type SortKey = 'name' | 'price' | 'changePercent' | 'volume';

interface MarketsViewProps {
  quotes: MarketQuote[];
  quotesBySymbol: Map<string, MarketQuote>;
  tickDirections: Map<string, { dir: TickDirection; seq: number }>;
  watchlist: string[];
  onToggleWatchlist: (symbol: string) => void;
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onAskAi: (symbol: string) => void;
  onRefresh: () => Promise<void>;
  loading: boolean;
}

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'all', label: 'All Markets' },
  { id: 'watchlist', label: 'Watchlist' },
  { id: 'indices', label: 'Indices' },
  { id: 'stocks', label: 'Equities' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'forex', label: 'Forex' },
  { id: 'commodities', label: 'Commodities' },
  { id: 'bonds', label: 'Yields & FX Index' },
];

export function MarketsView({
  quotes,
  quotesBySymbol,
  tickDirections,
  watchlist,
  onToggleWatchlist,
  selectedSymbol,
  onSelectSymbol,
  onAskAi,
  onRefresh,
  loading,
}: MarketsViewProps) {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('changePercent');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [refreshing, setRefreshing] = useState(false);

  const watchlistSet = useMemo(() => new Set(watchlist), [watchlist]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = quotes.filter((item) => {
      if (filter === 'watchlist' && !watchlistSet.has(item.symbol)) return false;
      if (filter !== 'all' && filter !== 'watchlist' && item.category !== filter) return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.displaySymbol.toLowerCase().includes(q) ||
          item.symbol.toLowerCase().includes(q) ||
          (item.sector ?? '').toLowerCase().includes(q) ||
          (item.region ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    rows.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'name') return a.name.localeCompare(b.name) * mul;
      if (sortKey === 'price') return (a.price - b.price) * mul;
      if (sortKey === 'volume') return ((a.volume ?? -1) - (b.volume ?? -1)) * mul;
      return ((a.changePercent ?? -999) - (b.changePercent ?? -999)) * mul;
    });
    return rows;
  }, [quotes, filter, search, sortKey, sortDir, watchlistSet]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 inline ml-1 text-[#E8C964]" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-1 text-[#E8C964]" />
    );
  };

  return (
    <div className="space-y-5">
      {/* Page Title */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#F4F6FA] tracking-tight">
            Live Global Markets
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Real-time quotes across indices, equities, crypto, forex, commodities, and sovereign yields.
          </p>
        </div>
        <button
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          className="px-3.5 py-2 text-xs font-medium rounded-md border border-slate-700/80 bg-[#0B1220] text-slate-200 hover:border-[#D4AF37]/50 hover:text-[#E8C964] transition-colors flex items-center gap-2 self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Sync Feeds
        </button>
      </div>

      {/* Interactive Chart for Currently Selected Symbol */}
      <TradingChart
        symbol={selectedSymbol}
        quote={quotesBySymbol.get(selectedSymbol)}
        isWatchlisted={watchlistSet.has(selectedSymbol)}
        onToggleWatchlist={onToggleWatchlist}
        onAskAi={onAskAi}
      />

      {/* Filter & Search Toolbar */}
      <div className="bg-[#0B1220] border border-slate-800/80 rounded-lg overflow-hidden">
        <div className="p-3 border-b border-slate-800/70 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
            {FILTER_TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setFilter(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === t.id
                    ? 'bg-[#D4AF37]/20 text-[#E8C964]'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                {t.label}
                {t.id === 'watchlist' ? ` (${watchlist.length})` : ''}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticker, name, region…"
              aria-label="Search market instruments"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#060B15] border border-slate-800 rounded-md text-[#F4F6FA] placeholder-slate-500 focus:outline-none focus:border-[#D4AF37]/60"
            />
          </div>
        </div>

        {/* High-Density Market Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-800/70 text-[11px] font-medium text-slate-400 bg-[#080E1A]">
                <th className="py-2.5 pl-4 pr-2 w-10"></th>
                <th
                  className="py-2.5 px-3 cursor-pointer hover:text-[#E8C964] select-none"
                  onClick={() => toggleSort('name')}
                >
                  Instrument {renderSortIcon('name')}
                </th>
                <th className="py-2.5 px-3">Market</th>
                <th
                  className="py-2.5 px-3 text-right cursor-pointer hover:text-[#E8C964] select-none"
                  onClick={() => toggleSort('price')}
                >
                  Last Price {renderSortIcon('price')}
                </th>
                <th className="py-2.5 px-3 text-right">Net Change</th>
                <th
                  className="py-2.5 px-3 text-right cursor-pointer hover:text-[#E8C964] select-none"
                  onClick={() => toggleSort('changePercent')}
                >
                  % Change {renderSortIcon('changePercent')}
                </th>
                <th
                  className="py-2.5 px-3 text-right cursor-pointer hover:text-[#E8C964] select-none"
                  onClick={() => toggleSort('volume')}
                >
                  Volume {renderSortIcon('volume')}
                </th>
                <th className="py-2.5 px-3 text-center">Trend</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50 text-xs">
              {loading && filtered.length === 0 ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} className="h-11">
                    <td colSpan={9} className="px-4">
                      <div className="h-3.5 bg-slate-800/50 rounded animate-pulse w-full" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    {filter === 'watchlist'
                      ? 'Your watchlist is empty. Click the bookmark icon next to any instrument to track it here.'
                      : 'No instruments match your current search or filter.'}
                  </td>
                </tr>
              ) : (
                filtered.map((q) => {
                  const up = (q.changePercent ?? 0) >= 0;
                  const active = selectedSymbol === q.symbol;
                  const saved = watchlistSet.has(q.symbol);
                  const tick = tickDirections.get(q.symbol);
                  const flashClass =
                    tick?.dir === 'up'
                      ? 'bt-flash-up'
                      : tick?.dir === 'down'
                        ? 'bt-flash-down'
                        : '';

                  return (
                    <tr
                      key={q.symbol}
                      onClick={() => onSelectSymbol(q.symbol)}
                      className={`h-12 transition-colors cursor-pointer ${
                        active ? 'bg-[#D4AF37]/[0.07]' : 'hover:bg-slate-800/35'
                      }`}
                    >
                      <td className="pl-4 pr-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWatchlist(q.symbol);
                          }}
                          className={`p-1 rounded transition-colors cursor-pointer ${
                            saved ? 'text-[#E8C964]' : 'text-slate-600 hover:text-slate-300'
                          }`}
                          aria-label={saved ? `Remove ${q.displaySymbol} from watchlist` : `Add ${q.displaySymbol} to watchlist`}
                        >
                          {saved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                        </button>
                      </td>
                      <td className="px-3">
                        <div className="font-semibold text-[#F4F6FA]">{q.displaySymbol}</div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[190px]">
                          {q.name}
                        </div>
                      </td>
                      <td className="px-3 text-slate-400 capitalize">
                        <span>{q.category}</span>
                        {q.liveStream && (
                          <span className="text-[#E8C964]"> · Live</span>
                        )}
                      </td>
                      <td
                        key={`${q.symbol}-${tick?.seq ?? 0}`}
                        className={`px-3 text-right font-mono tabular-nums font-medium text-[#F4F6FA] rounded ${flashClass}`}
                      >
                        {formatPrice(q.price, q.decimals)}
                      </td>
                      <td
                        className={`px-3 text-right font-mono tabular-nums ${
                          q.change === null
                            ? 'text-slate-500'
                            : up
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                        }`}
                      >
                        {formatSignedPrice(q.change, q.decimals)}
                      </td>
                      <td
                        className={`px-3 text-right font-mono tabular-nums font-medium ${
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
                      </td>
                      <td className="px-3 text-right font-mono tabular-nums text-slate-300">
                        {formatCompactNumber(q.volume)}
                      </td>
                      <td className="px-3">
                        <div className="flex justify-center">
                          <Sparkline data={q.sparkline} positive={up} />
                        </div>
                      </td>
                      <td className="pl-3 pr-4 text-right font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                        {q.stale ? <span className="text-amber-400">Stale · </span> : null}
                        {formatUtcTime(q.updatedAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, Search } from 'lucide-react';
import { formatRelativeTime, formatUtcTime } from '../lib/format.ts';
import type { NewsItem } from '../shared/types.ts';

export function NewsView() {
  const [items, setItems] = useState<NewsItem[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [marketFilter, setMarketFilter] = useState<string>('All');
  const [regionFilter, setRegionFilter] = useState<string>('All');
  const [sectorFilter, setSectorFilter] = useState<string>('All');
  const [importantOnly, setImportantOnly] = useState(false);
  const [query, setQuery] = useState('');

  const fetchNews = async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/news${force ? '?refresh=true' : ''}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { items: NewsItem[]; updatedAt: string };
      setItems(data.items);
      setUpdatedAt(data.updatedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load financial news.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void fetchNews(false);
    const id = setInterval(() => void fetchNews(false), 120000);
    return () => clearInterval(id);
  }, []);

  const markets = useMemo(
    () => ['All', ...Array.from(new Set(items.map((i) => i.market))).sort()],
    [items]
  );
  const regions = useMemo(
    () => ['All', ...Array.from(new Set(items.map((i) => i.region))).sort()],
    [items]
  );
  const sectors = useMemo(
    () => ['All', ...Array.from(new Set(items.map((i) => i.sector))).sort()],
    [items]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (marketFilter !== 'All' && item.market !== marketFilter) return false;
      if (regionFilter !== 'All' && item.region !== regionFilter) return false;
      if (sectorFilter !== 'All' && item.sector !== sectorFilter) return false;
      if (importantOnly && item.importance !== 'high') return false;
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          item.source.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, marketFilter, regionFilter, sectorFilter, importantOnly, query]);

  const highlighted = useMemo(
    () => filtered.filter((i) => i.importance === 'high').slice(0, 3),
    [filtered]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#F4F6FA] tracking-tight">
            Live Economic News
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Real-time financial dispatches from CNBC, MarketWatch, BBC Business, Federal Reserve, ECB, and CoinDesk.
            {updatedAt ? ` · Last updated ${formatUtcTime(updatedAt)}` : ''}
          </p>
        </div>
        <button
          onClick={() => void fetchNews(true)}
          disabled={refreshing}
          className="px-3.5 py-2 text-xs font-medium rounded-md border border-slate-700/80 bg-[#0B1220] text-slate-200 hover:border-[#D4AF37]/50 hover:text-[#E8C964] transition-colors flex items-center gap-2 self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh Wire
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-[#0B1220] border border-slate-800/80 rounded-lg p-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2.5 flex-wrap">
          <select
            value={marketFilter}
            onChange={(e) => setMarketFilter(e.target.value)}
            aria-label="Filter news by market"
            className="px-2.5 py-1.5 text-xs bg-[#060B15] border border-slate-800 rounded-md text-slate-200 focus:outline-none focus:border-[#D4AF37]/60"
          >
            {markets.map((m) => (
              <option key={m} value={m}>
                {m === 'All' ? 'All Markets' : m}
              </option>
            ))}
          </select>

          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            aria-label="Filter news by region"
            className="px-2.5 py-1.5 text-xs bg-[#060B15] border border-slate-800 rounded-md text-slate-200 focus:outline-none focus:border-[#D4AF37]/60"
          >
            {regions.map((r) => (
              <option key={r} value={r}>
                {r === 'All' ? 'All Regions' : r}
              </option>
            ))}
          </select>

          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            aria-label="Filter news by sector"
            className="px-2.5 py-1.5 text-xs bg-[#060B15] border border-slate-800 rounded-md text-slate-200 focus:outline-none focus:border-[#D4AF37]/60"
          >
            {sectors.map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All Sectors' : s}
              </option>
            ))}
          </select>

          <button
            onClick={() => setImportantOnly((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              importantOnly
                ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#E8C964]'
                : 'bg-[#060B15] border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            Key Events Only
          </button>
        </div>

        <div className="relative w-full lg:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter headlines…"
            aria-label="Filter news headlines"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#060B15] border border-slate-800 rounded-md text-[#F4F6FA] placeholder-slate-500 focus:outline-none focus:border-[#D4AF37]/60"
          />
        </div>
      </div>

      {/* Priority Highlighted Events */}
      {highlighted.length > 0 && !loading && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {highlighted.map((item) => (
            <a
              key={`hi-${item.id}`}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-[#0D1628] border border-[#D4AF37]/30 rounded-lg p-4 hover:border-[#D4AF37]/60 transition-colors flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-[11px] font-medium text-[#E8C964] mb-1.5">
                  Priority Event · {item.region} · {formatRelativeTime(item.publishedAt)}
                </div>
                <h2 className="text-sm font-display font-semibold text-[#F4F6FA] leading-snug">
                  {item.title}
                </h2>
                {item.summary && (
                  <p className="mt-2 text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {item.summary}
                  </p>
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-800/70">
                <span>
                  {item.source} · {item.market}
                </span>
                <ExternalLink className="w-3 h-3 text-[#E8C964] shrink-0" />
              </div>
            </a>
          ))}
        </section>
      )}

      {/* Chronological Wire Feed */}
      <section className="bg-[#0B1220] border border-slate-800/80 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/70 flex items-center justify-between text-xs text-slate-400">
          <span className="font-semibold text-[#F4F6FA]">Global News Wire</span>
          <span className="font-mono tabular-nums">{filtered.length} dispatches</span>
        </div>

        {loading && items.length === 0 ? (
          <div className="p-8 text-center text-xs font-mono text-slate-400">
            Aggregating international financial news feeds…
          </div>
        ) : error && items.length === 0 ? (
          <div className="p-8 text-center text-xs text-rose-400">
            {error}
            <div className="mt-3">
              <button
                onClick={() => void fetchNews(true)}
                className="px-3 py-1.5 rounded bg-slate-800 text-slate-200 cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No news articles match your active filters.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/50">
            {filtered.map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block px-4 py-3.5 hover:bg-slate-800/35 transition-colors group"
              >
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 max-w-4xl">
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 flex-wrap mb-1">
                      <span className={item.importance === 'high' ? 'text-[#E8C964] font-medium' : 'text-slate-300 font-medium'}>
                        {item.source}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.market}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.region}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.sector}</span>
                      {item.importance === 'high' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#E8C964] font-medium">High Impact</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-medium text-[#F4F6FA] group-hover:text-[#E8C964] transition-colors leading-snug">
                      {item.title}
                    </h3>
                    {item.summary && (
                      <p className="mt-1 text-xs text-slate-400 line-clamp-2 leading-relaxed">
                        {item.summary}
                      </p>
                    )}
                  </div>
                  <div className="flex sm:flex-col items-center sm:items-end gap-2 sm:gap-1 shrink-0 text-[11px] font-mono tabular-nums text-slate-500">
                    <span>{formatRelativeTime(item.publishedAt)}</span>
                    <span className="text-[10px]">{formatUtcTime(item.publishedAt)}</span>
                  </div>
                </div>
              </a>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

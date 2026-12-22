import { useState } from 'react';
import { formatPercent, formatPrice } from '../lib/format.ts';
import type { AssetCategory, MarketQuote } from '../shared/types.ts';

interface MarketHeatmapProps {
  quotes: MarketQuote[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
}

const HEATMAP_TABS: Array<{ id: AssetCategory; label: string }> = [
  { id: 'stocks', label: 'Equities' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'indices', label: 'Indices' },
  { id: 'commodities', label: 'Commodities' },
  { id: 'forex', label: 'Forex' },
];

function tileBackground(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) {
    return 'bg-slate-900/80 border-slate-800/80';
  }
  const abs = Math.abs(pct);
  if (pct >= 0) {
    if (abs >= 4) return 'bg-emerald-700/75 border-emerald-500/50';
    if (abs >= 2) return 'bg-emerald-800/70 border-emerald-500/40';
    if (abs >= 0.75) return 'bg-emerald-900/65 border-emerald-600/35';
    return 'bg-emerald-950/60 border-emerald-800/40';
  } else {
    if (abs >= 4) return 'bg-rose-700/75 border-rose-500/50';
    if (abs >= 2) return 'bg-rose-800/70 border-rose-500/40';
    if (abs >= 0.75) return 'bg-rose-900/65 border-rose-600/35';
    return 'bg-rose-950/60 border-rose-800/40';
  }
}

export function MarketHeatmap({ quotes, selectedSymbol, onSelectSymbol }: MarketHeatmapProps) {
  const [category, setCategory] = useState<AssetCategory>('stocks');

  const items = quotes
    .filter((q) => q.category === category)
    .sort((a, b) => Math.abs(b.changePercent ?? 0) - Math.abs(a.changePercent ?? 0));

  return (
    <section className="bg-[#0B1220] border border-slate-800/80 rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800/70 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-[#F4F6FA]">Global Market Heatmap</h3>
          <p className="text-xs text-slate-400">
            Session performance by instrument · Click any tile to inspect its chart
          </p>
        </div>
        <div className="flex items-center gap-1 overflow-x-auto bg-[#080E1A] p-1 rounded-md border border-slate-800/70">
          {HEATMAP_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setCategory(t.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                category === t.id
                  ? 'bg-[#D4AF37]/20 text-[#E8C964]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 font-mono">
          Loading market quotes for heatmap…
        </div>
      ) : (
        <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 gap-2">
          {items.map((q) => {
            const up = (q.changePercent ?? 0) >= 0;
            const active = selectedSymbol === q.symbol;
            return (
              <button
                key={q.symbol}
                onClick={() => onSelectSymbol(q.symbol)}
                className={`p-3 rounded-md border text-left transition-transform duration-150 hover:scale-[1.015] cursor-pointer ${tileBackground(q.changePercent)} ${
                  active ? 'ring-1 ring-[#E8C964]' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="text-xs font-semibold text-[#F4F6FA] tracking-wide truncate">
                    {q.displaySymbol}
                  </span>
                  <span className="text-[10px] text-slate-300/80 truncate">
                    {q.sector ?? q.region ?? q.exchange}
                  </span>
                </div>
                <div className="mt-2 font-mono tabular-nums text-sm font-semibold text-white">
                  {formatPrice(q.price, q.decimals)}
                </div>
                <div
                  className={`mt-0.5 font-mono tabular-nums text-xs font-medium ${
                    q.changePercent === null
                      ? 'text-slate-300'
                      : up
                        ? 'text-emerald-200'
                        : 'text-rose-200'
                  }`}
                >
                  {q.changePercent === null ? '—' : `${up ? '▲' : '▼'} ${formatPercent(q.changePercent)}`}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

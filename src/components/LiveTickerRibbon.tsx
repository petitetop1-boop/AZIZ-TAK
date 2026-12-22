import { formatPercent, formatPrice } from '../lib/format.ts';
import type { MarketQuote } from '../shared/types.ts';

const TICKER_SYMBOLS = [
  '^GSPC',
  '^IXIC',
  '^DJI',
  '^FTSE',
  '^N225',
  'BTC-USD',
  'ETH-USD',
  'SOL-USD',
  'GC=F',
  'SI=F',
  'CL=F',
  'BZ=F',
  'EURUSD=X',
  'GBPUSD=X',
  'USDJPY=X',
  'USDMAD=X',
  '^TNX',
  'DX-Y.NYB',
];

interface LiveTickerRibbonProps {
  quotesBySymbol: Map<string, MarketQuote>;
  onSelectSymbol: (symbol: string) => void;
}

export function LiveTickerRibbon({ quotesBySymbol, onSelectSymbol }: LiveTickerRibbonProps) {
  const items = TICKER_SYMBOLS.map((sym) => quotesBySymbol.get(sym)).filter(
    (q): q is MarketQuote => Boolean(q)
  );

  if (items.length === 0) {
    return (
      <div className="h-9 border-b border-slate-800/70 bg-[#060A13] flex items-center px-4 text-xs text-slate-500 font-mono">
        Connecting to global market feeds…
      </div>
    );
  }

  const renderGroup = (suffix: string) => (
    <div key={suffix} className="flex items-center">
      {items.map((q) => {
        const up = (q.changePercent ?? 0) >= 0;
        const pctColor =
          q.changePercent === null
            ? 'text-slate-500'
            : up
              ? 'text-emerald-400'
              : 'text-rose-400';

        return (
          <button
            key={`${q.symbol}-${suffix}`}
            onClick={() => onSelectSymbol(q.symbol)}
            className="flex items-center gap-2.5 px-4 h-9 border-r border-slate-800/60 hover:bg-slate-800/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="text-[11px] font-semibold text-[#E8C964] tracking-wide">
              {q.displaySymbol}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[#F4F6FA]">
              {formatPrice(q.price, q.decimals)}
            </span>
            <span className={`text-[11px] font-mono tabular-nums ${pctColor}`}>
              {q.changePercent === null ? '—' : `${up ? '▲' : '▼'} ${formatPercent(q.changePercent)}`}
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      className="bt-ticker-wrapper h-9 overflow-hidden border-b border-slate-800/70 bg-[#060A13] select-none"
      role="region"
      aria-label="Live global price ticker"
    >
      <div className="bt-ticker-track">
        {renderGroup('a')}
        {renderGroup('b')}
      </div>
    </div>
  );
}

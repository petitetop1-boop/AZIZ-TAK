import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  type IChartApi,
  type UTCTimestamp,
  createChart,
} from 'lightweight-charts';
import { useEffect, useRef, useState } from 'react';
import { Bookmark, BookmarkCheck, RefreshCw } from 'lucide-react';
import {
  formatCompactNumber,
  formatPercent,
  formatPrice,
  formatSignedPrice,
  formatUtcTime,
} from '../lib/format.ts';
import type { ChartRange, ChartSeriesResponse, MarketQuote } from '../shared/types.ts';

const RANGES: ChartRange[] = ['1D', '5D', '1M', '3M', '6M', 'YTD', '1Y', '5Y'];

interface TradingChartProps {
  symbol: string;
  quote?: MarketQuote;
  isWatchlisted: boolean;
  onToggleWatchlist: (symbol: string) => void;
  onAskAi?: (symbol: string) => void;
  compact?: boolean;
}

export function TradingChart({
  symbol,
  quote,
  isWatchlisted,
  onToggleWatchlist,
  onAskAi,
  compact = false,
}: TradingChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const [range, setRange] = useState<ChartRange>('1M');
  const [chartType, setChartType] = useState<'candles' | 'area'>('candles');
  const [seriesData, setSeriesData] = useState<ChartSeriesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hovered, setHovered] = useState<{
    price: number;
    open: number;
    high: number;
    low: number;
    time: string;
  } | null>(null);

  const fetchChart = async (sym: string, rng: ChartRange) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/chart/${encodeURIComponent(sym)}?range=${rng}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as ChartSeriesResponse;
      setSeriesData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load chart data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchChart(symbol, range);
  }, [symbol, range]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !seriesData || seriesData.candles.length === 0) return;

    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
    }

    const height = compact ? 290 : 380;
    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#0B1220' },
        textColor: '#9CA9BE',
        fontFamily: '"IBM Plex Mono", monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(148, 163, 184, 0.06)' },
        horzLines: { color: 'rgba(148, 163, 184, 0.06)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: 'rgba(212, 175, 55, 0.5)',
          width: 1,
          labelBackgroundColor: '#1E293B',
        },
        horzLine: {
          color: 'rgba(212, 175, 55, 0.5)',
          width: 1,
          labelBackgroundColor: '#1E293B',
        },
      },
      rightPriceScale: {
        borderColor: 'rgba(148, 163, 184, 0.14)',
        scaleMargins: { top: 0.1, bottom: 0.22 },
      },
      timeScale: {
        borderColor: 'rgba(148, 163, 184, 0.14)',
        timeVisible: range === '1D' || range === '5D' || range === '1M',
        secondsVisible: false,
      },
    });

    chartRef.current = chart;

    if (chartType === 'candles') {
      const candleSeries = chart.addSeries(CandlestickSeries, {
        upColor: '#22C55E',
        downColor: '#EF4444',
        borderVisible: false,
        wickUpColor: '#22C55E',
        wickDownColor: '#EF4444',
      });
      candleSeries.setData(
        seriesData.candles.map((c) => ({
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );

      chart.subscribeCrosshairMove((param) => {
        if (!param.time) {
          setHovered(null);
          return;
        }
        const datum = param.seriesData.get(candleSeries) as
          | { open: number; high: number; low: number; close: number }
          | undefined;
        if (datum) {
          const ts = typeof param.time === 'number' ? param.time * 1000 : Date.now();
          setHovered({
            price: datum.close,
            open: datum.open,
            high: datum.high,
            low: datum.low,
            time: new Date(ts).toLocaleString('en-GB', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'UTC',
            }) + ' UTC',
          });
        }
      });
    } else {
      const isPositive =
        seriesData.candles[seriesData.candles.length - 1].close >= seriesData.candles[0].open;
      const lineColor = isPositive ? '#D4AF37' : '#EF4444';
      const areaSeries = chart.addSeries(AreaSeries, {
        lineColor,
        topColor: isPositive ? 'rgba(212, 175, 55, 0.28)' : 'rgba(239, 68, 68, 0.24)',
        bottomColor: 'rgba(11, 18, 32, 0.0)',
        lineWidth: 2,
      });
      areaSeries.setData(
        seriesData.candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.close,
        }))
      );
      chart.subscribeCrosshairMove((param) => {
        if (!param.time) {
          setHovered(null);
          return;
        }
        const datum = param.seriesData.get(areaSeries) as { value: number } | undefined;
        if (datum) {
          const ts = typeof param.time === 'number' ? param.time * 1000 : Date.now();
          setHovered({
            price: datum.value,
            open: datum.value,
            high: datum.value,
            low: datum.value,
            time: new Date(ts).toLocaleString('en-GB', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'UTC',
            }) + ' UTC',
          });
        }
      });
    }

    const hasVolume = seriesData.candles.some((c) => c.volume > 0);
    if (hasVolume) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: '',
      });
      volSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.82, bottom: 0 },
      });
      volSeries.setData(
        seriesData.candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume,
          color: c.close >= c.open ? 'rgba(34, 197, 94, 0.25)' : 'rgba(239, 68, 68, 0.25)',
        }))
      );
    }

    chart.timeScale().fitContent();

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0 && chartRef.current) {
          chartRef.current.applyOptions({ width: entry.contentRect.width });
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }
    };
  }, [seriesData, chartType, range, compact]);

  const decimals = quote?.decimals ?? 2;
  const displayPrice = hovered?.price ?? quote?.price ?? seriesData?.candles.at(-1)?.close ?? null;
  const up = (quote?.changePercent ?? 0) >= 0;

  return (
    <div className="bg-[#0B1220] border border-slate-800/80 rounded-lg overflow-hidden">
      {/* Header Row */}
      <div className="px-4 py-3.5 border-b border-slate-800/70 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-display font-semibold text-[#F4F6FA] tracking-tight">
              {quote?.name ?? seriesData?.name ?? symbol}
            </h2>
            <span className="text-xs font-mono text-[#E8C964] font-medium">
              {quote?.displaySymbol ?? seriesData?.displaySymbol ?? symbol}
            </span>
            <span className="text-xs text-slate-500">
              {quote?.exchange ?? 'GLOBAL'} · {quote?.currency ?? seriesData?.currency ?? 'USD'}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-3 flex-wrap">
            <span className="text-2xl font-mono font-semibold tabular-nums text-[#F4F6FA]">
              {formatPrice(displayPrice, decimals)}
            </span>
            {quote && quote.changePercent !== null && (
              <span
                className={`text-sm font-mono tabular-nums ${
                  up ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {up ? '▲' : '▼'} {formatSignedPrice(quote.change, decimals)} ({formatPercent(quote.changePercent)})
              </span>
            )}
            <span className="text-[11px] font-mono text-slate-500">
              {hovered
                ? hovered.time
                : `Updated ${formatUtcTime(quote?.updatedAt ?? seriesData?.updatedAt)}`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => onToggleWatchlist(symbol)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              isWatchlisted
                ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#E8C964]'
                : 'bg-slate-900/60 border-slate-700/80 text-slate-300 hover:border-slate-600'
            }`}
          >
            {isWatchlisted ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
            {isWatchlisted ? 'Watchlisted' : 'Watchlist'}
          </button>

          {onAskAi && (
            <button
              onClick={() => onAskAi(symbol)}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#D4AF37] text-[#05080F] hover:bg-[#E8C964] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Analyze Move
            </button>
          )}
        </div>
      </div>

      {/* Controls Toolbar */}
      <div className="px-4 py-2 border-b border-slate-800/60 flex items-center justify-between gap-3 flex-wrap bg-[#080E1A]">
        <div className="flex items-center gap-1 overflow-x-auto">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                range === r
                  ? 'bg-[#D4AF37]/20 text-[#E8C964]'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center bg-slate-900/80 rounded p-0.5 border border-slate-800">
            <button
              onClick={() => setChartType('candles')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                chartType === 'candles'
                  ? 'bg-slate-700/80 text-[#F4F6FA]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Candles
            </button>
            <button
              onClick={() => setChartType('area')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                chartType === 'area'
                  ? 'bg-slate-700/80 text-[#F4F6FA]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Area
            </button>
          </div>
          <button
            onClick={() => void fetchChart(symbol, range)}
            className="p-1.5 rounded text-slate-400 hover:text-[#E8C964] hover:bg-slate-800/60 transition-colors cursor-pointer"
            title="Reload historical data"
            aria-label="Reload historical chart data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="relative" style={{ minHeight: compact ? 290 : 380 }}>
        {loading && !seriesData && (
          <div className="absolute inset-0 flex items-center justify-center text-xs font-mono text-slate-400 bg-[#0B1220]">
            Loading historical OHLCV data…
          </div>
        )}
        {error && !loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-slate-400 bg-[#0B1220] p-6 text-center">
            <span className="text-rose-400 font-medium">Chart feed unavailable</span>
            <span>{error}</span>
            <button
              onClick={() => void fetchChart(symbol, range)}
              className="mt-2 px-3 py-1.5 rounded bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}
        <div ref={containerRef} className="w-full" />
      </div>

      {/* Clean Single-Row Footer Stats */}
      <div className="px-4 py-2.5 border-t border-slate-800/70 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs bg-[#080E1A]">
        <div>
          <div className="text-[11px] text-slate-500">Previous Close</div>
          <div className="font-mono tabular-nums text-slate-200">
            {formatPrice(quote?.previousClose ?? seriesData?.previousClose, decimals)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500">Day High</div>
          <div className="font-mono tabular-nums text-slate-200">
            {formatPrice(hovered?.high ?? quote?.high, decimals)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500">Day Low</div>
          <div className="font-mono tabular-nums text-slate-200">
            {formatPrice(hovered?.low ?? quote?.low, decimals)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500">Volume</div>
          <div className="font-mono tabular-nums text-slate-200">
            {formatCompactNumber(quote?.volume)}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <div className="text-[11px] text-slate-500">Data Source</div>
          <div className="text-slate-300 truncate">
            {quote?.source ?? seriesData?.source ?? '—'}
          </div>
        </div>
      </div>
    </div>
  );
}

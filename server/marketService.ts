import WebSocket from 'ws';
import { INSTRUMENTS, INSTRUMENT_MAP, type InstrumentDef } from '../src/shared/catalog.ts';
import type {
  CandlePoint,
  ChartRange,
  ChartSeriesResponse,
  FeedStatus,
  MarketQuote,
  MarketsSnapshot,
} from '../src/shared/types.ts';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

type StreamListener = (event: { type: 'tick' | 'snapshot' | 'status'; data: unknown }) => void;

const quotes = new Map<string, MarketQuote>();
const chartCache = new Map<string, { data: ChartSeriesResponse; expiresAt: number }>();
const listeners = new Set<StreamListener>();

let cryptoStreamState: FeedStatus['cryptoStream'] = 'reconnecting';
let cryptoSource = 'Initializing';
let lastCryptoTickAt: string | null = null;
let lastMarketSyncAt: string | null = null;
let activeWs: WebSocket | null = null;
let wsReconnectTimer: NodeJS.Timeout | null = null;
let wsProviderIndex = 0;
let isPollingMarkets = false;
let initialized = false;

// Coinbase/Binance open-24h anchor so sub-second ticks calculate live delta
const cryptoOpen24h = new Map<string, number>();

export function subscribeMarketStream(listener: StreamListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function broadcast(type: 'tick' | 'snapshot' | 'status', data: unknown): void {
  for (const listener of listeners) {
    try {
      listener({ type, data });
    } catch {
      // Ignore individual slow/closed listeners
    }
  }
}

export function getFeedStatus(): FeedStatus {
  const loaded = quotes.size;
  const total = INSTRUMENTS.length;
  const marketsFeed: FeedStatus['marketsFeed'] =
    loaded >= Math.floor(total * 0.6)
      ? 'live'
      : loaded > 0
        ? 'partial'
        : 'unavailable';

  return {
    cryptoStream: cryptoStreamState,
    cryptoSource,
    marketsFeed,
    lastCryptoTickAt,
    lastMarketSyncAt,
    totalInstruments: total,
    loadedInstruments: loaded,
  };
}

export function getMarketsSnapshot(): MarketsSnapshot {
  const ordered: MarketQuote[] = [];
  for (const inst of INSTRUMENTS) {
    const q = quotes.get(inst.symbol);
    if (q) ordered.push(q);
  }
  return {
    quotes: ordered,
    status: getFeedStatus(),
    serverTime: new Date().toISOString(),
  };
}

export function getCompactMarketContext(maxPerCategory = 5): string {
  const categories = ['indices', 'crypto', 'commodities', 'forex', 'bonds', 'stocks'] as const;
  const lines: string[] = [];
  for (const cat of categories) {
    const items = INSTRUMENTS.filter((i) => i.category === cat)
      .map((i) => quotes.get(i.symbol))
      .filter((q): q is MarketQuote => Boolean(q))
      .slice(0, maxPerCategory);
    if (items.length === 0) continue;
    lines.push(`${cat.toUpperCase()}:`);
    for (const q of items) {
      const pct =
        q.changePercent !== null
          ? `${q.changePercent >= 0 ? '+' : ''}${q.changePercent.toFixed(2)}%`
          : 'n/a';
      lines.push(
        `  - ${q.displaySymbol} (${q.name}): ${q.price.toFixed(q.decimals)} ${q.currency} (${pct}) [${q.source}, updated ${q.updatedAt}]`
      );
    }
  }
  return lines.length > 0 ? lines.join('\n') : 'Live quotes are currently synchronizing.';
}

async function fetchJson(url: string, timeoutMs = 9000): Promise<unknown> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

function downsample(values: number[], target = 24): number[] {
  if (values.length <= target) return values;
  const out: number[] = [];
  const step = (values.length - 1) / (target - 1);
  for (let i = 0; i < target; i++) {
    out.push(values[Math.round(i * step)]);
  }
  return out;
}

interface YahooChartResult {
  chart?: {
    result?: Array<{
      meta?: {
        regularMarketPrice?: number;
        previousClose?: number;
        chartPreviousClose?: number;
        regularMarketDayHigh?: number;
        regularMarketDayLow?: number;
        regularMarketVolume?: number;
        currency?: string;
        exchangeName?: string;
        regularMarketTime?: number;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
  };
}

async function fetchYahooQuote(inst: InstrumentDef): Promise<MarketQuote | null> {
  const encoded = encodeURIComponent(inst.symbol);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?interval=15m&range=1d`;
  const data = (await fetchJson(url, 8000)) as YahooChartResult;
  const result = data.chart?.result?.[0];
  const meta = result?.meta;
  if (!meta || typeof meta.regularMarketPrice !== 'number' || !Number.isFinite(meta.regularMarketPrice)) {
    return null;
  }

  const price = meta.regularMarketPrice;
  const prevCloseRaw =
    typeof meta.chartPreviousClose === 'number' && Number.isFinite(meta.chartPreviousClose)
      ? meta.chartPreviousClose
      : typeof meta.previousClose === 'number' && Number.isFinite(meta.previousClose)
        ? meta.previousClose
        : null;

  const change = prevCloseRaw !== null && prevCloseRaw > 0 ? price - prevCloseRaw : null;
  const changePercent =
    prevCloseRaw !== null && prevCloseRaw > 0 ? ((price - prevCloseRaw) / prevCloseRaw) * 100 : null;

  const rawCloses = result?.indicators?.quote?.[0]?.close ?? [];
  const validCloses = rawCloses.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const sparkline = validCloses.length >= 3 ? downsample(validCloses, 24) : undefined;

  const updatedAt =
    typeof meta.regularMarketTime === 'number' && meta.regularMarketTime > 0
      ? new Date(meta.regularMarketTime * 1000).toISOString()
      : new Date().toISOString();

  // Do not overwrite a newer sub-second WS crypto tick price
  const existing = quotes.get(inst.symbol);
  const preserveLiveCrypto =
    inst.category === 'crypto' &&
    existing?.liveStream &&
    Date.now() - Date.parse(existing.updatedAt) < 15000;

  if (prevCloseRaw && inst.category === 'crypto') {
    cryptoOpen24h.set(inst.symbol, prevCloseRaw);
  }

  return {
    symbol: inst.symbol,
    displaySymbol: inst.displaySymbol,
    name: inst.name,
    category: inst.category,
    price: preserveLiveCrypto ? existing.price : price,
    previousClose: prevCloseRaw,
    change: preserveLiveCrypto && prevCloseRaw ? existing.price - prevCloseRaw : change,
    changePercent:
      preserveLiveCrypto && prevCloseRaw
        ? ((existing.price - prevCloseRaw) / prevCloseRaw) * 100
        : changePercent,
    high: typeof meta.regularMarketDayHigh === 'number' ? meta.regularMarketDayHigh : existing?.high ?? null,
    low: typeof meta.regularMarketDayLow === 'number' ? meta.regularMarketDayLow : existing?.low ?? null,
    volume: typeof meta.regularMarketVolume === 'number' ? meta.regularMarketVolume : existing?.volume ?? null,
    marketCap: existing?.marketCap ?? null,
    currency: inst.currency || meta.currency || 'USD',
    exchange: inst.exchange || meta.exchangeName || 'GLOBAL',
    region: inst.region,
    sector: inst.sector,
    sparkline: sparkline ?? existing?.sparkline,
    source: preserveLiveCrypto ? existing.source : 'Yahoo Finance',
    updatedAt: preserveLiveCrypto ? existing.updatedAt : updatedAt,
    stale: false,
    liveStream: Boolean(preserveLiveCrypto),
    decimals: inst.decimals,
  };
}

async function fetchCoinGeckoFallback(): Promise<number> {
  const cryptos = INSTRUMENTS.filter((i) => i.category === 'crypto' && i.coingeckoId);
  const ids = cryptos.map((c) => c.coingeckoId).join(',');
  const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids)}&sparkline=true&price_change_percentage=24h`;
  const list = (await fetchJson(url, 9000)) as Array<{
    id: string;
    current_price: number;
    high_24h?: number;
    low_24h?: number;
    total_volume?: number;
    market_cap?: number;
    price_change_24h?: number;
    price_change_percentage_24h?: number;
    sparkline_in_7d?: { price?: number[] };
    last_updated?: string;
  }>;

  let count = 0;
  for (const row of list) {
    const inst = cryptos.find((c) => c.coingeckoId === row.id);
    if (!inst || typeof row.current_price !== 'number') continue;
    const prev =
      typeof row.price_change_24h === 'number'
        ? row.current_price - row.price_change_24h
        : quotes.get(inst.symbol)?.previousClose ?? null;
    if (prev && prev > 0) cryptoOpen24h.set(inst.symbol, prev);

    const existing = quotes.get(inst.symbol);
    const preserveLive =
      existing?.liveStream && Date.now() - Date.parse(existing.updatedAt) < 15000;

    quotes.set(inst.symbol, {
      symbol: inst.symbol,
      displaySymbol: inst.displaySymbol,
      name: inst.name,
      category: 'crypto',
      price: preserveLive ? existing.price : row.current_price,
      previousClose: prev,
      change: preserveLive && prev ? existing.price - prev : row.price_change_24h ?? null,
      changePercent:
        preserveLive && prev
          ? ((existing.price - prev) / prev) * 100
          : row.price_change_percentage_24h ?? null,
      high: row.high_24h ?? existing?.high ?? null,
      low: row.low_24h ?? existing?.low ?? null,
      volume: row.total_volume ?? existing?.volume ?? null,
      marketCap: row.market_cap ?? existing?.marketCap ?? null,
      currency: 'USD',
      exchange: 'CRYPTO',
      sector: inst.sector,
      sparkline:
        row.sparkline_in_7d?.price && row.sparkline_in_7d.price.length > 5
          ? downsample(row.sparkline_in_7d.price, 24)
          : existing?.sparkline,
      source: preserveLive ? existing.source : 'CoinGecko',
      updatedAt: preserveLive ? existing.updatedAt : row.last_updated || new Date().toISOString(),
      stale: false,
      liveStream: Boolean(preserveLive),
      decimals: inst.decimals,
    });
    count++;
  }
  return count;
}

async function fetchOpenExchangeFxFallback(): Promise<number> {
  const url = 'https://open.er-api.com/v6/latest/USD';
  const data = (await fetchJson(url, 8000)) as {
    result?: string;
    time_last_update_utc?: string;
    rates?: Record<string, number>;
  };
  if (data.result !== 'success' || !data.rates) return 0;
  const updatedAt = data.time_last_update_utc
    ? new Date(data.time_last_update_utc).toISOString()
    : new Date().toISOString();

  let count = 0;
  for (const inst of INSTRUMENTS.filter((i) => i.category === 'forex' && i.fxCode)) {
    const existing = quotes.get(inst.symbol);
    if (existing && !existing.stale) continue; // Prefer Yahoo live intraday pair if healthy
    const rate = data.rates[inst.fxCode!];
    if (typeof rate !== 'number' || rate <= 0) continue;
    const isUsdBase = inst.displaySymbol.startsWith('USD/');
    const price = isUsdBase ? rate : 1 / rate;
    quotes.set(inst.symbol, {
      symbol: inst.symbol,
      displaySymbol: inst.displaySymbol,
      name: inst.name,
      category: 'forex',
      price,
      previousClose: existing?.previousClose ?? null,
      change: existing?.change ?? null,
      changePercent: existing?.changePercent ?? null,
      high: existing?.high ?? null,
      low: existing?.low ?? null,
      volume: null,
      currency: inst.currency,
      exchange: 'FX',
      region: inst.region,
      sparkline: existing?.sparkline,
      source: 'ExchangeRate-API',
      updatedAt,
      stale: false,
      decimals: inst.decimals,
    });
    count++;
  }
  return count;
}

async function runBatch<T>(items: T[], concurrency: number, fn: (item: T) => Promise<void>): Promise<void> {
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const current = index++;
      await fn(items[current]);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
}

export async function refreshAllMarkets(): Promise<void> {
  if (isPollingMarkets) return;
  isPollingMarkets = true;

  try {
    let successCount = 0;
    const updatedSymbols = new Set<string>();

    await runBatch(INSTRUMENTS, 6, async (inst) => {
      try {
        const quote = await fetchYahooQuote(inst);
        if (quote) {
          quotes.set(inst.symbol, quote);
          updatedSymbols.add(inst.symbol);
          successCount++;
        }
      } catch {
        const existing = quotes.get(inst.symbol);
        if (existing) {
          quotes.set(inst.symbol, { ...existing, stale: true });
        }
      }
    });

    // Always enrich crypto market caps / fill missing cryptos via CoinGecko
    try {
      const cgCount = await fetchCoinGeckoFallback();
      if (cgCount > 0 && cryptoStreamState !== 'live') {
        cryptoStreamState = 'polling';
        cryptoSource = 'CoinGecko REST';
      }
    } catch {
      // Ignore if rate limited
    }

    // Fill any missing FX pairs from ExchangeRate-API
    try {
      await fetchOpenExchangeFxFallback();
    } catch {
      // Ignore
    }

    if (successCount > 0 || quotes.size > 0) {
      lastMarketSyncAt = new Date().toISOString();
      broadcast('snapshot', getMarketsSnapshot());
    }
  } finally {
    isPollingMarkets = false;
  }
}

function applyCryptoTick(
  symbol: string,
  price: number,
  open24h: number | null,
  high24h: number | null,
  low24h: number | null,
  volume24h: number | null,
  sourceName: string
): void {
  const inst = INSTRUMENT_MAP.get(symbol);
  if (!inst || !Number.isFinite(price) || price <= 0) return;

  const existing = quotes.get(symbol);
  const anchor = open24h && open24h > 0 ? open24h : cryptoOpen24h.get(symbol) ?? existing?.previousClose ?? null;
  if (open24h && open24h > 0) {
    cryptoOpen24h.set(symbol, open24h);
  }

  const nowIso = new Date().toISOString();
  const change = anchor && anchor > 0 ? price - anchor : null;
  const changePercent = anchor && anchor > 0 ? ((price - anchor) / anchor) * 100 : null;

  const updated: MarketQuote = {
    symbol: inst.symbol,
    displaySymbol: inst.displaySymbol,
    name: inst.name,
    category: 'crypto',
    price,
    previousClose: anchor,
    change,
    changePercent,
    high: high24h ?? (existing?.high ? Math.max(existing.high, price) : price),
    low: low24h ?? (existing?.low ? Math.min(existing.low, price) : price),
    volume: volume24h ?? existing?.volume ?? null,
    marketCap: existing?.marketCap ?? null,
    currency: 'USD',
    exchange: 'CRYPTO',
    sector: inst.sector,
    sparkline: existing?.sparkline,
    source: sourceName,
    updatedAt: nowIso,
    stale: false,
    liveStream: true,
    decimals: inst.decimals,
  };

  quotes.set(symbol, updated);
  lastCryptoTickAt = nowIso;
  broadcast('tick', updated);
}

// Throttle crypto tick fan-out slightly per symbol so UI stays silky smooth at 1-4 ticks/sec
const lastTickEmitMs = new Map<string, number>();

function throttledCryptoTick(
  symbol: string,
  price: number,
  open24h: number | null,
  high24h: number | null,
  low24h: number | null,
  volume24h: number | null,
  sourceName: string
): void {
  const now = Date.now();
  const prev = lastTickEmitMs.get(symbol) ?? 0;
  if (now - prev < 800) {
    // Still keep latest price inside cache silently without flooding SSE
    const existing = quotes.get(symbol);
    if (existing) {
      const anchor = open24h && open24h > 0 ? open24h : cryptoOpen24h.get(symbol) ?? existing.previousClose;
      quotes.set(symbol, {
        ...existing,
        price,
        previousClose: anchor,
        change: anchor && anchor > 0 ? price - anchor : existing.change,
        changePercent: anchor && anchor > 0 ? ((price - anchor) / anchor) * 100 : existing.changePercent,
        source: sourceName,
        updatedAt: new Date(now).toISOString(),
        stale: false,
        liveStream: true,
      });
    }
    return;
  }
  lastTickEmitMs.set(symbol, now);
  applyCryptoTick(symbol, price, open24h, high24h, low24h, volume24h, sourceName);
}

function connectCryptoWebSocket(): void {
  if (activeWs) {
    try {
      activeWs.terminate();
    } catch {
      // ignore
    }
    activeWs = null;
  }
  if (wsReconnectTimer) {
    clearTimeout(wsReconnectTimer);
    wsReconnectTimer = null;
  }

  const useCoinbase = wsProviderIndex % 2 === 0;
  wsProviderIndex++;

  if (useCoinbase) {
    const products = INSTRUMENTS.filter((i) => i.coinbaseProduct).map((i) => i.coinbaseProduct!);
    const productToSymbol = new Map<string, string>(
      INSTRUMENTS.filter((i) => i.coinbaseProduct).map((i) => [i.coinbaseProduct!, i.symbol])
    );

    const ws = new WebSocket('wss://ws-feed.exchange.coinbase.com');
    activeWs = ws;
    let opened = false;

    ws.on('open', () => {
      opened = true;
      cryptoStreamState = 'live';
      cryptoSource = 'Coinbase WebSocket';
      ws.send(
        JSON.stringify({
          type: 'subscribe',
          product_ids: products,
          channels: ['ticker'],
        })
      );
      broadcast('status', getFeedStatus());
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          product_id?: string;
          price?: string;
          open_24h?: string;
          high_24h?: string;
          low_24h?: string;
          volume_24h?: string;
        };
        if (msg.type === 'ticker' && msg.product_id && msg.price) {
          const sym = productToSymbol.get(msg.product_id);
          if (!sym) return;
          throttledCryptoTick(
            sym,
            parseFloat(msg.price),
            msg.open_24h ? parseFloat(msg.open_24h) : null,
            msg.high_24h ? parseFloat(msg.high_24h) : null,
            msg.low_24h ? parseFloat(msg.low_24h) : null,
            msg.volume_24h ? parseFloat(msg.volume_24h) : null,
            'Coinbase WebSocket'
          );
        }
      } catch {
        // Ignore malformed tick
      }
    });

    ws.on('error', () => {
      if (!opened) {
        cryptoStreamState = 'polling';
        cryptoSource = 'REST Polling';
      }
    });

    ws.on('close', () => {
      if (cryptoStreamState === 'live') {
        cryptoStreamState = 'reconnecting';
        broadcast('status', getFeedStatus());
      }
      wsReconnectTimer = setTimeout(connectCryptoWebSocket, opened ? 5000 : 12000);
    });
  } else {
    const streams = INSTRUMENTS.filter((i) => i.binanceSymbol)
      .map((i) => `${i.binanceSymbol}@miniTicker`)
      .join('/');
    const binanceToSymbol = new Map<string, string>(
      INSTRUMENTS.filter((i) => i.binanceSymbol).map((i) => [i.binanceSymbol!.toUpperCase(), i.symbol])
    );

    const ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`);
    activeWs = ws;
    let opened = false;

    ws.on('open', () => {
      opened = true;
      cryptoStreamState = 'live';
      cryptoSource = 'Binance WebSocket';
      broadcast('status', getFeedStatus());
    });

    ws.on('message', (raw) => {
      try {
        const payload = JSON.parse(raw.toString()) as {
          data?: {
            s?: string;
            c?: string;
            o?: string;
            h?: string;
            l?: string;
            v?: string;
          };
        };
        const d = payload.data;
        if (!d?.s || !d.c) return;
        const sym = binanceToSymbol.get(d.s.toUpperCase());
        if (!sym) return;
        const price = parseFloat(d.c);
        const open24h = d.o ? parseFloat(d.o) : null;
        const high24h = d.h ? parseFloat(d.h) : null;
        const low24h = d.l ? parseFloat(d.l) : null;
        const volBase = d.v ? parseFloat(d.v) : null;
        throttledCryptoTick(
          sym,
          price,
          open24h,
          high24h,
          low24h,
          volBase,
          'Binance WebSocket'
        );
      } catch {
        // ignore
      }
    });

    ws.on('error', () => {
      if (!opened) {
        cryptoStreamState = 'polling';
        cryptoSource = 'REST Polling';
      }
    });

    ws.on('close', () => {
      if (cryptoStreamState === 'live') {
        cryptoStreamState = 'reconnecting';
        broadcast('status', getFeedStatus());
      }
      wsReconnectTimer = setTimeout(connectCryptoWebSocket, opened ? 5000 : 20000);
    });
  }
}

export function startMarketEngine(): void {
  if (initialized) return;
  initialized = true;

  // Immediate initial fetch + periodic refresh
  void refreshAllMarkets();
  setInterval(() => {
    void refreshAllMarkets();
  }, 20000);

  // Start sub-second WebSocket stream for 24/7 crypto feeds
  connectCryptoWebSocket();

  // Broadcast status heartbeat every 15 seconds
  setInterval(() => {
    broadcast('status', getFeedStatus());
  }, 15000);
}

const RANGE_MAP: Record<ChartRange, { range: string; interval: string; ttlMs: number }> = {
  '1D': { range: '1d', interval: '5m', ttlMs: 30000 },
  '5D': { range: '5d', interval: '15m', ttlMs: 60000 },
  '1M': { range: '1mo', interval: '1h', ttlMs: 120000 },
  '3M': { range: '3mo', interval: '1d', ttlMs: 300000 },
  '6M': { range: '6mo', interval: '1d', ttlMs: 300000 },
  YTD: { range: 'ytd', interval: '1d', ttlMs: 300000 },
  '1Y': { range: '1y', interval: '1d', ttlMs: 600000 },
  '5Y': { range: '5y', interval: '1wk', ttlMs: 1800000 },
};

export async function getHistoricalChart(
  symbol: string,
  range: ChartRange
): Promise<ChartSeriesResponse> {
  const inst = INSTRUMENT_MAP.get(symbol);
  if (!inst) {
    throw new Error('Unsupported instrument symbol.');
  }

  const cfg = RANGE_MAP[range] ?? RANGE_MAP['1M'];
  const cacheKey = `${symbol}:${range}`;
  const cached = chartCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${cfg.interval}&range=${cfg.range}`;
  const data = (await fetchJson(url, 10000)) as YahooChartResult;
  const result = data.chart?.result?.[0];
  const timestamps = result?.timestamp ?? [];
  const quoteObj = result?.indicators?.quote?.[0];

  const candles: CandlePoint[] = [];
  const seenTime = new Set<number>();

  if (timestamps.length > 0 && quoteObj) {
    for (let i = 0; i < timestamps.length; i++) {
      const t = timestamps[i];
      const o = quoteObj.open?.[i];
      const h = quoteObj.high?.[i];
      const l = quoteObj.low?.[i];
      const c = quoteObj.close?.[i];
      const v = quoteObj.volume?.[i] ?? 0;
      if (
        typeof t === 'number' &&
        typeof o === 'number' &&
        typeof h === 'number' &&
        typeof l === 'number' &&
        typeof c === 'number' &&
        Number.isFinite(o) &&
        Number.isFinite(h) &&
        Number.isFinite(l) &&
        Number.isFinite(c) &&
        !seenTime.has(t)
      ) {
        seenTime.add(t);
        candles.push({
          time: t,
          open: o,
          high: Math.max(h, o, c),
          low: Math.min(l, o, c),
          close: c,
          volume: typeof v === 'number' && Number.isFinite(v) ? v : 0,
        });
      }
    }
  }

  candles.sort((a, b) => a.time - b.time);

  const response: ChartSeriesResponse = {
    symbol: inst.symbol,
    displaySymbol: inst.displaySymbol,
    name: inst.name,
    currency: inst.currency,
    range,
    interval: cfg.interval,
    candles,
    previousClose: result?.meta?.chartPreviousClose ?? result?.meta?.previousClose ?? null,
    source: 'Yahoo Finance',
    updatedAt: new Date().toISOString(),
  };

  if (candles.length > 0) {
    chartCache.set(cacheKey, { data: response, expiresAt: Date.now() + cfg.ttlMs });
  }
  return response;
}

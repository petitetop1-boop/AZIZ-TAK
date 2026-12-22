import { useCallback, useEffect, useRef, useState } from 'react';
import type { FeedStatus, MarketQuote, MarketsSnapshot } from '../shared/types.ts';

export type TickDirection = 'up' | 'down' | null;

export interface MarketStreamState {
  quotes: MarketQuote[];
  quotesBySymbol: Map<string, MarketQuote>;
  tickDirections: Map<string, { dir: TickDirection; seq: number }>;
  status: FeedStatus;
  connectionState: 'connecting' | 'connected' | 'reconnecting';
  lastUpdateAt: string | null;
  loading: boolean;
  error: string | null;
  refreshNow: () => Promise<void>;
}

const DEFAULT_STATUS: FeedStatus = {
  cryptoStream: 'reconnecting',
  cryptoSource: 'Connecting',
  marketsFeed: 'unavailable',
  lastCryptoTickAt: null,
  lastMarketSyncAt: null,
  totalInstruments: 0,
  loadedInstruments: 0,
};

export function useMarketStream(): MarketStreamState {
  const [quotesMap, setQuotesMap] = useState<Map<string, MarketQuote>>(() => new Map());
  const [status, setStatus] = useState<FeedStatus>(DEFAULT_STATUS);
  const [connectionState, setConnectionState] = useState<'connecting' | 'connected' | 'reconnecting'>('connecting');
  const [lastUpdateAt, setLastUpdateAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tickDirections, setTickDirections] = useState<Map<string, { dir: TickDirection; seq: number }>>(() => new Map());

  const seqRef = useRef(0);
  const prevPriceRef = useRef<Map<string, number>>(new Map());

  const applySnapshot = useCallback((snapshot: MarketsSnapshot) => {
    setQuotesMap(() => {
      const next = new Map<string, MarketQuote>();
      for (const q of snapshot.quotes) {
        next.set(q.symbol, q);
        prevPriceRef.current.set(q.symbol, q.price);
      }
      return next;
    });
    setStatus(snapshot.status);
    setLastUpdateAt(snapshot.serverTime || new Date().toISOString());
    if (snapshot.quotes.length > 0) {
      setLoading(false);
      setError(null);
    }
  }, []);

  const applyTick = useCallback((quote: MarketQuote) => {
    const prev = prevPriceRef.current.get(quote.symbol);
    prevPriceRef.current.set(quote.symbol, quote.price);

    setQuotesMap((current) => {
      const next = new Map(current);
      next.set(quote.symbol, quote);
      return next;
    });
    setLastUpdateAt(quote.updatedAt || new Date().toISOString());
    setLoading(false);

    if (typeof prev === 'number' && quote.price !== prev) {
      const dir: TickDirection = quote.price > prev ? 'up' : 'down';
      seqRef.current += 1;
      const seq = seqRef.current;
      setTickDirections((current) => {
        const next = new Map(current);
        next.set(quote.symbol, { dir, seq });
        return next;
      });
    }
  }, []);

  useEffect(() => {
    let active = true;
    let eventSource: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    // Initial REST fetch for instant hydration while SSE opens
    fetch('/api/markets')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: MarketsSnapshot) => {
        if (!active) return;
        applySnapshot(data);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to reach market data server.');
        setLoading(false);
      });

    const connect = () => {
      if (!active) return;
      eventSource = new EventSource('/api/stream/markets');

      eventSource.onopen = () => {
        if (!active) return;
        setConnectionState('connected');
        setError(null);
      };

      eventSource.addEventListener('snapshot', (e) => {
        if (!active) return;
        try {
          const snapshot = JSON.parse((e as MessageEvent).data) as MarketsSnapshot;
          applySnapshot(snapshot);
        } catch {
          // ignore malformed payload
        }
      });

      eventSource.addEventListener('tick', (e) => {
        if (!active) return;
        try {
          const quote = JSON.parse((e as MessageEvent).data) as MarketQuote;
          applyTick(quote);
        } catch {
          // ignore malformed tick
        }
      });

      eventSource.addEventListener('status', (e) => {
        if (!active) return;
        try {
          const nextStatus = JSON.parse((e as MessageEvent).data) as FeedStatus;
          setStatus(nextStatus);
        } catch {
          // ignore
        }
      });

      eventSource.onerror = () => {
        if (!active) return;
        setConnectionState('reconnecting');
        eventSource?.close();
        eventSource = null;
        retryTimer = setTimeout(connect, 4000);
      };
    };

    connect();

    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      eventSource?.close();
    };
  }, [applySnapshot, applyTick]);

  const refreshNow = useCallback(async () => {
    try {
      const res = await fetch('/api/markets/refresh', { method: 'POST' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const snapshot = (await res.json()) as MarketsSnapshot;
      applySnapshot(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refresh failed.');
    }
  }, [applySnapshot]);

  const quotes = Array.from(quotesMap.values());

  return {
    quotes,
    quotesBySymbol: quotesMap,
    tickDirections,
    status,
    connectionState,
    lastUpdateAt,
    loading,
    error,
    refreshNow,
  };
}

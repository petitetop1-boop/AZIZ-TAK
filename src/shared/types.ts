export type AssetCategory =
  | 'indices'
  | 'stocks'
  | 'crypto'
  | 'forex'
  | 'commodities'
  | 'bonds';

export type ChartRange = '1D' | '5D' | '1M' | '3M' | '6M' | 'YTD' | '1Y' | '5Y';

export interface MarketQuote {
  symbol: string;
  displaySymbol: string;
  name: string;
  category: AssetCategory;
  price: number;
  previousClose: number | null;
  change: number | null;
  changePercent: number | null;
  high: number | null;
  low: number | null;
  volume: number | null;
  marketCap?: number | null;
  currency: string;
  exchange: string;
  region?: string;
  sector?: string;
  sparkline?: number[];
  source: string;
  updatedAt: string; // ISO timestamp
  stale: boolean;
  liveStream?: boolean;
  decimals: number;
}

export interface CandlePoint {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ChartSeriesResponse {
  symbol: string;
  displaySymbol: string;
  name: string;
  currency: string;
  range: ChartRange;
  interval: string;
  candles: CandlePoint[];
  previousClose: number | null;
  source: string;
  updatedAt: string;
}

export interface FeedStatus {
  cryptoStream: 'live' | 'polling' | 'reconnecting' | 'unavailable';
  cryptoSource: string;
  marketsFeed: 'live' | 'partial' | 'unavailable';
  lastCryptoTickAt: string | null;
  lastMarketSyncAt: string | null;
  totalInstruments: number;
  loadedInstruments: number;
}

export interface MarketsSnapshot {
  quotes: MarketQuote[];
  status: FeedStatus;
  serverTime: string;
}

export interface CountryMacro {
  code: string; // ISO3 e.g. USA
  iso2: string; // US
  name: string;
  region: 'Americas' | 'Europe' | 'Asia-Pacific' | 'Middle East & Africa';
  currency: string;
  centralBank: string;
  gdpGrowth: number | null;
  gdpGrowthYear: string | null;
  inflation: number | null;
  inflationYear: string | null;
  unemployment: number | null;
  unemploymentYear: string | null;
  gdpTrillions: number | null;
  gdpYear: string | null;
  debtToGdp: number | null;
  debtToGdpYear: string | null;
  policyRate: number | null;
  policyRateUpdated: string | null;
  source: string;
}

export interface MacroBriefResponse {
  summary: string;
  centralBankMoves: Array<{
    bank: string;
    country: string;
    rate: string;
    lastAction: string;
    stance: string;
    date: string;
  }>;
  tradeDevelopments: string[];
  policyHighlights: string[];
  sources: Array<{ title?: string; url: string }>;
  updatedAt: string;
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  url: string;
  publishedAt: string;
  region: string;
  market: 'Equities' | 'Crypto' | 'Forex' | 'Commodities' | 'Macro' | 'Central Banks';
  sector: string;
  importance: 'high' | 'normal';
}

export interface CalendarEvent {
  id: string;
  title: string;
  country: string;
  currency: string;
  date: string; // ISO datetime
  impact: 'High' | 'Medium' | 'Low';
  forecast: string | null;
  previous: string | null;
  actual: string | null;
  category: 'Central Bank' | 'Inflation' | 'Employment' | 'GDP' | 'Trade & PMI' | 'Other';
  source: string;
}

export interface AiSource {
  url: string;
  title?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: AiSource[];
  timestamp: string;
}

export interface EconomicReport {
  id: string;
  timeframe: 'daily' | 'weekly' | 'monthly';
  focus: string;
  title: string;
  content: string;
  sources: AiSource[];
  generatedAt: string;
}

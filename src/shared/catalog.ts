import type { AssetCategory } from './types.ts';

export interface InstrumentDef {
  symbol: string; // Yahoo Finance canonical symbol
  displaySymbol: string;
  name: string;
  category: AssetCategory;
  currency: string;
  exchange: string;
  region?: string;
  sector?: string;
  decimals: number;
  coinbaseProduct?: string; // e.g. BTC-USD for live WS
  binanceSymbol?: string; // e.g. btcusdt for live WS
  coingeckoId?: string; // e.g. bitcoin
  fxCode?: string; // e.g. EUR for open.er-api fallback
}

export const INSTRUMENTS: InstrumentDef[] = [
  // Global Stock Indices
  { symbol: '^GSPC', displaySymbol: 'SPX', name: 'S&P 500', category: 'indices', currency: 'USD', exchange: 'INDEX', region: 'United States', decimals: 2 },
  { symbol: '^IXIC', displaySymbol: 'NDX', name: 'NASDAQ Composite', category: 'indices', currency: 'USD', exchange: 'INDEX', region: 'United States', decimals: 2 },
  { symbol: '^DJI', displaySymbol: 'DJI', name: 'Dow Jones Industrial', category: 'indices', currency: 'USD', exchange: 'INDEX', region: 'United States', decimals: 2 },
  { symbol: '^RUT', displaySymbol: 'RUT', name: 'Russell 2000', category: 'indices', currency: 'USD', exchange: 'INDEX', region: 'United States', decimals: 2 },
  { symbol: '^VIX', displaySymbol: 'VIX', name: 'CBOE Volatility Index', category: 'indices', currency: 'USD', exchange: 'CBOE', region: 'United States', decimals: 2 },
  { symbol: '^FTSE', displaySymbol: 'UKX', name: 'FTSE 100', category: 'indices', currency: 'GBP', exchange: 'LSE', region: 'United Kingdom', decimals: 2 },
  { symbol: '^GDAXI', displaySymbol: 'DAX', name: 'DAX 40', category: 'indices', currency: 'EUR', exchange: 'XETRA', region: 'Germany', decimals: 2 },
  { symbol: '^FCHI', displaySymbol: 'CAC', name: 'CAC 40', category: 'indices', currency: 'EUR', exchange: 'EURONEXT', region: 'France', decimals: 2 },
  { symbol: '^STOXX50E', displaySymbol: 'SX5E', name: 'Euro Stoxx 50', category: 'indices', currency: 'EUR', exchange: 'STOXX', region: 'Eurozone', decimals: 2 },
  { symbol: '^N225', displaySymbol: 'NKY', name: 'Nikkei 225', category: 'indices', currency: 'JPY', exchange: 'TSE', region: 'Japan', decimals: 2 },
  { symbol: '^HSI', displaySymbol: 'HSI', name: 'Hang Seng Index', category: 'indices', currency: 'HKD', exchange: 'HKEX', region: 'Hong Kong', decimals: 2 },

  // Major Global Equities
  { symbol: 'NVDA', displaySymbol: 'NVDA', name: 'NVIDIA Corp.', category: 'stocks', currency: 'USD', exchange: 'NASDAQ', region: 'United States', sector: 'Technology', decimals: 2 },
  { symbol: 'AAPL', displaySymbol: 'AAPL', name: 'Apple Inc.', category: 'stocks', currency: 'USD', exchange: 'NASDAQ', region: 'United States', sector: 'Technology', decimals: 2 },
  { symbol: 'MSFT', displaySymbol: 'MSFT', name: 'Microsoft Corp.', category: 'stocks', currency: 'USD', exchange: 'NASDAQ', region: 'United States', sector: 'Technology', decimals: 2 },
  { symbol: 'AMZN', displaySymbol: 'AMZN', name: 'Amazon.com Inc.', category: 'stocks', currency: 'USD', exchange: 'NASDAQ', region: 'United States', sector: 'Consumer', decimals: 2 },
  { symbol: 'GOOGL', displaySymbol: 'GOOGL', name: 'Alphabet Inc.', category: 'stocks', currency: 'USD', exchange: 'NASDAQ', region: 'United States', sector: 'Technology', decimals: 2 },
  { symbol: 'META', displaySymbol: 'META', name: 'Meta Platforms', category: 'stocks', currency: 'USD', exchange: 'NASDAQ', region: 'United States', sector: 'Technology', decimals: 2 },
  { symbol: 'TSLA', displaySymbol: 'TSLA', name: 'Tesla Inc.', category: 'stocks', currency: 'USD', exchange: 'NASDAQ', region: 'United States', sector: 'Automotive', decimals: 2 },
  { symbol: 'JPM', displaySymbol: 'JPM', name: 'JPMorgan Chase', category: 'stocks', currency: 'USD', exchange: 'NYSE', region: 'United States', sector: 'Financials', decimals: 2 },
  { symbol: 'GS', displaySymbol: 'GS', name: 'Goldman Sachs', category: 'stocks', currency: 'USD', exchange: 'NYSE', region: 'United States', sector: 'Financials', decimals: 2 },
  { symbol: 'V', displaySymbol: 'V', name: 'Visa Inc.', category: 'stocks', currency: 'USD', exchange: 'NYSE', region: 'United States', sector: 'Financials', decimals: 2 },
  { symbol: 'XOM', displaySymbol: 'XOM', name: 'Exxon Mobil', category: 'stocks', currency: 'USD', exchange: 'NYSE', region: 'United States', sector: 'Energy', decimals: 2 },
  { symbol: 'BRK-B', displaySymbol: 'BRK.B', name: 'Berkshire Hathaway', category: 'stocks', currency: 'USD', exchange: 'NYSE', region: 'United States', sector: 'Financials', decimals: 2 },
  { symbol: 'TSM', displaySymbol: 'TSM', name: 'TSMC ADR', category: 'stocks', currency: 'USD', exchange: 'NYSE', region: 'Taiwan', sector: 'Semiconductors', decimals: 2 },
  { symbol: 'ASML', displaySymbol: 'ASML', name: 'ASML Holding', category: 'stocks', currency: 'USD', exchange: 'NASDAQ', region: 'Netherlands', sector: 'Semiconductors', decimals: 2 },
  { symbol: 'LLY', displaySymbol: 'LLY', name: 'Eli Lilly & Co.', category: 'stocks', currency: 'USD', exchange: 'NYSE', region: 'United States', sector: 'Healthcare', decimals: 2 },
  { symbol: 'AVGO', displaySymbol: 'AVGO', name: 'Broadcom Inc.', category: 'stocks', currency: 'USD', exchange: 'NASDAQ', region: 'United States', sector: 'Semiconductors', decimals: 2 },

  // Major Cryptocurrencies (24/7 Live WebSocket + Fallback)
  { symbol: 'BTC-USD', displaySymbol: 'BTC/USD', name: 'Bitcoin', category: 'crypto', currency: 'USD', exchange: 'CRYPTO', sector: 'Layer 1', decimals: 2, coinbaseProduct: 'BTC-USD', binanceSymbol: 'btcusdt', coingeckoId: 'bitcoin' },
  { symbol: 'ETH-USD', displaySymbol: 'ETH/USD', name: 'Ethereum', category: 'crypto', currency: 'USD', exchange: 'CRYPTO', sector: 'Layer 1', decimals: 2, coinbaseProduct: 'ETH-USD', binanceSymbol: 'ethusdt', coingeckoId: 'ethereum' },
  { symbol: 'SOL-USD', displaySymbol: 'SOL/USD', name: 'Solana', category: 'crypto', currency: 'USD', exchange: 'CRYPTO', sector: 'Layer 1', decimals: 2, coinbaseProduct: 'SOL-USD', binanceSymbol: 'solusdt', coingeckoId: 'solana' },
  { symbol: 'BNB-USD', displaySymbol: 'BNB/USD', name: 'BNB', category: 'crypto', currency: 'USD', exchange: 'CRYPTO', sector: 'Exchange', decimals: 2, binanceSymbol: 'bnbusdt', coingeckoId: 'binancecoin' },
  { symbol: 'XRP-USD', displaySymbol: 'XRP/USD', name: 'XRP', category: 'crypto', currency: 'USD', exchange: 'CRYPTO', sector: 'Payments', decimals: 4, coinbaseProduct: 'XRP-USD', binanceSymbol: 'xrpusdt', coingeckoId: 'ripple' },
  { symbol: 'ADA-USD', displaySymbol: 'ADA/USD', name: 'Cardano', category: 'crypto', currency: 'USD', exchange: 'CRYPTO', sector: 'Layer 1', decimals: 4, coinbaseProduct: 'ADA-USD', binanceSymbol: 'adausdt', coingeckoId: 'cardano' },
  { symbol: 'AVAX-USD', displaySymbol: 'AVAX/USD', name: 'Avalanche', category: 'crypto', currency: 'USD', exchange: 'CRYPTO', sector: 'Layer 1', decimals: 2, coinbaseProduct: 'AVAX-USD', binanceSymbol: 'avaxusdt', coingeckoId: 'avalanche-2' },
  { symbol: 'LINK-USD', displaySymbol: 'LINK/USD', name: 'Chainlink', category: 'crypto', currency: 'USD', exchange: 'CRYPTO', sector: 'Oracle', decimals: 2, coinbaseProduct: 'LINK-USD', binanceSymbol: 'linkusdt', coingeckoId: 'chainlink' },
  { symbol: 'DOT-USD', displaySymbol: 'DOT/USD', name: 'Polkadot', category: 'crypto', currency: 'USD', exchange: 'CRYPTO', sector: 'Layer 0', decimals: 3, coinbaseProduct: 'DOT-USD', binanceSymbol: 'dotusdt', coingeckoId: 'polkadot' },
  { symbol: 'LTC-USD', displaySymbol: 'LTC/USD', name: 'Litecoin', category: 'crypto', currency: 'USD', exchange: 'CRYPTO', sector: 'Payments', decimals: 2, coinbaseProduct: 'LTC-USD', binanceSymbol: 'ltcusdt', coingeckoId: 'litecoin' },

  // Forex Exchange Rates
  { symbol: 'EURUSD=X', displaySymbol: 'EUR/USD', name: 'Euro / US Dollar', category: 'forex', currency: 'USD', exchange: 'FX', region: 'Eurozone', decimals: 4, fxCode: 'EUR' },
  { symbol: 'GBPUSD=X', displaySymbol: 'GBP/USD', name: 'British Pound / USD', category: 'forex', currency: 'USD', exchange: 'FX', region: 'United Kingdom', decimals: 4, fxCode: 'GBP' },
  { symbol: 'USDJPY=X', displaySymbol: 'USD/JPY', name: 'US Dollar / Japanese Yen', category: 'forex', currency: 'JPY', exchange: 'FX', region: 'Japan', decimals: 3, fxCode: 'JPY' },
  { symbol: 'USDCHF=X', displaySymbol: 'USD/CHF', name: 'US Dollar / Swiss Franc', category: 'forex', currency: 'CHF', exchange: 'FX', region: 'Switzerland', decimals: 4, fxCode: 'CHF' },
  { symbol: 'AUDUSD=X', displaySymbol: 'AUD/USD', name: 'Australian Dollar / USD', category: 'forex', currency: 'USD', exchange: 'FX', region: 'Australia', decimals: 4, fxCode: 'AUD' },
  { symbol: 'USDCAD=X', displaySymbol: 'USD/CAD', name: 'US Dollar / Canadian Dollar', category: 'forex', currency: 'CAD', exchange: 'FX', region: 'Canada', decimals: 4, fxCode: 'CAD' },
  { symbol: 'USDCNY=X', displaySymbol: 'USD/CNY', name: 'US Dollar / Chinese Yuan', category: 'forex', currency: 'CNY', exchange: 'FX', region: 'China', decimals: 4, fxCode: 'CNY' },
  { symbol: 'USDMAD=X', displaySymbol: 'USD/MAD', name: 'US Dollar / Moroccan Dirham', category: 'forex', currency: 'MAD', exchange: 'FX', region: 'Morocco', decimals: 4, fxCode: 'MAD' },
  { symbol: 'USDSAR=X', displaySymbol: 'USD/SAR', name: 'US Dollar / Saudi Riyal', category: 'forex', currency: 'SAR', exchange: 'FX', region: 'Saudi Arabia', decimals: 4, fxCode: 'SAR' },
  { symbol: 'USDAED=X', displaySymbol: 'USD/AED', name: 'US Dollar / UAE Dirham', category: 'forex', currency: 'AED', exchange: 'FX', region: 'UAE', decimals: 4, fxCode: 'AED' },
  { symbol: 'USDBRL=X', displaySymbol: 'USD/BRL', name: 'US Dollar / Brazilian Real', category: 'forex', currency: 'BRL', exchange: 'FX', region: 'Brazil', decimals: 4, fxCode: 'BRL' },
  { symbol: 'USDINR=X', displaySymbol: 'USD/INR', name: 'US Dollar / Indian Rupee', category: 'forex', currency: 'INR', exchange: 'FX', region: 'India', decimals: 3, fxCode: 'INR' },

  // Commodities (Futures)
  { symbol: 'GC=F', displaySymbol: 'XAU/USD', name: 'Gold Futures', category: 'commodities', currency: 'USD', exchange: 'COMEX', sector: 'Precious Metals', decimals: 2 },
  { symbol: 'SI=F', displaySymbol: 'XAG/USD', name: 'Silver Futures', category: 'commodities', currency: 'USD', exchange: 'COMEX', sector: 'Precious Metals', decimals: 3 },
  { symbol: 'CL=F', displaySymbol: 'WTI', name: 'WTI Crude Oil', category: 'commodities', currency: 'USD', exchange: 'NYMEX', sector: 'Energy', decimals: 2 },
  { symbol: 'BZ=F', displaySymbol: 'BRENT', name: 'Brent Crude Oil', category: 'commodities', currency: 'USD', exchange: 'ICE', sector: 'Energy', decimals: 2 },
  { symbol: 'NG=F', displaySymbol: 'NATGAS', name: 'Natural Gas', category: 'commodities', currency: 'USD', exchange: 'NYMEX', sector: 'Energy', decimals: 3 },
  { symbol: 'HG=F', displaySymbol: 'COPPER', name: 'Copper Futures', category: 'commodities', currency: 'USD', exchange: 'COMEX', sector: 'Industrial Metals', decimals: 4 },
  { symbol: 'PL=F', displaySymbol: 'PLAT', name: 'Platinum Futures', category: 'commodities', currency: 'USD', exchange: 'NYMEX', sector: 'Precious Metals', decimals: 2 },
  { symbol: 'ZW=F', displaySymbol: 'WHEAT', name: 'Wheat Futures', category: 'commodities', currency: 'USX', exchange: 'CBOT', sector: 'Agriculture', decimals: 2 },

  // Sovereign Yields & Dollar Index
  { symbol: '^TNX', displaySymbol: 'US10Y', name: 'US 10-Year Treasury Yield', category: 'bonds', currency: '%', exchange: 'CBOE', region: 'United States', decimals: 3 },
  { symbol: '^FVX', displaySymbol: 'US05Y', name: 'US 5-Year Treasury Yield', category: 'bonds', currency: '%', exchange: 'CBOE', region: 'United States', decimals: 3 },
  { symbol: '^TYX', displaySymbol: 'US30Y', name: 'US 30-Year Treasury Yield', category: 'bonds', currency: '%', exchange: 'CBOE', region: 'United States', decimals: 3 },
  { symbol: '^IRX', displaySymbol: 'US03M', name: 'US 13-Week T-Bill Yield', category: 'bonds', currency: '%', exchange: 'CBOE', region: 'United States', decimals: 3 },
  { symbol: 'DX-Y.NYB', displaySymbol: 'DXY', name: 'US Dollar Index', category: 'bonds', currency: 'IDX', exchange: 'ICE', region: 'Global', decimals: 2 },
];

export const INSTRUMENT_MAP = new Map<string, InstrumentDef>(
  INSTRUMENTS.map((inst) => [inst.symbol, inst])
);

export const DEFAULT_WATCHLIST = [
  '^GSPC',
  'BTC-USD',
  'ETH-USD',
  'GC=F',
  'CL=F',
  'EURUSD=X',
  'NVDA',
  'AAPL',
  '^TNX',
];

export const MAJOR_ECONOMIES: Array<{
  code: string;
  iso2: string;
  name: string;
  region: 'Americas' | 'Europe' | 'Asia-Pacific' | 'Middle East & Africa';
  currency: string;
  centralBank: string;
}> = [
  { code: 'USA', iso2: 'US', name: 'United States', region: 'Americas', currency: 'USD', centralBank: 'Federal Reserve' },
  { code: 'EMU', iso2: 'EU', name: 'Euro Area', region: 'Europe', currency: 'EUR', centralBank: 'European Central Bank' },
  { code: 'CHN', iso2: 'CN', name: 'China', region: 'Asia-Pacific', currency: 'CNY', centralBank: "People's Bank of China" },
  { code: 'JPN', iso2: 'JP', name: 'Japan', region: 'Asia-Pacific', currency: 'JPY', centralBank: 'Bank of Japan' },
  { code: 'DEU', iso2: 'DE', name: 'Germany', region: 'Europe', currency: 'EUR', centralBank: 'ECB / Bundesbank' },
  { code: 'GBR', iso2: 'GB', name: 'United Kingdom', region: 'Europe', currency: 'GBP', centralBank: 'Bank of England' },
  { code: 'FRA', iso2: 'FR', name: 'France', region: 'Europe', currency: 'EUR', centralBank: 'ECB / Banque de France' },
  { code: 'IND', iso2: 'IN', name: 'India', region: 'Asia-Pacific', currency: 'INR', centralBank: 'Reserve Bank of India' },
  { code: 'CAN', iso2: 'CA', name: 'Canada', region: 'Americas', currency: 'CAD', centralBank: 'Bank of Canada' },
  { code: 'CHE', iso2: 'CH', name: 'Switzerland', region: 'Europe', currency: 'CHF', centralBank: 'Swiss National Bank' },
  { code: 'AUS', iso2: 'AU', name: 'Australia', region: 'Asia-Pacific', currency: 'AUD', centralBank: 'Reserve Bank of Australia' },
  { code: 'KOR', iso2: 'KR', name: 'South Korea', region: 'Asia-Pacific', currency: 'KRW', centralBank: 'Bank of Korea' },
  { code: 'BRA', iso2: 'BR', name: 'Brazil', region: 'Americas', currency: 'BRL', centralBank: 'Banco Central do Brasil' },
  { code: 'SAU', iso2: 'SA', name: 'Saudi Arabia', region: 'Middle East & Africa', currency: 'SAR', centralBank: 'Saudi Central Bank' },
  { code: 'ARE', iso2: 'AE', name: 'United Arab Emirates', region: 'Middle East & Africa', currency: 'AED', centralBank: 'Central Bank of the UAE' },
  { code: 'MAR', iso2: 'MA', name: 'Morocco', region: 'Middle East & Africa', currency: 'MAD', centralBank: 'Bank Al-Maghrib' },
];

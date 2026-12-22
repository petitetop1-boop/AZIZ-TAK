import { createHash } from 'crypto';
import { XMLParser } from 'fast-xml-parser';
import { MAJOR_ECONOMIES } from '../src/shared/catalog.ts';
import { extractSources, getGeminiClient, safeExternalUrl } from './gemini.ts';
import type {
  CalendarEvent,
  CountryMacro,
  MacroBriefResponse,
  NewsItem,
} from '../src/shared/types.ts';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
});

// Cache containers
let macroCache: { data: CountryMacro[]; updatedAt: string; expiresAt: number } | null = null;
let macroBriefCache: { data: MacroBriefResponse; expiresAt: number } | null = null;
let newsCache: { data: NewsItem[]; updatedAt: string; expiresAt: number } | null = null;
let calendarCache: { data: CalendarEvent[]; updatedAt: string; expiresAt: number } | null = null;

function stripHtml(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------------------------------------------------------------------------
// 1. World Bank Open Data — Official Global Macroeconomic Indicators
// ---------------------------------------------------------------------------
async function fetchWorldBankIndicator(indicator: string): Promise<Map<string, { value: number; year: string }>> {
  const codes = MAJOR_ECONOMIES.map((e) => e.code).join(';');
  const url = `https://api.worldbank.org/v2/country/${codes}/indicator/${indicator}?format=json&mrnev=1&per_page=100`;
  const map = new Map<string, { value: number; year: string }>();

  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return map;
  const json = (await res.json()) as [unknown, Array<{ countryiso3code?: string; value?: number | null; date?: string }>];
  const rows = Array.isArray(json) ? json[1] : null;
  if (!Array.isArray(rows)) return map;

  for (const row of rows) {
    if (row.countryiso3code && typeof row.value === 'number' && Number.isFinite(row.value)) {
      map.set(row.countryiso3code, {
        value: row.value,
        year: row.date || '',
      });
    }
  }
  return map;
}

export async function getGlobalMacroData(): Promise<{ economies: CountryMacro[]; updatedAt: string }> {
  if (macroCache && macroCache.expiresAt > Date.now()) {
    return { economies: macroCache.data, updatedAt: macroCache.updatedAt };
  }

  const [gdpGrowth, inflation, unemployment, gdpTotal, debtToGdp] = await Promise.all([
    fetchWorldBankIndicator('NY.GDP.MKTP.KD.ZG').catch(() => new Map()),
    fetchWorldBankIndicator('FP.CPI.TOTL.ZG').catch(() => new Map()),
    fetchWorldBankIndicator('SL.UEM.TOTL.ZS').catch(() => new Map()),
    fetchWorldBankIndicator('NY.GDP.MKTP.CD').catch(() => new Map()),
    fetchWorldBankIndicator('GC.DOD.TOTL.GD.ZS').catch(() => new Map()),
  ]);

  const data: CountryMacro[] = MAJOR_ECONOMIES.map((e) => {
    const g = gdpGrowth.get(e.code);
    const inf = inflation.get(e.code);
    const un = unemployment.get(e.code);
    const tot = gdpTotal.get(e.code);
    const dbt = debtToGdp.get(e.code);

    return {
      code: e.code,
      iso2: e.iso2,
      name: e.name,
      region: e.region,
      currency: e.currency,
      centralBank: e.centralBank,
      gdpGrowth: g ? Number(g.value.toFixed(2)) : null,
      gdpGrowthYear: g?.year ?? null,
      inflation: inf ? Number(inf.value.toFixed(2)) : null,
      inflationYear: inf?.year ?? null,
      unemployment: un ? Number(un.value.toFixed(2)) : null,
      unemploymentYear: un?.year ?? null,
      gdpTrillions: tot ? Number((tot.value / 1e12).toFixed(2)) : null,
      gdpYear: tot?.year ?? null,
      debtToGdp: dbt ? Number(dbt.value.toFixed(1)) : null,
      debtToGdpYear: dbt?.year ?? null,
      policyRate: null,
      policyRateUpdated: null,
      source: 'World Bank Open Data',
    };
  });

  const updatedAt = new Date().toISOString();
  if (data.some((d) => d.gdpGrowth !== null || d.inflation !== null)) {
    macroCache = { data, updatedAt, expiresAt: Date.now() + 60 * 60 * 1000 }; // 1 hour
  }
  return { economies: data, updatedAt };
}

// ---------------------------------------------------------------------------
// 2. Central Bank Decisions, Policy & Trade Brief (Gemini Search Grounding)
// ---------------------------------------------------------------------------
export async function getMacroBrief(forceRefresh = false): Promise<MacroBriefResponse> {
  if (!forceRefresh && macroBriefCache && macroBriefCache.expiresAt > Date.now()) {
    return macroBriefCache.data;
  }

  const ai = getGeminiClient();
  const prompt = `Search for the very latest central bank interest rate decisions (Federal Reserve, ECB, Bank of England, Bank of Japan, People's Bank of China, Swiss National Bank, Bank of Canada, Reserve Bank of Australia, Bank Al-Maghrib), major government economic policies, and international trade developments as of today.

Provide a structured JSON object with:
- summary: concise 2-3 sentence executive summary of the current global macro backdrop
- centralBankMoves: array of objects with { bank, country, rate, lastAction, stance, date }
- tradeDevelopments: array of 3-4 concise bullet strings on recent tariffs, shipping, trade pacts, or export trends
- policyHighlights: array of 3-4 concise bullet strings on major fiscal/monetary/government policies

Return ONLY valid JSON matching that structure. Do not invent rates; report the most recent verified public figures.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    tools: [{ type: 'google_search' }],
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          centralBankMoves: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                bank: { type: 'string' },
                country: { type: 'string' },
                rate: { type: 'string' },
                lastAction: { type: 'string' },
                stance: { type: 'string' },
                date: { type: 'string' },
              },
              required: ['bank', 'country', 'rate', 'lastAction', 'stance', 'date'],
            },
          },
          tradeDevelopments: { type: 'array', items: { type: 'string' } },
          policyHighlights: { type: 'array', items: { type: 'string' } },
        },
        required: ['summary', 'centralBankMoves', 'tradeDevelopments', 'policyHighlights'],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Empty response from macro intelligence service.');
  }
  const parsed = JSON.parse(text) as Omit<MacroBriefResponse, 'sources' | 'updatedAt'>;
  const response: MacroBriefResponse = {
    summary: parsed.summary || '',
    centralBankMoves: Array.isArray(parsed.centralBankMoves) ? parsed.centralBankMoves : [],
    tradeDevelopments: Array.isArray(parsed.tradeDevelopments) ? parsed.tradeDevelopments : [],
    policyHighlights: Array.isArray(parsed.policyHighlights) ? parsed.policyHighlights : [],
    sources: extractSources(interaction),
    updatedAt: new Date().toISOString(),
  };

  macroBriefCache = {
    data: response,
    expiresAt: Date.now() + 30 * 60 * 1000, // 30 min cache
  };
  return response;
}

// ---------------------------------------------------------------------------
// 3. Live Economic & Financial News (International RSS Aggregator)
// ---------------------------------------------------------------------------
const RSS_FEEDS: Array<{ url: string; source: string; defaultMarket: NewsItem['market']; defaultRegion: string }> = [
  { url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', source: 'CNBC Markets', defaultMarket: 'Equities', defaultRegion: 'United States' },
  { url: 'https://www.cnbc.com/id/100727362/device/rss/rss.html', source: 'CNBC World', defaultMarket: 'Macro', defaultRegion: 'Global' },
  { url: 'https://feeds.bbci.co.uk/news/business/rss.xml', source: 'BBC Business', defaultMarket: 'Macro', defaultRegion: 'Europe & UK' },
  { url: 'https://feeds.marketwatch.com/marketwatch/topstories/', source: 'MarketWatch', defaultMarket: 'Equities', defaultRegion: 'United States' },
  { url: 'https://www.federalreserve.gov/feeds/press_all.xml', source: 'Federal Reserve', defaultMarket: 'Central Banks', defaultRegion: 'United States' },
  { url: 'https://www.ecb.europa.eu/rss/press.html', source: 'European Central Bank', defaultMarket: 'Central Banks', defaultRegion: 'Eurozone' },
  { url: 'https://www.coindesk.com/arc/outboundfeeds/rss/', source: 'CoinDesk', defaultMarket: 'Crypto', defaultRegion: 'Global' },
];

function classifyNews(title: string, summary: string, defaultMarket: NewsItem['market'], defaultRegion: string): {
  region: string;
  market: NewsItem['market'];
  sector: string;
  importance: 'high' | 'normal';
} {
  const txt = `${title} ${summary}`.toLowerCase();

  let region = defaultRegion;
  if (/china|beijing|pboc|yuan|shanghai|hong kong/.test(txt)) region = 'China & Asia';
  else if (/japan|boj|yen|tokyo|nikkei/.test(txt)) region = 'Japan & Asia';
  else if (/india|rbi|rupee|mumbai/.test(txt)) region = 'India & Asia';
  else if (/ecb|eurozone|euro area|germany|france|bundesbank|lagarde/.test(txt)) region = 'Eurozone';
  else if (/\buk\b|britain|bank of england|boe|sterling|london/.test(txt)) region = 'United Kingdom';
  else if (/saudi|opec|middle east|uae|dubai|morocco/.test(txt)) region = 'Middle East & Africa';
  else if (/fed|fomc|powell|u\.s\.|us treasury|wall street|nasdaq|s&p/.test(txt)) region = 'United States';

  let market: NewsItem['market'] = defaultMarket;
  if (/fed|fomc|ecb|boe|boj|rate cut|rate hike|central bank|monetary policy|interest rate/.test(txt)) {
    market = 'Central Banks';
  } else if (/bitcoin|btc|ethereum|eth|crypto|blockchain|solana|stablecoin/.test(txt)) {
    market = 'Crypto';
  } else if (/gold|silver|crude|oil|brent|wti|opec|natural gas|copper|commodity/.test(txt)) {
    market = 'Commodities';
  } else if (/dollar|euro|yen|forex|currency|fx|pound|franc/.test(txt)) {
    market = 'Forex';
  } else if (/inflation|cpi|gdp|jobs|payroll|unemployment|tariff|trade|recession|deficit/.test(txt)) {
    market = 'Macro';
  }

  let sector = 'Global Markets';
  if (/ai|chip|semiconductor|nvidia|apple|microsoft|tech|software/.test(txt)) sector = 'Technology';
  else if (/bank|jpmorgan|goldman|credit|lending|bond|treasury|yield/.test(txt)) sector = 'Financials & Rates';
  else if (/oil|energy|gas|opec|solar|grid/.test(txt)) sector = 'Energy';
  else if (/tariff|trade|shipping|supply chain|export|import/.test(txt)) sector = 'Trade & Industry';
  else if (/gold|silver|mining|metal/.test(txt)) sector = 'Metals & Mining';
  else if (/crypto|bitcoin|defi|ethereum/.test(txt)) sector = 'Digital Assets';
  else if (/inflation|gdp|cpi|payroll|jobs|central bank|fed|ecb/.test(txt)) sector = 'Macroeconomics';

  const importance: 'high' | 'normal' =
    /breaking|fed |fomc|ecb |rate decision|rate cut|rate hike|cpi|inflation|gdp|payroll|recession|tariff|war|crisis|surge|plunge|crash|all-time high|record/.test(txt)
      ? 'high'
      : 'normal';

  return { region, market, sector, importance };
}

async function fetchRssFeed(feed: (typeof RSS_FEEDS)[number]): Promise<NewsItem[]> {
  try {
    const res = await fetch(feed.url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const parsed = xmlParser.parse(xml) as {
      rss?: { channel?: { item?: unknown } };
      feed?: { entry?: unknown };
    };

    const rawItems = parsed.rss?.channel?.item ?? parsed.feed?.entry ?? [];
    const list = Array.isArray(rawItems) ? rawItems : [rawItems];
    const items: NewsItem[] = [];

    for (const raw of list.slice(0, 12)) {
      if (!raw || typeof raw !== 'object') continue;
      const rec = raw as Record<string, unknown>;
      const title = stripHtml(typeof rec.title === 'object' && rec.title !== null ? (rec.title as Record<string, unknown>)['#text'] : rec.title);
      if (!title || title.length < 10) continue;

      let linkStr = '';
      if (typeof rec.link === 'string') linkStr = rec.link;
      else if (rec.link && typeof rec.link === 'object') {
        const lObj = rec.link as Record<string, unknown>;
        if (typeof lObj['@_href'] === 'string') linkStr = lObj['@_href'];
      }
      const safeUrl = safeExternalUrl(linkStr.trim());
      if (!safeUrl) continue;

      const rawDesc = rec.description ?? rec.summary ?? '';
      const summary = stripHtml(
        typeof rawDesc === 'object' && rawDesc !== null
          ? (rawDesc as Record<string, unknown>)['#text']
          : rawDesc
      ).slice(0, 260);

      const dateRaw = rec.pubDate ?? rec.published ?? rec.updated ?? rec['dc:date'];
      const parsedDate = typeof dateRaw === 'string' ? Date.parse(dateRaw) : NaN;
      const publishedAt = Number.isFinite(parsedDate)
        ? new Date(parsedDate).toISOString()
        : new Date().toISOString();

      const urlHash = createHash('sha256').update(safeUrl).digest('hex').slice(0, 16);
      const cls = classifyNews(title, summary, feed.defaultMarket, feed.defaultRegion);
      items.push({
        id: `${feed.source}:${urlHash}`,
        title,
        summary,
        source: feed.source,
        url: safeUrl,
        publishedAt,
        region: cls.region,
        market: cls.market,
        sector: cls.sector,
        importance: cls.importance,
      });
    }
    return items;
  } catch {
    return [];
  }
}

export async function getLiveNews(forceRefresh = false): Promise<{ items: NewsItem[]; updatedAt: string }> {
  if (!forceRefresh && newsCache && newsCache.expiresAt > Date.now()) {
    return { items: newsCache.data, updatedAt: newsCache.updatedAt };
  }

  const results = await Promise.all(RSS_FEEDS.map((f) => fetchRssFeed(f)));
  const flat = results.flat();

  // Deduplicate by normalized title and URL/id
  const seen = new Set<string>();
  const seenIds = new Set<string>();
  const deduped: NewsItem[] = [];
  for (const item of flat) {
    const key = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 50);
    if (seen.has(key) || seenIds.has(item.id)) continue;
    seen.add(key);
    seenIds.add(item.id);
    deduped.push(item);
  }

  deduped.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const finalItems = deduped.slice(0, 60);
  const updatedAt = new Date().toISOString();

  if (finalItems.length > 0) {
    newsCache = { data: finalItems, updatedAt, expiresAt: Date.now() + 2 * 60 * 1000 }; // 2 min
  }
  return { items: finalItems, updatedAt };
}

// ---------------------------------------------------------------------------
// 4. Economic Calendar (Real Weekly Feed from FairEconomy / ForexFactory)
// ---------------------------------------------------------------------------
const CURRENCY_COUNTRY: Record<string, string> = {
  USD: 'United States',
  EUR: 'Eurozone',
  GBP: 'United Kingdom',
  JPY: 'Japan',
  CHF: 'Switzerland',
  CAD: 'Canada',
  AUD: 'Australia',
  NZD: 'New Zealand',
  CNY: 'China',
};

function categorizeCalendarEvent(title: string): CalendarEvent['category'] {
  const t = title.toLowerCase();
  if (/rate|fomc|ecb|boe|boj|snb|rba|boc|central bank|monetary policy|minutes|powell|lagarde|bailey/.test(t)) {
    return 'Central Bank';
  }
  if (/cpi|inflation|ppi|pce|price index/.test(t)) return 'Inflation';
  if (/payroll|nfp|employment|unemployment|jobless|jobs|wage|earnings/.test(t)) return 'Employment';
  if (/gdp|gross domestic/.test(t)) return 'GDP';
  if (/pmi|ism|trade balance|retail sales|industrial|manufacturing|services/.test(t)) return 'Trade & PMI';
  return 'Other';
}

export async function getEconomicCalendar(forceRefresh = false): Promise<{
  events: CalendarEvent[];
  updatedAt: string;
}> {
  if (!forceRefresh && calendarCache && calendarCache.expiresAt > Date.now()) {
    return { events: calendarCache.data, updatedAt: calendarCache.updatedAt };
  }

  const events: CalendarEvent[] = [];
  try {
    const res = await fetch('https://nfs.faireconomy.media/ff_calendar_thisweek.json', {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(9000),
    });
    if (res.ok) {
      const rows = (await res.json()) as Array<{
        title?: string;
        country?: string;
        date?: string;
        impact?: string;
        forecast?: string;
        previous?: string;
        actual?: string;
      }>;

      if (Array.isArray(rows)) {
        rows.forEach((r, idx) => {
          if (!r.title || !r.date) return;
          const impactRaw = (r.impact || 'Low').toLowerCase();
          const impact: CalendarEvent['impact'] =
            impactRaw === 'high' ? 'High' : impactRaw === 'medium' ? 'Medium' : 'Low';
          const ccy = (r.country || 'USD').toUpperCase();
          const dateMs = Date.parse(r.date);
          events.push({
            id: `ff-${idx}-${ccy}`,
            title: stripHtml(r.title),
            country: CURRENCY_COUNTRY[ccy] || ccy,
            currency: ccy,
            date: Number.isFinite(dateMs) ? new Date(dateMs).toISOString() : r.date,
            impact,
            forecast: r.forecast?.trim() || null,
            previous: r.previous?.trim() || null,
            actual: r.actual?.trim() || null,
            category: categorizeCalendarEvent(r.title),
            source: 'Forex Factory Feed',
          });
        });
      }
    }
  } catch {
    // Preserve previous cache if upstream hiccups
    if (calendarCache) {
      return { events: calendarCache.data, updatedAt: calendarCache.updatedAt };
    }
  }

  events.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const updatedAt = new Date().toISOString();

  if (events.length > 0) {
    calendarCache = { data: events, updatedAt, expiresAt: Date.now() + 15 * 60 * 1000 }; // 15 min
  }
  return { events, updatedAt };
}

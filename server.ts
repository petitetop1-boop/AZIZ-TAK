import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { extractSources, getGeminiClient } from './server/gemini.ts';
import {
  getEconomicCalendar,
  getGlobalMacroData,
  getLiveNews,
  getMacroBrief,
} from './server/macroNewsService.ts';
import {
  getCompactMarketContext,
  getFeedStatus,
  getHistoricalChart,
  getMarketsSnapshot,
  refreshAllMarkets,
  startMarketEngine,
  subscribeMarketStream,
} from './server/marketService.ts';
import { INSTRUMENT_MAP } from './src/shared/catalog.ts';
import type { ChartRange, EconomicReport } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '1mb' }));

// Security headers (never set X-Frame-Options because AI Studio runs inside an iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Start real-time background market ingestion engine (single upstream fan-out)
startMarketEngine();

// ---------------------------------------------------------------------------
// Real-Time Markets API & SSE Live Stream
// ---------------------------------------------------------------------------
app.get('/api/markets', (_req: Request, res: Response) => {
  res.json(getMarketsSnapshot());
});

app.post('/api/markets/refresh', async (_req: Request, res: Response) => {
  try {
    await refreshAllMarkets();
    res.json(getMarketsSnapshot());
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to refresh market feeds.',
    });
  }
});

app.get('/api/stream/markets', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  // Send immediate full snapshot on connect
  send('snapshot', getMarketsSnapshot());

  const unsubscribe = subscribeMarketStream((evt) => {
    send(evt.type, evt.data);
  });

  const keepAlive = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unsubscribe();
  });
});

app.get('/api/chart/:symbol', async (req: Request, res: Response) => {
  try {
    const rawSymbol = String(req.params.symbol || '').trim();
    if (!INSTRUMENT_MAP.has(rawSymbol)) {
      res.status(400).json({ error: 'Unknown or unsupported instrument symbol.' });
      return;
    }
    const rawRange = String(req.query.range || '1M').toUpperCase();
    const validRanges: ChartRange[] = ['1D', '5D', '1M', '3M', '6M', 'YTD', '1Y', '5Y'];
    const range: ChartRange = validRanges.includes(rawRange as ChartRange)
      ? (rawRange as ChartRange)
      : '1M';

    const series = await getHistoricalChart(rawSymbol, range);
    res.json(series);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to load historical chart data.',
    });
  }
});

app.get('/api/status', (_req: Request, res: Response) => {
  res.json({ status: getFeedStatus(), serverTime: new Date().toISOString() });
});

// ---------------------------------------------------------------------------
// Global Economy, Central Banks, News & Calendar
// ---------------------------------------------------------------------------
app.get('/api/economy', async (_req: Request, res: Response) => {
  try {
    const data = await getGlobalMacroData();
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to load macroeconomic data.',
    });
  }
});

app.get('/api/economy/brief', async (req: Request, res: Response) => {
  try {
    const force = req.query.refresh === 'true';
    const data = await getMacroBrief(force);
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to fetch central bank & policy briefing.',
    });
  }
});

app.get('/api/news', async (req: Request, res: Response) => {
  try {
    const force = req.query.refresh === 'true';
    const data = await getLiveNews(force);
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to fetch live financial news.',
    });
  }
});

app.get('/api/calendar', async (req: Request, res: Response) => {
  try {
    const force = req.query.refresh === 'true';
    const data = await getEconomicCalendar(force);
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to fetch economic calendar.',
    });
  }
});

// ---------------------------------------------------------------------------
// AI Financial Intelligence (Gemini Interactions API + Google Search Grounding)
// ---------------------------------------------------------------------------
const ANALYST_SYSTEM_INSTRUCTION = `You are BANK TAKY Intelligence, an institutional global financial and macroeconomic research analyst.

Operating standards:
- Deliver crisp, Bloomberg/investment-bank-grade analysis using clean Markdown headings, bullet lists, and compact comparison tables when useful.
- Ground every answer in the live market quotes provided AND verify recent catalysts, central bank decisions, earnings, and economic releases using Google Search.
- Clearly explain WHY assets are rising or falling (yields, USD strength, earnings, liquidity, geopolitics, inflation prints, central bank guidance).
- Always distinguish confirmed facts from analytical interpretation and forward scenarios.
- Whenever providing forecasts or forward-looking views, include an explicit **Uncertainty & Risk Notice** detailing key upside/downside risks, model limitations, and that analysis is informational rather than personalized financial advice.
- Never fabricate prices, dates, or quotes.`;

app.post('/api/ai/analyze', async (req: Request, res: Response) => {
  const { message, history, symbol } = req.body as {
    message?: unknown;
    history?: unknown;
    symbol?: unknown;
  };

  if (typeof message !== 'string' || message.trim().length < 2 || message.length > 2000) {
    res.status(400).json({ error: 'Please enter a valid question (2–2000 characters).' });
    return;
  }

  const sanitizedSymbol =
    typeof symbol === 'string' && INSTRUMENT_MAP.has(symbol) ? symbol : null;

  const historyLines: string[] = [];
  if (Array.isArray(history)) {
    for (const entry of history.slice(-6)) {
      if (
        entry &&
        typeof entry === 'object' &&
        ((entry as { role?: unknown }).role === 'user' || (entry as { role?: unknown }).role === 'assistant') &&
        typeof (entry as { content?: unknown }).content === 'string'
      ) {
        const roleLabel = (entry as { role: string }).role === 'user' ? 'Client' : 'Analyst';
        historyLines.push(`${roleLabel}: ${(entry as { content: string }).content.slice(0, 800)}`);
      }
    }
  }

  const liveContext = getCompactMarketContext(6);
  const fullPrompt = [
    `Current Live Market Snapshot (UTC ${new Date().toISOString()}):`,
    liveContext,
    sanitizedSymbol ? `\nFocused Instrument: ${INSTRUMENT_MAP.get(sanitizedSymbol)!.displaySymbol} (${INSTRUMENT_MAP.get(sanitizedSymbol)!.name})` : '',
    historyLines.length > 0 ? `\nRecent Conversation:\n${historyLines.join('\n')}` : '',
    `\nUser Request:\n${message.trim()}`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: fullPrompt,
      system_instruction: ANALYST_SYSTEM_INSTRUCTION,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const content = interaction.output_text?.trim();
    if (!content) {
      res.status(502).json({ error: 'The analyst returned an empty response. Please try again.' });
      return;
    }

    res.json({
      content,
      sources: extractSources(interaction),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('AI analyze error:', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to complete AI analysis right now.',
    });
  }
});

app.post('/api/ai/report', async (req: Request, res: Response) => {
  const { timeframe, focus } = req.body as {
    timeframe?: unknown;
    focus?: unknown;
  };

  const validTimeframes = ['daily', 'weekly', 'monthly'] as const;
  const tf =
    typeof timeframe === 'string' && validTimeframes.includes(timeframe as (typeof validTimeframes)[number])
      ? (timeframe as 'daily' | 'weekly' | 'monthly')
      : 'daily';

  const focusStr =
    typeof focus === 'string' && focus.trim().length > 0
      ? focus.trim().slice(0, 120)
      : 'Global Multi-Asset & Macroeconomics';

  const liveContext = getCompactMarketContext(8);
  const tfLabel = tf.charAt(0).toUpperCase() + tf.slice(1);

  const prompt = `Generate a comprehensive institutional **BANK TAKY ${tfLabel} Global Economic Report** focused on: **${focusStr}**.

Current Live Market Snapshot (UTC ${new Date().toISOString()}):
${liveContext}

Use Google Search to incorporate the latest verified macroeconomic releases, central bank actions, inflation prints, trade news, and market catalysts relevant to this ${tf} horizon.

Structure the report with these exact sections:
1. **Executive Summary**
2. **Market Performance & Price Drivers** (explain why key equities, yields, FX, gold/oil, and crypto moved)
3. **Macroeconomic & Central Bank Landscape**
4. **Key Trends & Cross-Asset Signals**
5. **Forward Scenarios & Key Catalysts** (base case, upside risk, downside risk)
6. **Uncertainty & Risk Notice** (explicitly highlight forecast uncertainty, data limitations, and informational disclaimer)

Write crisply, objectively, and quantitatively without inventing unverified statistics.`;

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: ANALYST_SYSTEM_INSTRUCTION,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const content = interaction.output_text?.trim();
    if (!content) {
      res.status(502).json({ error: 'Unable to generate economic report.' });
      return;
    }

    const report: EconomicReport = {
      id: `rpt-${Date.now()}`,
      timeframe: tf,
      focus: focusStr,
      title: `BANK TAKY ${tfLabel} Economic Report — ${focusStr}`,
      content,
      sources: extractSources(interaction),
      generatedAt: new Date().toISOString(),
    };

    res.json(report);
  } catch (err) {
    console.error('AI report error:', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to generate economic report right now.',
    });
  }
});

// ---------------------------------------------------------------------------
// Frontend Mounting (Vite Dev Middleware vs Production Static)
// ---------------------------------------------------------------------------
async function bootstrap() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BANK TAKY server listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start BANK TAKY server:', err);
  process.exit(1);
});

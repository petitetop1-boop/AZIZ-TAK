import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { formatUtcTime } from '../lib/format.ts';
import type { CountryMacro, MacroBriefResponse } from '../shared/types.ts';

type RegionFilter = 'All' | CountryMacro['region'];
const REGIONS: RegionFilter[] = ['All', 'Americas', 'Europe', 'Asia-Pacific', 'Middle East & Africa'];

export function EconomyView() {
  const [economies, setEconomies] = useState<CountryMacro[]>([]);
  const [macroUpdated, setMacroUpdated] = useState<string | null>(null);
  const [loadingMacro, setLoadingMacro] = useState(true);
  const [macroError, setMacroError] = useState<string | null>(null);

  const [brief, setBrief] = useState<MacroBriefResponse | null>(null);
  const [loadingBrief, setLoadingBrief] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  const [region, setRegion] = useState<RegionFilter>('All');

  useEffect(() => {
    let active = true;
    fetch('/api/economy')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: { economies: CountryMacro[]; updatedAt: string }) => {
        if (!active) return;
        setEconomies(data.economies);
        setMacroUpdated(data.updatedAt);
      })
      .catch((err) => {
        if (!active) return;
        setMacroError(err instanceof Error ? err.message : 'Unable to load World Bank data.');
      })
      .finally(() => {
        if (active) setLoadingMacro(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadBrief = async (force = false) => {
    setLoadingBrief(true);
    setBriefError(null);
    try {
      const res = await fetch(`/api/economy/brief${force ? '?refresh=true' : ''}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as MacroBriefResponse;
      setBrief(data);
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : 'Unable to load central bank brief.');
    } finally {
      setLoadingBrief(false);
    }
  };

  useEffect(() => {
    void loadBrief(false);
  }, []);

  const filtered = useMemo(
    () => economies.filter((e) => region === 'All' || e.region === region),
    [economies, region]
  );

  const chartData = useMemo(
    () =>
      filtered
        .filter((e) => e.gdpGrowth !== null || e.inflation !== null)
        .slice(0, 12)
        .map((e) => ({
          name: e.iso2,
          country: e.name,
          'GDP Growth (%)': e.gdpGrowth ?? 0,
          'Inflation CPI (%)': e.inflation ?? 0,
        })),
    [filtered]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#F4F6FA] tracking-tight">
            Global Economy Monitoring
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Official macroeconomic indicators from World Bank Open Data paired with live central bank policy intelligence.
          </p>
        </div>
        {macroUpdated && (
          <div className="text-xs font-mono text-slate-500">
            Last sync: {formatUtcTime(macroUpdated)}
          </div>
        )}
      </div>

      {/* Live Central Bank Decisions & Policy Brief */}
      <section className="bg-[#0B1220] border border-slate-800/80 rounded-lg overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-800/70 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-display font-semibold text-[#F4F6FA]">
              Central Banks, Policy & International Trade
            </h2>
            <p className="text-xs text-slate-400">
              Latest rate decisions, fiscal policies, and global trade shifts grounded in web sources
              {brief?.updatedAt ? ` · Updated ${formatUtcTime(brief.updatedAt)}` : ''}
            </p>
          </div>
          <button
            onClick={() => void loadBrief(true)}
            disabled={loadingBrief}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#E8C964] hover:bg-[#D4AF37]/20 transition-colors flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingBrief ? 'animate-spin' : ''}`} />
            Refresh Brief
          </button>
        </div>

        <div className="p-4">
          {loadingBrief && !brief ? (
            <div className="py-10 text-center text-xs text-slate-400 font-mono">
              Gathering latest verified central bank decisions and global policy releases…
            </div>
          ) : briefError && !brief ? (
            <div className="py-8 text-center text-xs text-rose-400">
              {briefError}
              <div className="mt-3">
                <button
                  onClick={() => void loadBrief(true)}
                  className="px-3 py-1.5 rounded bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            </div>
          ) : brief ? (
            <div className="space-y-5">
              <p className="text-sm text-slate-200 leading-relaxed max-w-4xl">{brief.summary}</p>

              {/* Central Bank Policy Rate Grid */}
              {brief.centralBankMoves.length > 0 && (
                <div className="overflow-x-auto border-t border-slate-800/70 pt-4">
                  <table className="w-full text-left border-collapse min-w-[640px] text-xs">
                    <thead>
                      <tr className="border-b border-slate-800/70 text-[11px] text-slate-400">
                        <th className="py-2 pr-3">Central Bank</th>
                        <th className="py-2 px-3">Economy</th>
                        <th className="py-2 px-3 text-right">Policy Rate</th>
                        <th className="py-2 px-3">Latest Action</th>
                        <th className="py-2 px-3">Stance</th>
                        <th className="py-2 pl-3 text-right">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/50">
                      {brief.centralBankMoves.map((cb, idx) => (
                        <tr key={`${cb.bank}-${idx}`} className="hover:bg-slate-800/30">
                          <td className="py-2.5 pr-3 font-medium text-[#F4F6FA]">{cb.bank}</td>
                          <td className="py-2.5 px-3 text-slate-300">{cb.country}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E8C964] font-semibold">
                            {cb.rate}
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">{cb.lastAction}</td>
                          <td className="py-2.5 px-3 text-slate-400">{cb.stance}</td>
                          <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-slate-500">
                            {cb.date}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Trade & Policy Split */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 border-t border-slate-800/70 pt-4">
                <div>
                  <h3 className="text-xs font-semibold text-[#E8C964] mb-2.5">
                    International Trade Developments
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc pl-4">
                    {brief.tradeDevelopments.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#E8C964] mb-2.5">
                    Government Economic Policy Highlights
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc pl-4">
                    {brief.policyHighlights.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Citations */}
              {brief.sources.length > 0 && (
                <div className="pt-3 border-t border-slate-800/60 flex items-center gap-3 flex-wrap text-[11px] text-slate-500">
                  <span>Sources:</span>
                  {brief.sources.map((s, i) => (
                    <a
                      key={`${s.url}-${i}`}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-slate-300 hover:text-[#E8C964] inline-flex items-center gap-1 underline underline-offset-2"
                    >
                      {s.title || new URL(s.url).hostname}
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </section>

      {/* Regional Filter & Comparison Chart */}
      <section className="bg-[#0B1220] border border-slate-800/80 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/70 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-display font-semibold text-[#F4F6FA]">
              GDP Growth vs. CPI Inflation
            </h2>
            <p className="text-xs text-slate-400">
              Latest annual official readings reported by World Bank Open Data
            </p>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto bg-[#080E1A] p-1 rounded-md border border-slate-800/70">
            {REGIONS.map((r) => (
              <button
                key={r}
                onClick={() => setRegion(r)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  region === r
                    ? 'bg-[#D4AF37]/20 text-[#E8C964]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 h-[300px]">
          {loadingMacro ? (
            <div className="h-full flex items-center justify-center text-xs font-mono text-slate-400">
              Loading World Bank macroeconomic dataset…
            </div>
          ) : macroError ? (
            <div className="h-full flex items-center justify-center text-xs text-rose-400">
              {macroError}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(148,163,184,0.08)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#9CA9BE', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: 'rgba(148,163,184,0.16)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#9CA9BE', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#080E1A',
                    border: '1px solid rgba(212,175,55,0.3)',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#F4F6FA',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', color: '#9CA9BE' }} />
                <Bar dataKey="GDP Growth (%)" fill="#22C55E" radius={[3, 3, 0, 0]} maxBarSize={24} />
                <Bar dataKey="Inflation CPI (%)" fill="#D4AF37" radius={[3, 3, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Macroeconomic Country Ledger Table */}
      <section className="bg-[#0B1220] border border-slate-800/80 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/70">
          <h2 className="text-base font-display font-semibold text-[#F4F6FA]">
            Major Economies Matrix
          </h2>
          <p className="text-xs text-slate-400">
            GDP, growth, inflation, unemployment, and central government debt ratios
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px] text-xs">
            <thead>
              <tr className="border-b border-slate-800/70 text-[11px] font-medium text-slate-400 bg-[#080E1A]">
                <th className="py-2.5 pl-4 pr-3">Economy</th>
                <th className="py-2.5 px-3">Central Bank</th>
                <th className="py-2.5 px-3 text-right">GDP (USD T)</th>
                <th className="py-2.5 px-3 text-right">GDP Growth</th>
                <th className="py-2.5 px-3 text-right">Inflation (CPI)</th>
                <th className="py-2.5 px-3 text-right">Unemployment</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Debt / GDP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {filtered.map((e) => (
                <tr key={e.code} className="h-11 hover:bg-slate-800/35 transition-colors">
                  <td className="pl-4 pr-3">
                    <div className="font-semibold text-[#F4F6FA]">{e.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {e.region} · {e.currency}
                    </div>
                  </td>
                  <td className="px-3 text-slate-300">{e.centralBank}</td>
                  <td className="px-3 text-right font-mono tabular-nums text-slate-200">
                    {e.gdpTrillions !== null ? `$${e.gdpTrillions.toFixed(2)}T` : '—'}
                    {e.gdpYear && <span className="text-[10px] text-slate-500 ml-1">({e.gdpYear})</span>}
                  </td>
                  <td
                    className={`px-3 text-right font-mono tabular-nums font-medium ${
                      e.gdpGrowth === null
                        ? 'text-slate-500'
                        : e.gdpGrowth >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {e.gdpGrowth !== null
                      ? `${e.gdpGrowth >= 0 ? '+' : ''}${e.gdpGrowth.toFixed(2)}%`
                      : '—'}
                    {e.gdpGrowthYear && (
                      <span className="text-[10px] text-slate-500 ml-1">({e.gdpGrowthYear})</span>
                    )}
                  </td>
                  <td className="px-3 text-right font-mono tabular-nums text-[#E8C964]">
                    {e.inflation !== null ? `${e.inflation.toFixed(2)}%` : '—'}
                    {e.inflationYear && (
                      <span className="text-[10px] text-slate-500 ml-1">({e.inflationYear})</span>
                    )}
                  </td>
                  <td className="px-3 text-right font-mono tabular-nums text-slate-200">
                    {e.unemployment !== null ? `${e.unemployment.toFixed(2)}%` : '—'}
                    {e.unemploymentYear && (
                      <span className="text-[10px] text-slate-500 ml-1">({e.unemploymentYear})</span>
                    )}
                  </td>
                  <td className="pl-3 pr-4 text-right font-mono tabular-nums text-slate-300">
                    {e.debtToGdp !== null ? `${e.debtToGdp.toFixed(1)}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { formatEventDate, formatRelativeTime, formatUtcTime } from '../lib/format.ts';
import type { CalendarEvent } from '../shared/types.ts';

type ImpactFilter = 'All' | CalendarEvent['impact'];
type CategoryFilter = 'All' | CalendarEvent['category'];

const IMPACTS: ImpactFilter[] = ['All', 'High', 'Medium', 'Low'];
const CATEGORIES: CategoryFilter[] = ['All', 'Central Bank', 'Inflation', 'Employment', 'GDP', 'Trade & PMI'];

export function CalendarView() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [impact, setImpact] = useState<ImpactFilter>('All');
  const [category, setCategory] = useState<CategoryFilter>('All');
  const [currency, setCurrency] = useState<string>('All');

  const fetchCalendar = async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/calendar${force ? '?refresh=true' : ''}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { events: CalendarEvent[]; updatedAt: string };
      setEvents(data.events);
      setUpdatedAt(data.updatedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load economic calendar.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void fetchCalendar(false);
  }, []);

  const currencies = useMemo(
    () => ['All', ...Array.from(new Set(events.map((e) => e.currency))).sort()],
    [events]
  );

  const filtered = useMemo(
    () =>
      events.filter((e) => {
        if (impact !== 'All' && e.impact !== impact) return false;
        if (category !== 'All' && e.category !== category) return false;
        if (currency !== 'All' && e.currency !== currency) return false;
        return true;
      }),
    [events, impact, category, currency]
  );

  const nextHighImpact = useMemo(() => {
    const now = Date.now();
    return events.find((e) => e.impact === 'High' && Date.parse(e.date) >= now) ?? null;
  }, [events]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-[#F4F6FA] tracking-tight">
            Global Economic Calendar
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Central bank decisions, inflation prints, employment releases, GDP reports, and trade indicators worldwide.
            {updatedAt ? ` · Updated ${formatUtcTime(updatedAt)}` : ''}
          </p>
        </div>
        <button
          onClick={() => void fetchCalendar(true)}
          disabled={refreshing}
          className="px-3.5 py-2 text-xs font-medium rounded-md border border-slate-700/80 bg-[#0B1220] text-slate-200 hover:border-[#D4AF37]/50 hover:text-[#E8C964] transition-colors flex items-center gap-2 self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Sync Calendar
        </button>
      </div>

      {/* Next High-Impact Catalyst Banner */}
      {nextHighImpact && (
        <section className="bg-[#0D1628] border border-[#D4AF37]/30 rounded-lg p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-[11px] font-medium text-[#E8C964]">
              Next High-Impact Release · {nextHighImpact.country} ({nextHighImpact.currency}) · {nextHighImpact.category}
            </div>
            <div className="mt-0.5 text-base font-display font-semibold text-[#F4F6FA]">
              {nextHighImpact.title}
            </div>
          </div>
          <div className="text-left sm:text-right font-mono tabular-nums">
            <div className="text-sm font-semibold text-[#E8C964]">
              {formatRelativeTime(nextHighImpact.date)}
            </div>
            <div className="text-[11px] text-slate-400">
              {formatEventDate(nextHighImpact.date).date} · {formatEventDate(nextHighImpact.date).time}
            </div>
          </div>
        </section>
      )}

      {/* Filter Controls */}
      <div className="bg-[#0B1220] border border-slate-800/80 rounded-lg p-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto bg-[#080E1A] p-1 rounded-md border border-slate-800/70">
          {IMPACTS.map((lvl) => (
            <button
              key={lvl}
              onClick={() => setImpact(lvl)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                impact === lvl
                  ? 'bg-[#D4AF37]/20 text-[#E8C964]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {lvl === 'All' ? 'All Impact' : lvl}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as CategoryFilter)}
            aria-label="Filter calendar by event category"
            className="px-2.5 py-1.5 text-xs bg-[#060B15] border border-slate-800 rounded-md text-slate-200 focus:outline-none focus:border-[#D4AF37]/60"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Categories' : c}
              </option>
            ))}
          </select>

          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            aria-label="Filter calendar by currency"
            className="px-2.5 py-1.5 text-xs bg-[#060B15] border border-slate-800 rounded-md text-slate-200 focus:outline-none focus:border-[#D4AF37]/60"
          >
            {currencies.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Currencies' : c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Calendar Table */}
      <section className="bg-[#0B1220] border border-slate-800/80 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px] text-xs">
            <thead>
              <tr className="border-b border-slate-800/70 text-[11px] font-medium text-slate-400 bg-[#080E1A]">
                <th className="py-2.5 pl-4 pr-3">Date & Time</th>
                <th className="py-2.5 px-3">Economy</th>
                <th className="py-2.5 px-3">Impact</th>
                <th className="py-2.5 px-3">Release</th>
                <th className="py-2.5 px-3 text-right">Actual</th>
                <th className="py-2.5 px-3 text-right">Forecast</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Previous</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {loading && events.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center font-mono text-slate-400">
                    Loading weekly global economic calendar…
                  </td>
                </tr>
              ) : error && events.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-rose-400">
                    {error}
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No economic events match your current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((ev) => {
                  const dt = formatEventDate(ev.date);
                  const isPast = Date.parse(ev.date) < Date.now();
                  const impactColor =
                    ev.impact === 'High'
                      ? 'text-rose-400 font-semibold'
                      : ev.impact === 'Medium'
                        ? 'text-amber-400 font-medium'
                        : 'text-slate-400';

                  return (
                    <tr
                      key={ev.id}
                      className={`h-12 transition-colors hover:bg-slate-800/35 ${
                        isPast ? 'opacity-75' : ''
                      }`}
                    >
                      <td className="pl-4 pr-3 font-mono tabular-nums whitespace-nowrap">
                        <div className="text-slate-200">{dt.date}</div>
                        <div className="text-[10px] text-slate-500">{dt.time}</div>
                      </td>
                      <td className="px-3">
                        <div className="font-medium text-[#F4F6FA]">{ev.country}</div>
                        <div className="text-[10px] text-slate-500">{ev.currency}</div>
                      </td>
                      <td className={`px-3 whitespace-nowrap ${impactColor}`}>{ev.impact}</td>
                      <td className="px-3">
                        <div className="font-medium text-[#F4F6FA]">{ev.title}</div>
                        <div className="text-[10px] text-slate-500">{ev.category}</div>
                      </td>
                      <td className="px-3 text-right font-mono tabular-nums font-semibold text-[#E8C964]">
                        {ev.actual ?? '—'}
                      </td>
                      <td className="px-3 text-right font-mono tabular-nums text-slate-200">
                        {ev.forecast ?? '—'}
                      </td>
                      <td className="pl-3 pr-4 text-right font-mono tabular-nums text-slate-400">
                        {ev.previous ?? '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

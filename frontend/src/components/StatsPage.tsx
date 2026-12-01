import Sheet from './Sheet';
import { SlidersHorizontal, Info } from 'lucide-react';
import { useMemo, useState } from 'react';
import { type Solve } from '../lib/api';
import { cubeEvents, puzzles, solveEvent, type CubeEvent } from '../lib/puzzles';
import { summarize } from '../lib/training';
import type { TrainingProps } from './ScrambleLibrary';
import StatsCharts, { displayTime as time } from './StatsCharts';
import { solveStatistics } from '../lib/solveStatistics';
import './StatsPage.css';
export default function StatsPage({ solves, training, onTimer }: TrainingProps & { solves: Solve[]; onTimer: () => void }) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [event, setEvent] = useState<CubeEvent>('333');
  const [session, setSession] = useState('all');
  const [cube, setCube] = useState('all');
  const [method, setMethod] = useState('all');
  const category = useMemo(() => solves.filter(s => solveEvent(s) === event), [solves, event]);
  const filtered = useMemo(() => category.filter(s =>
    (session === 'all' || (s.session_id ?? `legacy:${event}`) === session) &&
    (cube === 'all' || (s.cube || 'unknown') === cube) &&
    (method === 'all' || (s.method || 'Unspecified') === method)
  ).sort((a, b) => b.created_at.localeCompare(a.created_at)), [category, event, session, cube, method]);
  const summary = summarize(filtered);
  const chronological = useMemo(() => [...filtered].reverse(), [filtered]);
  const stats = useMemo(() => solveStatistics(chronological), [chronological]);
  const cubeName = (id: string) => training.cubes.find(c => c.id === id)?.name ?? category.find(s => s.cube === id)?.cube_name ?? 'Unspecified';
  function comparison(kind: 'cube' | 'method') {
    const groups = new Map<string, Solve[]>();
    for (const s of filtered) { const key = kind === 'cube' ? s.cube || 'unknown' : s.method || 'Unspecified'; groups.set(key, [...(groups.get(key) ?? []), s]); }
    if (groups.size < 2) return null;
    const rows = [...groups].map(([key, items]) => ({ key, ...summarize(items) })).sort((a, b) => (a.mean ?? Infinity) - (b.mean ?? Infinity));
    return <section className="card settings-card"><h2>Compare {kind === 'cube' ? 'cubes' : 'methods'}</h2><div className="table-scroll"><table><thead><tr><th>{kind === 'cube' ? 'Cube' : 'Method'}</th><th>Solves</th><th>Best</th><th>Mean</th><th>DNF</th></tr></thead><tbody>{rows.map(r => <tr key={r.key}><td>{kind === 'cube' ? cubeName(r.key) : r.key}</td><td>{r.count}</td><td>{time(r.best)}</td><td>{time(r.mean)}</td><td>{r.dnf}</td></tr>)}</tbody></table></div>{!rows.length && <p>No solves match these filters.</p>}</section>;
  }
  const hasFilters = session !== 'all' || cube !== 'all' || method !== 'all';
  return <div className="stats-page"><div className="stats-toolbar"><span>{puzzles[event].label} · {filtered.length} {filtered.length === 1 ? 'solve' : 'solves'}</span><div><button className="icon-button" aria-label="Statistics information" onClick={() => setInfoOpen(true)}><Info size={21}/></button><button className="text-button" onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={18}/>Filters{hasFilters ? ' · Active' : ''}</button></div></div>
  {filtersOpen && <Sheet title="Statistics filters" onClose={() => setFiltersOpen(false)}>
<div className="stats-filters">
    <label>Category<select value={event} onChange={e => { setEvent(e.target.value as CubeEvent); setSession('all'); setCube('all'); setMethod('all'); }}>{cubeEvents.map(v => <option key={v} value={v}>{puzzles[v].label}</option>)}</select></label>
    <label>Session<select value={session} onChange={e => setSession(e.target.value)}><option value="all">All sessions</option>{!training.sessions.some(s => s.id === `legacy:${event}`) && <option value={`legacy:${event}`}>Previous solves</option>}{training.sessions.filter(s => s.event === event).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}{[...new Set(category.map(s => s.session_id).filter((id): id is string => !!id && !training.sessions.some(s => s.id === id)))].map(id => <option key={id} value={id}>Session {id.slice(0, 8)}</option>)}</select></label>
    <label>Cube<select value={cube} onChange={e => setCube(e.target.value)}><option value="all">All cubes</option>{[...new Set(category.map(s => s.cube || 'unknown'))].map(id => <option key={id} value={id}>{cubeName(id)}</option>)}</select></label>
    <label>Method<select value={method} onChange={e => setMethod(e.target.value)}><option value="all">All methods</option>{[...new Set(category.map(s => s.method || 'Unspecified'))].map(m => <option key={m}>{m}</option>)}</select></label>
  </div>
  <button className="button" onClick={() => setFiltersOpen(false)}>Show results</button></Sheet>}
  {infoOpen && <Sheet title="Statistics information" onClose={() => setInfoOpen(false)}><div className="solver-info-copy"><p>Times include +2 penalties. DNF attempts are counted separately and excluded from the mean of completed solves.</p><p>Ao5 and Ao12 remove the best and worst attempt before averaging. Two DNFs make that average DNF.</p><p>The chart runs from oldest to newest. Gaps represent DNFs. Use the slider to inspect an attempt.</p><p>Activity counts all attempts by local calendar week. Distribution shows completed times only.</p></div></Sheet>}
  {!filtered.length ? <div className="stats-empty"><h2>{category.length ? 'No matching solves' : 'No solves yet'}</h2><p>{category.length ? 'Try another session, cube or method.' : 'Record a solve to see your progress.'}</p>{category.length ? <button className="button" onClick={() => {setSession('all');setCube('all');setMethod('all');}}>Clear filters</button> : <button className="button" onClick={onTimer}>Open timer</button>}</div> : <>
  <section className="session-stats" aria-label="Solve summary">
    <div><span>Best</span><strong>{time(summary.best)}</strong></div>
    <div><span>Mean</span><strong>{time(summary.mean)}</strong></div>
    <div><span>Median</span><strong>{time(stats.median)}</strong></div>
    <div><span>Best Ao5</span><strong>{time(stats.bestAo5)}</strong></div>
    <div><span>Best Ao12</span><strong>{time(stats.bestAo12)}</strong></div>
    <div><span>DNF</span><strong>{summary.dnf} <small>({Math.round(summary.dnf / summary.count * 100)}%)</small></strong></div>
  </section>
  <StatsCharts solves={chronological} stats={stats}/>
  <div className="comparison-grid">{comparison('cube')}{comparison('method')}</div>
  </>}</div>;
}

import { useState } from 'react';
import { effective, formatTime, type Solve } from '../lib/api';
import type { SolveStatistics } from '../lib/solveStatistics';

type Chart = 'Trend' | 'Distribution' | 'Activity';
const charts: Chart[] = ['Trend', 'Distribution', 'Activity'];
export const displayTime = (ms: number | null) => ms === null ? '—' : Number.isFinite(ms) ? formatTime(ms) : 'DNF';

export default function StatsCharts({ solves, stats }: { solves: Solve[]; stats: SolveStatistics }) {
  const [chart, setChart] = useState<Chart>('Trend');
  return <section className="settings-card stats-charts" aria-label="Solve charts">
    <div className="stats-chart-options" role="group" aria-label="Chart">
      {charts.map(name => <button key={name} aria-pressed={name === chart} onClick={() => setChart(name)}>{name}</button>)}
    </div>
    {chart === 'Trend' && <Trend solves={solves} stats={stats}/>}
    {chart === 'Distribution' && (stats.bins.length ? <Bars label="Completed solves by time" rows={stats.bins}/> : <p>No completed solves.</p>)}
    {chart === 'Activity' && <Bars label="Attempts per week" rows={stats.weeks}/>}
  </section>;
}

function Trend({ solves, stats }: { solves: Solve[]; stats: SolveStatistics }) {
  const [inspected, setInspected] = useState<number | null>(null);
  const index = Math.min(inspected ?? solves.length - 1, solves.length - 1);
  const solve = solves[index];
  const x = (n: number) => 56 + n / Math.max(1, solves.length - 1) * 280;
  const max = stats.max || 1;
  const y = (ms: number) => 148 - ms / max * 122;
  function path(values: (number | null)[]) {
    let connected = false;
    return values.map((value, i) => {
      if (value === null || !Number.isFinite(value)) {
        connected = false;
        return '';
      }
      const point = `${connected ? 'L' : 'M'}${x(i)} ${y(value)}`;
      connected = true;
      return point;
    }).join(' ');
  }
  return <>
    {stats.max === null ? <p>No completed solves.</p> : <>
      <div className="stats-chart-legend"><span>Solves</span>{stats.ao5.some(v => v !== null && Number.isFinite(v)) && <span>Ao5</span>}</div>
      <svg className="progress-chart" viewBox="0 0 350 164" role="img" aria-label="Solve times and rolling average of five from oldest to newest">
        {[0, max / 2, max].map(ms => <g key={ms}><text x="50" y={y(ms)} dominantBaseline="middle" textAnchor="end">{displayTime(ms)}</text><line x1="56" x2="336" y1={y(ms)} y2={y(ms)} stroke="var(--border)"/></g>)}
        <line x1={x(index)} x2={x(index)} y1="26" y2="148" stroke="var(--text-muted)" strokeDasharray="3 4"/>
        <path d={path(stats.times)} fill="none" stroke="var(--text-muted)" strokeWidth="1.25"/>
        {stats.times.map((ms, i) => Number.isFinite(ms) && <circle key={solves[i].id} cx={x(i)} cy={y(ms)} r={i === index ? 4 : 2} fill="var(--text-muted)"/>)}
        <path d={path(stats.ao5)} fill="none" stroke="var(--green)" strokeWidth="2"/>
        {stats.ao5[index] !== null && Number.isFinite(stats.ao5[index]) && <circle cx={x(index)} cy={y(stats.ao5[index]!)} r="3" fill="var(--green)"/>}
      </svg>
    </>}
    <div className="chart-inspector">
      {solves.length > 1 && <input type="range" aria-label="Inspect solve" aria-valuetext={`Solve ${index + 1}, ${displayTime(effective(solve))}`} min={0} max={solves.length - 1} value={index} onChange={event => setInspected(Number(event.target.value))}/>}
      <p aria-live="polite">Solve {index + 1} · {displayTime(effective(solve))} · {new Date(solve.created_at).toLocaleDateString()}{stats.ao5[index] !== null && ` · Ao5 ${displayTime(stats.ao5[index])}`}</p>
    </div>
  </>;
}

function Bars({ label, rows }: { label: string; rows: { label: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map(row => row.count));
  return <><h2>{label}</h2><ul className="stats-chart-bars">{rows.map(row => <li key={row.label}>
    <span>{row.label}</span><span className="stats-bar-track" aria-hidden="true"><i style={{width: `${row.count / max * 100}%`}}/></span><strong>{row.count}</strong>
  </li>)}</ul></>;
}

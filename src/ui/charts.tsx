import { useState } from 'react';
import { BUCKET_MS } from '../ride/engine';
import type { Ride } from '../data/types';
import { clock, dist, unitName, type Units } from './format';

const DAY = 86_400_000;

/** Monday 00:00 local time of the week containing `t`. */
export function weekStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 4, 6, 8, 10].find((m) => m * p >= v) ?? 10) * p;
}

/** Distance per week for the last 12 weeks. */
export function WeeklyChart({ rides, units }: { rides: readonly Ride[]; units: Units }) {
  const thisWeek = weekStart(Date.now());
  const weeks = Array.from({ length: 12 }, (_, i) => {
    // Step from midday, so daylight saving changes cannot shift the week.
    const start = weekStart(thisWeek + DAY / 2 - (11 - i) * 7 * DAY);
    return { start, metres: 0, rides: 0 };
  });
  for (const r of rides) {
    const w = weeks.find((x) => x.start === weekStart(r.startedAt));
    if (w) {
      w.metres += r.distanceM;
      w.rides++;
    }
  }
  const [picked, setPicked] = useState(11);
  const per = units === 'mi' ? 1609.344 : 1000;
  const max = niceMax(Math.max(...weeks.map((w) => w.metres / per)));
  const sel = weeks[picked]!;
  const label = (t: number) =>
    new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return (
    <figure className="chart">
      <figcaption>
        <span>{picked === 11 ? 'This week' : `Week of ${label(sel.start)}`}</span>
        <strong>
          {dist(sel.metres, units)} {unitName(units)}
        </strong>
        <span>
          {sel.rides} {sel.rides === 1 ? 'ride' : 'rides'}
        </span>
      </figcaption>
      <div className="bars">
        <div className="bars-grid" aria-hidden="true">
          <span>{max.toLocaleString()}</span>
          <span>{(max / 2).toLocaleString()}</span>
          <span>0</span>
        </div>
        {weeks.map((w, i) => (
          <button
            key={w.start}
            className="bar"
            aria-pressed={i === picked}
            aria-label={`Week of ${label(w.start)}: ${dist(w.metres, units)} ${unitName(units)}, ${w.rides} rides`}
            onClick={() => setPicked(i)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked(i)}
          >
            <i style={{ height: `${(w.metres / per / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="bars-axis" aria-hidden="true">
        <span>{label(weeks[0]!.start)}</span>
        <span>This week</span>
      </div>
    </figure>
  );
}

const W = 600;
const H = 160;

/** Power over the ride. Long rides are averaged down to about 120 points. */
export function PowerChart({ power, average }: { power: readonly number[]; average: number }) {
  const [at, setAt] = useState<number | null>(null);
  const group = Math.max(1, Math.ceil(power.length / 120));
  const points: number[] = [];
  for (let i = 0; i < power.length; i += group) {
    const part = power.slice(i, i + group);
    points.push(part.reduce((a, b) => a + b, 0) / part.length);
  }
  if (points.length < 2) return null;
  const max = niceMax(Math.max(...points, average));
  const x = (i: number) => (i / (points.length - 1)) * W;
  const y = (v: number) => H - (v / max) * H;
  const line = points.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const move = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    setAt(Math.round(f * (points.length - 1)));
  };
  const total = power.length * BUCKET_MS;
  return (
    <figure className="chart">
      <figcaption>
        <span>{at === null ? 'Power, average' : `At ${clock((at / (points.length - 1)) * total)}`}</span>
        <strong>{Math.round(at === null ? average : points[at]!)} W</strong>
      </figcaption>
      <div className="line-box">
        <div className="bars-grid" aria-hidden="true">
          <span>{max}</span>
          <span>{max / 2}</span>
          <span>0</span>
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Power over the ride. Average ${Math.round(average)} watts, highest ${Math.round(Math.max(...points))} watts.`}
          onPointerDown={move}
          onPointerMove={move}
          onPointerLeave={() => setAt(null)}
        >
          <path className="area" d={`${line}L${W} ${H}L0 ${H}Z`} />
          <path className="avg" d={`M0 ${y(average)}H${W}`} />
          <path className="line" d={line} />
          {at !== null && (
            <>
              <path className="cross" d={`M${x(at)} 0V${H}`} />
              <path className="spot-ring" d={`M${x(at)} ${y(points[at]!)}h.01`} />
              <path className="spot" d={`M${x(at)} ${y(points[at]!)}h.01`} />
            </>
          )}
        </svg>
      </div>
      <div className="bars-axis" aria-hidden="true">
        <span>0:00</span>
        <span>{clock(total)}</span>
      </div>
    </figure>
  );
}

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { closeSheet } from '../app';
import { routeShape, splitAt, type Point } from '../routes/geometry';
import { METRES_PER_MILE, type TripRoute } from '../routes/types';
import { Icon } from './icons';
import { Messages } from './Messages';

export { Icon, Shield } from './icons';

/** Progress along a strip of asphalt. Gaps mark the stops. */
export function RoadBar({ route, lapM }: { route: TripRoute; lapM: number }) {
  const { stops } = routeShape(route);
  const length = route.miles * METRES_PER_MILE;
  const pct = Math.min(100, (lapM / length) * 100);
  return (
    <div
      className="road"
      role="progressbar"
      aria-label={`${route.name} progress`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.floor(pct)}
    >
      {pct > 0 && <div className="road-done" style={{ width: `${pct}%` }} />}
      {stops.slice(1, -1).map((s, i) => (
        <i key={i} style={{ left: `${(s.metres / length) * 100}%` }} />
      ))}
    </div>
  );
}

const path = (points: readonly Point[]) =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('');
/** A zero-length round-capped line draws a dot whose size ignores the map's scale. */
const dot = ([x, y]: Point) => `M${x.toFixed(2)} ${y.toFixed(2)}h.01`;

export function RouteMap({ route, lapM, large }: { route: TripRoute; lapM: number; large?: boolean }) {
  const shape = routeShape(route);
  const miles = lapM / METRES_PER_MILE;
  const { done, here } = splitAt(shape, miles);
  const pad = large ? 7 : 13;
  // Very flat or very narrow routes still get a box with some depth.
  const w = Math.max(shape.width, 26);
  const h = Math.max(shape.height, 26);
  const x = (shape.width - w) / 2 - pad;
  const y = (shape.height - h) / 2 - pad;
  return (
    <svg
      className={large ? 'map map-large' : 'map'}
      viewBox={`${x} ${y} ${w + pad * 2} ${h + pad * 2}`}
      aria-hidden="true"
    >
      <path className="map-road" d={path(shape.line.map((l) => l.point))} />
      {large && <path className="map-centre" d={path(shape.line.map((l) => l.point))} />}
      {miles > 0 && <path className="map-done" d={path(done)} />}
      {large && shape.stops.map((s, i) => <path key={i} className="map-stop" d={dot(s.point)} />)}
      <path className="map-here-ring" d={dot(here)} />
      <path className="map-here" d={dot(here)} />
    </svg>
  );
}

export function Sheet({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        closeSheet();
      }}
      onClick={(e) => e.target === ref.current && closeSheet()}
    >
      <div className="sheet-body">
        <header className="sheet-head">
          <h2>{title}</h2>
          {action}
          <button className="icon-btn" onClick={closeSheet} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        <div className="sheet-scroll">{children}</div>
      </div>
      <Messages inSheet />
    </dialog>
  );
}

/** Asks for a second tap within a few seconds instead of opening a dialog. */
export function ConfirmButton({
  children,
  confirm,
  onConfirm,
  className = 'btn',
}: {
  children: ReactNode;
  confirm: string;
  onConfirm: () => void;
  className?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(id);
  }, [armed]);
  return (
    <button
      type="button"
      className={`${className}${armed ? ' armed' : ''}`}
      onClick={() => {
        if (armed) onConfirm();
        setArmed(!armed);
      }}
    >
      {armed ? confirm : children}
    </button>
  );
}

export function Stepper({
  label,
  hint,
  value,
  step,
  min,
  max,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  step: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const move = (by: number) => onChange(Math.min(max, Math.max(min, value + by)));
  return (
    <div className="stepper">
      <div className="stepper-text">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <button type="button" onClick={() => move(-step)} disabled={value <= min} aria-label={`Lower ${label}`}>
        <Icon name="minus" />
      </button>
      <output>{value}%</output>
      <button type="button" onClick={() => move(step)} disabled={value >= max} aria-label={`Raise ${label}`}>
        <Icon name="plus" />
      </button>
    </div>
  );
}

/** Time, distance and power side by side, each with a smaller companion figure. */
export function Figures({ items }: { items: Array<{ label: string; value: string; sub?: string }> }) {
  return (
    <div className="dash">
      {items.map((f) => (
        <div key={f.label}>
          <span>{f.label}</span>
          <strong>{f.value}</strong>
          {f.sub && <small>{f.sub}</small>}
        </div>
      ))}
    </div>
  );
}

export function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>
        {value}
        {unit && <small> {unit}</small>}
      </strong>
    </div>
  );
}

import { useState, type KeyboardEvent } from 'react';
import { openSheet, reorderRoutes, setSettings, useApp } from '../app';
import type { TripRoute } from '../routes/types';
import { Icon, RoadBar, RouteMap, Shield } from './bits';
import { dist, length, toGo } from './format';
import { useProgress } from './hooks';
import { useReorder } from './reorder';
import { getScene, sceneOf } from './scenes';

/** Wide cards or a grid of small tiles. One choice for every list of routes. */
export function ViewToggle() {
  const view = useApp((s) => s.settings.routeView);
  return (
    <div className="view-toggle" role="group" aria-label="Show routes as">
      {(['cards', 'grid'] as const).map((v) => (
        <button key={v} aria-pressed={view === v} aria-label={v === 'cards' ? 'Cards' : 'Grid'} onClick={() => setSettings({ routeView: v })}>
          <Icon name={v} size={22} />
        </button>
      ))}
    </div>
  );
}

/** The rider's selected routes, in their own order. Needs at least one. */
export function ActiveRoutes({ routes }: { routes: TripRoute[] }) {
  const view = useApp((s) => s.settings.routeView);
  const list = useReorder<HTMLOListElement>(reorderRoutes);
  const [said, setSaid] = useState('');

  const nudge = (e: KeyboardEvent, i: number) => {
    const by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const to = i + by;
    if (to < 0 || to >= routes.length) return;
    const ids = routes.map((r) => r.id);
    const [id] = ids.splice(i, 1);
    ids.splice(to, 0, id!);
    reorderRoutes(ids);
    setSaid(`${routes[i]!.name}, now ${to + 1} of ${routes.length}`);
    // Moving an element drops its focus.
    setTimeout(() => list.current?.querySelector<HTMLElement>(`[data-id="${id}"] .grip`)?.focus());
  };
  return (
    <>
      <ol ref={list} className={view === 'grid' ? 'tiles' : 'cards'}>
        {routes.map((r, i) => (
          <li key={r.id} data-id={r.id} style={{ background: getScene(sceneOf(r)).card }}>
            {view === 'grid' ? <Tile route={r} /> : <Card route={r} />}
            {routes.length > 1 && (
              <button
                className="grip"
                aria-label={`Move ${r.name}, ${i + 1} of ${routes.length}. Drag, or use the arrow keys.`}
                onKeyDown={(e) => nudge(e, i)}
              >
                <Icon name="grip" size={20} />
              </button>
            )}
          </li>
        ))}
      </ol>
      <p className="sr" role="status">
        {said}
      </p>
    </>
  );
}

function Card({ route }: { route: TripRoute }) {
  const p = useProgress(route);
  const units = useApp((s) => s.settings.units);
  return (
    <button className="route-card" onClick={() => openSheet({ kind: 'route', id: route.id })}>
      <RouteMap route={route} lapM={p.lapM} />
      <span className="route-text">
        <span className="route-title">
          <strong>{route.name}</strong>
          {p.laps > 0 && <Shield count={p.laps} size={34} />}
        </span>
        <RoadBar route={route} lapM={p.lapM} />
        <span className="route-line">
          <span>
            <b>{dist(p.lapM, units)}</b> of {length(route.miles, units)} {units}
          </span>
          {p.next && (
            <span>
              {p.next.name} in <b>{toGo(p.next.toGoM, units)}</b>
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

function Tile({ route }: { route: TripRoute }) {
  const p = useProgress(route);
  const units = useApp((s) => s.settings.units);
  const pct = Math.floor((p.lapM / p.lengthM) * 100);
  return (
    <button className="tile" onClick={() => openSheet({ kind: 'route', id: route.id })}>
      <RouteMap route={route} lapM={p.lapM} />
      {p.laps > 0 && <Shield count={p.laps} size={32} />}
      <strong>{route.name}</strong>
      <span className="tile-bar">
        {p.lapM > 0 && <i style={{ width: `${(p.lapM / p.lengthM) * 100}%` }} />}
      </span>
      <span className="tile-line">
        <b>{pct}%</b> {toGo(p.lengthM - p.lapM, units)} {units} left
      </span>
    </button>
  );
}

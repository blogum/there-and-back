import { addRoute, currentProfile, openSheet, toggleRoute, useApp } from '../app';
import { CATALOG, CATEGORY_NAMES } from '../routes/catalog';
import type { RouteCategory, TripRoute } from '../routes/types';
import { Icon, RouteMap, Shield } from './bits';
import { length } from './format';
import { useActiveRoutes, useProgress } from './hooks';
import { ActiveRoutes, ViewToggle } from './ActiveRoutes';
import { getScene, sceneOf } from './scenes';

const ORDER: RouteCategory[] = ['custom', 'fiction', 'history', 'globe'];

export function RoutesScreen() {
  const active = useActiveRoutes();
  const custom = useApp((s) => s.customRoutes);
  const all = [...custom, ...CATALOG];
  const grid = useApp((s) => s.settings.routeView === 'grid');
  return (
    <div className="page">
      <div className="page-head">
        <h1>Routes</h1>
        <span className="grow" />
        <ViewToggle />
        <button className="btn btn-small" onClick={() => openSheet({ kind: 'route-edit', id: null })}>
          <Icon name="plus" size={20} /> New route
        </button>
      </div>
      {active.length > 0 ? (
        <section>
          <h2>On the go</h2>
          {active.length > 1 && (
            <p className="hint">Drag to reorder. The first route sets the scenery on your ride.</p>
          )}
          <ActiveRoutes routes={active} />
        </section>
      ) : (
        <p className="lead">Pick as many as you like. Every mile you ride counts on all of them.</p>
      )}
      {ORDER.map((category) => {
        const routes = all.filter((r) => r.category === category);
        if (routes.length === 0) return null;
        return (
          <section key={category}>
            <h2>{CATEGORY_NAMES[category]}</h2>
            <div className={grid ? 'tiles' : 'cards'}>
              {routes.map((r) => (grid ? <LibraryTile key={r.id} route={r} /> : <LibraryRoute key={r.id} route={r} />))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function LibraryRoute({ route }: { route: TripRoute }) {
  const p = useProgress(route);
  const units = useApp((s) => s.settings.units);
  const on = useApp((s) => currentProfile(s)!.activeRoutes.includes(route.id));
  return (
    <div className="panel library">
      <button className="library-open" onClick={() => openSheet({ kind: 'route', id: route.id })}>
        <span className="thumb" style={{ background: getScene(sceneOf(route)).card }}>
          <RouteMap route={route} lapM={p.lapM} />
        </span>
        <span className="route-text">
          <span className="route-title">
            <strong>{route.name}</strong>
            {p.laps > 0 && <Shield count={p.laps} size={30} />}
          </span>
          <span className="library-miles">
            {length(route.miles, units)} {units}
          </span>
          {route.blurb && <span className="library-blurb">{route.blurb}</span>}
        </span>
      </button>
      <ToggleRoute id={route.id} name={route.name} on={on} />
    </div>
  );
}

function LibraryTile({ route }: { route: TripRoute }) {
  const p = useProgress(route);
  const units = useApp((s) => s.settings.units);
  const on = useApp((s) => currentProfile(s)!.activeRoutes.includes(route.id));
  return (
    <div className="tile-box" style={{ background: getScene(sceneOf(route)).card }}>
      <button className="tile" onClick={() => openSheet({ kind: 'route', id: route.id })}>
        <RouteMap route={route} lapM={p.lapM} />
        {p.laps > 0 && <Shield count={p.laps} size={32} />}
        <strong>{route.name}</strong>
        <span className="tile-line">
          {length(route.miles, units)} {units}
        </span>
      </button>
      <ToggleRoute id={route.id} name={route.name} on={on} />
    </div>
  );
}

export function ToggleRoute({ id, name, on, wide }: { id: string; name: string; on: boolean; wide?: boolean }) {
  return (
    <button
      className={`toggle${wide ? ' toggle-wide' : ''}`}
      aria-pressed={on}
      aria-label={`Ride ${name}`}
      onClick={() => (on ? toggleRoute(id) : addRoute(id))}
    >
      <Icon name={on ? 'check' : 'plus'} />
      {wide && (on ? 'Collecting your miles' : 'Ride this route')}
    </button>
  );
}

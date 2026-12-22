import { useState } from 'react';
import {
  closeSheet,
  currentProfile,
  findRoute,
  removeRoute,
  replaceSheet,
  ridesOf,
  saveRoute,
  startRoute,
  useApp,
} from '../app';
import { routeShape } from '../routes/geometry';
import { routeProgress } from '../routes/progress';
import { METRES_PER_MILE, type TripRoute } from '../routes/types';
import { ConfirmButton, Icon, RoadBar, RouteMap, Sheet, Shield } from './bits';
import { day, dist, length, perUnit, times, toGo, unitName } from './format';
import { useProgress } from './hooks';
import { ToggleRoute } from './RoutesScreen';
import { getScene, SCENE_CHOICES, sceneOf } from './scenes';

export function RouteSheet({ id }: { id: string }) {
  const route = useApp((s) => findRoute(s, id));
  return route ? <RouteDetail route={route} /> : null;
}

function RouteDetail({ route }: { route: TripRoute }) {
  const p = useProgress(route);
  const units = useApp((s) => s.settings.units);
  const on = useApp((s) => currentProfile(s)!.activeRoutes.includes(route.id));
  const riding = useApp((s) => s.live !== null);
  const all = useAllRides(route);
  const { stops } = routeShape(route);
  const custom = route.category === 'custom';
  return (
    <Sheet
      title={route.name}
      action={
        custom && (
          <button
            className="icon-btn"
            aria-label="Edit route"
            onClick={() => replaceSheet({ kind: 'route-edit', id: route.id })}
          >
            <Icon name="edit" />
          </button>
        )
      }
    >
      <div className="poster" style={{ background: getScene(sceneOf(route)).card }}>
        <RouteMap route={route} lapM={p.lapM} large />
      </div>
      <div className="detail-now">
        <div>
          <strong>
            {dist(p.lapM, units)} <small>of {length(route.miles, units)} {unitName(units)}</small>
          </strong>
          <span>
            {p.totalM === 0
              ? `Starts at ${stops[0]!.name}`
              : p.next
                ? `Past ${p.lastStop}. ${p.next.name} in ${toGo(p.next.toGoM, units)} ${units}.`
                : p.lastStop}
          </span>
        </div>
        {p.laps > 0 && <Shield count={p.laps} size={60} />}
      </div>
      <RoadBar route={route} lapM={p.lapM} />
      <ToggleRoute id={route.id} name={route.name} on={on} wide />
      {route.blurb && <p>{route.blurb}</p>}

      <ol className="stops">
        {stops.map((s, i) => {
          const passed = p.totalM > 0 && s.metres <= p.lapM + 1e-3;
          return (
            <li key={i} className={passed ? 'passed' : s.name === p.next?.name && !passed ? 'next' : ''}>
              <span>{s.name}</span>
              <small>{length(s.miles, units)}</small>
            </li>
          );
        })}
      </ol>

      {p.finishedAt.length > 0 && (
        <section>
          <h3>Completed {times(p.laps)}</h3>
          <p>{p.finishedAt.map(day).join(' · ')}</p>
        </section>
      )}
      {route.source && (
        <section>
          <h3>About the distance</h3>
          <p>{route.source}</p>
        </section>
      )}
      {!riding && on && all.totalM > p.totalM + 1 && (
        <ConfirmButton
          className="btn"
          confirm={`Tap again to move to ${dist(all.lapM, units)} ${units}${all.laps > 0 ? `, done ${times(all.laps)}` : ''}`}
          onConfirm={() => startRoute(route.id, 'previous')}
        >
          Include my previous rides
        </ConfirmButton>
      )}
      {!riding && (p.totalM > 0 || custom) && (
        <div className="controls">
          {p.totalM > 0 && (
            <ConfirmButton
              className="btn btn-quiet"
              confirm="Tap again to clear progress and badge"
              onConfirm={() => startRoute(route.id, 'zero')}
            >
              Restart from zero
            </ConfirmButton>
          )}
          {custom && (
            <ConfirmButton
              className="btn btn-quiet"
              confirm="Tap again to delete for everyone"
              onConfirm={() => {
                void removeRoute(route.id);
                closeSheet();
              }}
            >
              <Icon name="trash" /> Delete route
            </ConfirmButton>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** Where the route would stand if every ride so far counted, this one included. */
function useAllRides(route: TripRoute) {
  const rides = useApp((s) => ridesOf(s, s.profileId));
  const live = useApp((s) => s.live?.distanceM ?? 0);
  return routeProgress(route, rides, { includedAt: Infinity }, live);
}

/** Asked when adding a route, if the rider has rides that could count. */
export function RouteStartSheet({ id }: { id: string }) {
  const route = useApp((s) => findRoute(s, id));
  return route ? <RouteStart route={route} /> : null;
}

function RouteStart({ route }: { route: TripRoute }) {
  const now = useProgress(route);
  const all = useAllRides(route);
  const units = useApp((s) => s.settings.units);
  const stand = (p: typeof now) =>
    `${p.laps > 0 ? `Completed ${times(p.laps)}, then ` : ''}${dist(p.lapM, units)} of ${length(route.miles, units)} ${units}${
      p.lapM > 0 ? `, past ${p.lastStop}` : ''
    }`;
  const pick = (from: 'zero' | 'previous' | 'as-is') => {
    startRoute(route.id, from);
    closeSheet();
  };
  const carryOn = now.totalM > 0;
  return (
    <Sheet title={route.name}>
      <h3>Where do you want to start?</h3>
      <div className="starts">
        {carryOn && (
          <button className="start" onClick={() => pick('as-is')}>
            <strong>Where I left off</strong>
            <span>{stand(now)}</span>
          </button>
        )}
        <button className="start" onClick={() => pick('zero')}>
          <strong>From 0</strong>
          <span>Only rides from now on count.</span>
        </button>
        {all.totalM > now.totalM + 1 && (
          <button className="start" onClick={() => pick('previous')}>
            <strong>Include my previous rides</strong>
            <span>{stand(all)}</span>
          </button>
        )}
      </div>
    </Sheet>
  );
}

interface Draft {
  key: number;
  name: string;
  at: string;
}

const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));

export function RouteEditor({ id }: { id: string | null }) {
  const old = useApp((s) => s.customRoutes.find((r) => r.id === id));
  const units = useApp((s) => s.settings.units);
  const hasRides = useApp((s) => ridesOf(s, s.profileId).length > 0);
  const ridden = useApp((s) => id !== null && s.rides.some((r) => (r.credits[id] ?? 0) > 0));
  const toMiles = perUnit(units) / METRES_PER_MILE;
  const show = (mi: number) => String(+(mi / toMiles).toFixed(2));

  const [name, setName] = useState(old?.name ?? '');
  const [total, setTotal] = useState(old ? show(old.miles) : '');
  const [from, setFrom] = useState(old?.waypoints[0]!.name ?? '');
  const [to, setTo] = useState(old?.waypoints.at(-1)!.name ?? '');
  const [stops, setStops] = useState<Draft[]>(
    () =>
      old?.waypoints
        .slice(1, -1)
        .map((w, i) => ({ key: i, name: w.name, at: w.mi === undefined ? '' : show(w.mi) })) ?? [],
  );
  const [scene, setScene] = useState<string>(() => sceneOf(old));
  const [tried, setTried] = useState(false);

  const distance = num(total);
  const filled = stops.filter((s) => s.name.trim() || s.at.trim());
  let error = '';
  if (!name.trim()) error = 'Give the route a name.';
  else if (!(distance > 0)) error = 'Enter a distance above zero.';
  else if (distance * toMiles > 1e7) error = 'That distance is too long.';
  else if (filled.some((s) => !s.name.trim())) error = 'Give every stop a name.';
  else if (filled.some((s) => !(num(s.at) > 0 && num(s.at) < distance)))
    error = `Every stop needs a distance between 0 and ${distance}.`;

  const save = async () => {
    setTried(true);
    if (error) return;
    const routeId = old?.id ?? `custom-${crypto.randomUUID()}`;
    const ok = await saveRoute({
      id: routeId,
      name: name.trim(),
      category: 'custom',
      miles: distance * toMiles,
      blurb: '',
      source: '',
      scene,
      waypoints: [
        { name: from.trim() || 'Start', mi: 0 },
        ...filled
          .map((s) => ({ name: s.name.trim(), mi: num(s.at) * toMiles }))
          .sort((a, b) => a.mi - b.mi),
        { name: to.trim() || 'Finish', mi: distance * toMiles },
      ],
    });
    if (!ok) return;
    if (!old && hasRides) replaceSheet({ kind: 'route-start', id: routeId });
    else closeSheet();
  };
  const edit = (key: number, patch: Partial<Draft>) =>
    setStops(stops.map((s) => (s.key === key ? { ...s, ...patch } : s)));

  return (
    <Sheet title={old ? 'Edit route' : 'Create a route'}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label>
          Name
          <input
            value={name}
            maxLength={60}
            placeholder="Home to Grandma's"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Total distance in {unitName(units)}
          <input value={total} inputMode="decimal" onChange={(e) => setTotal(e.target.value)} />
        </label>
        {ridden && old && Math.abs(distance * toMiles - old.miles) > 0.01 && (
          <p className="hint">Changing the distance recalculates progress and badges on this route.</p>
        )}
        <div className="pair">
          <label>
            Starts at
            <input value={from} maxLength={60} placeholder="Start" onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            Ends at
            <input value={to} maxLength={60} placeholder="Finish" onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        <fieldset className="stop-edit">
          <legend>Stops along the way (optional)</legend>
          {stops.map((s) => (
            <div key={s.key}>
              <input
                aria-label="Stop name"
                placeholder="Stop name"
                value={s.name}
                maxLength={60}
                onChange={(e) => edit(s.key, { name: e.target.value })}
              />
              <input
                aria-label={`Distance from the start in ${unitName(units)}`}
                placeholder={units === 'mi' ? 'Mile' : 'Km'}
                inputMode="decimal"
                value={s.at}
                onChange={(e) => edit(s.key, { at: e.target.value })}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label="Remove stop"
                onClick={() => setStops(stops.filter((x) => x.key !== s.key))}
              >
                <Icon name="close" />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() =>
              setStops([...stops, { key: Math.max(-1, ...stops.map((s) => s.key)) + 1, name: '', at: '' }])
            }
          >
            <Icon name="plus" /> Add a stop
          </button>
        </fieldset>
        <fieldset className="scenery">
          <legend>Scenery</legend>
          {SCENE_CHOICES.map((c) => (
            <label key={c.id}>
              <input type="radio" name="scene" checked={scene === c.id} onChange={() => setScene(c.id)} />
              <span style={{ background: getScene(c.id).preview }}>{c.label}</span>
            </label>
          ))}
        </fieldset>
        {tried && error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-main">{old ? 'Save route' : 'Create and start riding it'}</button>
      </form>
    </Sheet>
  );
}


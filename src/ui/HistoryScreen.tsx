import { useState } from 'react';
import { openSheet, ridesOf, useApp } from '../app';
import type { Ride } from '../data/types';
import { Figures, Icon } from './bits';
import { WeeklyChart, weekStart } from './charts';
import { day, dist, duration, timeOfDay, unitName } from './format';
import { useActiveRoutes } from './hooks';
import { SceneView } from './Scene';
import { sceneOf } from './scenes';

const sum = (rides: readonly Ride[], f: (r: Ride) => number) => rides.reduce((s, r) => s + f(r), 0);
const metres = (rides: readonly Ride[]) => sum(rides, (r) => r.distanceM);
const count = (rides: readonly Ride[]) => `${rides.length} ${rides.length === 1 ? 'ride' : 'rides'}`;
const PAGE = 20;

export function HistoryScreen() {
  const rides = useApp((s) => ridesOf(s, s.profileId));
  const units = useApp((s) => s.settings.units);
  const lead = useActiveRoutes()[0];
  const [shown, setShown] = useState(PAGE);

  const add = (
    <button className="btn btn-small" onClick={() => openSheet({ kind: 'add-ride' })}>
      <Icon name="plus" size={20} /> Add a ride
    </button>
  );
  if (rides.length === 0) {
    return (
      <div className="page">
        <div className="page-head">
          <h1>Progress</h1>
          {add}
        </div>
        <p className="lead">Your rides and totals show up here after your first ride.</p>
      </div>
    );
  }

  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const week = weekStart(now.getTime());
  const inMonth = rides.filter((r) => r.startedAt >= month);
  const inWeek = rides.filter((r) => r.startedAt >= week);
  const best = (f: (r: Ride) => number) => rides.reduce((a, b) => (f(b) > f(a) ? b : a));
  const far = best((r) => r.distanceM);
  const long = best((r) => r.movingMs);
  const strong = best((r) => (r.movingMs >= 600_000 ? r.averageW : 0));

  return (
    <div className="page">
      <div className="page-head">
        <h1>Progress</h1>
        {add}
      </div>
      <section className="ride-card totals">
        <SceneView id={sceneOf(lead)} />
        <Figures
          items={[
            {
              label: `Total ${unitName(units)}`,
              value: dist(metres(rides), units),
              sub: `${count(rides)}, ${duration(sum(rides, (r) => r.movingMs)).replaceAll(' ', '\u00a0')}`,
            },
            { label: 'This month', value: dist(metres(inMonth), units), sub: count(inMonth) },
            { label: 'This week', value: dist(metres(inWeek), units), sub: count(inWeek) },
          ]}
        />
      </section>
      <div className="split">
        <section>
          <h2>Distance by week</h2>
          <div className="panel">
            <WeeklyChart rides={rides} units={units} />
          </div>
        </section>
        <section>
          <h2>Personal bests</h2>
          <div className="panel list">
            <Best label="Farthest ride" value={`${dist(far.distanceM, units)} ${units}`} ride={far} />
            <Best label="Longest ride" value={duration(long.movingMs)} ride={long} />
            {strong.movingMs >= 600_000 && strong.averageW > 0 && (
              <Best label="Best average over 10 min" value={`${Math.round(strong.averageW)} W`} ride={strong} />
            )}
          </div>
        </section>
      </div>
      <section>
        <h2>Rides</h2>
        <div className="panel list">
          {rides.slice(0, shown).map((r) => (
            <button key={r.id} className="row" onClick={() => openSheet({ kind: 'ride', id: r.id })}>
              <span className="row-main">
                <strong>{day(r.startedAt)}</strong>
                <small>
                  {timeOfDay(r.startedAt)}
                  {r.source === 'manual' && ', added by hand'}
                </small>
              </span>
              <span>{duration(r.movingMs)}</span>
              <span>{r.averageW > 0 ? `${Math.round(r.averageW)} W` : ''}</span>
              <b>
                {dist(r.distanceM, units)} {units}
              </b>
            </button>
          ))}
        </div>
        {rides.length > shown && (
          <button className="btn btn-quiet" onClick={() => setShown(shown + PAGE)}>
            Show older rides
          </button>
        )}
      </section>
    </div>
  );
}

function Best({ label, value, ride }: { label: string; value: string; ride: Ride }) {
  return (
    <button className="row" onClick={() => openSheet({ kind: 'ride', id: ride.id })}>
      <span className="row-main">
        <strong>{label}</strong>
        <small>{day(ride.startedAt)}</small>
      </span>
      <b>{value}</b>
    </button>
  );
}

import { useState } from 'react';
import {
  addRide,
  closeSheet,
  currentProfile,
  findRoute,
  getState,
  removeRide,
  routeStart,
  useApp,
} from '../app';
import type { Ride } from '../data/types';
import { creditOf, type RouteEvent } from '../routes/progress';
import { ConfirmButton, Figures, Icon, Sheet, Shield } from './bits';
import { PowerChart } from './charts';
import { clock, day, dist, perUnit, speed, speedUnit, timeOfDay, unitName } from './format';

function RideStats({ ride }: { ride: Ride }) {
  const units = useApp((s) => s.settings.units);
  const kmh = ride.movingMs > 0 ? ride.distanceM / 1000 / (ride.movingMs / 3_600_000) : 0;
  return (
    <>
      <Figures
        items={[
          {
            label: 'Time',
            value: clock(ride.movingMs),
            sub: ride.averageRpm > 0 ? `${Math.round(ride.averageRpm)} rpm` : undefined,
          },
          {
            label: units === 'mi' ? 'Miles' : 'Kilometers',
            value: dist(ride.distanceM, units, 2),
            sub: `${speed(kmh, units)} ${speedUnit(units)}`,
          },
          {
            label: ride.powerEstimated ? 'Avg watts, est.' : 'Avg watts',
            value: ride.averageW > 0 ? String(Math.round(ride.averageW)) : '–',
            sub: ride.peakW > 0 ? `${Math.round(ride.peakW)} best` : undefined,
          },
        ]}
      />
      {ride.power.length > 1 && (
        <div className="panel">
          <PowerChart power={ride.power} average={ride.averageW} />
        </div>
      )}
    </>
  );
}

const DeleteRide = ({ id }: { id: string }) => (
  <ConfirmButton
    className="btn btn-quiet"
    confirm="Tap again to delete. Your routes move back too."
    onConfirm={() => {
      void removeRide(id);
      closeSheet();
    }}
  >
    <Icon name="trash" /> Delete ride
  </ConfirmButton>
);

export function RideSheet({ id }: { id: string }) {
  const ride = useApp((s) => s.rides.find((r) => r.id === id));
  const credited = useApp((s) => s);
  if (!ride) return null;
  const p = currentProfile(credited);
  // Rides also count on routes that were added later with previous rides included.
  const routes = Object.keys({ ...ride.credits, ...p?.included })
    .filter((r) => ride.credits[r] || creditOf(r, ride, routeStart(p, r)) > 0)
    .map((r) => findRoute(credited, r)?.name)
    .filter((n) => n !== undefined);
  return (
    <Sheet title={`${day(ride.startedAt)}, ${timeOfDay(ride.startedAt)}`}>
      <RideStats ride={ride} />
      {routes.length > 0 && (
        <section>
          <h3>Counted towards</h3>
          <p>{routes.join(' · ')}</p>
        </section>
      )}
      <DeleteRide id={ride.id} />
    </Sheet>
  );
}

export function SummarySheet({ ride, demo, events }: { ride: Ride; demo: boolean; events: RouteEvent[] }) {
  const finishes = events.filter((e) => e.kind === 'finish');
  const passed = events.filter((e) => e.kind === 'stop');
  return (
    <Sheet title={demo ? 'Demo finished' : 'Ride saved'}>
      {finishes.map((f, i) => (
        <div key={i} className="arrival">
          <Shield count={f.laps} size={72} />
          <div>
            <strong>You reached {f.name}</strong>
            <span>
              {f.routeName}, completed {f.laps === 1 ? 'for the first time' : `${f.laps} times`}
            </span>
          </div>
        </div>
      ))}
      <RideStats ride={ride} />
      {passed.length > 0 && (
        <section>
          <h3>You passed</h3>
          <ul className="passed-list">
            {passed.slice(-12).map((e, i) => (
              <li key={i}>
                <strong>{e.name}</strong> <span>{e.routeName}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {demo && <p className="hint">Demo rides are not saved, so your routes are where you left them.</p>}
      <button className="btn btn-main" onClick={closeSheet}>
        Done
      </button>
      {!demo && <DeleteRide id={ride.id} />}
    </Sheet>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
function localInput(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AddRideSheet() {
  const units = useApp((s) => s.settings.units);
  const active = useApp((s) => currentProfile(s)!.activeRoutes);
  const [edited, setEdited] = useState<string | null>(null);
  const [minutes, setMinutes] = useState('');
  const [distance, setDistance] = useState('');
  const [watts, setWatts] = useState('');
  const [tried, setTried] = useState(false);
  const min = Number(minutes);
  const far = Number(distance.replace(',', '.'));
  const w = Number(watts || 0);
  // Until it is changed, assume the ride has only just ended.
  const when = edited ?? localInput(Date.now() - (min > 0 && min <= 1440 ? min : 30) * 60_000);
  const startedAt = new Date(when).getTime();
  let error = '';
  if (!(startedAt <= Date.now())) error = 'Pick a date and time in the past.';
  else if (!(min > 0 && min <= 1440)) error = 'Enter the minutes, up to 1440.';
  else if (startedAt + min * 60_000 > Date.now()) error = 'That ride would end in the future. Check the start time.';
  else if (!(far > 0 && far <= 1000)) error = `Enter the ${unitName(units)}, up to 1,000.`;
  else if (!(w >= 0 && w <= 2000)) error = 'Watts should be between 0 and 2,000.';

  const save = async () => {
    setTried(true);
    const { profileId } = getState();
    if (error || !profileId) return;
    const distanceM = far * perUnit(units);
    const ok = await addRide({
      id: crypto.randomUUID(),
      profileId,
      startedAt,
      endedAt: startedAt + min * 60_000,
      movingMs: min * 60_000,
      distanceM,
      averageW: w,
      peakW: 0,
      averageRpm: 0,
      source: 'manual',
      powerEstimated: false,
      credits: Object.fromEntries(active.map((id) => [id, distanceM])),
      power: [],
    });
    if (ok) closeSheet();
  };
  return (
    <Sheet title="Add a ride">
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label>
          Started
          <input type="datetime-local" value={when} onChange={(e) => setEdited(e.target.value)} />
        </label>
        <div className="pair">
          <label>
            Minutes
            <input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </label>
          <label>
            {units === 'mi' ? 'Miles' : 'Kilometers'}
            <input inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value)} />
          </label>
        </div>
        <label>
          Average watts (optional)
          <input inputMode="numeric" value={watts} onChange={(e) => setWatts(e.target.value)} />
        </label>
        <p className="hint">
          {active.length > 0
            ? `Counts towards your ${active.length === 1 ? 'selected route' : `${active.length} selected routes`}.`
            : 'You have no routes selected, so this only counts towards your totals.'}
        </p>
        {tried && error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-main">Add ride</button>
      </form>
    </Sheet>
  );
}

import { useState } from 'react';
import {
  connectBike,
  currentProfile,
  discardInterrupted,
  finishRide,
  goTo,
  resumeInterrupted,
  saveInterrupted,
  setLoad,
  startRide,
  togglePause,
  useApp,
} from '../app';
import { bluetoothAvailable } from '../ble/connection';
import type { TripRoute } from '../routes/types';
import { ActiveRoutes, ViewToggle } from './ActiveRoutes';
import { ConfirmButton, Figures, Icon, Stepper } from './bits';
import { clock, dist, speed, speedUnit, unitName } from './format';
import { useActiveRoutes, useProgress } from './hooks';
import { SceneView } from './Scene';
import { sceneOf } from './scenes';

export function RideScreen() {
  const live = useApp((s) => s.live !== null);
  return (
    <div className={live ? 'ride ride-live' : 'ride'}>
      <div className="ride-main">
        <Dashboard />
        {live ? <LiveControls /> : <IdleControls />}
      </div>
      <YourRoutes />
    </div>
  );
}

function Dashboard() {
  const live = useApp((s) => s.live);
  const sample = useApp((s) => s.sample);
  const units = useApp((s) => s.settings.units);
  const load = useApp((s) => currentProfile(s)!.loadPct);
  const lead = useActiveRoutes()[0];
  const watts = live ? live.watts : (sample?.powerW ?? 0);
  const kmh = live ? live.kmh : (sample?.speedKmh ?? 0);
  const rpm = live ? live.rpm : (sample?.cadence ?? 0);
  const estimated = useApp((s) => s.wattsEstimated && (s.live?.demo || s.bike.status !== 'off'));
  return (
    <>
      <section className={`ride-card${live && live.status !== 'riding' ? ' ride-still' : ''}`}>
        <SceneView id={sceneOf(lead)} moving={live?.status === 'riding'}>
          <RideNote lead={lead} />
        </SceneView>
        <Figures
          items={[
            { label: 'Time', value: clock(live?.movingMs ?? 0), sub: `${Math.round(rpm)} rpm` },
            {
              label: units === 'mi' ? 'Miles' : 'Kilometers',
              value: dist(live?.distanceM ?? 0, units, 2),
              sub: `${speed(kmh, units)} ${speedUnit(units)}`,
            },
            {
              label: estimated ? 'Watts, est.' : 'Watts',
              value: String(Math.round(watts)),
              sub: `${Math.round(live?.averageW ?? 0)} average`,
            },
          ]}
        />
      </section>
      {estimated && (
        <Stepper
          label="Resistance"
          hint="Match your knob. Used to estimate watts."
          value={load}
          step={5}
          min={0}
          max={100}
          onChange={setLoad}
        />
      )}
    </>
  );
}

/** Sits on the sky: what the ride needs from you, or else where you are on the first route. */
function RideNote({ lead }: { lead: TripRoute | undefined }) {
  const status = useApp((s) => s.live?.status);
  const started = useApp((s) => (s.live?.movingMs ?? 0) > 0);
  const demo = useApp((s) => s.live?.demo ?? false);
  const bike = useApp((s) => s.bike.status);
  let message = '';
  if (status && !demo && bike === 'reconnecting') message = 'Lost the bike. Reconnecting. Your ride is safe.';
  else if (status && !demo && bike === 'off') message = 'The bike is not connected.';
  else if (status === 'paused') message = 'Paused. Pedaling does not count until you resume.';
  else if (status === 'waiting') {
    message = started ? 'Stopped. Pedal to carry on.' : 'Start pedaling and the clock starts.';
  }
  return (
    <div className="scene-notes">
      <p role="status" className={message ? 'scene-note' : 'sr'}>
        {message}
      </p>
      {status && !demo && bike === 'off' && (
        <button className="scene-note scene-action" onClick={() => void connectBike()}>
          Connect
        </button>
      )}
      {!message && lead && <Whereabouts route={lead} />}
      {demo && <p className="scene-note">Demo, 60 times the distance. Not saved.</p>}
    </div>
  );
}

function Whereabouts({ route }: { route: TripRoute }) {
  const p = useProgress(route);
  return (
    <p className="scene-note scene-where">
      {p.lastStop}
      {p.next && ` to ${p.next.name}`}
    </p>
  );
}

function LiveControls() {
  const paused = useApp((s) => s.live!.status === 'paused');
  return (
    <div className="controls">
      <button className="btn" onClick={togglePause}>
        <Icon name={paused ? 'play' : 'pause'} />
        {paused ? 'Resume' : 'Pause'}
      </button>
      <ConfirmButton confirm="Tap again to finish" onConfirm={() => void finishRide()}>
        <Icon name="flag" /> Finish
      </ConfirmButton>
    </div>
  );
}

function IdleControls() {
  const bike = useApp((s) => s.bike);
  const interrupted = useApp((s) => s.interrupted);
  const riderName = useApp((s) => s.profiles.find((p) => p.id === s.interrupted?.profileId)?.name);
  const units = useApp((s) => s.settings.units);
  const [busy, setBusy] = useState(false);

  if (interrupted) {
    return (
      <section className="panel stack">
        <h2>Unfinished ride</h2>
        <p>
          {riderName} rode {dist(interrupted.engine.distanceM, units, 2)} {unitName(units)} in{' '}
          {clock(interrupted.engine.movingMs)} before the app closed.
        </p>
        <button className="btn btn-main" onClick={resumeInterrupted}>
          Carry on with this ride
        </button>
        <div className="controls">
          <button className="btn" onClick={() => void saveInterrupted()}>
            Save it
          </button>
          <ConfirmButton confirm="Tap again to discard" onConfirm={discardInterrupted}>
            Discard
          </ConfirmButton>
        </div>
      </section>
    );
  }

  if (!bluetoothAvailable()) {
    return (
      <section className="panel stack">
        <h2>This browser cannot reach your bike</h2>
        <BrowserAdvice />
      </section>
    );
  }

  const go = async () => {
    if (bike.status === 'connected') return startRide();
    setBusy(true);
    const ok = await connectBike();
    setBusy(false);
    if (ok) startRide();
  };
  return (
    <>
      {bike.error && <p className="error">{bike.error}</p>}
      <button
        className="btn btn-main btn-start"
        disabled={busy || bike.status === 'connecting' || bike.status === 'reconnecting'}
        onClick={() => void go()}
      >
        {bike.status === 'connected' ? 'Start ride' : busy ? 'Connecting…' : 'Connect bike and ride'}
      </button>
      {bike.status === 'off' && (
        <p className="hint">
          Pedal a few turns first to wake the bike.
        </p>
      )}
    </>
  );
}

export function BrowserAdvice() {
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return apple ? (
    <p>
      Safari and Chrome on iPhone and iPad have no Bluetooth access. Install the free Bluefy browser
      from the App Store and open this page there.
    </p>
  ) : (
    <p>
      Open this page in Chrome or Edge over HTTPS, with Bluetooth turned on. Firefox does not support
      Bluetooth.
    </p>
  );
}

function YourRoutes() {
  const routes = useActiveRoutes();
  if (routes.length === 0) {
    return (
      <section className="panel stack">
        <h2>Where to?</h2>
        <p>Pick one route or several. Every mile you ride counts on all of them.</p>
        <button className="btn" onClick={() => goTo('routes')}>
          <Icon name="map" /> Choose routes
        </button>
      </section>
    );
  }
  return (
    <section className="active">
      <div className="page-head">
        <h2>Your routes</h2>
        <button className="link" onClick={() => goTo('routes')}>
          Change
        </button>
        <span className="grow" />
        <ViewToggle />
      </div>
      <ActiveRoutes routes={routes} />
    </section>
  );
}

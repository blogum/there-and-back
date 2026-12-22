import { useRef, useState } from 'react';
import {
  closeSheet,
  connectBike,
  demoAllowed,
  disconnectBike,
  importBackup,
  notify,
  recentPackets,
  setSettings,
  shareBackup,
  startDemo,
  useApp,
} from '../app';
import { bluetoothAvailable } from '../ble/connection';
import { PROTOCOL_NAMES } from '../ble/types';
import { Sheet, Stat, Stepper } from './bits';
import { speed, speedUnit } from './format';
import { BrowserAdvice } from './RideScreen';

export function SettingsSheet() {
  const s = useApp((x) => x.settings);
  const riding = useApp((x) => x.live !== null);
  const file = useRef<HTMLInputElement>(null);
  return (
    <Sheet title="Settings">
      <fieldset className="segmented">
        <legend>Distance in</legend>
        {(['mi', 'km'] as const).map((u) => (
          <label key={u}>
            <input type="radio" name="units" checked={s.units === u} onChange={() => setSettings({ units: u })} />
            <span>{u === 'mi' ? 'Miles' : 'Kilometers'}</span>
          </label>
        ))}
      </fieldset>

      <section>
        <h3>Match your bike</h3>
        <p>
          If the app and the bike's console disagree, adjust these. They apply from now on and do not
          change saved rides.
        </p>
        <Stepper
          label="Distance"
          value={Math.round(s.distanceScale * 100)}
          step={1}
          min={50}
          max={200}
          onChange={(v) => setSettings({ distanceScale: v / 100 })}
        />
        <Stepper
          label="Power"
          value={Math.round(s.powerScale * 100)}
          step={5}
          min={50}
          max={300}
          onChange={(v) => setSettings({ powerScale: v / 100 })}
        />
      </section>

      <section>
        <h3>Backup</h3>
        <p>
          Rides are stored only on this device. Save a backup now and then, or import one to bring a
          phone and a tablet together. Importing adds rides and never removes any.
        </p>
        <div className="controls">
          <button className="btn" onClick={() => void shareBackup()}>
            Save backup
          </button>
          <button className="btn" disabled={riding} onClick={() => file.current?.click()}>
            Import backup
          </button>
        </div>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void importBackup(f);
          }}
        />
      </section>

      {!riding && demoAllowed && (
        <section>
          <h3>Demo</h3>
          <p>A pretend bike that covers ground 60 times faster. Nothing is saved.</p>
          <button
            className="btn"
            onClick={() => {
              closeSheet();
              startDemo();
            }}
          >
            Start a demo ride
          </button>
        </section>
      )}

      <section>
        <h3>About</h3>
        <p>
          There and Back has no accounts, ads or tracking. Nothing you enter or ride leaves this
          device. It is an unofficial fan project, not connected to or endorsed by the owners of the
          books, games and shows its routes come from. <a href="./licenses.txt" target="_blank" rel="noreferrer">
            Licenses
          </a>
        </p>
      </section>
    </Sheet>
  );
}

export function BikeSheet() {
  const bike = useApp((s) => s.bike);
  const sample = useApp((s) => s.sample);
  const units = useApp((s) => s.settings.units);
  const demo = useApp((s) => s.live?.demo ?? false);
  const estimated = useApp((s) => s.wattsEstimated);
  const [raw, setRaw] = useState(false);
  if (!bluetoothAvailable()) {
    return (
      <Sheet title="Your bike">
        <BrowserAdvice />
      </Sheet>
    );
  }
  const connected = bike.status === 'connected';
  const copy = async () => {
    const text = [
      `There and Back bike data`,
      `Name: ${bike.name}`,
      `Protocol: ${bike.protocol}`,
      ...recentPackets().map((p) => `${new Date(p.t).toISOString()} ${p.hex}`),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      notify('Bike data copied.');
    } catch {
      notify('Could not copy on this browser.');
    }
  };
  return (
    <Sheet title="Your bike">
      {bike.error && <p className="error">{bike.error}</p>}
      {bike.status === 'off' ? (
        <>
          <p>Pedal a few turns to wake the bike, and close any other app that is connected to it.</p>
          <button className="btn btn-main" disabled={demo} onClick={() => void connectBike()}>
            Connect bike
          </button>
          <button className="btn btn-quiet" disabled={demo} onClick={() => void connectBike(true)}>
            Not listed? Show every Bluetooth device
          </button>
        </>
      ) : (
        <>
          <dl className="facts">
            <dt>Name</dt>
            <dd>{bike.name ?? 'Unnamed device'}</dd>
            <dt>Status</dt>
            <dd>{connected ? 'Connected' : bike.status === 'connecting' ? 'Connecting…' : 'Reconnecting…'}</dd>
            {bike.protocol && (
              <>
                <dt>Speaks</dt>
                <dd>{PROTOCOL_NAMES[bike.protocol]}</dd>
              </>
            )}
          </dl>
          {connected && sample && (
            <div className="stats">
              <Stat label="Speed" value={speed(sample.speedKmh, units)} unit={speedUnit(units)} />
              <Stat label="Cadence" value={String(Math.round(sample.cadence))} unit="rpm" />
              <Stat label="Power" value={String(Math.round(sample.powerW ?? 0))} unit="W" />
              {sample.resistance !== null && (
                <Stat label="Resistance" value={String(sample.resistance)} unit="%" />
              )}
            </div>
          )}
          {connected && sample && estimated && (
            <p>
              Your bike does not send power, so watts are estimated from cadence and the
              resistance you set on the ride screen.
            </p>
          )}
          <button className="btn" onClick={disconnectBike}>
            Disconnect
          </button>
          <button className="btn btn-quiet" onClick={() => setRaw(!raw)}>
            {raw ? 'Hide raw data' : 'Show raw data'}
          </button>
          {raw && (
            <>
              <pre className="raw">
                {recentPackets()
                  .slice(-12)
                  .map((p) => p.hex.replace(/../g, '$& '))
                  .join('\n') || 'Nothing received yet.'}
              </pre>
              <button className="btn" onClick={() => void copy()}>
                Copy the last 300 packets
              </button>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}

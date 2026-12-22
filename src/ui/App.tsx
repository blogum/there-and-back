import { currentProfile, goTo, openSheet, useApp, type Tab } from '../app';
import { Icon } from './bits';
import { clock } from './format';
import { HistoryScreen } from './HistoryScreen';
import { Messages } from './Messages';
import { RideScreen } from './RideScreen';
import { Riders } from './Riders';
import { RoutesScreen } from './RoutesScreen';
import { Sheets } from './Sheets';

const TABS: Array<{ id: Tab; label: string; icon: 'bike' | 'map' | 'chart' }> = [
  { id: 'ride', label: 'Ride', icon: 'bike' },
  { id: 'routes', label: 'Routes', icon: 'map' },
  { id: 'history', label: 'Progress', icon: 'chart' },
];

export function App() {
  const phase = useApp((s) => s.phase);
  const profile = useApp(currentProfile);
  if (phase === 'loading') return null;
  if (phase === 'broken') {
    return (
      <main className="blank">
        <h1>Storage is blocked</h1>
        <p>
          This browser will not let the app save rides. Leave private browsing, or allow site data,
          then reload.
        </p>
        <button className="btn btn-main" onClick={() => location.reload()}>
          Reload
        </button>
      </main>
    );
  }
  return (
    <div className="app" data-sign={profile?.color ?? 'green'}>
      {profile ? <Main /> : <Riders />}
      <Sheets />
      <Messages />
    </div>
  );
}

function Main() {
  const tab = useApp((s) => s.tab);
  const live = useApp((s) => s.live);
  return (
    <>
      <Header />
      <main className="screen" key={tab}>
        {tab === 'ride' && <RideScreen />}
        {tab === 'routes' && <RoutesScreen />}
        {tab === 'history' && <HistoryScreen />}
      </main>
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => goTo(t.id)}>
            <Icon name={t.icon} />
            <span>{t.id === 'ride' && live && tab !== 'ride' ? clock(live.movingMs) : t.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}

const BIKE_LABELS = {
  off: 'No bike',
  connecting: 'Connecting…',
  connected: 'Bike connected',
  reconnecting: 'Reconnecting…',
};

function Header() {
  const profile = useApp(currentProfile)!;
  const riding = useApp((s) => s.live !== null);
  const demo = useApp((s) => s.live?.demo ?? false);
  const status = useApp((s) => s.bike.status);
  return (
    <header className="top">
      <button
        className="rider-chip"
        disabled={riding}
        onClick={() => openSheet({ kind: 'riders' })}
        aria-label={`Rider: ${profile.name}. Switch rider`}
      >
        <i aria-hidden="true">{[...profile.name][0]?.toUpperCase()}</i>
        <span>{profile.name}</span>
      </button>
      <span className="grow" />
      <button className="bike-chip" data-status={demo ? 'connected' : status} onClick={() => openSheet({ kind: 'bike' })}>
        <i />
        {demo ? 'Demo bike' : BIKE_LABELS[status]}
      </button>
      <button className="icon-btn" onClick={() => openSheet({ kind: 'settings' })} aria-label="Settings">
        <Icon name="sliders" />
      </button>
    </header>
  );
}

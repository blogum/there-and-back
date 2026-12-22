import { useState } from 'react';
import {
  closeSheet,
  openSheet,
  removeProfile,
  saveProfile,
  selectProfile,
  useApp,
} from '../app';
import { SIGN_COLORS, type SignColor } from '../data/types';
import { ConfirmButton, Icon, Sheet } from './bits';
import { dist, unitName } from './format';
import { SceneView } from './Scene';

/** First screen when nobody is selected. */
export function Riders() {
  const empty = useApp((s) => s.profiles.length === 0);
  return (
    <main className="blank" data-sign="red">
      <SceneView id="country" />
      {empty ? (
        <>
          <h1>There and Back</h1>
          <p>Every mile on your bike moves you along a road worth finishing. Who is riding?</p>
          <RiderForm id={null} />
        </>
      ) : (
        <>
          <h1>Who is riding?</h1>
          <RiderList />
        </>
      )}
    </main>
  );
}

export function RiderList({ onPick }: { onPick?: () => void }) {
  const profiles = useApp((s) => s.profiles);
  const current = useApp((s) => s.profileId);
  const rides = useApp((s) => s.rides);
  const units = useApp((s) => s.settings.units);
  return (
    <div className="riders">
      {profiles.map((p) => {
        const metres = rides.reduce((sum, r) => (r.profileId === p.id ? sum + r.distanceM : sum), 0);
        return (
          <div key={p.id} className="rider" data-sign={p.color}>
            <button
              className="rider-sign"
              aria-current={p.id === current ? 'true' : undefined}
              onClick={() => {
                selectProfile(p.id);
                onPick?.();
              }}
            >
              <strong>{p.name}</strong>
              <span>
                {dist(metres, units)} {unitName(units)}
              </span>
            </button>
            <button
              className="icon-btn"
              aria-label={`Edit ${p.name}`}
              onClick={() => openSheet({ kind: 'rider', id: p.id })}
            >
              <Icon name="edit" />
            </button>
          </div>
        );
      })}
      <button className="btn" onClick={() => openSheet({ kind: 'rider', id: null })}>
        <Icon name="plus" /> Add a rider
      </button>
    </div>
  );
}

export const RidersSheet = () => (
  <Sheet title="Who is riding?">
    <RiderList onPick={closeSheet} />
  </Sheet>
);

export function RiderSheet({ id }: { id: string | null }) {
  const riding = useApp((s) => s.live !== null);
  return (
    <Sheet title={id ? 'Edit rider' : 'Add a rider'}>
      <RiderForm id={id} onDone={closeSheet} />
      {id && !riding && (
        <ConfirmButton
          className="btn btn-quiet"
          confirm="Tap again to delete this rider and all their rides"
          onConfirm={() => {
            void removeProfile(id);
            closeSheet();
          }}
        >
          <Icon name="trash" /> Delete rider
        </ConfirmButton>
      )}
    </Sheet>
  );
}

function RiderForm({ id, onDone }: { id: string | null; onDone?: () => void }) {
  const profiles = useApp((s) => s.profiles);
  const old = profiles.find((p) => p.id === id);
  const unused = SIGN_COLORS.find((c) => !profiles.some((p) => p.color === c)) ?? 'green';
  const [name, setName] = useState(old?.name ?? '');
  const [color, setColor] = useState<SignColor>(old?.color ?? unused);
  const taken = profiles.some((p) => p.id !== id && p.name.toLowerCase() === name.trim().toLowerCase());
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || taken) return;
        void saveProfile(id, { name: name.trim(), color });
        onDone?.();
      }}
    >
      <label>
        Name
        <input
          value={name}
          maxLength={20}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {taken && <p className="error">Another rider already has that name.</p>}
      <fieldset className="swatches">
        <legend>Jersey color</legend>
        {SIGN_COLORS.map((c) => (
          <label key={c} data-sign={c}>
            <input type="radio" name="color" value={c} checked={color === c} onChange={() => setColor(c)} />
            <span>{color === c && <Icon name="check" />}</span>
            <b className="sr">{c}</b>
          </label>
        ))}
      </fieldset>
      <button className="btn btn-main" data-sign={color} disabled={!name.trim() || taken}>
        {old ? 'Save' : 'Add rider'}
      </button>
    </form>
  );
}

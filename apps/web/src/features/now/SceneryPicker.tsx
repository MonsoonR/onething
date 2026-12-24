import { Check } from 'lucide-react';
import { CloudShape, FindArt, Seal } from './SeaArt';
import type { Find } from './finds';
import { SCENERY, type SceneryId } from './scenery';

function Picture({ id }: { id: SceneryId }) {
  if (id === 'seal') return <Seal asleep={false} />;
  if (id === 'clouds') return <CloudShape />;
  if (id === 'hills') return <svg className="art" viewBox="0 0 120 50" aria-hidden="true"><path className="art-hill" d="M0 50V30C14 12 32 10 46 24 60 6 84 8 98 26 108 34 116 42 120 50Z" /></svg>;
  return <FindArt id={id satisfies Find['id']} />;
}

/** Tap a thing to put it on the sea or take it away. */
export function SceneryPicker({ hidden, count, onChange }: {
  hidden: ReadonlySet<SceneryId>;
  /** Finished focus sessions, which decide what has been found. */
  count: number;
  onChange: (hidden: ReadonlySet<SceneryId>) => void;
}) {
  const found = SCENERY.filter(({ need }) => need <= count);
  const next = SCENERY.find(({ need }) => need > count);
  const none = found.every(({ id }) => hidden.has(id));
  const toggle = (id: SceneryId) => {
    const changed = new Set(hidden);
    if (!changed.delete(id)) changed.add(id);
    onChange(changed);
  };
  return <div className="scenery">
    <div className={`scenery__tiles${found.length > 4 ? '' : ' scenery__tiles--few'}`} role="group" aria-label="海上的东西">{found.map(({ id, name }) => {
      const on = !hidden.has(id);
      return <button key={id} type="button" aria-pressed={on} onClick={() => toggle(id)}>
        <span className="scenery__view"><Picture id={id} />{on ? <i><Check size={13} strokeWidth={3} /></i> : null}</span>{name}
      </button>;
    })}</div>
    <div className="scenery__foot">
      {next ? <p>再专注 {next.need - count} 段，会有{next.name}</p> : <span />}
      <button className="button button--ghost button--small" type="button" onClick={() => onChange(new Set(none ? [] : found.map(({ id }) => id)))}>{none ? '全部放上' : '全部收起'}</button>
    </div>
  </div>;
}

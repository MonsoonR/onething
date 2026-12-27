import { Fragment, useId, type CSSProperties, type ReactNode } from 'react';
import type { Find } from './finds';

// Paint the original transparent artwork directly. A WebView that ignores
// CSS masks must never be left with a solid layer across the sky or water.
function SeaTile({ width, height, path, stroke }: {
  width: number; height: number | '100%'; path: string; stroke?: number;
}) {
  const id = useId();
  return <svg width="100%" height="100%" className="sea-tile">
    <defs>
      <pattern id={id} patternUnits="userSpaceOnUse" width={width} height={height}
        viewBox={height === '100%' ? '0 0 320 26' : undefined} preserveAspectRatio="none">
        <path d={path} fill={stroke ? 'none' : 'currentColor'} stroke={stroke ? 'currentColor' : 'none'}
          strokeWidth={stroke} strokeLinecap="round" />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill={`url(#${id})`} />
  </svg>;
}

const RAIN = [
  { width: 150, height: 150, stroke: 1.2, path: 'M12 14v13M49 70v11M84 22v15M118 104v12M136 48v12M30 120v13M68 132v11' },
  { width: 200, height: 240, stroke: 1.7, path: 'M18 20v28M62 96v22M104 34v32M150 130v26M186 62v20M36 176v30M88 200v20M128 214v20M170 8v22' },
  { width: 230, height: 340, stroke: 2.4, path: 'M24 30v52M92 150v60M150 40v48M206 220v56M52 262v54M128 276v46' },
] as const;

export function Rain() {
  return <>{RAIN.map((tile) => <i key={tile.height} data-rate="rain"
    style={{ '--fall': `${tile.height}px` } as CSSProperties}><SeaTile {...tile} /></i>)}</>;
}

export function Swell({ far = false }: { far?: boolean }) {
  const width = far ? 460 : 320;
  return <div className={far ? 'scene__swell scene__swell--far' : 'scene__swell'} data-ride="swell">
    <i data-rate="waves" style={{ '--tile': `${width}px` } as CSSProperties}>
      <SeaTile width={width} height="100%" path="M0 14C54 14 54 2 108 2S180 20 226 20 274 14 320 14V26H0Z" />
    </i>
  </div>;
}

export function Ripples() {
  return <i className="water__ripples" data-rate="waves">
    <SeaTile width={260} height={90} stroke={3}
      path="M20 22q13-7 26 0t26 0M150 14q9-5 18 0M196 52q14-7 28 0t28 0M84 74q10-5 20 0t20 0" />
  </i>;
}

const ART: Record<Find['id'], [viewBox: string, drawing: ReactNode]> = {
  boat: ['0 0 80 70', <>
    <path className="art-3" d="M8 52H72L62 70H20Z" />
    <path className="art-1" d="M38 8h3v44h-3Z" />
    <path className="art-2" d="M43 10 67 46H43ZM36 20V46H17Z" />
  </>],
  gulls: ['0 0 70 34', <>
  </>],
  buoy: ['0 0 36 64', <>
    <path className="art-2" d="M11 58 15 24h6l4 34Z" />
    <path className="art-3" d="M13 40h10l1 9H12ZM3 64C3 50 33 50 33 64Z" />
  </>],
  lighthouse: ['0 0 60 130', <>
    <path className="art-1" d="M2 130C6 116 20 113 30 113S54 116 58 130Z" />
    <path className="art-2" d="M20 116 24 44H36L40 116Z" />
    <path className="art-3" d="M22.9 64H37.1L38 80H22ZM21.1 97H38.9L39.7 111H20.3ZM21 28 30 15 39 28Z" />
    <path className="art-1" d="M20 40H40V45H20Z" />
  </>],
  whale: ['0 0 122 58', <>
    <path className="art-1" d="M4 58C10 28 50 18 76 31 89 37 96 47 98 58ZM102 58C107 46 105 36 96 28 106 27 111 31 113 36 114 30 118 26 122 25 122 38 116 49 110 58Z" />
    <circle className="art-2" cx="20" cy="47" r="2.4" />
  </>],
  island: ['0 0 140 72', <>
    <path className="art-4" d="M38 54 51 20 64 54ZM56 52 71 6 86 52ZM84 54 94 28 104 54Z" />
    <path className="art-1" d="M0 72C18 54 48 47 74 48 104 49 126 58 140 72Z" />
  </>],
  balloon: ['0 0 60 90', <>
    <path className="art-2" d="M30 4C50 4 58 20 56 34 54 48 40 56 36 66H24C20 56 6 48 4 34 2 20 10 4 30 4Z" />
    <path className="art-3" d="M30 4C40 16 42 42 35 66H25C18 42 20 16 30 4Z" />
    <path className="art-1" d="M24 74H36V82Q36 85 33 85H27Q24 85 24 82ZM25 66h1.6v8H25ZM33.4 66H35v8h-1.6Z" />
  </>],
  meteor: ['0 0 90 50', <>
    <path className="art-spray" d="M86 4 30 36M84 28 58 43" />
    <circle className="art-light" cx="29" cy="36.5" r="4.5" />
    <circle className="art-light" cx="57" cy="43.5" r="3" />
  </>],
};

/** Parts of a find that move by themselves. They lie on top of the rest. */
const MOVING: Partial<Record<Find['id'], readonly [name: string, drawing: ReactNode][]>> = {
  gulls: [
    ['gull', <path className="art-line" d="M4 16Q14 4 22 16 30 4 40 16" />],
    ['gull part--small', <path className="art-line" d="M44 30Q50 22 55 30 60 22 66 30" />],
  ],
  buoy: [['lamp', <circle className="art-light" cx="18" cy="18" r="5.5" />]],
  lighthouse: [
    ['beam', <><linearGradient id="beam"><stop stopColor="#ffe3a8" stopOpacity="0" /><stop offset="1" stopColor="#ffe3a8" stopOpacity=".7" /></linearGradient>
      <path fill="url(#beam)" d="M25 34-70 14V54Z" /></>],
    ['lamp', <path className="art-light" d="M25 28H35V40H25Z" />],
  ],
  whale: [['spray', <path className="art-spray" d="M36 18C36 9 29 5 22 8M36 18C36 9 43 5 50 8" />]],
};

/**
 * A find on the sea. Every moving part is a drawing of its own, because a browser can
 * move a whole drawing on the graphics chip but has to repaint one that changes inside.
 */
export function LiveFind({ id }: { id: Find['id'] }) {
  const [viewBox, drawing] = ART[id];
  return <div className="live">
    <svg className={`art art--${id}`} viewBox={viewBox} aria-hidden="true">{drawing}</svg>
    {MOVING[id]?.map(([name, part]) => <svg key={name} className={`part part--${name}`} viewBox={viewBox} aria-hidden="true">{part}</svg>)}
  </div>;
}

export function FindArt({ id }: { id: Find['id'] }) {
  const [viewBox, drawing] = ART[id];
  return <svg className={`art art--${id}`} viewBox={viewBox} preserveAspectRatio="xMidYMax meet" aria-hidden="true">{drawing}{MOVING[id]?.filter(([name]) => name !== 'beam').map(([name, part]) => <Fragment key={name}>{part}</Fragment>)}</svg>;
}

/** The seal keeps the person company: it sleeps while they focus and looks up otherwise. */
export function LiveSeal({ asleep }: { asleep: boolean }) {
  return <div className="live">
    <Seal asleep={asleep} eyes={false} />
    {asleep ? ['M74 14h8l-8 9h8', 'M86 0h10L86 11h10'].map((path) =>
      <svg key={path} className="part part--dream" viewBox="0 0 90 70" aria-hidden="true"><path d={path} /></svg>)
      : <svg className="part part--eyes" viewBox="0 0 90 70" aria-hidden="true">{EYES}</svg>}
  </div>;
}

const EYES = <g className="seal__eyes"><circle cx="27" cy="31" r="4" /><circle cx="63" cy="31" r="4" /></g>;

export function Seal({ asleep, eyes = true }: { asleep: boolean; eyes?: boolean }) {
  return <svg className="seal" viewBox="0 0 90 70" aria-hidden="true">
    <path className="seal__body" d="M5 70C5 34 19 9 45 9S85 34 85 70Z" />
    <path className="seal__shine" d="M24 22C30 14 38 12 46 13 34 16 27 21 22 32 21 28 22 25 24 22Z" />
    <ellipse className="seal__cheek" cx="20" cy="41" rx="5" ry="3" />
    <ellipse className="seal__cheek" cx="70" cy="41" rx="5" ry="3" />
    <ellipse className="seal__muzzle" cx="36" cy="46" rx="11" ry="8.5" />
    <ellipse className="seal__muzzle" cx="54" cy="46" rx="11" ry="8.5" />
    <ellipse className="seal__face" cx="45" cy="40" rx="5" ry="3.6" />
    {asleep
      ? <path className="seal__line" d="M22 32Q27 37 32 32M58 32Q63 37 68 32" />
      : eyes ? EYES : null}
    <path className="seal__line seal__whiskers" d="M24 46 10 43M24 50 11 53M66 46 80 43M66 50 79 53" />
  </svg>;
}

export function CloudShape() {
  return <svg viewBox="0 0 160 52" aria-hidden="true"><path d="M20 52A17 17 0 0 1 24 18 27 27 0 0 1 74 13 21 21 0 0 1 111 20 16 16 0 0 1 141 52Z" /></svg>;
}

/** Far land on both sides, so the sea has a distance. */
export function Hills() {
  return <>
    <svg className="hills" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 60V22C40 6 84 10 122 26S196 34 236 42 330 54 400 60Z" /><path d="M0 60V42C46 30 92 34 140 46S220 56 270 60Z" /></svg>
    <svg className="hills hills--right" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 60V10C38 14 66 34 112 32S190 20 232 36 320 54 400 60Z" /><path d="M0 60V36C40 34 70 50 116 48S190 54 230 60Z" /></svg>
  </>;
}

const FLAMES = [
  ['side', 'M30 76C20 74 19 64 25 56 27 60 30 59 31 55 35 62 38 70 34 76Z'],
  ['side', 'M60 76C70 74 72 63 66 53 64 58 61 58 59 53 55 62 53 70 57 76Z'],
  ['out', 'M45 76C26 76 24 60 33 48 35 54 38 54 39 50 38 40 42 30 50 24 49 34 60 40 62 52 65 66 58 76 45 76Z'],
  ['in', 'M45 76C35 76 34 66 39 60 41 63 43 62 43 58 44 53 46 50 49 47 49 54 56 58 55 66 54 73 51 76 45 76Z'],
] as const;

/** A small fire on a raft. Its flames grow with the sound. */
export function Campfire() {
  return <div className="campfire">
    <i className="campfire__glow" />
    <svg className="part" viewBox="0 0 90 90" aria-hidden="true">
      <path className="campfire__logs campfire__logs--more" d="M22 66 58 78M68 66 32 78" />
      <path className="campfire__logs campfire__logs--most" d="M34 60 50 78M56 60 40 78" />
    </svg>
    <div className="part campfire__flames">{FLAMES.map(([name, path]) =>
      <svg key={path} className={`part flame flame--${name}`} viewBox="0 0 90 90" aria-hidden="true"><path d={path} /></svg>)}</div>
    <div className="part campfire__sparks">{[38, 52, 45, 58, 33, 48, 62, 41].map((x, nth) =>
      <i key={x} style={{ '--nth': nth, '--x': x, '--r': 1.3 + nth % 3 * .5 } as CSSProperties} />)}</div>
    <svg className="part" viewBox="0 0 90 90" aria-hidden="true">
      <path className="campfire__logs" d="M28 72 62 79M62 72 28 79" />
      <path className="campfire__raft" d="M10 80H80L76 90H14Z" />
    </svg>
  </div>;
}

/** Each line, and the box it lies in on a sky of 1000 by 400: left, top, width, height. */
const GUSTS = [
  [-40, 80, 760, 50, 'M-40 110C160 80 260 150 460 112 560 94 640 120 720 104'],
  [260, 205, 780, 50, 'M260 236C460 206 560 268 760 232 860 216 940 240 1040 226'],
  [420, 35, 620, 40, 'M420 60C600 40 760 84 1040 44'],
  [-60, 295, 620, 40, 'M-60 322C160 292 330 342 560 306'],
] as const;

/**
 * A window slides along each line while the line in it slides back, so a piece of a still
 * line seems to run through the air. Animating the dash itself would repaint the sky every frame.
 */
export function WindLines() {
  return <div className="wind-lines" data-ride="gust">{GUSTS.map(([left, top, width, height, path]) => <b
    key={path} style={{ left: `${left / 10}%`, top: `${top / 4}%`, width: `${width / 10}%`, height: `${height / 4}%` }}
  ><i><svg viewBox={`${left} ${top} ${width} ${height}`} aria-hidden="true"><path d={path} /></svg></i></b>)}</div>;
}

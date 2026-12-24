import type { CSSProperties, ReactNode } from 'react';
import type { Find } from './finds';

const ART: Record<Find['id'], [viewBox: string, drawing: ReactNode]> = {
  boat: ['0 0 80 70', <>
    <path className="art-3" d="M8 52H72L62 70H20Z" />
    <path className="art-1" d="M38 8h3v44h-3Z" />
    <path className="art-2" d="M43 10 67 46H43ZM36 20V46H17Z" />
  </>],
  gulls: ['0 0 70 34', <>
    <path className="art-line" d="M4 16Q14 4 22 16 30 4 40 16" />
    <path className="art-line" d="M44 30Q50 22 55 30 60 22 66 30" />
  </>],
  buoy: ['0 0 36 64', <>
    <path className="art-2" d="M11 58 15 24h6l4 34Z" />
    <path className="art-3" d="M13 40h10l1 9H12ZM3 64C3 50 33 50 33 64Z" />
    <circle className="art-light" cx="18" cy="18" r="5.5" />
  </>],
  lighthouse: ['0 0 60 130', <>
    <path className="art-1" d="M2 130C6 116 20 113 30 113S54 116 58 130Z" />
    <path className="art-2" d="M20 116 24 44H36L40 116Z" />
    <linearGradient id="beam"><stop stopColor="#ffe3a8" stopOpacity="0" /><stop offset="1" stopColor="#ffe3a8" stopOpacity=".7" /></linearGradient>
    <path className="art-beam" fill="url(#beam)" d="M25 34-70 14V54Z" />
    <path className="art-3" d="M22.9 64H37.1L38 80H22ZM21.1 97H38.9L39.7 111H20.3ZM21 28 30 15 39 28Z" />
    <path className="art-light" d="M25 28H35V40H25Z" />
    <path className="art-1" d="M20 40H40V45H20Z" />
  </>],
  whale: ['0 0 122 58', <>
    <path className="art-1" d="M4 58C10 28 50 18 76 31 89 37 96 47 98 58ZM102 58C107 46 105 36 96 28 106 27 111 31 113 36 114 30 118 26 122 25 122 38 116 49 110 58Z" />
    <circle className="art-2" cx="20" cy="47" r="2.4" />
    <path className="art-spray" d="M36 18C36 9 29 5 22 8M36 18C36 9 43 5 50 8" />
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

export function FindArt({ id }: { id: Find['id'] }) {
  const [viewBox, drawing] = ART[id];
  return <svg className={`art art--${id}`} viewBox={viewBox} preserveAspectRatio="xMidYMax meet" aria-hidden="true">{drawing}</svg>;
}

/** The seal keeps the person company: it sleeps while they focus and looks up otherwise. */
export function Seal({ asleep }: { asleep: boolean }) {
  return <svg className={asleep ? 'seal seal--asleep' : 'seal'} viewBox="0 0 90 70" aria-hidden="true">
    <path className="seal__body" d="M5 70C5 34 19 9 45 9S85 34 85 70Z" />
    <path className="seal__shine" d="M24 22C30 14 38 12 46 13 34 16 27 21 22 32 21 28 22 25 24 22Z" />
    <ellipse className="seal__cheek" cx="20" cy="41" rx="5" ry="3" />
    <ellipse className="seal__cheek" cx="70" cy="41" rx="5" ry="3" />
    <ellipse className="seal__muzzle" cx="36" cy="46" rx="11" ry="8.5" />
    <ellipse className="seal__muzzle" cx="54" cy="46" rx="11" ry="8.5" />
    <ellipse className="seal__face" cx="45" cy="40" rx="5" ry="3.6" />
    {asleep
      ? <path className="seal__line" d="M22 32Q27 37 32 32M58 32Q63 37 68 32" />
      : <g className="seal__eyes"><circle cx="27" cy="31" r="4" /><circle cx="63" cy="31" r="4" /></g>}
    <path className="seal__line seal__whiskers" d="M24 46 10 43M24 50 11 53M66 46 80 43M66 50 79 53" />
    {asleep ? <g className="seal__dream"><path d="M74 14h8l-8 9h8" /><path d="M86 0h10L86 11h10" /></g> : null}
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

/** A small fire on a raft. Its flames grow with the sound. */
export function Campfire() {
  return <svg className="campfire" viewBox="0 0 90 90" aria-hidden="true">
    <radialGradient id="fire-glow"><stop stopColor="#f8b45c" stopOpacity=".6" /><stop offset="1" stopColor="#f8b45c" stopOpacity="0" /></radialGradient>
    <circle className="campfire__glow" fill="url(#fire-glow)" cx="45" cy="58" r="60" />
    <path className="campfire__logs campfire__logs--more" d="M22 66 58 78M68 66 32 78" />
    <path className="campfire__logs campfire__logs--most" d="M34 60 50 78M56 60 40 78" />
    <g className="campfire__flames">
      <path className="flame flame--side" d="M30 76C20 74 19 64 25 56 27 60 30 59 31 55 35 62 38 70 34 76Z" />
      <path className="flame flame--side" d="M60 76C70 74 72 63 66 53 64 58 61 58 59 53 55 62 53 70 57 76Z" />
      <path className="flame flame--out" d="M45 76C26 76 24 60 33 48 35 54 38 54 39 50 38 40 42 30 50 24 49 34 60 40 62 52 65 66 58 76 45 76Z" />
      <path className="flame flame--in" d="M45 76C35 76 34 66 39 60 41 63 43 62 43 58 44 53 46 50 49 47 49 54 56 58 55 66 54 73 51 76 45 76Z" />
    </g>
    <g className="campfire__sparks">{[38, 52, 45, 58, 33, 48, 62, 41].map((x, nth) => <circle key={x} cx={x} cy="46" r={1.3 + nth % 3 * .5} style={{ '--nth': nth } as CSSProperties} />)}</g>
    <path className="campfire__logs" d="M28 72 62 79M62 72 28 79" />
    <path className="campfire__raft" d="M10 80H80L76 90H14Z" />
  </svg>;
}

export function WindLines() {
  return <svg className="wind-lines" data-ride="gust" viewBox="0 0 1000 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path pathLength="100" d="M-40 110C160 80 260 150 460 112 560 94 640 120 720 104" />
    <path pathLength="100" d="M260 236C460 206 560 268 760 232 860 216 940 240 1040 226" />
    <path pathLength="100" d="M420 60C600 40 760 84 1040 44" />
    <path pathLength="100" d="M-60 322C160 292 330 342 560 306" />
  </svg>;
}

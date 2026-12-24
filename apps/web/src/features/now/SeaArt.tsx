import type { ReactNode } from 'react';
import type { Find } from './finds';

const ART: Record<Find['id'], [viewBox: string, drawing: ReactNode]> = {
  boat: ['0 0 80 70', <>
    <path className="art-3" d="M8 52H72L62 70H20Z" />
    <path className="art-1" d="M38 8h3v44h-3Z" />
    <path className="art-2" d="M43 10 67 46H43ZM36 20V46H17Z" />
  </>],
  gulls: ['0 0 70 34', <path className="art-line" d="M4 16Q14 4 22 16 30 4 40 16M44 30Q50 22 55 30 60 22 66 30" />],
  buoy: ['0 0 36 64', <>
    <path className="art-2" d="M11 58 15 24h6l4 34Z" />
    <path className="art-3" d="M13 40h10l1 9H12ZM3 64C3 50 33 50 33 64Z" />
    <circle className="art-light" cx="18" cy="18" r="5.5" />
  </>],
  lighthouse: ['0 0 60 130', <>
    <path className="art-1" d="M2 130C6 116 20 113 30 113S54 116 58 130Z" />
    <path className="art-2" d="M20 116 24 44H36L40 116Z" />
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
  return <svg className={`art art--${id}`} viewBox={viewBox} aria-hidden="true">{drawing}</svg>;
}

/** The seal keeps the person company: it sleeps while they focus and looks up otherwise. */
export function Seal({ asleep }: { asleep: boolean }) {
  return <svg className={asleep ? 'seal seal--asleep' : 'seal'} viewBox="0 0 90 70" aria-hidden="true">
    <path className="seal__body" d="M5 70C5 34 19 9 45 9S85 34 85 70Z" />
    <ellipse className="seal__muzzle" cx="36" cy="46" rx="11" ry="8.5" />
    <ellipse className="seal__muzzle" cx="54" cy="46" rx="11" ry="8.5" />
    <ellipse className="seal__face" cx="45" cy="40" rx="5" ry="3.6" />
    {asleep
      ? <path className="seal__line" d="M22 32Q27 37 32 32M58 32Q63 37 68 32" />
      : <g className="seal__eyes"><circle cx="27" cy="31" r="4" /><circle cx="63" cy="31" r="4" /></g>}
    <path className="seal__line seal__whiskers" d="M24 46 10 43M24 50 11 53M66 46 80 43M66 50 79 53" />
  </svg>;
}

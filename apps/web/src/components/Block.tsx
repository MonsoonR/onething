import type { ReactNode } from 'react';

/** One group on a page: what it is on the left, what it holds on the right. */
export function Block({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return <section className="block">
    <header className="block__title"><h2>{title}</h2>{note ? <p>{note}</p> : null}</header>
    <div className="block__cards">{children}</div>
  </section>;
}

import type { ButtonHTMLAttributes, ReactNode } from 'react';

/** The space bar presses the button that has these. */
export const SPACE = { 'aria-keyshortcuts': 'Space', title: '空格键' } as const;

/** A pill with its icon and name inside. The main one is larger and filled. */
export function DockButton({ icon, label, main = false, ...rest }: {
  icon: ReactNode;
  label: string;
  main?: boolean;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'type' | 'children'>) {
  return <button className={main ? 'dock__item dock__item--main' : 'dock__item'} type="button" {...rest}>
    {icon}<span>{label}</span>
  </button>;
}

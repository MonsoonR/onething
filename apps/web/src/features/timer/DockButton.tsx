import type { ButtonHTMLAttributes, ReactNode } from 'react';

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

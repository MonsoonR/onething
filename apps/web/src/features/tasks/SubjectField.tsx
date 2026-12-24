import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

/** Type a subject, or pick one that was used before. Typing narrows the list. */
export function SubjectField({ value, options, onChange }: {
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(-1);
  const query = value.trim().toLowerCase();
  const shown = typed && query ? options.filter((option) => option.toLowerCase().includes(query)) : options;
  const visible = open && shown.length > 0;

  useEffect(() => {
    if (!open) return undefined;
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  useEffect(() => {
    if (visible && active >= 0) document.getElementById(`${id}-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active, id, visible]);

  const show = () => { setOpen(true); setTyped(false); setActive(options.indexOf(value)); };
  const choose = (option: string) => { onChange(option); setOpen(false); setActive(-1); };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!visible) show();
      else setActive((active + (event.key === 'ArrowDown' ? 1 : active < 0 ? 0 : -1) + shown.length) % shown.length);
    } else if (event.key === 'Enter' && visible && active >= 0) {
      event.preventDefault();
      choose(shown[active]!);
    } else if (event.key === 'Escape' && visible) {
      // Closes the list, not the dialog around it.
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === 'Tab') setOpen(false);
  };

  return <div className="app-field subject" ref={root}>
    <label htmlFor={id}><span>科目</span></label>
    <div className="subject__box">
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={visible}
        aria-controls={`${id}-list`}
        aria-activedescendant={visible && active >= 0 ? `${id}-${active}` : undefined}
        autoComplete="off"
        maxLength={50}
        placeholder="可以自己写"
        value={value}
        onClick={show}
        onChange={(event) => { onChange(event.target.value); setTyped(true); setOpen(true); setActive(-1); }}
        onKeyDown={onKeyDown}
      />
      <button className="icon-button" type="button" tabIndex={-1} aria-label={visible ? '收起选项' : '展开选项'} onClick={() => visible ? setOpen(false) : show()}><ChevronDown size={18} /></button>
      {visible ? <ul className="menu" id={`${id}-list`} role="listbox" aria-label="用过的科目">{shown.map((option, index) => <li
        key={option}
        id={`${id}-${index}`}
        role="option"
        aria-selected={option === value}
        className={index === active ? 'menu__item menu__item--active' : 'menu__item'}
        onPointerMove={() => setActive(index)}
        onClick={() => choose(option)}
      >{option}{option === value ? <Check size={17} aria-hidden="true" /> : null}</li>)}</ul> : null}
    </div>
  </div>;
}

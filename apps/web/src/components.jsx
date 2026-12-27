import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export function Modal({ open, title, children, onClose, size = 'medium', dismissible = true }) {
  const titleId = useId();
  const ref = useRef(null);
  const returnFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);
  useEffect(() => {
    onCloseRef.current = onClose;
    dismissibleRef.current = dismissible;
  }, [dismissible, onClose]);
  useEffect(() => {
    if (!open) return undefined;
    returnFocusRef.current = document.activeElement;
    const handler = (event) => {
      if (dismissibleRef.current && event.key === 'Escape') {
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', handler);
    queueMicrotask(() => {
      // A field that asked for the focus keeps it.
      if (!ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true });
    });
    return () => {
      document.removeEventListener('keydown', handler);
      const returnFocus = returnFocusRef.current;
      queueMicrotask(() => {
        if (!returnFocus?.isConnected) return;
        try { returnFocus.focus?.(); } catch { /* the trigger may be gone */ }
      });
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(event) => dismissible && event.target === event.currentTarget && onClose()}>
      <div ref={ref} className={`modal modal--${size}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <header className="modal__header">
          <h2 id={titleId}>{title}</h2>
          {dismissible ? <button className="icon-button" type="button" aria-label="关闭" onClick={onClose}><X size={20} /></button> : null}
        </header>
        <div className="modal__body">{children}</div>
      </div>
    </div>
  );
}

import { useCallback, useState, type ReactNode } from 'react';
import { Modal } from '../components.jsx';

interface Question { title: string; detail?: string; action: string; run: () => void }

/** Asks before something that cannot be undone. Render `dialog` and call `ask`. */
export function useConfirm(): { ask: (question: Question) => void; dialog: ReactNode } {
  const [question, setQuestion] = useState<Question | null>(null);
  const close = useCallback(() => setQuestion(null), []);
  return {
    ask: setQuestion,
    dialog: <Modal open={question !== null} title={question?.title ?? ''} size="small" onClose={close}>
      {question ? <div className="stack">
        {question.detail ? <p className="dialog-copy">{question.detail}</p> : null}
        <div className="form-actions">
          <button className="button button--ghost" type="button" onClick={close}>取消</button>
          <button className="button button--danger" type="button" onClick={() => { close(); question.run(); }}>{question.action}</button>
        </div>
      </div> : null}
    </Modal>,
  };
}

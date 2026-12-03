import { useState } from 'react';
import { RichText } from '../editor/RichText';
import { updateMeta, useApp } from '../store';
import type { DeckMeta } from '../model/types';

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" onKeyDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function PropertiesDialog({ onClose }: { onClose: () => void }) {
  const meta = useApp((s) => s.deck.meta);
  const f = (k: keyof DeckMeta, label: string, hint?: string) => (
    <label className="pp-field">
      <span>
        {label} {hint && <small>{hint}</small>}
      </span>
      <RichText className="pp-input" html={String(meta[k])} inline editable onChange={(h) => updateMeta({ [k]: h } as Partial<DeckMeta>, 'm' + k)} />
    </label>
  );
  return (
    <Modal title="Presentation properties" onClose={onClose}>
      {f('title', 'Title')}
      {f('shortTitle', 'Short title', '(footer)')}
      {f('subtitle', 'Subtitle')}
      {f('author', 'Author(s)')}
      {f('shortAuthor', 'Short author', '(footer)')}
      {f('institute', 'Institute')}
      {f('date', 'Date')}
      <p className="pp-tip">These are written as <code>\title</code>, <code>\author</code>, <code>\institute</code>, <code>\date</code> in the preamble. You can also edit them directly on the title slide.</p>
      <div className="modal-actions">
        <button className="primary" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}

export function PreambleDialog({ onClose }: { onClose: () => void }) {
  const extra = useApp((s) => s.deck.meta.extraPreamble);
  const [v, setV] = useState(extra);
  return (
    <Modal title="Extra preamble" onClose={onClose}>
      <p className="pp-tip">
        Packages and macros added after MwTex's own preamble (theme, <code>amsmath</code>, <code>graphicx</code>, … are added automatically). Example: <code>\usepackage{'{tikz}'}</code>
      </p>
      <textarea className="mono preamble" value={v} rows={14} spellCheck={false} onChange={(e) => setV(e.target.value)} />
      <div className="modal-actions">
        <button onClick={onClose}>Cancel</button>
        <button
          className="primary"
          onClick={() => {
            updateMeta({ extraPreamble: v });
            onClose();
          }}
        >
          Apply
        </button>
      </div>
    </Modal>
  );
}

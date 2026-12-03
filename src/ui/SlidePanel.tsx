import { memo, useMemo, useState } from 'react';
import { ScaledSlide, deckInfo } from '../editor/Slide';
import { addSlide, deleteSlide, duplicateSlide, moveSlide, selectSlide, setState, useApp } from '../store';
import type { Deck } from '../model/types';

const Thumb = memo(function Thumb({ deck, index, info }: { deck: Deck; index: number; info: ReturnType<typeof deckInfo> }) {
  return <ScaledSlide deck={deck} index={index} width={176} info={info} />;
});

export function SlidePanel() {
  const deck = useApp((s) => s.deck);
  const current = useApp((s) => s.current);
  const info = useMemo(() => deckInfo(deck), [deck]);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; i: number } | null>(null);

  return (
    <aside
      className="slide-panel"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
          e.preventDefault();
          selectSlide(current + 1);
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          e.preventDefault();
          selectSlide(current - 1);
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          deleteSlide();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          addSlide('frame');
        }
      }}
      onClick={() => setMenu(null)}
    >
      {deck.slides.map((s, i) => (
        <div
          key={s.id}
          className={`thumb ${i === current ? 'current' : ''} ${over === i && drag !== null ? (drag < i ? 'drop-after' : 'drop-before') : ''} ${s.kind === 'section' && !s.showPage ? 'marker' : ''}`}
          draggable
          onDragStart={(e) => {
            setDrag(i);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(i);
          }}
          onDragEnd={() => {
            setDrag(null);
            setOver(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (drag !== null) moveSlide(drag, i);
            setDrag(null);
            setOver(null);
          }}
          onMouseDown={() => selectSlide(i)}
          onContextMenu={(e) => {
            e.preventDefault();
            selectSlide(i);
            setMenu({ x: e.clientX, y: e.clientY, i });
          }}
        >
          <div className="thumb-no">
            {i + 1}
            {s.kind === 'section' && <span className="thumb-kind">§</span>}
          </div>
          <div className="thumb-img">
            <Thumb deck={deck} index={i} info={info} />
          </div>
        </div>
      ))}
      <button className="thumb-add" onClick={() => addSlide('frame')} title="New slide (Ctrl+Enter)">
        + New slide
      </button>
      {menu && (
        <div className="ctx-menu" style={{ left: menu.x, top: menu.y }} onMouseDown={(e) => e.stopPropagation()}>
          <button onClick={() => { addSlide('frame'); setMenu(null); }}>New slide</button>
          <button onClick={() => { duplicateSlide(menu.i); setMenu(null); }}>Duplicate slide</button>
          <button onClick={() => { moveSlide(menu.i, menu.i - 1); setMenu(null); }}>Move up</button>
          <button onClick={() => { moveSlide(menu.i, menu.i + 1); setMenu(null); }}>Move down</button>
          <button onClick={() => { setState({ presenting: { from: menu.i } }); setMenu(null); }}>Present from here</button>
          <button className="danger" onClick={() => { deleteSlide(menu.i); setMenu(null); }}>Delete slide</button>
        </div>
      )}
    </aside>
  );
}

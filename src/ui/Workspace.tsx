import { useMemo } from 'react';
import { ScaledSlide, deckInfo, useElementSize } from '../editor/Slide';
import { selectBlock, updateSlide, useApp } from '../store';
import { slideSize } from '../themes/themes';

export function Workspace() {
  const deck = useApp((s) => s.deck);
  const current = useApp((s) => s.current);
  const zoom = useApp((s) => s.zoom);
  const showNotes = useApp((s) => s.showNotes);
  const info = useMemo(() => deckInfo(deck), [deck]);
  const [ref, size] = useElementSize<HTMLDivElement>();
  const ss = slideSize(deck.meta.aspectRatio);
  const fit = Math.max(200, Math.min(size.w - 64, ((size.h - 64) * ss.w) / ss.h));
  const width = zoom ? ss.w * zoom * 1.25 : fit;
  const slide = deck.slides[current];

  return (
    <div className="workspace">
      <div className="canvas-area" ref={ref} onMouseDown={(e) => e.target === e.currentTarget && selectBlock(null)}>
        <div className="canvas-inner" onMouseDown={(e) => e.target === e.currentTarget && selectBlock(null)}>
          {size.w > 0 && slide && (
            <div className="canvas-slide">
              <ScaledSlide deck={deck} index={current} width={width} editable info={info} />
            </div>
          )}
        </div>
      </div>
      {showNotes && slide && (
        <div className="notes-pane">
          <textarea
            placeholder="Click to add speaker notes (exported as \note{…})"
            value={slide.notes}
            onChange={(e) => updateSlide(current, { notes: e.target.value }, 'notes' + slide.id)}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { ScaledSlide, deckInfo, useElementSize } from '../editor/Slide';
import { computeSteps } from '../editor/steps';
import { setState, useApp } from '../store';
import { slideSize } from '../themes/themes';

/** Full-screen slide show with beamer-style overlay steps. */
export function Presenter({ from }: { from: number }) {
  const deck = useApp((s) => s.deck);
  const info = useMemo(() => deckInfo(deck), [deck]);
  // slides that are actually shown (section markers without page are skipped)
  const shown = useMemo(() => deck.slides.map((s, i) => ({ s, i })).filter(({ s }) => s.kind !== 'section' || s.showPage), [deck]);
  const startPos = Math.max(0, shown.findIndex(({ i }) => i >= from));
  const [pos, setPos] = useState(startPos);
  const [step, setStep] = useState(1);
  const [black, setBlack] = useState(false);
  const [notes, setNotes] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [ref, size] = useElementSize<HTMLDivElement>();

  const cur = shown[pos];
  const total = cur ? computeSteps(cur.s).total : 1;

  const exit = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setState({ presenting: null, current: cur ? cur.i : 0 });
  };
  const next = () => {
    if (step < total) setStep(step + 1);
    else if (pos < shown.length - 1) {
      setPos(pos + 1);
      setStep(1);
    }
  };
  const prev = () => {
    if (step > 1) setStep(step - 1);
    else if (pos > 0) {
      const p = pos - 1;
      setPos(p);
      setStep(computeSteps(shown[p].s).total);
    }
  };

  useEffect(() => {
    rootRef.current?.requestFullscreen?.().catch(() => {});
    const onFs = () => {
      if (!document.fullscreenElement) setState({ presenting: null });
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
        case ' ':
        case 'Enter':
          e.preventDefault();
          next();
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
        case 'Backspace':
          e.preventDefault();
          prev();
          break;
        case 'Home':
          setPos(0);
          setStep(1);
          break;
        case 'End':
          setPos(shown.length - 1);
          setStep(1);
          break;
        case 'b':
        case 'B':
        case '.':
          setBlack((x) => !x);
          break;
        case 's':
        case 'S':
          setNotes((x) => !x);
          break;
        case 'Escape':
          exit();
          break;
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  if (!cur) return null;
  const ss = slideSize(deck.meta.aspectRatio);
  const avail = { w: size.w, h: size.h - (notes ? 140 : 0) };
  const width = Math.min(avail.w, (avail.h * ss.w) / ss.h);

  return (
    <div className="presenter" ref={rootRef}>
      <div
        className="presenter-stage"
        ref={ref}
        onClick={next}
        onContextMenu={(e) => {
          e.preventDefault();
          prev();
        }}
      >
        {width > 0 && !black && <ScaledSlide deck={deck} index={cur.i} width={width} step={step} info={info} />}
      </div>
      {notes && <div className="presenter-notes">{cur.s.notes || <i>No notes for this slide.</i>}</div>}
      <div className="presenter-bar">
        <button onClick={prev}>◀</button>
        <span>
          {pos + 1} / {shown.length}
          {total > 1 ? ` · step ${step}/${total}` : ''}
        </span>
        <button onClick={next}>▶</button>
        <button onClick={() => setNotes(!notes)}>Notes (S)</button>
        <button onClick={() => setBlack(!black)}>Black (B)</button>
        <button onClick={exit}>Exit (Esc)</button>
      </div>
    </div>
  );
}

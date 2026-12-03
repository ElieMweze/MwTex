import { createRoot } from 'react-dom/client';
import { ScaledSlide, deckInfo } from '../editor/Slide';
import { getState } from '../store';
import { paperSize, slideSize } from '../themes/themes';

/**
 * Print every slide (final overlay state) – the browser's "Save as PDF"
 * gives a PDF that looks like the editor. For the exact beamer PDF,
 * compile the .tex (Overleaf / pdflatex).
 */
export function printDeck() {
  (document.activeElement as HTMLElement | null)?.blur?.();
  const deck = getState().deck;
  const info = deckInfo(deck);
  const paper = paperSize(deck.meta.aspectRatio);
  const ss = slideSize(deck.meta.aspectRatio);
  // CSS px per mm at 96dpi
  const widthPx = (paper.w * 96) / 25.4;

  const style = document.createElement('style');
  style.textContent = `@page { size: ${paper.w}mm ${paper.h}mm; margin: 0 }`;
  document.head.appendChild(style);
  const host = document.createElement('div');
  host.className = 'print-root';
  document.body.appendChild(host);
  document.body.classList.add('printing');

  const shown = deck.slides.map((s, i) => ({ s, i })).filter(({ s }) => s.kind !== 'section' || s.showPage);
  const root = createRoot(host);
  root.render(
    <>
      {shown.map(({ i }) => (
        <div key={i} className="print-page" style={{ width: `${paper.w}mm`, height: `${paper.h}mm` }}>
          <ScaledSlide deck={deck} index={i} width={widthPx} info={info} />
        </div>
      ))}
    </>,
  );
  void ss;
  const cleanup = () => {
    root.unmount();
    host.remove();
    style.remove();
    document.body.classList.remove('printing');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  // let React + KaTeX render, and images load
  window.setTimeout(() => window.print(), 600);
}

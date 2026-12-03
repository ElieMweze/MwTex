import { useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { compileDeck, useCompile } from '../compile';
import { isDesktop } from '../desktop';
import { exportPdf, openInOverleaf } from '../fileio';
import { getState, selectSlide, setState, useApp } from '../store';
import { useElementSize } from '../editor/Slide';
import { Icon } from './Icon';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** 1-based PDF page where slide `i` starts (section markers map to the next real slide). */
function pageOfSlide(map: Map<number, number>, i: number, n: number): number | null {
  for (let k = i; k < n; k++) if (map.has(k)) return map.get(k)!;
  for (let k = i; k >= 0; k--) if (map.has(k)) return map.get(k)!;
  return null;
}

function slideOfPage(map: Map<number, number>, page: number): number | null {
  let best: number | null = null;
  let bestPage = -1;
  map.forEach((p, s) => {
    if (p <= page && p >= bestPage) {
      if (p > bestPage || best === null || s > best) best = s;
      bestPage = p;
    }
  });
  return best;
}

export function PdfPanel() {
  const deck = useApp((s) => s.deck);
  const current = useApp((s) => s.current);
  const auto = useApp((s) => s.autoCompile);
  const c = useCompile();
  const [ref, size] = useElementSize<HTMLDivElement>();
  const [zoom, setZoom] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [visiblePage, setVisiblePage] = useState(1);
  const [showLog, setShowLog] = useState(false);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const scroller = useRef<HTMLDivElement | null>(null);
  const docRef = useRef<pdfjs.PDFDocumentProxy | null>(null);
  const userScrolled = useRef(false);

  // compile when opened, and automatically after edits
  useEffect(() => {
    if (!isDesktop) return;
    if (c.status === 'idle' || (c.stale && !c.pdf)) void compileDeck(getState().deck);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!isDesktop || !auto) return;
    const t = window.setTimeout(() => void compileDeck(deck), 1500);
    return () => window.clearTimeout(t);
  }, [deck, auto]);

  // load + render the PDF
  const width = Math.max(200, (size.w - 44) * zoom); // padding 36 + page border 6
  useEffect(() => {
    if (!c.pdf) return;
    let cancelled = false;
    (async () => {
      const doc = await pdfjs.getDocument({ data: c.pdf!.slice(), isEvalSupported: false }).promise;
      if (cancelled) return;
      docRef.current?.destroy();
      docRef.current = doc;
      setPageCount(doc.numPages);
      await new Promise((r) => requestAnimationFrame(r));
      const dpr = window.devicePixelRatio || 1;
      for (let i = 1; i <= doc.numPages; i++) {
        if (cancelled) return;
        const page = await doc.getPage(i);
        const vp1 = page.getViewport({ scale: 1 });
        const scale = (width / vp1.width) * dpr;
        const vp = page.getViewport({ scale });
        // render off-screen, then copy: no flicker while recompiling
        const off = document.createElement('canvas');
        off.width = Math.round(vp.width);
        off.height = Math.round(vp.height);
        await page.render({ canvasContext: off.getContext('2d')!, viewport: vp }).promise;
        const cv = canvases.current[i - 1];
        if (!cv || cancelled) continue;
        cv.width = off.width;
        cv.height = off.height;
        cv.style.width = `${off.width / dpr}px`;
        cv.style.height = `${off.height / dpr}px`;
        cv.getContext('2d')!.drawImage(off, 0, 0);
      }
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [c.version, c.pdf, width]);

  // follow the slide being edited
  const curPage = useMemo(() => pageOfSlide(c.slidePages, current, deck.slides.length), [c.slidePages, current, deck.slides.length]);
  useEffect(() => {
    userScrolled.current = false;
  }, [current]);
  useEffect(() => {
    if (!curPage || userScrolled.current) return;
    const cv = canvases.current[curPage - 1];
    const sc = scroller.current;
    if (cv && sc) sc.scrollTo({ top: (cv.parentElement as HTMLElement).offsetTop - 8, behavior: 'smooth' });
  }, [curPage, pageCount, c.version]);

  const onScroll = () => {
    const sc = scroller.current;
    if (!sc) return;
    const mid = sc.scrollTop + 40;
    let p = 1;
    canvases.current.forEach((cv, k) => {
      if (cv && (cv.parentElement as HTMLElement).offsetTop <= mid) p = k + 1;
    });
    setVisiblePage(p);
  };

  // which pages belong to the current slide (overlays)
  const nextPage = useMemo(() => {
    if (!curPage) return null;
    let nxt = Infinity;
    c.slidePages.forEach((p) => {
      if (p > curPage && p < nxt) nxt = p;
    });
    return nxt === Infinity ? pageCount + 1 : nxt;
  }, [c.slidePages, curPage, pageCount]);

  const statusText =
    c.status === 'compiling'
      ? 'Compiling with pdflatex…'
      : c.status === 'error'
        ? 'LaTeX error'
        : c.status === 'ok'
          ? `${c.stale ? 'Out of date · ' : ''}${pageCount} pages · ${(c.ms / 1000).toFixed(1)} s`
          : '';

  return (
    <aside className="pdf-panel">
      <div className="code-head pdf-head">
        <strong>PDF preview</strong>
        {isDesktop && (
          <>
            <button className="primary" title="Compile now (F7)" onClick={() => void compileDeck(getState().deck)} disabled={c.status === 'compiling'}>
              {c.status === 'compiling' ? 'Compiling…' : 'Compile'}
            </button>
            <label className="pdf-auto" title="Recompile automatically after changes">
              <input type="checkbox" checked={auto} onChange={(e) => setState({ autoCompile: e.target.checked })} /> Auto
            </label>
          </>
        )}
        <span className={`muted ${c.status === 'error' ? 'err' : ''}`}>{statusText}</span>
        <button className="close" title="Close" onClick={() => setState({ showPdf: false })}>
          ✕
        </button>
      </div>
      {isDesktop && c.pdf && (
        <div className="pdf-tools">
          <button title="Zoom out" onClick={() => setZoom((z) => Math.max(0.4, z - 0.15))}>
            −
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button title="Zoom in" onClick={() => setZoom((z) => Math.min(3, z + 0.15))}>
            +
          </button>
          <button title="Fit width" onClick={() => setZoom(1)}>
            Fit
          </button>
          <span className="pdf-pageno">
            Page {visiblePage} / {pageCount}
          </span>
          <button title="Save the PDF" onClick={() => void exportPdf()}>
            <Icon name="save" size={14} /> Save PDF
          </button>
        </div>
      )}
      {c.status === 'error' && (
        <div className="pdf-errors">
          {c.errors.map((e, k) => (
            <div key={k} className="pdf-error">
              <span>{e.message}</span>
              {e.slide != null && (
                <button onClick={() => selectSlide(e.slide!)}>
                  Slide {e.slide + 1}
                  {e.line ? ` · line ${e.line}` : ''}
                </button>
              )}
            </div>
          ))}
          <button className="link" onClick={() => setShowLog(!showLog)}>
            {showLog ? 'Hide' : 'Show'} full log
          </button>
          {c.pdf && <div className="muted small">Showing the last PDF that compiled.</div>}
        </div>
      )}
      {showLog && (
        <pre className="pdf-log" ref={(el) => el && (el.scrollTop = el.scrollHeight)}>
          {c.log.slice(-20000)}
        </pre>
      )}
      <div
        className="pdf-scroll"
        ref={(el) => {
          scroller.current = el;
          (ref as React.MutableRefObject<HTMLDivElement | null>).current = el;
        }}
        onScroll={onScroll}
        onWheel={() => (userScrolled.current = true)}
      >
        {!isDesktop && (
          <div className="pdf-empty">
            <h3>PDF preview needs the desktop app</h3>
            <p>
              In the installed MwTex app (Ubuntu), your slides are compiled offline with your local LaTeX (pdflatex) and the real Beamer PDF is shown here.
            </p>
            <p>In the browser you can compile online instead:</p>
            <button className="pp-button" onClick={openInOverleaf}>
              Compile on Overleaf
            </button>
          </div>
        )}
        {isDesktop && !c.pdf && c.status === 'compiling' && <div className="pdf-empty">Compiling with pdflatex…</div>}
        {Array.from({ length: c.pdf ? pageCount : 0 }, (_, k) => {
          const p = k + 1;
          const isCur = curPage !== null && nextPage !== null && p >= curPage && p < nextPage;
          return (
            <div
              key={k}
              className={`pdf-page ${isCur ? 'current' : ''}`}
              title="Click to go to this slide"
              onClick={() => {
                const s = slideOfPage(c.slidePages, p);
                if (s !== null) selectSlide(s);
              }}
            >
              <canvas ref={(el) => (canvases.current[k] = el)} />
              <span className="pdf-page-no">{p}</span>
            </div>
          );
        })}
      </div>
    </aside>
  );
}

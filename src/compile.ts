// PDF compilation (desktop app: local pdflatex) and the state shown by the PDF panel.
import { useSyncExternalStore } from 'react';
import { desktop } from './desktop';
import { parseSlidePages, serializeDeck } from './latex/serialize';
import { usedAssetNames } from './model/deck';
import type { Deck } from './model/types';

export interface LatexError {
  line: number | null;
  slide: number | null; // slide index
  message: string;
}

export interface CompileState {
  status: 'idle' | 'compiling' | 'ok' | 'error' | 'unavailable';
  pdf: Uint8Array | null; // last successful PDF
  slidePages: Map<number, number>;
  errors: LatexError[];
  log: string;
  ms: number;
  stale: boolean; // deck changed since the last compile
  version: number; // increments on every new PDF
}

let st: CompileState = {
  status: desktop ? 'idle' : 'unavailable',
  pdf: null,
  slidePages: new Map(),
  errors: [],
  log: '',
  ms: 0,
  stale: true,
  version: 0,
};
const ls = new Set<() => void>();
function set(p: Partial<CompileState>) {
  st = { ...st, ...p };
  ls.forEach((l) => l());
}
export function useCompile(): CompileState {
  return useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => st,
  );
}
export function getCompileState() {
  return st;
}
export function markStale() {
  if (!st.stale) set({ stale: true });
}

export function parseErrors(log: string, slideLines: number[]): LatexError[] {
  const errs: LatexError[] = [];
  const lines = log.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    // -file-line-error format: ./main.tex:123: message
    let m = l.match(/^(?:.*\/)?main\.tex:(\d+): (.*)$/);
    if (m && m[2].includes("==> Fatal error")) continue;
    let line: number | null = null;
    let msg: string | null = null;
    if (m) {
      line = Number(m[1]);
      msg = m[2];
    } else if (l.startsWith('! ')) {
      msg = l.slice(2);
      for (let k = i + 1; k < Math.min(lines.length, i + 12); k++) {
        m = lines[k].match(/^l\.(\d+)/);
        if (m) {
          line = Number(m[1]);
          break;
        }
      }
    }
    if (msg == null) continue;
    let slide: number | null = null;
    if (line != null) {
      for (let s = 0; s < slideLines.length; s++) if (slideLines[s] <= line) slide = s;
    }
    if (!errs.some((e) => e.message === msg && e.line === line)) errs.push({ line, slide, message: msg });
  }
  return errs.slice(0, 20);
}

let running = false;
let queued: Deck | null = null;

/** Compile the deck with the local pdflatex. Calls made while compiling are coalesced. */
export async function compileDeck(deck: Deck): Promise<void> {
  if (!desktop) {
    set({ status: 'unavailable' });
    return;
  }
  if (running) {
    queued = deck;
    return;
  }
  running = true;
  set({ status: 'compiling', stale: false });
  try {
    const { tex, slideLines } = serializeDeck(deck, { marks: true });
    const assets: Record<string, string> = {};
    for (const n of usedAssetNames(deck)) if (deck.assets[n]) assets[n] = deck.assets[n];
    const r = await desktop.compile({ tex, assets, passes: 2 });
    if (r.ok && r.pdf) {
      set({
        status: 'ok',
        pdf: new Uint8Array(r.pdf),
        slidePages: parseSlidePages(r.aux),
        errors: [],
        log: r.log,
        ms: r.ms,
        version: st.version + 1,
      });
    } else {
      const errors = r.missing ? [{ line: null, slide: null, message: r.log }] : parseErrors(r.log, slideLines);
      set({ status: 'error', errors: errors.length ? errors : [{ line: null, slide: null, message: 'LaTeX failed. See the log.' }], log: r.log, ms: r.ms });
    }
  } catch (e) {
    set({ status: 'error', errors: [{ line: null, slide: null, message: String((e as Error).message) }] });
  } finally {
    running = false;
    if (queued) {
      const d = queued;
      queued = null;
      void compileDeck(d);
    }
  }
}

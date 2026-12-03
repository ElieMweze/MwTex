import { useSyncExternalStore } from 'react';
import type { Block, Deck, DeckMeta, Slide } from './model/types';
import { blankDeck, cloneBlock, cloneSlide, findBlockContainer, findColumn, newBlock, newSlide, sampleDeck } from './model/deck';

export interface FileInfo {
  name: string;
  handle: FileSystemFileHandle | null;
  /** absolute path on disk (desktop app) */
  path?: string | null;
}

export interface AppState {
  deck: Deck;
  current: number; // index of current slide
  selectedBlock: string | null;
  file: FileInfo;
  dirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  showCode: boolean;
  showPdf: boolean;
  autoCompile: boolean;
  showNotes: boolean;
  presenting: { from: number } | null;
  toast: string | null;
  zoom: number; // 0 = fit
}

const AUTOSAVE_KEY = 'mwtex-autosave-v1';

function loadInitial(): Deck {
  try {
    const s = localStorage.getItem(AUTOSAVE_KEY);
    if (s) {
      const d = JSON.parse(s) as Deck;
      if (d && Array.isArray(d.slides) && d.meta) return d;
    }
  } catch {
    /* ignore */
  }
  return sampleDeck();
}

let state: AppState = {
  deck: loadInitial(),
  current: 0,
  selectedBlock: null,
  file: { name: 'presentation.tex', handle: null },
  dirty: false,
  canUndo: false,
  canRedo: false,
  showCode: false,
  showPdf: false,
  autoCompile: true,
  showNotes: true,
  presenting: null,
  toast: null,
  zoom: 0,
};

const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((l) => l());
}

export function getState(): AppState {
  return state;
}

export function setState(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  emit();
}

export function useApp<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => sel(state),
  );
}

// ------------------------------------------------------------------ history

interface Snap {
  deck: Deck;
  current: number;
}
const past: Snap[] = [];
const future: Snap[] = [];
let lastKey: string | null = null;
let lastTime = 0;

let autosaveTimer: number | undefined;
function scheduleAutosave() {
  window.clearTimeout(autosaveTimer);
  autosaveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(state.deck));
    } catch {
      try {
        // too large (images): save without assets
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ ...state.deck, assets: {} }));
      } catch {
        /* ignore */
      }
    }
  }, 800);
}

/**
 * Apply a mutation to a copy of the deck. `key` coalesces rapid edits
 * of the same thing (typing) into a single undo step.
 */
export function mutate(fn: (d: Deck) => void, key?: string) {
  const prev = state.deck;
  const draft: Deck = {
    meta: { ...prev.meta },
    slides: JSON.parse(JSON.stringify(prev.slides)),
    assets: { ...prev.assets },
  };
  fn(draft);
  const now = Date.now();
  if (!(key && key === lastKey && now - lastTime < 1500)) {
    past.push({ deck: prev, current: state.current });
    if (past.length > 200) past.shift();
  }
  lastKey = key ?? null;
  lastTime = now;
  future.length = 0;
  const current = Math.min(state.current, draft.slides.length - 1);
  state = { ...state, deck: draft, current, dirty: true, canUndo: true, canRedo: false };
  emit();
  scheduleAutosave();
}

export function undo() {
  const s = past.pop();
  if (!s) return;
  future.push({ deck: state.deck, current: state.current });
  lastKey = null;
  state = { ...state, deck: s.deck, current: Math.min(s.current, s.deck.slides.length - 1), dirty: true, canUndo: past.length > 0, canRedo: true, selectedBlock: null };
  emit();
  scheduleAutosave();
}

export function redo() {
  const s = future.pop();
  if (!s) return;
  past.push({ deck: state.deck, current: state.current });
  lastKey = null;
  state = { ...state, deck: s.deck, current: Math.min(s.current, s.deck.slides.length - 1), dirty: true, canUndo: true, canRedo: future.length > 0, selectedBlock: null };
  emit();
  scheduleAutosave();
}

export function loadDeck(deck: Deck, file: FileInfo) {
  past.length = 0;
  future.length = 0;
  lastKey = null;
  state = { ...state, deck, file, current: 0, selectedBlock: null, dirty: false, canUndo: false, canRedo: false };
  emit();
  scheduleAutosave();
}

export function newDocument(sample = false) {
  loadDeck(sample ? sampleDeck() : blankDeck(), { name: 'presentation.tex', handle: null });
}

// ------------------------------------------------------------------ helpers

export function toast(msg: string) {
  setState({ toast: msg });
  window.setTimeout(() => {
    if (state.toast === msg) setState({ toast: null });
  }, 3500);
}

export function currentSlide(): Slide {
  return state.deck.slides[state.current];
}

export function selectSlide(i: number) {
  const n = state.deck.slides.length;
  setState({ current: Math.max(0, Math.min(n - 1, i)), selectedBlock: null });
}

export function selectBlock(id: string | null) {
  if (state.selectedBlock !== id) setState({ selectedBlock: id });
}

export function updateMeta(patch: Partial<DeckMeta>, key?: string) {
  mutate((d) => {
    d.meta = { ...d.meta, ...patch };
  }, key);
}

export function updateSlide(index: number, patch: Partial<Slide>, key?: string) {
  mutate((d) => {
    d.slides[index] = { ...d.slides[index], ...patch };
  }, key);
}

export function updateBlock(blockId: string, patch: Partial<Block>, key?: string) {
  mutate((d) => {
    for (const s of d.slides) {
      const r = findBlockContainer(s.blocks, blockId);
      if (r) {
        r.list[r.index] = { ...r.list[r.index], ...patch } as Block;
        return;
      }
    }
  }, key);
}

export function addSlide(kind: Slide['kind'] = 'frame') {
  const at = state.current + 1;
  const s = newSlide(kind);
  mutate((d) => {
    d.slides.splice(at, 0, s);
  });
  setState({ current: at, selectedBlock: null });
}

export function duplicateSlide(i = state.current) {
  mutate((d) => {
    d.slides.splice(i + 1, 0, cloneSlide(d.slides[i]));
  });
  setState({ current: i + 1 });
}

export function deleteSlide(i = state.current) {
  if (state.deck.slides.length <= 1) {
    toast('A presentation needs at least one slide.');
    return;
  }
  mutate((d) => {
    d.slides.splice(i, 1);
  });
  setState({ current: Math.max(0, Math.min(i, state.deck.slides.length - 1)), selectedBlock: null });
}

export function moveSlide(from: number, to: number) {
  if (from === to || to < 0 || to >= state.deck.slides.length) return;
  mutate((d) => {
    const [s] = d.slides.splice(from, 1);
    d.slides.splice(to, 0, s);
  });
  setState({ current: to });
}

/** Insert a block after the selected one (same container), or at the end of the current slide. */
export function insertBlock(block: Block) {
  const idx = state.current;
  const slide = state.deck.slides[idx];
  if (slide.kind !== 'frame') {
    // convert to a new frame after this one
    const s = newSlide('frame');
    s.blocks = [block];
    mutate((d) => {
      d.slides.splice(idx + 1, 0, s);
    });
    setState({ current: idx + 1, selectedBlock: block.id });
    return;
  }
  const sel = state.selectedBlock;
  mutate((d) => {
    const blocks = d.slides[idx].blocks;
    const col = sel ? findColumn(blocks, sel) : null;
    const r = sel && !col ? findBlockContainer(blocks, sel) : null;
    if (col) col.blocks.push(block);
    else if (r) r.list.splice(r.index + 1, 0, block);
    else blocks.push(block);
  });
  setState({ selectedBlock: block.id });
}

export function insertNewBlock(type: Block['type'], opts: Parameters<typeof newBlock>[1] = {}) {
  insertBlock(newBlock(type, opts));
}

export function deleteBlock(id: string) {
  mutate((d) => {
    for (const s of d.slides) {
      const r = findBlockContainer(s.blocks, id);
      if (r) {
        r.list.splice(r.index, 1);
        return;
      }
    }
  });
  setState({ selectedBlock: null });
}

export function duplicateBlock(id: string) {
  let newId: string | null = null;
  mutate((d) => {
    for (const s of d.slides) {
      const r = findBlockContainer(s.blocks, id);
      if (r) {
        const c = cloneBlock(r.list[r.index]);
        newId = c.id;
        r.list.splice(r.index + 1, 0, c);
        return;
      }
    }
  });
  if (newId) setState({ selectedBlock: newId });
}

export function moveBlock(id: string, delta: number) {
  mutate((d) => {
    for (const s of d.slides) {
      const r = findBlockContainer(s.blocks, id);
      if (r) {
        const to = r.index + delta;
        if (to < 0 || to >= r.list.length) return;
        const [b] = r.list.splice(r.index, 1);
        r.list.splice(to, 0, b);
        return;
      }
    }
  });
}

export function addAsset(name: string, dataUrl: string): string {
  let n = name;
  const base = name.replace(/\.[^.]+$/, '');
  const ext = name.match(/\.[^.]+$/)?.[0] ?? '';
  let k = 1;
  while (state.deck.assets[n] && state.deck.assets[n] !== dataUrl) n = `${base}-${k++}${ext}`;
  mutate((d) => {
    d.assets = { ...d.assets, [n]: dataUrl };
  });
  return n;
}

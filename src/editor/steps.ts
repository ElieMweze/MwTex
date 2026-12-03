import type { Block, Slide } from '../model/types';

export interface StepInfo {
  /** first overlay step on which a block is visible */
  blockFrom: Map<string, number>;
  /** per text block: step of each <li> (document order), when revealed one by one */
  itemSteps: Map<string, number[]>;
  total: number;
}

/** Mimic beamer's overlay counter for \pause and [<+->] lists. */
export function computeSteps(slide: Slide): StepInfo {
  const info: StepInfo = { blockFrom: new Map(), itemSteps: new Map(), total: 1 };
  if (slide.kind !== 'frame') return info;
  let c = 1; // beamerpauses
  let base = 1; // visibility of ordinary content
  const countItems = (html: string) => (html.match(/<li[\s>]/g) ?? []).length;
  const walk = (blocks: Block[]) => {
    for (const b of blocks) {
      if (b.type === 'pause') {
        c += 1;
        base = c;
        info.blockFrom.set(b.id, base);
        continue;
      }
      info.blockFrom.set(b.id, base);
      if (b.type === 'text' && b.reveal) {
        const n = countItems(b.html);
        const steps: number[] = [];
        for (let k = 0; k < n; k++) steps.push(c++);
        info.itemSteps.set(b.id, steps);
        if (n) info.total = Math.max(info.total, c - 1);
      }
      if (b.type === 'columns') b.columns.forEach((col) => walk(col.blocks));
      info.total = Math.max(info.total, base);
    }
  };
  walk(slide.blocks);
  return info;
}

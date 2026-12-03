import type {
  Block,
  BlockType,
  BoxVariant,
  Column,
  Deck,
  DeckMeta,
  Slide,
  SlideKind,
} from './types';
import { rawChip } from '../latex/inline';

let counter = 0;
export function uid(prefix = 'id'): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

export function defaultMeta(): DeckMeta {
  return {
    title: 'My Presentation',
    shortTitle: '',
    subtitle: 'Made with MwTex',
    author: 'Your Name',
    shortAuthor: '',
    institute: 'Your Institution',
    date: rawChip('\\today'),
    theme: 'Madrid',
    colorTheme: '',
    fontTheme: '',
    aspectRatio: '169',
    fontSize: 11,
    navigationSymbols: false,
    outlineAtSections: false,
    extraPreamble: '',
  };
}

export function newBlock(type: BlockType, opts: { variant?: BoxVariant; ordered?: boolean } = {}): Block {
  const id = uid('b');
  switch (type) {
    case 'text':
      if (opts.ordered === true) return { id, type, html: '<ol><li>First item</li><li>Second item</li></ol>', reveal: false, align: 'left' };
      if (opts.ordered === false) return { id, type, html: '<ul><li>First point</li><li>Second point</li></ul>', reveal: false, align: 'left' };
      return { id, type, html: '<p>Click to edit text</p>', reveal: false, align: 'left' };
    case 'box': {
      const variant = opts.variant ?? 'block';
      const title = variant === 'alertblock' ? 'Warning' : variant === 'exampleblock' ? 'Example' : 'Definition';
      return { id, type, variant, title, html: '<p>Block content</p>' };
    }
    case 'math':
      return { id, type, tex: 'E = mc^2', numbered: false };
    case 'image':
      return { id, type, name: '', width: 0.6, caption: '' };
    case 'table':
      return {
        id,
        type,
        rows: [
          ['Header 1', 'Header 2', 'Header 3'],
          ['a', 'b', 'c'],
          ['d', 'e', 'f'],
        ],
        header: true,
        borders: true,
        align: 'ccc',
      };
    case 'code':
      return { id, type, code: 'def hello():\n    print("Hello, Beamer!")', language: 'Python' };
    case 'columns':
      return {
        id,
        type,
        columns: [newColumn(0.48, [newBlock('text')]), newColumn(0.48, [newBlock('text')])],
      };
    case 'pause':
      return { id, type };
    case 'raw':
      return { id, type, tex: '% raw LaTeX\n\\centering\\Large Hello' };
  }
}

export function newColumn(width: number, blocks: Block[] = []): Column {
  return { id: uid('c'), width, blocks };
}

export function newSlide(kind: SlideKind = 'frame', title = ''): Slide {
  const slide: Slide = {
    id: uid('s'),
    kind,
    title,
    subtitle: '',
    blocks: [],
    notes: '',
    showPage: true,
    options: '',
  };
  if (kind === 'frame') {
    if (!title) slide.title = 'Slide title';
    slide.blocks = [newBlock('text', { ordered: false })];
  }
  if (kind === 'section' && !title) slide.title = 'New section';
  if (kind === 'outline' && !title) slide.title = 'Outline';
  return slide;
}

export function sampleDeck(): Deck {
  const s1 = newSlide('title');
  const s2 = newSlide('outline', 'Outline');
  const s3 = newSlide('section', 'Introduction');
  const s4 = newSlide('frame', 'Welcome to MwTex');
  s4.blocks = [
    {
      id: uid('b'),
      type: 'text',
      html:
        '<p>MwTex edits <b>LaTeX Beamer</b> slides the way you edit <i>PowerPoint</i>:</p>' +
        '<ul><li>Click any text to edit it</li><li>Use the ribbon to insert blocks, equations, images and tables</li>' +
        '<li>Inline math works too: $e^{i\\pi} + 1 = 0$</li><li>Save as a real <font color="#c0392b">.tex</font> file</li></ul>',
      reveal: true,
      align: 'left',
    },
  ];
  s4.notes = 'Speaker notes are exported with \\note{}.';
  const s5 = newSlide('frame', 'Mathematics');
  s5.subtitle = 'Equations and blocks';
  s5.blocks = [
    { id: uid('b'), type: 'box', variant: 'block', title: 'Theorem (Pythagoras)', html: '<p>For a right triangle with legs $a$, $b$ and hypotenuse $c$:</p>' },
    { id: uid('b'), type: 'math', tex: 'a^2 + b^2 = c^2', numbered: true },
    { id: uid('b'), type: 'pause' },
    { id: uid('b'), type: 'box', variant: 'exampleblock', title: 'Example', html: '<p>$3^2 + 4^2 = 9 + 16 = 25 = 5^2$</p>' },
  ];
  const s6 = newSlide('section', 'Layouts');
  const s7 = newSlide('frame', 'Two columns');
  s7.blocks = [
    {
      id: uid('b'),
      type: 'columns',
      columns: [
        newColumn(0.48, [
          { id: uid('b'), type: 'text', html: '<p><b>Left column</b></p><ol><li>Columns map to <code>\\begin{columns}</code></li><li>Widths are adjustable</li></ol>', reveal: false, align: 'left' },
        ]),
        newColumn(0.48, [
          { id: uid('b'), type: 'box', variant: 'alertblock', title: 'Remember', html: '<p>Everything you see is saved as plain Beamer code.</p>' },
        ]),
      ],
    },
    {
      id: uid('b'),
      type: 'table',
      rows: [
        ['Feature', 'PowerPoint', 'MwTex'],
        ['Easy editing', 'Yes', 'Yes'],
        ['Beautiful math', 'No', 'Yes'],
      ],
      header: true,
      borders: true,
      align: 'lcc',
    },
  ];
  const s8 = newSlide('frame', 'Code');
  s8.blocks = [newBlock('code')];
  return {
    meta: defaultMeta(),
    slides: [s1, s2, s3, s4, s5, s6, s7, s8],
    assets: {},
  };
}

export function blankDeck(): Deck {
  return { meta: defaultMeta(), slides: [newSlide('title')], assets: {} };
}

/** Deep clone with fresh ids (for duplicate). */
export function cloneBlock(b: Block): Block {
  const c = JSON.parse(JSON.stringify(b)) as Block;
  const refresh = (x: Block) => {
    x.id = uid('b');
    if (x.type === 'columns') {
      x.columns.forEach((col) => {
        col.id = uid('c');
        col.blocks.forEach(refresh);
      });
    }
  };
  refresh(c);
  return c;
}

export function cloneSlide(s: Slide): Slide {
  const c = JSON.parse(JSON.stringify(s)) as Slide;
  c.id = uid('s');
  c.blocks = s.blocks.map(cloneBlock);
  return c;
}

/** Walk all blocks (including nested in columns). */
export function walkBlocks(blocks: Block[], fn: (b: Block, parent: Block[]) => void) {
  for (const b of blocks) {
    fn(b, blocks);
    if (b.type === 'columns') b.columns.forEach((c) => walkBlocks(c.blocks, fn));
  }
}

/** Find the array that contains block `id`, and its index. */
export function findBlockContainer(blocks: Block[], id: string): { list: Block[]; index: number } | null {
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.id === id) return { list: blocks, index: i };
    if (b.type === 'columns') {
      for (const c of b.columns) {
        const r = findBlockContainer(c.blocks, id);
        if (r) return r;
      }
    }
  }
  return null;
}

export function findBlock(blocks: Block[], id: string): Block | null {
  const r = findBlockContainer(blocks, id);
  return r ? r.list[r.index] : null;
}

export function usedAssetNames(deck: Deck): Set<string> {
  const names = new Set<string>();
  deck.slides.forEach((s) =>
    walkBlocks(s.blocks, (b) => {
      if (b.type === 'image' && b.name) names.add(b.name);
    }),
  );
  return names;
}

export function slideHasFragile(s: Slide): boolean {
  let f = false;
  walkBlocks(s.blocks, (b) => {
    if (b.type === 'code') f = true;
    if (b.type === 'raw' && /\\begin\{(verbatim|lstlisting|minted)\}|\\verb/.test(b.tex)) f = true;
  });
  return f;
}

export function findColumn(blocks: Block[], id: string): Column | null {
  for (const b of blocks) {
    if (b.type === 'columns') {
      for (const c of b.columns) {
        if (c.id === id) return c;
        const r = findColumn(c.blocks, id);
        if (r) return r;
      }
    }
  }
  return null;
}

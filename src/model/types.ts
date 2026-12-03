// MwTex document model. A Deck maps 1:1 onto a Beamer .tex file.

export type AspectRatio = '43' | '169' | '1610' | '149' | '54' | '32';

export interface DeckMeta {
  title: string;
  shortTitle: string;
  subtitle: string;
  author: string;
  shortAuthor: string;
  institute: string;
  date: string; // raw LaTeX, e.g. \today
  theme: string;
  colorTheme: string; // '' = theme default
  fontTheme: string; // '' = default
  aspectRatio: AspectRatio;
  fontSize: number; // 8..20 pt
  navigationSymbols: boolean;
  outlineAtSections: boolean;
  extraPreamble: string; // extra preamble lines preserved verbatim
}

export type BoxVariant = 'block' | 'alertblock' | 'exampleblock';

export interface BaseBlock {
  id: string;
}

/** Rich text: paragraphs and (nested) bullet / numbered lists, stored as a small HTML subset. */
export interface TextBlock extends BaseBlock {
  type: 'text';
  html: string;
  /** Reveal list items one by one (beamer overlay <+->). */
  reveal: boolean;
  align: 'left' | 'center' | 'right';
}

export interface BoxBlock extends BaseBlock {
  type: 'box';
  variant: BoxVariant;
  title: string; // inline html
  html: string; // rich html
}

export interface MathBlock extends BaseBlock {
  type: 'math';
  tex: string;
  numbered: boolean;
}

export interface ImageBlock extends BaseBlock {
  type: 'image';
  /** file name used in the .tex (\includegraphics{images/<name>}) */
  name: string;
  width: number; // fraction of \linewidth, 0.1..1
  caption: string; // inline html, may be empty
}

export interface TableBlock extends BaseBlock {
  type: 'table';
  rows: string[][]; // inline html per cell
  header: boolean;
  borders: boolean;
  align: string; // one char per column: l c r
}

export interface CodeBlock extends BaseBlock {
  type: 'code';
  code: string;
  language: string;
}

export interface Column {
  id: string;
  width: number; // fraction of \textwidth
  blocks: Block[];
}

export interface ColumnsBlock extends BaseBlock {
  type: 'columns';
  columns: Column[];
}

export interface PauseBlock extends BaseBlock {
  type: 'pause';
}

export interface RawBlock extends BaseBlock {
  type: 'raw';
  tex: string;
}

export type Block =
  | TextBlock
  | BoxBlock
  | MathBlock
  | ImageBlock
  | TableBlock
  | CodeBlock
  | ColumnsBlock
  | PauseBlock
  | RawBlock;

export type BlockType = Block['type'];

export type SlideKind = 'title' | 'frame' | 'section' | 'outline';

export interface Slide {
  id: string;
  kind: SlideKind;
  title: string; // inline html (frame title / section name)
  subtitle: string; // inline html (frame subtitle)
  blocks: Block[];
  notes: string; // plain text speaker notes -> \note{}
  /** for section slides: whether a \sectionpage frame is shown */
  showPage: boolean;
  /** extra frame options, e.g. "plain", "allowframebreaks" */
  options: string;
}

export interface Deck {
  meta: DeckMeta;
  slides: Slide[];
  /** image name -> data URL */
  assets: Record<string, string>;
}

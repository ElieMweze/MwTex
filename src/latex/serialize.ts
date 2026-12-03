import type { Block, Deck, Slide } from '../model/types';
import { slideHasFragile, walkBlocks } from '../model/deck';
import { escapeLatexPlain, htmlToLatexFlow, htmlToLatexInline } from './inline';
import { indent } from './reader';

export const MWTEX_MARK = '% Created with MwTex - https://github.com/ElieMweze/MwTex';
export const ASSET_PREFIX = '%%MWTEX-ASSET ';

export interface SerializeOptions {
  /** embed image data after \end{document} so MwTex can reopen a single .tex file */
  embedAssets?: boolean;
  /** compile-only: add \mwtexmark{i} so the PDF page of each slide can be found */
  marks?: boolean;
}

/** Parse `\mwtexpage{slide}{page}` lines from a .aux file → slide index -> 1-based page. */
export function parseSlidePages(aux: string): Map<number, number> {
  const m = new Map<number, number>();
  for (const x of aux.matchAll(/\\mwtexpage\{(\d+)\}\{(\d+)\}/g)) {
    const s = Number(x[1]);
    if (!m.has(s)) m.set(s, Number(x[2]));
  }
  return m;
}

export interface SerializeResult {
  tex: string;
  /** 1-based line where each slide starts */
  slideLines: number[];
}

const fmt = (n: number) => String(Math.round(n * 100) / 100).replace(/^0\./, '0.');

function usesListings(deck: Deck): boolean {
  let used = false;
  deck.slides.forEach((s) => walkBlocks(s.blocks, (b) => {
    if (b.type === 'code') used = true;
  }));
  return used;
}

export function serializePreamble(deck: Deck): string {
  const m = deck.meta;
  const opts: string[] = [];
  if (m.aspectRatio !== '43') opts.push(`aspectratio=${m.aspectRatio}`);
  if (m.fontSize && m.fontSize !== 11) opts.push(`${m.fontSize}pt`);
  const L: string[] = [];
  L.push(MWTEX_MARK);
  L.push(`\\documentclass${opts.length ? `[${opts.join(',')}]` : ''}{beamer}`);
  L.push('');
  L.push(`\\usetheme{${m.theme || 'default'}}`);
  if (m.colorTheme) L.push(`\\usecolortheme{${m.colorTheme}}`);
  if (m.fontTheme) L.push(`\\usefonttheme{${m.fontTheme}}`);
  if (!m.navigationSymbols) L.push('\\setbeamertemplate{navigation symbols}{}');
  L.push('');
  L.push('\\usepackage[utf8]{inputenc}');
  L.push('\\usepackage[T1]{fontenc}');
  L.push('\\usepackage{lmodern}');
  L.push('\\usepackage{amsmath,amssymb}');
  L.push('\\usepackage{graphicx}');
  if (usesListings(deck)) {
    L.push('\\usepackage{listings}');
    L.push(
      '\\lstset{basicstyle=\\ttfamily\\small,keywordstyle=\\color{blue!70!black}\\bfseries,commentstyle=\\color{green!50!black},stringstyle=\\color{red!60!black},showstringspaces=false,breaklines=true,frame=single,backgroundcolor=\\color{gray!8}}',
    );
  }
  if (m.extraPreamble.trim()) {
    L.push('');
    L.push(m.extraPreamble.trim());
  }
  L.push('');
  const short = (s: string) => (s ? `[${htmlToLatexInline(s)}]` : '');
  L.push(`\\title${short(m.shortTitle)}{${htmlToLatexInline(m.title)}}`);
  if (htmlToLatexInline(m.subtitle)) L.push(`\\subtitle{${htmlToLatexInline(m.subtitle)}}`);
  L.push(`\\author${short(m.shortAuthor)}{${htmlToLatexInline(m.author)}}`);
  if (htmlToLatexInline(m.institute)) L.push(`\\institute{${htmlToLatexInline(m.institute)}}`);
  L.push(`\\date{${htmlToLatexInline(m.date)}}`);
  if (m.outlineAtSections) {
    L.push('');
    L.push('\\AtBeginSection[]{');
    L.push('  \\begin{frame}{Outline}');
    L.push('    \\tableofcontents[currentsection]');
    L.push('  \\end{frame}');
    L.push('}');
  }
  return L.join('\n');
}

export function serializeBlock(b: Block, reveal = false): string {
  switch (b.type) {
    case 'text': {
      const body = htmlToLatexFlow(b.html, { reveal: b.reveal || reveal });
      if (!body) return '';
      if (b.align === 'center') return `\\begin{center}\n${indent(body)}\n\\end{center}`;
      if (b.align === 'right') return `\\begin{flushright}\n${indent(body)}\n\\end{flushright}`;
      return body;
    }
    case 'box': {
      const body = htmlToLatexFlow(b.html);
      return `\\begin{${b.variant}}{${htmlToLatexInline(b.title)}}\n${indent(body)}\n\\end{${b.variant}}`;
    }
    case 'math': {
      const env = b.numbered ? 'equation' : 'equation*';
      const tex = b.tex.trim();
      return `\\begin{${env}}\n${indent(tex)}\n\\end{${env}}`;
    }
    case 'image': {
      const path = b.name || 'example-image';
      const inc = `\\includegraphics[width=${fmt(b.width)}\\linewidth]{${path}}`;
      const cap = htmlToLatexInline(b.caption);
      if (cap) return `\\begin{figure}\n  \\centering\n  ${inc}\n  \\caption{${cap}}\n\\end{figure}`;
      return `\\begin{center}\n  ${inc}\n\\end{center}`;
    }
    case 'table': {
      const cols = Math.max(1, ...b.rows.map((r) => r.length));
      let align = (b.align || '').replace(/[^lcr]/g, '');
      while (align.length < cols) align += 'c';
      align = align.slice(0, cols);
      const spec = b.borders ? `|${align.split('').join('|')}|` : align;
      const L: string[] = [`\\begin{tabular}{${spec}}`];
      if (b.borders) L.push('  \\hline');
      b.rows.forEach((row, ri) => {
        const cells: string[] = [];
        for (let k = 0; k < cols; k++) {
          let c = htmlToLatexInline(row[k] ?? '');
          if (b.header && ri === 0 && c) c = `\\textbf{${c}}`;
          cells.push(c);
        }
        L.push(`  ${cells.join(' & ')} \\\\`);
        if (b.borders || (b.header && ri === 0)) L.push('  \\hline');
      });
      L.push('\\end{tabular}');
      return `\\begin{center}\n${indent(L.join('\n'))}\n\\end{center}`;
    }
    case 'code': {
      const lang = b.language && b.language !== 'None' ? `[language=${b.language}]` : '';
      return `\\begin{lstlisting}${lang}\n${b.code.replace(/\s+$/, '')}\n\\end{lstlisting}`;
    }
    case 'columns': {
      const L: string[] = ['\\begin{columns}[T]'];
      for (const col of b.columns) {
        L.push(`  \\begin{column}{${fmt(col.width)}\\textwidth}`);
        const inner = col.blocks.map((x) => serializeBlock(x, reveal)).filter(Boolean).join('\n\n');
        if (inner) L.push(indent(inner, '    '));
        L.push('  \\end{column}');
      }
      L.push('\\end{columns}');
      return L.join('\n');
    }
    case 'pause':
      return '\\pause';
    case 'raw':
      return b.tex.replace(/\s+$/, '');
  }
}

function notesTex(notes: string): string {
  if (!notes.trim()) return '';
  const body = notes
    .trim()
    .split(/\n/)
    .map((l) => escapeLatexPlain(l))
    .join('\\par\n  ');
  return `\\note{\n  ${body}\n}`;
}

export function serializeSlide(s: Slide, deck: Deck): string {
  const notes = notesTex(s.notes);
  const withNotes = (frame: string) => (notes ? `${frame}\n${notes}` : frame);
  const opts = s.options
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o && o !== 'subsection' && o !== 'mwtex-loose');
  if (s.options.includes('mwtex-loose')) return s.blocks.map((b) => serializeBlock(b)).join('\n\n');
  switch (s.kind) {
    case 'title': {
      const o = opts.length ? `[${opts.join(',')}]` : '';
      return withNotes(`\\begin{frame}${o}\n  \\titlepage\n\\end{frame}`);
    }
    case 'outline': {
      const o = opts.length ? `[${opts.join(',')}]` : '';
      const t = htmlToLatexInline(s.title);
      return withNotes(`\\begin{frame}${o}${t ? `{${t}}` : ''}\n  \\tableofcontents\n\\end{frame}`);
    }
    case 'section': {
      const cmd = s.options.includes('subsection') ? 'subsection' : 'section';
      const head = `\\${cmd}{${htmlToLatexInline(s.title)}}`;
      if (!s.showPage) return head;
      const page = cmd === 'subsection' ? '\\subsectionpage' : '\\sectionpage';
      return withNotes(`${head}\n\\begin{frame}\n  ${page}\n\\end{frame}`);
    }
    case 'frame': {
      if (slideHasFragile(s) && !opts.includes('fragile')) opts.unshift('fragile');
      const o = opts.length ? `[${opts.join(',')}]` : '';
      const title = htmlToLatexInline(s.title);
      const sub = htmlToLatexInline(s.subtitle);
      const L: string[] = [];
      L.push(`\\begin{frame}${o}${title || sub ? `{${title}}` : ''}${sub ? `{${sub}}` : ''}`);
      const body = s.blocks.map((b) => serializeBlock(b)).filter(Boolean).join('\n\n');
      if (body) L.push(indent(body));
      L.push('\\end{frame}');
      void deck;
      return withNotes(L.join('\n'));
    }
  }
}

export function serializeDeck(deck: Deck, opts: SerializeOptions = {}): SerializeResult {
  const parts: string[] = [];
  let pre = serializePreamble(deck);
  if (opts.marks) {
    // compile-only: record the PDF page of every slide in the .aux file
    pre = pre.replace(
      /^(\\documentclass.*)$/m,
      '$1\n\\makeatletter\\def\\mwtexpage#1#2{}\\newcommand\\mwtexmark[1]{\\only<1>{\\protected@write\\@auxout{}{\\string\\mwtexpage{#1}{\\thepage}}}}\\makeatother',
    );
  }
  parts.push(pre);
  parts.push('');
  parts.push('\\begin{document}');
  parts.push('');
  let text = parts.join('\n');
  const slideLines: number[] = [];
  deck.slides.forEach((s, i) => {
    slideLines.push(text.split('\n').length);
    let st = serializeSlide(s, deck);
    if (opts.marks) st = st.replace(/^(\\begin\{frame\}.*)$/m, `$1\n  \\mwtexmark{${i}}`);
    text += st + '\n\n';
  });
  text += '\\end{document}\n';
  if (opts.embedAssets) {
    const names = Object.keys(deck.assets).filter((n) => deck.assets[n]);
    if (names.length) {
      text += '\n% ---- MwTex embedded images (ignored by LaTeX; use File > Export project for compilation) ----\n';
      for (const n of names) text += `${ASSET_PREFIX}${n} ${deck.assets[n]}\n`;
    }
  }
  return { tex: text, slideLines };
}

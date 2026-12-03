// Conversion between the editor's rich-text HTML subset and LaTeX.
//
// Conventions inside the HTML:
//   - `$...$` in text is inline math (kept literally); `\$` is a literal dollar sign.
//   - <b>, <i>, <u>, <code>, <sup>, <sub>, <a href>, <font color> / style colour
//   - <span class="mw-alert">  -> \alert{}
//   - <span class="mw-raw" data-tex="..."> -> raw LaTeX kept verbatim (non-editable chip)
//   - <p>/<div> paragraphs, <ul>/<ol>/<li> lists (nesting allowed)

import { findEnvEnd, readCommandName, readGroup, readOptional, readOverlay, skipSpaces, splitItems } from './reader';

// ------------------------------------------------------------------ colours

export const XCOLOR_NAMES: Record<string, string> = {
  red: 'FF0000',
  green: '00FF00',
  blue: '0000FF',
  cyan: '00FFFF',
  magenta: 'FF00FF',
  yellow: 'FFFF00',
  black: '000000',
  white: 'FFFFFF',
  gray: '808080',
  darkgray: '404040',
  lightgray: 'BFBFBF',
  brown: 'BF8040',
  lime: 'BFFF00',
  olive: '808000',
  orange: 'FF8000',
  pink: 'FFBFBF',
  purple: 'BF0040',
  teal: '008080',
  violet: '800080',
};

export function normalizeColor(c: string): string | null {
  c = c.trim();
  let m = c.match(/^#?([0-9a-f]{6})$/i);
  if (m) return m[1].toUpperCase();
  m = c.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  if (m) return (m[1] + m[1] + m[2] + m[2] + m[3] + m[3]).toUpperCase();
  m = c.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) return [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('').toUpperCase();
  if (XCOLOR_NAMES[c.toLowerCase()]) return XCOLOR_NAMES[c.toLowerCase()];
  return null;
}

/** Resolve a LaTeX colour spec ({red}, {red!50}, [HTML]{..}, [rgb]{..}) to hex (no #). */
export function latexColorToHex(model: string | null, spec: string): string | null {
  spec = spec.trim();
  if (model) {
    const m = model.trim().toLowerCase();
    if (m === 'html') return normalizeColor(spec);
    if (m === 'rgb') {
      const p = spec.split(',').map(Number);
      if (p.length === 3 && p.every((x) => !isNaN(x)))
        return p.map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
    }
    if (m === 'rgb' || m === 'rgb255') {
      const p = spec.split(',').map(Number);
      if (p.length === 3) return p.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase();
    }
    return null;
  }
  // name!percent!name
  const parts = spec.split('!');
  const base = normalizeColor(parts[0]);
  if (!base) return null;
  if (parts.length >= 2) {
    const pct = Number(parts[1]) / 100;
    const other = parts[2] ? normalizeColor(parts[2]) : 'FFFFFF';
    if (isNaN(pct) || !other) return base;
    const a = hexToRgb(base);
    const b = hexToRgb(other);
    return a
      .map((v, k) => Math.round(v * pct + b[k] * (1 - pct)).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  }
  return base;
}

function hexToRgb(h: string): number[] {
  return [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16));
}

// ------------------------------------------------------------------ escaping

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const TEXT_ESCAPES: Record<string, string> = {
  '&': '\\&',
  '%': '\\%',
  '#': '\\#',
  _: '\\_',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
  '\\': '\\textbackslash{}',
  ' ': '~',
};

/** Escape plain text for LaTeX (no math handling). */
export function escapeLatexPlain(s: string): string {
  let out = '';
  for (const ch of s) out += TEXT_ESCAPES[ch] ?? (ch === '$' ? '\\$' : ch);
  return out;
}

/** Reverse of escapeLatexPlain for simple strings (notes, file names). */
export function unescapeLatexPlain(s: string): string {
  return s
    .replace(/\\textbackslash\{\}/g, '\\')
    .replace(/\\textasciitilde\{\}/g, '~')
    .replace(/\\textasciicircum\{\}/g, '^')
    .replace(/\\par\s*/g, '\n')
    .replace(/\\\\\s*/g, '\n')
    .replace(/\\([&%#_{}$])/g, '$1')
    .replace(/~/g, ' ');
}

// ------------------------------------------------------------------ HTML -> LaTeX

interface Ctx {
  math: boolean;
}

function escapeText(text: string, ctx: Ctx): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\' && text[i + 1] === '$') {
      out += '\\$';
      i++;
      continue;
    }
    if (ch === '$') {
      ctx.math = !ctx.math;
      out += '$';
      continue;
    }
    if (ctx.math) {
      out += ch === '\u00a0' ? ' ' : ch;
      continue;
    }
    if (ch === '\u00a0') {
      // browsers insert non-breaking spaces at text edges and in runs of spaces while typing;
      // only a nbsp between two ordinary characters is a deliberate tie (~)
      const prev = text[i - 1];
      const next = text[i + 1];
      const tie = prev !== undefined && next !== undefined && !/\s/.test(prev) && !/\s/.test(next);
      out += tie ? '~' : ' ';
      continue;
    }
    out += TEXT_ESCAPES[ch] ?? ch;
  }
  return out;
}

function closeMath(s: string, ctx: Ctx): string {
  if (ctx.math) {
    ctx.math = false;
    return s + '$';
  }
  return s;
}

function parseHtml(html: string): HTMLElement {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const div = document.createElement('div');
  div.appendChild(tpl.content);
  return div;
}

function isBold(el: HTMLElement): boolean {
  const t = el.tagName;
  if (t === 'B' || t === 'STRONG') return true;
  const fw = el.style?.fontWeight;
  return fw === 'bold' || fw === '700' || fw === '600' || fw === '800' || fw === '900';
}
function isItalic(el: HTMLElement): boolean {
  return el.tagName === 'I' || el.tagName === 'EM' || el.style?.fontStyle === 'italic';
}
function isUnderline(el: HTMLElement): boolean {
  return el.tagName === 'U' || (el.style?.textDecoration ?? '').includes('underline') || (el.style?.textDecorationLine ?? '').includes('underline');
}
function colorOf(el: HTMLElement): string | null {
  if (el.tagName === 'FONT' && el.getAttribute('color')) return normalizeColor(el.getAttribute('color')!);
  if (el.style?.color) return normalizeColor(el.style.color);
  return null;
}

function inlineNode(node: Node, ctx: Ctx): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeText(node.textContent ?? '', ctx);
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as HTMLElement;
  const tag = el.tagName;
  if (tag === 'BR') return ctx.math ? ' ' : '\\\\ ';
  if (el.classList.contains('mw-raw')) {
    const tex = el.getAttribute('data-tex') ?? '';
    // a control word directly followed by a letter needs a separator
    const next = el.nextSibling?.textContent ?? '';
    return /\\[a-zA-Z@]+$/.test(tex) && /^[a-zA-Z]/.test(next) ? tex + ' ' : tex;
  }
  if (el.classList.contains('mw-math-display')) return el.getAttribute('data-raw') ?? '';
  if (el.classList.contains('mw-math')) {
    // rendered inline math atom
    const src = el.getAttribute('data-tex') ?? '';
    return ctx.math ? src : `$${src}$`;
  }
  const inner = () => Array.from(el.childNodes).map((c) => inlineNode(c, ctx)).join('');
  if (ctx.math) return inner();
  let s = inner();
  if (!s) return '';
  if (tag === 'CODE' || tag === 'TT' || tag === 'KBD') s = `\\texttt{${s}}`;
  if (tag === 'SUP') s = `\\textsuperscript{${s}}`;
  if (tag === 'SUB') s = `\\textsubscript{${s}}`;
  if (tag === 'A' && el.getAttribute('href')) {
    const href = el.getAttribute('href')!.replace(/[%#\\]/g, (c) => '\\' + c);
    s = `\\href{${href}}{${s}}`;
  }
  if (el.classList.contains('mw-alert')) s = `\\alert{${s}}`;
  if (isUnderline(el)) s = `\\underline{${s}}`;
  if (isItalic(el)) s = `\\textit{${s}}`;
  if (isBold(el)) s = `\\textbf{${s}}`;
  const col = colorOf(el);
  if (col) s = `\\textcolor[HTML]{${col}}{${s}}`;
  return s;
}

/** Convert inline HTML (no paragraphs) to LaTeX. */
export function htmlToLatexInline(html: string): string {
  const root = parseHtml(html);
  const ctx: Ctx = { math: false };
  let s = Array.from(root.childNodes).map((n) => inlineNode(n, ctx)).join('');
  s = closeMath(s, ctx);
  return tidyInline(s);
}

function tidyInline(s: string): string {
  return s
    .replace(/[ \t\n]+/g, ' ')
    .replace(/(\\\\ ?)+$/g, '')
    .trim();
}

const BLOCK_TAGS = new Set(['P', 'DIV', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE']);

interface FlowOpts {
  reveal?: boolean;
}

/** Convert rich HTML (paragraphs + lists) to LaTeX body text. */
export function htmlToLatexFlow(html: string, opts: FlowOpts = {}): string {
  const root = parseHtml(html);
  const out: string[] = [];
  flowChildren(root, out, opts, 0);
  // collapse runs of empty paragraphs into \medskip
  const parts: string[] = [];
  for (const p of out) {
    if (p === '') {
      if (parts.length && parts[parts.length - 1] !== '\\medskip') parts.push('\\medskip');
    } else parts.push(p);
  }
  while (parts.length && parts[parts.length - 1] === '\\medskip') parts.pop();
  while (parts.length && parts[0] === '\\medskip') parts.shift();
  return parts.join('\n\n');
}

function flowChildren(parent: Node, out: string[], opts: FlowOpts, depth: number) {
  let line: Node[] = [];
  const flushLine = () => {
    if (!line.length) return;
    const ctx: Ctx = { math: false };
    let s = line.map((n) => inlineNode(n, ctx)).join('');
    s = tidyInline(closeMath(s, ctx));
    out.push(s);
    line = [];
  };
  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as HTMLElement;
      if (el.tagName === 'UL' || el.tagName === 'OL') {
        flushLine();
        out.push(listToLatex(el, opts, depth));
        continue;
      }
      if (BLOCK_TAGS.has(el.tagName) && !el.classList.contains('mw-math-display')) {
        flushLine();
        const before = out.length;
        flowChildren(el, out, opts, depth);
        if (out.length === before) out.push(''); // empty paragraph
        continue;
      }
      if (el.tagName === 'BR') {
        // a <br> ends the current paragraph
        if (line.length) flushLine();
        else if (parent.childNodes.length > 1) out.push('');
        continue;
      }
    }
    if (child.nodeType === Node.TEXT_NODE && !line.length && !(child.textContent ?? '').trim()) continue;
    line.push(child);
  }
  flushLine();
}

function listToLatex(list: HTMLElement, opts: FlowOpts, depth: number): string {
  const env = list.tagName === 'OL' ? 'enumerate' : 'itemize';
  const lines: string[] = [];
  const spec = opts.reveal ? '[<+->]' : '';
  lines.push(`\\begin{${env}}${spec}`);
  for (const child of Array.from(list.childNodes)) {
    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const el = child as HTMLElement;
    if (el.tagName === 'UL' || el.tagName === 'OL') {
      // Chrome nests lists directly inside lists when indenting
      lines.push(indentLines(listToLatex(el, opts, depth + 1)));
      continue;
    }
    const parts: string[] = [];
    flowChildren(el, parts, opts, depth + 1);
    const text = parts.filter((p) => p !== '').join('\n');
    lines.push(indentLines(`\\item ${text}`.trimEnd()));
  }
  lines.push(`\\end{${env}}`);
  return lines.join('\n');
}

function indentLines(s: string): string {
  return s
    .split('\n')
    .map((l) => (l ? '  ' + l : l))
    .join('\n');
}

// ------------------------------------------------------------------ LaTeX -> HTML

const RAW_DISPLAY: Record<string, string> = {
  '\\today': 'today',
  '\\LaTeX': 'LaTeX',
  '\\LaTeX{}': 'LaTeX',
  '\\TeX': 'TeX',
  '\\TeX{}': 'TeX',
  '\\and': '·',
  '\\insertdate': 'date',
};

export function rawChip(tex: string): string {
  const disp = RAW_DISPLAY[tex.trim()] ?? tex;
  return `<span class="mw-raw" contenteditable="false" data-tex="${escapeHtml(tex)}">${escapeHtml(disp)}</span>`;
}

const SIMPLE_SYMBOLS: Record<string, string> = {
  ldots: '…',
  dots: '…',
  textbackslash: '\\',
  textasciitilde: '~',
  textasciicircum: '^',
  textbar: '|',
  textless: '<',
  textgreater: '>',
  textendash: '–',
  textemdash: '—',
  copyright: '©',
  textregistered: '®',
  texttrademark: '™',
  S: '§',
  P: '¶',
  pounds: '£',
  euro: '€',
  ss: 'ß',
  ae: 'æ',
  AE: 'Æ',
  o: 'ø',
  O: 'Ø',
  aa: 'å',
  AA: 'Å',
  quad: '  ',
  qquad: '    ',
};

const ACCENTS: Record<string, string> = {
  "'": '́',
  '`': '̀',
  '^': '̂',
  '"': '̈',
  '~': '̃',
  c: '̧',
};

function wrap(tag: string, inner: string, attrs = ''): string {
  return inner ? `<${tag}${attrs}>${inner}</${tag}>` : '';
}

/** Convert inline LaTeX to HTML. */
export function latexToHtmlInline(src: string): string {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '%') {
      while (i < n && src[i] !== '\n') i++;
      i++;
      continue;
    }
    if (c === '$') {
      // inline math: find closing $
      const dbl = src[i + 1] === '$';
      const delim = dbl ? '$$' : '$';
      let j = i + delim.length;
      while (j < n && !(src.startsWith(delim, j) && src[j - 1] !== '\\')) j++;
      const math = src.slice(i + delim.length, j);
      out += escapeHtml('$' + math.trim() + '$');
      i = j + delim.length;
      continue;
    }
    if (c === '{') {
      const g = readGroup(src, i);
      if (g) {
        out += groupToHtml(g.content);
        i = g.end;
        continue;
      }
      i++;
      continue;
    }
    if (c === '}') {
      i++;
      continue;
    }
    if (c === '~') {
      out += '&nbsp;';
      i++;
      continue;
    }
    if (c === '\n' || c === '\t' || c === '\r') {
      if (!out.endsWith(' ')) out += ' ';
      i++;
      continue;
    }
    if (c === '\\') {
      const nx = src[i + 1];
      if (nx === '(') {
        const k = src.indexOf('\\)', i + 2);
        const math = k >= 0 ? src.slice(i + 2, k) : src.slice(i + 2);
        out += escapeHtml('$' + math.trim() + '$');
        i = k >= 0 ? k + 2 : n;
        continue;
      }
      if (nx === '\\') {
        out += '<br>';
        i += 2;
        if (src[i] === '*') i++;
        const o = readOptional(src, i);
        if (o) i = o.end;
        continue;
      }
      if (nx === '$') {
        out += '\\$';
        i += 2;
        continue;
      }
      if (nx && '%&#_{}'.includes(nx)) {
        out += escapeHtml(nx);
        i += 2;
        continue;
      }
      if (nx === ' ' || nx === ',' || nx === ';' || nx === ':' || nx === '!' || nx === '/' || nx === '@') {
        if (nx === ' ' || nx === ',' || nx === ';' || nx === ':') out += ' ';
        i += 2;
        continue;
      }
      if (nx === '-') {
        i += 2;
        continue;
      }
      if (nx && ACCENTS[nx]) {
        let j = i + 2;
        let letter = '';
        const g = readGroup(src, j);
        if (g) {
          letter = g.content;
          j = g.end;
        } else {
          letter = src[j] ?? '';
          j++;
        }
        out += escapeHtml((letter + ACCENTS[nx]).normalize('NFC'));
        i = j;
        continue;
      }
      const cmd = readCommandName(src, i);
      if (!cmd) {
        i++;
        continue;
      }
      const r = commandToHtml(src, cmd.name, i, cmd.end);
      out += r.html;
      i = r.end;
      continue;
    }
    out += escapeHtml(c);
    i++;
  }
  return out.replace(/ +/g, ' ').trim();
}

function groupToHtml(content: string): string {
  const m = content.match(/^\s*\\(bfseries|bf|itshape|it|em|ttfamily|tt|color)\b/);
  if (!m) return latexToHtmlInline(content);
  const rest = content.slice(m[0].length);
  switch (m[1]) {
    case 'bfseries':
    case 'bf':
      return wrap('b', latexToHtmlInline(rest));
    case 'itshape':
    case 'it':
    case 'em':
      return wrap('i', latexToHtmlInline(rest));
    case 'ttfamily':
    case 'tt':
      return wrap('code', latexToHtmlInline(rest));
    case 'color': {
      let j = 0;
      let model: string | null = null;
      const s = rest;
      const o = readOptional(s, skipSpaces(s, 0));
      if (o) {
        model = o.content;
        j = o.end;
      }
      const g = readGroup(s, skipSpaces(s, j));
      if (g) {
        const hex = latexColorToHex(model, g.content);
        const inner = latexToHtmlInline(s.slice(g.end));
        return hex ? wrap('font', inner, ` color="#${hex}"`) : inner;
      }
      return latexToHtmlInline(rest);
    }
  }
  return latexToHtmlInline(content);
}

function commandToHtml(src: string, name: string, start: number, end: number): { html: string; end: number } {
  const arg = (from: number) => {
    const j = skipSpaces(src, from, false);
    return readGroup(src, j);
  };
  const one = (tag: string, attrs = '') => {
    const g = arg(end);
    if (!g) return { html: '', end };
    return { html: wrap(tag, latexToHtmlInline(g.content), attrs), end: g.end };
  };
  switch (name) {
    case 'textbf':
      return one('b');
    case 'textit':
    case 'emph':
    case 'textsl':
      return one('i');
    case 'underline':
    case 'uline':
      return one('u');
    case 'texttt':
    case 'code':
      return one('code');
    case 'textsuperscript':
      return one('sup');
    case 'textsubscript':
      return one('sub');
    case 'alert': {
      let j = end;
      const ov = readOverlay(src, j);
      if (ov) j = ov.end;
      const g = arg(j);
      if (!g) return { html: '', end: j };
      return { html: wrap('span', latexToHtmlInline(g.content), ' class="mw-alert"'), end: g.end };
    }
    case 'textrm':
    case 'textsf':
    case 'textnormal':
    case 'mbox':
    case 'text': {
      const g = arg(end);
      if (!g) break;
      return { html: latexToHtmlInline(g.content), end: g.end };
    }
    case 'textcolor': {
      let j = end;
      let model: string | null = null;
      const o = readOptional(src, skipSpaces(src, j, false));
      if (o) {
        model = o.content;
        j = o.end;
      }
      const g1 = arg(j);
      if (!g1) break;
      const g2 = arg(g1.end);
      if (!g2) break;
      const hex = latexColorToHex(model, g1.content);
      if (!hex) break;
      return { html: wrap('font', latexToHtmlInline(g2.content), ` color="#${hex}"`), end: g2.end };
    }
    case 'href': {
      const g1 = arg(end);
      if (!g1) break;
      const g2 = arg(g1.end);
      if (!g2) break;
      const href = g1.content.replace(/\\([%#\\])/g, '$1');
      return { html: wrap('a', latexToHtmlInline(g2.content), ` href="${escapeHtml(href)}"`), end: g2.end };
    }
    case 'url': {
      const g1 = arg(end);
      if (!g1) break;
      return { html: `<a href="${escapeHtml(g1.content)}">${escapeHtml(g1.content)}</a>`, end: g1.end };
    }
  }
  if (SIMPLE_SYMBOLS[name] !== undefined) {
    let j = end;
    if (src.startsWith('{}', j)) j += 2;
    return { html: escapeHtml(SIMPLE_SYMBOLS[name]), end: j };
  }
  // Unknown command: keep verbatim as raw chip (command + its arguments)
  let j = end;
  for (;;) {
    const ov = readOverlay(src, j);
    if (ov && /^[\d+\-,.| ]*$/.test(ov.content)) {
      j = ov.end;
      continue;
    }
    const o = src[j] === '[' ? readOptional(src, j) : null;
    if (o) {
      j = o.end;
      continue;
    }
    const g = src[j] === '{' ? readGroup(src, j) : null;
    if (g) {
      j = g.end;
      continue;
    }
    break;
  }
  let tex = src.slice(start, j);
  // keep a following {} or single space delimiter for letter commands with no args
  if (j === end && /[a-zA-Z]$/.test(tex) && src[j] === ' ') {
    // swallow one space (it was the delimiter)
    j++;
  }
  return { html: rawChip(tex), end: j };
}

// ------------------------------------------------------------------ flow LaTeX -> HTML

export interface FlowResult {
  html: string;
  reveal: boolean;
}

const LIST_ENVS = ['itemize', 'enumerate', 'description'];

/** Convert body LaTeX (paragraphs + lists) to rich HTML. */
export function latexToHtmlFlow(src: string): FlowResult {
  const state = { reveal: false };
  const html = flowToHtml(src, state);
  return { html: html || '<p><br></p>', reveal: state.reveal };
}

function flowToHtml(src: string, state: { reveal: boolean }): string {
  let out = '';
  let para = '';
  const flushPara = () => {
    const t = para.trim();
    if (t) {
      if (/^\\(medskip|bigskip|smallskip|vfill|vspace\*?\{[^}]*\})$/.test(t)) out += '<p><br></p>';
      else {
        const inner = latexToHtmlInline(t);
        out += inner ? `<p>${inner}</p>` : '';
      }
    }
    para = '';
  };
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '%' && src[i - 1] !== '\\') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (c === '\n') {
      // blank line -> paragraph break
      let j = i + 1;
      while (j < src.length && (src[j] === ' ' || src[j] === '\t' || src[j] === '\r')) j++;
      if (src[j] === '\n') {
        flushPara();
        i = j + 1;
        continue;
      }
      para += '\n';
      i++;
      continue;
    }
    if (c === '{') {
      const g = readGroup(src, i);
      if (g) {
        para += src.slice(i, g.end);
        i = g.end;
        continue;
      }
    }
    if (c === '$') {
      // copy math verbatim, so a `\begin` inside math is not mistaken
      const dbl = src[i + 1] === '$';
      const delim = dbl ? '$$' : '$';
      let j = i + delim.length;
      while (j < src.length && !(src.startsWith(delim, j) && src[j - 1] !== '\\')) j++;
      para += src.slice(i, j + delim.length);
      i = j + delim.length;
      continue;
    }
    if (c === '\\') {
      if (src.startsWith('\\begin{', i)) {
        const g = readGroup(src, i + 6);
        if (g && LIST_ENVS.includes(g.content)) {
          const e = findEnvEnd(src, g.end, g.content);
          if (e) {
            flushPara();
            out += listToHtml(g.content, src.slice(g.end, e.bodyEnd), state);
            i = e.end;
            continue;
          }
        }
        if (g && (g.content === 'center' || g.content === 'flushleft' || g.content === 'flushright')) {
          const e = findEnvEnd(src, g.end, g.content);
          if (e) {
            flushPara();
            out += flowToHtml(src.slice(g.end, e.bodyEnd), state);
            i = e.end;
            continue;
          }
        }
        if (g) {
          // any other environment: keep verbatim as its own raw paragraph
          const e = findEnvEnd(src, g.end, g.content);
          if (e) {
            flushPara();
            out += `<p>${rawChip(src.slice(i, e.end).trim())}</p>`;
            i = e.end;
            continue;
          }
        }
      }
      if (src.startsWith('\\[', i)) {
        const k = src.indexOf('\\]', i + 2);
        if (k >= 0) {
          flushPara();
          out += `<p>${rawChip(src.slice(i, k + 2).trim())}</p>`;
          i = k + 2;
          continue;
        }
      }
      if (src.startsWith('\\par', i) && !/[a-zA-Z]/.test(src[i + 4] ?? '')) {
        flushPara();
        i += 4;
        continue;
      }
      const m = src.slice(i).match(/^\\(medskip|bigskip|smallskip|vfill)\b|^\\vspace\*?\{[^}]*\}/);
      if (m) {
        flushPara();
        out += '<p><br></p>';
        i += m[0].length;
        continue;
      }
      // copy command (and escaped char) verbatim
      para += src.slice(i, i + 2);
      i += 2;
      continue;
    }
    para += c;
    i++;
  }
  flushPara();
  return out;
}

function listToHtml(env: string, body: string, state: { reveal: boolean }): string {
  let b = body;
  // overlay spec on the environment: \begin{itemize}[<+->] or <+->
  const lead = b.match(/^\s*(\[<[^>]*>\]|<[^>]*>)/);
  if (lead) {
    if (lead[1].includes('+')) state.reveal = true;
    b = b.slice(lead[0].length);
  } else {
    const opt = b.match(/^\s*\[[^\]]*\]/);
    if (opt) b = b.slice(opt[0].length);
  }
  const { items } = splitItems(b);
  const tag = env === 'enumerate' ? 'ol' : 'ul';
  let html = `<${tag}>`;
  for (const it of items) {
    if (it.spec.includes('+')) state.reveal = true;
    const inner = flowToHtml(it.body, state);
    // unwrap a single paragraph
    const single = inner.match(/^<p>([\s\S]*?)<\/p>((?:<[uo]l>[\s\S]*)?)$/);
    let li: string;
    if (single && !single[1].includes('<p>')) li = single[1] + single[2];
    else li = inner.replace(/<\/p><p>/g, '<br>').replace(/<\/?p>/g, '');
    html += `<li>${li || '<br>'}</li>`;
  }
  html += `</${tag}>`;
  return html;
}

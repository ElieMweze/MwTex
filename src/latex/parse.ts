import type { Block, BoxVariant, Column, Deck, DeckMeta, Slide } from '../model/types';
import { defaultMeta, uid } from '../model/deck';
import { latexToHtmlFlow, latexToHtmlInline, unescapeLatexPlain } from './inline';
import {
  dedent,
  findEnvEnd,
  readCommandName,
  readGroup,
  readOptional,
  readOverlay,
  skipSpaces,
} from './reader';
import { ASSET_PREFIX } from './serialize';

export interface ParseResult {
  deck: Deck;
  warnings: string[];
}

// Preamble lines that MwTex regenerates itself.
const GENERATED_PACKAGES = new Set(['inputenc', 'fontenc', 'lmodern', 'amsmath', 'amssymb', 'graphicx', 'listings', 'amsmath,amssymb', 'xcolor', 'hyperref']);

/** Split the preamble into top-level statements (balanced braces). */
function preambleStatements(pre: string): string[] {
  const stmts: string[] = [];
  let cur = '';
  let depth = 0;
  for (const rawLine of pre.split('\n')) {
    const line = rawLine;
    cur += (cur ? '\n' : '') + line;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === '%') break;
      if (c === '{') depth++;
      if (c === '}') depth--;
    }
    if (depth <= 0) {
      stmts.push(cur);
      cur = '';
      depth = 0;
    }
  }
  if (cur) stmts.push(cur);
  return stmts;
}

function parsePreamble(pre: string, meta: DeckMeta, warnings: string[]) {
  const extra: string[] = [];
  meta.theme = 'default';
  meta.aspectRatio = '43';
  meta.fontSize = 11;
  meta.navigationSymbols = true;
  meta.subtitle = '';
  meta.institute = '';
  meta.date = '';
  meta.author = '';
  meta.title = '';
  for (const st of preambleStatements(pre)) {
    const t = st.trim();
    if (!t) continue;
    if (t.startsWith('%')) {
      if (/Created with MwTex/.test(t)) continue;
      extra.push(st);
      continue;
    }
    const cmd = readCommandName(t, 0);
    if (!cmd) {
      extra.push(st);
      continue;
    }
    let j = cmd.end;
    const opt = readOptional(t, skipSpaces(t, j));
    if (opt) j = opt.end;
    const arg = readGroup(t, skipSpaces(t, j));
    const rest = arg ? t.slice(arg.end).trim() : '';
    const html = (s: string) => latexToHtmlInline(s);
    switch (cmd.name) {
      case 'documentclass': {
        if (arg && arg.content.trim() !== 'beamer') warnings.push(`Document class "${arg.content}" is not beamer; opening it as a beamer presentation.`);
        for (const o of (opt?.content ?? '').split(',').map((x) => x.trim())) {
          const ar = o.match(/^aspectratio\s*=\s*(\d+)$/);
          if (ar) meta.aspectRatio = ar[1] as DeckMeta['aspectRatio'];
          const pt = o.match(/^(\d+)pt$/);
          if (pt) meta.fontSize = Number(pt[1]);
        }
        continue;
      }
      case 'usetheme':
        if (arg) meta.theme = arg.content.trim();
        if (opt) extra.push(`% theme options: [${opt.content}]`);
        continue;
      case 'usecolortheme':
        if (arg) meta.colorTheme = arg.content.trim();
        continue;
      case 'usefonttheme':
        if (arg) meta.fontTheme = arg.content.trim();
        continue;
      case 'usepackage':
        if (arg && GENERATED_PACKAGES.has(arg.content.replace(/\s/g, '')) && !rest) continue;
        break;
      case 'lstset':
        if (/basicstyle=\\ttfamily\\small,keywordstyle/.test(t)) continue;
        break;
      case 'setbeamertemplate':
        if (/^\\setbeamertemplate\{navigation symbols\}\{\s*\}$/.test(t)) {
          meta.navigationSymbols = false;
          continue;
        }
        break;
      case 'beamertemplatenavigationsymbolsempty':
        meta.navigationSymbols = false;
        continue;
      case 'title':
        if (arg) meta.title = html(arg.content);
        meta.shortTitle = opt ? html(opt.content) : '';
        continue;
      case 'subtitle':
        if (arg) meta.subtitle = html(arg.content);
        continue;
      case 'author':
        if (arg) meta.author = html(arg.content);
        meta.shortAuthor = opt ? html(opt.content) : '';
        continue;
      case 'institute':
        if (arg) meta.institute = html(arg.content);
        continue;
      case 'date':
        if (arg) meta.date = html(arg.content);
        continue;
      case 'AtBeginSection':
        if (/\\tableofcontents/.test(t)) {
          meta.outlineAtSections = true;
          continue;
        }
        break;
    }
    extra.push(st);
  }
  meta.extraPreamble = extra.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ---------------------------------------------------------------- frame body

const FLOW_ENVS = new Set(['itemize', 'enumerate', 'description', 'flushleft']);
const MATH_ENVS = new Set(['equation', 'equation*', 'align', 'align*', 'gather', 'gather*', 'multline', 'multline*', 'displaymath', 'eqnarray', 'eqnarray*']);
const BOX_ENVS = new Set(['block', 'alertblock', 'exampleblock']);
const CODE_ENVS = new Set(['verbatim', 'lstlisting', 'minted', 'Verbatim']);

interface FrameParse {
  title: string;
  subtitle: string;
  blocks: Block[];
  notes: string[];
  special: 'titlepage' | 'toc' | 'sectionpage' | 'subsectionpage' | null;
  tocTitle?: string;
}

function textBlock(src: string, align: 'left' | 'center' | 'right' = 'left'): Block | null {
  if (!src.trim()) return null;
  const r = latexToHtmlFlow(src);
  if (r.html === '<p><br></p>') return null;
  return { id: uid('b'), type: 'text', html: r.html, reveal: r.reveal, align };
}

function parseWidth(s: string): number {
  const m = s.match(/^\s*([\d.]*)\s*\\(text|line|column)width/);
  if (m) return m[1] ? Number(m[1]) : 1;
  const cm = s.match(/^\s*([\d.]+)\s*(cm|mm|in|pt)/);
  if (cm) {
    const v = Number(cm[1]);
    const mm = cm[2] === 'cm' ? v * 10 : cm[2] === 'mm' ? v : cm[2] === 'in' ? v * 25.4 : v * 0.3515;
    return Math.min(1, Math.max(0.05, mm / 110));
  }
  return 0.5;
}

function imageFrom(src: string): Block | null {
  // src contains exactly one \includegraphics and maybe \centering / \caption
  const m = src.match(/\\includegraphics\s*(\[[^\]]*\])?\s*\{([^}]*)\}/);
  if (!m) return null;
  const rest = src
    .replace(m[0], '')
    .replace(/\\centering\b/g, '')
    .replace(/\\caption\s*\{[\s\S]*\}/, '')
    .replace(/\\label\s*\{[^}]*\}/g, '')
    .replace(/%.*$/gm, '');
  if (rest.trim()) return null;
  let width = 0.6;
  const opts = m[1] ?? '';
  const w = opts.match(/width\s*=\s*([^,\]]+)/);
  if (w) width = parseWidth(w[1]);
  else {
    const sc = opts.match(/scale\s*=\s*([\d.]+)/);
    if (sc) width = Math.min(1, Number(sc[1]));
  }
  let caption = '';
  const ci = src.indexOf('\\caption');
  if (ci >= 0) {
    let j = ci + 8;
    const o = readOptional(src, skipSpaces(src, j));
    if (o) j = o.end;
    const g = readGroup(src, skipSpaces(src, j));
    if (g) caption = latexToHtmlInline(g.content);
  }
  return { id: uid('b'), type: 'image', name: m[2].trim(), width: Math.round(width * 100) / 100, caption };
}

function tableFrom(src: string): Block | null {
  const bi = src.indexOf('\\begin{tabular}');
  if (bi < 0) return null;
  const before = src.slice(0, bi).replace(/\\centering\b|%.*$/gm, '').trim();
  let j = bi + '\\begin{tabular}'.length;
  const o = readOptional(src, j);
  if (o) j = o.end;
  const spec = readGroup(src, skipSpaces(src, j));
  if (!spec) return null;
  const e = findEnvEnd(src, spec.end, 'tabular');
  if (!e) return null;
  const after = src.slice(e.end).replace(/%.*$/gm, '').trim();
  if (before || after) return null;
  const body = src.slice(spec.end, e.bodyEnd);
  const borders = spec.content.includes('|') || /\\hline/.test(body.split('\\\\').slice(1, 2).join(''));
  const align = spec.content.replace(/p\{[^}]*\}/g, 'l').replace(/[^lcr]/g, '');
  const rowsSrc = splitTop(body.replace(/\\(hline|toprule|midrule|bottomrule)\b/g, ''), '\\\\');
  const rows: string[][] = [];
  for (const r of rowsSrc) {
    if (!r.trim()) continue;
    const cells = splitTop(r, '&').map((c) => c.trim());
    rows.push(cells);
  }
  if (!rows.length) return null;
  let header = rows[0].every((c) => /^\\textbf\{[\s\S]*\}$/.test(c) || !c);
  const htmlRows = rows.map((r, ri) =>
    r.map((c) => {
      if (header && ri === 0) {
        const m = c.match(/^\\textbf\{([\s\S]*)\}$/);
        if (m) return latexToHtmlInline(m[1]);
      }
      return latexToHtmlInline(c);
    }),
  );
  if (rows.length === 1) header = false;
  return { id: uid('b'), type: 'table', rows: htmlRows, header, borders, align: align || 'c'.repeat(rows[0].length) };
}

/** Split at top-level separator (outside braces). */
function splitTop(s: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && !s.startsWith(sep, i)) {
      cur += s.slice(i, i + 2);
      i++;
      continue;
    }
    if (c === '{') depth++;
    if (c === '}') depth--;
    if (depth === 0 && s.startsWith(sep, i)) {
      out.push(cur);
      cur = '';
      i += sep.length - 1;
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out;
}

function parseBlocks(body: string, fp: FrameParse, warnings: string[]): Block[] {
  const blocks: Block[] = [];
  let flow = '';
  const flushFlow = () => {
    const b = textBlock(flow);
    if (b) blocks.push(b);
    flow = '';
  };
  const push = (b: Block | null) => {
    flushFlow();
    if (b) blocks.push(b);
  };
  const raw = (tex: string) => push({ id: uid('b'), type: 'raw', tex: dedent(tex) });

  let i = 0;
  const n = body.length;
  while (i < n) {
    const c = body[i];
    if (c === '%' && body[i - 1] !== '\\') {
      const k = body.indexOf('\n', i);
      i = k < 0 ? n : k + 1;
      continue;
    }
    if (c === '{') {
      const g = readGroup(body, i);
      if (g) {
        flow += body.slice(i, g.end);
        i = g.end;
        continue;
      }
    }
    if (c === '$') {
      const dbl = body[i + 1] === '$';
      const delim = dbl ? '$$' : '$';
      let j = i + delim.length;
      while (j < n && !(body.startsWith(delim, j) && body[j - 1] !== '\\')) j++;
      if (dbl) {
        // display math on its own
        const before = flow.trim();
        if (!before || /\n\s*\n\s*$/.test(flow)) {
          push({ id: uid('b'), type: 'math', tex: dedent(body.slice(i + 2, j)), numbered: false });
          i = j + 2;
          continue;
        }
      }
      flow += body.slice(i, j + delim.length);
      i = j + delim.length;
      continue;
    }
    if (c !== '\\') {
      flow += c;
      i++;
      continue;
    }
    // display math \[ ... \]
    if (body.startsWith('\\[', i)) {
      const k = body.indexOf('\\]', i + 2);
      if (k >= 0) {
        push({ id: uid('b'), type: 'math', tex: dedent(body.slice(i + 2, k)), numbered: false });
        i = k + 2;
        continue;
      }
    }
    const cmd = readCommandName(body, i);
    if (!cmd) {
      flow += c;
      i++;
      continue;
    }
    const name = cmd.name;
    let j = cmd.end;
    switch (name) {
      case 'frametitle':
      case 'framesubtitle': {
        const ov = readOverlay(body, j);
        if (ov) j = ov.end;
        const o = readOptional(body, skipSpaces(body, j));
        if (o) j = o.end;
        const g = readGroup(body, skipSpaces(body, j));
        if (g) {
          if (name === 'frametitle') fp.title = latexToHtmlInline(g.content);
          else fp.subtitle = latexToHtmlInline(g.content);
          i = g.end;
          continue;
        }
        break;
      }
      case 'titlepage':
      case 'maketitle':
        flushFlow();
        fp.special = 'titlepage';
        i = j;
        continue;
      case 'tableofcontents': {
        flushFlow();
        fp.special = 'toc';
        const o = readOptional(body, skipSpaces(body, j, false));
        i = o ? o.end : j;
        continue;
      }
      case 'sectionpage':
      case 'subsectionpage':
        flushFlow();
        fp.special = name;
        i = j;
        continue;
      case 'pause': {
        push({ id: uid('b'), type: 'pause' });
        const o = readOptional(body, j);
        i = o ? o.end : j;
        continue;
      }
      case 'note': {
        const ov = readOverlay(body, j);
        if (ov) j = ov.end;
        const o = readOptional(body, skipSpaces(body, j));
        if (o) j = o.end;
        const g = readGroup(body, skipSpaces(body, j));
        if (g) {
          fp.notes.push(notesFromTex(g.content));
          i = g.end;
          continue;
        }
        break;
      }
      case 'includegraphics': {
        // standalone image in the flow
        const startLine = /(^|\n)\s*$/.test(flow);
        let k = j;
        const o = readOptional(body, skipSpaces(body, k));
        if (o) k = o.end;
        const g = readGroup(body, skipSpaces(body, k));
        if (g && startLine) {
          const img = imageFrom(body.slice(i, g.end));
          if (img) {
            push(img);
            i = g.end;
            continue;
          }
        }
        break;
      }
      case 'begin': {
        const g = readGroup(body, j);
        if (!g) break;
        const env = g.content.trim();
        const e = findEnvEnd(body, g.end, env);
        if (!e) {
          warnings.push(`Unclosed environment "${env}".`);
          break;
        }
        const inner = body.slice(g.end, e.bodyEnd);
        const whole = body.slice(i, e.end);
        if (FLOW_ENVS.has(env)) {
          flow += whole;
          i = e.end;
          continue;
        }
        if (env === 'center' || env === 'flushright') {
          const align = env === 'center' ? 'center' : 'right';
          const img = imageFrom(inner);
          const tab = img ? null : tableFrom(inner);
          if (img || tab) push(img ?? tab);
          else if (/\\begin\{(?!itemize|enumerate|description)|\\\[|\\includegraphics/.test(inner)) {
            // complex content: parse blocks inside, keep alignment on text
            flushFlow();
            const sub = parseBlocks(inner, fp, warnings);
            sub.forEach((b) => {
              if (b.type === 'text') b.align = align;
            });
            blocks.push(...sub);
          } else push(textBlock(inner, align));
          i = e.end;
          continue;
        }
        if (env === 'figure' || env === 'figure*') {
          let k = 0;
          const o = readOptional(inner, skipSpaces(inner, 0));
          if (o) k = o.end;
          const img = imageFrom(inner.slice(k));
          if (img) push(img);
          else raw(whole);
          i = e.end;
          continue;
        }
        if (env === 'table') {
          let k = 0;
          const o = readOptional(inner, skipSpaces(inner, 0));
          if (o) k = o.end;
          const t = tableFrom(inner.slice(k).replace(/\\caption\s*\{[^}]*\}/, ''));
          if (t && !/\\caption/.test(inner)) push(t);
          else raw(whole);
          i = e.end;
          continue;
        }
        if (env === 'tabular') {
          const t = tableFrom(whole);
          if (t) push(t);
          else raw(whole);
          i = e.end;
          continue;
        }
        if (MATH_ENVS.has(env)) {
          const numbered = !env.endsWith('*') && env !== 'displaymath';
          let tex = dedent(inner);
          if (env.startsWith('align') || env.startsWith('eqnarray')) tex = `\\begin{aligned}\n${tex}\n\\end{aligned}`;
          else if (env.startsWith('gather')) tex = `\\begin{gathered}\n${tex}\n\\end{gathered}`;
          else if (env.startsWith('multline')) tex = `\\begin{split}\n${tex}\n\\end{split}`;
          push({ id: uid('b'), type: 'math', tex, numbered });
          i = e.end;
          continue;
        }
        if (BOX_ENVS.has(env)) {
          let k = 0;
          const ov = readOverlay(inner, skipSpaces(inner, 0));
          if (ov) k = ov.end;
          const t = readGroup(inner, skipSpaces(inner, k));
          let title = '';
          if (t) {
            title = latexToHtmlInline(t.content);
            k = t.end;
          }
          const bodyHtml = latexToHtmlFlow(dedent(inner.slice(k))).html;
          push({ id: uid('b'), type: 'box', variant: env as BoxVariant, title, html: bodyHtml });
          i = e.end;
          continue;
        }
        if (CODE_ENVS.has(env)) {
          let k = 0;
          let language = 'None';
          if (env === 'minted') {
            const o = readOptional(inner, 0);
            if (o) k = o.end;
            const lg = readGroup(inner, k);
            if (lg) {
              language = lg.content;
              k = lg.end;
            }
          } else if (env === 'lstlisting' || env === 'Verbatim') {
            const o = readOptional(inner, 0);
            if (o) {
              const lm = o.content.match(/language\s*=\s*\{?([\w+#]+)/);
              if (lm) language = lm[1];
              if (o.content.replace(/language\s*=\s*\{?[\w+#]+\}?/, '').replace(/[,\s]/g, '')) {
                raw(whole);
                i = e.end;
                continue;
              }
              k = o.end;
            }
          }
          const code = inner.slice(k).replace(/^[ \t]*\n/, '').replace(/\n[ \t]*$/, '');
          push({ id: uid('b'), type: 'code', code, language });
          i = e.end;
          continue;
        }
        if (env === 'columns') {
          const cols: Column[] = [];
          let k = 0;
          const o = readOptional(inner, skipSpaces(inner, 0));
          if (o) k = o.end;
          const rest = inner.slice(k);
          let p = 0;
          let ok = true;
          while (p < rest.length) {
            const bi = rest.indexOf('\\begin{column}', p);
            if (bi < 0) {
              if (rest.slice(p).replace(/%.*$/gm, '').trim()) ok = false;
              break;
            }
            if (rest.slice(p, bi).replace(/%.*$/gm, '').trim()) ok = false;
            let q = bi + '\\begin{column}'.length;
            const co = readOptional(rest, q);
            if (co) q = co.end;
            const w = readGroup(rest, skipSpaces(rest, q));
            if (!w) {
              ok = false;
              break;
            }
            const ce = findEnvEnd(rest, w.end, 'column');
            if (!ce) {
              ok = false;
              break;
            }
            const colBody = rest.slice(w.end, ce.bodyEnd);
            cols.push({ id: uid('c'), width: Math.round(parseWidth(w.content) * 100) / 100, blocks: parseBlocks(colBody, fp, warnings) });
            p = ce.end;
          }
          if (ok && cols.length) push({ id: uid('b'), type: 'columns', columns: cols });
          else raw(whole);
          i = e.end;
          continue;
        }
        // unknown environment
        raw(whole);
        i = e.end;
        continue;
      }
      case 'centering':
        i = j;
        continue;
    }
    // ordinary command: copy to flow (including its arguments, so env detection inside them is not triggered)
    flow += body.slice(i, j);
    i = j;
  }
  flushFlow();
  return blocks;
}

function notesFromTex(tex: string): string {
  let t = tex.trim();
  // itemize notes -> plain lines
  t = t.replace(/\\begin\{(itemize|enumerate)\}|\\end\{(itemize|enumerate)\}/g, '').replace(/\\item\s*/g, '\n- ');
  return unescapeLatexPlain(t)
    .split('\n')
    .map((l) => l.trim())
    .filter((l, idx, a) => l || (idx > 0 && a[idx - 1]))
    .join('\n')
    .trim();
}

function parseFrame(head: string, body: string, warnings: string[]): { fp: FrameParse; options: string } {
  const fp: FrameParse = { title: '', subtitle: '', blocks: [], notes: [], special: null };
  // head = everything after \begin{frame}: <overlay>? [opts]? {title}? {subtitle}?
  let options = '';
  let j = 0;
  const ov = readOverlay(head, skipSpaces(head, j, false));
  if (ov) j = ov.end;
  const o = readOptional(head, skipSpaces(head, j, false));
  if (o) {
    options = o.content;
    j = o.end;
  }
  const t = readGroup(head, skipSpaces(head, j, false));
  if (t) {
    fp.title = latexToHtmlInline(t.content);
    j = t.end;
    const st = readGroup(head, skipSpaces(head, j, false));
    if (st) {
      fp.subtitle = latexToHtmlInline(st.content);
      j = st.end;
    }
  }
  const content = head.slice(j) + body;
  fp.blocks = parseBlocks(dedent(content), fp, warnings);
  return { fp, options };
}

export function parseTex(src: string): ParseResult {
  const warnings: string[] = [];
  src = src.replace(/\r\n?/g, '\n');
  const meta = defaultMeta();
  const assets: Record<string, string> = {};

  const docStart = src.indexOf('\\begin{document}');
  const docEnd = src.lastIndexOf('\\end{document}');
  if (docStart < 0) {
    warnings.push('No \\begin{document} found; reading the whole file as slide content.');
  }
  const pre = docStart >= 0 ? src.slice(0, docStart) : '';
  const body = docStart >= 0 ? src.slice(docStart + '\\begin{document}'.length, docEnd > docStart ? docEnd : undefined) : src;
  const tail = docEnd >= 0 ? src.slice(docEnd) : '';
  for (const line of tail.split('\n')) {
    if (line.startsWith(ASSET_PREFIX)) {
      const rest = line.slice(ASSET_PREFIX.length);
      const sp = rest.lastIndexOf(' ');
      if (sp > 0) assets[rest.slice(0, sp)] = rest.slice(sp + 1).trim();
    }
  }
  if (pre) parsePreamble(pre, meta, warnings);

  const slides: Slide[] = [];
  let pendingSection: { title: string; sub: boolean } | null = null;
  const flushSection = () => {
    if (pendingSection) {
      slides.push(mkSlide('section', pendingSection.title, { showPage: false, options: pendingSection.sub ? 'subsection' : '' }));
      pendingSection = null;
    }
  };
  let stray = '';
  const flushStray = () => {
    const t = stray.replace(/%.*$/gm, '').trim();
    if (t) {
      flushSection();
      const s = mkSlide('frame', '');
      s.blocks = [{ id: uid('b'), type: 'raw', tex: dedent(stray) }];
      s.options = 'mwtex-loose';
      slides.push(s);
      warnings.push('Some content outside frames was kept as a raw block.');
    }
    stray = '';
  };

  let i = 0;
  while (i < body.length) {
    const c = body[i];
    if (c === '%') {
      const k = body.indexOf('\n', i);
      i = k < 0 ? body.length : k + 1;
      continue;
    }
    if (c !== '\\') {
      stray += c;
      i++;
      continue;
    }
    const cmd = readCommandName(body, i);
    if (!cmd) {
      i++;
      continue;
    }
    let j = cmd.end;
    if (cmd.name === 'section' || cmd.name === 'section*' || cmd.name === 'subsection' || cmd.name === 'subsection*') {
      flushStray();
      flushSection();
      const o = readOptional(body, skipSpaces(body, j));
      if (o) j = o.end;
      const g = readGroup(body, skipSpaces(body, j));
      if (g) {
        pendingSection = { title: latexToHtmlInline(g.content), sub: cmd.name.startsWith('sub') };
        i = g.end;
        continue;
      }
    }
    if (cmd.name === 'begin' && body.startsWith('{frame}', j)) {
      flushStray();
      const hs = j + '{frame}'.length;
      const e = findEnvEnd(body, hs, 'frame');
      if (!e) {
        warnings.push('Unclosed frame.');
        break;
      }
      const inner = body.slice(hs, e.bodyEnd);
      const { fp, options } = parseFrame(inner, '', warnings);
      i = e.end;
      // notes right after the frame
      for (;;) {
        const k = skipSpaces(body, i);
        if (body.startsWith('\\note', k) && !/[a-zA-Z]/.test(body[k + 5] ?? '')) {
          let q = k + 5;
          const o = readOptional(body, skipSpaces(body, q));
          if (o) q = o.end;
          const g = readGroup(body, skipSpaces(body, q));
          if (g) {
            fp.notes.push(notesFromTex(g.content));
            i = g.end;
            continue;
          }
        }
        break;
      }
      const opts = options
        .split(',')
        .map((x) => x.trim())
        .filter((x) => x && x !== 'fragile');
      const notes = fp.notes.filter(Boolean).join('\n');
      const onlySpecial = fp.blocks.length === 0;
      if (fp.special === 'titlepage' && onlySpecial) {
        flushSection();
        slides.push(mkSlide('title', '', { notes, options: opts.join(',') }));
        continue;
      }
      if (fp.special === 'toc' && onlySpecial) {
        flushSection();
        slides.push(mkSlide('outline', fp.title, { notes, options: opts.join(',') }));
        continue;
      }
      if ((fp.special === 'sectionpage' || fp.special === 'subsectionpage') && onlySpecial && pendingSection) {
        const ps = pendingSection as { title: string; sub: boolean };
        slides.push(mkSlide('section', ps.title, { notes, showPage: true, options: ps.sub ? 'subsection' : '' }));
        pendingSection = null;
        continue;
      }
      flushSection();
      if (fp.special) {
        // special command mixed with other content: keep it as a raw block
        const tex = fp.special === 'titlepage' ? '\\titlepage' : fp.special === 'toc' ? '\\tableofcontents' : `\\${fp.special}`;
        fp.blocks.unshift({ id: uid('b'), type: 'raw', tex });
      }
      const s = mkSlide('frame', fp.title, { notes, options: opts.join(',') });
      s.subtitle = fp.subtitle;
      s.blocks = fp.blocks;
      slides.push(s);
      continue;
    }
    if (cmd.name === 'frame') {
      const g = readGroup(body, skipSpaces(body, j));
      if (g) {
        flushStray();
        flushSection();
        if (/^\s*\\titlepage\s*$/.test(g.content)) slides.push(mkSlide('title', ''));
        else {
          const { fp } = parseFrame(g.content, '', warnings);
          const s = mkSlide('frame', fp.title);
          s.blocks = fp.blocks;
          slides.push(s);
        }
        i = g.end;
        continue;
      }
    }
    if (cmd.name === 'maketitle' || cmd.name === 'titlepage') {
      flushStray();
      flushSection();
      slides.push(mkSlide('title', ''));
      i = j;
      continue;
    }
    // other top-level commands: collect
    stray += body.slice(i, j);
    i = j;
  }
  flushStray();
  flushSection();
  if (!slides.length) slides.push(mkSlide('title', ''));
  return { deck: { meta, slides, assets }, warnings };
}

function mkSlide(kind: Slide['kind'], title: string, extra: Partial<Slide> = {}): Slide {
  return {
    id: uid('s'),
    kind,
    title,
    subtitle: '',
    blocks: [],
    notes: '',
    showPage: true,
    options: '',
    ...extra,
  };
}

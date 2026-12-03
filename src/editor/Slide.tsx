import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Block, Column, Deck, Slide } from '../model/types';
import { getPalette, getTheme, slideSize, type Palette, type ThemeDef } from '../themes/themes';
import { RichText } from './RichText';
import { renderTex, mathError } from './math';
import { computeSteps, type StepInfo } from './steps';
import {
  deleteBlock,
  duplicateBlock,
  moveBlock,
  selectBlock,
  updateBlock,
  updateMeta,
  updateSlide,
  useApp,
} from '../store';

// ---------------------------------------------------------------- deck structure helpers

export interface DeckInfo {
  sections: { title: string; index: number; frames: number[] }[];
  sectionOf: number[]; // slide index -> section index (-1 before first)
  frameNo: number[]; // slide index -> frame number (1-based)
  totalFrames: number;
  eqNo: Map<string, number>;
}

export function deckInfo(deck: Deck): DeckInfo {
  const sections: DeckInfo['sections'] = [];
  const sectionOf: number[] = [];
  const frameNo: number[] = [];
  const eqNo = new Map<string, number>();
  let frames = 0;
  let eq = 0;
  let cur = -1;
  deck.slides.forEach((s, i) => {
    if (s.kind === 'section' && !s.options.includes('subsection')) {
      sections.push({ title: s.title, index: i, frames: [] });
      cur = sections.length - 1;
    }
    sectionOf[i] = cur;
    const isFrame = s.kind !== 'section' || s.showPage;
    if (isFrame) {
      frames++;
      if (cur >= 0) sections[cur].frames.push(i);
    }
    frameNo[i] = Math.max(1, frames);
    const walk = (bs: Block[]) =>
      bs.forEach((b) => {
        if (b.type === 'math' && b.numbered) eqNo.set(b.id, ++eq);
        if (b.type === 'columns') b.columns.forEach((c) => walk(c.blocks));
      });
    walk(s.blocks);
  });
  return { sections, sectionOf, frameNo, totalFrames: frames, eqNo };
}

function themeVars(p: Palette, theme: ThemeDef, deck: Deck): React.CSSProperties {
  const fontScale = deck.meta.fontSize / 11;
  const serif = deck.meta.fontTheme.includes('serif') && !deck.meta.fontTheme.includes('structure') ? true : deck.meta.fontTheme === 'serif';
  return {
    ['--s' as string]: p.structure,
    ['--s-dark' as string]: p.dark,
    ['--s-darker' as string]: p.darker,
    ['--s-light' as string]: p.light,
    ['--s-lighter' as string]: p.lighter,
    ['--bg' as string]: p.bg,
    ['--fg' as string]: p.fg,
    ['--alert' as string]: p.alert,
    ['--example' as string]: p.example,
    ['--accent' as string]: p.accent,
    ['--on-s' as string]: p.onStructure,
    fontSize: `${19.4 * fontScale}px`,
    fontFamily: serif || !theme.sans ? 'var(--font-serif)' : theme.name === 'metropolis' ? 'var(--font-metro)' : 'var(--font-sans)',
  };
}

// ---------------------------------------------------------------- SlideView

interface SlideViewProps {
  deck: Deck;
  index: number;
  editable?: boolean;
  /** overlay step to display (presentation); undefined = show everything */
  step?: number;
  info?: DeckInfo;
}

export const SlideView = memo(function SlideView({ deck, index, editable = false, step, info: infoProp }: SlideViewProps) {
  const slide = deck.slides[index];
  const theme = getTheme(deck.meta.theme);
  const palette = getPalette(theme, deck.meta.colorTheme);
  const size = slideSize(deck.meta.aspectRatio);
  const info = useMemo(() => infoProp ?? deckInfo(deck), [infoProp, deck]);
  const steps = useMemo(() => computeSteps(slide), [slide]);
  const ctx: Ctx = { deck, slide, index, editable, step, steps, info, theme };

  return (
    <div
      className={`mw-slide theme-${theme.name} fr-${theme.frametitle} bl-${theme.blocks} it-${theme.items} ${editable ? 'editable' : ''}`}
      style={{ width: size.w, height: size.h, ...themeVars(palette, theme, deck), ['--progress' as string]: `${(info.frameNo[index] / Math.max(1, info.totalFrames)) * 100}%` }}
      onMouseDown={(e) => {
        if (editable && e.target === e.currentTarget) selectBlock(null);
      }}
    >
      {slide.options.split(',').includes('plain') ? null : <Headline ctx={ctx} />}
      {slide.kind === 'title' && <TitlePage ctx={ctx} />}
      {slide.kind === 'section' && <SectionPage ctx={ctx} />}
      {slide.kind === 'outline' && <OutlinePage ctx={ctx} />}
      {slide.kind === 'frame' && <FramePage ctx={ctx} />}
      {slide.options.split(',').includes('plain') ? null : <Footline ctx={ctx} />}
      {deck.meta.navigationSymbols && <NavSymbols />}
    </div>
  );
});

interface Ctx {
  deck: Deck;
  slide: Slide;
  index: number;
  editable: boolean;
  step?: number;
  steps: StepInfo;
  info: DeckInfo;
  theme: ThemeDef;
}

function plain(html: string): string {
  const d = document.createElement('div');
  d.innerHTML = html;
  d.querySelectorAll('.mw-raw').forEach((r) => {
    const t = r.getAttribute('data-tex') ?? '';
    r.replaceWith(t.trim() === '\\today' ? new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : t.trim() === '\\and' ? ', ' : r.textContent ?? '');
  });
  return (d.textContent ?? '').replace(/\$([^$]*)\$/g, '$1');
}

function Headline({ ctx }: { ctx: Ctx }) {
  const { theme, info, index, deck } = ctx;
  const cur = info.sectionOf[index];
  if (theme.headline === 'none') return null;
  if (theme.headline === 'miniframes') {
    return (
      <div className="mw-headline miniframes">
        {info.sections.map((s, k) => (
          <div key={k} className={`mf-sec ${k === cur ? 'cur' : ''}`}>
            <div className="mf-title">{plain(s.title)}</div>
            <div className="mf-dots">
              {s.frames.map((f) => (
                <span key={f} className={`mf-dot ${f === index ? 'on' : ''}`} />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (theme.headline === 'split') {
    return (
      <div className="mw-headline split">
        <div className="hl-left">{cur >= 0 ? plain(info.sections[cur].title) : ''}</div>
        <div className="hl-right">{plain(deck.slides[index].kind === 'frame' ? '' : '')}</div>
      </div>
    );
  }
  return (
    <div className="mw-headline sections">
      {info.sections.map((s, k) => (
        <span key={k} className={k === cur ? 'cur' : ''}>
          {plain(s.title)}
        </span>
      ))}
    </div>
  );
}

function Footline({ ctx }: { ctx: Ctx }) {
  const { theme, deck, info, index } = ctx;
  const m = deck.meta;
  const author = plain(m.shortAuthor || m.author);
  const inst = plain(m.institute);
  const title = plain(m.shortTitle || m.title);
  const date = plain(m.date);
  const num = `${info.frameNo[index]} / ${info.totalFrames}`;
  if (theme.footline === 'infolines')
    return (
      <div className="mw-footline infolines">
        <div className="fl-a">
          {author}
          {inst ? ` (${inst})` : ''}
        </div>
        <div className="fl-b">{title}</div>
        <div className="fl-c">
          <span>{date}</span>
          <span>{num}</span>
        </div>
      </div>
    );
  if (theme.footline === 'split')
    return (
      <div className="mw-footline split">
        <div className="fl-a">{author}</div>
        <div className="fl-b">{title}</div>
      </div>
    );
  if (theme.footline === 'page' && ctx.slide.kind !== 'title')
    return <div className="mw-footline page">{info.frameNo[index]}</div>;
  return null;
}

function NavSymbols() {
  return (
    <div className="mw-nav">
      <span>◁ ▷</span> <span>◁ ▷</span> <span>◁ ▷</span> <span>◁ ▷</span> <span>↺ ∽ ⌕</span>
    </div>
  );
}

function TitlePage({ ctx }: { ctx: Ctx }) {
  const { deck, editable } = ctx;
  const m = deck.meta;
  const f = (k: 'title' | 'subtitle' | 'author' | 'institute' | 'date', ph: string, cls: string) =>
    editable || plain(m[k]).trim() ? (
      <RichText
        className={`tp-${cls}`}
        html={m[k]}
        inline
        editable={editable}
        placeholder={ph}
        onChange={(h) => updateMeta({ [k]: h }, 'meta-' + k)}
      />
    ) : null;
  return (
    <div className={`mw-body mw-titlepage ts-${ctx.theme.titleStyle}`}>
      <div className="tp-box">
        {f('title', 'Click to add title', 'title')}
        {f('subtitle', 'Click to add subtitle', 'subtitle')}
      </div>
      {ctx.theme.titleStyle === 'metro' && <div className="tp-rule" />}
      {f('author', 'Author', 'author')}
      {f('institute', 'Institute', 'institute')}
      {f('date', 'Date', 'date')}
    </div>
  );
}

function SectionPage({ ctx }: { ctx: Ctx }) {
  const { slide, editable, index } = ctx;
  return (
    <div className={`mw-body mw-sectionpage ${slide.showPage ? '' : 'nopage'}`}>
      {!slide.showPage && <div className="sp-note">Section marker (no slide is shown)</div>}
      <div className="sp-box">
        <RichText
          html={slide.title}
          inline
          editable={editable}
          placeholder="Section name"
          onChange={(h) => updateSlide(index, { title: h }, 'title' + slide.id)}
        />
      </div>
    </div>
  );
}

function OutlinePage({ ctx }: { ctx: Ctx }) {
  const { slide, info, index, editable } = ctx;
  return (
    <>
      <FrameTitle ctx={ctx} />
      <div className="mw-body mw-outline">
        <ol>
          {info.sections.map((s, k) => (
            <li key={k} className={info.sectionOf[index] >= 0 && info.sectionOf[index] !== k && slide.kind !== 'outline' ? 'shaded' : ''}>
              {plain(s.title)}
            </li>
          ))}
        </ol>
        {!info.sections.length && editable && <div className="mw-hint">Add section slides to fill the outline.</div>}
      </div>
    </>
  );
}

function FrameTitle({ ctx }: { ctx: Ctx }) {
  const { slide, editable, index } = ctx;
  if (!editable && !plain(slide.title).trim() && !plain(slide.subtitle).trim()) return null;
  return (
    <div className="mw-frametitle">
      <RichText
        className="ft-title"
        html={slide.title}
        inline
        editable={editable}
        placeholder="Click to add title"
        onChange={(h) => updateSlide(index, { title: h }, 'title' + slide.id)}
      />
      {(plain(slide.subtitle).trim() || (editable && slide.subtitle)) && (
        <RichText
          className="ft-subtitle"
          html={slide.subtitle}
          inline
          editable={editable}
          placeholder="Subtitle"
          onChange={(h) => updateSlide(index, { subtitle: h }, 'sub' + slide.id)}
        />
      )}
    </div>
  );
}

function FramePage({ ctx }: { ctx: Ctx }) {
  const { slide, editable } = ctx;
  const bodyRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el || !editable) return;
    const check = () => setOverflow(el.scrollHeight > el.clientHeight + 2);
    check();
    const ro = new ResizeObserver(check);
    Array.from(el.children).forEach((c) => ro.observe(c));
    ro.observe(el);
    return () => ro.disconnect();
  });
  const top = slide.options.split(',').map((s) => s.trim()).includes('t');
  return (
    <>
      <FrameTitle ctx={ctx} />
      <div ref={bodyRef} className={`mw-body mw-frame ${top ? 'top' : ''}`}>
        <BlockList blocks={slide.blocks} ctx={ctx} />
        {editable && slide.blocks.length === 0 && <div className="mw-hint">Use the Insert tab to add text, lists, equations, images…</div>}
      </div>
      {editable && overflow && <div className="mw-overflow" title="Beamer will push this content off the slide">⚠ Content overflows the frame</div>}
    </>
  );
}

function BlockList({ blocks, ctx }: { blocks: Block[]; ctx: Ctx }) {
  return (
    <>
      {blocks.map((b, k) => (
        <BlockShell key={b.id} block={b} ctx={ctx} first={k === 0} last={k === blocks.length - 1} />
      ))}
    </>
  );
}

function BlockShell({ block, ctx, first, last }: { block: Block; ctx: Ctx; first: boolean; last: boolean }) {
  const selected = useApp((s) => s.selectedBlock === block.id);
  const from = ctx.steps.blockFrom.get(block.id) ?? 1;
  const hidden = ctx.step !== undefined && from > ctx.step;
  if (!ctx.editable) {
    if (block.type === 'pause') return null;
    return (
      <div className={`mw-block t-${block.type}`} style={hidden ? { visibility: 'hidden' } : undefined}>
        <BlockBody block={block} ctx={ctx} selected={false} />
      </div>
    );
  }
  return (
    <div
      className={`mw-block t-${block.type} ${selected ? 'selected' : ''}`}
      onMouseDown={(e) => {
        e.stopPropagation();
        selectBlock(block.id);
      }}
    >
      {selected && (
        <div className="mw-block-tools" onMouseDown={(e) => e.preventDefault()}>
          <button title="Move up" disabled={first} onClick={() => moveBlock(block.id, -1)}>
            ↑
          </button>
          <button title="Move down" disabled={last} onClick={() => moveBlock(block.id, 1)}>
            ↓
          </button>
          <button title="Duplicate" onClick={() => duplicateBlock(block.id)}>
            ⧉
          </button>
          <button title="Delete" className="danger" onClick={() => deleteBlock(block.id)}>
            ✕
          </button>
        </div>
      )}
      <BlockBody block={block} ctx={ctx} selected={selected} />
    </div>
  );
}

function BlockBody({ block, ctx, selected }: { block: Block; ctx: Ctx; selected: boolean }) {
  switch (block.type) {
    case 'text':
      return <TextView block={block} ctx={ctx} />;
    case 'box':
      return (
        <div className={`mw-box v-${block.variant}`}>
          <RichText
            className="box-title"
            html={block.title}
            inline
            editable={ctx.editable}
            placeholder="Block title"
            onChange={(h) => updateBlock(block.id, { title: h }, 'bt' + block.id)}
          />
          <RichText
            className="box-body"
            html={block.html}
            editable={ctx.editable}
            onChange={(h) => updateBlock(block.id, { html: h }, 'bb' + block.id)}
          />
        </div>
      );
    case 'math':
      return <MathView block={block} ctx={ctx} selected={selected} />;
    case 'image':
      return <ImageView block={block} ctx={ctx} />;
    case 'table':
      return <TableView block={block} ctx={ctx} />;
    case 'code':
      return <CodeView block={block} ctx={ctx} selected={selected} />;
    case 'columns':
      return (
        <div className="mw-columns">
          {block.columns.map((c) => (
            <ColumnView key={c.id} col={c} ctx={ctx} />
          ))}
        </div>
      );
    case 'pause':
      return <div className="mw-pause">⏸ Pause — what follows appears on the next click</div>;
    case 'raw':
      return <RawView block={block} ctx={ctx} selected={selected} />;
  }
}

function ColumnView({ col, ctx }: { col: Column; ctx: Ctx }) {
  const selected = useApp((s) => s.selectedBlock === col.id);
  return (
    <div
      className={`mw-column ${ctx.editable ? 'editable' : ''} ${selected ? 'selected' : ''}`}
      style={{ flexBasis: `${col.width * 100}%` }}
      onMouseDown={(e) => {
        if (!ctx.editable) return;
        e.stopPropagation();
        selectBlock(col.id);
      }}
    >
      <BlockList blocks={col.blocks} ctx={ctx} />
      {ctx.editable && col.blocks.length === 0 && <div className="mw-hint small">Empty column — select it, then use Insert</div>}
    </div>
  );
}

function TextView({ block, ctx }: { block: Extract<Block, { type: 'text' }>; ctx: Ctx }) {
  const itemSteps = ctx.steps.itemSteps.get(block.id);
  const step = ctx.step;
  const after = useCallback(
    (el: HTMLElement) => {
      const lis = el.querySelectorAll('li');
      lis.forEach((li, k) => {
        const s = itemSteps?.[k];
        (li as HTMLElement).style.visibility = step !== undefined && s !== undefined && s > step ? 'hidden' : '';
        if (ctx.editable && block.reveal) li.setAttribute('data-step', String(k + 1));
        else li.removeAttribute('data-step');
      });
    },
    [itemSteps, step, ctx.editable, block.reveal],
  );
  return (
    <RichText
      className={`mw-text align-${block.align} ${block.reveal && ctx.editable ? 'reveal' : ''}`}
      html={block.html}
      editable={ctx.editable}
      afterRender={after}
      onChange={(h) => updateBlock(block.id, { html: h }, 'tx' + block.id)}
    />
  );
}

function MathView({ block, ctx, selected }: { block: Extract<Block, { type: 'math' }>; ctx: Ctx; selected: boolean }) {
  const html = useMemo(() => renderTex(block.tex, true), [block.tex]);
  const err = useMemo(() => (selected ? mathError(block.tex) : null), [selected, block.tex]);
  const n = ctx.info.eqNo.get(block.id);
  return (
    <div className="mw-mathblock">
      <div className="mw-eq">
        <div className="mw-eq-body" dangerouslySetInnerHTML={{ __html: html }} />
        {n !== undefined && <div className="mw-eq-no">({n})</div>}
      </div>
      {ctx.editable && selected && (
        <div className="mw-inline-editor" onMouseDown={(e) => e.stopPropagation()}>
          <textarea
            className="mono"
            value={block.tex}
            autoFocus
            rows={Math.min(6, block.tex.split('\n').length + 1)}
            spellCheck={false}
            onChange={(e) => updateBlock(block.id, { tex: e.target.value }, 'mt' + block.id)}
            onKeyDown={(e) => e.stopPropagation()}
            data-math-editor={block.id}
          />
          {err && <div className="mw-err">{err}</div>}
        </div>
      )}
    </div>
  );
}

function ImageView({ block, ctx }: { block: Extract<Block, { type: 'image' }>; ctx: Ctx }) {
  const src = ctx.deck.assets[block.name];
  const wrapRef = useRef<HTMLDivElement>(null);
  const startDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const wrap = wrapRef.current;
    if (!wrap) return;
    const full = wrap.getBoundingClientRect().width;
    const img = wrap.querySelector('.mw-img') as HTMLElement;
    const startW = img.getBoundingClientRect().width;
    const x0 = e.clientX;
    const move = (ev: MouseEvent) => {
      const w = Math.max(0.1, Math.min(1, (startW + (ev.clientX - x0) * 2) / full));
      updateBlock(block.id, { width: Math.round(w * 100) / 100 }, 'iw' + block.id);
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };
  return (
    <div className="mw-image" ref={wrapRef}>
      <div className="mw-img" style={{ width: `${block.width * 100}%` }}>
        {src && src.startsWith('data:application/pdf') ? (
          <div className="mw-img-missing">
            <span>📄</span>
            <span>PDF figure: {block.name}</span>
          </div>
        ) : src ? (
          <img src={src} alt={block.name} draggable={false} />
        ) : (
          <div className="mw-img-missing">
            <span>🖼</span>
            <span>{block.name ? `${block.name} (not embedded — choose the file in the side panel)` : 'No image — choose one in the side panel'}</span>
          </div>
        )}
        {ctx.editable && <div className="mw-resize" title="Drag to resize" onMouseDown={startDrag} />}
      </div>
      {(block.caption || ctx.editable) && (
        <div className="mw-caption">
          {(block.caption || ctx.editable) && <span className="cap-label">Figure:</span>}{' '}
          <RichText
            tag="span"
            html={block.caption}
            inline
            editable={ctx.editable}
            placeholder="add a caption (optional)"
            onChange={(h) => updateBlock(block.id, { caption: h }, 'ic' + block.id)}
          />
        </div>
      )}
    </div>
  );
}

function TableView({ block, ctx }: { block: Extract<Block, { type: 'table' }>; ctx: Ctx }) {
  const cols = Math.max(1, ...block.rows.map((r) => r.length));
  const align = (block.align || '').padEnd(cols, 'c');
  const setCell = (r: number, c: number, h: string) => {
    const rows = block.rows.map((row) => [...row]);
    while (rows[r].length < cols) rows[r].push('');
    rows[r][c] = h;
    updateBlock(block.id, { rows }, `tc${block.id}-${r}-${c}`);
  };
  return (
    <div className="mw-table-wrap">
      <table className={`mw-table ${block.borders ? 'borders' : ''} ${block.header ? 'header' : ''}`}>
        <tbody>
          {block.rows.map((row, r) => (
            <tr key={r}>
              {Array.from({ length: cols }, (_, c) => (
                <td key={c} style={{ textAlign: align[c] === 'l' ? 'left' : align[c] === 'r' ? 'right' : 'center' }}>
                  <RichText html={row[c] ?? ''} inline editable={ctx.editable} onChange={(h) => setCell(r, c, h)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CodeView({ block, ctx, selected }: { block: Extract<Block, { type: 'code' }>; ctx: Ctx; selected: boolean }) {
  if (ctx.editable && selected)
    return (
      <div className="mw-code editing" onMouseDown={(e) => e.stopPropagation()}>
        <textarea
          className="mono"
          value={block.code}
          spellCheck={false}
          rows={Math.max(3, block.code.split('\n').length)}
          onChange={(e) => updateBlock(block.id, { code: e.target.value }, 'cd' + block.id)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Tab') {
              e.preventDefault();
              document.execCommand('insertText', false, '    ');
            }
          }}
        />
      </div>
    );
  return (
    <pre className="mw-code">
      <code>{block.code}</code>
    </pre>
  );
}

function RawView({ block, ctx, selected }: { block: Extract<Block, { type: 'raw' }>; ctx: Ctx; selected: boolean }) {
  const preview = useMemo(() => rawPreview(block.tex), [block.tex]);
  if (ctx.editable && selected)
    return (
      <div className="mw-raw-block editing" onMouseDown={(e) => e.stopPropagation()}>
        <div className="raw-label">Raw LaTeX (exported as-is)</div>
        <textarea
          className="mono"
          value={block.tex}
          spellCheck={false}
          rows={Math.max(2, Math.min(12, block.tex.split('\n').length))}
          onChange={(e) => updateBlock(block.id, { tex: e.target.value }, 'rw' + block.id)}
          onKeyDown={(e) => e.stopPropagation()}
        />
      </div>
    );
  if (preview) return <div className="mw-raw-block rendered" dangerouslySetInnerHTML={{ __html: preview }} />;
  return (
    <div className="mw-raw-block">
      {ctx.editable && <div className="raw-label">Raw LaTeX</div>}
      <pre className="mono">{block.tex}</pre>
    </div>
  );
}

function rawPreview(tex: string): string | null {
  const t = tex.trim();
  const m = t.match(/^\\begin\{(align\*?|gather\*?|equation\*?)\}([\s\S]*)\\end\{\1\}$/);
  if (m) return renderTex(m[1].startsWith('align') ? `\\begin{aligned}${m[2]}\\end{aligned}` : m[2], true);
  return null;
}

// ---------------------------------------------------------------- scaled wrapper

export function ScaledSlide({
  deck,
  index,
  width,
  editable,
  step,
  info,
}: {
  deck: Deck;
  index: number;
  width: number;
  editable?: boolean;
  step?: number;
  info?: DeckInfo;
}) {
  const size = slideSize(deck.meta.aspectRatio);
  const scale = width / size.w;
  return (
    <div className="mw-scaled" style={{ width: size.w * scale, height: size.h * scale }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0', width: size.w, height: size.h }}>
        <SlideView deck={deck} index={index} editable={editable} step={step} info={info} />
      </div>
    </div>
  );
}

/** Hook: width available in an element. */
export function useElementSize<T extends HTMLElement>(): [React.RefObject<T>, { w: number; h: number }] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

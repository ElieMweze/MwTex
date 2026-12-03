import { findBlock, findColumn, newBlock, newColumn } from '../model/deck';
import type { Block, BoxVariant, Slide } from '../model/types';
import { getState, mutate, updateBlock, updateSlide, useApp } from '../store';
import { renderTex } from '../editor/math';
import { pickImage } from './imagePick';
import { RichText } from '../editor/RichText';

const SYMBOLS: { group: string; items: [string, string][] }[] = [
  {
    group: 'Structures',
    items: [
      ['\\frac{a}{b}', '\\frac{a}{b}'],
      ['x^{n}', 'x^{n}'],
      ['x_{i}', 'x_{i}'],
      ['\\sqrt{x}', '\\sqrt{x}'],
      ['\\sqrt[n]{x}', '\\sqrt[n]{x}'],
      ['\\sum_{i=1}^{n}', '\\sum_{i=1}^{n}'],
      ['\\prod_{i=1}^{n}', '\\prod_{i=1}^{n}'],
      ['\\int_{a}^{b}', '\\int_{a}^{b}'],
      ['\\oint', '\\oint'],
      ['\\lim_{x \\to 0}', '\\lim_{x \\to 0}'],
      ['\\vec{v}', '\\vec{v}'],
      ['\\hat{x}', '\\hat{x}'],
      ['\\bar{x}', '\\bar{x}'],
      ['\\dot{x}', '\\dot{x}'],
      ['\\left( x \\right)', '\\left( x \\right)'],
      ['\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'],
      ['\\begin{cases} a & x>0 \\\\ b & x \\le 0 \\end{cases}', '\\begin{cases} a \\\\ b \\end{cases}'],
      ['\\begin{aligned} a &= b \\\\ c &= d \\end{aligned}', '\\begin{aligned} a&=b \\\\ c&=d\\end{aligned}'],
      ['\\binom{n}{k}', '\\binom{n}{k}'],
      ['\\overline{AB}', '\\overline{AB}'],
    ],
  },
  {
    group: 'Greek',
    items: ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'lambda', 'mu', 'nu', 'xi', 'pi', 'rho', 'sigma', 'tau', 'phi', 'varphi', 'chi', 'psi', 'omega', 'Gamma', 'Delta', 'Theta', 'Lambda', 'Pi', 'Sigma', 'Phi', 'Psi', 'Omega'].map((g) => [
      `\\${g}`,
      `\\${g}`,
    ]),
  },
  {
    group: 'Operators',
    items: ['pm', 'mp', 'times', 'div', 'cdot', 'circ', 'leq', 'geq', 'neq', 'approx', 'equiv', 'sim', 'propto', 'll', 'gg', 'in', 'notin', 'subset', 'subseteq', 'cup', 'cap', 'emptyset', 'forall', 'exists', 'neg', 'wedge', 'vee', 'partial', 'nabla', 'infty', 'to', 'Rightarrow', 'Leftrightarrow', 'mapsto', 'ldots', 'cdots', 'mathbb{R}', 'mathbb{N}', 'mathbb{Z}', 'mathbb{C}'].map((g) => [
      `\\${g}`,
      `\\${g}`,
    ]),
  },
];

function insertIntoMath(blockId: string, snippet: string) {
  const ta = document.querySelector<HTMLTextAreaElement>(`textarea[data-math-editor="${blockId}"], textarea[data-math-side="${blockId}"]`);
  const st = getState();
  const b = findBlock(st.deck.slides[st.current].blocks, blockId);
  if (!b || b.type !== 'math') return;
  if (ta) {
    const s = ta.selectionStart ?? b.tex.length;
    const e = ta.selectionEnd ?? b.tex.length;
    const tex = b.tex.slice(0, s) + snippet + b.tex.slice(e);
    updateBlock(blockId, { tex });
    requestAnimationFrame(() => {
      ta.focus();
      ta.selectionStart = ta.selectionEnd = s + snippet.length;
    });
  } else updateBlock(blockId, { tex: b.tex + ' ' + snippet });
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="pp-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function SlideProps({ slide, index }: { slide: Slide; index: number }) {
  const opts = slide.options.split(',').map((o) => o.trim()).filter(Boolean);
  const toggle = (o: string, on: boolean) => {
    const next = on ? [...opts.filter((x) => x !== o), o] : opts.filter((x) => x !== o);
    updateSlide(index, { options: next.join(',') });
  };
  return (
    <section className="pp-section">
      <h3>Slide {index + 1}</h3>
      <Field label="Layout">
        <select
          value={slide.kind}
          onChange={(e) => {
            const kind = e.target.value as Slide['kind'];
            const patch: Partial<Slide> = { kind };
            if (kind === 'frame' && !slide.blocks.length) patch.blocks = [newBlock('text', { ordered: false })];
            if (kind === 'section' && !slide.title) patch.title = 'Section';
            updateSlide(index, patch);
          }}
        >
          <option value="frame">Content slide</option>
          <option value="title">Title slide</option>
          <option value="section">Section header</option>
          <option value="outline">Outline</option>
        </select>
      </Field>
      {(slide.kind === 'frame' || slide.kind === 'outline') && (
        <Field label="Title">
          <RichText className="pp-input" html={slide.title} inline editable onChange={(h) => updateSlide(index, { title: h }, 'title' + slide.id)} />
        </Field>
      )}
      {slide.kind === 'frame' && (
        <>
          <Field label="Subtitle">
            <RichText className="pp-input" html={slide.subtitle} inline editable placeholder="(none)" onChange={(h) => updateSlide(index, { subtitle: h }, 'sub' + slide.id)} />
          </Field>
          <label className="pp-check">
            <input type="checkbox" checked={opts.includes('t')} onChange={(e) => toggle('t', e.target.checked)} /> Align content to top
          </label>
          <label className="pp-check">
            <input type="checkbox" checked={opts.includes('allowframebreaks')} onChange={(e) => toggle('allowframebreaks', e.target.checked)} /> Split long content over several slides
          </label>
        </>
      )}
      {slide.kind !== 'section' && (
        <label className="pp-check">
          <input type="checkbox" checked={opts.includes('plain')} onChange={(e) => toggle('plain', e.target.checked)} /> Plain (hide header &amp; footer)
        </label>
      )}
      {slide.kind === 'section' && (
        <>
          <Field label="Section name">
            <RichText className="pp-input" html={slide.title} inline editable onChange={(h) => updateSlide(index, { title: h }, 'title' + slide.id)} />
          </Field>
          <label className="pp-check">
            <input type="checkbox" checked={slide.showPage} onChange={(e) => updateSlide(index, { showPage: e.target.checked })} /> Show a section title slide
          </label>
          <label className="pp-check">
            <input type="checkbox" checked={opts.includes('subsection')} onChange={(e) => toggle('subsection', e.target.checked)} /> Subsection
          </label>
        </>
      )}
    </section>
  );
}

function BlockProps({ block }: { block: Block }) {
  switch (block.type) {
    case 'text':
      return (
        <section className="pp-section">
          <h3>Text box</h3>
          <Field label="Alignment">
            <select value={block.align} onChange={(e) => updateBlock(block.id, { align: e.target.value as 'left' })}>
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </Field>
          <label className="pp-check">
            <input type="checkbox" checked={block.reveal} onChange={(e) => updateBlock(block.id, { reveal: e.target.checked })} /> Reveal list items one by one
          </label>
          <p className="pp-tip">
            Tip: type <code>$x^2$</code> for inline math, <kbd>Tab</kbd>/<kbd>Shift+Tab</kbd> to change list level.
          </p>
        </section>
      );
    case 'box':
      return (
        <section className="pp-section">
          <h3>Beamer block</h3>
          <Field label="Style">
            <select value={block.variant} onChange={(e) => updateBlock(block.id, { variant: e.target.value as BoxVariant })}>
              <option value="block">block</option>
              <option value="alertblock">alertblock</option>
              <option value="exampleblock">exampleblock</option>
            </select>
          </Field>
        </section>
      );
    case 'math':
      return (
        <section className="pp-section">
          <h3>Equation</h3>
          <textarea
            className="mono pp-math"
            data-math-side={block.id}
            value={block.tex}
            rows={4}
            spellCheck={false}
            onChange={(e) => updateBlock(block.id, { tex: e.target.value }, 'mt' + block.id)}
            onKeyDown={(e) => e.stopPropagation()}
          />
          <label className="pp-check">
            <input type="checkbox" checked={block.numbered} onChange={(e) => updateBlock(block.id, { numbered: e.target.checked })} /> Numbered (equation)
          </label>
          {SYMBOLS.map((g) => (
            <div key={g.group} className="sym-group">
              <div className="sym-title">{g.group}</div>
              <div className="sym-grid">
                {g.items.map(([ins, show]) => (
                  <button
                    key={ins}
                    title={ins}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertIntoMath(block.id, ins)}
                    dangerouslySetInnerHTML={{ __html: renderTex(show, false) }}
                  />
                ))}
              </div>
            </div>
          ))}
        </section>
      );
    case 'image':
      return (
        <section className="pp-section">
          <h3>Picture</h3>
          <button
            className="pp-button"
            onClick={async () => {
              const n = await pickImage();
              if (n) updateBlock(block.id, { name: n });
            }}
          >
            {block.name ? 'Change picture…' : 'Choose picture…'}
          </button>
          <Field label="File path in .tex">
            <input value={block.name} onChange={(e) => updateBlock(block.id, { name: e.target.value }, 'in' + block.id)} />
          </Field>
          {block.name && !getState().deck.assets[block.name] && (
            <button
              className="pp-button"
              onClick={async () => {
                const n = await pickImage();
                if (!n) return;
                // relink: store picked data under the existing name
                const st = getState();
                const data = st.deck.assets[n];
                mutate((d) => {
                  d.assets = { ...d.assets, [block.name]: data };
                  delete d.assets[n];
                });
              }}
            >
              Relink missing file…
            </button>
          )}
          <Field label={`Width: ${Math.round(block.width * 100)}% of line`}>
            <input type="range" min={10} max={100} value={Math.round(block.width * 100)} onChange={(e) => updateBlock(block.id, { width: Number(e.target.value) / 100 }, 'iw' + block.id)} />
          </Field>
        </section>
      );
    case 'table': {
      const cols = Math.max(1, ...block.rows.map((r) => r.length));
      const setRows = (rows: string[][], align = block.align) => updateBlock(block.id, { rows, align });
      return (
        <section className="pp-section">
          <h3>Table</h3>
          <div className="pp-row">
            <button className="pp-button" onClick={() => setRows([...block.rows, Array(cols).fill('')])}>+ Row</button>
            <button className="pp-button" disabled={block.rows.length <= 1} onClick={() => setRows(block.rows.slice(0, -1))}>− Row</button>
          </div>
          <div className="pp-row">
            <button className="pp-button" onClick={() => setRows(block.rows.map((r) => [...r, ...Array(Math.max(0, cols - r.length)).fill(''), '']), block.align + 'c')}>+ Column</button>
            <button className="pp-button" disabled={cols <= 1} onClick={() => setRows(block.rows.map((r) => r.slice(0, cols - 1)), block.align.slice(0, cols - 1))}>− Column</button>
          </div>
          <label className="pp-check">
            <input type="checkbox" checked={block.header} onChange={(e) => updateBlock(block.id, { header: e.target.checked })} /> Header row (bold)
          </label>
          <label className="pp-check">
            <input type="checkbox" checked={block.borders} onChange={(e) => updateBlock(block.id, { borders: e.target.checked })} /> Grid lines
          </label>
          <Field label="Column alignment">
            <div className="pp-row">
              {Array.from({ length: cols }, (_, k) => (
                <select
                  key={k}
                  value={block.align[k] ?? 'c'}
                  onChange={(e) => {
                    const a = block.align.padEnd(cols, 'c').split('');
                    a[k] = e.target.value;
                    updateBlock(block.id, { align: a.join('') });
                  }}
                >
                  <option value="l">L</option>
                  <option value="c">C</option>
                  <option value="r">R</option>
                </select>
              ))}
            </div>
          </Field>
        </section>
      );
    }
    case 'code':
      return (
        <section className="pp-section">
          <h3>Code listing</h3>
          <Field label="Language">
            <select value={block.language} onChange={(e) => updateBlock(block.id, { language: e.target.value })}>
              {['None', 'Python', 'C', 'C++', 'Java', 'Matlab', 'R', 'HTML', 'SQL', 'bash', 'Fortran', 'Haskell', 'Pascal', 'Perl', 'PHP', 'Ruby', 'XML', 'TeX'].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </Field>
          <p className="pp-tip">Uses the <code>listings</code> package; the frame is made <code>[fragile]</code> automatically.</p>
        </section>
      );
    case 'columns': {
      const setN = (n: number) => {
        mutate((d) => {
          const st = getState();
          const b = findBlock(d.slides[st.current].blocks, block.id);
          if (!b || b.type !== 'columns') return;
          const w = Math.floor((0.96 / n) * 100) / 100;
          while (b.columns.length < n) b.columns.push(newColumn(w, [newBlock('text')]));
          if (b.columns.length > n) {
            const extra = b.columns.splice(n);
            extra.forEach((c) => b.columns[n - 1].blocks.push(...c.blocks));
          }
          b.columns.forEach((c) => (c.width = w));
        });
      };
      return (
        <section className="pp-section">
          <h3>Columns</h3>
          <Field label="Number of columns">
            <select value={block.columns.length} onChange={(e) => setN(Number(e.target.value))}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </Field>
          {block.columns.map((c, k) => (
            <Field key={c.id} label={`Column ${k + 1}: ${Math.round(c.width * 100)}%`}>
              <input
                type="range"
                min={10}
                max={100}
                value={Math.round(c.width * 100)}
                onChange={(e) => {
                  const cols = block.columns.map((x) => (x.id === c.id ? { ...x, width: Number(e.target.value) / 100 } : x));
                  updateBlock(block.id, { columns: cols }, 'cw' + c.id);
                }}
              />
            </Field>
          ))}
          <p className="pp-tip">Click inside an empty column, then use Insert to add content to it.</p>
        </section>
      );
    }
    case 'pause':
      return (
        <section className="pp-section">
          <h3>Pause</h3>
          <p className="pp-tip">
            Everything after this point appears on the next click (<code>\pause</code>).
          </p>
        </section>
      );
    case 'raw':
      return (
        <section className="pp-section">
          <h3>Raw LaTeX</h3>
          <p className="pp-tip">This code is written to the .tex file exactly as typed. Use it for TikZ pictures, custom macros, etc. Extra packages go in Design → Preamble.</p>
        </section>
      );
  }
}

export function PropertiesPanel() {
  const deck = useApp((s) => s.deck);
  const current = useApp((s) => s.current);
  const selId = useApp((s) => s.selectedBlock);
  const slide = deck.slides[current];
  if (!slide) return null;
  const block = selId ? findBlock(slide.blocks, selId) : null;
  const col = selId && !block ? findColumn(slide.blocks, selId) : null;
  return (
    <aside className="props-panel">
      {block && <BlockProps block={block} />}
      {col && (
        <section className="pp-section">
          <h3>Column</h3>
          <p className="pp-tip">New blocks from the Insert tab will be added to this column.</p>
        </section>
      )}
      <SlideProps slide={slide} index={current} />
    </aside>
  );
}

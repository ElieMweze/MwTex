import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import {
  addSlide,
  deleteSlide,
  duplicateSlide,
  getState,
  insertNewBlock,
  insertBlock,
  redo,
  setState,
  undo,
  updateBlock,
  updateMeta,
  useApp,
} from '../store';
import { execFormat, insertInlineMath, toggleSpanClass, activeEditor } from '../editor/RichText';
import { COLOR_THEMES, FONT_THEMES, THEMES, getPalette, getTheme } from '../themes/themes';
import { findBlock, newBlock, newColumn } from '../model/deck';
import type { AspectRatio, Block } from '../model/types';
import { pickImage } from './imagePick';
import { exportPdf, exportProject, openFile, openInOverleaf, saveFile } from '../fileio';
import { isDesktop } from '../desktop';
import { printDeck } from './PrintView';

type Tab = 'home' | 'insert' | 'design' | 'animations' | 'show' | 'view';

function Btn({
  icon,
  label,
  onClick,
  big,
  active,
  disabled,
  title,
  keepFocus = true,
}: {
  icon: string;
  label?: string;
  onClick: () => void;
  big?: boolean;
  active?: boolean;
  disabled?: boolean;
  title?: string;
  keepFocus?: boolean;
}) {
  return (
    <button
      className={`rb-btn ${big ? 'big' : 'small'} ${active ? 'active' : ''}`}
      title={title ?? label}
      disabled={disabled}
      onMouseDown={(e) => keepFocus && e.preventDefault()}
      onClick={onClick}
    >
      <Icon name={icon} size={big ? 26 : 16} />
      {label && <span>{label}</span>}
    </button>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rb-group">
      <div className="rb-group-body">{children}</div>
      <div className="rb-group-label">{label}</div>
    </div>
  );
}

function FmtBtn({ cmd, label, title, style }: { cmd: () => void; label: string; title: string; style?: React.CSSProperties }) {
  return (
    <button className="rb-btn fmt" title={title} onMouseDown={(e) => e.preventDefault()} onClick={cmd} style={style}>
      {label}
    </button>
  );
}

const COLORS = ['#000000', '#7F7F7F', '#C0392B', '#E67E22', '#F1C40F', '#27AE60', '#16A085', '#2980B9', '#3333B3', '#8E44AD', '#D35400', '#FFFFFF'];

function needEditor(): boolean {
  if (!activeEditor) {
    setState({ toast: 'Click inside a text first, then apply formatting.' });
    window.setTimeout(() => setState({ toast: null }), 2500);
    return false;
  }
  return true;
}

function Dropdown({ label, icon, items }: { label: string; icon: string; items: { label: string; icon?: string; onClick: () => void }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);
  return (
    <div className="rb-dd" ref={ref}>
      <button className="rb-btn big" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>
        <Icon name={icon} size={26} />
        <span>
          {label} ▾
        </span>
      </button>
      {open && (
        <div className="rb-menu">
          {items.map((it) => (
            <button
              key={it.label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setOpen(false);
                it.onClick();
              }}
            >
              {it.icon && <Icon name={it.icon} size={16} />} {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ColorPicker() {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState('#C0392B');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);
  const apply = (c: string) => {
    setLast(c);
    setOpen(false);
    if (needEditor()) execFormat('foreColor', c);
  };
  return (
    <div className="rb-color" ref={ref}>
      <button className="rb-btn fmt" title="Font colour" onMouseDown={(e) => e.preventDefault()} onClick={() => apply(last)}>
        <span style={{ borderBottom: `4px solid ${last}`, fontWeight: 700 }}>A</span>
      </button>
      <button className="rb-btn fmt caret" title="More colours" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>
        ▾
      </button>
      {open && (
        <div className="rb-swatches" onMouseDown={(e) => e.preventDefault()}>
          {COLORS.map((c) => (
            <button key={c} style={{ background: c }} title={c} onClick={() => apply(c)} />
          ))}
          <label className="custom" title="Custom colour">
            <input type="color" value={last} onChange={(e) => apply(e.target.value)} />
            Custom…
          </label>
        </div>
      )}
    </div>
  );
}

function selectedBlock(): Block | null {
  const st = getState();
  const id = st.selectedBlock;
  if (!id) return null;
  return findBlock(st.deck.slides[st.current].blocks, id);
}

function setAlign(a: 'left' | 'center' | 'right') {
  const b = selectedBlock();
  if (b?.type === 'text') updateBlock(b.id, { align: a });
  else setState({ toast: 'Select a text box to align it.' });
}

function ThemeCard({ name, current, colorTheme, onPick }: { name: string; current: boolean; colorTheme: string; onPick: () => void }) {
  const t = getTheme(name);
  const p = getPalette(t, colorTheme);
  return (
    <button className={`theme-card ${current ? 'current' : ''}`} title={name} onClick={onPick}>
      <div className="tc-slide" style={{ background: p.bg }}>
        {t.headline !== 'none' && <div className="tc-head" style={{ background: t.headline === 'miniframes' ? p.darker : p.dark }} />}
        <div
          className="tc-title"
          style={
            t.frametitle === 'plain' || t.frametitle === 'right'
              ? { color: p.structure, background: 'transparent', textAlign: t.frametitle === 'right' ? 'right' : 'left' }
              : { background: t.frametitle === 'shaded' ? `linear-gradient(90deg, ${p.darker}, ${p.structure})` : p.structure, color: p.onStructure }
          }
        >
          Title
        </div>
        <div className="tc-lines">
          <i style={{ background: t.accent ?? p.structure }} />
          <i style={{ background: p.fg, opacity: 0.25 }} />
          <i style={{ background: p.fg, opacity: 0.25, width: '50%' }} />
        </div>
        {t.footline !== 'none' && t.footline !== 'page' && (
          <div className="tc-foot">
            <i style={{ background: p.darker }} />
            <i style={{ background: p.dark }} />
            {t.footline === 'infolines' && <i style={{ background: p.structure }} />}
          </div>
        )}
      </div>
      <div className="tc-name">{name}</div>
    </button>
  );
}

export function Ribbon({ onFile }: { onFile: () => void }) {
  const [tab, setTab] = useState<Tab>('home');
  const meta = useApp((s) => s.deck.meta);
  const canUndo = useApp((s) => s.canUndo);
  const canRedo = useApp((s) => s.canRedo);
  const showCode = useApp((s) => s.showCode);
  const showPdf = useApp((s) => s.showPdf);
  const showNotes = useApp((s) => s.showNotes);
  const sel = useApp((s) => (s.selectedBlock ? findBlock(s.deck.slides[s.current]?.blocks ?? [], s.selectedBlock) : null));
  const current = useApp((s) => s.current);

  const insertImage = async () => {
    const r = await pickImage();
    if (!r) return;
    const b = newBlock('image');
    if (b.type === 'image') b.name = r;
    insertBlock(b);
  };
  const insertColumns = (n: number) => {
    const b = newBlock('columns');
    if (b.type === 'columns') {
      const w = Math.floor((0.96 / n) * 100) / 100;
      b.columns = Array.from({ length: n }, () => newColumn(w, [newBlock('text')]));
    }
    insertBlock(b);
  };
  const mathInline = () => {
    if (activeEditor) insertInlineMath();
    else insertNewBlock('math');
  };

  const tabs: [Tab, string][] = [
    ['home', 'Home'],
    ['insert', 'Insert'],
    ['design', 'Design'],
    ['animations', 'Animations'],
    ['show', 'Slide Show'],
    ['view', 'View'],
  ];

  return (
    <div className="ribbon">
      <div className="rb-tabs">
        <button className="rb-tab file" onClick={onFile}>
          File
        </button>
        {tabs.map(([k, l]) => (
          <button key={k} className={`rb-tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)} onMouseDown={(e) => e.preventDefault()}>
            {l}
          </button>
        ))}
      </div>
      <div className="rb-panel">
        {tab === 'home' && (
          <>
            <Group label="Undo">
              <div className="rb-col">
                <Btn icon="undo" label="Undo" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)" />
                <Btn icon="redo" label="Redo" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Y)" />
              </div>
            </Group>
            <Group label="Slides">
              <Dropdown
                label="New Slide"
                icon="newslide"
                items={[
                  { label: 'Content slide', icon: 'slide', onClick: () => addSlide('frame') },
                  { label: 'Title slide', icon: 'title', onClick: () => addSlide('title') },
                  { label: 'Section header', icon: 'section', onClick: () => addSlide('section') },
                  { label: 'Outline (table of contents)', icon: 'outline', onClick: () => addSlide('outline') },
                ]}
              />
              <div className="rb-col">
                <Btn icon="copy" label="Duplicate" onClick={() => duplicateSlide()} />
                <Btn icon="trash" label="Delete" onClick={() => deleteSlide()} />
              </div>
            </Group>
            <Group label="Font">
              <div className="rb-rows">
                <div className="rb-row">
                  <FmtBtn label="B" title="Bold (Ctrl+B)" style={{ fontWeight: 800 }} cmd={() => needEditor() && execFormat('bold')} />
                  <FmtBtn label="I" title="Italic (Ctrl+I)" style={{ fontStyle: 'italic', fontFamily: 'serif' }} cmd={() => needEditor() && execFormat('italic')} />
                  <FmtBtn label="U" title="Underline (Ctrl+U)" style={{ textDecoration: 'underline' }} cmd={() => needEditor() && execFormat('underline')} />
                  <FmtBtn label="</>" title="Monospace (\texttt)" style={{ fontFamily: 'monospace', fontSize: 11 }} cmd={() => needEditor() && toggleSpanClass('mw-code')} />
                  <FmtBtn label="!" title="Alert (\alert) – theme alert colour" style={{ color: '#d00', fontWeight: 800 }} cmd={() => needEditor() && toggleSpanClass('mw-alert')} />
                </div>
                <div className="rb-row">
                  <ColorPicker />
                  <button className="rb-btn fmt" title="Superscript" onMouseDown={(e) => e.preventDefault()} onClick={() => needEditor() && execFormat('superscript')}>
                    <span>x<sup>2</sup></span>
                  </button>
                  <button className="rb-btn fmt" title="Subscript" onMouseDown={(e) => e.preventDefault()} onClick={() => needEditor() && execFormat('subscript')}>
                    <span>x<sub>2</sub></span>
                  </button>
                  <button className="rb-btn fmt" title="Clear formatting" onMouseDown={(e) => e.preventDefault()} onClick={() => needEditor() && execFormat('removeFormat')}>
                    <Icon name="clear" size={15} />
                  </button>
                  <button
                    className="rb-btn fmt"
                    title="Link (\href)"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      if (!needEditor()) return;
                      const url = window.prompt('Link address', 'https://');
                      if (url) execFormat('createLink', url);
                    }}
                  >
                    <Icon name="link" size={15} />
                  </button>
                </div>
              </div>
            </Group>
            <Group label="Paragraph">
              <div className="rb-rows">
                <div className="rb-row">
                  <Btn icon="list" title="Bullets (itemize)" onClick={() => needEditor() && execFormat('insertUnorderedList')} />
                  <Btn icon="olist" title="Numbering (enumerate)" onClick={() => needEditor() && execFormat('insertOrderedList')} />
                  <Btn icon="outdent" title="Decrease level (Shift+Tab)" onClick={() => needEditor() && execFormat('outdent')} />
                  <Btn icon="indent" title="Increase level (Tab)" onClick={() => needEditor() && execFormat('indent')} />
                </div>
                <div className="rb-row">
                  <Btn icon="alignl" title="Align left" active={sel?.type === 'text' && sel.align === 'left'} onClick={() => setAlign('left')} />
                  <Btn icon="alignc" title="Center (center environment)" active={sel?.type === 'text' && sel.align === 'center'} onClick={() => setAlign('center')} />
                  <Btn icon="alignr" title="Align right (flushright)" active={sel?.type === 'text' && sel.align === 'right'} onClick={() => setAlign('right')} />
                </div>
              </div>
            </Group>
            <Group label="Insert">
              <Btn big icon="text" label="Text" onClick={() => insertNewBlock('text')} />
              <Btn big icon="sigma" label="Equation" onClick={() => insertNewBlock('math')} />
              <Btn big icon="fx" label="Inline math" title="Insert $…$ in the text (Ctrl+M)" onClick={mathInline} />
              <Btn big icon="image" label="Picture" onClick={insertImage} />
            </Group>
          </>
        )}
        {tab === 'insert' && (
          <>
            <Group label="Text">
              <Btn big icon="text" label="Text box" onClick={() => insertNewBlock('text')} />
              <Btn big icon="list" label="Bullets" onClick={() => insertNewBlock('text', { ordered: false })} />
              <Btn big icon="olist" label="Numbered" onClick={() => insertNewBlock('text', { ordered: true })} />
            </Group>
            <Group label="Beamer blocks">
              <Btn big icon="block" label="Block" onClick={() => insertNewBlock('box', { variant: 'block' })} />
              <Btn big icon="alert" label="Alert block" onClick={() => insertNewBlock('box', { variant: 'alertblock' })} />
              <Btn big icon="example" label="Example" onClick={() => insertNewBlock('box', { variant: 'exampleblock' })} />
            </Group>
            <Group label="Math">
              <Btn big icon="sigma" label="Equation" onClick={() => insertNewBlock('math')} />
              <Btn big icon="fx" label="Inline math" title="Insert $…$ in the text (Ctrl+M)" onClick={mathInline} />
            </Group>
            <Group label="Illustrations">
              <Btn big icon="image" label="Picture" onClick={insertImage} />
              <Btn big icon="table" label="Table" onClick={() => insertNewBlock('table')} />
            </Group>
            <Group label="Layout">
              <Btn big icon="columns" label="2 columns" onClick={() => insertColumns(2)} />
              <Btn big icon="columns3" label="3 columns" onClick={() => insertColumns(3)} />
            </Group>
            <Group label="Advanced">
              <Btn big icon="code" label="Code" onClick={() => insertNewBlock('code')} />
              <Btn big icon="pause" label="Pause" onClick={() => insertNewBlock('pause')} />
              <Btn big icon="raw" label="LaTeX" title="Raw LaTeX block (TikZ, custom commands…)" onClick={() => insertNewBlock('raw')} />
            </Group>
          </>
        )}
        {tab === 'design' && (
          <>
            <Group label="Themes">
              <div className="theme-gallery">
                {THEMES.map((t) => (
                  <ThemeCard key={t.name} name={t.name} colorTheme={meta.colorTheme} current={meta.theme === t.name} onPick={() => updateMeta({ theme: t.name })} />
                ))}
              </div>
            </Group>
            <Group label="Variants">
              <div className="rb-form">
                <label>
                  Colours
                  <select value={meta.colorTheme} onChange={(e) => updateMeta({ colorTheme: e.target.value })}>
                    {COLOR_THEMES.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Fonts
                  <select value={meta.fontTheme} onChange={(e) => updateMeta({ fontTheme: e.target.value })}>
                    {FONT_THEMES.map((c) => (
                      <option key={c} value={c}>
                        {c || 'default (sans)'}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Font size
                  <select value={meta.fontSize} onChange={(e) => updateMeta({ fontSize: Number(e.target.value) })}>
                    {[8, 9, 10, 11, 12, 14, 17, 20].map((n) => (
                      <option key={n} value={n}>
                        {n} pt
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </Group>
            <Group label="Customize">
              <div className="rb-form">
                <label>
                  Slide size
                  <select value={meta.aspectRatio} onChange={(e) => updateMeta({ aspectRatio: e.target.value as AspectRatio })}>
                    <option value="169">Widescreen 16:9</option>
                    <option value="1610">16:10</option>
                    <option value="43">Standard 4:3</option>
                    <option value="149">14:9</option>
                    <option value="32">3:2</option>
                    <option value="54">5:4</option>
                  </select>
                </label>
                <label className="check">
                  <input type="checkbox" checked={meta.navigationSymbols} onChange={(e) => updateMeta({ navigationSymbols: e.target.checked })} />
                  Navigation symbols
                </label>
                <label className="check">
                  <input type="checkbox" checked={meta.outlineAtSections} onChange={(e) => updateMeta({ outlineAtSections: e.target.checked })} />
                  Outline at each section
                </label>
              </div>
            </Group>
            <Group label="Document">
              <Btn big icon="info" label="Properties" onClick={() => window.dispatchEvent(new Event('mwtex:props'))} keepFocus={false} />
              <Btn big icon="latex" label="Preamble" onClick={() => window.dispatchEvent(new Event('mwtex:preamble'))} keepFocus={false} />
            </Group>
          </>
        )}
        {tab === 'animations' && (
          <>
            <Group label="Overlays">
              <Btn
                big
                icon="reveal"
                label="Reveal items one by one"
                active={sel?.type === 'text' && sel.reveal}
                onClick={() => {
                  if (sel?.type === 'text') updateBlock(sel.id, { reveal: !sel.reveal });
                  else setState({ toast: 'Select a text box with a list first.' });
                }}
              />
              <Btn big icon="pause" label="Insert pause" onClick={() => insertNewBlock('pause')} />
            </Group>
            <div className="rb-help">
              Beamer builds slides step by step: <b>Reveal</b> writes <code>[&lt;+-&gt;]</code> on lists, and a <b>Pause</b> writes <code>\pause</code>. Preview them with Slide Show.
            </div>
          </>
        )}
        {tab === 'show' && (
          <>
            <Group label="Start Slide Show">
              <Btn big icon="play" label="From Beginning" title="F5" onClick={() => setState({ presenting: { from: 0 } })} keepFocus={false} />
              <Btn big icon="playcur" label="From Current" title="Shift+F5" onClick={() => setState({ presenting: { from: current } })} keepFocus={false} />
            </Group>
            <Group label="Output">
              <Btn big icon="pdf" label="PDF preview" title="Compile and show the real Beamer PDF (F7)" active={showPdf} onClick={() => setState({ showPdf: !showPdf, showCode: false })} keepFocus={false} />
              {isDesktop && <Btn big icon="save" label="Export PDF" onClick={() => void exportPdf()} keepFocus={false} />}
              <Btn big icon="print" label="Print" onClick={printDeck} keepFocus={false} />
              <Btn big icon="cloud" label="Compile on Overleaf" onClick={openInOverleaf} keepFocus={false} />
              <Btn big icon="zip" label="Export project" onClick={exportProject} keepFocus={false} />
            </Group>
          </>
        )}
        {tab === 'view' && (
          <>
            <Group label="Show">
              <Btn big icon="pdf" label="PDF preview" active={showPdf} onClick={() => setState({ showPdf: !showPdf, showCode: false })} />
              <Btn big icon="latex" label="LaTeX code" active={showCode} onClick={() => setState({ showCode: !showCode, showPdf: false })} />
              <Btn big icon="notes" label="Notes" active={showNotes} onClick={() => setState({ showNotes: !showNotes })} />
            </Group>
            <Group label="Zoom">
              <Btn big icon="zoomout" label="Zoom out" onClick={() => setState({ zoom: Math.max(0.3, (getState().zoom || 1) - 0.1) })} />
              <Btn big icon="zoomin" label="Zoom in" onClick={() => setState({ zoom: Math.min(3, (getState().zoom || 1) + 0.1) })} />
              <Btn big icon="fit" label="Fit to window" onClick={() => setState({ zoom: 0 })} />
            </Group>
            <Group label="File">
              <Btn big icon="open" label="Open" onClick={openFile} keepFocus={false} />
              <Btn big icon="save" label="Save" onClick={() => saveFile()} keepFocus={false} />
            </Group>
          </>
        )}
      </div>
    </div>
  );
}

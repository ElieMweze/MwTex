import { useEffect, useState } from 'react';
import { Ribbon } from './ui/Ribbon';
import { SlidePanel } from './ui/SlidePanel';
import { Workspace } from './ui/Workspace';
import { PropertiesPanel } from './ui/PropertiesPanel';
import { CodePanel } from './ui/CodePanel';
import { PdfPanel } from './ui/PdfPanel';
import { desktop, isDesktop } from './desktop';
import { compileDeck, markStale } from './compile';
import { Presenter } from './ui/Presenter';
import { Backstage } from './ui/Backstage';
import { PreambleDialog, PropertiesDialog } from './ui/Dialogs';
import { Icon } from './ui/Icon';
import { addSlide, deleteBlock, getState, redo, selectSlide, setState, undo, useApp } from './store';
import { openFile, openText, saveFile } from './fileio';
import { imageFileToAsset } from './ui/imagePick';
import { insertBlock } from './store';
import { newBlock } from './model/deck';

function isTyping(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
}

export default function App() {
  const showCode = useApp((s) => s.showCode);
  const showPdf = useApp((s) => s.showPdf);
  const deckObj = useApp((s) => s.deck);
  const presenting = useApp((s) => s.presenting);
  const toastMsg = useApp((s) => s.toast);
  const file = useApp((s) => s.file);
  const dirty = useApp((s) => s.dirty);
  const canUndo = useApp((s) => s.canUndo);
  const canRedo = useApp((s) => s.canRedo);
  const current = useApp((s) => s.current);
  const count = useApp((s) => s.deck.slides.length);
  const theme = useApp((s) => s.deck.meta.theme);
  const [backstage, setBackstage] = useState(false);
  const [dialog, setDialog] = useState<'props' | 'preamble' | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const p = () => setDialog('props');
    const q = () => setDialog('preamble');
    window.addEventListener('mwtex:props', p);
    window.addEventListener('mwtex:preamble', q);
    return () => {
      window.removeEventListener('mwtex:props', p);
      window.removeEventListener('mwtex:preamble', q);
    };
  }, []);

  useEffect(() => {
    markStale();
  }, [deckObj]);

  // desktop: open a .tex given on the command line / from the file manager
  useEffect(() => {
    if (!desktop) return;
    desktop.initialFile().then((f) => {
      if (f && !f.error) openText(f.text, f.name, null, f.path);
      else if (f?.error) setState({ toast: `Could not open file: ${f.error}` });
    });
    desktop.onOpenRequest((f) => {
      if (!getState().dirty || window.confirm('Discard unsaved changes and open this file?')) openText(f.text, f.name, null, f.path);
    });
  }, []);

  useEffect(() => {
    document.title = `${dirty ? '• ' : ''}${file.name} — MwTex`;
  }, [file.name, dirty]);

  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => {
      if (getState().dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBefore);
    return () => window.removeEventListener('beforeunload', onBefore);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (getState().presenting) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 's') {
        e.preventDefault();
        saveFile(e.shiftKey);
      } else if (mod && k === 'o') {
        e.preventDefault();
        openFile();
      } else if (mod && e.key === 'Enter') {
        e.preventDefault();
        addSlide('frame');
      } else if (e.key === 'F7') {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        setState({ showPdf: true, showCode: false });
        if (isDesktop) window.setTimeout(() => void compileDeck(getState().deck), 0);
      } else if (e.key === 'F5') {
        e.preventDefault();
        setState({ presenting: { from: e.shiftKey ? getState().current : 0 } });
      } else if (!isTyping()) {
        if (mod && k === 'z' && !e.shiftKey) {
          e.preventDefault();
          undo();
        } else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) {
          e.preventDefault();
          redo();
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && getState().selectedBlock) {
          e.preventDefault();
          deleteBlock(getState().selectedBlock!);
        } else if (e.key === 'PageDown') {
          selectSlide(getState().current + 1);
        } else if (e.key === 'PageUp') {
          selectSlide(getState().current - 1);
        } else if (e.key === 'Escape') {
          setState({ selectedBlock: null });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onDrop = async (e: React.DragEvent) => {
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (!f) return;
    e.preventDefault();
    if (/\.tex$/i.test(f.name)) {
      if (!getState().dirty || window.confirm('Discard unsaved changes and open this file?')) openText(await f.text(), f.name);
    } else if (/^image\/|pdf$/.test(f.type)) {
      const name = await imageFileToAsset(f);
      const b = newBlock('image');
      if (b.type === 'image') b.name = name;
      insertBlock(b);
    }
  };

  return (
    <div
      className="app"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <header className="titlebar">
        <div className="tb-logo">
          <img src="./favicon.svg" alt="" width={20} height={20} />
          <span>
            Mw<b>TeX</b>
          </span>
        </div>
        <div className="tb-quick">
          <button title="Save (Ctrl+S)" onClick={() => saveFile()}>
            <Icon name="save" size={16} />
          </button>
          <button title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
            <Icon name="undo" size={16} />
          </button>
          <button title="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}>
            <Icon name="redo" size={16} />
          </button>
        </div>
        <div className="tb-file">
          {file.name}
          {dirty && <span className="tb-dirty" title="Unsaved changes">●</span>}
        </div>
        <div className="tb-right">
          <button className="tb-pdf" onClick={() => setState({ showPdf: !getState().showPdf, showCode: false })} title="Show the compiled PDF (F7)">
            <Icon name="pdf" size={14} /> PDF
          </button>
          <button className="tb-present" onClick={() => setState({ presenting: { from: getState().current } })} title="Present from current slide (Shift+F5)">
            <Icon name="play" size={14} /> Present
          </button>
        </div>
      </header>
      <Ribbon onFile={() => setBackstage(true)} />
      <main className="main">
        <SlidePanel />
        <Workspace />
        {showPdf ? <PdfPanel /> : showCode ? <CodePanel /> : <PropertiesPanel />}
      </main>
      <footer className="statusbar">
        <span>
          Slide {current + 1} of {count}
        </span>
        <span>Theme: {theme}</span>
        <span className="sb-spacer" />
        <button onClick={() => setState({ showPdf: !showPdf, showCode: false })}>{showPdf ? 'Hide PDF' : 'PDF preview'}</button>
        <button onClick={() => setState({ showCode: !showCode, showPdf: false })}>{showCode ? 'Hide LaTeX' : 'Show LaTeX'}</button>
        <button onClick={() => setState({ showNotes: !getState().showNotes })}>Notes</button>
      </footer>
      {backstage && <Backstage onClose={() => setBackstage(false)} />}
      {dialog === 'props' && <PropertiesDialog onClose={() => setDialog(null)} />}
      {dialog === 'preamble' && <PreambleDialog onClose={() => setDialog(null)} />}
      {presenting && <Presenter from={presenting.from} />}
      {toastMsg && <div className="toast">{toastMsg}</div>}
      {dragging && <div className="drop-overlay">Drop a .tex file to open it, or an image to insert it</div>}
    </div>
  );
}

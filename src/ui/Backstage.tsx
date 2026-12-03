import { Icon } from './Icon';
import { confirmDiscard, exportPdf, exportProject, openFile, openInOverleaf, saveFile, downloadTexOnly } from '../fileio';
import { isDesktop } from '../desktop';
import { newDocument, useApp } from '../store';
import { printDeck } from './PrintView';

export function Backstage({ onClose }: { onClose: () => void }) {
  const file = useApp((s) => s.file);
  const meta = useApp((s) => s.deck.meta);
  const n = useApp((s) => s.deck.slides.length);
  const run = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const items: { icon: string; label: string; desc: string; fn: () => void }[] = [
    { icon: 'file', label: 'New', desc: 'Blank presentation', fn: () => confirmDiscard() && newDocument(false) },
    { icon: 'slide', label: 'New from sample', desc: 'A tour of MwTex features', fn: () => confirmDiscard() && newDocument(true) },
    { icon: 'open', label: 'Open…', desc: 'Open a Beamer .tex file (Ctrl+O)', fn: openFile },
    { icon: 'save', label: 'Save', desc: 'Save as .tex (Ctrl+S)', fn: () => saveFile() },
    { icon: 'saveas', label: 'Save As…', desc: 'Save a copy under a new name', fn: () => saveFile(true) },
    { icon: 'latex', label: 'Download clean .tex', desc: 'The .tex without embedded image data', fn: downloadTexOnly },
    { icon: 'zip', label: 'Export project (.zip)', desc: '.tex + images folder, ready for pdflatex', fn: exportProject },
    ...(isDesktop ? [{ icon: 'pdf', label: 'Export PDF', desc: 'Compile with your local LaTeX and save the PDF', fn: () => void exportPdf() }] : []),
    { icon: 'cloud', label: 'Compile on Overleaf', desc: 'Opens the project in Overleaf to build the PDF', fn: openInOverleaf },
    { icon: 'print', label: 'Print / Save as PDF', desc: 'Print the slides from the browser', fn: printDeck },
  ];
  return (
    <div className="backstage" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bs-side">
        <button className="bs-back" onClick={onClose}>
          ← Back
        </button>
        {items.map((it) => (
          <button key={it.label} className="bs-item" onClick={run(it.fn)}>
            <Icon name={it.icon} size={20} />
            <span>
              <b>{it.label}</b>
              <small>{it.desc}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="bs-main">
        <h1>
          Mw<span>T</span>e<span>X</span>
        </h1>
        <p className="bs-tag">Beamer presentations, as easy as PowerPoint.</p>
        <div className="bs-info">
          <div>
            <b>File</b> {file.name}
          </div>
          <div>
            <b>Slides</b> {n}
          </div>
          <div>
            <b>Theme</b> {meta.theme}
            {meta.colorTheme ? ` / ${meta.colorTheme}` : ''}
          </div>
        </div>
        <h2>How it works</h2>
        <ul>
          <li>Everything you build is a real LaTeX Beamer document. Saving writes a standard <code>.tex</code> file you can compile with <code>pdflatex</code>, on Overleaf, or reopen in MwTex.</li>
          <li>Images are embedded at the end of the saved .tex (as comments LaTeX ignores) so a single file reopens with its pictures. Use <i>Export project</i> to get the image files for compiling.</li>
          <li>Any LaTeX MwTex does not understand is kept as a <i>raw LaTeX</i> block, so nothing in your file is lost.</li>
        </ul>
        <h2>Keyboard</h2>
        <table className="bs-keys">
          <tbody>
            <tr><td>Ctrl+S / Ctrl+O</td><td>Save / Open</td></tr>
            <tr><td>Ctrl+Z / Ctrl+Y</td><td>Undo / Redo</td></tr>
            <tr><td>Ctrl+B / I / U</td><td>Bold / Italic / Underline</td></tr>
            <tr><td>Ctrl+M</td><td>Inline math $…$</td></tr>
            <tr><td>Tab / Shift+Tab</td><td>List level</td></tr>
            <tr><td>Ctrl+Enter</td><td>New slide</td></tr>
            <tr><td>F5 / Shift+F5</td><td>Present from start / current slide</td></tr>
            <tr><td>Delete</td><td>Delete selected block</td></tr>
          </tbody>
        </table>
        <p className="bs-credit">MwTex · created by Elie Mweze · MIT License</p>
      </div>
    </div>
  );
}

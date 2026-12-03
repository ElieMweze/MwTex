import { useEffect, useLayoutEffect, useRef } from 'react';
import { htmlToLatexFlow, htmlToLatexInline, latexToHtmlFlow, latexToHtmlInline } from '../latex/inline';
import { renderRichHtml } from './math';

/** The rich-text element that currently has focus (used by ribbon formatting commands). */
export let activeEditor: HTMLElement | null = null;
const activeListeners = new Set<() => void>();
export function onActiveEditorChange(fn: () => void) {
  activeListeners.add(fn);
  return () => activeListeners.delete(fn);
}
function setActive(el: HTMLElement | null) {
  activeEditor = el;
  activeListeners.forEach((f) => f());
}

export function canonicalHtml(html: string, inline: boolean): string {
  if (inline) return latexToHtmlInline(htmlToLatexInline(html));
  return latexToHtmlFlow(htmlToLatexFlow(html)).html;
}

interface Props {
  html: string;
  onChange?: (html: string) => void;
  inline?: boolean;
  editable?: boolean;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  /** called after the DOM content is (re)rendered; used for overlay steps */
  afterRender?: (el: HTMLElement) => void;
  tag?: 'div' | 'span';
}

export function RichText({ html, onChange, inline = false, editable = false, placeholder, className, style, afterRender, tag = 'div' }: Props) {
  const ref = useRef<HTMLElement>(null);
  const focused = useRef(false);
  const lastCommitted = useRef(html);
  const timer = useRef<number>();
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const render = () => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = renderRichHtml(html || '');
    afterRender?.(el);
  };

  useLayoutEffect(() => {
    if (focused.current) return; // never clobber what the user is typing
    lastCommitted.current = html;
    render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html, afterRender]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const commit = (final: boolean) => {
    const el = ref.current;
    if (!el || !onChangeRef.current) return;
    // always store the canonical form (rendered math atoms -> $...$ source)
    const h = canonicalHtml(el.innerHTML, inline);
    void final;
    if (h !== lastCommitted.current) {
      lastCommitted.current = h;
      onChangeRef.current(h);
    }
  };

  /** Double-click a rendered formula to edit its LaTeX source. */
  const onDoubleClick = (e: React.MouseEvent) => {
    if (!editable) return;
    const t = e.target as HTMLElement;
    const atom = t.closest('.mw-math') as HTMLElement | null;
    if (atom && ref.current?.contains(atom)) {
      const tex = atom.getAttribute('data-tex') ?? '';
      const text = document.createTextNode(`$${tex}$`);
      atom.replaceWith(text);
      const sel = window.getSelection();
      const r = document.createRange();
      r.setStart(text, 1);
      r.setEnd(text, 1 + tex.length);
      sel?.removeAllRanges();
      sel?.addRange(r);
      return;
    }
    const disp = (t.closest('.mw-math-display') ?? t.closest('.mw-raw')) as HTMLElement | null;
    if (disp && ref.current?.contains(disp)) {
      const attr = disp.classList.contains('mw-math-display') ? 'data-raw' : 'data-tex';
      const cur = disp.getAttribute(attr) ?? '';
      const next = window.prompt('Edit LaTeX', cur);
      if (next != null && next !== cur) {
        const span = document.createElement('span');
        span.className = 'mw-raw';
        span.contentEditable = 'false';
        span.setAttribute('data-tex', next);
        span.textContent = next;
        disp.replaceWith(span);
        commit(true);
        if (!focused.current) render();
      }
    }
  };

  const Tag = tag as 'div';
  return (
    <Tag
      ref={ref as React.RefObject<HTMLDivElement>}
      className={`mw-rich ${inline ? 'mw-inline' : 'mw-flow'} ${className ?? ''}`}
      style={style}
      data-placeholder={placeholder}
      contentEditable={editable}
      suppressContentEditableWarning
      spellCheck={editable}
      onDoubleClick={onDoubleClick}
      onFocus={() => {
        if (!editable) return;
        focused.current = true;
        setActive(ref.current);
        document.execCommand('styleWithCSS', false, 'false');
      }}
      onBlur={() => {
        if (!editable) return;
        window.clearTimeout(timer.current);
        commit(true);
        focused.current = false;
        if (activeEditor === ref.current) setActive(null);
        render();
      }}
      onInput={() => {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => commit(false), 400);
      }}
      onKeyDown={(e) => {
        if (!editable) return;
        if (e.key === 'Escape') {
          (e.target as HTMLElement).blur();
          return;
        }
        if (inline && e.key === 'Enter') {
          e.preventDefault();
          (e.target as HTMLElement).blur();
          return;
        }
        if (e.key === 'Tab') {
          e.preventDefault();
          const node = window.getSelection()?.anchorNode;
          const el = node ? (node.nodeType === 1 ? (node as HTMLElement) : node.parentElement) : null;
          if (!inline && el?.closest('li')) document.execCommand(e.shiftKey ? 'outdent' : 'indent');
        }
        const mod = e.ctrlKey || e.metaKey;
        if (mod && e.key.toLowerCase() === 'b') {
          e.preventDefault();
          document.execCommand('bold');
        } else if (mod && e.key.toLowerCase() === 'i') {
          e.preventDefault();
          document.execCommand('italic');
        } else if (mod && e.key.toLowerCase() === 'u') {
          e.preventDefault();
          document.execCommand('underline');
        } else if (mod && e.key.toLowerCase() === 'm') {
          e.preventDefault();
          insertInlineMath();
        }
        e.stopPropagation();
      }}
      onPaste={(e) => {
        if (!editable) return;
        e.preventDefault();
        const text = e.clipboardData.getData('text/plain');
        document.execCommand('insertText', false, inline ? text.replace(/\s*\n\s*/g, ' ') : text);
      }}
      onDrop={(e) => {
        if (editable) e.preventDefault();
      }}
    />
  );
}

/** Insert `$x$` (or wrap the selection in $...$) in the active editor. */
export function insertInlineMath(tex?: string) {
  const sel = window.getSelection();
  const selected = sel && !sel.isCollapsed ? sel.toString() : '';
  const body = tex ?? (selected || 'x');
  document.execCommand('insertText', false, `$${body}$`);
}

export function execFormat(cmd: string, value?: string) {
  if (!activeEditor) return false;
  document.execCommand('styleWithCSS', false, 'false');
  document.execCommand(cmd, false, value);
  activeEditor.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

/** Wrap the current selection in a span with a class (e.g. \alert). Toggles off if already inside one. */
export function toggleSpanClass(cls: string) {
  const sel = window.getSelection();
  if (!activeEditor || !sel || sel.rangeCount === 0) return;
  const range = sel.getRangeAt(0);
  const anc = (range.commonAncestorContainer as HTMLElement).nodeType === 1 ? (range.commonAncestorContainer as HTMLElement) : range.commonAncestorContainer.parentElement;
  const existing = anc?.closest(`span.${cls}`);
  if (existing && activeEditor.contains(existing)) {
    existing.replaceWith(...Array.from(existing.childNodes));
  } else {
    if (range.collapsed) return;
    const span = document.createElement(cls === 'mw-code' ? 'code' : 'span');
    if (cls !== 'mw-code') span.className = cls;
    try {
      span.appendChild(range.extractContents());
      range.insertNode(span);
    } catch {
      return;
    }
  }
  activeEditor.dispatchEvent(new Event('input', { bubbles: true }));
}

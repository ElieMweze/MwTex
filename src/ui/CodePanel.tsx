import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorView, keymap, lineNumbers, highlightActiveLine } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { StreamLanguage, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { serializeDeck } from '../latex/serialize';
import { parseTex } from '../latex/parse';
import { getState, mutate, setState, toast, useApp } from '../store';

export function CodePanel() {
  const deck = useApp((s) => s.deck);
  const current = useApp((s) => s.current);
  const { tex, slideLines } = useMemo(() => serializeDeck(deck), [deck]);
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const [edited, setEdited] = useState(false);
  const editedRef = useRef(false);
  const settingRef = useRef(false);

  useEffect(() => {
    if (!host.current) return;
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: tex,
        extensions: [
          lineNumbers(),
          highlightActiveLine(),
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          StreamLanguage.define(stex),
          syntaxHighlighting(defaultHighlightStyle),
          EditorView.lineWrapping,
          EditorView.updateListener.of((u) => {
            if (u.docChanged && !settingRef.current) {
              editedRef.current = true;
              setEdited(true);
            }
          }),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // keep in sync with the deck unless the user is editing the code
  useEffect(() => {
    const v = view.current;
    if (!v || editedRef.current) return;
    if (v.state.doc.toString() === tex) return;
    settingRef.current = true;
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: tex } });
    settingRef.current = false;
  }, [tex]);

  // scroll to current slide
  useEffect(() => {
    const v = view.current;
    if (!v || editedRef.current) return;
    const ln = slideLines[current];
    if (!ln || ln > v.state.doc.lines) return;
    const line = v.state.doc.line(ln);
    v.dispatch({ effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 20 }) });
  }, [current, slideLines]);

  const apply = () => {
    const v = view.current;
    if (!v) return;
    const { deck: nd, warnings } = parseTex(v.state.doc.toString());
    const assets = getState().deck.assets;
    mutate((d) => {
      d.meta = nd.meta;
      d.slides = nd.slides;
      d.assets = { ...assets, ...nd.assets };
    });
    editedRef.current = false;
    setEdited(false);
    toast(warnings.length ? `Applied with warnings: ${warnings.join(' ')}` : 'LaTeX applied to slides');
  };
  const revert = () => {
    editedRef.current = false;
    setEdited(false);
    const v = view.current;
    if (!v) return;
    settingRef.current = true;
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: tex } });
    settingRef.current = false;
  };

  return (
    <aside className="code-panel">
      <div className="code-head">
        <strong>LaTeX source</strong>
        {edited ? (
          <>
            <button className="primary" onClick={apply}>
              Apply to slides
            </button>
            <button onClick={revert}>Revert</button>
          </>
        ) : (
          <span className="muted">live · edit to change slides</span>
        )}
        <button className="close" title="Close" onClick={() => setState({ showCode: false })}>
          ✕
        </button>
      </div>
      <div className="code-host" ref={host} onKeyDown={(e) => e.stopPropagation()} />
    </aside>
  );
}

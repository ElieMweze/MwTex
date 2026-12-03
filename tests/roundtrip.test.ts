import { describe, expect, it } from 'vitest';
import { sampleDeck } from '../src/model/deck';
import { serializeDeck } from '../src/latex/serialize';
import { parseTex } from '../src/latex/parse';
import { htmlToLatexFlow, htmlToLatexInline, latexToHtmlFlow, latexToHtmlInline } from '../src/latex/inline';

describe('inline conversion', () => {
  it('escapes text but keeps math', () => {
    expect(htmlToLatexInline('50% of $x_1$ & co_op')).toBe('50\\% of $x_1$ \\& co\\_op');
  });
  it('formats', () => {
    expect(htmlToLatexInline('<b>bold <i>both</i></b> <font color="#ff0000">red</font>')).toBe(
      '\\textbf{bold \\textit{both}} \\textcolor[HTML]{FF0000}{red}',
    );
  });
  it('round trips inline', () => {
    const tex = '\\textbf{A} \\alert{B} $\\alpha^2$ \\texttt{c} \\today';
    expect(htmlToLatexInline(latexToHtmlInline(tex))).toBe(tex);
  });
  it('closes unterminated math', () => {
    expect(htmlToLatexInline('cost $x + 1')).toBe('cost $x + 1$');
  });
  it('flow lists', () => {
    const html = '<p>Intro</p><ul><li>a</li><li>b<ul><li>c</li></ul></li></ul>';
    const tex = htmlToLatexFlow(html, { reveal: true });
    expect(tex).toContain('\\begin{itemize}[<+->]');
    const back = latexToHtmlFlow(tex);
    expect(back.reveal).toBe(true);
    expect(back.html).toBe(html);
  });
  it('chrome-style nested lists', () => {
    const tex = htmlToLatexFlow('<ul><li>a</li><ul><li>b</li></ul></ul>');
    expect(tex).toBe('\\begin{itemize}\n  \\item a\n  \\begin{itemize}\n    \\item b\n  \\end{itemize}\n\\end{itemize}');
  });
});

describe('deck round trip', () => {
  it('sample deck survives save/open/save', () => {
    const deck = sampleDeck();
    const t1 = serializeDeck(deck).tex;
    const { deck: d2, warnings } = parseTex(t1);
    expect(warnings).toEqual([]);
    expect(d2.slides.map((s) => s.kind)).toEqual(deck.slides.map((s) => s.kind));
    const t2 = serializeDeck(d2).tex;
    expect(t2).toBe(t1);
  });

  it('reads a hand-written beamer file', () => {
    const src = String.raw`\documentclass[aspectratio=43,12pt]{beamer}
\usetheme{Warsaw}
\usecolortheme{beaver}
\usepackage{tikz}
\title[Short]{A \emph{talk}}
\author{Jane Doe \and John Roe}
\date{\today}
\begin{document}
\frame{\titlepage}
\section{Intro}
\begin{frame}[fragile]{Hello}{World}
  Some text with $x^2$.

  \begin{enumerate}
    \item<1-> One
    \item Two
  \end{enumerate}
  \[ \int_0^1 f(x)\,dx \]
  \begin{columns}
    \begin{column}{0.5\textwidth}
      Left
    \end{column}
    \begin{column}{0.5\textwidth}
      \includegraphics[width=\linewidth]{fig.png}
    \end{column}
  \end{columns}
  \begin{verbatim}
x = 1
  \end{verbatim}
  \begin{tikzpicture}
    \draw (0,0) -- (1,1);
  \end{tikzpicture}
\end{frame}
\note{Remember 50\%}
\end{document}`;
    const { deck } = parseTex(src);
    expect(deck.meta.theme).toBe('Warsaw');
    expect(deck.meta.colorTheme).toBe('beaver');
    expect(deck.meta.aspectRatio).toBe('43');
    expect(deck.meta.fontSize).toBe(12);
    expect(deck.meta.extraPreamble).toContain('tikz');
    expect(deck.slides.map((s) => s.kind)).toEqual(['title', 'section', 'frame']);
    const f = deck.slides[2];
    expect(f.title).toBe('Hello');
    expect(f.subtitle).toBe('World');
    expect(f.notes).toBe('Remember 50%');
    expect(f.blocks.map((b) => b.type)).toEqual(['text', 'math', 'columns', 'code', 'raw']);
    const cols = f.blocks[2];
    if (cols.type !== 'columns') throw new Error();
    expect(cols.columns[1].blocks[0].type).toBe('image');
    const out = serializeDeck(deck).tex;
    expect(out).toContain('\\begin{frame}[fragile]{Hello}{World}');
    expect(out).toContain('\\usepackage{tikz}');
    expect(out).toContain('\\draw (0,0) -- (1,1);');
  });

  it('embeds and restores assets', () => {
    const deck = sampleDeck();
    deck.assets['images/a.png'] = 'data:image/png;base64,AAAA';
    const t = serializeDeck(deck, { embedAssets: true }).tex;
    expect(parseTex(t).deck.assets['images/a.png']).toBe('data:image/png;base64,AAAA');
  });
});

# MwTex

**Beamer presentations, as easy as PowerPoint.**

MwTex is a visual editor for LaTeX **Beamer** presentations. You build slides the way
you would in PowerPoint — click to type, pick a theme from a gallery, insert blocks,
equations, pictures, tables and columns from a ribbon — and MwTex writes a clean,
standard Beamer **`.tex`** file that compiles with `pdflatex`, on Overleaf, or anywhere else.

Created by **Elie Mweze**. Inspired by the idea behind
[KherveTeX](https://github.com/gkerherve/KherveTeX-React) (a Word-like editor for LaTeX
documents), applied to presentations.

![MwTex editor](docs/screenshot.png)

## Features

- **PowerPoint-style interface** — ribbon (Home, Insert, Design, Animations, Slide Show,
  View), slide thumbnails with drag-and-drop reordering, a WYSIWYG slide canvas, speaker
  notes pane and a context-sensitive properties panel.
- **Real Beamer output** — every slide is a `frame`; the file format is `.tex`.
- **WYSIWYG themes** — Madrid, Warsaw, Berlin, CambridgeUS, Copenhagen, AnnArbor, Boadilla,
  Frankfurt, Singapore, Pittsburgh, Rochester, Darmstadt, Montpellier, Antibes, metropolis
  and default, plus Beamer colour themes (beaver, crane, dolphin, whale, albatross, …),
  font themes, font size and slide size (16:9, 4:3, 16:10, …).
- **Slide layouts** — title page (`\titlepage`), section headers (`\section` + `\sectionpage`),
  outline (`\tableofcontents`) and content slides.
- **Content blocks**
  - rich text with bold, italic, underline, colour, `\alert`, monospace, links, super/subscript
  - bullet and numbered lists with nesting (`itemize` / `enumerate`)
  - Beamer `block`, `alertblock` and `exampleblock`
  - equations rendered live with KaTeX (numbered or not) and a symbol palette;
    inline math by typing `$…$` (double-click a formula to edit it)
  - pictures (`\includegraphics`, resizable, optional caption)
  - tables (`tabular`), columns (`columns` / `column`), code listings (`listings`)
  - raw LaTeX blocks for anything else (TikZ, custom macros…)
- **Animations** — reveal list items one by one (`[<+->]`) and `\pause`, previewed exactly
  as Beamer builds them in the slide show.
- **Slide show** — full screen, with overlay steps, speaker notes (`S`) and black screen (`B`).
- **Live LaTeX view** — see the generated code next to your slides, edit it and apply
  the changes back to the slides.
- **Open existing Beamer files** — MwTex reads `.tex` files written by hand; anything it
  does not understand is kept as a raw LaTeX block, so nothing is lost.
- **Output** — save `.tex`, export a project `.zip` (`.tex` + `images/`), open the project
  in Overleaf to compile the PDF, or print / save as PDF from the browser.
- Undo / redo, autosave in the browser, keyboard shortcuts.

![Live LaTeX view](docs/screenshot-latex.png)

## Getting started

Requirements: [Node.js](https://nodejs.org) 18 or newer.

```bash
git clone https://github.com/ElieMweze/MwTex.git
cd MwTex
npm install
npm run dev
```

Then open the address it prints (usually <http://localhost:5173>).

Build a static version (the `dist/` folder can be hosted anywhere, e.g. GitHub Pages):

```bash
npm run build
```

Run the tests:

```bash
npm test
```

## Compiling your presentation to PDF

MwTex writes standard Beamer. Any of these work:

1. **Slide Show → Compile on Overleaf** opens your presentation (with its images) in Overleaf.
2. **File → Export project (.zip)**, unzip, then run `pdflatex presentation.tex`.
3. If you have no pictures, simply run `pdflatex` on the saved `.tex`.

### About pictures in the `.tex` file

A single `.tex` cannot contain images, so when you **Save**, MwTex appends the pictures
after `\end{document}` as comment lines (`%%MWTEX-ASSET …`). LaTeX ignores everything
after `\end{document}`, so the file still compiles, and MwTex can reopen it with its pictures.
To compile with pictures, use *Export project* (or *Compile on Overleaf*), which writes
the image files into an `images/` folder next to the `.tex`.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Ctrl+S / Ctrl+Shift+S | Save / Save as |
| Ctrl+O | Open a `.tex` file |
| Ctrl+Z / Ctrl+Y | Undo / Redo |
| Ctrl+B / Ctrl+I / Ctrl+U | Bold / Italic / Underline |
| Ctrl+M | Inline math `$…$` |
| Tab / Shift+Tab | Change list level |
| Ctrl+Enter | New slide |
| Delete | Delete selected block |
| F5 / Shift+F5 | Present from beginning / current slide |

## Project structure

```
src/
  model/      document model (Deck → Slides → Blocks)
  latex/      .tex writer (serialize.ts), reader (parse.ts), rich text ⇄ LaTeX (inline.ts)
  themes/     visual definitions of the Beamer themes
  editor/     slide renderer, rich-text editing, math rendering, overlay steps
  ui/         ribbon, slide panel, properties, LaTeX panel, slide show, file menu
tests/        round-trip tests (save → open → save gives the same file)
examples/     example presentation (welcome.tex)
```

## License

MIT © Elie Mweze — see [LICENSE](LICENSE).

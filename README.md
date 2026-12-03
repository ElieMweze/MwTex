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

> **Ubuntu desktop app:** install MwTex with one command, get it in the applications menu,
> and work **completely offline** with a live PDF preview. See
> [Install on Ubuntu](#install-on-ubuntu-desktop-app-works-offline).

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
- **Live PDF preview (desktop app)** — press **F7**: the slides are compiled with your
  local `pdflatex` and the real Beamer PDF is shown next to the editor, recompiled
  automatically as you type. The pages of the slide you are editing are highlighted;
  click a page to jump to its slide. LaTeX errors are listed with the slide they come from.
- **Output** — save `.tex`, export a project `.zip` (`.tex` + `images/`), open the project
  in Overleaf to compile the PDF, or print / save as PDF from the browser.
- Undo / redo, autosave in the browser, keyboard shortcuts.

![Live LaTeX view](docs/screenshot-latex.png)

## Install on Ubuntu (desktop app, works offline)

For Ubuntu 22.04, 24.04 and newer (64-bit Intel/AMD or ARM; tested on 24.04). Open a terminal
(**Ctrl+Alt+T**) and run these commands one by one:

```bash
sudo apt update && sudo apt install -y git
```

```bash
git clone https://github.com/ElieMweze/MwTex.git
```

```bash
cd MwTex
```

```bash
sudo ./install.sh
```

That's all. **MwTex** now appears in the applications menu (press the Super key and type
*MwTex*) with its icon, and you can pin it to the dock. You can also start it from a
terminal with `mwtex` or `mwtex my-slides.tex`, and open `.tex` files with it from the file manager
(right click → *Open With* → MwTex).

The installer needs the internet **once** (to download the packages below). After that
MwTex works with **no network at all**: editing, saving, the slide show and the PDF preview
all run on your computer.

### What `install.sh` installs

| What | Packages | Why |
| --- | --- | --- |
| LaTeX + Beamer | `texlive-latex-base` `texlive-latex-recommended` `texlive-latex-extra` `texlive-fonts-recommended` `texlive-pictures` `lmodern` | compiles the slides to PDF (offline) |
| Desktop libraries | `libgtk-3-0` `libnss3` `libxss1` `libasound2` `libgbm1` `libatk-bridge2.0-0` `libdrm2` `libxkbcommon0` `libxshmfence1` `libsecret-1-0` `libnotify4` `libuuid1` `libxtst6` (the `t64` names on 24.04) | the MwTex window (Electron) |
| Tools | `curl` `ca-certificates` `xz-utils` `xdg-utils` `desktop-file-utils` `shared-mime-info` | download, menu entry, file associations |
| Node.js 20 | downloaded to a temporary folder only if Node.js 18+ is missing | used only to build MwTex, removed afterwards |

Then it builds MwTex and installs:

- the program in `/opt/mwtex`
- the `mwtex` command in `/usr/bin/mwtex`
- the menu entry `/usr/share/applications/mwtex.desktop`
- the icon in `/usr/share/icons/hicolor/<size>/apps/mwtex.png`
- on Ubuntu 24.04, an AppArmor profile `/etc/apparmor.d/mwtex` so the Electron sandbox may run

Options: `sudo ./install.sh --no-latex` (keep your own LaTeX installation, e.g. a full TeX
Live from tug.org; `pdflatex` just has to be in the `PATH`) and `--skip-tests`.

To install everything by hand instead, run the `apt` command for the packages above, then
`npm ci && npm run build` and start it with `npx electron .`.

### Update

```bash
cd MwTex
```

```bash
git pull && sudo ./install.sh
```

### Uninstall

```bash
cd MwTex
```

```bash
sudo ./uninstall.sh
```

This removes the program, the command, the menu entry and the icon. TeX Live stays
installed, and your `.tex` files are not touched. To remove TeX Live too:
`sudo apt remove texlive-latex-extra texlive-latex-recommended texlive-pictures`.

### PDF preview

![PDF preview](docs/screenshot-pdf.png)

- Press **F7** (or click **PDF** in the title bar, or *View → PDF preview*).
- With **Auto** checked, the PDF is recompiled 1.5 s after you stop typing.
- The pages of the current slide have a gold border (one page per animation step).
  Click any page to go to its slide.
- If LaTeX reports an error, it is listed with a **Slide N · line L** button that takes you to the
  slide; the last good PDF stays visible.
- **Save PDF** / *File → Export PDF* writes the PDF next to your presentation.

## Run from source (web version)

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

Run the desktop app from the source folder (needs `pdflatex` for the PDF preview):

```bash
npm run desktop
```

## Compiling your presentation to PDF

MwTex writes standard Beamer. Any of these work:

0. **Desktop app:** press **F7** for the preview, then **Save PDF** — offline, nothing else to do.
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
| F7 | Compile and show the PDF preview (desktop app) |

## Project structure

```
src/
  model/      document model (Deck → Slides → Blocks)
  latex/      .tex writer (serialize.ts), reader (parse.ts), rich text ⇄ LaTeX (inline.ts)
  themes/     visual definitions of the Beamer themes
  editor/     slide renderer, rich-text editing, math rendering, overlay steps
  ui/         ribbon, slide panel, properties, LaTeX panel, PDF preview, slide show, file menu
  compile.ts  PDF compilation state, LaTeX error → slide mapping
electron/     desktop app: window, offline app:// protocol, file dialogs, pdflatex runner
build/        app icon (SVG + PNG sizes) and the Ubuntu menu entry (mwtex.desktop)
install.sh    Ubuntu installer · uninstall.sh
tests/        round-trip tests (save → open → save gives the same file)
examples/     example presentation (welcome.tex)
```

## License

MIT © Elie Mweze — see [LICENSE](LICENSE).

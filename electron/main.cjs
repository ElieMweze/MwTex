// MwTex desktop (Electron) main process.
// Everything is served from local files: the app works fully offline.
// PDF compilation uses the locally installed TeX Live (pdflatex).

const { app, BrowserWindow, dialog, ipcMain, protocol, net, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const DIST = path.join(__dirname, '..', 'dist');
const ICON = path.join(__dirname, '..', 'build', 'icons', '512x512.png');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

let win = null;
let pendingFile = null; // file given on the command line / by a second instance

function texFileFromArgs(argv, cwd = process.cwd()) {
  const args = argv.slice(app.isPackaged ? 1 : 2);
  const f = args.find((a) => !a.startsWith('-') && /\.tex$/i.test(a));
  return f ? path.resolve(cwd, f) : null;
}

function readTexFile(p) {
  return { path: p, name: path.basename(p), text: fs.readFileSync(p, 'utf8') };
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'MwTex',
    icon: fs.existsSync(ICON) ? ICON : undefined,
    backgroundColor: '#f3f3f3',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });
  Menu.setApplicationMenu(null);
  win.loadURL('app://mwtex/index.html');

  // Ask before closing with unsaved changes (the page sets beforeunload when dirty).
  win.webContents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['Quit without saving', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      title: 'Unsaved changes',
      message: 'You have unsaved changes. Quit anyway?',
    });
    if (choice === 0) event.preventDefault();
  });

  // Links: Overleaf (POST form) opens in a new window, other web links in the system browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://www.overleaf.com')) return { action: 'allow' };
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://')) {
      e.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    }
  });
  win.webContents.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
  });
}

// ------------------------------------------------------------------ files

ipcMain.handle('file:initial', () => {
  const f = pendingFile;
  pendingFile = null;
  try {
    return f ? readTexFile(f) : null;
  } catch (e) {
    return { error: String(e.message) };
  }
});

ipcMain.handle('file:open', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Open presentation',
    filters: [{ name: 'LaTeX Beamer (*.tex)', extensions: ['tex'] }, { name: 'All files', extensions: ['*'] }],
    properties: ['openFile'],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  return readTexFile(r.filePaths[0]);
});

ipcMain.handle('file:save', async (_e, { path: p, name, text, saveAs }) => {
  let target = saveAs ? null : p;
  if (!target) {
    const r = await dialog.showSaveDialog(win, {
      title: 'Save presentation',
      defaultPath: p || path.join(app.getPath('documents'), name || 'presentation.tex'),
      filters: [{ name: 'LaTeX Beamer (*.tex)', extensions: ['tex'] }],
    });
    if (r.canceled || !r.filePath) return null;
    target = /\.tex$/i.test(r.filePath) ? r.filePath : r.filePath + '.tex';
  }
  fs.writeFileSync(target, text, 'utf8');
  return { path: target, name: path.basename(target) };
});

ipcMain.handle('file:saveBinary', async (_e, { defaultName, data, filters }) => {
  const r = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('documents'), defaultName),
    filters,
  });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, Buffer.from(data));
  return { path: r.filePath };
});

ipcMain.handle('file:reveal', (_e, p) => shell.showItemInFolder(p));

// ------------------------------------------------------------------ LaTeX

function findLatex() {
  const r = spawnSync('pdflatex', ['--version'], { encoding: 'utf8' });
  if (r.error || r.status !== 0) return null;
  return (r.stdout || '').split('\n')[0];
}

ipcMain.handle('latex:check', () => {
  const v = findLatex();
  return v ? { ok: true, version: v } : { ok: false };
});

function runPdflatex(dir, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', '-file-line-error', 'main.tex'], {
      cwd: dir,
      env: { ...process.env, TEXINPUTS: `${dir}:` },
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const t = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.on('error', (e) => {
      clearTimeout(t);
      resolve({ code: -1, out: String(e.message) });
    });
    child.on('close', (code) => {
      clearTimeout(t);
      resolve({ code, out });
    });
  });
}

let buildDir = null;
let compiling = Promise.resolve();

ipcMain.handle('latex:compile', (_e, { tex, assets, passes }) => {
  // serialize compilations
  const job = compiling.then(() => compile(tex, assets, passes));
  compiling = job.catch(() => {});
  return job;
});

async function compile(tex, assets, passes = 2) {
  if (!findLatex()) {
    return { ok: false, missing: true, log: 'pdflatex was not found. Install TeX Live: sudo apt install texlive-latex-recommended texlive-latex-extra texlive-fonts-recommended lmodern' };
  }
  if (!buildDir) buildDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mwtex-build-'));
  const dir = buildDir;
  fs.writeFileSync(path.join(dir, 'main.tex'), tex, 'utf8');
  for (const [name, dataUrl] of Object.entries(assets || {})) {
    const safe = path.normalize(name).replace(/^(\.\.(\/|\\|$))+/, '');
    if (path.isAbsolute(safe)) continue;
    const target = path.join(dir, safe);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const b64 = String(dataUrl).slice(String(dataUrl).indexOf(',') + 1);
    fs.writeFileSync(target, Buffer.from(b64, 'base64'));
  }
  const start = Date.now();
  let res = null;
  for (let i = 0; i < passes; i++) {
    res = await runPdflatex(dir, 120000);
    if (res.code !== 0) break;
  }
  const pdfPath = path.join(dir, 'main.pdf');
  const ok = res.code === 0 && fs.existsSync(pdfPath);
  let aux = '';
  try {
    aux = fs.readFileSync(path.join(dir, 'main.aux'), 'utf8');
  } catch {
    /* none */
  }
  let log = res.out;
  try {
    log = fs.readFileSync(path.join(dir, 'main.log'), 'utf8');
  } catch {
    /* use stdout */
  }
  return {
    ok,
    pdf: ok ? fs.readFileSync(pdfPath) : null,
    aux,
    log,
    ms: Date.now() - start,
  };
}

// ------------------------------------------------------------------ app

const single = app.requestSingleInstanceLock();
if (!single) {
  app.quit();
} else {
  pendingFile = texFileFromArgs(process.argv);
  app.on('second-instance', (_e, argv, cwd) => {
    const f = texFileFromArgs(argv, cwd);
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
      if (f) {
        try {
          win.webContents.send('file:open-request', readTexFile(f));
        } catch {
          /* ignore */
        }
      }
    }
  });

  app.whenReady().then(() => {
    protocol.handle('app', (req) => {
      const { pathname } = new URL(req.url);
      const rel = decodeURIComponent(pathname).replace(/^\/+/, '') || 'index.html';
      const file = path.normalize(path.join(DIST, rel));
      if (!file.startsWith(DIST)) return new Response('Forbidden', { status: 403 });
      return net.fetch(pathToFileURL(file).toString());
    });
    createWindow();
  });

  app.on('window-all-closed', () => {
    if (buildDir) fs.rmSync(buildDir, { recursive: true, force: true });
    app.quit();
  });
}

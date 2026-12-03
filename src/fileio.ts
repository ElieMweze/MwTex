import { zipSync, strToU8 } from 'fflate';
import { parseTex } from './latex/parse';
import { serializeDeck } from './latex/serialize';
import { usedAssetNames } from './model/deck';
import { getState, loadDeck, setState, toast } from './store';
import { desktop } from './desktop';
import { compileDeck, getCompileState } from './compile';

const TEX_TYPES = [{ description: 'LaTeX Beamer presentation', accept: { 'application/x-tex': ['.tex'] } }];

type FSWindow = Window & {
  showOpenFilePicker?: (o: unknown) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (o: unknown) => Promise<FileSystemFileHandle>;
};
const w = window as FSWindow;

export function confirmDiscard(): boolean {
  return !getState().dirty || window.confirm('You have unsaved changes. Discard them?');
}

export function openText(text: string, name: string, handle: FileSystemFileHandle | null = null, path: string | null = null) {
  const { deck, warnings } = parseTex(text);
  loadDeck(deck, { name, handle, path });
  const missing = [...usedAssetNames(deck)].filter((n) => !deck.assets[n]);
  const msgs = [...warnings];
  if (missing.length) msgs.push(`${missing.length} image(s) are referenced but not embedded; select them to relink.`);
  toast(msgs.length ? `Opened ${name}. ${msgs.join(' ')}` : `Opened ${name}`);
}

export async function openFile() {
  if (!confirmDiscard()) return;
  if (desktop) {
    const f = await desktop.openFile();
    if (f) openText(f.text, f.name, null, f.path);
    return;
  }
  if (w.showOpenFilePicker) {
    try {
      const [handle] = await w.showOpenFilePicker({ types: TEX_TYPES, multiple: false });
      const file = await handle.getFile();
      openText(await file.text(), file.name, handle);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast(`Could not open: ${(e as Error).message}`);
    }
    return;
  }
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.tex,text/x-tex,application/x-tex';
  input.onchange = async () => {
    const f = input.files?.[0];
    if (f) openText(await f.text(), f.name);
  };
  input.click();
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function texForSave(): string {
  const deck = getState().deck;
  // keep only images that are used
  const used = usedAssetNames(deck);
  const assets: Record<string, string> = {};
  for (const n of used) if (deck.assets[n]) assets[n] = deck.assets[n];
  return serializeDeck({ ...deck, assets }, { embedAssets: true }).tex;
}

export async function saveFile(saveAs = false) {
  // make sure the active text field is committed
  (document.activeElement as HTMLElement | null)?.blur?.();
  await new Promise((r) => setTimeout(r, 0));
  const st = getState();
  const tex = texForSave();
  if (desktop) {
    try {
      const r = await desktop.saveFile({ path: st.file.path ?? null, name: st.file.name, text: tex, saveAs });
      if (r) {
        setState({ file: { name: r.name, handle: null, path: r.path }, dirty: false });
        toast(`Saved ${r.path}`);
      }
    } catch (e) {
      toast(`Could not save: ${(e as Error).message}`);
    }
    return;
  }
  let handle = saveAs ? null : st.file.handle;
  if (!handle && w.showSaveFilePicker) {
    try {
      handle = await w.showSaveFilePicker({ suggestedName: st.file.name, types: TEX_TYPES });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      handle = null;
    }
  }
  if (handle) {
    try {
      const ws = await handle.createWritable();
      await ws.write(tex);
      await ws.close();
      setState({ file: { name: handle.name, handle }, dirty: false });
      toast(`Saved ${handle.name}`);
      return;
    } catch (e) {
      toast(`Could not save: ${(e as Error).message}. Downloading instead.`);
    }
  }
  let name = st.file.name;
  if (saveAs) {
    const n = window.prompt('File name', name);
    if (!n) return;
    name = n.endsWith('.tex') ? n : `${n}.tex`;
  }
  download(new Blob([tex], { type: 'application/x-tex' }), name);
  setState({ file: { name, handle: null }, dirty: false });
  toast(`Downloaded ${name}`);
}

function dataUrlToBytes(url: string): Uint8Array {
  const b64 = url.slice(url.indexOf(',') + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** A .zip with the .tex (without embedded data) and the images, ready for pdflatex / Overleaf. */
export function exportProject() {
  const st = getState();
  const deck = st.deck;
  const base = st.file.name.replace(/\.tex$/, '');
  const files: Record<string, Uint8Array> = {};
  files[`${base}/${base}.tex`] = strToU8(serializeDeck(deck).tex);
  for (const n of usedAssetNames(deck)) {
    if (deck.assets[n]) files[`${base}/${n}`] = dataUrlToBytes(deck.assets[n]);
  }
  const zip = zipSync(files, { level: 6 });
  if (desktop) {
    void desktop.saveBinary({ defaultName: `${base}.zip`, data: zip, filters: [{ name: 'Zip archive', extensions: ['zip'] }] }).then((r) => {
      if (r) toast(`Exported ${r.path}`);
    });
    return;
  }
  download(new Blob([zip], { type: 'application/zip' }), `${base}.zip`);
  toast(`Exported ${base}.zip — compile ${base}.tex with pdflatex`);
}

/** Open the presentation in Overleaf (compiles to PDF online). */
export function openInOverleaf() {
  const st = getState();
  const deck = st.deck;
  const tex = serializeDeck(deck).tex;
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = 'https://www.overleaf.com/docs';
  form.target = '_blank';
  const add = (k: string, v: string) => {
    const i = document.createElement('input');
    i.type = 'hidden';
    i.name = k;
    i.value = v;
    form.appendChild(i);
  };
  const b64 = btoa(unescape(encodeURIComponent(tex)));
  add('snip_uri[]', `data:application/x-tex;base64,${b64}`);
  add('snip_name[]', 'main.tex');
  for (const n of usedAssetNames(deck)) {
    if (!deck.assets[n]) continue;
    add('snip_uri[]', deck.assets[n]);
    add('snip_name[]', n);
  }
  add('engine', 'pdflatex');
  add('main_document', 'main.tex');
  document.body.appendChild(form);
  form.submit();
  form.remove();
}

export function downloadTexOnly() {
  const st = getState();
  download(new Blob([serializeDeck(st.deck).tex], { type: 'application/x-tex' }), st.file.name);
}

/** Desktop: compile with pdflatex (if needed) and save the PDF. */
export async function exportPdf() {
  if (!desktop) {
    toast('Exporting the LaTeX PDF needs the MwTex desktop app (or use Compile on Overleaf).');
    return;
  }
  (document.activeElement as HTMLElement | null)?.blur?.();
  await new Promise((r) => setTimeout(r, 0));
  let c = getCompileState();
  if (!c.pdf || c.stale || c.status === 'error') {
    toast('Compiling PDF…');
    await compileDeck(getState().deck);
    c = getCompileState();
  }
  if (c.status !== 'ok' || !c.pdf) {
    toast('LaTeX could not build the PDF. Open the PDF panel to see the errors.');
    setState({ showPdf: true, showCode: false });
    return;
  }
  const base = getState().file.name.replace(/\.tex$/, '');
  const r = await desktop.saveBinary({ defaultName: `${base}.pdf`, data: c.pdf, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r) toast(`Saved ${r.path}`);
}

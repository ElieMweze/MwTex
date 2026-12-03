import { addAsset } from '../store';

const PDFLATEX_OK = /\.(png|jpe?g|pdf)$/i;

function readAsDataUrl(f: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(f);
  });
}

/** Convert formats pdflatex cannot include (svg, gif, webp, bmp…) to PNG. */
function toPng(dataUrl: string): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      const scale = img.width < 800 ? 2 : 1;
      c.width = (img.width || 800) * scale;
      c.height = (img.height || 600) * scale;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/png'));
    };
    img.onerror = () => rej(new Error('Unsupported image'));
    img.src = dataUrl;
  });
}

function safeName(name: string): string {
  const ext = (name.match(/\.[^.]+$/)?.[0] ?? '.png').toLowerCase();
  const base = name
    .replace(/\.[^.]+$/, '')
    .normalize('NFKD')
    .replace(/[^\w-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'image';
  return base + ext;
}

export async function imageFileToAsset(f: File): Promise<string> {
  let url = await readAsDataUrl(f);
  let name = safeName(f.name);
  if (!PDFLATEX_OK.test(name)) {
    url = await toPng(url);
    name = name.replace(/\.[^.]+$/, '.png');
  }
  return addAsset(`images/${name}`, url);
}

/** Ask the user for an image; returns the asset path (e.g. images/foo.png) or null. */
export function pickImage(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,application/pdf';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      try {
        resolve(await imageFileToAsset(f));
      } catch {
        resolve(null);
      }
    };
    input.click();
  });
}

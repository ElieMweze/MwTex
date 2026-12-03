import katex from 'katex';

const cache = new Map<string, string>();

export function renderTex(tex: string, display = false): string {
  const key = (display ? 'D' : 'I') + tex;
  const hit = cache.get(key);
  if (hit) return hit;
  let html: string;
  try {
    html = katex.renderToString(tex, {
      displayMode: display,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
      macros: { '\\RR': '\\mathbb{R}', '\\NN': '\\mathbb{N}', '\\ZZ': '\\mathbb{Z}', '\\QQ': '\\mathbb{Q}', '\\CC': '\\mathbb{C}' },
    });
  } catch (e) {
    html = `<span class="mw-math-error">${String((e as Error).message)}</span>`;
  }
  if (cache.size > 2000) cache.clear();
  cache.set(key, html);
  return html;
}

export function mathError(tex: string): string | null {
  try {
    katex.renderToString(tex, { displayMode: true, throwOnError: true, strict: 'ignore' });
    return null;
  } catch (e) {
    return String((e as Error).message).replace(/^KaTeX parse error: /, '');
  }
}

const DISPLAY_RAW = /^\s*(\\\[|\\begin\{(equation|align|gather|multline|displaymath)\*?\})/;

function formatToday(): string {
  return new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

/**
 * Return HTML where `$...$` in text nodes are replaced by rendered KaTeX,
 * and raw chips with display maths / \today are rendered for display.
 */
export function renderRichHtml(html: string): string {
  if (!html.includes('$') && !html.includes('mw-raw')) return html;
  const root = document.createElement('div');
  root.innerHTML = html;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const t of texts) {
    const s = t.data;
    if (!s.includes('$')) continue;
    const frag = document.createDocumentFragment();
    let i = 0;
    let buf = '';
    while (i < s.length) {
      if (s[i] === '\\' && s[i + 1] === '$') {
        buf += '$';
        i += 2;
        continue;
      }
      if (s[i] === '$') {
        let j = i + 1;
        while (j < s.length && !(s[j] === '$' && s[j - 1] !== '\\')) j++;
        if (j >= s.length) {
          buf += s.slice(i);
          break;
        }
        if (buf) frag.appendChild(document.createTextNode(buf));
        buf = '';
        const span = document.createElement('span');
        span.className = 'mw-math';
        span.contentEditable = 'false';
        span.setAttribute('data-tex', s.slice(i + 1, j));
        span.title = 'Double-click to edit';
        span.innerHTML = renderTex(s.slice(i + 1, j), false);
        frag.appendChild(span);
        i = j + 1;
        continue;
      }
      buf += s[i];
      i++;
    }
    if (buf) frag.appendChild(document.createTextNode(buf));
    t.replaceWith(frag);
  }
  root.querySelectorAll('span.mw-raw').forEach((el) => {
    const tex = el.getAttribute('data-tex') ?? '';
    if (DISPLAY_RAW.test(tex)) {
      let body = tex.trim();
      body = body.replace(/^\\\[|\\\]$/g, '');
      const m = body.match(/^\\begin\{(\w+)\*?\}([\s\S]*)\\end\{\1\*?\}$/);
      if (m) body = m[1].startsWith('align') ? `\\begin{aligned}${m[2]}\\end{aligned}` : m[2];
      const div = document.createElement('span');
      div.className = 'mw-math-display';
      div.contentEditable = 'false';
      div.setAttribute('data-raw', tex);
      div.title = 'Double-click to edit';
      div.innerHTML = renderTex(body, true);
      el.replaceWith(div);
    } else if (tex.trim() === '\\today') {
      el.classList.add('soft');
      el.textContent = formatToday();
    } else if (tex.trim() === '\\and') {
      el.classList.add('soft');
      el.innerHTML = '&emsp;';
    } else if (/^\\(LaTeX|TeX)(\{\})?$/.test(tex.trim())) {
      el.classList.add('soft', 'mw-latex-logo');
      el.innerHTML = tex.includes('LaTeX') ? 'L<sup>a</sup>T<sub>e</sub>X' : 'T<sub>e</sub>X';
    }
  });
  return root.innerHTML;
}

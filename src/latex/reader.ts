// Small helpers to read LaTeX source: balanced groups, optional args, environments.

export function skipSpaces(src: string, i: number, allowNewlines = true): number {
  while (i < src.length) {
    const c = src[i];
    if (c === ' ' || c === '\t' || c === '\r') i++;
    else if (c === '\n' && allowNewlines) i++;
    else if (c === '%' && allowNewlines) {
      while (i < src.length && src[i] !== '\n') i++;
    } else break;
  }
  return i;
}

/** Skip spaces but stop at a blank line (paragraph break). */
export function skipSpacesNoPar(src: string, i: number): number {
  let newlines = 0;
  let j = i;
  while (j < src.length) {
    const c = src[j];
    if (c === ' ' || c === '\t' || c === '\r') j++;
    else if (c === '\n') {
      newlines++;
      if (newlines > 1) return i;
      j++;
    } else break;
  }
  return j;
}

/** Read a balanced group starting at src[i] === open. Returns content (without delimiters) and index after close. */
export function readBalanced(src: string, i: number, open = '{', close = '}'): { content: string; end: number } | null {
  if (src[i] !== open) return null;
  let depth = 0;
  let j = i;
  while (j < src.length) {
    const c = src[j];
    if (c === '\\') {
      j += 2;
      continue;
    }
    if (c === '%' ) {
      // comments: skip to end of line
      while (j < src.length && src[j] !== '\n') j++;
      continue;
    }
    if (c === open) depth++;
    else if (c === close) {
      depth--;
      if (depth === 0) return { content: src.slice(i + 1, j), end: j + 1 };
    } else if (open === '[' && c === '{') {
      const g = readBalanced(src, j);
      if (g) {
        j = g.end;
        continue;
      }
    }
    j++;
  }
  return null;
}

export function readGroup(src: string, i: number): { content: string; end: number } | null {
  return readBalanced(src, i, '{', '}');
}

export function readOptional(src: string, i: number): { content: string; end: number } | null {
  return readBalanced(src, i, '[', ']');
}

export function readOverlay(src: string, i: number): { content: string; end: number } | null {
  if (src[i] !== '<') return null;
  const j = src.indexOf('>', i);
  if (j < 0) return null;
  return { content: src.slice(i + 1, j), end: j + 1 };
}

/** Read a command name at src[i] === '\\'. */
export function readCommandName(src: string, i: number): { name: string; end: number } | null {
  if (src[i] !== '\\') return null;
  let j = i + 1;
  if (j >= src.length) return null;
  if (/[a-zA-Z@]/.test(src[j])) {
    while (j < src.length && /[a-zA-Z@]/.test(src[j])) j++;
    if (src[j] === '*') j++;
    return { name: src.slice(i + 1, j), end: j };
  }
  return { name: src[j], end: j + 1 };
}

const VERBATIM_ENVS = new Set(['verbatim', 'verbatim*', 'lstlisting', 'minted', 'Verbatim', 'comment']);

/**
 * Given index just after `\begin{name}`, find the matching `\end{name}`.
 * Returns the index of the backslash of `\end{name}` and the index after it.
 */
export function findEnvEnd(src: string, from: number, name: string): { bodyEnd: number; end: number } | null {
  const endTok = `\\end{${name}}`;
  if (VERBATIM_ENVS.has(name)) {
    const k = src.indexOf(endTok, from);
    if (k < 0) return null;
    return { bodyEnd: k, end: k + endTok.length };
  }
  const beginTok = `\\begin{${name}}`;
  let depth = 1;
  let j = from;
  while (j < src.length) {
    const c = src[j];
    if (c === '%' && src[j - 1] !== '\\') {
      while (j < src.length && src[j] !== '\n') j++;
      continue;
    }
    if (c === '\\') {
      if (src.startsWith('\\begin{', j)) {
        // skip verbatim environments entirely
        const g = readGroup(src, j + 6);
        if (g && VERBATIM_ENVS.has(g.content) && g.content !== name) {
          const inner = findEnvEnd(src, g.end, g.content);
          if (inner) {
            j = inner.end;
            continue;
          }
        }
        if (src.startsWith(beginTok, j)) depth++;
      } else if (src.startsWith(endTok, j)) {
        depth--;
        if (depth === 0) return { bodyEnd: j, end: j + endTok.length };
      } else if (src.startsWith('\\verb', j) && !/[a-zA-Z]/.test(src[j + 5] ?? '')) {
        const delim = src[j + 5];
        const k = src.indexOf(delim, j + 6);
        if (k > 0) {
          j = k + 1;
          continue;
        }
      }
      j += 2;
      continue;
    }
    j++;
  }
  return null;
}

/** Split `s` at top-level occurrences of `\item` (not inside groups or nested envs). */
export function splitItems(s: string): { pre: string; items: { spec: string; body: string }[] } {
  const items: { spec: string; body: string }[] = [];
  let pre = '';
  let cur: { spec: string; body: string } | null = null;
  let i = 0;
  let segStart = 0;
  const flush = (end: number) => {
    const text = s.slice(segStart, end);
    if (cur) cur.body += text;
    else pre += text;
  };
  while (i < s.length) {
    const c = s[i];
    if (c === '%' && s[i - 1] !== '\\') {
      while (i < s.length && s[i] !== '\n') i++;
      continue;
    }
    if (c === '{') {
      const g = readGroup(s, i);
      if (g) {
        i = g.end;
        continue;
      }
    }
    if (c === '\\') {
      if (s.startsWith('\\begin{', i)) {
        const g = readGroup(s, i + 6);
        if (g) {
          const e = findEnvEnd(s, g.end, g.content);
          if (e) {
            i = e.end;
            continue;
          }
        }
      }
      const cmd = readCommandName(s, i);
      if (cmd && cmd.name === 'item') {
        flush(i);
        let j = cmd.end;
        let spec = '';
        const ov = readOverlay(s, j);
        if (ov) {
          spec = ov.content;
          j = ov.end;
        }
        const opt = readOptional(s, skipSpaces(s, j, false));
        if (opt) j = opt.end; // description labels are dropped
        cur = { spec, body: '' };
        items.push(cur);
        segStart = j;
        i = j;
        continue;
      }
      i += cmd ? cmd.end - i : 2;
      continue;
    }
    i++;
  }
  flush(s.length);
  return { pre, items };
}

export function dedent(s: string): string {
  const lines = s.replace(/^\n+|\s+$/g, '').split('\n');
  let min = Infinity;
  for (const l of lines) {
    if (!l.trim()) continue;
    const m = l.match(/^[ \t]*/)![0].length;
    if (m < min) min = m;
  }
  if (!isFinite(min)) min = 0;
  return lines.map((l) => l.slice(min)).join('\n');
}

export function indent(s: string, pad = '  '): string {
  // never indent the inside of verbatim-like environments (it would change the code)
  let verb: string | null = null;
  return s
    .split('\n')
    .map((l) => {
      if (verb) {
        if (l.trim().startsWith(`\\end{${verb}}`)) {
          verb = null;
          return pad + l;
        }
        return l;
      }
      const m = l.match(/\\begin\{(verbatim\*?|lstlisting|minted|Verbatim)\}/);
      if (m && !l.includes(`\\end{${m[1]}}`)) verb = m[1];
      return l.trim() ? pad + l : l;
    })
    .join('\n');
}

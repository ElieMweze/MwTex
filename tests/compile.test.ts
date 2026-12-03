import { describe, expect, it } from 'vitest';
import { parseErrors } from '../src/compile';
import { parseSlidePages } from '../src/latex/serialize';

describe('pdflatex log parsing', () => {
  const log = [
    'some text',
    '/tmp/mwtex-build-x/main.tex:71: Undefined control sequence.',
    'l.71 \\end{frame}',
    '/tmp/mwtex-build-x/main.tex:71:  ==> Fatal error occurred, no output PDF f',
  ].join('\n');
  it('finds errors and maps them to slides', () => {
    const e = parseErrors(log, [1, 20, 40, 60, 80]);
    expect(e).toEqual([{ line: 71, slide: 3, message: 'Undefined control sequence.' }]);
  });
  it('also reads classic "! ..." errors', () => {
    const e = parseErrors('! Missing $ inserted.\n<inserted text>\nl.33 x_1', [1, 30]);
    expect(e[0]).toEqual({ line: 33, slide: 1, message: 'Missing $ inserted.' });
  });
  it('reads slide pages from .aux', () => {
    const m = parseSlidePages('\\relax\n\\mwtexpage{0}{1}\n\\mwtexpage{2}{4}\n\\mwtexpage{2}{9}');
    expect([...m.entries()]).toEqual([[0, 1], [2, 4]]);
  });
});

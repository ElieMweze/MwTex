import { describe, expect, it } from 'vitest';
import { renderRichHtml } from '../src/editor/math';
import { htmlToLatexFlow, htmlToLatexInline, latexToHtmlFlow, latexToHtmlInline } from '../src/latex/inline';

describe('rendered math atoms convert back to source', () => {
  it('inline math', () => {
    const html = '<p>Euler: $e^{i\\pi}+1=0$ and <b>$x_1$</b></p>';
    expect(htmlToLatexFlow(renderRichHtml(html))).toBe(htmlToLatexFlow(html));
  });
  it('display math and today', () => {
    const { html } = latexToHtmlFlow('Text\n\n\\[ a^2 + b^2 \\]\n\nDate: \\today');
    const rendered = renderRichHtml(html);
    expect(rendered).toContain('katex');
    expect(htmlToLatexFlow(rendered)).toBe(htmlToLatexFlow(html));
    expect(htmlToLatexFlow(html)).toBe('Text\n\n\\[ a^2 + b^2 \\]\n\nDate: \\today');
  });
  it('title with \\and', () => {
    const h = latexToHtmlInline('Jane \\and John');
    expect(htmlToLatexInline(renderRichHtml(h))).toBe('Jane \\and John');
  });
});

describe('non-breaking spaces', () => {
  it('keeps deliberate ties but not editor artefacts', () => {
    expect(htmlToLatexInline('Fig.&nbsp;1')).toBe('Fig.~1');
    expect(htmlToLatexInline('<span class="mw-math" data-tex="x">x</span>&nbsp;(Euler)')).toBe('$x$ (Euler)');
    expect(htmlToLatexInline('a&nbsp; b')).toBe('a b');
  });
});

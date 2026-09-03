import { describe, expect, it } from 'vitest';
import { escapeHtml, placeholdersIn, renderTemplate } from './agreement-template';

describe('renderTemplate', () => {
  it('substitutes dotted paths', () => {
    const { html } = renderTemplate('<p>{{property.title}} for {{deal.amount}}</p>', {
      property: { title: 'Flat 402' },
      deal: { amount: '95,00,000' },
    });
    expect(html).toBe('<p>Flat 402 for 95,00,000</p>');
  });

  it('tolerates whitespace inside the braces', () => {
    expect(renderTemplate('{{ a.b }}', { a: { b: 'x' } }).html).toBe('x');
  });

  it('escapes values — a legal document is rendered as HTML', () => {
    const { html } = renderTemplate('<p>{{name}}</p>', {
      name: '<script>alert(1)</script>',
    });
    expect(html).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
    expect(html).not.toContain('<script>');
  });

  it('escapes quotes and ampersands too', () => {
    expect(renderTemplate('{{v}}', { v: `Smith & "Sons" 'Ltd'` }).html).toBe(
      'Smith &amp; &quot;Sons&quot; &#39;Ltd&#39;',
    );
  });

  it('marks a missing value instead of silently blanking it', () => {
    const result = renderTemplate('<p>Token: {{deal.token}}</p>', { deal: {} });
    expect(result.html).toContain('<mark>[missing: deal.token]</mark>');
    expect(result.missing).toEqual(['deal.token']);
  });

  it('treats an empty string as missing', () => {
    expect(renderTemplate('{{a}}', { a: '' }).missing).toEqual(['a']);
  });

  it('reports each missing placeholder once', () => {
    expect(renderTemplate('{{a}} {{a}} {{b}}', {}).missing).toEqual(['a', 'b']);
  });

  it('does not walk into a non-object', () => {
    expect(renderTemplate('{{a.b.c}}', { a: { b: 'string' } }).missing).toEqual(['a.b.c']);
  });

  it('renders numbers and booleans', () => {
    expect(renderTemplate('{{n}}/{{b}}', { n: 42, b: false }).html).toBe('42/false');
  });

  it('leaves the surrounding template untouched', () => {
    const body = '<h1>Agreement</h1><p>Between {{a}} and {{b}}</p>';
    expect(renderTemplate(body, { a: 'X', b: 'Y' }).html).toBe(
      '<h1>Agreement</h1><p>Between X and Y</p>',
    );
  });
});

describe('placeholdersIn', () => {
  it('lists each placeholder once', () => {
    expect(placeholdersIn('{{a}} {{b.c}} {{a}}')).toEqual(['a', 'b.c']);
  });

  it('returns nothing for a template with no placeholders', () => {
    expect(placeholdersIn('<p>static</p>')).toEqual([]);
  });
});

describe('escapeHtml', () => {
  it('escapes every dangerous character', () => {
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;');
  });
});

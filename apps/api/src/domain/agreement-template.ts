/**
 * FR-10: "generate a sale or rent agreement from a configurable template".
 *
 * Placeholders are `{{dotted.path}}`. Values are HTML-escaped without exception:
 * the output is a legal document rendered in a browser, and a property title
 * containing a stray `<` must not become markup — nor must a crafted one become
 * a script tag.
 */
const PLACEHOLDER = /\{\{\s*([\w.]+)\s*\}\}/g;

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ESCAPES[character]!);
}

export type TemplateValues = Record<string, unknown>;

function lookup(values: TemplateValues, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (current, key) =>
        current !== null && typeof current === 'object'
          ? (current as Record<string, unknown>)[key]
          : undefined,
      values,
    );
}

export interface RenderResult {
  html: string;
  /** Placeholders the template asked for that the data did not supply. */
  missing: string[];
}

export function renderTemplate(body: string, values: TemplateValues): RenderResult {
  const missing: string[] = [];

  const html = body.replace(PLACEHOLDER, (_match, path: string) => {
    const value = lookup(values, path);
    if (value === undefined || value === null || value === '') {
      if (!missing.includes(path)) missing.push(path);
      // Left visible rather than blanked: a clause silently missing its number
      // is worse than one that obviously needs filling in.
      return `<mark>[missing: ${escapeHtml(path)}]</mark>`;
    }
    return escapeHtml(String(value));
  });

  return { html, missing };
}

/** Every placeholder a template references, for validating one before saving. */
export function placeholdersIn(body: string): string[] {
  return [...new Set([...body.matchAll(PLACEHOLDER)].map((match) => match[1]!))];
}

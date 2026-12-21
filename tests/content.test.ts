// Placeholders like [Your part] must never ship: the site renders content verbatim.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const strings = (v: any, path = ''): [string, string][] =>
  typeof v === 'string' ? [[path, v]] : v && typeof v === 'object'
    ? Object.entries(v).flatMap(([k, x]) => (k === '_doc' ? [] : strings(x, `${path}.${k}`))) : [];

describe('content has no placeholders', () => {
  for (const f of ['site.json', 'projects.json']) {
    it(f, () => {
      const json = JSON.parse(readFileSync(new URL(`../content/${f}`, import.meta.url), 'utf8'));
      const bad = strings(json).filter(([, s]) => /\[[A-Z][^\]]*\]/.test(s));
      expect(bad).toEqual([]);
    });
  }
});

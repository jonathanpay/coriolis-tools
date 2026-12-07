import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

/* The books' contents must never be committed here, and never published.
 *
 * The tools are built so that the page owns the machinery — dice, ranges, counts,
 * thresholds, table ids — and a data file owns the words. That data file is
 * transcribed from Jonathan's own rulebooks, lives in the private coriolis-rpg
 * repository, and is imported in the browser.
 *
 * This guard used to cover only ctgd-* formats, which is how The Third Horizon's
 * Atlas Compendium tables sat in a public repository for a while: they declare
 * coriolis-sheets-data/1, so nothing looked at them. Every book-derived format is
 * listed now. Add to BOOK_FORMATS when a tool gains a data file.
 */
const root = new URL('..', import.meta.url).pathname;

const BOOK_FORMATS = [
  'ctgd-delve-data',
  'ctgd-sheets-tables',
  'ctth-sheets-tables',
  'coriolis-sheets-data',
  'coriolis-sheets-presets',
  'mission-board-data',
  'voyage-chart-table-data',
];

/* A file whose name says it is invented, or is a worked example. Both are written
 * by hand and carry nothing from a book, so a book format in them is fine. */
const isExempt = f => {
  const name = f.split('/').pop();
  return name === 'sample.json' || name.endsWith('.sample.json');
};

function trackedJson(dir) {
  try {
    return execFileSync('git', ['ls-files', '-z', '--', dir], { cwd: root, encoding: 'utf8' })
      .split('\0').filter(f => f.endsWith('.json'));
  } catch {
    const out = [];
    const walk = d => {
      for (const n of readdirSync(join(root, d))) {
        const p = join(d, n);
        statSync(join(root, p)).isDirectory() ? walk(p) : n.endsWith('.json') && out.push(p);
      }
    };
    walk(dir);
    return out;
  }
}

function declaredFormat(path) {
  let text;
  try { text = readFileSync(join(root, path), 'utf8'); } catch { return null; }
  try {
    const x = JSON.parse(text);
    if (x && typeof x === 'object' && typeof x.format === 'string') return x.format;
  } catch { /* fall through to the text check */ }
  const m = text.match(/"format"\s*:\s*"([^"]+)"/);
  return m ? m[1] : null;
}

test('no tracked file declares a book-derived data format', () => {
  const offenders = [];
  for (const dir of ['tools', 'tests']) {
    for (const f of trackedJson(dir)) {
      if (isExempt(f)) continue;
      const format = declaredFormat(f);
      if (format && BOOK_FORMATS.some(p => format.startsWith(p + '/'))) offenders.push(`${f} (${format})`);
    }
  }
  assert.deepEqual(offenders, [], `Rulebook data must not be committed. Move it to the private coriolis-rpg repository and import it in the browser: ${offenders.join(', ')}`);
});

test('no tracked file is named as private data', () => {
  const offenders = [];
  for (const dir of ['tools', 'tests']) {
    for (const f of trackedJson(dir)) if (f.includes('.private.')) offenders.push(f);
  }
  assert.deepEqual(offenders, [], `Private data must not be committed: ${offenders.join(', ')}`);
});

test('.gitignore keeps private data files out of the repo', () => {
  const lines = readFileSync(join(root, '.gitignore'), 'utf8').split('\n').map(l => l.trim());
  assert.ok(lines.includes('*.private.json'), '.gitignore must ignore *.private.json');
  assert.ok(lines.includes('/private/'), '.gitignore must ignore /private/');
});

test('the sample packs say they are invented', () => {
  for (const dir of ['tools', 'tests']) {
    for (const f of trackedJson(dir)) {
      if (!isExempt(f)) continue;
      const text = readFileSync(join(root, f), 'utf8');
      assert.match(text, /invented|sample|example|placeholder/i, `${f}: a sample should say in the file that it is made up`);
    }
  }
});

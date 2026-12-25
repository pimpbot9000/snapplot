const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build, THEMES } = require('../tools/build-fuzzplot.cjs');

const root = path.join(__dirname, '..');
const target = fs.mkdtempSync(path.join(os.tmpdir(), 'fuzzplot-'));
build(target);
test.after(() => fs.rmSync(target, { recursive: true, force: true }));
const read = file => fs.readFileSync(path.join(target, file), 'utf8');

test('FuzzPlot contains only its own themes and no theme pictures or fonts', () => {
  assert.deepEqual(fs.readdirSync(path.join(target, 'assets')), ['about.css']);
  const options = [...read('index.html').matchAll(/<option value="([^"]+)" data-i18n="theme\./g)].map(match => match[1]);
  assert.deepEqual(options.sort(), [...THEMES].sort());
  for (const [, theme] of read('styles.css').matchAll(/data-theme="([^"]+)"/g)) assert(THEMES.includes(theme), theme);
  assert.doesNotMatch(read('styles.css'), /@font-face/);
  for (const file of ['index.html', 'about.html', 'themes.js', 'styles.css', 'slogans.js', 'locales/catalog.js']) {
    assert.doesNotMatch(read(file), /barbie|mordor|middle-earth|commodore|jurassic|plotmaxx|gta ?(?:6|vi)|k-?pop|geoplot|msdos|silly|sheep/i, file);
  }
});

test('FuzzPlot always shows the default slogan', () => {
  assert.equal(read('slogans.js'), 'const slogans = ["Zero Fuss. Just Plot!"];\n');
  assert.doesNotMatch(read('themes.js'), /slogan/);
});

test('every local file that a FuzzPlot page refers to exists', () => {
  for (const page of ['index.html', 'about.html', 'rubriikki.html']) {
    for (const [, reference] of read(page).matchAll(/<(?:script|link|iframe|img|a)\b[^>]*?\b(?:src|href)="([^"#:?]+)[^":]*"/g)) {
      if (!reference.startsWith('//')) assert(fs.existsSync(path.join(target, reference)), `${page}: ${reference}`);
    }
  }
});

test('the rubric tool is copied unchanged', () => {
  for (const file of ['rubriikki.html', 'rubriikki/app.js', 'rubriikit/index.json']) {
    assert(fs.readFileSync(path.join(root, file)).equals(fs.readFileSync(path.join(target, file))), file);
  }
});

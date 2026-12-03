const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function manager({ languages = ['en-US'], stored, storageBlocked = false, extra = {} } = {}) {
  const attributes = {};
  const writes = [];
  const document = { documentElement: { setAttribute(key, value) { attributes[key] = value; } } };
  const localStorage = {
    getItem() { if (storageBlocked) throw new Error('blocked'); return stored; },
    setItem(...args) { if (storageBlocked) throw new Error('blocked'); writes.push(args); }
  };
  const sandbox = vm.createContext({ document, navigator: { languages }, localStorage });
  vm.runInContext(read('locales/catalog.js'), sandbox);
  Object.assign(sandbox.FUZZPLOT_LOCALES, extra);
  vm.runInContext(read('i18n.js'), sandbox);
  return { i18n: sandbox.I18n, sandbox, attributes, writes, document };
}

test('locale catalogs and their offline bundle are complete and in sync', () => {
  execFileSync(process.execPath, ['tools/build-locales.cjs', '--check'], { cwd: root });
  const en = JSON.parse(read('locales/en.json'));
  const fi = JSON.parse(read('locales/fi.json'));
  assert.deepEqual(Object.keys(en.messages).sort(), Object.keys(fi.messages).sort());
  for (const [key, value] of Object.entries(en.messages)) {
    assert(value.length > 0, key);
    assert.deepEqual([...value.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort(),
      [...fi.messages[key].matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort(), key);
  }
  const html = read('index.html');
  for (const match of html.matchAll(/(?:data-i18n(?:-[\w-]+)?="|\bt\(")([\w.]+)"/g)) {
    assert(Object.hasOwn(en.messages, match[1]), `Missing key ${match[1]}`);
  }
});

test('first launch negotiates browser languages, stored choice wins, unavailable languages fall back', () => {
  assert.equal(manager({ languages: ['fi-FI', 'en-US'] }).i18n.language, 'fi');
  assert.equal(manager({ languages: ['sv-SE', 'fi'] }).i18n.language, 'fi');
  assert.equal(manager({ languages: ['sv-SE'] }).i18n.language, 'en');
  assert.equal(manager({ languages: ['en'], stored: 'fi' }).i18n.language, 'fi');
  assert.equal(manager({ languages: ['fi'], stored: 'removed-language' }).i18n.language, 'fi');
  const a = manager();
  a.i18n.setLanguage('fi');
  assert.deepEqual(a.writes, [['fuzzplot.language', 'fi']]);
  assert.equal(a.attributes.lang, 'fi');
  const blocked = manager({ storageBlocked: true });
  blocked.i18n.setLanguage('fi');
  assert.equal(blocked.i18n.t('copy'), 'Kopioi');
});

test('About has one English source shared with the dialog and no generation step', () => {
  const page = read('about.html');
  const app = read('index.html');
  assert(page.includes('<html lang="en">'));
  assert(page.includes('<link rel="canonical" href="about.html">'));
  assert.equal((page.match(/<article\b/g) || []).length, 1);
  assert(!page.includes('<script'));
  assert(!page.includes('data-i18n'));
  assert(!page.includes('tietoja.html'));
  assert(page.includes('href="mailto:hello@fuzzplot.app"'));
  assert.match(app, /<a href="about.html" id="aboutLink"/);
  assert.match(app, /<iframe[^>]+src="about.html#embedded"/);
  assert(!app.includes('FuzzPlot is a free, browser-based graphing'));
  assert(!fs.existsSync(path.join(root, 'tools/build-about.cjs')));
  assert(!fs.existsSync(path.join(root, 'tietoja.html')));
  for (const language of ['en', 'fi']) {
    const catalog = JSON.parse(read(`locales/${language}.json`));
    assert.deepEqual(Object.keys(catalog.messages).filter(key => key.startsWith('about.')), ['about.link']);
  }
});

test('a new catalog needs no application changes and missing keys use English', () => {
  const a = manager({ languages: ['de-DE'], extra: {
    de: { meta: { code: 'de', name: 'Deutsch', decimal: ',' }, messages: { copy: 'Kopieren' },
      themes: { plotmaxxing: { 'axis.maximum': 'Maximum!' } } }
  } });
  assert.equal(a.i18n.language, 'de');
  assert(a.i18n.languages.some(locale => locale.name === 'Deutsch'));
  assert.equal(a.i18n.t('copy'), 'Kopieren');
  assert.equal(a.i18n.t('axis.maximum'), 'Maximum');
  a.i18n.setTheme('plotmaxxing');
  assert.equal(a.i18n.t('axis.maximum'), 'Maximum!');
  assert.equal(a.i18n.t('axis.step'), 'Sets');
  a.i18n.setTheme('light');
  assert.equal(a.i18n.t('axis.step'), 'Step');
});

test('DOM bindings update text and accessibility attributes without rewriting editable values or other nodes', () => {
  const a = manager();
  const node = attributes => ({
    attributes, textContent: '', value: 'Tyhjennä <b>1,</b>',
    setAttribute(key, value) { this.attributes[key] = value; },
    getAttribute(key) { return this.attributes[key] ?? null; }
  });
  const label = node({ 'data-i18n': 'axis.maximum' });
  const input = node({ 'data-i18n-placeholder': 'series.name', 'data-i18n-aria-label': 'row.x' });
  a.document.querySelectorAll = () => [label, input];
  a.i18n.setLanguage('fi');
  assert.equal(label.textContent, 'Maksimi');
  assert.equal(input.attributes.placeholder, 'Sarjan nimi');
  assert.equal(input.attributes['aria-label'], 'x-arvo');
  assert.equal(input.value, 'Tyhjennä <b>1,</b>');
  a.i18n.setTheme('plotmaxxing'); a.i18n.apply();
  assert.equal(label.textContent, 'Maxx');
  a.i18n.setTheme('light'); a.i18n.setLanguage('en');
  assert.equal(label.textContent, 'Maximum');
  assert.equal(input.attributes['aria-label'], 'x value');
});

test('notifications retain message identity while interpolated user names stay verbatim', () => {
  const a = manager({ languages: ['fi'] });
  const copied = a.i18n.t('status.copied');
  const error = a.i18n.t('error.openLink', { error: a.i18n.t('error.linkCorrupt') });
  a.i18n.t('clear');
  const title = a.i18n.t('series.deleteTitle', { name: 'Tyhjennä' });
  a.i18n.setLanguage('en');
  assert.equal(a.i18n.retranslate(copied), 'Copied!');
  assert.equal(a.i18n.retranslate(error), 'Opening the share link failed. The share link is corrupted.');
  assert.equal(a.i18n.retranslate(title), 'Remove series: Tyhjennä');
});


test('locale bundle check accepts LF and CRLF but rejects stale content', () => {
  const source = read('tools/build-locales.cjs');
  const bundle = read('locales/catalog.js').replace(/\r\n/g, '\n');
  function check(contents) {
    vm.runInNewContext(source, {
      __dirname: path.join(root, 'tools'),
      process: { argv: ['node', 'build-locales.cjs', '--check'] },
      require(name) {
        if (name !== 'node:fs') return require(name);
        return {
          ...fs,
          readFileSync(file, encoding) {
            return file === path.join(root, 'locales', 'catalog.js')
              ? contents : fs.readFileSync(file, encoding);
          }
        };
      }
    });
  }
  assert.doesNotThrow(() => check(bundle));
  assert.doesNotThrow(() => check(bundle.replace(/\n/g, '\r\n')));
  assert.throws(() => check(bundle.replace('"copy":', '"obsolete.copy":')), /Locale bundle is stale/);
});

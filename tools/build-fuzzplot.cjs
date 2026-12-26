// Builds FuzzPlot, the plain school version, from this repository (Plotzilla).
//   node tools/build-fuzzplot.cjs [output directory, default dist/fuzzplot]
// Everything in plotzilla/ and assets/ stays out: only the themes and files listed here are included.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const THEMES = ['light', 'dark', 'cyberpunk'];
const COPIED_FILES = ['app.js', 'styles.css', 'themes.js', 'svg-export.js', 'i18n.js', 'favicon.png', 'robots.txt', 'sitemap.xml', 'assets/about.css', 'assets/logo.svg'];

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

// Leaves out every element with the data-plotzilla attribute, and its line when nothing else is on it.
// The attribute comes first in the tag, and the element must not contain another one of the same name.
function withoutPlotzilla(text, file) {
  const element = String.raw`(?:<link data-plotzilla [^>]*>|<(\w+) data-plotzilla\b[^>]*>[\s\S]*?</\1>)`;
  const result = text
    .replace(/<!-- This page is Plotzilla[^\n]*\n/, '')
    .replace(new RegExp(String.raw`^[ \t]*${element}\n`, 'gm'), '')
    .replace(new RegExp(element, 'g'), '');
  if (/plotzilla/i.test(result)) throw new Error(`${file} still mentions Plotzilla`);
  return result;
}

function buildCatalog() {
  const context = {};
  vm.runInNewContext(read('locales/catalog.js'), context);
  const catalogs = context.FUZZPLOT_LOCALES;
  for (const catalog of Object.values(catalogs)) {
    for (const key of Object.keys(catalog.messages)) {
      if (key.startsWith('c64.') || (key.startsWith('theme.') && !THEMES.includes(key.slice(6)))) delete catalog.messages[key];
    }
    for (const theme of Object.keys(catalog.themes || {})) if (!THEMES.includes(theme)) delete catalog.themes[theme];
  }
  return `globalThis.FUZZPLOT_LOCALES = ${JSON.stringify(catalogs, null, 2)};\n`;
}

function build(target) {
  const files = {
    'index.html': withoutPlotzilla(read('index.html'), 'index.html'),
    'about.html': withoutPlotzilla(read('about.html'), 'about.html'),
    'locales/catalog.js': buildCatalog()
  };

  const built = vm.runInNewContext(read('themes.js') + '; Object.keys(THEMES);',
    { document: { documentElement: { style: { setProperty() {} } } } });
  if ([...built].sort().join() !== [...THEMES].sort().join()) throw new Error('Unexpected themes: ' + built.join(', '));
  const copiedText = COPIED_FILES.filter(file => /\.(?:js|css)$/.test(file)).map(file => [file, read(file)]);
  for (const [file, text] of [...Object.entries(files), ...copiedText]) {
    const asset = text.match(/assets\/[^"')\s]+/g)?.find(name => !COPIED_FILES.includes(name));
    if (asset) throw new Error(`${file} still uses ${asset}`);
  }

  fs.rmSync(target, { recursive: true, force: true });
  for (const file of COPIED_FILES) {
    fs.mkdirSync(path.dirname(path.join(target, file)), { recursive: true });
    fs.copyFileSync(path.join(root, file), path.join(target, file));
  }
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(target, file)), { recursive: true });
    fs.writeFileSync(path.join(target, file), text);
  }
}

module.exports = { build, THEMES };
if (require.main === module) {
  const target = path.resolve(process.argv[2] || path.join(root, 'dist', 'fuzzplot'));
  if (root.startsWith(target)) throw new Error('The output directory would replace the source.');
  build(target);
  console.log('FuzzPlot built in ' + target);
}

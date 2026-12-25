// Builds FuzzPlot, the plain school version, from this repository (SillyPlot).
//   node tools/build-fuzzplot.cjs [output directory, default dist/fuzzplot]
// Only the themes and files listed here are included, so a new theme or picture stays out by default.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const THEMES = ['light', 'dark', 'cyberpunk'];
const COPIED_FILES = ['i18n.js', 'favicon.png', 'robots.txt', 'sitemap.xml', 'assets/about.css', 'rubriikki.html'];
const COPIED_DIRECTORIES = ['rubriikki', 'rubriikit'];

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

// Parts between "silly" and "/silly" comments belong to SillyPlot only.
function withoutSilly(text, file) {
  const result = text
    .replace(/<!-- silly -->[\s\S]*?<!-- \/silly -->/g, '')
    .replace(/\/\* silly \*\/[\s\S]*?\/\* \/silly \*\//g, '');
  if (/(?:<!--|\/\*) \/?silly (?:-->|\*\/)/.test(result)) throw new Error(`Unpaired silly comment in ${file}`);
  return result;
}

function buildIndex() {
  return withoutSilly(read('index.html'), 'index.html')
    .replace(/<!-- This page is SillyPlot[^\n]*\n/, '')
    .replace(/ *<option value="([^"]+)" data-i18n="theme\.[^\n]*\n/g, (line, theme) => THEMES.includes(theme) ? line : '');
}

function buildThemes() {
  return withoutSilly(read('themes.js'), 'themes.js')
    .replace(/^"([^"]+)": defineTheme\([\s\S]*?^\}\)\),\n/gm, (block, theme) =>
      // FuzzPlot always shows its own slogan.
      THEMES.includes(theme) ? block.replace(/^ *"slogan": .*\n/m, '') : '');
}

function buildSlogans() {
  const [first] = vm.runInNewContext(read('slogans.js') + '; slogans;');
  return `const slogans = [${JSON.stringify(first)}];\n`;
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

// Index just after the text that starts at `from` and ends before one of `stops` at the same nesting level.
function scanCss(css, from, stops) {
  let depth = 0;
  for (let i = from; i < css.length; i++) {
    const character = css[i];
    if (css.startsWith('/*', i)) i = css.indexOf('*/', i) + 1;
    else if (character === '"' || character === "'") {
      do { i = css.indexOf(character, i + 1); } while (css[i - 1] === '\\');
    } else if (depth === 0 && stops.includes(character)) return i;
    else if ('([{'.includes(character)) depth++;
    else if (')]}'.includes(character)) depth--;
  }
  return css.length;
}

function splitCss(text, separator) {
  const parts = [];
  for (let i = 0; i <= text.length;) {
    const end = scanCss(text, i, separator);
    parts.push(text.slice(i, end));
    i = end + 1;
  }
  return parts;
}

// The selector without the themes that are left out, or null when nothing remains.
function keepSelector(selector) {
  let dropped = false;
  const kept = selector.replace(/:is\(((?:\s*\[data-theme="[^"]+"\]\s*,?)+)\)/g, (whole, list) => {
    const themes = list.split(',').map(item => item.trim()).filter(item => THEMES.includes(item.match(/"([^"]+)"/)[1]));
    if (!themes.length) dropped = true;
    return themes.length > 1 ? `:is(${themes.join(', ')})` : themes[0] || '';
  });
  if (dropped || /[#.](?:c64|delete-c64|matrixRain)/.test(kept)) return null;
  for (const [, theme] of kept.matchAll(/\[data-theme="([^"]+)"\]/g)) if (!THEMES.includes(theme)) return null;
  return kept;
}

function filterCss(css) {
  let output = '';
  for (let i = 0; i < css.length;) {
    // Comments may describe a rule that is left out, so none are kept.
    const space = css.slice(i).match(/^(?:\s|\/\*[\s\S]*?\*\/)*/)[0];
    i += space.length;
    if (i >= css.length) break;
    const open = scanCss(css, i, ';{');
    if (css[open] === ';') throw new Error('Unexpected CSS statement: ' + css.slice(i, open));
    const prelude = css.slice(i, open).trim();
    const close = scanCss(css, open + 1, '}');
    const body = css.slice(open + 1, close);
    i = close + 1;
    if (/^@(?:media|supports)/.test(prelude)) {
      const inner = filterCss(body);
      if (inner.trim()) output += `${prelude} {\n${inner}}\n`;
    } else if (prelude.startsWith('@')) output += `${prelude} {${body}}\n`;
    else {
      const selectors = splitCss(prelude.replace(/\/\*[\s\S]*?\*\//g, ''), ',').map(item => keepSelector(item.trim())).filter(Boolean);
      if (selectors.length) output += `${selectors.join(',\n')} {${body}}\n`;
    }
  }
  return output;
}

function buildStyles() {
  let css = filterCss(read('styles.css'));
  // Fonts and animations that only the omitted themes used.
  css = css.replace(/@font-face \{[^}]*font-family: "([^"]+)"[^}]*\}\n/g, (rule, family) =>
    css.split(`"${family}"`).length > 2 ? rule : '');
  css = css.replace(/@keyframes ([\w-]+) \{(?:[^{}]|\{[^}]*\})*\}\n/g, (rule, name) =>
    css.split(name).length > 2 ? rule : '');
  return css;
}

function build(target) {
  const files = {
    'index.html': buildIndex(),
    'about.html': withoutSilly(read('about.html'), 'about.html'),
    'themes.js': buildThemes(),
    'styles.css': buildStyles(),
    'slogans.js': buildSlogans(),
    'svg-export.js': withoutSilly(read('svg-export.js'), 'svg-export.js'),
    'locales/catalog.js': buildCatalog()
  };

  const built = vm.runInNewContext(files['themes.js'] + '; Object.keys(THEMES);',
    { document: { documentElement: { style: { setProperty() {} } } } });
  if ([...built].sort().join() !== [...THEMES].sort().join()) throw new Error('Unexpected themes: ' + built.join(', '));
  for (const [file, text] of Object.entries(files)) {
    const asset = text.match(/assets\/(?!about\.css)[^"')\s]+/);
    if (asset) throw new Error(`${file} still uses ${asset[0]}`);
  }

  fs.rmSync(target, { recursive: true, force: true });
  for (const file of COPIED_FILES) {
    fs.mkdirSync(path.dirname(path.join(target, file)), { recursive: true });
    fs.copyFileSync(path.join(root, file), path.join(target, file));
  }
  for (const directory of COPIED_DIRECTORIES) fs.cpSync(path.join(root, directory), path.join(target, directory), { recursive: true });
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

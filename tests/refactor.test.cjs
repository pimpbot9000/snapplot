// Run with: node --test tests/refactor.test.cjs
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createHash } = require('node:crypto');
const path = require('node:path');
const root = path.join(__dirname, '..');

test('About links preserve normal navigation for modified clicks and unsupported dialogs', async () => {
  const a = boot();
  await a.run('startupReady');
  assert.equal(a.elements.aboutLink.getAttribute('href'), 'about.html');
  a.run('I18n.setLanguage("en")');
  assert.equal(a.elements.aboutLink.getAttribute('href'), 'about.html');
  for (const extra of [{ctrlKey:true}, {metaKey:true}, {shiftKey:true}, {altKey:true}, {button:1}, {defaultPrevented:true}]) {
    let prevented = false;
    a.elements.aboutLink.emit('click', { ...extra, preventDefault() { prevented = true; } });
    assert.equal(prevented, false);
    assert(!a.elements.aboutDialog.open);
  }
  let prevented = false;
  a.elements.aboutLink.emit('click', {button:0, preventDefault() { prevented = true; }});
  assert.equal(prevented, true);
  assert.equal(a.elements.aboutDialog.open, true);
  a.elements.aboutDialog.close();
  a.elements.aboutDialog.showModal = undefined;
  prevented = false;
  a.elements.aboutLink.emit('click', {preventDefault() { prevented = true; }});
  assert.equal(prevented, false);
});

test('About opens and closes without changing graph data, settings or theme', async () => {
  const a = boot();
  await a.run('startupReady');
  a.input(0, 'x', '1,5'); a.input(0, 'y', '3');
  a.setting('fitType', 'linear');
  a.run('applyTheme("gta6")');
  const before = a.run('JSON.stringify(appState)');
  a.elements.aboutLink.emit('click');
  assert.equal(a.elements.aboutDialog.open, true);
  assert.equal(a.elements.aboutDialog.scrollTop, 0);
  assert.equal(a.run('t("about.link")'), 'Tietoja');
  a.run('I18n.setLanguage("en")');
  assert.equal(a.elements.aboutFrame.getAttribute("src"), "about.html#embedded");
  assert.equal(a.elements.aboutDialog.open, true);
  a.elements.aboutClose.emit('click');
  assert.equal(a.elements.aboutDialog.open, false);
  assert.equal(a.run('JSON.stringify(appState)'), before);
  assert.equal(a.run('activeTheme'), 'gta6');
});

test('language switching preserves graph state, user text, pending drafts, and every theme', async () => {
  const a = boot();
  await a.run('startupReady');
  a.input(0, 'x', '1,5'); a.input(0, 'y', '3.5');
  a.input(1, 'x', '2.5'); a.input(1, 'y', '5,5');
  a.setting('fitType', 'linear');
  a.setting('xTitle', 'Tyhjennä'); a.setting('yTitle', 'Maksimi <b>Ω</b>');
  a.setting('seriesName', 'Kopioi');
  a.input(2, 'x', '1,');
  a.elements.xMax.value = ''; a.elements.xMax.emit('input');
  a.run('appState.trace.enabled = true; appState.trace.x = 2');
  const inputNode = a.cell(2, 'x');
  const version = a.run('appInitializationVersion');
  const themes = JSON.parse(a.run('JSON.stringify(Object.keys(CHART_PALETTES))'));
  for (const theme of themes) {
    a.run(`applyTheme(${JSON.stringify(theme)})`);
    const before = a.run('JSON.stringify(appState)');
    const drafts = a.run('JSON.stringify(axisDrafts)');
    for (const language of ['en', 'fi']) {
      a.elements.languageSelect.children.find(button => button.getAttribute('lang') === language).emit('click');
      assert.equal(a.elements.languageSelect.children.find(button => button.getAttribute('lang') === language).getAttribute('aria-pressed'), 'true');
      assert.equal(a.run('JSON.stringify(appState)'), before, theme);
      assert.equal(a.run('JSON.stringify(axisDrafts)'), drafts, theme);
      assert.equal(a.run('activeTheme'), theme);
      assert.equal(a.run('appInitializationVersion'), version);
      assert.equal(a.elements.xTitle.value, 'Tyhjennä');
      assert.equal(a.elements.yTitle.value, 'Maksimi <b>Ω</b>');
      assert.equal(a.elements.seriesName.value, 'Kopioi');
      assert.equal(a.elements.xMax.value, '');
      assert.equal(a.cell(2, 'x'), inputNode);
      assert.equal(inputNode.value, '1,');
      assert.equal(inputNode.getAttribute('aria-label'), language === 'fi' ? 'x-arvo' : 'x value');
    }
  }
});

test('compact axes links retain their titles across languages and preserve legacy defaults', async () => {
  for (const [source, destination] of [['fi', 'en'], ['en', 'fi']]) {
    const a = boot('index.html', 'https://example.test/', source);
    await a.run('startupReady');
    const chart = a.run('JSON.stringify(appState.chart)');
    const b = boot('index.html', await a.run('createShareURL("axes")'), destination);
    await b.run('startupReady');
    assert.deepEqual(JSON.parse(b.run('JSON.stringify(appState.chart)')), JSON.parse(chart));
  }
  const legacy = boot('index.html', 'https://example.test/#axes=1', 'en');
  await legacy.run('startupReady');
  assert.equal(legacy.elements.xTitle.value, 'aika (s)');
  assert.equal(legacy.elements.yTitle.value, 'matka (m)');
});

test('English launch, live validation, notifications and newly inserted rows are localized', async () => {
  const a = boot('index.html', 'https://example.test/', 'en-US');
  await a.run('startupReady');
  assert.equal(a.elements.xTitle.value, 'time (s)');
  assert.equal(a.elements.languageSelect.children.find(button => button.getAttribute('aria-pressed') === 'true').textContent, 'EN');
  a.setting('fitType', 'linear');
  assert.match(a.elements.fitEquation.textContent, /^Error:/);
  a.run('setCopyStatus("tableCopyStatus", t("status.copied"))');
  a.setting('xStep', '-1');
  assert.match(a.elements.gridStatus.textContent, /must be positive/);
  a.run('I18n.setLanguage("fi")');
  assert.match(a.elements.fitEquation.textContent, /^Virhe:/);
  assert.match(a.elements.gridStatus.textContent, /positiivinen/);
  assert.equal(a.elements.tableCopyStatus.textContent, 'Kopioitu!');
  assert.equal(a.elements.xTitle.value, 'time (s)');
  a.run('addRow()');
  const row = a.elements.dataBody.children.at(-1);
  assert.equal(row.querySelector('.delete').getAttribute('title'), 'Poista rivi');
  a.run('I18n.setLanguage("en")');
  assert.equal(row.querySelector('.delete').getAttribute('title'), 'Delete row');
  assert.equal(row.querySelector('.ignore-toggle').getAttribute('aria-label'), 'Exclude from fit');
  assert.equal(a.elements.axisSymbols.children[0].getAttribute('title'), 'Ohm');
});

test('decimal input accepts commas and points in either language; switching does not change share data', async () => {
  const a = boot();
  await a.run('startupReady');
  for (const language of ['en', 'fi']) {
    a.run(`I18n.setLanguage(${JSON.stringify(language)})`);
    a.setting('xMax', '12,5'); a.setting('yMax', '20.5');
    a.input(0, 'x', '1,25'); a.input(0, 'y', '2.75');
    assert.equal(a.run('appState.chart.xMax'), 12.5);
    assert.equal(a.run('appState.chart.yMax'), 20.5);
    assert.equal(a.run('prepareSeries(activeSeries()).points[0].x'), 1.25);
    assert.equal(a.run('prepareSeries(activeSeries()).points[0].y'), 2.75);
    assert.equal(a.run('fmt(1.25)'), language === 'fi' ? '1,25' : '1.25');
  }
  const snapshot = a.run('JSON.stringify(createSnapshot())');
  a.run('I18n.setLanguage("en")');
  assert.equal(a.run('JSON.stringify(createSnapshot())'), snapshot);
  const b = boot('index.html', await a.run('createShareURL()'), 'en');
  await b.run('startupReady');
  // Opening the link only changes the decimal separator to that of the reader's language.
  assert.equal(b.run('JSON.stringify(createSnapshot())'), snapshot.replace('"1,25"', '"1.25"'));
});

test('C64 pixelates marks on a reusable layer while text and light export remain sharp', async () => {
  const a = boot();
  await a.run('startupReady');
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear');
  a.run('canvas.parentElement.getBoundingClientRect=()=>({left:0,top:0,right:800,bottom:600,width:800,height:600}); applyTheme("c64")');
  const before = a.run('JSON.stringify(appState)');
  a.commands.length=0;
  a.run('draw()');
  const blit = a.commands.find(c => c[0] === 'drawImage');
  assert(blit);
  assert.equal(blit[1].width, 320);
  assert(a.commands.some(c=>c[0]==='set' && c[1]==='imageSmoothingEnabled' && c[2]===false));
  assert(a.commands.some(c=>c[0]==='fillText'));
  assert(!a.commands.some(c=>c[0]==='arc'));
  const count=a.exportCanvases.length;
  a.run('draw()');
  assert.equal(a.exportCanvases.length,count);
  a.exportCommands.length=0;
  await a.run('createChartImage("c64")');
  assert(a.exportCommands.some(c=>c[0]==='drawImage'));
  a.exportCommands.length=0;
  await a.run('createChartImage("light")');
  assert(!a.exportCommands.some(c=>c[0]==='drawImage'));
  assert.equal(a.run('JSON.stringify(appState)'),before);
});

test('C64 text rendering converts umlauts without modifying source text or chart state', async () => {
  const a = boot();
  await a.run('startupReady');
  a.setting('xTitle', 'Lämpötila'); a.setting('yTitle', 'Määrä');
  const before = a.run('JSON.stringify(appState)');
  a.run(`globalThis.labelNode={nodeValue:"Tyhjennä", parentElement:{closest:()=>null, matches:()=>false}};
    document.createTreeWalker=()=>({done:false, currentNode:labelNode,
      nextNode(){if(this.done)return false;this.done=true;return true;}});
    applyTheme("c64");`);
  assert.equal(a.run('labelNode.nodeValue'), 'Tyhjenna');
  assert.equal(a.run('c64DisplayText("Ää Öö")'), 'Aa Oo');
  await a.run('createChartImage()');
  assert(a.exportCommands.some(c => c[0] === 'fillText' && c[1] === 'Lampotila'));
  assert(a.exportCommands.some(c => c[0] === 'fillText' && c[1] === 'Maara'));
  assert.equal(a.run('JSON.stringify(appState)'), before);
  a.run('applyTheme("light")');
  assert.equal(a.run('labelNode.nodeValue'), 'Tyhjennä');
  assert.equal(a.elements.xTitle.value, 'Lämpötila');
});

test('C64 menu entry exits only on EXIT and restores the theme and data', async () => {
  const a = boot();
  await a.run('startupReady');
  a.input(0, 'x', '2'); a.input(0, 'y', '5');
  a.elements.themeSelect.value = 'dark'; a.elements.themeSelect.emit('change');
  const before = a.run('JSON.stringify(appState)');
  a.elements.themeSelect.value = 'c64'; a.elements.themeSelect.emit('change');
  assert.equal(a.elements.c64Boot.hidden, false);
  assert.equal(a.elements.themeSelect.value, 'c64');
  assert.equal(a.elements.c64Exit, undefined);
  a.elements.c64Command.value = 'RUN'; a.elements.c64Form.emit('submit');
  assert.equal(a.elements.c64Boot.hidden, false);
  a.elements.c64Command.value = ' exit '; a.elements.c64Form.emit('submit');
  assert.equal(a.elements.c64Boot.hidden, true);
  assert.equal(a.elements.themeSelect.value, 'dark');
  assert.equal(a.elements.appShell.inert, false);
  assert.equal(a.run('JSON.stringify(appState)'), before);
});

test('C64 LOAD ignores spaces and RUN opens the themed plot without losing data', async () => {
  const a = boot();
  await a.run('startupReady');
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  const before = a.run('JSON.stringify(appState)');
  for (const load of ['LOAD"FUZZPLOT",8,1', ' load "fuzzplot" , 8 , 1 ']) {
    a.elements.themeSelect.value = 'c64'; a.elements.themeSelect.emit('change');
    a.elements.c64Command.value = 'RUN'; a.elements.c64Form.emit('submit');
    assert.equal(a.elements.c64Boot.hidden, false);
    a.elements.c64Command.value = load; a.elements.c64Form.emit('submit');
    assert(a.elements.c64History.textContent.includes('SEARCHING FOR FUZZPLOT\nLOADING\nREADY.'));
    a.elements.c64Command.value = 'run'; a.elements.c64Form.emit('submit');
    assert.equal(a.elements.c64Boot.hidden, true);
    assert.equal(a.elements.appShell.inert, false);
    assert.equal(a.run('activeTheme'), 'c64');
    assert.equal(a.run('JSON.stringify(appState)'), before);
  }
  await a.run('createChartImage()');
  assert(a.exportCommands.some(c => c[0] === 'set' && c[2] === '#3535a4'));
  assert(a.exportCommands.some(c => c[0] === 'set' && c[1] === 'font' && c[2].includes('C64 Pro Mono')));
});

test('C64 boot rejects unknown commands safely and preserves the plotting session', async () => {
  const a = boot();
  await a.run('startupReady');
  a.input(0, 'x', '3'); a.input(0, 'y', '7');
  const before = a.run('JSON.stringify(appState)');
  a.run('window.location.hash="#c64"');
  await a.run('initializeApp()');
  assert.equal(a.elements.c64Boot.hidden, false);
  assert.equal(a.elements.appShell.inert, true);
  assert(a.elements.c64History.textContent.includes('38911 BASIC BYTES FREE'));
  for (const command of ['LOAD "OTHER",8,1', 'RUN', 'PRINT 1', '', '<script>alert(1)</script>']) {
    a.elements.c64Command.value = command;
    a.elements.c64Form.emit('submit');
    assert(a.elements.c64History.textContent.endsWith('?SYNTAX ERROR\nREADY.'));
    assert.equal(a.elements.c64Command.value, '');
  }
  for (let i=0;i<30;i++) a.elements.c64Form.emit('submit');
  assert.equal(a.elements.c64History.textContent.split('\n').length, 24);
  assert.equal(Number(a.elements.c64History.style['--c64-history-rows']), 24);
  assert.equal(a.run('JSON.stringify(appState)'), before);
  a.run('window.location.hash=""');
  await a.run('initializeApp()');
  assert.equal(a.elements.c64Boot.hidden, true);
  assert.equal(a.elements.appShell.inert, false);
  assert.equal(a.run('JSON.stringify(appState)'), before);
  const font = fs.readFileSync(path.join(root, 'assets/fonts/C64_Pro_Mono-STYLE.woff2'));
  assert.equal(font.toString('ascii',0,4), 'wOF2');
});

for (const button of ["copyChartBtn", "copyChartLightBtn"]) test(button + ' light export preserves the visible theme, pending input and chart while using original colors', async () => {
  for (const theme of ['plotmaxxing', 'matrix', 'msdos', 'barbie', 'geoplot99', 'dark', 'cyberpunk', 'kpop', 'mordor']) {
    const a = boot('index.html', `https://example.test/#${theme}`);
    await a.run('startupReady');
    a.input(0, 'x', '1'); a.input(0, 'y', '2');
    a.input(1, 'x', '2'); a.input(1, 'y', '4');
    a.setting('fitType', 'linear'); a.setting('showFitEquation', true);
    a.setting('xStep', '0.001');
    a.run('window.devicePixelRatio=2');
    const before = a.run('JSON.stringify(appState)');
    a.commands.length = 0;
    await a.elements[button].events.click[0]();
    assert.equal(a.commands.length, 0, 'export must not repaint the visible canvas');
    assert.equal(a.run('JSON.stringify(appState)'), before);
    assert.equal(a.run('activeTheme'), theme);
    assert.equal(a.elements.xStep.value, '0.001');
    assert.equal(a.elements.chartCopyStatus.textContent, 'Kopioitu!');
    assert.equal(a.exportCanvases[0].width, 1426); // 660 and the wider right margin, twice
    assert.equal(a.exportCanvases[0].height, 1200);
    for (const color of ['#ffffff', '#2563eb', '#111827']) {
      assert(a.exportCommands.some(c => c[0] === 'set' && c[2] === color), color);
    }
    assert(a.exportCommands.some(c => c[0] === 'fillRect' && Math.round(c[3]) === 713 && c[4] === 600));
    assert(a.exportCommands.filter(c => c[0] === 'set' && c[1] === 'font').every(c => !c[2].includes('Georgia')));
  }
});

test('copy options only appear for other themes and close on dismissal or theme changes', async () => {
  const a = boot();
  await a.run('startupReady');
  assert.equal(a.elements.chartCopyOptionsBtn.hidden, true);
  a.elements.themeSelect.value = 'cyberpunk'; a.elements.themeSelect.emit('change');
  assert.equal(a.elements.chartCopyOptionsBtn.hidden, false);
  for (const dismiss of [
    () => a.run('window.emit("keydown", {key:"Escape"})'),
    () => a.run('window.emit("pointerdown")'),
    () => a.elements.chartCopyActions.emit('focusout', {relatedTarget:null})
  ]) {
    a.elements.chartCopyOptionsBtn.emit('click');
    assert.equal(a.elements.chartCopyMenu.hidden, false);
    dismiss();
    assert.equal(a.elements.chartCopyMenu.hidden, true);
    assert.equal(a.elements.chartCopyOptionsBtn.getAttribute('aria-expanded'), 'false');
  }
  await a.elements.copyChartThemedBtn.events.click[0]();
  assert(a.exportCommands.some(c => c[0] === 'set' && c[2] === '#091e29'));
  a.elements.chartCopyOptionsBtn.emit('click');
  a.elements.themeSelect.value = 'light'; a.elements.themeSelect.emit('change');
  assert.equal(a.elements.chartCopyMenu.hidden, true);
  assert.equal(a.elements.chartCopyOptionsBtn.hidden, true);
});

test('theme selector preserves work except for Plotmaxxing exponential fitting and never changes the URL or reinitializes the app', async () => {
  const a = boot('index.html', 'https://example.test/#math=true');
  await a.run('startupReady');
  a.input(0, 'x', '1,'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear'); a.setting('xStep', '0.001');
  const expected = JSON.parse(a.run('JSON.stringify(appState)'));
  const url = a.run('window.location.href');
  const version = a.run('appInitializationVersion');
  const warning = a.elements.gridStatus.textContent;
  for (const theme of ['plotmaxxing', 'matrix', 'msdos', 'barbie', 'geoplot99', 'dark', 'cyberpunk', 'kpop', 'mordor', 'light', 'cyberpunk']) {
    if (theme === 'plotmaxxing') {
      for (const series of expected.series) series.fit.type = 'exponentialE';
    }
    a.elements.themeSelect.value = theme;
    a.elements.themeSelect.emit('change');
    assert.equal(a.run('document.documentElement.getAttribute("data-theme")'), theme);
    assert.equal(a.elements.themeSelect.value, theme);
    assert.equal(a.run('JSON.stringify(appState)'), JSON.stringify(expected));
    assert.equal(a.run('window.location.href'), url);
    assert.equal(a.run('appInitializationVersion'), version);
    assert.equal(a.elements.xStep.value, '0.001');
    assert.equal(a.elements.gridStatus.textContent, warning);
    assert.equal(a.elements.axisControls.hidden, true);
    assert.equal(a.cell(0, 'x').value, '1,');
  }
});

test('Matrix rain draws bright heads and fading tails and stops when the theme changes', async () => {
  const a = boot();
  await a.run('startupReady');
  a.run(`window.innerWidth=800; window.innerHeight=600;
    document.body={appendChild: c=>globalThis.rainCanvas=c};
    window.requestAnimationFrame=cb=>{globalThis.rainTick=cb; return 1};
    window.cancelAnimationFrame=()=>{globalThis.rainCancelled=true};
    applyTheme("matrix");`);
  a.run('rainTick(100); rainTick(150)');
  assert(a.exportCommands.some(c => c[0] === 'fillText'));
  assert(a.exportCommands.some(c => c[0] === 'scale' && c[1] === -1));
  assert(a.exportCommands.some(c => c[0] === 'translate' && c[2] % 17 === 0));
  a.run('applyTheme("light")');
  assert.equal(a.run('rainCanvas.hidden && rainCancelled'), true);
});

test('Matrix starts automatically and resizes its high-DPI canvas', async () => {
  const a = boot();
  await a.run('startupReady');
  a.run(`window.matchMedia("(prefers-reduced-motion: reduce)").matches=true;
    window.innerWidth=800; window.innerHeight=600; window.devicePixelRatio=2;
    document.body={appendChild:c=>globalThis.rainCanvas=c};
    globalThis.scheduled=0;
    window.requestAnimationFrame=cb=>{scheduled++; globalThis.rainTick=cb; return scheduled};
    window.cancelAnimationFrame=()=>{globalThis.cancelled=true};
    applyTheme("matrix");`);
  assert.equal(a.run('scheduled'), 1);
  assert.equal(a.run('rainCanvas.width'), 1600);
  a.run('rainTick(0); rainTick(100); window.innerWidth=900; window.emit("resize")');
  assert.equal(a.run('rainCanvas.width'), 1800);
  a.run('applyTheme("light")');
  const count = a.run('scheduled');
  a.run('rainTick(200)');
  assert.equal(a.run('scheduled'), count);
  assert.equal(a.run('cancelled'), true);
  assert.equal(a.elements.matrixRainToggle, undefined);
});
test('Matrix simulation keeps fixed cells, steps in rows and erases from the top', () => {
  const a = boot();
  a.run('globalThis.sim=createMatrixSimulation(800,600,()=>0.5)');
  a.run('sim.update(0.76)');
  const before = a.run('sim.streams[0].head');
  a.run('sim.update(0.01)');
  assert.equal(a.run('sim.streams[0].head'), before);
  a.run('for(let i=0;i<400;i++) sim.update(1/60)');
  assert(a.run('sim.streams.every(s=>Number.isInteger(s.head) && [...s.cells.keys()].every(Number.isInteger))'));
  assert(a.run('sim.streams.some(s=>s.erase>s.start)'));
  assert(a.run('sim.streams.every(s=>[...s.cells.keys()].every(row=>row>=s.erase))'));
});

test('Matrix streams vary in speed, depth, origins and highlight only about one fifth', () => {
  const a = boot();
  a.run(`let seed=12345; globalThis.seeded=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    globalThis.sim=createMatrixSimulation(20000,800,seeded);`);
  assert(a.run('sim.streams.every(s=>s.speed>=5 && s.speed<10)'));
  assert(a.run('sim.streams.filter(s=>s.highlighted).length > 150 && sim.streams.filter(s=>s.highlighted).length < 250'));
  assert(a.run('sim.streams.some(s=>s.start>0) && sim.streams.some(s=>s.start===0)'));
  assert(a.run('new Set(sim.streams.map(s=>s.length)).size>10'));
  a.run('for(let i=0;i<180;i++) sim.update(1/60)');
  assert(a.run('sim.streams.some(s=>[...s.cells.values()].some(c=>c.previous))'));
  const before = a.run('JSON.stringify(sim.streams.map(s=>[s.head,s.erase,[...s.cells]]))');
  a.run('renderMatrixRain(ctx,sim); renderMatrixRain(ctx,sim)');
  assert.equal(a.run('JSON.stringify(sim.streams.map(s=>[s.head,s.erase,[...s.cells]]))'), before);
});

test('Matrix loads from its URL and exports green graphics with readable chart typography', async () => {
  const a = boot('index.html', 'https://example.test/#matrix');
  await a.run('startupReady');
  assert.equal(a.elements.themeSelect.value, 'matrix');
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear');
  await a.elements.copyChartThemedBtn.events.click[0]();
  for (const color of ['#031009', '#52f58a', '#205336']) {
    assert(a.exportCommands.some(c => c[0] === 'set' && c[2] === color), color);
  }
  const fonts = a.exportCommands.filter(c => c[0] === 'set' && c[1] === 'font');
  assert(fonts.length > 0);
  assert(fonts.every(c => c[2].includes('system-ui') && !c[2].includes('Modern DOS')));
  assert.equal(a.run('activeSeries().color'), '#2563eb');
});

test('MS-DOS exports its local pixel font after loading and preserves original colors', async () => {
  const a = boot();
  await a.run('startupReady');
  a.run('document.fonts = {load: () => new Promise(resolve => { globalThis.finishFont = resolve; })}');
  a.elements.themeSelect.value = 'msdos'; a.elements.themeSelect.emit('change');
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear');
  const pending = a.elements.copyChartThemedBtn.events.click[0]();
  assert.equal(a.exportCanvases.length, 0);
  a.run('finishFont([])');
  await pending;
  for (const color of ['#000000', '#71ff45', '#34782a']) {
    assert(a.exportCommands.some(c => c[0] === 'set' && c[2] === color), color);
  }
  const fonts = a.exportCommands.filter(c => c[0] === 'set' && c[1] === 'font');
  assert(fonts.length > 0);
  assert(fonts.every(c => c[2].includes('system-ui') && !c[2].includes('Modern DOS')));
  assert.equal(a.run('activeSeries().color'), '#2563eb');
  const b = boot('index.html', 'https://example.test/#msdos');
  await b.run('startupReady');
  assert.equal(b.elements.themeSelect.value, 'msdos');
  assert.equal(b.elements.chartCopyOptionsBtn.hidden, false);
  const font = fs.readFileSync(path.join(root, 'assets/fonts/ModernDOS8x16.ttf'));
  assert.equal(font.readUInt32BE(0), 0x00010000);
  assert(fs.readFileSync(path.join(root, 'assets/fonts/ModernDOS-LICENSE.txt'), 'utf8').includes('CC0'));
});

test('MS-DOS Amber opens from its URL and shares DOS behavior while exporting amber colors', async () => {
  const a = boot('index.html', 'https://example.test/#msdos-amber');
  await a.run('startupReady');
  assert.equal(a.elements.themeSelect.value, 'msdos-amber');
  assert.equal(a.elements.slogan.textContent, 'C:\\> PLOT.EXE ');
  assert.equal(a.run('CHART_PALETTES["msdos-amber"].fontFamily'), a.run('CHART_PALETTES.msdos.fontFamily'));
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear');
  const before = a.run('JSON.stringify(appState)');
  await a.elements.copyChartThemedBtn.events.click[0]();
  for (const color of ['#000000', '#ffb641', '#78551e']) {
    assert(a.exportCommands.some(c => c[0] === 'set' && c[2] === color), color);
  }
  a.run('applyTheme("msdos"); applyTheme("msdos-amber"); applyTheme("light")');
  assert.equal(a.run('JSON.stringify(appState)'), before);
});

test('Barbie opens from its URL and exports a pink chart with unchanged data colors', async () => {
  const a = boot('index.html', 'https://example.test/#barbie');
  await a.run('startupReady');
  assert.equal(a.elements.themeSelect.value, 'barbie');
  assert.equal(a.run('document.documentElement.getAttribute("data-theme-tone")'), 'light');
  assert.equal(a.elements.chartCopyOptionsBtn.hidden, false);
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear'); a.setting('showFitEquation', true);
  await a.elements.copyChartThemedBtn.events.click[0]();
  for (const color of ['#fff9fd', '#622044', '#e6bfd6', '#bb126b', '#2563eb']) {
    assert(a.exportCommands.some(c => c[0] === 'set' && c[2] === color), color);
  }
  assert.equal(a.run('activeSeries().color'), '#2563eb');
});

test('GeoPlot 99 opens with a light color scheme and exports its retro typography', async () => {
  const a = boot('index.html', 'https://example.test/#geoplot99');
  await a.run('startupReady');
  assert.equal(a.elements.themeSelect.value, 'geoplot99');
  assert.equal(a.run('document.documentElement.getAttribute("data-theme-tone")'), 'light');
  assert.equal(a.elements.chartCopyOptionsBtn.hidden, false);
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear');
  await a.elements.copyChartThemedBtn.events.click[0]();
  for (const color of ['#ffffff', '#000000', '#000080', '#2563eb']) {
    assert(a.exportCommands.some(c => c[0] === 'set' && c[2] === color), color);
  }
  const fonts = a.exportCommands.filter(c => c[0] === 'set' && c[1] === 'font');
  assert(fonts.length > 0);
  assert(fonts.every(c => c[2].includes('Tahoma')));
  assert.equal(a.run('activeSeries().color'), '#2563eb');
});

test('dark theme opens from its URL and copies a dark chart without glow or data color changes', async () => {
  const a = boot('index.html', 'https://example.test/#dark');
  await a.run('startupReady');
  assert.equal(a.elements.themeSelect.value, 'dark');
  assert.equal(a.run('document.documentElement.getAttribute("data-theme")'), 'dark');
  assert.equal(a.elements.chartCopyOptionsBtn.hidden, false);
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear'); a.setting('showFitEquation', true);
  await a.elements.copyChartThemedBtn.events.click[0]();
  for (const color of ['#0b202b', '#b8cad7', '#304955', '#4785f5']) {
    assert(a.exportCommands.some(c => c[0] === 'set' && c[2] === color), color);
  }
  assert(!a.exportCommands.some(c => c[0] === 'set' && c[1] === 'shadowBlur' && c[2] > 0));
  assert.equal(a.run('activeSeries().color'), '#2563eb');
  assert.equal(a.elements.chartCopyStatus.textContent, 'Kopioitu!');
});

test('Legacy Middle-Earth links open Mordor', async () => {
  const a = boot('index.html', 'https://example.test/#middle-earth');
  await a.run('startupReady');
  assert.equal(a.elements.themeSelect.value, 'mordor');
});

test('Mordor opens from its URL and exports a dark chart with serif labels', async () => {
  const a = boot('index.html', 'https://example.test/#mordor');
  await a.run('startupReady');
  assert.equal(a.elements.themeSelect.value, 'mordor');
  assert.equal(a.run('document.documentElement.getAttribute("data-theme")'), 'mordor');
  assert.equal(a.elements.slogan.textContent, 'One Ring to rule them all, One Ring to find them,\nOne Ring to bring them all and in the darkness bind them\nIn the Land of Mordor where the Shadows lie.');
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear'); a.setting('showFitEquation', true);

  a.exportCommands.length = 0;
  await a.run('createChartImage()');
  for (const color of ['#171414', '#ffebcf', '#66534a', '#ffb456', '#ff7958']) {
    assert(a.exportCommands.some(c => c[0] === 'set' && c[2] === color), color);
  }
  const fonts = a.exportCommands.filter(c => c[0] === 'set' && c[1] === 'font');
  assert(fonts.length > 0);
  assert(fonts.every(c => c[2].includes('Georgia')));
  const before = a.run('JSON.stringify(appState)');
  a.elements.themeSelect.value = 'light'; a.elements.themeSelect.emit('change');
  assert.equal(a.run('JSON.stringify(appState)'), before);
  assert.equal(a.run('document.documentElement.getAttribute("data-theme-tone")'), 'light');
});

test('K-pop opens from its URL and exports a lavender chart while retaining actual series colors', async () => {
  const a = boot('index.html', 'https://example.test/#kpop');
  await a.run('startupReady');
  assert.equal(a.elements.themeSelect.value, 'kpop');
  assert.equal(a.run('document.documentElement.getAttribute("data-theme")'), 'kpop');
  assert.equal(a.run('document.documentElement.getAttribute("data-theme-tone")'), 'dark');
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear');
  a.setting('showFitEquation', true);

  a.exportCommands.length = 0;
  await a.run('createChartImage()');
  for (const color of ['#fbf2ff', '#382052', '#dec8ef', '#3553df', '#7733b7']) {
    assert(a.exportCommands.some(c => c[0] === 'set' && c[2] === color), color);
  }
  assert.equal(a.run('activeSeries().color'), '#2563eb');
  const before = a.run('JSON.stringify(appState)');
  a.run('window.location.hash="#cyberpunk"');
  await a.run('window.events.hashchange[0]()');
  assert.equal(a.elements.themeSelect.value, 'cyberpunk');
  a.run('window.location.hash="#kpop"');
  await a.run('window.events.hashchange[0]()');
  assert.equal(a.elements.themeSelect.value, 'kpop');
  assert.equal(a.run('JSON.stringify(appState)'), before);
  a.elements.themeSelect.value = 'light'; a.elements.themeSelect.emit('change');
  assert.equal(a.run('document.documentElement.getAttribute("data-theme-tone")'), 'light');
  assert.equal(a.run('JSON.stringify(appState)'), before);
});

test('cyberpunk activates from the URL and changing themes preserves data and settings', async () => {
  const a = boot('index.html', 'https://example.test/#cyberpunk');
  await a.run('startupReady');
  assert.equal(a.run('document.documentElement.getAttribute("data-theme")'), 'cyberpunk');
  assert.equal(a.elements.slogan.textContent, "Do androids dream of electric sheep?");
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear');
  a.setting('showAdvancedSettings', true);
  a.setting('yMin', -10);
  const before = a.run('JSON.stringify(appState)');
  a.run('window.location.hash=""');
  await a.run('window.events.hashchange[0]()');
  assert.equal(a.run('document.documentElement.getAttribute("data-theme")'), 'light');
  assert.equal(a.run('JSON.stringify(appState)'), before);
  a.run('window.location.hash="#cyberpunk"');
  await a.run('window.events.hashchange[0]()');
  assert.equal(a.run('JSON.stringify(appState)'), before);
  assert.equal(a.run('document.documentElement.getAttribute("data-theme")'), 'cyberpunk');
});

test('cyberpunk canvas and PNG use a dark background and neon colors without changing series colors', async () => {
  const a = boot('index.html', 'https://example.test/#cyberpunk');
  await a.run('startupReady');
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear');
  a.setting('showFitEquation', true);
  a.setting('showMinorGrid', true);
  a.commands.length = 0;
  a.run('draw()');
  for (const color of ['#091e29', '#83edff', '#61ddff', '#b4dce8', '#1b4a5d', '#102f3e']) {
    assert(a.commands.some(c => c[0] === 'set' && c[2] === color), color);
  }
  assert(a.commands.some(c => c[0] === 'set' && c[1] === 'shadowBlur' && c[2] > 0));
  a.elements.addSeriesBtn.emit('click');
  a.input(0, 'x', '3'); a.input(0, 'y', '6');
  a.commands.length = 0;
  a.run('draw()');
  assert(a.commands.some(c => c[0] === 'set' && c[2] === '#ff4b75'));
  assert.equal(a.run('appState.series[0].color'), '#2563eb');
  assert.equal(a.run('appState.series[1].color'), '#ff0000');

  a.commands.length = 0;
  await a.run('createChartImage()');
  const background = a.exportCommands.findIndex(c => c[0] === 'set' && c[1] === 'fillStyle' && c[2] === '#091e29');
  assert(background >= 0);
  assert.equal(a.exportCommands[background + 1][0], 'fillRect');
  assert.equal(Math.round(a.exportCommands[background + 1][3]), 713);
  assert.equal(a.exportCommands[background + 1][4], 600);
});

test('collapsing and reopening axis controls preserves chart settings, data and unfinished edits', () => {
  const a = boot();
  a.setting('showAdvancedSettings', true);
  a.setting('xMax', 100); a.setting('xStep', 7); a.setting('xStep', 1);
  a.setting('yMin', -10);
  a.input(0, 'x', '3'); a.input(0, 'y', '4');
  const before = a.run('JSON.stringify(appState)');
  const warning = a.elements.gridStatus.textContent;
  assert.equal(a.elements.axisControls.hidden, false);
  assert.equal(a.elements.toggleAxisControls.hidden, true);
  a.commands.length = 0;
  a.elements.collapseAxisControls.emit('click');
  assert.equal(a.elements.axisControls.hidden, true);
  assert.equal(a.elements.toggleAxisControls.hidden, false);
  assert(a.elements.appLayout.classList.contains('axes-collapsed'));
  assert.equal(a.elements.toggleAxisControls.getAttribute('aria-expanded'), 'false');
  assert(a.commands.some(c => c[0] === 'clearRect'));
  a.elements.toggleAxisControls.emit('click');
  assert.equal(a.elements.axisControls.hidden, false);
  assert.equal(a.elements.toggleAxisControls.hidden, true);
  assert.equal(a.elements.appLayout.classList.contains('axes-collapsed'), false);
  assert.equal(a.elements.toggleAxisControls.getAttribute('aria-expanded'), 'true');
  assert.equal(a.run('JSON.stringify(appState)'), before);
  assert.equal(a.elements.xStep.value, '1');
  assert.equal(a.elements.gridStatus.textContent, warning);
  assert.equal((a.elements.showAdvancedSettings.getAttribute('aria-expanded') === 'true'), true);
});

test('axis titles can follow edge or zero axes, leaving room for legends and equations', () => {
  const a = boot();
  a.setting('axisTitlesNearAxes', true);
  a.setting('xMin', -10); a.setting('yMin', -20);
  for (const position of ['edge', 'zero']) {
    a.setting('xAxisPosition', position); a.setting('yAxisPosition', position);
    a.run('globalThis.layout=calculateChartLayout({cssWidth:800,cssHeight:600}, appState.chart)');
    a.commands.length = 0;
    a.run('drawAxisTitles(ctx,layout,appState.chart)');
    const labels = a.commands.filter(c => c[0] === 'fillText');
    const [xTitle, yTitle] = labels;
    assert.equal(xTitle[1], 'aika (s)');
    assert.equal(yTitle[1], 'matka (m)');
    assert(xTitle[2] > a.run('layout.margin.left + layout.plotW * 0.9'));
    assert(xTitle[3] < a.run('layout.xAxisY'));
    assert(yTitle[2] > a.run('layout.yAxisX'));
    assert(yTitle[3] > a.run('layout.margin.top'));
    assert(yTitle[3] < a.run('layout.margin.top + layout.responsiveTitleFontSize'));
    assert(!a.commands.some(c => c[0] === 'rotate'));
    a.commands.length = 0;
    a.run('drawSeriesLegend(ctx,layout,[{name:"Sarja",color:"#ff0000",showEquation:false}])');
    a.run('drawFitEquation(ctx,layout,{evaluate:x=>x,equation:"y = x"},true)');
    for (const box of a.commands.filter(c => c[0] === 'fillRect')) {
      assert(box[2] > yTitle[3] + a.run('layout.responsiveTitleFontSize'));
    }
  }
  a.setting('axisTitlesNearAxes', false);
  a.commands.length = 0;
  a.run('drawAxisTitles(ctx,layout,appState.chart)');
  assert(a.commands.some(c => c[0] === 'rotate'));
});

test('axis title placement is retained in share links, defaults off in old links and validates booleans', async () => {
  const a = boot();
  assert.equal(a.elements.axisTitlesNearAxes.checked, false);
  a.setting('showAdvancedSettings', true);
  a.setting('axisTitlesNearAxes', true);
  a.setting('showAdvancedSettings', false);
  assert.equal(a.run('appState.chart.axisTitlesNearAxes'), true);
  const b = boot('index.html', await a.run('createShareURL()'));
  await b.run('startupReady');
  assert.equal(b.elements.axisTitlesNearAxes.checked, true);
  assert.equal(b.elements.axisPositionControls.hidden, true);
  b.setting('showAdvancedSettings', true);
  assert.equal(b.elements.axisPositionControls.hidden, false);
  const before = b.run('JSON.stringify(appState)');
  assert.throws(() => b.run('applySnapshot({...createSnapshot(),chart:{...appState.chart,axisTitlesNearAxes:"true"}})'));
  assert.equal(b.run('JSON.stringify(appState)'), before);
  b.run('globalThis.legacy=createSnapshot();delete legacy.chart.axisTitlesNearAxes;applySnapshot(legacy)');
  assert.equal(b.elements.axisTitlesNearAxes.checked, false);
});

test('advanced axis position controls are immediately usable and retain selections when hidden', () => {
  const a = boot();
  assert.equal(a.elements.axisPositionControls.hidden, true);
  assert.equal(a.elements.customAxisPositions, undefined);
  for (const axis of ['x', 'y']) {
    assert.equal(a.elements[`${axis}AxisPosition`].disabled, false);
    assert.equal(a.elements[`${axis}AxisPosition`].value, 'edge');
  }
  a.setting('showAdvancedSettings', true);
  assert.equal(a.elements.axisPositionControls.hidden, false);
  assert.equal(a.elements.xAxisPosition.disabled, false);
  assert.equal(a.elements.yAxisPosition.disabled, false);
  a.setting('xAxisPosition', 'zero');
  assert.equal(a.elements.xAxisPosition.value, 'zero');
  a.setting('showAdvancedSettings', false);
  assert.equal(a.elements.axisPositionControls.hidden, true);
  a.setting('showAdvancedSettings', true);
  assert.equal(a.elements.xAxisPosition.value, 'zero');
  assert.equal(a.elements.xAxisPosition.disabled, false);
});

test('zero-position axes, labels and trace follow the origin and fall back independently to edges', () => {
  const a = boot();
  a.setting('xMin', -10); a.setting('yMin', -20);
  a.setting('xAxisPosition', 'zero'); a.setting('yAxisPosition', 'zero');
  a.run('globalThis.layout=calculateChartLayout({cssWidth:800,cssHeight:600}, appState.chart)');
  assert.equal(a.run('layout.xAxisY'), a.run('layout.sy(0)'));
  assert.equal(a.run('layout.yAxisX'), a.run('layout.sx(0)'));
  a.commands.length = 0;
  a.run('drawGridAndAxes(ctx,layout,{...appState.chart,showGrid:false})');
  const axisLines = a.commands.filter(c => c[0] === 'fillRect').slice(0, 2);
  assert.equal(axisLines.length, 2);
  const [, vx, vy, vw, vh] = axisLines[0];
  const [, hx, hy, hw, hh] = axisLines[1];
  assert.equal(vw, 2);
  assert.equal(hh, 2);
  assert(Math.abs(vx + vw / 2 - a.run('layout.yAxisX')) <= 0.5);
  assert(Math.abs(hy + hh / 2 - a.run('layout.xAxisY')) <= 0.5);
  assert(Math.abs(vy - a.run('layout.margin.top')) <= 0.5);
  assert(Math.abs(vy + vh - a.run('layout.margin.top + layout.plotH')) <= 0.5);
  assert(Math.abs(hx - a.run('layout.margin.left')) <= 0.5);
  assert(Math.abs(hx + hw - a.run('layout.margin.left + layout.plotW')) <= 0.5);
  assert(axisLines.every(c => c.slice(1).every(Number.isInteger)));
  const zeros = a.commands.filter(c => c[0] === 'fillText' && c[1] === '0');
  assert.equal(zeros.length, 1);
  assert.equal(zeros[0][3], a.run('layout.xAxisY + 10'));
  a.commands.length = 0;
  a.run('drawTrace(ctx,layout,x=>x,{enabled:true,x:2})');
  assert(a.commands.some(c => c[0] === 'lineTo' && c[1] === a.run('layout.sx(2)') && c[2] === a.run('layout.xAxisY')));
  assert(a.commands.some(c => c[0] === 'lineTo' && c[1] === a.run('layout.yAxisX') && c[2] === a.run('layout.sy(2)')));
  a.run('globalThis.fallback=calculateChartLayout({cssWidth:800,cssHeight:600},{...appState.chart,xMin:2})');
  assert.equal(a.run('fallback.yAxisX'), a.run('fallback.margin.left'));
  assert.equal(a.run('fallback.xAxisY'), a.run('fallback.sy(0)'));
  a.run('globalThis.fallback=calculateChartLayout({cssWidth:800,cssHeight:600},{...appState.chart,yMin:2})');
  assert.equal(a.run('fallback.xAxisY'), a.run('fallback.margin.top+fallback.plotH'));
  assert.equal(a.run('fallback.yAxisX'), a.run('fallback.sx(0)'));
  a.setting('xAxisPosition', 'edge'); a.setting('yAxisPosition', 'edge');
  assert.equal(a.run('currentTraceGeometry.xAxisY'), a.run('currentTraceGeometry.margin.top+currentTraceGeometry.plotH'));
  assert.equal(a.run('currentTraceGeometry.yAxisX'), a.run('currentTraceGeometry.margin.left'));
});

test('axis positions roundtrip through share links and reject unknown positions atomically', async () => {
  const a = boot();
  a.setting('showAdvancedSettings', true);
  a.setting('xMin', -10); a.setting('yMin', -20);
  a.setting('xAxisPosition', 'zero'); a.setting('yAxisPosition', 'zero');
  const b = boot('index.html', await a.run('createShareURL()'));
  await b.run('startupReady');
  assert.equal(b.elements.axisPositionControls.hidden, false);
  assert.equal(b.run('"customAxisPositions" in createSnapshot().chart'), false);
  assert.equal(b.elements.xAxisPosition.value, 'zero');
  assert.equal(b.elements.yAxisPosition.value, 'zero');
  assert.equal(b.elements.xAxisPosition.disabled, false);
  assert.equal(b.run('currentTraceGeometry.xAxisY'), b.run('currentTraceGeometry.sy(0)'));
  const before = b.run('JSON.stringify(appState)');
  assert.throws(() => b.run('applySnapshot({...createSnapshot(),chart:{...appState.chart,xAxisPosition:"unknown"}})'));
  assert.equal(b.run('JSON.stringify(appState)'), before);
});

test('legacy position-enable flags preserve the displayed axes when restoring links', () => {
  const a = boot();
  for (const enabled of [false, true]) {
    a.run(`applySnapshot({...createSnapshot(),chart:{...appState.chart,customAxisPositions:${enabled},xAxisPosition:'zero',yAxisPosition:'zero'}})`);
    assert.equal(a.elements.xAxisPosition.value, enabled ? 'zero' : 'edge');
    assert.equal(a.elements.yAxisPosition.value, enabled ? 'zero' : 'edge');
    assert.equal(a.run('"customAxisPositions" in createSnapshot().chart'), false);
  }
});

test('copied PNG centers the grid without moving the on-screen plot', async () => {
  const a = boot();
  await a.run('startupReady');
  a.setting('xTitle', 'Time');
  for (const size of [100, 160]) {
    a.setting('axisFontSize', String(size));
    const width = a.run('(() => { const v = chartViewport(), { margin } = calculateChartLayout(v, appState.chart); return v.cssWidth + margin.left - margin.right; })()');
    for (const theme of ['light', 'dark']) {
      a.exportCommands.length = 0;
      await a.run('createChartImage("' + theme + '")');
      const title = a.exportCommands.find(c => c[0] === 'fillText' && c[1] === 'Time');
      assert(Math.abs(title[2] - width / 2) < 1e-8);
      assert(a.run('currentTraceGeometry.margin.left > currentTraceGeometry.margin.right'));
    }
  }
});

test('chart copying exports PNG with the current trace and reports failed image creation', async () => {
  const a = boot();
  a.input(0, 'x', '0'); a.input(0, 'y', '1');
  a.input(1, 'x', '1'); a.input(1, 'y', '3');
  a.setting('fitType', 'linear');
  a.run(`appState.trace = {enabled:true,x:1};

    navigator.clipboard.write = async items => { globalThis.png = items[0].data['image/png']; };`);
  a.exportCommands.length = 0;
  await a.run('copyChartToClipboard()');
  assert.equal(a.run('png.type'), 'image/png');
  assert(a.exportCommands.some(c => c[0] === 'arc' && c[3] === 3.5));
  assert.equal(a.elements.chartCopyStatus.textContent, 'Kopioitu!');
  a.run('const originalCreate=document.createElement; document.createElement=tag=>{const e=originalCreate(tag); if(tag==="canvas") e.toBlob=cb=>cb(null); return e;}');
  await a.run('copyChartToClipboard()');
  assert.equal(a.elements.chartCopyStatus.textContent, 'Kopiointi epäonnistui');
  a.setting('xTitle', 'Aika'); // A previous success timer must not erase the new error.
  assert.equal(a.elements.chartCopyStatus.textContent, 'Kopiointi epäonnistui');
});

test('snapshot conversion is pure, rejects invalid state and does not allocate live IDs', () => {
  const a = boot();
  a.input(0, 'x', '0'); a.input(0, 'y', '3');
  a.elements.addSeriesBtn.emit('click');
  a.run('globalThis.saved = createSnapshot(); globalThis.originalState=JSON.stringify(appState); globalThis.ids=JSON.stringify([nextRowId,nextSeriesId]); document.getElementById=()=>{throw Error("Unexpected DOM access")};');
  assert.equal(a.run('JSON.stringify(createSnapshot(stateFromSnapshot(saved)))'), a.run('JSON.stringify(saved)'));
  assert.equal(a.run('JSON.stringify(appState)'), a.run('originalState'));
  assert.equal(a.run('JSON.stringify([nextRowId,nextSeriesId])'), a.run('ids'));
  assert.throws(() => a.run('stateFromSnapshot({...saved,active:99})'));
  assert.equal(a.run('JSON.stringify(appState)'), a.run('originalState'));
});

test('axis edit policy is independent of the DOM and leaves the previous state untouched', () => {
  const a = boot();
  a.run('globalThis.axisBefore = Object.freeze({min:0,max:100,step:7}); document.getElementById = () => { throw Error("Unexpected DOM access"); }');
  const result = a.run('evaluateAxisEdit(axisBefore, "step", "1", "x", true)');
  assert.equal(result.axis.step, 7);
  assert.equal(result.stepInput, null);
  assert.equal(result.stepError, 'Virhe: x-akselin askel on liian pieni.');
  assert.equal(a.run('axisBefore.step'), 7);
  const empty = a.run('evaluateAxisEdit(axisBefore, "max", "", "x", true)');
  assert.equal(empty.axis.max, 100);
  assert.equal(empty.rangeError, '');
});

test('drawing and trace reuse fits while data, fit settings and ignored rows invalidate them', () => {
  const a = boot();
  a.input(0, 'x', '0'); a.input(0, 'y', '1');
  a.input(1, 'x', '1'); a.input(1, 'y', '3');
  a.setting('fitType', 'linear');
  a.run('globalThis.fitCalls=0; globalThis.originalFit=calculateFit; calculateFit=(...args)=>{ fitCalls++; return originalFit(...args); }');
  const before = a.run('JSON.stringify(appState)');
  a.run('draw(); draw()');
  assert.equal(a.run('JSON.stringify(appState)'), before);
  a.elements.traceBtn.emit('click');
  a.elements.chart.emit('click', {clientX:250,clientY:250});
  a.setting('showGrid', false); a.setting('showFitEquation', true);
  assert.equal(a.run('fitCalls'), 0);
  a.input(1, 'y', '4');
  assert.equal(a.run('fitCalls'), 1);
  a.setting('fitType', 'proportional');
  assert.equal(a.run('fitCalls'), 2);
  const ignored = a.elements.dataBody.children[0].querySelector('.ignore-toggle');
  ignored.checked = true; ignored.emit('change');
  assert.equal(a.run('fitCalls'), 3);
  a.run('activeSeries().rows[1].yText="5"; draw()');
  assert.equal(a.run('fitCalls'), 4);
});

test('tabular paste fills both columns from the selected row, extends rows and preserves other series', () => {
  const a = boot();
  a.input(0, 'x', '99'); a.input(0, 'y', '88');
  a.elements.addSeriesBtn.emit('click');
  let prevented = false;
  a.cell(4, 'x').emit('paste', {
    clipboardData: {getData: () => '0\t2,5\r\n1\t5\r\n2\t10\r\n'},
    preventDefault() { prevented = true; }
  });
  assert(prevented);
  assert.equal(a.run('activeSeries().rows.length'), 7);
  assert.equal(a.cell(4, 'x').value, '0');
  assert.equal(a.cell(4, 'y').value, '2,5');
  assert.equal(a.cell(6, 'y').value, '10');
  assert.equal(a.elements.initialValue.value, '2,5');
  assert.equal(a.run('appState.series[0].rows[0].xText'), '99');
  a.cell(4, 'y').emit('paste', {clipboardData:{getData:()=> '3\n6\n'}});
  assert.equal(a.cell(4, 'x').value, '0');
  assert.equal(a.cell(4, 'y').value, '3');
  assert.equal(a.cell(5, 'y').value, '6');
  const before = a.run('JSON.stringify(activeSeries().rows)');
  a.cell(0, 'y').emit('paste', {clipboardData:{getData:()=> '1\t2\n'}});
  assert.equal(a.run('JSON.stringify(activeSeries().rows)'), before);
  assert(a.elements.tableCopyStatus.textContent.includes('mahtuvat'));
  let singlePrevented = false;
  a.cell(0, 'x').emit('paste', {clipboardData:{getData:()=> '12,5'}, preventDefault(){singlePrevented=true;}});
  assert.equal(singlePrevented, false);
});

test('failed fits report a reason and exponential forms describe the same curve', () => {
  const a = boot();
  for (const type of ['linear', 'proportional', 'quadratic', 'quadraticGeneral', 'cubic', 'exponentialE', 'exponentialQ', 'sqrt', 'inverse']) {
    const result = a.run(`calculateFit([], {type:'${type}'})`);
    assert.equal(result.evaluate, null);
    assert(result.error.startsWith('Virhe:'));
  }
  for (const type of ['exponentialE', 'exponentialQ']) {
    const result = a.run(`calculateFit([{x:1,y:2},{x:1,y:3}], {type:'${type}'})`);
    assert.equal(result.evaluate, null);
    assert(result.error);
  }
  assert(a.run('calculateFit([{x:-2,y:2},{x:-1,y:3}], {type:"sqrt"}).error'));
  for (const x of [-2, 0, 3]) {
    const delta = a.run(`calculateFit([{x:0,y:2},{x:1,y:4}], {type:'exponentialE'}).evaluate(${x}) - calculateFit([{x:0,y:2},{x:1,y:4}], {type:'exponentialQ'}).evaluate(${x})`);
    assert(Math.abs(delta) < 1e-10);
  }
});

test('inverse curve starts a separate path across zero even when samples miss the pole', () => {
  const a = boot();
  a.commands.length = 0;
  a.run(`{
    const fit = calculateFit([{x:1,y:1}], {type:'inverse'});
    drawFitCurve(ctx, {xMin:-1,xMax:2,yMin:-1000,yMax:1000,sx:x=>x,sy:y=>y}, fit.evaluate, '#000', fit.discontinuities);
  }`);
  const points = a.commands.filter(c => c[0] === 'lineTo' || c[0] === 'moveTo');
  assert(points.some(c => c[0] === 'moveTo' && c[1] > 0));
  for (let i = 1; i < points.length; i++) {
    assert(!(points[i][0] === 'lineTo' && points[i - 1][1] < 0 && points[i][1] > 0));
  }
});

// Small DOM/Canvas adapter for deterministic interaction and drawing checks.
// Browser layout and clipboard application compatibility are not simulated.
function boot(file = 'index.html', href = 'https://example.test/fuzzplot/', language = 'fi') {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  const commands = [], exportCommands = [], exportCanvases = [], elements = {}, timers = new Map();
  let timerId = 0, copied;
  class Element {
    constructor() {
      this.value = ''; this.checked = false; this.style = {setProperty(name, value) { this[name] = value; }}; this.dataset = {};
      this.children = []; this.events = {}; this.textContent = '';
      this.disabled = false;
      const classes = new Set();
      this.classList = {
        add: name => classes.add(name), remove: name => classes.delete(name),
        contains: name => classes.has(name),
        toggle(name, force = !classes.has(name)) {
          if (force) classes.add(name); else classes.delete(name);
          return force;
        }
      };
    }
    set innerHTML(value) {
      this.children = [];
      if (!value) return;
      if (value.includes('x-input')) {
        this.fields = {};
        for (const cls of ['x-input', 'y-input', 'ignore-toggle', 'delete']) {
          const e = new Element(); e.parentElement = this;
          const tag = value.match(new RegExp(`<[^>]*class="[^"]*${cls}[^>]*>`))[0];
          e.value = tag.match(/value="([^"]*)"/)?.[1] || '';
          e.checked = /\bchecked\b/.test(tag);
          for (const attr of tag.matchAll(/(data-i18n[\w-]*)="([^"]*)"/g)) e.setAttribute(attr[1], attr[2]);
          this.fields['.' + cls] = e;
        }
      }
    }
    appendChild(e) { e.parentElement = this; this.children.push(e); }
    insertBefore(e, next) { e.remove(); e.parentElement = this; this.children.splice(this.children.indexOf(next), 0, e); }
    contains(e) { return e === this || this.children.some(child => child.contains(e)); }
    replaceChildren() { this.children = []; }
    remove() { this.parentElement.children = this.parentElement.children.filter(e => e !== this); }
    querySelector(s) { return this.fields[s]; }
    querySelectorAll(s) {
      if (s.includes('[data-i18n')) {
        const descendants = [...this.children, ...Object.values(this.fields || {})];
        return descendants.flatMap(e => [
          ...(Object.keys(e.attributes || {}).some(key => key.startsWith('data-i18n')) ? [e] : []),
          ...e.querySelectorAll(s)
        ]);
      }
      return s === 'tr' ? this.children : [this.fields['.x-input'], this.fields['.y-input']];
    }
    closest() { return this.parentElement; }
    addEventListener(type, cb) { (this.events[type] ||= []).push(cb); }
    emit(type, extra = {}) { for (const cb of this.events[type] || []) cb({type, target: this, preventDefault() {}, ...extra}); }
    setAttribute(name, value) { (this.attributes ||= {})[name] = String(value); }
    getAttribute(name) { return this.attributes?.[name] ?? null; }
    focus() {} select() {} blur() { this.emit('blur'); }
    showModal() { this.open = true; }
    close() { this.open = false; }
    setRangeText(text, start, end) {
      this.value = this.value.slice(0, start) + text + this.value.slice(end);
      this.selectionStart = this.selectionEnd = start + text.length;
    }
    getBoundingClientRect() { return {width: 800, height: 600, left: 0, top: 0, right: 800, bottom: 600}; }
  }
  // The C64 start screen is not in the page: its script adds it.
  const markup = html + fs.readFileSync(path.join(root, 'plotzilla/c64.js'), 'utf8').match(/<section[\s\S]*?<\/section>/)[0];
  for (const m of markup.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)) {
    const e = elements[m[1]] = new Element();
    e.id = m[1];
    e.value = m[0].match(/\bvalue="([^"]*)"/)?.[1] || '';
    for (const attr of m[0].matchAll(/\b(href|src)="([^"]*)"/g)) e.setAttribute(attr[1], attr[2]);
    e.checked = /\bchecked\b/.test(m[0]);
    e.hidden = /\bhidden\b/.test(m[0]);
    e.disabled = /\bdisabled\b/.test(m[0]);
  }
  for (const match of html.matchAll(/<select\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    const options = [...match[2].matchAll(/<option\b([^>]*)>/g)];
    const option = options.find(option => /\bselected\b/.test(option[1])) || options[0];
    elements[match[1]].value = option?.[1].match(/value="([^"]*)"/)?.[1] || '';
  }
  const makeContext = commands => new Proxy({}, {
    get: (target, key) => key in target ? target[key] : (...args) => {
      commands.push([key, ...args]);
      if (key === 'setTransform') target.transform = {a:args[0], b:args[1], c:args[2], d:args[3], e:args[4], f:args[5]};
      if (key === 'getTransform') return target.transform || {a:1,b:0,c:0,d:1,e:0,f:0};
      if (key === 'measureText') return {width: args[0].length * 7};
    },
    set: (target, key, value) => { target[key] = value; commands.push(['set', key, value]); return true; }
  });
  const ctx = makeContext(commands);
  elements.chart.getContext = () => ctx;
  elements.chart.parentElement = new Element();
  const window = new Element(); window.devicePixelRatio = 1;
  window.mediaQueries = {};
  window.matchMedia = query => window.mediaQueries[query] ||= {
    matches: false, listeners: [],
    addEventListener(type, cb) { this.listeners.push(cb); }, removeEventListener() {}
  };
  window.location = new URL(href);
  const sandbox = {
    document: {documentElement: new Element(), body: {insertAdjacentHTML() {}}, getElementById: id => elements[id],
      querySelectorAll: selector => Object.values(elements).flatMap(e => [
        ...(Object.keys(e.attributes || {}).some(key => key.startsWith('data-i18n')) ? [e] : []),
        ...e.querySelectorAll(selector)
      ]), createElement: tag => {
      const element = new Element();
      if (tag === 'canvas') {
        const context = makeContext(exportCommands);
        element.getContext = () => context;
        element.toBlob = (callback, type) => callback(new Blob(['png'], {type}));
        exportCanvases.push(element);
      }
      return element;
    }},
    window, Blob, console, URL, URLSearchParams, TextEncoder, TextDecoder, CompressionStream, DecompressionStream, btoa, atob,
    navigator: {languages: [language], clipboard: {write: async items => { copied = items[0].data; }}},
    ClipboardItem: class { constructor(data) { this.data = data; } },
    setTimeout: cb => { timers.set(++timerId, cb); return timerId; },
    clearTimeout: id => timers.delete(id)
  };
  vm.createContext(sandbox);
  // The same scripts in the same order as on the page.
  for (const [, source] of html.matchAll(/<script [^>]*src="([^"?]+)/g)) {
    vm.runInContext(fs.readFileSync(path.join(root, source), 'utf8'), sandbox, { filename: source });
  }
  const run = code => vm.runInContext(code, sandbox);
  const cell = (row, axis) => elements.dataBody.children[row].querySelector('.' + axis + '-input');
  const input = (row, axis, value) => { const e = cell(row, axis); e.value = value; e.emit('input'); };
  const setting = (id, value) => {
    const e = elements[id];
    if (id === 'showAdvancedSettings') {
      if ((e.getAttribute('aria-expanded') === 'true') !== value) e.emit('click');
      return;
    }
    if (typeof value === 'boolean') e.checked = value; else e.value = String(value);
    e.emit('input'); e.emit('change');
    for (const [id, cb] of [...timers]) { timers.delete(id); cb(); }
  };
  return { elements, commands, exportCommands, exportCanvases, run, input, cell, setting,
    async payload() { await run('copyTableToClipboard()'); return {html: await copied['text/html'].text(), text: await copied['text/plain'].text()}; }
  };
}

async function baseline(file) {
  const a = boot(file), results = {};
  const snapshot = name => {
    a.commands.length = 0; a.run('draw()');
    // Check the title positions directly; the drawing hash alone would not show what moved.
    const xTitle = a.commands.filter(c => c[0] === 'fillText').at(-2);
    const yTitlePosition = a.commands.filter(c => c[0] === 'translate').at(-1);
    assert.equal(xTitle[3], 588);
    assert.equal(yTitlePosition[1], 22);
    results[name] = {
      drawing: createHash('sha256').update(JSON.stringify(a.commands)).digest('hex'),
      equation: a.elements.fitEquation.textContent,
      warning: a.elements.gridStatus.textContent
    };
  };
  snapshot('empty');
  for (let i = 0; i < 5; i++) { a.input(i, 'x', String(i + 1)); a.input(i, 'y', String(2 * (i + 1) + 1)); }
  for (const fit of ['none', 'linear', 'proportional', 'quadratic', 'quadraticGeneral', 'cubic', 'exponentialE', 'exponentialQ', 'sqrt', 'inverse']) {
    a.setting('fitType', fit); snapshot(fit);
  }
  a.setting('fitType', 'quadraticGeneral'); a.setting('throughOrigin', true); snapshot('quadratic-origin');
  a.setting('fitType', 'cubic'); snapshot('cubic-origin');
  a.setting('fitType', 'linear'); a.setting('showFitEquation', true); snapshot('equation');
  const ignore = a.elements.dataBody.children[0].querySelector('.ignore-toggle');
  ignore.checked = true; ignore.emit('change'); snapshot('ignored');
  a.elements.traceBtn.emit('click'); a.elements.chart.emit('click', {clientX: 250, clientY: 250}); snapshot('trace');
  a.setting('showMinorGrid', true); a.setting('xMinorDivisions', 10); snapshot('minor-grid');
  a.setting('xTitle', 'A & B'); a.input(0, 'x', '<3>');
  results.clipboard = await a.payload();
  return results;
}

test('data markers scale with chart dimensions but ignore text size, including ignored points', () => {
  const a = boot();
  let previous = 0;
  for (const height of [300, 600, 900]) {
    for (const font of [70, 100, 160]) {
      a.run(`globalThis.layout=calculateChartLayout({cssWidth:${height * 1.1},cssHeight:${height}}, {...appState.chart,axisFontSize:${font}})`);
      a.commands.length = 0;
      a.run('drawDataPoints(ctx,layout,[{x:1,y:2,ignored:false},{x:2,y:3,ignored:true}])');
      const point = a.commands.find(c => c[0] === 'arc');
      const baseSize = Math.max(10, Math.min(22, height * 0.026));
      assert(Math.abs(point[3] * 2 / baseSize - 0.7) < 1e-12);
      const stroke = a.commands.find(c => c[0] === 'set' && c[1] === 'lineWidth')[2];
      const start = a.commands.find(c => c[0] === 'moveTo');
      const end = a.commands.find(c => c[0] === 'lineTo');
      assert(Math.abs(end[1] - start[1]) + stroke / Math.sqrt(2) < baseSize * 0.8);
      if (font === 100) { assert(point[3] > previous); previous = point[3]; }
    }
  }
});

test('all fits, rendering, trace, grids and clipboard match the recorded behavior', async () => {
  // Recorded rendering and export behavior; update intentionally when visuals change.
  const fixture = path.join(__dirname, 'single-series-baseline.json');
  const actual = await baseline('index.html');
  if (process.env.UPDATE_DRAWING_BASELINE === '1') fs.writeFileSync(fixture, JSON.stringify(actual, null, 2) + '\n');
  const expected = JSON.parse(fs.readFileSync(fixture, 'utf8'));
  // Step correction now updates the input and model; covered separately below.
  delete expected.thinned;
  assert.deepEqual(actual, expected);
});

test('dense steps update both fields and model, and minor grid uses the corrected step', () => {
  const a = boot();
  a.setting('xMax', 100);
  assert.equal(Number(a.elements.xStep.value), 10);
  assert.equal(a.run('appState.chart.xStep'), 10);
  assert.equal(a.elements.gridStatus.textContent, '');
  a.setting('yMax', 200);
  assert.equal(Number(a.elements.yStep.value), 20);
  assert.equal(a.run('appState.chart.yStep'), 20);
  a.setting('showMinorGrid', true);
  a.setting('xMinorDivisions', 10);
  const values = a.run('axisTicks(appState.chart.xMax, appState.chart.xStep / appState.chart.xMinorDivisions, 1000).values');
  assert.equal(values.filter(x => x > 0 && x < 10).length, 9);
  a.setting('xStep', 10);
  assert.equal(a.run('appState.chart.xStep'), 10);
  assert.equal(a.elements.gridStatus.textContent, '');
});

test('a maximum at or below the current step chooses a rounded tenth; larger maxima preserve valid steps', async () => {
  for (const axis of ['x', 'y']) {
    const a = boot();
    a.setting(`${axis}Max`, 80);
    assert.equal(a.run(`appState.chart.${axis}Step`), 10);
    a.setting(`${axis}Step`, 7);
    a.elements[`${axis}Max`].emit('blur');
    await a.run('createShareURL()');
    assert.equal(a.run(`appState.chart.${axis}Step`), 7);
    a.setting(`${axis}Max`, 120);
    assert.equal(a.run(`appState.chart.${axis}Step`), 7);
    assert.equal(Number(a.elements[`${axis}Step`].value), 7);
    assert.equal(a.elements.gridStatus.textContent, '');
    a.setting(`${axis}Max`, 4);
    assert.equal(a.run(`appState.chart.${axis}Step`), 0.5);
    assert.equal(a.elements[`${axis}Step`].value, '0,5');
    assert.equal(a.elements.gridStatus.textContent, '');
    a.setting(`${axis}Max`, 0.5);
    assert.equal(a.run(`appState.chart.${axis}Step`), 0.05);
    assert.equal(a.elements[`${axis}Step`].value, '0,05');
    assert.equal(a.elements.gridStatus.textContent, '');
    a.setting(`${axis}Max`, 0.4);
    assert.equal(a.run(`appState.chart.${axis}Step`), 0.05);
    a.setting(`${axis}Step`, 0.07);
    await a.run('createShareURL()');
    assert.equal(a.run(`appState.chart.${axis}Step`), 0.07);
    a.setting(`${axis}Max`, 120);
    a.setting(`${axis}Step`, 7);
    a.setting(`${axis}Min`, 100);
    a.setting(`${axis}Max`, 104);
    assert.equal(a.run(`appState.chart.${axis}Step`), 0.5);
  }
});

test('automatic steps round upward to 1, 2 or 5 while valid manual steps stay unchanged', () => {
  for (const axis of ['x', 'y']) {
    const a = boot();
    a.setting(`${axis}Max`, 80);
    assert.equal(a.run(`appState.chart.${axis}Step`), 10);
    assert.equal(Number(a.elements[`${axis}Step`].value), 10);
    assert.equal(a.elements.gridStatus.textContent, '');
    a.setting(`${axis}Step`, 4);
    a.setting(`${axis}Max`, 80);
    assert.equal(a.run(`appState.chart.${axis}Step`), 4);
    a.setting(`${axis}Min`, 0);
    assert.equal(a.run(`appState.chart.${axis}Step`), 4);
    a.setting(`${axis}Min`, -1);
    assert.equal(a.run(`appState.chart.${axis}Step`), 10);
    a.setting(`${axis}Step`, 3);
    assert.equal(a.run(`appState.chart.${axis}Step`), 10);
    assert.equal(a.elements[`${axis}Step`].value, '3');
    assert(a.elements.gridStatus.textContent.startsWith('Virhe:'));
  }
  const a = boot();
  for (const axis of ['x', 'y']) {
    a.setting(`${axis}Max`, 0.1);
    a.setting(`${axis}Step`, 0.01);
    a.setting(`${axis}Max`, 10);
    assert.equal(a.run(`appState.chart.${axis}Step`), 1);
    assert.equal(Number(a.elements[`${axis}Step`].value), 1);
    assert.equal(a.elements.gridStatus.textContent, '');
    a.setting(`${axis}Step`, 0.5);
    assert.equal(a.run(`appState.chart.${axis}Step`), 0.5);
  }
  for (const [span, expected] of [[10, 1], [80, 10], [120, 20], [800, 100], [0.8, 0.1], [0.4, 0.05], [4, 0.5], [20, 2]]) {
    assert.equal(a.run(`niceAxisStep(${span})`), expected);
  }
  a.setting('xMax', 0.2); a.setting('xStep', 0.01); a.setting('xMax', 0.8);
  assert.equal(a.run('appState.chart.xStep'), 0.1);
  assert.equal(a.elements.xStep.value, '0,1');
  for (const span of [Number.MIN_VALUE, 1e-320, 1e-300, Number.MAX_VALUE]) {
    const step = a.run(`niceAxisStep(${span})`);
    assert(Number.isFinite(step) && step > 0 && span / step <= 20);
  }
});

test('oversized manual steps retain the chart value, keep the draft and reject sharing until corrected', async () => {
  for (const axis of ['x', 'y']) {
    const a = boot();
    a.setting(`${axis}Max`, 10);
    a.setting(`${axis}Step`, 2);
    a.setting(`${axis}Step`, 11);
    assert.equal(a.run(`appState.chart.${axis}Step`), 2);
    assert.equal(a.elements[`${axis}Step`].value, '11');
    assert.equal(a.elements.gridStatus.textContent, `Virhe: ${axis}-akselin askel ei voi olla suurempi kuin maksimi.`);
    a.elements[`${axis}Step`].emit('blur');
    a.elements[`${axis}Step`].emit('keydown', {key:'Enter'});
    assert.equal(a.run(`appState.chart.${axis}Step`), 2);
    assert.equal(a.elements[`${axis}Step`].value, '11');
    await assert.rejects(a.run('createShareURL()'), /akselikentän/);
    a.setting(`${axis}Step`, 10);
    assert.equal(a.run(`appState.chart.${axis}Step`), 10);
    assert.equal(a.elements.gridStatus.textContent, '');
    a.setting(`${axis}Min`, -10); a.setting(`${axis}Max`, -2);
    a.setting(`${axis}Step`, 2);
    assert.equal(a.elements.gridStatus.textContent, '');
    a.setting(`${axis}Step`, 9);
    assert.equal(a.run(`appState.chart.${axis}Step`), 2);
    assert(a.elements.gridStatus.textContent.includes('akseliväli'));
  }
});

test('undersized manual steps preserve the exact previous chart step without replacing the input', () => {
  for (const axis of ['x', 'y']) {
    const a = boot();
    a.setting(`${axis}Max`, 100);
    a.setting(`${axis}Step`, 7);
    assert.equal(a.run(`appState.chart.${axis}Step`), 7);
    a.setting(`${axis}Step`, 1);
    assert.equal(a.run(`appState.chart.${axis}Step`), 7);
    assert.equal(a.elements[`${axis}Step`].value, '1');
    assert.equal(a.elements.gridStatus.textContent, `Virhe: ${axis}-akselin askel on liian pieni.`);
    a.elements[`${axis}Step`].emit('blur');
    a.elements[`${axis}Step`].emit('keydown', {key:'Enter'});
    assert.equal(a.run(`appState.chart.${axis}Step`), 7);
    assert.equal(a.elements[`${axis}Step`].value, '1');
    a.setting(`${axis}Step`, 7);
    assert.equal(a.run(`appState.chart.${axis}Step`), 7);
    assert.equal(a.elements.gridStatus.textContent, '');
  }
});

test('manual undersized steps are rejected on change, debounce and Enter without losing the error on blur', () => {
  for (const axis of ['x', 'y']) {
    const a = boot();
    a.setting(`${axis}Max`, 100);
    const previous = a.run(`appState.chart.${axis}Step`);
    a.setting(`${axis}Step`, 0.1);
    assert.equal(a.run(`appState.chart.${axis}Step`), previous);
    assert.equal(Number(a.elements[`${axis}Step`].value), 0.1);
    assert(a.elements.gridStatus.textContent.startsWith('Virhe:'));
    a.elements[`${axis}Step`].emit('blur');
    a.run('draw()');
    assert.equal(Number(a.elements[`${axis}Step`].value), 0.1);
    assert(a.elements.gridStatus.textContent.startsWith('Virhe:'));
    a.setting(`${axis}Step`, 10);
    assert.equal(a.elements.gridStatus.textContent, '');
    a.elements[`${axis}Step`].value = '0.01';
    a.elements[`${axis}Step`].emit('input');
    a.elements[`${axis}Step`].emit('keydown', {key: 'Enter'});
    assert.equal(a.run(`appState.chart.${axis}Step`), 10);
    assert.equal(Number(a.elements[`${axis}Step`].value), 0.01);
    assert(a.elements.gridStatus.textContent.startsWith('Virhe:'));
    for (const value of ['', '0', '-1']) {
      a.setting(`${axis}Step`, value);
      a.elements[`${axis}Step`].emit('blur');
      assert.equal(a.elements[`${axis}Step`].value, value);
      assert.equal(a.run(`appState.chart.${axis}Step`), 10);
    }
    a.setting(`${axis}Max`, 1000);
    assert(Number(a.elements[`${axis}Step`].value) >= 50);
    assert.equal(a.elements.gridStatus.textContent, '');
  }
});

test('raw row text survives rerender; deletion, ignore, clear and arrow navigation update the model', () => {
  const a = boot();
  a.input(0, 'x', '1,'); a.input(0, 'y', '');
  a.input(1, 'x', '2,5'); a.input(1, 'y', '6');
  const id = a.run('activeSeries().rows[0].id');
  a.run('renderDataTable(activeSeries())');
  assert.equal(a.cell(0, 'x').value, '1,');
  assert.equal(a.run('activeSeries().rows[0].id'), id);
  assert.equal(a.run('hasEnteredData()'), true);
  a.cell(5, 'y').emit('keydown', {key: 'ArrowDown'});
  assert.equal(a.run('activeSeries().rows.length'), 7);
  const ignored = a.elements.dataBody.children[1].querySelector('.ignore-toggle');
  ignored.checked = true; ignored.emit('change');
  assert.equal(a.run('activeSeries().rows[1].ignored'), true);
  a.elements.dataBody.children[1].querySelector('.delete').emit('click');
  assert.equal(a.run('activeSeries().rows.length'), 6);
  a.run('window.confirm = () => true');
  a.elements.clearBtn.emit('click');
  assert.equal(a.run('activeSeries().rows.length'), 6);
  assert.equal(a.run('hasEnteredData()'), false);
});

test('add row inserts below the cell being edited, otherwise at the end', () => {
  const a = boot();
  for (let i = 0; i < 6; i++) a.input(i, 'x', String(i));
  const xs = () => JSON.parse(a.run('JSON.stringify(activeSeries().rows.map(r => r.xText))'));
  const shown = () => a.elements.dataBody.children.map((_, i) => a.cell(i, 'x').value);
  const press = cell => {
    cell?.classList.add('data-input');
    a.run('document').activeElement = cell;
    a.elements.addRow.emit('pointerdown'); a.elements.addRow.emit('click');
  };
  press(a.cell(1, 'y'));
  assert.deepEqual(xs(), ['0', '1', '', '2', '3', '4', '5']);
  assert.deepEqual(shown(), xs());
  a.input(2, 'x', '1,5');
  assert.deepEqual(xs(), ['0', '1', '1,5', '2', '3', '4', '5']);
  press(a.cell(6, 'x'));
  assert.deepEqual(xs().slice(5), ['4', '5', '']);
  press(null);
  assert.deepEqual(xs().slice(5), ['4', '5', '', '']);
});

test('calculations and export work from state without reading the DOM', () => {
  const a = boot();
  a.run(`activeSeries().rows = [createDataRow('1', '3'), createDataRow('2', '5'), createDataRow('', '7')];
    activeSeries().fit.type = 'linear';
    document.getElementById = () => { throw new Error('Unexpected DOM read'); };`);
  assert(Math.abs(a.run('calculateFit(parseSeriesRows(activeSeries().rows), activeSeries().fit).evaluate(3)') - 7) < 1e-10);
  assert(a.run('buildTableClipboard(activeSeries(), appState.chart).plainText').includes('1\t3\r\n2\t5\r\n\t7'));
  assert.equal(a.run('hasEnteredData()'), true);
  a.run(`renderChart(ctx, {cssWidth: 660, cssHeight: 600}, appState.chart,
    appState.series.map(prepareSeries), appState.activeSeriesId, appState.trace)`);
});

test('axis settings remain manual, valid values persist after empty edits', () => {
  const a = boot();
  a.setting('xMax', 25); a.setting('xMax', ''); a.elements.xMax.emit('blur');
  assert.equal(a.elements.xMax.value, '');
  assert.equal(a.elements.gridStatus.textContent, '');
  assert.equal(a.run('appState.chart.xMax'), 25);
  a.input(0, 'x', '1000'); a.input(0, 'y', '1000');
  assert.equal(a.run('appState.chart.xMax'), 25);
  a.setting('xMinorDivisions', 100);
  assert.equal(a.run('appState.chart.xMinorDivisions'), 10);
});

test('clearing either maximum removes its error immediately and preserves the chart through blur and Enter', () => {
  for (const axis of ['x', 'y']) {
    const a = boot();
    a.setting(`${axis}Max`, 80);
    const step = a.run(`appState.chart.${axis}Step`);
    a.setting(`${axis}Max`, 0);
    assert(a.elements.gridStatus.textContent.startsWith('Virhe:'));
    const field = a.elements[`${axis}Max`];
    field.value = ''; field.emit('input');
    assert.equal(a.elements.gridStatus.textContent, '');
    field.emit('change'); field.emit('blur'); field.emit('keydown', {key:'Enter'});
    a.run('draw()');
    assert.equal(field.value, '');
    assert.equal(a.run(`appState.chart.${axis}Max`), 80);
    assert.equal(a.run(`appState.chart.${axis}Step`), step);
    assert.equal(a.elements.gridStatus.textContent, '');
    a.setting(`${axis}Max`, -1);
    assert(a.elements.gridStatus.textContent.startsWith('Virhe:'));
    a.setting(`${axis}Max`, 40);
    assert.equal(a.run(`appState.chart.${axis}Max`), 40);
    assert.equal(a.elements.gridStatus.textContent, '');
  }
});

test('fit failures, omitted rows and clipboard fallback preserve their behavior', async () => {
  const a = boot();
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.input(1, 'x', '1'); a.input(1, 'y', '3');
  a.setting('fitType', 'linear');
  assert(a.elements.fitEquation.textContent.startsWith('Virhe:'));
  a.input(0, 'x', '0'); a.setting('fitType', 'inverse');
  assert(a.elements.fitEquation.textContent.includes('x = 0'));
  a.input(2, 'x', 'invalid'); a.input(2, 'y', '4');
  a.input(3, 'x', '-1'); a.input(3, 'y', '5');
  assert.equal(a.run('parseSeriesRows(activeSeries().rows).length'), 3);
  a.run(`navigator.clipboard.write = async () => { throw new Error('No HTML support'); };
    navigator.clipboard.writeText = async text => { globalThis.fallbackText = text; };
    console = { error() {} };`);
  await a.run('copyTableToClipboard()');
  assert.equal(a.run('fallbackText'), a.run('buildTableClipboard(activeSeries(), appState.chart).plainText'));
  a.run(`navigator.clipboard.writeText = async () => { throw new Error('No clipboard'); };`);
  await a.run('copyTableToClipboard()');
  assert.equal(a.elements.tableCopyStatus.textContent, 'Kopiointi epäonnistui');
});

test('adding and switching series preserves raw rows, ignored points and independent fit options', () => {
  const a = boot();
  a.input(0, 'x', '1,'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'quadraticGeneral');
  a.setting('throughOrigin', true); a.setting('showFitEquation', true);
  const ignore = a.elements.dataBody.children[0].querySelector('.ignore-toggle');
  ignore.checked = true; ignore.emit('change');
  a.setting('xMax', 25);
  a.elements.addSeriesBtn.emit('click');
  assert.equal(a.run('appState.series.length'), 2);
  assert.equal(a.run('activeSeries().rows.length'), 6);
  assert.equal(a.elements.fitType.value, 'none');
  assert.equal(a.elements.showFitEquation.checked, false);
  assert.equal(a.run('appState.chart.xMax'), 25);
  a.input(0, 'x', '1'); a.input(0, 'y', '3');
  a.input(1, 'x', '2'); a.input(1, 'y', '5');
  a.setting('fitType', 'linear');
  a.elements.seriesName.value = 'Mittaus B'; a.elements.seriesName.emit('input');
  a.elements.seriesColor.value = '#ff0000'; a.elements.seriesColor.emit('input');
  a.elements.seriesTabs.children[0].emit('click');
  assert.equal(a.cell(0, 'x').value, '1,');
  assert.equal(a.elements.dataBody.children[0].querySelector('.ignore-toggle').checked, true);
  assert.equal(a.elements.fitType.value, 'quadraticGeneral');
  assert.equal(a.elements.throughOrigin.checked, true);
  assert.equal(a.elements.showFitEquation.checked, true);
  a.elements.seriesTabs.children[1].emit('click');
  assert.equal(a.elements.seriesName.value, 'Mittaus B');
  assert.equal(a.elements.seriesColor.value, '#ff0000');
  assert.equal(a.elements.fitType.value, 'linear');
  assert(Math.abs(a.run('prepareSeries(activeSeries()).fit.evaluate(3)') - 7) < 1e-10);
});

test('series controls appear only after adding a second series; add series follows add row', () => {
  const a = boot();
  for (const id of ['seriesTabs', 'seriesProperties', 'seriesFitContext']) assert.equal(a.elements[id].hidden, true);
  assert.equal(a.elements.clearBtn.textContent, 'Tyhjennä');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const dataPanel = html.match(/<section class="panel data-panel">([\s\S]*?)<\/section>/)[1];
  assert(dataPanel.indexOf('id="fitType"') > dataPanel.indexOf('id="addRow"'));
  // Only the rows scroll: the button and the settings stay in view below a long table.
  const rows = dataPanel.match(/<div class="table-rows">([\s\S]*?)<\/div>/)[1];
  assert(rows.includes('id="dataBody"') && !rows.includes('id="addRow"') && !rows.includes('id="fitType"'));
  assert(dataPanel.indexOf('class="series-divider"') > dataPanel.indexOf('id="showFitEquation"'));
  assert(dataPanel.indexOf('id="addSeriesBtn"') > dataPanel.indexOf('class="series-divider"'));
  a.elements.addSeriesBtn.emit('click');
  for (const id of ['seriesTabs', 'seriesFitContext']) assert.equal(a.elements[id].hidden, false);
  // The chosen tab opens and closes the name, color and visibility of the series.
  const tab = i => a.elements.seriesTabs.children[i];
  const open = () => [!a.elements.seriesProperties.hidden, tab(0).getAttribute('aria-expanded'), tab(1).getAttribute('aria-expanded')];
  assert.deepEqual(open(), [false, null, 'false']);
  tab(1).emit('click');
  assert.deepEqual(open(), [true, null, 'true']);
  tab(0).emit('click');
  assert.equal(a.run('appState.activeSeriesId'), 'series-1');
  assert.deepEqual(open(), [true, 'true', null]);
  tab(0).emit('click');
  assert.deepEqual(open(), [false, 'false', null]);
  assert.equal(tab(1).children[0].style.backgroundColor, a.run('appState.series[1].color'));
  assert.equal(a.elements.clearBtn.textContent, 'Tyhjennä sarja');
});

test('fit settings belong to the data panel; shared chart settings stay in controls', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const controls = html.match(/<section class="panel controls"[^>]*>([\s\S]*?)<\/section>/)[1];
  const data = html.match(/<section class="panel data-panel">([\s\S]*?)<\/section>/)[1];
  for (const id of ['fitType', 'throughOrigin', 'fitEquation', 'showFitEquation']) {
    assert(data.includes(`id="${id}"`));
    assert(!controls.includes(`id="${id}"`));
    assert.equal(html.split(`id="${id}"`).length, 2);
  }
  for (const id of ['axisFontSize', 'showGrid', 'showMinorGrid', 'gridStatus']) assert(controls.includes(`id="${id}"`));
});

test('both series draw with distinct colors; trace, clear and table copy use the active series', async () => {
  const a = boot();
  a.input(0, 'x', '1'); a.input(0, 'y', '2'); a.setting('fitType', 'proportional');
  a.elements.addSeriesBtn.emit('click');
  a.input(0, 'x', '1'); a.input(0, 'y', '3'); a.setting('fitType', 'proportional');
  a.setting('showFitEquation', true);
  a.commands.length = 0; a.run('draw()');
  for (const color of ['#2563eb', '#ff0000']) {
    assert(a.commands.some(c => c[0] === 'set' && c[1] === 'strokeStyle' && c[2] === color));
    assert(a.commands.some(c => c[0] === 'set' && c[1] === 'fillStyle' && c[2] === color));
  }
  assert(a.commands.some(c => c[0] === 'fillText' && c[1].startsWith('Datasarja 2: y =')));
  assert.equal(a.run('currentTraceGeometry.fitFn(2)'), 6);
  assert((await a.payload()).text.endsWith('1\t3'));
  a.run('window.confirm = () => true');
  a.elements.clearBtn.emit('click');
  assert.equal(a.run('activeSeries().rows.every(row => row.xText === "")'), true);
  assert.equal(a.run('hasEnteredData()'), true);
  a.elements.seriesTabs.children[0].emit('click');
  assert.equal(a.cell(0, 'y').value, '2');
  assert.equal(a.run('currentTraceGeometry.fitFn(2)'), 4);
  a.elements.seriesTabs.children[1].emit('click');
  assert.equal(a.run('currentTraceGeometry.fitFn'), null);
});

test('remove deletes only the selected series and restores the simple single-series view', () => {
  const a = boot();
  a.run('window.confirm = () => true');
  assert.equal(a.elements.removeSeriesBtn.hidden, true);
  a.input(0, 'x', '1'); a.input(0, 'y', '2'); a.setting('fitType', 'proportional');
  a.elements.addSeriesBtn.emit('click');
  assert.equal(a.elements.removeSeriesBtn.hidden, false);
  a.input(0, 'x', '1'); a.input(0, 'y', '3');
  a.elements.addSeriesBtn.emit('click');
  a.run('selectSeries("series-2")');
  a.elements.removeSeriesBtn.emit('click');
  assert.equal(a.run('appState.series.length'), 2);
  assert.equal(a.run('appState.series.some(s => s.id === "series-2")'), false);
  assert.equal(a.run('appState.activeSeriesId'), 'series-3');
  a.elements.removeSeriesBtn.emit('click');
  assert.equal(a.run('appState.activeSeriesId'), 'series-1');
  assert.equal(a.cell(0, 'y').value, '2');
  assert.equal(a.elements.fitType.value, 'proportional');
  assert.equal(a.elements.seriesTabs.hidden, true);
  assert.equal(a.elements.removeSeriesBtn.hidden, true);
  a.run('removeSeries()');
  assert.equal(a.run('appState.series.length'), 1);
});

test('deleting entered or incomplete data requires confirmation; empty series do not', () => {
  const a = boot();
  a.run('globalThis.prompts = []; window.confirm = message => { prompts.push(message); return false; }');
  a.elements.addSeriesBtn.emit('click');
  a.input(0, 'x', '1,');
  a.elements.removeSeriesBtn.emit('click');
  assert.equal(a.run('appState.series.length'), 2);
  assert.equal(a.cell(0, 'x').value, '1,');
  assert(a.run('prompts[0]').includes('Datasarja 2'));
  a.run('window.confirm = () => true');
  a.elements.removeSeriesBtn.emit('click');
  assert.equal(a.run('appState.series.length'), 1);
  a.elements.addSeriesBtn.emit('click');
  a.run('window.confirm = () => { throw new Error("Unexpected confirmation for empty series"); }');
  a.elements.removeSeriesBtn.emit('click');
  assert.equal(a.run('appState.series.length'), 1);
});

test('new series reuse a deleted display number and its color with a fresh internal ID', () => {
  const a = boot();
  a.elements.addSeriesBtn.emit('click');
  const removedId = a.run('activeSeries().id');
  a.elements.removeSeriesBtn.emit('click');
  a.elements.addSeriesBtn.emit('click');
  assert.equal(a.elements.seriesName.value, 'Datasarja 2');
  assert.equal(a.elements.seriesColor.value, '#ff0000');
  assert.notEqual(a.run('activeSeries().id'), removedId);
  a.elements.addSeriesBtn.emit('click');
  assert.equal(a.elements.seriesName.value, 'Datasarja 3');
  a.run('selectSeries(appState.series[1].id)');
  a.elements.removeSeriesBtn.emit('click');
  a.elements.addSeriesBtn.emit('click');
  assert.equal(a.elements.seriesName.value, 'Datasarja 2');
  assert.equal(a.run('new Set(appState.series.map(s => s.number)).size'), 3);
});

test('fixed exponential fits honor y(0), growth, decay and ignored observations in both forms', () => {
  const a = boot();
  for (const type of ['exponentialE', 'exponentialQ']) {
    for (const rate of [0.4, -0.4, 0]) {
      const result = a.run(`calculateFit([
        {x:0,y:99}, {x:1,y:2.5*Math.exp(${rate})},
        {x:2,y:2.5*Math.exp(2*${rate})}, {x:3,y:999,ignored:true}
      ], {type:'${type}', fixInitialValue:true, initialValue:'2,5'})`);
      assert.equal(result.error, null);
      assert.equal(result.evaluate(0), 2.5);
      assert(Math.abs(result.evaluate(3) - 2.5*Math.exp(3*rate)) < 1e-10);
    }
    for (const initialValue of ['', '0', '-1', 'invalid', 'Infinity']) {
      const result = a.run(`calculateFit([{x:1,y:2}], {type:'${type}',fixInitialValue:true,initialValue:${JSON.stringify(initialValue)}})`);
      assert.equal(result.evaluate, null);
      assert(result.error.startsWith('Virhe:'));
    }
    assert(a.run(`calculateFit([{x:0,y:2}], {type:'${type}',fixInitialValue:true,initialValue:'2'}).error`));
    assert.equal(a.run(`calculateFit([{x:1,y:4}], {type:'${type}',fixInitialValue:true,initialValue:'2'}).evaluate(0)`), 2);
  }
});

test('initial-value controls are exponential-only and retain per-series input and toggle state', () => {
  const a = boot();
  assert.equal(a.elements.exponentialConstraintField.style.display, 'none');
  a.setting('fitType', 'exponentialE');
  assert.equal(a.elements.exponentialConstraintField.style.display, 'block');
  a.setting('fixInitialValue', true);
  assert.equal(a.elements.initialValue.disabled, false);
  a.setting('initialValue', '2,5');
  a.elements.addSeriesBtn.emit('click');
  assert.equal(a.elements.initialValue.value, '1');
  assert.equal(a.elements.fixInitialValue.checked, false);
  a.setting('fitType', 'exponentialQ');
  a.elements.seriesTabs.children[0].emit('click');
  assert.equal(a.elements.initialValue.value, '2,5');
  assert.equal(a.elements.fixInitialValue.checked, true);
  a.setting('fitType', 'linear');
  assert.equal(a.elements.exponentialConstraintField.style.display, 'none');
  a.setting('fitType', 'exponentialE');
  a.setting('initialValue', '');
  assert(a.elements.fitEquation.textContent.includes('alkuarvon'));
  a.setting('fixInitialValue', false);
  assert.equal(a.elements.initialValue.disabled, true);
  assert(a.elements.fitEquation.textContent.includes('eksponentiaalinen sovitus'));
});

test('initial value follows the first numeric x=0 row until manually edited, independently per series', () => {
  const a = boot();
  a.input(0, 'x', ''); a.input(0, 'y', '99');
  a.input(1, 'x', '0'); a.input(1, 'y', 'invalid');
  a.input(2, 'x', '0,0'); a.input(2, 'y', '2,5');
  a.input(3, 'x', '0'); a.input(3, 'y', '8');
  a.setting('fitType', 'exponentialE'); a.setting('fixInitialValue', true);
  assert.equal(a.elements.initialValue.value, '2,5');
  a.input(1, 'y', '4');
  assert.equal(a.elements.initialValue.value, '4');
  a.elements.dataBody.children[1].querySelector('.delete').emit('click');
  assert.equal(a.elements.initialValue.value, '2,5');
  a.setting('initialValue', '7');
  a.input(1, 'y', '6');
  assert.equal(a.elements.initialValue.value, '7');
  a.elements.addSeriesBtn.emit('click');
  assert.equal(a.elements.initialValue.value, '1');
  a.input(0, 'x', '0'); a.input(0, 'y', '3');
  assert.equal(a.elements.initialValue.value, '3');
  a.elements.seriesTabs.children[0].emit('click');
  assert.equal(a.elements.initialValue.value, '7');
});

test('symbol pickers insert at the cursor, replace selection and update headers and clipboard', async () => {
  const a = boot();
  a.setting('xTitle', 'Pinta-ala (m)');
  a.elements.xTitle.selectionStart = a.elements.xTitle.selectionEnd = 12;
  a.elements.xTitleSymbolsBtn.emit('click');
  assert.equal(a.elements.axisDialog.open, true);
  a.elements.axisSymbols.children.find(b => b.textContent === '²').emit('click');
  assert.equal(a.elements.axisDialog.open, false);
  assert.equal(a.elements.xTitle.value, 'Pinta-ala (m²)');
  assert.equal(a.elements.tableXHeader.textContent, 'Pinta-ala (m²)');
  assert.equal(a.elements.axisFields.hidden, true);
  a.setting('yTitle', 'Lämpötila (K)');
  a.elements.yTitle.selectionStart = 11; a.elements.yTitle.selectionEnd = 12;
  a.elements.yTitleSymbolsBtn.emit('click');
  a.elements.axisSymbols.children.find(b => b.textContent === '°C').emit('click');
  assert.equal(a.elements.yTitle.value, 'Lämpötila (°C)');
  assert((await a.payload()).text.startsWith('Pinta-ala (m²)\tLämpötila (°C)'));
  a.elements.yTitleSymbolsBtn.emit('click');
  a.elements.axisClose.emit('click');
  assert.equal(a.elements.axisDialog.open, false);
});

test('table title edits preview symbols, roll back on cancellation and persist on Enter', async () => {
  const a = boot();
  const e = a.elements;
  a.setting('xTitle', 'Time');
  for (const cancel of ['axisClose', 'axisCancel', 'axisDialog']) {
    e.tableXHeader.emit('click');
    assert.equal(e.axisDraft.value, 'Time');
    e.axisDraft.value = 'Area (m)';
    e.axisDraft.emit('input');
    assert.equal(e.tableXHeader.textContent, 'Area (m)');
    e.axisDraft.selectionStart = e.axisDraft.selectionEnd = 7;
    e.axisSymbols.children.find(b => b.textContent === '²').emit('click');
    assert.equal(e.xTitle.value, 'Area (m²)');
    assert.equal(e.axisDialog.open, true);
    e[cancel].emit(cancel === 'axisDialog' ? 'cancel' : 'click');
    assert.equal(e.tableXHeader.textContent, 'Time');
    assert.equal(e.xTitle.value, 'Time');
  }
  e.tableYHeader.emit('click');
  e.axisDraft.value = 'Distance';
  e.axisDraft.emit('input');
  e.axisDraft.emit('keydown', {key: 'Enter'});
  assert.equal(e.axisDialog.open, false);
  assert((await a.payload()).text.startsWith('Time\tDistance'));
});

test('share URL restores complete multi-series state, Unicode, trace and editable controls on startup', async () => {
  const a = boot();
  a.setting('xTitle', 'Aika Δt (s)'); a.setting('yTitle', 'Lämpötila (°C) Ω µ ² ₀');
  a.setting('xMax', 100); a.setting('yMax', 200); a.setting('axisFontSize', 125);
  a.setting('showMinorGrid', true); a.setting('xMinorDivisions', 5);
  a.input(0, 'x', '0'); a.input(0, 'y', '2,5');
  a.input(1, 'x', '1'); a.input(1, 'y', '5');
  a.input(2, 'x', '2'); a.input(2, 'y', '10');
  a.setting('fitType', 'exponentialQ'); a.setting('fixInitialValue', true);
  a.setting('showFitEquation', true);
  const ignored = a.elements.dataBody.children[2].querySelector('.ignore-toggle');
  ignored.checked = true; ignored.emit('change');
  a.elements.addSeriesBtn.emit('click');
  a.elements.seriesName.value = 'Mittaus <B> & Ω'; a.elements.seriesName.emit('input');
  a.input(0, 'x', '1,'); a.input(0, 'y', '');
  a.input(1, 'x', '1'); a.input(1, 'y', '3');
  a.input(2, 'x', '2'); a.input(2, 'y', '6');
  a.setting('fitType', 'proportional');
  a.setting('initialValue', '7,25');
  a.run('appState.trace = {enabled:true,x:1.5}');
  const url = await a.run('createShareURL()');
  assert(url.startsWith('https://example.test/fuzzplot/#plot=v1.'));
  assert(url.length < 8000);
  const b = boot('index.html', url);
  await b.run('startupReady');
  assert.equal(b.run('JSON.stringify(createSnapshot())'), a.run('JSON.stringify(createSnapshot())'));
  assert.equal(b.elements.yTitle.value, 'Lämpötila (°C) Ω µ ² ₀');
  assert.equal(b.elements.fitType.value, 'proportional');
  assert.equal(b.elements.initialValue.value, '7,25');
  assert.equal(b.run('activeSeries().fit.initialValueEdited'), true);
  assert.equal(b.elements.showMinorGrid.checked, true);
  assert.equal(b.elements.appShell.inert, false);
  assert.equal(b.run('appState.trace.x'), 1.5);
  assert.equal(b.cell(0, 'x').value, '1,');
  b.elements.seriesTabs.children[0].emit('click');
  assert.equal(b.elements.initialValue.value, '2,5');
  assert.equal(b.elements.fixInitialValue.checked, true);
  b.elements.addSeriesBtn.emit('click');
  assert.equal(b.run('new Set(appState.series.map(s => s.id)).size'), 3);
  assert.equal(b.run('new Set(appState.series.flatMap(s => s.rows.map(r => r.id))).size'), 18);
});

test('changing a live URL applies math, axes and full links without reloading', async () => {
  const a = boot();
  a.run("window.confirm = () => true");
  a.input(0, 'x', '3'); a.input(0, 'y', '4');
  const fullURL = await a.run('createShareURL()');
  assert.equal(a.run('window.events.hashchange.length'), 1);
  a.run('window.location.hash="#math"');
  await a.run('window.events.hashchange[0]()');
  assert.equal(a.elements.xMin.value, '-8');
  assert.equal(a.elements.yMin.value, '-8');
  assert.equal(a.elements.xTitle.value, '');
  assert.equal(a.elements.axisControls.hidden, true);
  assert.equal(a.cell(0, 'x').value, '');
  a.run('window.location.hash="#math&tools=1"');
  await a.run('window.events.hashchange[0]()');
  assert.equal(a.elements.axisControls.hidden, false);
  a.run('window.location.hash="#axes=1&xmax=80&xstep=10&tools=0"');
  await a.run('window.events.hashchange[0]()');
  assert.equal(a.elements.xMax.value, '80');
  assert.equal(a.elements.axisControls.hidden, true);
  a.run(`window.location.href=${JSON.stringify(fullURL)}`);
  await a.run('window.events.hashchange[0]()');
  assert.equal(a.elements.xTitle.value, 'aika (s)');
  assert.equal(a.cell(0, 'x').value, '3');
  assert.equal(a.elements.axisControls.hidden, false);
  assert.equal(a.elements.appShell.inert, false);
});

test('a delayed or failing old share link cannot overwrite a newer navigation', async () => {
  for (const fail of [false, true]) {
    const a = boot();
    a.run(`globalThis.oldSnapshot=createSnapshot();
      decodeSnapshot=()=>new Promise((resolve,reject)=>{
        globalThis.finishOldLoad=()=>${fail ? 'reject(Error("old error"))' : 'resolve(oldSnapshot)'};
      });
      window.location.hash="#plot=v1.pending";
      globalThis.oldLoad=window.events.hashchange[0]();`);
    assert.equal(a.elements.appShell.inert, true);
    a.run('window.location.hash="#math"');
    await a.run('window.events.hashchange[0]()');
    a.run('finishOldLoad()');
    await a.run('oldLoad');
    assert.equal(a.elements.xMin.value, '-8');
    assert.equal(a.elements.axisControls.hidden, true);
    assert.equal(a.elements.appShell.inert, false);
    assert.equal(a.elements.shareStatus.textContent, 'Jaettu koordinaatisto avattu.');
  }
});

test('math shortcut opens a blank centered coordinate system and copies back as the same short link', async () => {
  for (const base of ['https://example.test/fuzzplot/', 'file:///C:/fuzzplot/index.html']) {
    const a = boot('index.html', base + '#math');
    await a.run('startupReady');
    for (const [field, value] of Object.entries({
      xTitle:'', yTitle:'', xMin:-8, xMax:8, yMin:-8, yMax:8, xStep:1, yStep:1,
      axisFontSize:85, showXZero:false, showYZero:false, showAxisArrows:true,
      xAxisPosition:'zero', yAxisPosition:'zero', axisTitlesNearAxes:true, showAdvancedSettings:true
    })) assert.equal(a.run(`appState.chart.${field}`), value);
    assert.equal(a.elements.axisControls.hidden, true);
    assert.equal(a.elements.toggleAxisControls.hidden, false);
    assert.equal(a.run('currentTraceGeometry.xAxisY'), a.run('currentTraceGeometry.sy(0)'));
    assert.equal(a.run('currentTraceGeometry.yAxisX'), a.run('currentTraceGeometry.sx(0)'));
    assert.equal(a.run('activeSeries().rows.every(r=>r.xText==="" && r.yText==="")'), true);
    assert.equal(a.run('activeSeries().fit.type'), 'none');
    assert.equal(a.elements.appShell.inert, false);
    assert.equal(await a.run('createShareURL("axes")'), base + '#math');
    a.elements.toggleAxisControls.emit('click');
    assert.equal(a.elements.xMinField.hidden, false);
    assert.equal(a.elements.yMinField.hidden, false);
    a.input(0, 'x', '2'); a.input(0, 'y', '3');
    const full = boot('index.html', await a.run('createShareURL()'));
    await full.run('startupReady');
    assert.equal(full.elements.axisControls.hidden, false);
    assert.equal(full.cell(0, 'x').value, '2');
    assert.equal(full.elements.axisTitlesNearAxes.checked, true);
    a.setting('xTitle', 't');
    const changedURL = await a.run('createShareURL("axes")');
    assert(changedURL.includes('#axes=1&'));
    const changed = boot('index.html', changedURL);
    await changed.run('startupReady');
    assert.equal(changed.elements.xTitle.value, 't');
    assert.equal(changed.elements.xMin.value, '-8');
  }
});

test('math shortcut accepts explicit tool visibility and rejects ambiguous or invalid presets', async () => {
  for (const tools of ['0', '1']) {
    const a = boot('index.html', 'https://example.test/#math&tools=' + tools);
    await a.run('startupReady');
    assert.equal(a.elements.axisControls.hidden, tools === '0');
    assert.equal(a.elements.xMin.value, '-8');
  }
  const legacy = boot('index.html', 'https://example.test/#math=true');
  await legacy.run('startupReady');
  assert.equal(await legacy.run('createShareURL("axes")'), 'https://example.test/#math');
  for (const hash of ['math&math', 'math&tools=2', 'math=', 'math=false', 'math=true&math=true', 'math=true&tools=2',
    'math=true&tools=0&tools=1', 'math=true&plot=bad', 'math=true&xmin=-20']) {
    const a = boot('index.html', 'https://example.test/#' + hash);
    await a.run('startupReady');
    assert.equal(a.elements.axisControls.hidden, false);
    assert.equal(a.elements.xMin.value, '0');
    assert.equal(a.elements.xTitle.value, 'aika (s)');
    assert.equal(a.elements.appShell.inert, false);
    assert(a.elements.shareStatus.classList.contains('grid-warning'));
  }
});

test('axes-only links are short, omit data and fits, and open with tools hidden', async () => {
  const a = boot();
  assert.equal(await a.run('createShareURL("axes")'), 'https://example.test/fuzzplot/#axes=1&tools=0');
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear');
  a.elements.addSeriesBtn.emit('click');
  a.run('appState.trace={enabled:true,x:1}');
  a.setting('xMax', 80); a.setting('xStep', 10);
  const before = a.run('JSON.stringify(appState)');
  const url = await a.run('createShareURL("axes")');
  assert.equal(url, 'https://example.test/fuzzplot/#axes=1&xmax=80&xstep=10&tools=0');
  assert.equal(a.run('JSON.stringify(appState)'), before);
  assert.equal(a.elements.axisControls.hidden, false);
  const b = boot('index.html', url);
  await b.run('startupReady');
  assert.deepEqual(JSON.parse(b.run('JSON.stringify(appState.chart)')), JSON.parse(a.run('JSON.stringify(appState.chart)')));
  assert.equal(b.run('appState.series.length'), 1);
  assert.equal(b.run('activeSeries().fit.type'), 'none');
  assert.equal(b.run('activeSeries().rows.length'), 6);
  assert.equal(b.run('activeSeries().rows.every(r=>r.xText==="" && r.yText==="" && !r.ignored)'), true);
  assert.equal(b.run('appState.trace.enabled'), false);
  assert.equal(b.elements.axisControls.hidden, true);
  assert.equal(b.elements.toggleAxisControls.hidden, false);
  assert.equal(b.elements.appShell.inert, false);
  b.elements.toggleAxisControls.emit('click');
  assert.equal(b.elements.axisControls.hidden, false);
  assert.equal(b.elements.xMax.value, '80');
});

test('link tools parameter controls either sharing mode and full links retain current visibility', async () => {
  const a = boot();
  a.input(0, 'x', '3'); a.input(0, 'y', '9');
  a.setting('xMax', 80);
  let fullURL = await a.run('createShareURL()');
  assert(fullURL.endsWith('&tools=1'));
  a.elements.collapseAxisControls.emit('click');
  fullURL = await a.run('createShareURL()');
  assert(fullURL.endsWith('&tools=0'));
  const axesURL = await a.run('createShareURL("axes")');
  assert(axesURL.endsWith('&tools=0'));
  for (const [url, axesOnly] of [[fullURL, false], [axesURL, true]]) {
    for (const tools of ['0', '1', null]) {
      const link = new URL(url);
      const params = new URLSearchParams(link.hash.slice(1));
      if (tools === null) params.delete('tools'); else params.set('tools', tools);
      link.hash = params.toString();
      const b = boot('index.html', link.href);
      await b.run('startupReady');
      const hidden = tools === null ? axesOnly : tools === '0';
      assert.equal(b.elements.axisControls.hidden, hidden);
      assert.equal(b.elements.toggleAxisControls.hidden, !hidden);
      assert.equal(b.elements.appLayout.classList.contains('axes-collapsed'), hidden);
      assert.equal(b.elements.toggleAxisControls.getAttribute('aria-expanded'), String(!hidden));
      assert.equal(b.elements.xMax.value, '80');
      assert.equal(b.cell(0, 'x').value, axesOnly ? '' : '3');
      assert.equal(b.elements.appShell.inert, false);
    }
  }
});

test('invalid visibility flags reject the whole link before restoring settings or data', async () => {
  const a = boot();
  a.setting('xMax', 80);
  a.input(0, 'x', '3'); a.input(0, 'y', '9');
  for (const scope of ['chart', 'axes']) {
    const url = await a.run(`createShareURL('${scope}')`);
    for (const flag of ['tools=', 'tools=true', 'tools=2', 'tools=0&tools=1']) {
      const b = boot('index.html', url.replace(/tools=[01]$/, flag));
      await b.run('startupReady');
      assert.equal(b.elements.axisControls.hidden, false);
      assert.equal(b.elements.xMax.value, '10');
      assert.equal(b.cell(0, 'x').value, '');
      assert.equal(b.elements.appShell.inert, false);
      assert(b.elements.shareStatus.classList.contains('grid-warning'));
    }
  }
});

test('axes-only links preserve every chart setting and special characters without compression', async () => {
  const a = boot('index.html', 'file:///C:/fuzzplot/index.html#plot=old');
  await a.run('startupReady');
  for (const [field, value] of Object.entries({
    xTitle:'Aika & lämpö °C + Ω # =', yTitle:'', xMin:-10, xMax:30, yMin:-20, yMax:40,
    xStep:5, yStep:5, xMinorDivisions:3, yMinorDivisions:4, axisFontSize:130,
    showGrid:false, showMinorGrid:true, showAdvancedSettings:true, showMinValues:true,
    xAxisPosition:'zero', yAxisPosition:'zero', axisTitlesNearAxes:true
  })) a.setting(field, value);
  a.run('globalThis.CompressionStream=undefined');
  const url = await a.run('createShareURL("axes")');
  assert(url.startsWith('file:///C:/fuzzplot/index.html#axes=1&'));
  assert(!url.includes('plot='));
  const b = boot('index.html', url);
  await b.run('startupReady');
  assert.deepEqual(JSON.parse(b.run('JSON.stringify(appState.chart)')), JSON.parse(a.run('JSON.stringify(appState.chart)')));
  assert.equal(b.elements.axisControls.hidden, true);
  assert.equal(b.elements.axisTitlesNearAxes.checked, true);
  b.elements.xStep.value = '0.001'; b.elements.xStep.emit('input');
  await assert.rejects(b.run('createShareURL("axes")'), /akselikentän/);
});

test('invalid axes-only links are rejected before changing state', async () => {
  const a = boot();
  a.input(0, 'x', '1'); a.input(0, 'y', '5');
  const before = a.run('JSON.stringify(appState)');
  for (const payload of ['axes=2', 'axes=1&xmax=-1', 'axes=1&grid=true', 'axes=1&xstep=',
    'axes=1&xstep=0.0001', 'axes=1&xmax=Infinity', 'axes=1&xaxis=bad', 'axes=1&font=999',
    'axes=1&xmax=10&xmax=20', 'axes=1&axes=1', 'axes=1&data=1', 'axes=1&__proto__=bad',
    'axes=1&xt=' + 'a'.repeat(513), 'axes=1&xt=' + 'a'.repeat(8001)]) {
    assert.throws(() => a.run(`applySnapshot(decodeAxesLink(${JSON.stringify(payload)}))`));
    assert.equal(a.run('JSON.stringify(appState)'), before);
  }
  const broken = boot('index.html', 'https://example.test/#axes=1&xmax=-1');
  await broken.run('startupReady');
  assert.equal(broken.elements.axisControls.hidden, false);
  assert.equal(broken.elements.xMax.value, '10');
  assert.equal(broken.elements.appShell.inert, false);
  assert(broken.elements.shareStatus.classList.contains('grid-warning'));
});

test('sharing commits pending valid steps, rejects invalid drafts and supports local file URLs', async () => {
  const a = boot();
  a.elements.xStep.value = '2'; a.elements.xStep.emit('input');
  await a.run('createShareURL()');
  assert.equal(a.run('appState.chart.xStep'), 2);
  a.elements.xStep.value = '0.001'; a.elements.xStep.emit('input');
  await assert.rejects(a.run('createShareURL()'), /akselikentän/);
  assert.equal(a.elements.xStep.value, '0.001');
  const local = boot('index.html', 'file:///C:/fuzzplot/index.html');
  local.input(0, 'x', '3'); local.input(0, 'y', '7');
  const url = await local.run('createShareURL()');
  assert(url.startsWith('file:///C:/fuzzplot/index.html#plot=v1.'));
  const restored = boot('index.html', url);
  await restored.run('startupReady');
  assert.equal(restored.run('JSON.stringify(createSnapshot())'), local.run('JSON.stringify(createSnapshot())'));
});

test('share decoding rejects corrupt, oversized, unsupported and unsafe data without replacing work', async () => {
  const a = boot();
  a.input(0, 'x', '3'); a.input(0, 'y', '4');
  const before = a.run('JSON.stringify(createSnapshot())');
  for (const payload of ['v2.abc', 'v1.???', 'v1.YWJj', 'v1.' + 'a'.repeat(8001)]) {
    await assert.rejects(a.run(`decodeSnapshot(${JSON.stringify(payload)}).then(applySnapshot)`));
    assert.equal(a.run('JSON.stringify(createSnapshot())'), before);
  }
  for (const mutation of ['s.chart.xMax = -1', 's.series[0].color = "url(x)"',
    's.active = 99', 's.series[0].fit.type = "unknown"', 's.trace.x = Infinity',
    's.series[0].rows = Array.from({length:2001}, () => ["1","2",false])']) {
    assert.throws(() => a.run(`{const s=createSnapshot(); ${mutation}; applySnapshot(s);}`));
    assert.equal(a.run('JSON.stringify(createSnapshot())'), before);
  }
  const broken = boot('index.html', 'https://example.test/#plot=v1.YWJj');
  await broken.run('startupReady');
  assert.equal(broken.run('appState.series.length'), 1);
  assert(broken.elements.shareStatus.textContent.includes('epäonnistui'));
  assert.equal(broken.elements.appShell.inert, false);
  const zipped = await new Response(new Blob(['x'.repeat(300000)]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();
  const bomb = 'v1.' + Buffer.from(zipped).toString('base64url');
  await assert.rejects(a.run(`decodeSnapshot('${bomb}')`), /liian suuret/);
});

test('share button copies a URL or offers manual copy when clipboard access fails', async () => {
  const a = boot();
  a.run('navigator.clipboard.writeText = async text => { globalThis.sharedLink = text; }');
  await a.run('copyShareLink()');
  assert(a.run('sharedLink').includes('#plot=v1.'));
  assert.equal(a.elements.shareStatus.textContent, 'Jakolinkki kopioitu!');
  a.run('navigator.clipboard.writeText = async () => { throw Error("denied"); }');
  await a.run('copyShareLink()');
  assert.equal(a.elements.shareLinkDialog.open, true);
  assert(a.elements.shareLinkText.value.includes('#plot=v1.'));
  assert.equal(a.elements.shareChartBtn.disabled, false);
});

test('share dialog routes each option to its own link and keeps manual copying available', async () => {
  const a = boot();
  a.run('navigator.clipboard.writeText = async text => { globalThis.sharedLink = text; }');
  for (const [id, prefix] of [['shareFullBtn', '#plot=v1.'], ['shareAxesBtn', '#axes=1']]) {
    a.elements.shareChartBtn.emit('click');
    assert.equal(a.elements.shareOptionsDialog.open, true);
    await a.elements[id].events.click[0]();
    assert.equal(a.elements.shareOptionsDialog.open, false);
    assert(a.run('sharedLink').includes(prefix));
    assert.equal(a.elements.shareChartBtn.disabled, false);
  }
  a.elements.shareChartBtn.emit('click');
  a.elements.shareOptionsClose.emit('click');
  assert.equal(a.elements.shareOptionsDialog.open, false);
  a.run('navigator.clipboard.writeText = async () => { throw Error("denied"); }');
  a.elements.shareChartBtn.emit('click');
  await a.elements.shareAxesBtn.events.click[0]();
  assert.equal(a.elements.shareOptionsDialog.open, false);
  assert.equal(a.elements.shareLinkDialog.open, true);
  assert(a.elements.shareLinkText.value.endsWith('#axes=1&tools=0'));
});

test('sharing rejects an oversized URL and presents a visible error', async () => {
  const a = boot();
  a.run('activeSeries().rows = Array.from({length:1000}, (_, i) => createDataRow(String(Math.sin(i + 1)), String(Math.cos(i + 1))))');
  await assert.rejects(a.run('createShareURL()'), /liian pitkä/);
  await a.run('copyShareLink()');
  assert(a.elements.shareStatus.textContent.includes('liian pitkä'));
  assert(a.elements.shareStatus.classList.contains('grid-warning'));
  assert.equal(a.elements.shareChartBtn.disabled, false);
});

test('vertical minimum shifts ticks and rendering, including negative points, fits and trace', () => {
  const a = boot();
  a.setting('yMin', -10); a.setting('yMax', 10);
  a.input(0, 'x', '0'); a.input(0, 'y', '-5');
  a.input(1, 'x', '1'); a.input(1, 'y', '-3');
  a.setting('fitType', 'linear');
  assert.equal(a.run('prepareSeries(activeSeries()).fit.evaluate(2)'), -1);
  assert.equal(a.run('JSON.stringify(axisTicks(10, 5, 20, -10).values)'), '[-10,-5,0,5,10]');
  a.run('globalThis.layout = calculateChartLayout({cssWidth:800,cssHeight:600}, appState.chart)');
  assert.equal(a.run('layout.sy(-10)'), a.run('layout.margin.top + layout.plotH'));
  assert(Math.abs(a.run('layout.sy(10) - layout.margin.top')) < 1e-10);
  a.commands.length = 0;
  a.run('drawDataPoints(ctx, layout, [{x:1,y:-11},{x:2,y:-3},{x:3,y:11}])');
  assert.equal(a.commands.filter(c => c[0] === 'arc').length, 1);
  a.commands.length = 0;
  a.run('drawFitCurve(ctx, layout, () => -3); drawTrace(ctx, layout, () => -3, {enabled:true,x:2})');
  assert(a.commands.some(c => c[0] === 'lineTo'));
  assert.equal(a.commands.filter(c => c[0] === 'arc').length, 1);
  a.setting('yMin', 5); a.setting('yMax', 15);
  assert.equal(a.run('JSON.stringify(axisTicks(15, 2, 20, 5).values)'), '[5,7,9,11,13,15]');
});

test('vertical limits retain invalid drafts and step density uses the visible range', async () => {
  const a = boot();
  a.setting('yMin', 10); a.setting('yStep', 0.5);
  assert.equal(a.run('appState.chart.yStep'), 0.5);
  a.setting('yMin', 20);
  assert.equal(a.run('appState.chart.yMin'), 10);
  assert.equal(a.elements.yMin.value, '20');
  assert(a.elements.gridStatus.textContent.startsWith('Virhe:'));
  await assert.rejects(a.run('createShareURL()'), /akselikentän/);
  a.setting('yMin', -20);
  assert.equal(a.run('appState.chart.yStep'), 5);
  assert.equal(a.elements.gridStatus.textContent, '');
  a.setting('yStep', 1);
  assert.equal(a.run('appState.chart.yStep'), 5);
  assert.equal(a.elements.yStep.value, '1');
  a.setting('yMax', -5);
  assert.equal(a.run('appState.chart.yMax'), -5);
  a.setting('yMax', -20);
  assert.equal(a.run('appState.chart.yMax'), -5);
  assert.equal(a.elements.yMax.value, '-20');
});

test('opening a link shows its numbers with the decimal separator of the language', () => {
  const a = boot();
  const open = `{ const s = createSnapshot(); s.series[0].rows = [['0.5', '-1,25', false], ['1.2e-3', '1.2.3', false], ['', '7', true]];
    s.series[0].fit.initialValue = '1.5'; s.series[0].fit.initialValueEdited = true; s.series[0].fit.exponent = '2,5'; applySnapshot(s); }`;
  const shown = `JSON.stringify([activeSeries().rows.map(r => [r.xText, r.yText, r.ignored]), activeSeries().fit.initialValue, activeSeries().fit.exponent])`;
  a.run(open);
  assert.deepEqual(JSON.parse(a.run(shown)), [[['0,5', '-1,25', false], ['1,2e-3', '1.2.3', false], ['', '7', true]], '1,5', '2,5']);
  a.run(`I18n.setLanguage('en')`);
  a.run(open);
  assert.deepEqual(JSON.parse(a.run(shown)), [[['0.5', '-1.25', false], ['1.2e-3', '1.2.3', false], ['', '7', true]], '1.5', '2.5']);
});

test('an embedded link shows only the chart and keeps the saved language', async () => {
  const a = boot();
  a.input(0, 'x', '0,5'); a.input(0, 'y', '1,5');
  const url = await a.run('createShareURL()');
  const embed = extra => { const b = boot('index.html', url + extra); return b.run('startupReady').then(() => b); };
  const mode = b => JSON.parse(b.run(`JSON.stringify([document.documentElement.getAttribute('data-embed'), activeTheme, I18n.language, activeSeries().rows[0].xText, chartViewport().cssWidth])`));
  assert.deepEqual(mode(await embed('')), ['false', 'light', 'fi', '0,5', 660]);
  assert.deepEqual(mode(await embed('&embed=light')), ['true', 'light', 'fi', '0,5', 800]);
  const b = await embed('&embed=dark&lang=en');
  assert.deepEqual(mode(b), ['true', 'dark', 'en', '0.5', 800]);
  assert(!b.elements.shareStatus.classList.contains('grid-warning'));
  for (const extra of ['&embed=1', '&embed=c64', '&embed=dark&embed=dark', '&lang=en', '&embed=dark&lang=xx', '&embed=dark&other=1']) {
    assert((await embed(extra)).elements.shareStatus.classList.contains('grid-warning'), extra);
  }
  b.run(`window.location.hash = ''; initializeApp()`);
  assert.equal(b.run(`document.documentElement.getAttribute('data-embed')`), 'false');
});

test('share links preserve yMin and older links default to zero', async () => {
  const a = boot();
  a.setting('yMin', -12.5); a.setting('yMax', 5);
  const b = boot('index.html', await a.run('createShareURL()'));
  await b.run('startupReady');
  assert.equal(b.run('appState.chart.yMin'), -12.5);
  assert.equal(b.elements.yMin.value, '-12,5');
  a.setting('yMin', 0);
  a.run('globalThis.legacy = createSnapshot(); delete legacy.chart.yMin; delete legacy.chart.xMin; delete legacy.chart.showAdvancedSettings; delete legacy.chart.customAxisPositions; delete legacy.chart.xAxisPosition; delete legacy.chart.yAxisPosition');
  const json = a.run('JSON.stringify(legacy)');
  const zipped = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();
  const old = boot('index.html', 'https://example.test/#plot=v1.' + Buffer.from(zipped).toString('base64url'));
  await old.run('startupReady');
  assert.equal(old.elements.shareStatus.textContent, 'Jaettu kuvaaja avattu.');
  assert.equal(old.run('appState.chart.yMin'), 0);
  assert.equal(old.elements.yMin.value, '0');
  assert.equal(old.elements.xMinField.hidden, true);
  assert.equal(old.elements.yMinField.hidden, true);
  assert.equal(old.elements.customAxisPositions, undefined);
  assert.equal(old.elements.xAxisPosition.value, 'edge');
  assert.equal(old.elements.yAxisPosition.value, 'edge');
});

test('minimum fields and advanced disclosure operate independently and retain settings', async () => {
 const a=boot();await a.run('startupReady');
 assert.equal(a.elements.showMinValues.checked,false);
 assert.equal(a.elements.xMinField.hidden,true);
 a.elements.showAdvancedSettings.emit('click');
 assert.equal(a.elements.showAdvancedSettings.getAttribute('aria-expanded'),'true');
 assert.equal(a.elements.axisPositionControls.hidden,false);
 assert.equal(a.elements.xMinField.hidden,true);
 a.setting('showAxisArrows',true);
 a.setting('showMinValues',true);
 assert.equal(a.elements.xMinField.hidden,false);assert.equal(a.elements.yMinField.hidden,false);
 a.setting('xMin',-5);a.setting('yMin',-10);
 a.elements.showAdvancedSettings.emit('click');
 assert.equal(a.elements.axisPositionControls.hidden,true);
 assert.equal(a.elements.showAdvancedSettings.getAttribute('aria-expanded'),'false');
 assert.equal(a.elements.xMinField.hidden,false);
 assert.equal(a.run('appState.chart.showAxisArrows'),true);
 a.setting('showMinValues',false);
 assert.equal(a.elements.xMinField.hidden,true);
 assert.equal(a.run('appState.chart.xMin'),-5);
 const b=boot('index.html',await a.run('createShareURL()'));await b.run('startupReady');
 assert.equal(b.elements.showMinValues.checked,true);
 assert.equal(b.elements.xMinField.hidden,false);assert.equal(b.elements.yMinField.hidden,false);
 assert.equal(b.elements.axisPositionControls.hidden,true);
 assert.equal(b.run('appState.chart.showAxisArrows'),true);
 a.run('globalThis.old=createSnapshot();delete old.chart.showMinValues;applySnapshot(old)');
 assert.equal(a.elements.showMinValues.checked,true);
});

test('horizontal minimum controls ticks, sampling, clipping, trace and step validation', async () => {
  const a = boot();
  a.setting('showAdvancedSettings', true);
  a.setting('xMin', -10); a.setting('xMax', -2);
  a.setting('xStep', 0.5);
  a.input(0, 'x', '-8'); a.input(0, 'y', '2');
  a.input(1, 'x', '-6'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear');
  assert(Math.abs(a.run('prepareSeries(activeSeries()).fit.evaluate(-4)') - 6) < 1e-10);
  a.run('globalThis.layout = currentTraceGeometry');
  assert.equal(a.run('layout.sx(-10)'), a.run('layout.margin.left'));
  assert.equal(a.run('layout.sx(-2)'), a.run('layout.margin.left + layout.plotW'));
  assert.equal(a.run('JSON.stringify(axisTicks(-2,2,20,-10).values)'), '[-10,-8,-6,-4,-2]');
  a.commands.length = 0;
  a.run('drawDataPoints(ctx, layout, [{x:-11,y:2},{x:-6,y:4},{x:0,y:6}])');
  assert.equal(a.commands.filter(c => c[0] === 'arc').length, 1);
  a.run('globalThis.samples = []; drawFitCurve(ctx, layout, x => { samples.push(x); return 4; })');
  assert.equal(a.run('samples[0]'), -10);
  assert.equal(a.run('samples.at(-1)'), -2);
  a.elements.traceBtn.emit('click');
  const rect = a.elements.chart.getBoundingClientRect();
  a.elements.chart.emit('click', {
    clientX: rect.left + a.run('layout.sx(-6) / layout.cssWidth') * rect.width,
    clientY: rect.top + a.run('layout.sy(4) / layout.cssHeight') * rect.height
  });
  assert.equal(a.run('appState.trace.x'), -6);
  const b = boot('index.html', await a.run('createShareURL()'));
  await b.run('startupReady');
  assert.equal(b.run('appState.trace.x'), -6);
  a.setting('xMin', -1);
  assert.equal(a.run('appState.chart.xMin'), -10);
  assert.equal(a.elements.xMin.value, '-1');
  a.setting('xMin', -42);
  assert.equal(a.run('appState.chart.xStep'), 5);
  a.setting('xStep', 1);
  assert.equal(a.run('appState.chart.xStep'), 5);
  assert.equal(a.elements.xStep.value, '1');
  assert(a.elements.gridStatus.textContent.startsWith('Virhe:'));
  assert(Math.abs(a.run('calculateFixedExponential([{x:-1,y:2}], "exponentialQ", "4").evaluate(-2)') - 1) < 1e-10);
});


test('English slogans stay unchanged when switching UI languages', async () => {
  const a = boot();
  await a.run('startupReady');
  for (const theme of ['light', 'dark', 'cyberpunk', 'kpop', 'matrix', 'plotmaxxing', 'gta6', 'msdos', 'msdos-amber', 'c64', 'barbie', 'mordor', 'geoplot99']) {
    a.run(`applyTheme("${theme}"); I18n.setLanguage("en")`);
    const slogan = a.elements.slogan.textContent;
    assert(slogan.length > 0);
    a.run('I18n.setLanguage("fi")');
    assert.equal(a.elements.slogan.textContent, slogan, theme);
  }
});


test('redraws and notifications do not scan UI text; theme and language changes do', async () => {
  const a = boot();
  await a.run('startupReady');
  a.run(`
    globalThis.uiScans = { translations: 0, text: 0 };
    const queryUI = document.querySelectorAll;
    document.querySelectorAll = selector => { uiScans.translations++; return queryUI(selector); };
    document.createTreeWalker = () => {
      uiScans.text++;
      return { nextNode: () => false };
    };
  `);
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  a.setting('fitType', 'linear');
  a.run('draw(); addSeries(); setCopyStatus("tableCopyStatus", t("status.copyFailed"));');
  assert.equal(a.run('uiScans.translations'), 0);
  assert.equal(a.run('uiScans.text'), 0);
  // New row labels still get translated locally without scanning the document.
  assert.equal(a.cell(0, 'x').getAttribute('aria-label'), a.run('t("row.x")'));
  a.run('applyTheme("dark")');
  assert.equal(a.run('uiScans.translations'), 1);
  assert.equal(a.run('uiScans.text'), 1);
  a.run('I18n.setLanguage("en")');
  assert.equal(a.run('uiScans.translations'), 2);
  assert.equal(a.run('uiScans.text'), 2);
});

test('targeted C64 messages retain original spelling across theme and language changes', async () => {
  const a = boot();
  await a.run('startupReady');
  a.setting('xTitle', 'lämpötila (°C)');
  // Give the existing DOM adapter real text-node replacement semantics for this test.
  a.run(`
    const tracked = [document.createElement('span'), ...['clearBtn', 'fitEquation', 'gridStatus',
      'tableCopyStatus', 'tableXHeader'].map(id => document.getElementById(id))];
    tracked[0].textContent = 'Näytä';
    for (const element of tracked) {
      let node = { nodeValue: element.textContent, parentElement: element };
      element.closest = () => element === document.getElementById('tableXHeader') ? element : null;
      Object.defineProperty(element, 'firstChild', { get: () => node.nodeValue ? node : null });
      Object.defineProperty(element, 'textContent', {
        get: () => node.nodeValue,
        set: value => { node = { nodeValue: String(value), parentElement: element }; }
      });
    }
    globalThis.staticLabel = tracked[0];
    document.createTreeWalker = () => {
      const nodes = tracked.map(element => element.firstChild).filter(Boolean);
      let index = 0;
      return { currentNode: null, nextNode() { this.currentNode = nodes[index++]; return !!this.currentNode; } };
    };
    applyTheme('c64'); addSeries();
    setCopyStatus('tableCopyStatus', t('status.copyFailed'));
  `);
  a.setting('fitType', 'linear');
  a.setting('xStep', '0.001');
  assert.equal(a.run('staticLabel.textContent'), 'Nayta');
  assert.equal(a.elements.clearBtn.textContent, 'Tyhjenna sarja');
  const originals = {};
  for (const id of ['clearBtn', 'fitEquation', 'gridStatus', 'tableCopyStatus']) {
    originals[id] = a.run(`themeTextSources.get(document.getElementById('${id}').firstChild).source`);
    assert(originals[id].length > 0);
    assert.equal(a.elements[id].textContent, a.run(`c64DisplayText(${JSON.stringify(originals[id])})`));
  }
  assert.equal(a.elements.tableXHeader.textContent, 'lämpötila (°C)');
  a.run('applyTheme("light")');
  assert.equal(a.run('staticLabel.textContent'), 'Näytä');
  for (const [id, source] of Object.entries(originals)) assert.equal(a.elements[id].textContent, source, id);
  const state = a.run('JSON.stringify(appState)');
  a.run('applyTheme("c64"); I18n.setLanguage("en")');
  assert.equal(a.elements.tableCopyStatus.textContent, a.run('t("status.copyFailed")'));
  a.run('I18n.setLanguage("fi")');
  assert.equal(a.elements.clearBtn.textContent, 'Tyhjenna sarja');
  assert.equal(a.elements.tableCopyStatus.textContent, 'Kopiointi epaonnistui');
  assert.equal(a.run('JSON.stringify(appState)'), state);
  assert.equal(a.elements.xTitle.value, 'lämpötila (°C)');
});


test('theme definitions cover the selector and keep DOS variants on a shared font', async () => {
  const a = boot();
  await a.run('startupReady');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const select = html.match(/<select[^>]+id="themeSelect"[^>]*>([\s\S]*?)<\/select>/)[1];
  const options = [...select.matchAll(/<option[^>]+value="([^"]+)"/g)].map(match => match[1]).sort();
  assert.deepEqual(JSON.parse(a.run('JSON.stringify(Object.keys(THEMES).sort())')), options);
  a.run('globalThis.fontLoads=[]; document.fonts={load:font=>{fontLoads.push(font); return Promise.resolve([]);}}');
  await a.run('ensureThemeFont("msdos")');
  await a.run('ensureThemeFont("msdos-amber")');
  await a.run('ensureThemeFont("c64")');
  await a.run('ensureThemeFont("c64")');
  assert.equal(a.run('fontLoads.length'), 2);
  assert.equal(a.run('THEMES.msdos.fontLoad'), a.run('THEMES["msdos-amber"].fontLoad'));
  assert.notEqual(a.run('CHART_PALETTES.msdos.fit'), a.run('CHART_PALETTES["msdos-amber"].fit'));
  for (const id of options) {
    a.run('applyTheme(' + JSON.stringify(id) + ')');
    const settings = JSON.parse(a.run('JSON.stringify(THEMES[' + JSON.stringify(id) + '])'));
    assert.equal(a.run('document.documentElement.getAttribute("data-theme-tone")'), settings.tone, id);
    assert.equal(a.elements.brandName.textContent, settings.brandName, id);
    assert.equal(a.elements.slogan.textContent, settings.slogan || a.run('slogan'), id);
    assert.equal(a.elements.chartCopyOptionsBtn.hidden, !settings.showCopyOptions, id);
  }
});


test('theme switches replace UI colors and chart export leaves them untouched', async () => {
  const a = boot();
  await a.run('startupReady');
  const ids = JSON.parse(a.run('JSON.stringify(Object.keys(THEMES))'));
  for (const id of [...ids, ...ids.reverse()]) {
    a.run('applyTheme(' + JSON.stringify(id) + ')');
    const colors = JSON.parse(a.run('JSON.stringify(THEMES[' + JSON.stringify(id) + '].colors)'));
    const keys = JSON.parse(a.run('JSON.stringify(THEME_COLOR_KEYS)'));
    for (const key of keys) {
      assert.equal(a.run('document.documentElement.style[' + JSON.stringify('--' + key) + ']'), colors[key] || '', id + ': ' + key);
    }
  }
  a.run('applyTheme("msdos-amber")');
  assert.equal(a.run('document.documentElement.style["--dos-border"]'), '#c79748');
  a.run('applyTheme("light")');
  assert.equal(a.run('document.documentElement.style["--dos-border"]'), '');
  a.run('applyTheme("gta6")');
  const before = a.run('JSON.stringify(document.documentElement.style)');
  await a.run('createChartImage("light")');
  assert.equal(a.run('JSON.stringify(document.documentElement.style)'), before);
  assert.equal(a.run('activeTheme'), 'gta6');
});


test('clear asks only for active-series data and cancellation preserves all state', async () => {
  const a = boot();
  await a.run('startupReady');
  a.run('globalThis.prompts=[]; window.confirm=message=>{prompts.push(message); return false;}');
  a.input(0, 'y', '1,');
  a.elements.addSeriesBtn.emit('click');
  a.elements.clearBtn.emit('click');
  assert.equal(a.run('prompts.length'), 0);
  a.run('selectSeries(appState.series[0].id)');
  const before = a.run('JSON.stringify(appState)');
  a.elements.clearBtn.emit('click');
  assert.equal(a.run('prompts.length'), 1);
  assert.equal(a.run('prompts[0]'), a.run('t("clear.confirm", {name:seriesName(activeSeries())})'));
  assert.equal(a.run('JSON.stringify(appState)'), before);
  assert.equal(a.cell(0, 'y').value, '1,');
  a.run('I18n.setLanguage("en")');
  a.elements.clearBtn.emit('click');
  assert(a.run('prompts[1]').startsWith('Clear the data'));
  a.run('window.confirm = () => true');
  a.elements.clearBtn.emit('click');
  assert.equal(a.run('activeSeries().rows.length'), 6);
  assert.equal(a.run('seriesHasData(activeSeries())'), false);
  a.run('window.confirm = () => { throw new Error("Unexpected confirmation"); }');
  a.elements.clearBtn.emit('click');
  // Removing an individual populated row remains immediate.
  a.input(0, 'x', '2');
  a.elements.dataBody.children[0].querySelector('.delete').emit('click');
  assert.equal(a.run('activeSeries().rows.length'), 5);
});


test('zero labels are independent and retain legacy sharing defaults', async () => {
 const a=boot(); await a.run('startupReady');
 assert.equal(a.elements.showXZero.checked,true);
 assert.equal(a.elements.showYZero.checked,true);
 for (const [x,y,count] of [[true,true,2],[true,false,1],[false,true,1],[false,false,0]]) {
  a.setting('showXZero',x);a.setting('showYZero',y);
  a.commands.length=0;a.run('draw()');
  assert.equal(a.commands.filter(c=>c[0]==='fillText'&&c[1]==='0').length,count);
  assert.equal(a.run('decodeAxesLink(encodeAxesLink(appState.chart)).chart.showXZero'),x);
  assert.equal(a.run('decodeAxesLink(encodeAxesLink(appState.chart)).chart.showYZero'),y);
  assert.equal(a.run('validateSnapshot(createSnapshot()).chart.showXZero'),x);
  assert.equal(a.run('validateSnapshot(createSnapshot()).chart.showYZero'),y);
 }
 assert.equal(a.run('decodeAxesLink("axes=1&origin=0").chart.showXZero'),false);
 assert.equal(a.run('decodeAxesLink("axes=1&origin=0&yzero=1").chart.showYZero'),true);
 assert.equal(a.run('(()=>{const s=createSnapshot();delete s.chart.showXZero;delete s.chart.showYZero;return validateSnapshot(s).chart.showYZero;})()'),true);
 assert.equal(a.run('(()=>{const s=createSnapshot();delete s.chart.showXZero;delete s.chart.showYZero;s.chart.showOrigin=false;return validateSnapshot(s).chart.showYZero;})()'),false);
 a.run('Object.assign(appState.chart, {xMin:-10,yMin:-9,yMax:9,yStep:1,xAxisPosition:"zero",yAxisPosition:"zero",showXZero:false,showYZero:true})');
 a.commands.length=0;a.run('draw()');
 assert.equal(a.commands.filter(c=>c[0]==='fillText'&&c[1]==='0').length,1);
 a.run('I18n.setLanguage("en")');assert.equal(a.run('appState.chart.showXZero'),false);
});


test('axis arrows are optional, fit the margins and survive sharing', async () => {
 const a=boot();await a.run('startupReady');
 assert.equal(a.elements.showAxisArrows.checked,false);
 a.commands.length=0;a.run('draw()');const before=JSON.stringify(a.commands);
 a.setting('showAxisArrows',true);
 assert.equal(a.run('validateSnapshot(createSnapshot()).chart.showAxisArrows'),true);
 assert.equal(a.run('decodeAxesLink(encodeAxesLink(appState.chart)).chart.showAxisArrows'),true);
 assert.equal(a.run('(()=>{const s=createSnapshot();delete s.chart.showAxisArrows;return validateSnapshot(s).chart.showAxisArrows;})()'),false);
 for(const size of [300,600]) {
  for(const centered of [false,true]) {
   a.run('globalThis.arrowLayout=calculateChartLayout({cssWidth:'+size*1.1+',cssHeight:'+size+'},{...appState.chart,xMin:-10,yMin:-9,xAxisPosition:"'+(centered?'zero':'edge')+'",yAxisPosition:"'+(centered?'zero':'edge')+'"})');
   a.commands.length=0;a.run('drawAxisArrows(ctx,arrowLayout)');
   assert.equal(a.commands.filter(c=>c[0]==='closePath').length,2);
   const points=a.commands.filter(c=>c[0]==='moveTo'||c[0]==='lineTo');
   assert(points.every(c=>c[1]>=0&&c[1]<=size*1.1&&c[2]>=0&&c[2]<=size));
   assert(points.some(c=>c[1]>a.run('arrowLayout.margin.left+arrowLayout.plotW')));
   assert(points.some(c=>c[2]<a.run('arrowLayout.margin.top')));
  }
 }
 a.run('I18n.setLanguage("en")');assert.equal(a.run('appState.chart.showAxisArrows'),true);
 a.run('I18n.setLanguage("fi")');a.setting('showAxisArrows',false);
 a.commands.length=0;a.run('draw()');assert.equal(JSON.stringify(a.commands),before);
});


test('arrow stems share the axis rectangles at every pixel density', async () => {
 const a=boot();await a.run('startupReady');
 a.run('globalThis.arrowLayout=calculateChartLayout({cssWidth:660,cssHeight:600},appState.chart)');
 for(const scale of [1,1.25,1.5,2,3]) {
  a.run('ctx.setTransform('+scale+',0,0,'+scale+',0,0)');
  const axes=[];
  for(const enabled of [false,true]) {
   a.commands.length=0;
   a.run('drawGridAndAxes(ctx,arrowLayout,{...appState.chart,showGrid:false,showAxisArrows:'+enabled+'})');
   axes.push(a.commands.filter(c=>c[0]==='fillRect'&&(c[3]>100||c[4]>100)));
  }
  assert.equal(axes[0].length,2);assert.equal(axes[1].length,2);
  const [v,h]=axes[0], [va,ha]=axes[1];
  assert.equal(v[1],va[1]);assert.equal(v[3],va[3]);
  assert.equal(h[2],ha[2]);assert.equal(h[4],ha[4]);
  assert(va[2]<v[2]);assert(ha[3]>h[3]);
 }
});


test('parameter view is per series, localized and shared with chart rendering and export', async () => {
 const a=boot();await a.run('startupReady');
 for(let i=0;i<4;i++){a.input(i,'x',String(i));a.input(i,'y',String(1.23+0.12*i));}
 a.setting('fitType','linear');
 const value=a.run('prepareSeries(activeSeries()).fit.evaluate(7)');
 assert.equal(a.elements.showFitParameters.checked,false);
 a.setting('showFitParameters',true);
 assert.equal(a.elements.fitEquation.textContent,'y = kx + b\nk = 0,12\nb = 1,23');
 assert.equal(a.run('prepareSeries(activeSeries()).fit.evaluate(7)'),value);
 a.commands.length=0;a.run('draw()');
 assert(!a.commands.some(c=>c[0]==='fillText'&&c[1]==='k = 0,12'));
 a.setting('showFitEquation',true);a.commands.length=0;a.run('draw()');
 const expected=['y = kx + b','k = 0,12','b = 1,23'];
 const lines=a.commands.filter(c=>c[0]==='fillText'&&expected.includes(c[1]));
 assert.deepEqual(lines.map(c=>c[1]),expected);
 assert(lines[0][3]<lines[1][3]&&lines[1][3]<lines[2][3]);
 await a.run('createChartImage("light")');
 for(const line of expected) assert(a.exportCommands.some(c=>c[0]==='fillText'&&c[1]===line));
 const url=await a.run('createShareURL()');
 const restored=boot('index.html',url);await restored.run('startupReady');
 assert.equal(restored.elements.showFitParameters.checked,true);
 assert.equal(restored.elements.fitEquation.textContent,a.elements.fitEquation.textContent);
 a.run('I18n.setLanguage("en")');assert(a.elements.fitEquation.textContent.includes('k = 0.12'));
 a.run('I18n.setLanguage("fi")');a.elements.addSeriesBtn.emit('click');
 assert.equal(a.elements.showFitParameters.checked,false);
 a.commands.length=0;a.run('draw()');
 assert(a.commands.some(c=>c[0]==='fillText'&&c[1]==='k = 0,12'));
 a.run('selectSeries(appState.series[0].id)');assert.equal(a.elements.showFitParameters.checked,true);
 assert.equal(a.run('(()=>{const s=createSnapshot();for(const series of s.series)delete series.fit.showParameters;return validateSnapshot(s).series[0].fit.showParameters;})()'),false);
});

test('every fitted model exposes numeric parameters, including constrained fits', () => {
 const a=boot();
 const cases=[['linear',false,'y = kx + b'],['proportional',false,'y = kx'],
 ['quadratic',false,'y = ax²'],['quadraticGeneral',false,'y = ax² + bx + c'],
 ['quadraticGeneral',true,'y = ax² + bx'],['cubic',false,'y = ax³ + bx² + cx + d'],
 ['cubic',true,'y = ax³ + bx² + cx'],['exponentialE',false,'y = aeᵇˣ'],
 ['exponentialQ',false,'y = a·qˣ'],['sqrt',false,'y = k√x'],['inverse',false,'y = k/x']];
 for(const [type,throughOrigin,model] of cases){
  a.run('globalThis.parameterFit=calculateFit([1,2,3,4,5].map(x=>({x,y:2*x+1})),{type:'+JSON.stringify(type)+',throughOrigin:'+throughOrigin+'})');
  assert.equal(a.run('parameterFit.model'),model);
  assert.equal(a.run('Object.values(parameterFit.parameters).every(Number.isFinite)'),true);
  assert(a.run('formatFitParameters(parameterFit)').startsWith(model+'\n'));
 }
 for(const type of ['exponentialE','exponentialQ']){
  a.run('globalThis.fixed=calculateFit([{x:1,y:6},{x:2,y:18}],{type:'+JSON.stringify(type)+',fixInitialValue:true,initialValue:"2"})');
  assert.equal(a.run('fixed.parameters.a'),2);
  assert(a.run('formatFitParameters(fixed)').includes('a = 2'));
 }
 a.setting('fitType','linear');a.setting('showFitParameters',true);
 assert(a.elements.fitEquation.textContent.startsWith('Virhe:'));
});


test('text size leaves marker radius unchanged on screen and in copied charts', async () => {
  const a = boot();
  await a.run('startupReady');
  a.input(0, 'x', '1');
  a.input(0, 'y', '2');
  a.setting('pointSize', 120);
  const radius = commands => commands.find(c => c[0] === 'arc')[3];
  a.commands.length = 0;
  a.run('draw()');
  const initial = radius(a.commands);
  for (const size of [70, 160]) {
    a.setting('axisFontSize', size);
    a.commands.length = 0;
    a.run('draw()');
    assert.equal(radius(a.commands), initial);
    a.exportCommands.length = 0;
    await a.elements.copyChartBtn.events.click[0]();
    assert.equal(radius(a.exportCommands), initial);
  }
});

test('point size slider scales markers and survives export and sharing', async () => {
 const a=boot();await a.run('startupReady');
 assert.equal(a.run('appState.chart.pointSize'),100);
 a.input(0,'x','1');a.input(0,'y','2');
 a.setting('fitType','proportional');
 const value=a.run('prepareSeries(activeSeries()).fit.evaluate(3)');
 const radii=[];
 for(const size of [50,100,150]){
  a.setting('pointSize',size);a.commands.length=0;a.run('draw()');
  radii.push(a.commands.find(c=>c[0]==='arc')[3]);
  assert.equal(Number(a.elements.pointSizeValue.textContent),size);
 }
 assert.equal(radii[0]*2,radii[1]);assert.equal(radii[1]*1.5,radii[2]);
 assert.equal(a.run('prepareSeries(activeSeries()).fit.evaluate(3)'),value);
 assert.equal(a.run('decodeAxesLink(encodeAxesLink(appState.chart)).chart.pointSize'),150);
 const restored=boot('index.html',await a.run('createShareURL()'));await restored.run('startupReady');
 assert.equal(restored.elements.pointSize.value,'150');
 assert.equal(a.run('(()=>{const s=createSnapshot();delete s.chart.pointSize;return validateSnapshot(s).chart.pointSize;})()'),100);
 for(const invalid of [0,151,200,'100']){
  assert.throws(()=>a.run('(()=>{const s=createSnapshot();s.chart.pointSize='+JSON.stringify(invalid)+';validateSnapshot(s);})()'));
 }
 a.exportCommands.length=0;await a.run('createChartImage("light")');
 assert(a.exportCommands.some(c=>c[0]==='arc'));
 a.run('I18n.setLanguage("en");applyTheme("dark")');
 assert.equal(a.run('appState.chart.pointSize'),150);
});


test('terminal ticks fully cover the outer axis corners at fractional pixel densities', async () => {
 const a=boot();await a.run('startupReady');
 a.run('globalThis.cornerLayout=calculateChartLayout({cssWidth:660,cssHeight:600},appState.chart)');
 for(const scale of [1,1.25,1.5,2,2.5,3]){
  a.run('ctx.setTransform('+scale+',0,0,'+scale+',0,0)');
  a.commands.length=0;
  a.run('drawGridAndAxes(ctx,cornerLayout,{...appState.chart,showGrid:false})');
  const rects=a.commands.filter(c=>c[0]==='fillRect');
  const [vertical,horizontal]=rects;
  const topTick=rects.at(-1);
  assert(Math.abs((topTick[1]+topTick[3])-(vertical[1]+vertical[3]))<1e-8);
  assert(topTick[2]<=vertical[2]);
  const finalXTick=rects.filter(c=>c[3]<5&&c[4]<20).at(-1);
  assert.equal(finalXTick[2],horizontal[2]);
  assert(finalXTick[1]+finalXTick[3]>=horizontal[1]+horizontal[3]);
 }
});


test('SVG export retains vectors, parameters, theme and escaped user labels', async () => {
 const a=boot();await a.run('startupReady');
 a.input(0,'x','1');a.input(0,'y','2');a.input(1,'x','2');a.input(1,'y','4');
 a.setting('fitType','linear');a.setting('showFitEquation',true);a.setting('showFitParameters',true);
 a.setting('showAxisArrows',true);a.setting('xTitle','<script>alert("x")</script> & Ω');
 const before=a.run('JSON.stringify(appState)');
 for(const theme of ['light','dark','barbie','matrix','cyberpunk','gta6','jurassic-plot','c64']){
  const blob=await a.run('createChartSvg('+JSON.stringify(theme)+')');const svg=await blob.text();
  assert.equal(blob.type,'image/svg+xml;charset=utf-8');
  assert(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<svg'));
  assert(svg.includes('xmlns="http://www.w3.org/2000/svg"'));
  assert(svg.includes('<path '));assert(svg.includes('<text '));assert(!svg.includes('<image '));
  assert(svg.includes('y = kx + b'));assert(svg.includes('k = 2'));
  assert(svg.includes('&lt;script&gt;'));assert(!svg.includes('<script>'));
  assert(!svg.includes('NaN'));assert(!svg.includes('undefined'));
  if(theme==='jurassic-plot') assert.equal((svg.match(/<path [^>]* C [^>]* Z"/g) || []).length, 2);
  if(theme==='c64')assert(svg.includes('data:font/woff2;base64,'));
  assert.equal(a.run('JSON.stringify(appState)'),before);
  if(process.env.SVG_PREVIEW_DIR)fs.writeFileSync(path.join(process.env.SVG_PREVIEW_DIR,theme+'.svg'),svg);
 }
});

test('SVG download names the file and restores the button on success or failure', async () => {
 const a=boot();await a.run('startupReady');
 a.run(`globalThis.createdBlob=null;globalThis.revoked=null;globalThis.download=null;
  globalThis.URL=class extends URL {
   static createObjectURL(blob){createdBlob=blob;return 'blob:test-svg';}
   static revokeObjectURL(url){revoked=url;}
  };
  document.body=document.createElement('div');
  const originalCreate=document.createElement;
  document.createElement=tag=>{const e=originalCreate(tag);if(tag==='a')e.click=()=>{download={href:e.href,name:e.download};};return e;};`);
 await a.run('downloadChartSvg()');
 assert.equal(a.run('download.name'),'fuzzplot.svg');
 assert.equal(a.run('download.href'),'blob:test-svg');
 assert.equal(a.elements.downloadSvgBtn.disabled,false);
 assert.equal(a.run('document.body.children.length'),0);
 a.setting('pointSize',100);
 assert.equal(a.run('revoked'),'blob:test-svg');
 a.run('URL.createObjectURL=()=>{throw new Error("Unavailable")}');
 await a.run('downloadChartSvg()');
 assert.equal(a.elements.downloadSvgBtn.disabled,false);
 assert.equal(a.elements.shareStatus.textContent,a.run('t("error.svgDownload")'));
});


test('numeric exponential exponents use normal glyphs in superscript UI and SVG', async () => {
  const a = boot(); await a.run('startupReady');
  a.input(0, 'x', '0'); a.input(0, 'y', '2');
  a.input(1, 'x', '1'); a.input(1, 'y', '4');
  a.setting('fitType', 'exponentialE'); a.setting('showFitEquation', true);
  assert.equal(a.elements.fitEquation.children[1].textContent, '0,693x');
  const svg = await (await a.run('createChartSvg("light")')).text();
  assert(svg.includes('>0,693x</text>'));
  assert(!svg.includes('˒'));
  assert(!svg.includes('⁽'));
  a.setting('fitType', 'exponentialQ');
  assert.equal(a.elements.fitEquation.children[1].textContent, 'x');
  a.run('I18n.setLanguage("en")');
  a.setting('fitType', 'exponentialE');
  assert.equal(a.elements.fitEquation.children[1].textContent, '0.693x');
});

test('Finnish decimal comma hint follows typed and pasted values without changing data', async () => {
  const a = boot();
  await a.run('startupReady');
  const hint = a.elements.tableDecimalHint;
  a.input(0, 'x', '1,5');
  assert.equal(hint.hidden, true);
  a.input(0, 'y', '2.5');
  assert.equal(hint.hidden, false);
  assert.equal(a.run('parseNum(activeSeries().rows[0].yText)'), 2.5);
  a.run('I18n.setLanguage("en")');
  assert.equal(hint.hidden, true);
  a.run('I18n.setLanguage("fi")');
  assert.equal(hint.hidden, false);
  a.input(0, 'y', '2,5');
  assert.equal(hint.hidden, true);
  a.cell(0, 'x').emit('paste', {clipboardData:{getData:()=> '1\t2\n3.5\t4'}});
  assert.equal(hint.hidden, false);
  a.input(1, 'x', '3,5');
  assert.equal(hint.hidden, true);
});

test('Touch Trace snaps to y ticks above the curve and x ticks on or below it', async () => {
  const a = boot();
  await a.run('startupReady');
  a.input(0, 'x', '0'); a.input(0, 'y', '0');
  a.input(1, 'x', '4'); a.input(1, 'y', '5');
  a.setting('fitType', 'linear');
  a.elements.traceBtn.emit('click');
  const click = (x, y = 1.25*x) => {
    const rect = a.elements.chart.getBoundingClientRect();
    a.elements.chart.emit('click', {
      pointerType: 'touch',
      clientX: rect.left + rect.width * a.run('currentTraceGeometry.sx(' + x + ') / currentTraceGeometry.cssWidth'),
      clientY: rect.top + rect.height * a.run('currentTraceGeometry.sy(' + y + ') / currentTraceGeometry.cssHeight')
    });
  };
  const output = a.elements.traceCoordinates;
  click(2.04, 1);
  assert.equal(output.textContent, 'x = 2\ny = 2,5');
  click(2.04, 4.1);
  assert.equal(output.textContent, 'x = 3,2\ny = 4');
  click(2.04, 3);
  assert.equal(output.textContent, 'x = 2,4\ny = 3');
  click(2.04, 18);
  assert.equal(output.textContent, 'x = 2,04\ny = 2,55');
  click(1.6, 2);
  assert.equal(output.textContent, 'x = 1,6\ny = 2');
  click(2.541);
  assert.equal(output.textContent, 'x = 2,54\ny = 3,18');
  a.setting('showMinorGrid', true);
  click(2.04, 3.1);
  assert.equal(output.textContent, 'x = 2,4\ny = 3');
  click(2.54);
  assert.equal(output.textContent, 'x = 2,5\ny = 3,13');
  a.run('I18n.setLanguage("en")');
  assert.equal(output.textContent, 'x = 2.5\ny = 3.13');
  a.setting('showGrid', false);
  click(2.04, 4);
  assert.equal(output.textContent, 'x = 3.2\ny = 4');
  a.elements.traceBtn.emit('click');
  assert.equal(output.hidden, true);
});

test('Trace chooses the closer branch and rejects a vertical asymptote', async () => {
  const a = boot();
  await a.run('startupReady');
  a.run('globalThis.curve = { ...currentTraceGeometry, fitFn: x => (x - 5) ** 2 }');
  for (const [click, expected] of [[4.4, 3], [5.6, 7]]) {
    const x = a.run('traceClickX(curve.sx(' + click + '), curve.sy(4), curve, appState.chart, true)');
    assert(Math.abs(x - expected) < 1e-10);
  }
  a.run('curve.fitFn = x => 1 / (x - 5)');
  assert.equal(a.run('nearestTraceIntersection(4, 0, curve)'), null);
});

test('Jurassic Plot link loads the illustrated theme with an opaque export palette', async () => {
  const a = boot('index.html', 'https://example.test/#jurassic-plot');
  await a.run('startupReady');
  assert.equal(a.elements.themeSelect.value, 'jurassic-plot');
  assert.equal(a.elements.brandName.textContent, 'Jurassic Plot');
  assert.equal(a.run('THEMES[activeTheme].transparentChart'), true);
  assert.match(a.run('CHART_PALETTES[activeTheme].background'), /^#[0-9a-f]{6}$/i);
});

test('Tangent follows the trace point, survives sharing and switches off for straight lines', async () => {
  const a = boot();
  await a.run('startupReady');
  const { tangentBtn, traceBtn, traceCoordinates } = a.elements;
  assert.equal(tangentBtn.hidden, true);
  a.setting('fitType', 'quadratic');
  assert.equal(tangentBtn.hidden, true);
  a.input(0, 'x', '2'); a.input(0, 'y', '4');
  a.input(1, 'x', '3'); a.input(1, 'y', '9');
  assert.equal(tangentBtn.hidden, false);
  traceBtn.emit('click');
  a.run('appState.trace.x = 2; draw()');
  tangentBtn.emit('click');
  assert.equal(traceCoordinates.textContent, 'x = 2\ny = 4\nk = 4');
  assert.equal(a.run('validateSnapshot(createSnapshot()).trace.tangent'), true);
  traceBtn.emit('click');
  assert.equal(traceCoordinates.textContent, 'x = 2\ny = 4');
  tangentBtn.emit('click');
  a.setting('fitType', 'linear');
  assert.equal(tangentBtn.hidden, true);
  assert.equal(traceCoordinates.hidden, true);
  assert.equal(a.run('appState.trace.enabled'), false);
  a.setting('fitType', 'proportional');
  assert.equal(tangentBtn.hidden, true);
});

test('Tangent slopes use unrounded nonlinear fits including vertical and horizontal tangents', () => {
  const a = boot();
  const slope = (type, f, x, options = {}) => {
    const data = [1, 2, 3, 4].map(x => ({ x, y: f(x) }));
    const fit = a.run('calculateFit(' + JSON.stringify(data) + ',' + JSON.stringify({ type, ...options }) + ')');
    return fit.derivative(x, fit.evaluate(x));
  };
  const near = (value, expected) => assert(Math.abs(value - expected) < 1e-9);
  near(slope('quadraticGeneral', x => (x-2)**2, 2), 0);
  near(slope('cubic', x => x**3 - x, 2, {throughOrigin:true}), 11);
  near(slope('sqrt', x => 2*Math.sqrt(x), 4), 0.5);
  assert.equal(slope('sqrt', Math.sqrt, 0), Infinity);
  near(slope('inverse', x => 4/x, 2), -1);
  near(slope('power', x => x**3, 2), 12);
  near(slope('power', x => x**2, 0, {fixExponent:true, exponent:'2'}), 0);
  for (const type of ['exponentialE', 'exponentialQ']) {
    for (const fixInitialValue of [true, false]) {
      near(slope(type, x => 2**x, 2, {fixInitialValue}), 4*Math.log(2));
    }
  }
});

for (const tool of ['traceBtn', 'tangentBtn']) {
  test(tool + ' previews, pins, releases and clears the point on pointer exit', async () => {
    const a = boot();
    await a.run('startupReady');
    a.run(`window.requestAnimationFrame = cb => { window.frame = cb; return 1; };
      window.cancelAnimationFrame = () => { window.frame = null; };`);
    a.input(0, 'x', '2'); a.input(0, 'y', '4');
    a.setting('fitType', 'quadratic');
    const { chart, traceCoordinates } = a.elements;
    const rect = chart.getBoundingClientRect();
    const at = (x, y = 1) => ({
      pointerType: 'mouse',
      clientX: rect.left + rect.width * a.run('currentTraceGeometry.sx(' + x + ') / currentTraceGeometry.cssWidth'),
      clientY: rect.top + rect.height * a.run('currentTraceGeometry.sy(' + y + ') / currentTraceGeometry.cssHeight')
    });
    const move = (x, y) => {
      chart.emit('pointermove', at(x, y));
      a.run('window.frame?.(); window.frame = null');
    };
    a.elements[tool].emit('click');
    move(2.01);
    assert.equal(traceCoordinates.textContent, 'x = 2\ny = 4' + (tool === 'tangentBtn' ? '\nk = 4' : ''));
    assert.equal(a.run('createSnapshot().trace.x'), null);
    move(2, 9);
    assert.equal(traceCoordinates.textContent, 'x = 3\ny = 9' + (tool === 'tangentBtn' ? '\nk = 6' : ''));
    move(2, 16.03);
    assert.equal(a.run('currentTraceGeometry.point.y'), 16);
    a.setting('showGrid', false);
    move(2, 12.25);
    assert.equal(traceCoordinates.textContent, 'x = 3,5\ny = 12,3' + (tool === 'tangentBtn' ? '\nk = 7' : ''));
    a.setting('showGrid', true);
    move(3);
    assert.equal(a.run('currentTraceGeometry.point.x'), 3);
    chart.emit('click', at(2, 9));
    move(2);
    chart.emit('pointerleave');
    assert.equal(a.run('createSnapshot().trace.x'), 3);
    assert.equal(a.run('currentTraceGeometry.point.x'), 3);
    chart.emit('click', at(2));
    assert.equal(a.run('appState.trace.x'), null);
    move(1);
    assert.equal(a.run('currentTraceGeometry.point.x'), 1);
    chart.emit('pointermove', at(2));
    chart.emit('pointerleave');
    assert.equal(a.run('window.frame'), null);
    assert.equal(traceCoordinates.hidden, true);
    move(8);
    chart.emit('click', at(8));
    assert.equal(a.run('appState.trace.x'), null);
    move(2);
    a.elements[tool].emit('click');
    assert.equal(traceCoordinates.hidden, true);
  });
}

test('one logo image follows the theme and the page itself names no theme pictures', async () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /<img[^>]+src=/);
  const a = boot();
  await a.run('startupReady');
  const themes = JSON.parse(a.run('JSON.stringify(Object.entries(THEMES).map(([id, theme]) => [id, theme.logo]))'));
  assert(themes.some(([, logo]) => logo) && themes.some(([, logo]) => !logo));
  for (const [id, logo] of [...themes, ...themes.reverse()]) {
    a.run(`applyTheme("${id}")`);
    assert.equal(a.elements.themeLogo.hidden, !logo, id);
    assert.equal(a.elements.brandName.hidden, !!logo, id);
    if (!logo) continue;
    assert.equal(a.elements.themeLogo.getAttribute('src'), logo.src, id);
    assert.equal(a.elements.themeLogo.alt, logo.alt, id);
    assert(fs.existsSync(path.join(root, decodeURIComponent(logo.src))), logo.src);
  }
});

test('numbers accept a real minus sign and spaces between thousands, but nothing ambiguous', () => {
  const a = boot();
  const read = text => a.run(`parseNum(${JSON.stringify(text)})`);
  for (const [text, value] of [['\u22125', -5], ['\u2212 1,5', -1.5], ['1 000', 1000], ['1\u00a0234\u202f567,5', 1234567.5],
    ['1,5e\u22123', 0.0015], ['-12 000.25', -12000.25], ['7', 7]]) assert.equal(read(text), value, text);
  for (const text of ['1 5', '1 0000', '12 34 567', '5\u20136', '5 m', '1.000,5', '-']) assert(Number.isNaN(read(text)), text);
});

test('pasted cells that are not numbers are marked and reported', () => {
  const a = boot();
  a.cell(0, 'x').emit('paste', {clipboardData:{getData:()=> '1\t5 m\n\u22122\t1 000'}});
  assert.equal(a.cell(0, 'y').getAttribute('aria-invalid'), 'true');
  assert.notEqual(a.cell(1, 'x').getAttribute('aria-invalid'), 'true');
  assert(a.elements.tableCopyStatus.classList.contains('grid-warning'));
  assert.equal(a.run('prepareSeries(activeSeries()).points.length'), 1);
});

test('fits stay accurate for years, tiny and huge x values', () => {
  const a = boot();
  const worst = (xs, f, type, extra = {}) => a.run(`{
    const f = ${f}; const points = ${JSON.stringify(xs)}.map(x => ({x, y: f(x)}));
    const fit = calculateFit(points, ${JSON.stringify({ type, ...extra })});
    fit.error || Math.max(...points.map(p => Math.abs(fit.evaluate(p.x) - p.y) / (Math.abs(p.y) + 1)));
  }`);
  const years = [2000, 2005, 2010, 2015, 2020], tiny = [1e-7, 2e-7, 3e-7, 4e-7];
  for (const result of [worst(years, 'x => (x - 2010) ** 3', 'cubic'), worst(years, 'x => (x - 2010) ** 2', 'quadraticGeneral'),
    worst(years, 'x => 2 * x * x - 3 * x', 'quadraticGeneral', { throughOrigin: true }),
    worst(tiny, 'x => 2e6 * x', 'proportional'), worst(tiny, 'x => Math.exp(1e6 * x)', 'exponentialE'),
    worst([1e7, 2e7, 3e7], 'x => 3e7 / x', 'inverse')]) assert(result < 1e-9, String(result));
  assert.equal(a.run('calculateFit([1,2,3,4,5].map(x => ({x, y: 2*x+1})), {type:"cubic"}).equation'), 'y = 0x³ + 0x² + 2x + 1');
  assert(a.run('calculateFit([{x:1,y:1},{x:1,y:2},{x:2,y:3}], {type:"quadraticGeneral"}).error'));
  assert(a.run('calculateFit([{x:0.1,y:1},{x:0.1,y:2},{x:0.1,y:3}], {type:"linear"}).error'));
});

test('fitted curves reach the edges of the plot', () => {
  const a = boot();
  const draw = (f, yMin = 0) => {
    a.commands.length = 0;
    a.run(`drawFitCurve(ctx, {xMin:0,xMax:10,yMin:${yMin},yMax:20,sx:x=>x,sy:y=>y}, ${f})`);
    return a.commands.filter(c => c[0] === 'moveTo' || c[0] === 'lineTo');
  };
  assert(Math.abs(draw('x => 500 * x').at(-1)[2] - 20) < 1e-6);
  const steep = draw('x => 1e4 * (x - 5.01)');
  assert(Math.abs(steep[0][2]) < 1e-6 && Math.abs(steep.at(-1)[2] - 20) < 1e-6);
  assert.equal(draw('x => x > 5 ? NaN : 3').at(-1)[1], 5);
  const flat = draw('x => 20 + (x > 5 ? 1e-13 : 0)');
  assert.equal(flat.length, 401);
  assert(flat.every(c => c[2] <= 20));
});

test('copied image is enlarged on small screens and never reduced on sharp ones', async () => {
  for (const [ratio, width] of [[1, 1400], [3, null]]) {
    const a = boot();
    a.run(`window.devicePixelRatio = ${ratio}`);
    const screen = Math.round(ratio * a.run('(() => { const v = chartViewport(), { margin } = calculateChartLayout(v, appState.chart); return v.cssWidth + margin.left - margin.right; })()'));
    await a.run('createChartImage("cyberpunk")');
    assert.equal(a.exportCanvases.at(-1).width, width ?? screen);
    assert(width ? screen < width : screen > 1400);
  }
});

test('a hidden series and its fit leave the chart, exports and legend, and stay hidden in shared links', async () => {
  const a = boot();
  await a.run('startupReady');
  a.input(0, 'x', '1'); a.input(0, 'y', '2'); a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'linear');
  a.elements.addSeriesBtn.emit('click');
  a.input(0, 'x', '3'); a.input(0, 'y', '5');
  const drawn = () => { a.commands.length = 0; a.run('draw()');
    return { points: a.commands.filter(c => c[0] === 'arc').length, text: a.commands.filter(c => c[0] === 'fillText').map(c => c[1]) }; };
  assert.equal(a.elements.showSeries.checked, true);
  assert.equal(drawn().points, 3);
  a.run('selectSeries("series-1")');
  a.elements.showSeries.checked = false; a.elements.showSeries.emit('change');
  const hidden = drawn();
  assert.equal(hidden.points, 1);
  assert(!hidden.text.includes('Datasarja 1') && hidden.text.includes('Datasarja 2'));
  a.exportCommands.length = 0;
  await a.run('createChartImage()');
  assert.equal(a.exportCommands.filter(c => c[0] === 'arc').length, 1);

  const b = boot('index.html', await a.run('createShareURL()'));
  await b.run('startupReady');
  assert.equal(b.run('JSON.stringify(appState.series.map(s => s.hidden))'), '[true,false]');
  assert.equal(b.elements.showSeries.checked, false);
  assert.equal(b.run('prepareSeries(appState.series[0]).points.length'), 2);

  a.run('selectSeries("series-2")');
  assert.equal(a.elements.showSeries.checked, true);
  a.run('window.confirm = () => true');
  a.elements.removeSeriesBtn.emit('click');
  assert.equal(a.run('appState.series.length'), 1);
  assert.equal(drawn().points, 2);
});

test('a series can leave the legend while its points and chosen equation stay', async () => {
  const a = boot();
  await a.run('startupReady');
  a.input(0, 'x', '1'); a.input(0, 'y', '2'); a.input(1, 'x', '2'); a.input(1, 'y', '4');
  a.setting('fitType', 'proportional');
  a.elements.addSeriesBtn.emit('click');
  a.input(0, 'x', '3'); a.input(0, 'y', '5');
  a.run('selectSeries("series-1")');
  const drawn = b => { b.commands.length = 0; b.run('draw()');
    return { points: b.commands.filter(c => c[0] === 'arc').length, text: b.commands.filter(c => c[0] === 'fillText').map(c => c[1]).join('|') }; };
  assert.equal(a.elements.showLegend.checked, true);
  assert(!(await a.run('createShareURL()')).includes('undefined') && !a.run('JSON.stringify(createSnapshot())').includes('hideLegend'));
  a.elements.showLegend.checked = false; a.elements.showLegend.emit('change');
  let now = drawn(a);
  assert.equal(now.points, 3);
  assert(!now.text.includes('Datasarja 1') && now.text.includes('Datasarja 2'));
  a.setting('showFitEquation', true);
  now = drawn(a);
  assert(!now.text.includes('Datasarja 1') && now.text.includes('y ='));
  const b = boot('index.html', await a.run('createShareURL()'));
  await b.run('startupReady');
  assert.equal(b.elements.showLegend.checked, false);
  assert(!drawn(b).text.includes('Datasarja 1'));
  b.run('selectSeries(appState.series[1].id)');
  assert.equal(b.elements.showLegend.checked, true);
});

test('points can be hidden only while a fitted curve shows', async () => {
  const a = boot();
  await a.run('startupReady');
  const points = b => { b.commands.length = 0; b.run('draw()'); return b.commands.filter(c => c[0] === 'arc').length; };
  const field = b => b.elements.hidePointsField.style.display;
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  assert.equal(field(a), 'none');
  a.setting('fitType', 'linear');
  assert.equal(field(a), 'none'); // one point is not enough for a line
  a.input(1, 'x', '2'); a.input(1, 'y', '4');
  assert.equal(field(a), 'flex');
  assert.equal(a.elements.hidePoints.checked, false);
  assert.equal(points(a), 2);
  assert(!a.run('JSON.stringify(createSnapshot())').includes('hidePoints'));
  a.setting('hidePoints', true);
  assert.equal(points(a), 0);
  assert(a.commands.some(c => c[0] === 'lineTo'));
  const b = boot('index.html', await a.run('createShareURL()'));
  await b.run('startupReady');
  assert.equal(b.elements.hidePoints.checked, true);
  assert.equal(points(b), 0);
  a.input(1, 'x', '');
  assert.equal(field(a), 'none');
  assert.equal(points(a), 1);
  a.input(1, 'x', '2');
  assert.equal(points(a), 0);
  a.setting('fitType', 'none');
  assert.equal(points(a), 2);
});

test('negative numbers show an en dash and can be typed back', async () => {
  const a = boot();
  await a.run('startupReady');
  assert.deepEqual(JSON.parse(a.run('JSON.stringify([fmt(-2.5), fmt(-3e-7), fmt(4), fmt(-0)])')), ['–2,5', '–3e–7', '4', '0']);
  assert.equal(a.run('parseNum(fmt(-3e-7))'), -3e-7);
  a.setting('xMin', '-4');
  a.commands.length = 0; a.run('draw()');
  const text = a.commands.filter(c => c[0] === 'fillText').map(c => String(c[1]));
  assert(text.includes('–4') && !text.some(value => /-\d/.test(value)));
});

test('Ctrl+A selects the whole x range only with the pointer on the chart and outside text fields', async () => {
  const a = boot();
  await a.run('startupReady');
  const press = (extra = '') => a.run(`(() => { let stopped = false;
    window.emit('keydown', { key: 'a', ctrlKey: true, preventDefault: () => { stopped = true; } ${extra} }); return stopped; })()`);
  const range = () => a.run('JSON.stringify(activeSeries().fit.range)');
  assert.equal(press(), false);
  assert.equal(range(), 'null');
  a.elements.chart.emit('pointermove', { pointerType: 'mouse', pointerId: 1, clientX: 400, clientY: 300 });
  assert.equal(press(', target: { closest: () => ({}) }'), false);
  assert.equal(range(), 'null');
  assert.equal(press(), true);
  assert.equal(range(), '{"min":0,"max":10}');
  a.run('setFitRange(null)');
  a.elements.chart.emit('pointerleave');
  assert.equal(press(), false);
  assert.equal(range(), 'null');
});

test('a selected range shows two significant digits, more only when its ends would look the same', async () => {
  const a = boot();
  await a.run('startupReady');
  const show = (min, max) => Object.values(JSON.parse(a.run(`JSON.stringify(formatRange({ min: ${min}, max: ${max} }))`))).join(' ');
  assert.equal(show(2.134, 7.861), '2,1 7,9');
  assert.equal(show(-0.4567, 10), '–0,46 10');
  assert.equal(show(1210, 1240), '1210 1240');
});

test('a quartic polynomial fits, can pass through the origin and travels in links', async () => {
  const a = boot();
  await a.run('startupReady');
  const f = x => 0.5 * x ** 4 - 2 * x ** 3 + x + 3;
  const fit = (fn, xs, extra = '') => a.run(`calculateFit(${JSON.stringify(xs.map(x => ({ x, y: fn(x) })))}, { type: 'quartic' ${extra} })`);
  const near = (value, expected) => assert(Math.abs(value - expected) < 1e-8 * Math.max(1, Math.abs(expected)), `${value} ${expected}`);
  const result = fit(f, [-2, -1, 0, 1, 3, 5]);
  assert.equal(result.equation, 'y = 0,5x⁴ – 2x³ + 0x² + 1x + 3');
  assert.equal(result.model, 'y = ax⁴ + bx³ + cx² + dx + e');
  near(result.evaluate(4), f(4));
  near(result.derivative(4), 2 * 4 ** 3 - 6 * 4 ** 2 + 1);
  const years = x => (x - 2010) ** 4;
  near(fit(years, [2000, 2005, 2010, 2015, 2020]).evaluate(2018), 4096);
  const origin = fit(x => x ** 4 - x, [1, 2, 3, 4], ', throughOrigin: true');
  assert.equal(origin.evaluate(0), 0);
  near(origin.evaluate(5), 620);
  assert.match(fit(f, [0, 1, 2, 3]).error, /5/);
  assert.match(fit(f, [1, 2, 3], ', throughOrigin: true').error, /4/);

  [0, 1, 2, 3, 4].forEach((x, i) => { a.input(i, 'x', String(x)); a.input(i, 'y', String(f(x))); });
  a.setting('fitType', 'quartic');
  assert.equal(a.elements.originConstraintField.style.display, 'block');
  const b = boot('index.html', await a.run('createShareURL()'));
  await b.run('startupReady');
  assert.equal(b.elements.fitType.value, 'quartic');
});

test('the area under a fitted curve has a range of its own', async () => {
  const area = (a, f, min, max, breaks = '[]') => a.run(`signedArea({ evaluate: ${f}, discontinuities: ${breaks} }, { min: ${min}, max: ${max} })`);
  const a = boot();
  await a.run('startupReady');
  const near = (value, expected) => assert(Math.abs(value - expected) <= 1e-7 * Math.max(1, Math.abs(expected)), `${value} ${expected}`);
  near(area(a, 'x => 2 * x + 1', 0, 10), 110);
  near(area(a, 'x => x ** 3 - 4', -1, 3), 4);
  near(area(a, 'x => Math.sqrt(x)', 0, 9), 18);
  near(area(a, 'x => 3 / x', 1, 10, '[0]'), 3 * Math.log(10));
  near(area(a, 'x => -5', 0, 2), -10);
  assert.equal(area(a, 'x => x - 5', 0, 10), 0);
  assert.equal(area(a, 'x => 3 / x', 0, 10, '[0]'), null);
  assert.equal(area(a, 'x => Math.sqrt(x)', -1, 4), null);

  const { areaBtn, traceCoordinates, chart, fitRangeField } = a.elements;
  const at = x => ({ pointerType: 'mouse', button: 0, pointerId: 1,
    clientX: 800 * a.run(`currentTraceGeometry.sx(${x}) / currentTraceGeometry.cssWidth`),
    clientY: 600 * a.run('currentTraceGeometry.sy(5) / currentTraceGeometry.cssHeight') });
  const drag = (from, to) => { chart.emit('pointerdown', at(from)); chart.emit('pointermove', at((from + to) / 2));
    chart.emit('pointermove', at(to)); chart.emit('pointerup', at(to)); chart.emit('click', at(to)); };
  const get = key => JSON.parse(a.run(`JSON.stringify(activeSeries().fit.${key})`));
  const equation = () => a.run('prepareSeries(activeSeries()).fit.equation');
  assert.equal(areaBtn.hidden, true);
  [[0, 0], [4, 8], [8, 16], [10, 5]].forEach(([x, y], i) => { a.input(i, 'x', String(x)); a.input(i, 'y', String(y)); });
  a.setting('fitType', 'linear');
  assert.equal(areaBtn.hidden, false);
  assert.equal(traceCoordinates.hidden, true);
  assert.equal(get('area'), null);
  const before = equation();
  areaBtn.emit('click');
  assert.deepEqual(get('area'), { min: 0, max: 10 });
  drag(2, 6); // The area has its own range: the fit stays as it was.
  assert(Math.abs(get('area').min - 2) < 0.02 && Math.abs(get('area').max - 6) < 0.02);
  assert.equal(get('range'), null);
  assert.equal(fitRangeField.hidden, true);
  assert.equal(equation(), before);
  chart.emit('pointerdown', at(1)); chart.emit('pointermove', at(9)); chart.emit('pointercancel', at(9));
  assert(Math.abs(get('area').max - 6) < 0.02, 'a cancelled drag restores the area');
  chart.emit('pointerdown', at(3)); chart.emit('pointerup', at(3)); chart.emit('click', at(3));
  assert.deepEqual(get('area'), { min: 0, max: 10 });
  areaBtn.emit('click');
  assert.equal(get('area'), null);
  assert.equal(traceCoordinates.hidden, true);

  a.run('setFitRange({ min: 0, max: 8 })'); // An existing fit range is where the area starts.
  areaBtn.emit('click');
  assert.equal(traceCoordinates.textContent, '0 ≤ x ≤ 8\nA = 64');
  a.run('setRange("area", { min: 0, max: 5 })');
  assert.equal(traceCoordinates.textContent, '0 ≤ x ≤ 5\nA = 25');
  assert.deepEqual(get('range'), { min: 0, max: 8 });
  const b = boot('index.html', await a.run('createShareURL()'));
  await b.run('startupReady');
  assert.equal(b.elements.traceCoordinates.textContent, '0 ≤ x ≤ 5\nA = 25');
  assert.equal(b.run('JSON.stringify(activeSeries().fit.range)'), '{"min":0,"max":8}');
  a.setting('fitType', 'none');
  assert.equal(areaBtn.hidden, true);
  assert.equal(traceCoordinates.hidden, true);
  drag(1, 4);
  assert(Math.abs(get('range').max - 4) < 0.02, 'without a curve a drag limits the fit');
});

test('the copied image centers the plot without changing its shape', async () => {
  const a = boot();
  await a.run('startupReady');
  const [screen, copy] = JSON.parse(await a.run(`(async () => {
    const draw = renderChart, seen = [];
    renderChart = (ctx, viewport, chart, ...rest) => { seen.push(calculateChartLayout(viewport, chart)); return draw(ctx, viewport, chart, ...rest); };
    try { await createChartImage('light'); } finally { renderChart = draw; }
    return JSON.stringify([calculateChartLayout(chartViewport(), appState.chart), seen[0]]);
  })()`));
  assert(Math.abs(copy.plotW - screen.plotW) < 1e-6 && Math.abs(copy.plotH - screen.plotH) < 1e-6);
  assert.equal(copy.margin.left, copy.margin.right);
});

test('a failed fit blames the range only when it works without the range', async () => {
  const a = boot();
  const error = (range, ys, type = 'linear') => a.run(`(() => {
    const series = activeSeries();
    series.rows = ${JSON.stringify(ys)}.map((y, i) => createDataRow(String(i + 1), y));
    series.fit.type = '${type}';
    series.fit.range = ${JSON.stringify(range)};
    return prepareSeries(series).fit.error;
  })()`);
  const message = key => a.run(`t('${key}')`);
  const narrow = { min: 3.3, max: 5.9 };
  assert.equal(error(narrow, ['2', '4', '7', '9', '', '']), message('error.fitRange'));
  assert.equal(error(null, ['2', '4', '7', '9', '', '']), null);
  assert.equal(error({ min: 0, max: 9 }, ['2', '4', '7', '9', '', '']), null);
  assert.equal(error(null, ['2']), message('error.linearDistinct'));
  assert.equal(error(narrow, ['', '', '', '9']), message('error.linearDistinct'), 'clearing the range would not help');
  assert.equal(error(narrow, ['2', '4', '7', '-9', '-3'], 'exponentialE'), message('error.fitRange'));
});

test('dragging on the chart limits the fit to an x range that clicks, clearing and links respect', async () => {
  const a = boot();
  await a.run('startupReady');
  [[1, 1], [2, 2], [3, 3], [6, 10], [8, 2]].forEach(([x, y], i) => { a.input(i, 'x', String(x)); a.input(i, 'y', String(y)); });
  a.setting('fitType', 'linear');
  const { chart, fitRangeField, clearFitRange, traceBtn } = a.elements;
  const at = (x, y = 5) => ({ pointerType: 'mouse', button: 0, pointerId: 1,
    clientX: 800 * a.run(`currentTraceGeometry.sx(${x}) / currentTraceGeometry.cssWidth`),
    clientY: 600 * a.run(`currentTraceGeometry.sy(${y}) / currentTraceGeometry.cssHeight`) });
  const drag = (from, to) => { chart.emit('pointerdown', at(from)); chart.emit('pointermove', at((from + to) / 2));
    chart.emit('pointermove', at(to)); chart.emit('pointerup', at(to)); chart.emit('click', at(to)); };
  const range = () => a.run('activeSeries().fit.range');
  const slope = () => a.run('prepareSeries(activeSeries()).fit.parameters.k');

  chart.emit('pointermove', at(5));
  assert.equal(chart.style.cursor, 'crosshair');
  assert(Math.abs(slope() - 1) > 0.1);
  drag(4, 0.5); // Right to left works too.
  assert(Math.abs(range().min - 0.5) < 0.02 && Math.abs(range().max - 4) < 0.02);
  assert(Math.abs(slope() - 1) < 1e-9);
  assert.equal(fitRangeField.hidden, false);

  const b = boot('index.html', await a.run('createShareURL()'));
  await b.run('startupReady');
  assert.equal(b.run('JSON.stringify(activeSeries().fit.range)'), JSON.stringify(range()));

  chart.emit('pointerdown', at(5)); chart.emit('pointermove', at(9)); chart.emit('pointercancel', at(9));
  assert(Math.abs(range().max - 4) < 0.02, 'a cancelled drag restores the range');

  traceBtn.emit('click');
  drag(0, 7);
  assert.equal(a.run('appState.trace.x'), null, 'a drag does not pin the trace point');
  chart.emit('click', at(2));
  assert.notEqual(a.run('appState.trace.x'), null);
  assert(range(), 'pinning a point keeps the range');
  traceBtn.emit('click');
  chart.emit('click', at(2));
  assert.equal(range(), null);
  drag(1, 4); clearFitRange.emit('click');
  assert.equal(range(), null);
  assert.equal(fitRangeField.hidden, true);
  assert(!JSON.stringify(a.run('createSnapshot()')).includes('range'));
});

test('a link asks before it replaces entered data and declining keeps everything', async () => {
  for (const kind of ['full', 'axes', 'math']) {
    const a = boot();
    await a.run('startupReady');
    a.run(`globalThis.prompts = []; globalThis.answer = false;
      window.confirm = message => { prompts.push(message); return answer; };
      window.history = {replaceState(state, title, url) { window.location = new URL(url, window.location); }};`);
    const link = kind === 'math' ? 'https://example.test/fuzzplot/#math' : await a.run(`createShareURL(${kind === 'axes' ? '"axes"' : ''})`);
    const open = () => a.run(`(() => { const oldURL = window.location.href; window.location = new URL(${JSON.stringify(link)}); return window.events.hashchange[0]({oldURL}); })()`);
    await open();
    assert.equal(a.run('prompts.length'), 0, 'an empty table needs no question');
    a.input(0, 'x', '1'); a.input(0, 'y', '2');
    a.run('window.location = new URL("https://example.test/fuzzplot/#dark"); applyTheme("dark")');
    const before = a.run('JSON.stringify(appState)');
    await open();
    assert.deepEqual([a.run('prompts.length'), a.run('prompts[0]')], [1, a.run('t("link.replaceConfirm")')]);
    assert.equal(a.run('JSON.stringify(appState)'), before);
    assert.equal(a.run('activeTheme'), 'dark');
    assert.equal(a.run('window.location.hash'), '#dark');
    assert.equal(a.elements.appShell.inert, false);
    a.run('answer = true');
    await open();
    assert.equal(a.run('prompts.length'), 2);
    assert.equal(a.run('hasEnteredData()'), false);
    assert.equal(a.run('activeTheme'), 'light');
  }
});

test('unchanged data from a link is replaced without a question, changed data is not', async () => {
  const a = boot();
  await a.run('startupReady');
  a.run('window.confirm = () => { throw new Error("Unexpected confirmation"); }');
  a.input(0, 'x', '1'); a.input(0, 'y', '2');
  const link = await a.run('createShareURL()');
  const b = boot('index.html', link);
  await b.run('startupReady');
  b.run('globalThis.prompts = 0; window.confirm = () => { prompts++; return true; }');
  await b.run('window.events.hashchange[0]()');
  assert.equal(b.run('prompts'), 0);
  b.input(0, 'y', '3');
  await b.run('window.events.hashchange[0]()');
  assert.equal(b.run('prompts'), 1);
  assert.equal(b.cell(0, 'y').value, '2');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('rubriikki.html');
const scripts = [...html.matchAll(/<script\s+src="(rubriikki\/[^"]+)"/g)].map(match => match[1]);

test('AI export uses the selected resolved rubric and exports identical text to clipboard and file', async () => {
  const elements = {};
  let copied, file, download;
  const get = id => elements[id] ??= {
    addEventListener() {}, remove() {}, before() {}, style: {}, classList: {add() {}},
    querySelector: get, showModal() { this.open = true; }
  };
  const ctx = vm.createContext({
    location: {protocol: 'file:'}, Blob, setTimeout: fn => fn(),
    URL: {createObjectURL(blob) { file = blob; return 'blob:test'; }, revokeObjectURL() {}},
    navigator: {clipboard: {writeText: async text => { copied = text; }}},
    document: {getElementById: get, querySelector: get,
      createElement: () => ({click() { download = this.download; }})}
  });
  const [, url, expected] = html.match(/<script\s+src="([^"]+)"\s+integrity="sha384-([^"]+)"/);
  const response = await fetch(url, {signal: AbortSignal.timeout(15000)});
  assert.equal(response.status, 200);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(require('node:crypto').createHash('sha384').update(bytes).digest('base64'), expected);
  for (const file of scripts) vm.runInContext(read(file), ctx, {filename: file});
  assert.throws(() => vm.runInContext('parseRubricYaml("")', ctx), /YAML-kirjasto ei latautunut/);
  vm.runInContext(bytes.toString('utf8'), ctx);
  ctx.source = 'penalty: true # flag\n0: 123';
  assert.equal(vm.runInContext('parseRubricYaml(source).penalty', ctx), 'true');
  assert.equal(vm.runInContext('parseRubricYaml(source)[0]', ctx), '123');
  for (const invalid of ['a: 1\na: 2', 'a: &a test\nb: *a']) {
    ctx.source = invalid;
    assert.throws(() => vm.runInContext('parseRubricYaml(source)', ctx), /Tarkista YAML/);
  }
  for (const id of ['student', 'notes', 'email', 'token']) get(id).value = 'PRIVATE_INPUT';
  ctx.shared = read('rubriikit/yhteiset.yaml');
  for (const name of JSON.parse(read('rubriikit/index.json'))) {
    ctx.source = read('rubriikit/' + name);
    const rubric = vm.runInContext(`(() => {
      const data = parseRubricYaml(source);
      resolveCriteria(data, parseRubricYaml(shared));
      const selected = getRubrics(data)[0];
      bindPromptExport(() => selected);
      return selected;
    })()`, ctx);
    get('export-prompt').onclick();
    assert.equal(get('prompt-dialog').open, true);
    const text = get('prompt-preview').value;
    assert(text.includes(rubric.title) && text.includes(rubric.gradeLevel));
    assert(!/PRIVATE_INPUT|\{rakenne\}|undefined/.test(text));
    assert(text.includes('Työselostuksen eheys ja johdonmukaisuus'));
    assert(text.includes('-5 p —'));
    for (const item of rubric.groups.flatMap(group => group.items)) {
      assert(text.includes(item.label));
      for (const line of [item.observe, item.guidance, ...Object.values(item.levels)]) {
        if (line) assert(text.includes(line), line);
      }
    }
    if (name === 'putoava-muffinivuoka.yaml') {
      assert(text.includes('Enimmäispistemäärä on 30 p.'));
      assert(text.includes('Mittauksen tavoite ja suoritus, Mittaustulokset, Johtopäätökset ja pohdinta'));
      assert(text.includes('29–30 p → 10'));
    }
    if (name === 'johdinlangan-resistanssi.yaml') assert(text.includes('lisäpisteet (enintään 2 p)'));
    await get('copy-prompt').onclick();
    get('save-prompt').onclick();
    assert.equal(copied, text);
    assert.equal(await file.text(), text);
    assert(download.endsWith('.txt'));
  }
});

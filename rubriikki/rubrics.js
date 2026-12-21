'use strict';

function parseRubricYaml(source) {
  if (!globalThis.jsyaml)
    throw Error('YAML-kirjasto ei latautunut. Tarkista verkkoyhteys ja lataa sivu uudelleen.');
  // Keep all rubric values, including bonus and penalty flags, as strings.
  try {
    return jsyaml.load(source, { schema: jsyaml.FAILSAFE_SCHEMA, maxAliases: 0, maxDepth: 8 });
  } catch (error) {
    const line = error.mark?.line;
    throw Error(
      (line == null ? '' : 'Rivi ' + (line + 1) + '. ') +
        'Tarkista YAML-tiedoston muoto. ' +
        (error.reason || error.message),
    );
  }
}

// Build and validate the rubric model, with no subject-specific rules in JS.
function getRubrics(data) {
  const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const entries = (v, name) => {
    if (!isMap(v) || !Object.keys(v).length) throw Error(`${name}: osio puuttuu tai on tyhjä.`);
    return Object.entries(v);
  };
  return entries(data.rubrics, 'rubrics').map(([title, sections]) => {
    // Keep grade level in the JSON sent to the Worker, outside the scored groups.
    const { luokka_aste, ...scoredSections } = sections;
    if (
      luokka_aste !== undefined &&
      (typeof luokka_aste !== 'string' || !luokka_aste.trim() || luokka_aste.length > 60)
    )
      throw Error(`${title}: tarkista luokka_aste.`);
    const groups = entries(scoredSections, title).map(([name, criteria]) => ({
      name,
      items: entries(criteria, name).map(([label, def]) => {
        const fields = entries(def, label);
        const penalty = def.penalty === 'true',
          bonus = def.bonus === 'true';
        if (penalty && bonus) throw Error(`${label}: vähennys ei voi olla lisäpiste.`);
        const points = fields
          .filter(([key]) => /^(0|-?[1-9]\d*)$/.test(key))
          .map(([key]) => Number(key))
          .sort((a, b) => a - b);
        if (penalty && (points.length < 2 || points.at(-1) !== 0 || points[0] < -5))
          throw Error(`${label}: valitse 0 ja vähintään yksi taso väliltä −5…−1.`);
        if (!penalty && (points.length < 2 || points[0] !== 0 || points.at(-1) > 20))
          throw Error(`${label}: anna 0 ja vähintään yksi muu pistetaso väliltä 1–20.`);
        const max = points.at(-1);
        for (const [key, value] of fields) {
          if (typeof value !== 'string' || !value.trim())
            throw Error(`${label}: ${key} ei ole tekstiä.`);
          if (
            !(/^(0|-?[1-9]\d*)$/.test(key) && points.includes(Number(key))) &&
            !['feedback', 'bonus', 'penalty', 'guidance', 'observe'].includes(key) &&
            !/^feedback_(0|-?[1-9]\d*)$/.test(key)
          )
            throw Error(`${label}: tuntematon avain ${key}.`);
          if (['bonus', 'penalty'].includes(key) && value !== 'true' && value !== 'false')
            throw Error(`${label}: ${key} on true tai false.`);
          if (key.startsWith('feedback_') && !points.slice(0, -1).includes(Number(key.slice(9))))
            throw Error(`${label}: ${key} ei vastaa vajaata pistetasoa.`);
        }
        return {
          label,
          max,
          bonus,
          penalty,
          guidance: def.guidance,
          observe: def.observe,
          optional: bonus || penalty,
          points: penalty ? points.reverse() : points,
          levels: Object.fromEntries(points.map((p) => [p, def[p]])),
          feedback: def.feedback || '',
          feedbackByLevel: Object.fromEntries(points.map((p) => [p, def[`feedback_${p}`]])),
        };
      }),
    }));
    const items = groups.flatMap((group) => group.items);
    const max = items.reduce((sum, item) => sum + (item.optional ? 0 : item.max), 0);
    const bonusMax = items.reduce((sum, item) => sum + (item.bonus ? item.max : 0), 0);
    return { title, groups, items, max, bonusMax, gradeLevel: luokka_aste };
  });
}

async function readAsset(name) {
  const res = await fetch('rubriikit/' + name, { cache: 'no-cache' });
  if (!res.ok) throw Error('HTTP ' + res.status);
  return res.text();
}

// Merge defaults before rendering and sending the selected rubric to the Worker.
function resolveCriteria(data, shared) {
  if (!shared) throw Error('Valitse mukaan myös yhteiset.yaml.');
  const { rakenne: defaultStructure, ...groups } = shared;
  for (const sections of Object.values(data.rubrics || {})) {
    const structure = sections.rakenne ?? defaultStructure;
    if (typeof structure !== 'string' || !structure.trim()) throw Error('Tarkista rakenne-rivi.');
    delete sections.rakenne;
    for (const [name, criteria] of Object.entries(groups)) {
      if (typeof criteria !== 'object') throw Error('Virheellinen yhteinen osio: ' + name);
      if (!Object.hasOwn(sections, name)) sections[name] = Object.create(null);
      const group = sections[name];
      for (const [label, fields] of Object.entries(criteria)) {
        if (Object.hasOwn(group, label)) continue;
        if (typeof fields !== 'object') throw Error('Virheellinen yhteinen kriteeri: ' + label);
        group[label] = Object.fromEntries(
          Object.entries(fields).map(([key, text]) => [
            key,
            text.replaceAll('{rakenne}', () => structure),
          ]),
        );
      }
    }
  }
}

async function readRubrics(files) {
  const commonName = 'yhteiset.yaml';
  const commonFile = files?.find((file) => file.name === commonName);
  const jobs = files?.filter((file) => file.name !== commonName);
  const names = jobs ? jobs.map((file) => file.name) : JSON.parse(await readAsset('index.json'));
  let shared;
  try {
    const source = files ? await commonFile?.text() : await readAsset(commonName);
    if (source !== undefined) shared = parseRubricYaml(source);
  } catch (e) {
    throw Error(commonName + ': ' + e.message);
  }
  if (!Array.isArray(names) || !names.length) throw Error('Rubriikkilista on tyhjä tai virheellinen.');
  const results = await Promise.allSettled(
    names.map(async (name, i) => {
      if (!files && !/^[a-z0-9_-]+[.]ya?ml$/i.test(name)) throw Error('Virheellinen tiedostonimi.');
      const source = jobs ? await jobs[i].text() : await readAsset(name);
      const data = parseRubricYaml(source);
      resolveCriteria(data, shared);
      const parsed = getRubrics(data);
      if (parsed.length !== 1) throw Error('Tiedostossa pitää olla yksi rubriikki.');
      return { ...parsed[0], rubric: data };
    }),
  );
  const errors = [];
  const loaded = [];
  results.forEach((result, i) => {
    if (result.status === 'rejected') errors.push(names[i] + ': ' + result.reason.message);
    else if (loaded.some((r) => r.title === result.value.title))
      errors.push(names[i] + ': nimi on jo käytössä.');
    else loaded.push(result.value);
  });
  if (!loaded.length) throw Error(errors.join(' '));

  return { loaded, errors };
}

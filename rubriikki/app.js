'use strict';

const localFile = location.protocol === 'file:';
const $ = (id) => document.getElementById(id);

function make(tag, className = '', text = '') {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

// Classic scripts also work when the page is opened directly from disk.
function startRubricApp() {
  let rubrics = [];
  let active = null;
  let items = [];
  let scores = [];
  let suggestions = [];
  let feedbackText = '';

  const getState = () => ({ active, items, scores, suggestions, feedbackText });
  bindPromptExport(() => active);
  bindFeedbackActions(getState);
  bindAssessment(getState, (rows) => {
    suggestions = rows;
    scores = rows.map((row) => row.score);
    update();
  });

  function showReasons() {
    document.querySelectorAll('.ai-reason').forEach((el, i) => {
      const row = suggestions[i];
      el.hidden = !row;
      if (el.hidden) {
        el.textContent = '';
        return;
      }
      const changed = scores[i] !== row.score;
      const label = changed ? 'Alkuperäinen ehdotus' : 'Ehdotus';
      el.replaceChildren(make('b', '', `${label} ${row.score} p`), ' · ' + row.reason);
    });
  }

  function renderRubric(index) {
    active = rubrics[index];
    items = active.items;
    scores = items.map(initialScore);
    const { max, bonusMax } = active;
    $('rubric-select').value = String(index);
    const limit = (q) => gradeCutoff(q, max).toLocaleString('fi-FI');
    $('grade-limits').textContent = `5− alkaen ${limit(19)} p (20 %) · 10 alkaen ${limit(40)} p`;
    $('rubric-title').textContent = active.title;
    document.title = active.title + ' – arviointi';
    $('rubric-subtitle').textContent =
      `Työselostuksen arviointi · ${max} pistettä${bonusMax ? ' + ' + bonusMax + ' lisäp.' : ''} · Valitse joka kohdasta kuvausta vastaava pistemäärä.`;
    $('rubric').replaceChildren();
    let n = 0;
    active.groups.forEach((g, gi) => {
      const section = make('div', 'section');
      const total = make('span', 'section-total');
      total.id = 'group' + gi;
      section.append(make('h2', '', g.name), total);
      $('rubric').append(section);
      g.items.forEach((item) => {
        const idx = n++,
          row = make('div', 'criterion'),
          buttons = make('div', 'choices');
        buttons.setAttribute('role', 'group');
        buttons.setAttribute('aria-label', item.label);
        item.points.forEach((p) => {
          const level = item.levels[p];
          const b = make('button', 'choice');
          b.type = 'button';
          b.append(
            make('span', 'choice-number', (item.bonus && p > 0 ? '+' : '') + p + ' p'),
            make('span', 'choice-desc', level),
          );
          b.dataset.penalty = String(item.penalty);
          b.dataset.value = p;
          b.dataset.partial = p > 0 && p < item.max;
          b.dataset.bonus = String(item.bonus);
          b.dataset.index = idx;
          b.setAttribute('aria-pressed', 'false');
          b.setAttribute('aria-label', `${item.label}: ${p} pistettä. ${level}`);
          b.onclick = () => {
            scores[idx] = scores[idx] === p ? initialScore(item) : p;
            update();
          };
          buttons.append(b);
        });
        row.append(make('strong', '', item.label), buttons, make('p', 'ai-reason'));
        $('rubric').append(row);
      });
    });
    update();
  }

  function update() {
    showReasons();
    if (!active) return;

    const summary = scoreSummary(items, scores, active.max);
    const { sum, done, required, suffix, grade, max } = summary;
    $('score').replaceChildren(
      document.createTextNode(sum + ' '),
      make('span', '', `/ ${max} p${suffix}`),
    );
    $('bar').style.width = `${max ? Math.min(100, (sum / max) * 100) : 0}%`;
    $('pct').textContent = `${max ? Math.round((sum / max) * 100) : 0} %`;
    $('progress').textContent = `${done}/${required} arvioitu`;
    $('grade').textContent = done === required ? 'Valmis' : 'Kesken';
    $('school-grade').textContent = grade;
    document
      .querySelectorAll('.choice')
      .forEach((b) =>
        b.setAttribute(
          'aria-pressed',
          String(scores[Number(b.dataset.index)] === Number(b.dataset.value)),
        ),
      );

    feedbackText = updateFeedback(active, items, scores, summary);
  }

  function hasAssessment() {
    return (
      scores.some((s, i) => (items[i].optional ? s !== 0 : s !== null)) ||
      $('notes').value ||
      $('student').value ||
      $('email').value
    );
  }

  function clearStudent() {
    suggestions = [];
    $('pdf').value = '';
    pdfStatus('');
    $('student').value = '';
    $('notes').value = '';
    $('email').value = '';
    $('emailStatus').textContent = '';
  }
  $('rubric-select').onchange = () => {
    const index = Number($('rubric-select').value);
    if (
      hasAssessment() &&
      !confirm('Rubriikin vaihtaminen tyhjentää nykyisen arvioinnin. Jatketaanko?')
    ) {
      $('rubric-select').value = String(rubrics.indexOf(active));
      return;
    }
    clearStudent();
    renderRubric(index);
  };
  $('full').onclick = () => {
    items.forEach((it, i) => {
      if (!it.bonus) scores[i] = it.max;
    });
    update();
  };
  $('reset').onclick = () => {
    if (hasAssessment() && !confirm('Tyhjennetäänkö nykyinen arviointi?')) return;
    scores = items.map(initialScore);
    clearStudent();
    update();
    $('student').focus();
  };
  ['student', 'notes', 'detail'].forEach((id) => $(id).addEventListener('input', update));
  async function loadRubrics(files) {
    const error = $('data-error');
    error.hidden = true;
    if (!active) $('rubric-subtitle').textContent = 'Ladataan rubriikkeja…';
    try {
      const { loaded, errors } = await readRubrics(files);
      rubrics = loaded;
      if (errors.length) {
        error.textContent = 'Osa rubriikeista jäi lataamatta. ' + errors.join(' ');
        error.hidden = false;
      }
      $('rubric-select').replaceChildren();
      rubrics.forEach((rubric, i) => {
        const option = make('option', '', rubric.title);
        option.value = i;
        $('rubric-select').append(option);
      });
      clearStudent();
      renderRubric(0);
      document.querySelector('main').classList.remove('loading');
    } catch (e) {
      if (!active) $('rubric-subtitle').textContent = '';
      error.hidden = false;
      error.textContent = 'Rubriikkeja ei voitu ladata. ' + e.message;
    }
  }
  if (localFile) {
    $('local-rubrics').hidden = false;
    $('rubric-files').onchange = async (e) => {
      const input = e.target,
        files = Array.from(input.files);
      input.value = '';
      if (
        !files.length ||
        (hasAssessment() && !confirm('Rubriikkien vaihtaminen tyhjentää arvioinnin. Jatketaanko?'))
      )
        return;
      input.disabled = true;
      await loadRubrics(files);
      input.disabled = false;
    };
  } else {
    loadRubrics();
  }
}
startRubricApp();

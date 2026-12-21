'use strict';

// GitHub Pages: set the HTTPS origin printed by wrangler deploy, without /evaluate.
const WORKER_ORIGIN = 'https://rubriikki-backend.rubriikki.workers.dev';
const localUI = location.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(location.hostname);

function pdfStatus(message, error = false) {
  $('pdf-status').textContent = message;
  $('pdf-status').classList.toggle('error', error);
}

// The Worker validates scores and reasons. Match its rows to the displayed rubric.
function assessmentRows({ rubric, criteria }, active) {
  const { items } = active;
  if (
    rubric !== active.title ||
    !Array.isArray(criteria) ||
    criteria.length !== items.length ||
    criteria.some((row, i) => row.id !== 'c' + i || row.criterion !== items[i].label)
  )
    throw Error('Vastaus ei vastaa valittua rubriikkia. Aiemmat pisteet säilyivät.');
  return criteria;
}

async function assessmentError(res) {
  const errors = {
    400: 'Tarkista PDF ja rubriikin sisältö.',
    401: localUI ? 'Käynnistä paikallinen palvelu komennolla npm run dev:ui.' : 'Tarkista PIN-koodi.',
    404: 'Arviointipalvelua ei löydy tästä osoitteesta.',
    413: 'Tiedosto on liian suuri.',
    429: 'Tarkista API-saldo ja käyttörajat.',
    503: 'Arviointipalvelun tunnuksia ei ole asetettu.',
  };
  const { error, retry_after } = await res.json().catch(() => ({}));
  const messages = {
    pin_limit: 'Liian monta yritystä. Odota minuutti ennen uutta arviointia.',
    provider_auth: 'OpenAI ei hyväksynyt API-avainta. Tarkista palvelimen avain.',
    provider_forbidden: 'OpenAI esti pyynnön. Tarkista projektin käyttöoikeudet.',
    credit_balance_exhausted:
      'OpenAI-tilin ennakkoon maksettu saldo on loppunut. Tarkista API-laskutus.',
    organization_spend_limit_exceeded:
      'Organisaation API-kuluraja täyttyi. Tarkista organisaation rajat.',
    project_spend_limit_exceeded: 'Projektin API-kuluraja täyttyi. Tarkista projektin asetukset.',
    api_key_spend_limit_exceeded: 'API-avaimen kuukausiraja täyttyi. Tarkista avaimen asetukset.',
    organization_usage_limit_exceeded:
      'Organisaation API-käyttöraja täyttyi. Tarkista organisaation käyttörajat.',
    rate_limited:
      retry_after > 0
        ? 'Tilapäinen pyyntöraja täyttyi. Yritä uudelleen ' + retry_after + ' sekunnin kuluttua.'
        : 'Pyyntöjen tai tekstimäärän nopeusraja täyttyi. Odota hetki ennen uutta yritystä.',
    unknown_limit: 'OpenAI rajoitti käyttöä. Tarkista API-saldo ja käyttörajat.',
    quota_exceeded: 'OpenAI-projektin saldo tai käyttöraja on loppunut. Tarkista API-laskutus.',
    model_not_found: 'Valittu malli ei ole tämän projektin käytettävissä.',
    provider_connection: 'Yhteys OpenAI-palveluun epäonnistui.',
    provider_timeout: 'OpenAI ei vastannut ajoissa. Yritä uudelleen.',
    provider_bad_request: 'OpenAI hylkäsi arviointipyynnön. Tarkista PDF ja mallin asetukset.',
    invalid_json_schema: 'OpenAI ei hyväksynyt arvioinnin vastausmuotoa.',
    context_length_exceeded: 'Aineisto on liian pitkä mallille. Kokeile lyhyempää PDF:ää.',
    invalid_rubric_or_title: 'Rubriikin nimi tai pistetasot eivät kelpaa.',
    invalid_pdf: 'PDF-tiedostoa ei voitu lukea. Tarkista tiedosto ja sen suojaus.',
    incomplete: 'Mallin vastaus jäi kesken. Pisteitä ei muutettu.',
    invalid_assessment: 'Mallin vastaus ei vastannut rubriikkia. Pisteitä ei muutettu.',
  };
  const message = messages[error] || errors[res.status] || 'Arviointi epäonnistui. Pisteet säilyivät.';

  return message + ' (HTTP ' + res.status + ')';
}

function configureAssessmentPanel() {
  if (localFile) {
    const panel = document.querySelector('.pdf-panel');
    panel.querySelector('.pdf-fields').style.display = 'none';
    panel.querySelector('small').textContent =
      'Voit arvioida käsin tässä tiedostossa. PDF-arviointi vaatii käynnissä olevan paikallisen palvelimen.';
    const link = make('a', 'primary', 'Avaa PDF-arviointi');
    link.href = 'http://127.0.0.1:8791/';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    panel.querySelector('small').before(link);
  }
  if (localUI || localFile) {
    $('token-field').remove();
    document.querySelector('.pdf-fields').classList.add('local');
  }
}

function assessmentInputError(file, token) {
  if (!file || !/\.pdf$/i.test(file.name) || !file.size)
    return 'Valitse PDF-tiedosto.';
  if (file.size > 5 * 1024 * 1024) return 'PDF saa olla enintään 5 Mt.';
  if (!localUI && !/^https:\/\/[a-z0-9.-]+$/i.test(WORKER_ORIGIN))
    return 'Arviointipalvelun osoitetta ei ole vielä asetettu.';
  if (!localUI && !/^[0-9]{6}$/.test(token))
    return 'Syötä opettajalta saamasi kuusinumeroinen PIN-koodi.';
  if (location.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(location.hostname))
    return 'Avaa rubriikki arviointipalvelun kautta PDF-arviointia varten.';
  return null;
}

async function requestAssessment(active, file, token) {
  const form = new FormData();
  form.set('pdf', file, 'report.pdf');
  form.set('rubric', JSON.stringify(active.rubric));
  form.set('title', active.title);

  const res = await fetch((localUI ? '' : WORKER_ORIGIN) + '/evaluate', {
    method: 'POST',
    headers: localUI ? { 'X-Rubric-UI': '1' } : { Authorization: 'Bearer ' + token },
    body: form,
    redirect: 'error',
    signal: AbortSignal.timeout(110000),
  });
  if (!res.ok) throw new Error(await assessmentError(res));
  return assessmentRows(await res.json(), active);
}

function showAssessmentProgress() {
  const dialog = $('analysis-dialog');
  dialog.showModal();
  const controls = document.querySelectorAll(
    '#pdf,#token,#evaluate,#rubric-select,#reset,#full,.choice',
  );
  controls.forEach((el) => (el.disabled = true));
  pdfStatus('Työselostusta arvioidaan…');
  const started = performance.now();
  $('analysis-time').textContent = 'Kulunut aika 0 s';
  const timer = setInterval(() => {
    const seconds = Math.floor((performance.now() - started) / 1000);
    $('analysis-time').textContent = 'Kulunut aika ' + seconds + ' s';
  }, 1000);

  return () => {
    clearInterval(timer);
    controls.forEach((el) => (el.disabled = false));
    dialog.close();
  };
}

function assessmentFailureMessage(error) {
  if (error.name === 'TimeoutError') return 'Arviointi aikakatkaistiin. Yritä uudelleen.';
  if (error.name === 'Error') return error.message;
  return 'Arviointipalvelusta ei saatu kelvollista vastausta. Pisteet säilyivät.';
}

async function evaluatePdf({ active, scores }, applyResults) {
  if (!active) return;

  const file = $('pdf').files[0];
  const token = $('token')?.value.trim() || '';
  const inputError = assessmentInputError(file, token);
  if (inputError) return pdfStatus(inputError, true);

  const hasScores = scores.some((score, i) => score !== initialScore(active.items[i]));
  if (hasScores && !confirm('Korvataanko nykyiset pisteet ja perustelut uusilla ehdotuksilla?')) return;

  const finish = showAssessmentProgress();
  try {
    const rows = await requestAssessment(active, file, token);
    applyResults(rows);
    pdfStatus(
      `${file.name} · ${rows.length} kriteeriä arvioitu. Tarkista pisteet ja muuta niitä tarvittaessa.`,
    );
    $('rubric').scrollIntoView({ block: 'nearest' });
  } catch (error) {
    pdfStatus(assessmentFailureMessage(error), true);
  } finally {
    finish();
  }
}

function bindAssessment(getState, applyResults) {
  configureAssessmentPanel();
  $('pdf').onchange = () =>
    pdfStatus(
      getState().suggestions.length ? 'Aiemmat pisteet näkyvät, kunnes uusi arviointi onnistuu.' : '',
    );
  $('evaluate').onclick = () => evaluatePdf(getState(), applyResults);
}

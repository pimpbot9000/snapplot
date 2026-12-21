'use strict';

function labeled(label, text = '') {
  return { label, text };
}
function renderFeedback(lines) {
  const output = $('output'),
    fragment = document.createDocumentFragment(),
    plain = [];
  let gap = false;
  for (const line of lines) {
    if (line === '') {
      gap = true;
      plain.push('');
      continue;
    }
    const { label, text } = typeof line === 'string' ? { text: line } : line;
    const paragraph = make('p');
    paragraph.style.margin = gap ? '2em 0 0.75em' : '0 0 0.75em';
    gap = false;
    if (label) paragraph.append(make('strong', '', label + ':'));
    const body = (label && text ? ' ' : '') + text;
    plain.push((label ? label + ':' : '') + body);
    body.split(/\r?\n/).forEach((part, i) => {
      if (i) paragraph.append(make('br'));
      paragraph.append(part);
    });
    fragment.append(paragraph);
  }
  output.replaceChildren(fragment);
  return plain.join('\n');
}

function updateFeedback(active, items, scores, summary) {
  const { sum, max, suffix, grade, done, required } = summary;
  let idx = 0;
  const lines = [active.title + ' – työselostus'];
  if ($('student').value.trim()) lines.push($('student').value.trim());
  lines.push('');
  active.groups.forEach((g, gi) => {
    let subtotal = 0,
      groupmax = 0,
      groupbonus = 0,
      groupbonusmax = 0,
      groupPenalty = 0;
    const detail = [];
    g.items.forEach((item) => {
      const s = scores[idx++];
      if (item.penalty) {
        groupPenalty += s;
        if (s < 0) detail.push(labeled(item.label, `${s} p – ${item.levels[s]}`));
        return;
      }
      if (item.bonus) {
        groupbonus += s ?? 0;
        groupbonusmax += item.max;
      } else {
        subtotal += s ?? 0;
        groupmax += item.max;
      }
      detail.push(
        labeled(
          item.label,
          `${item.bonus ? '+' : ''}${s ?? '–'}/${item.bonus ? '+' : ''}${item.max} p${s === null ? '' : ' – ' + item.levels[s]}`,
        ),
      );
    });
    const groupScore =
      (groupmax ? `${subtotal}/${groupmax} p` : '') +
      (groupbonusmax ? `${groupmax ? ' · ' : ''}+${groupbonus}/+${groupbonusmax} lisäp.` : '');
    const sectionScore = [groupScore, groupPenalty ? groupPenalty + ' p' : '']
      .filter(Boolean)
      .join(' · ');
    $('group' + gi).textContent = sectionScore || 'Ei vähennystä';
    if ($('detail').checked && detail.length) lines.push(labeled(g.name, sectionScore), ...detail, '');
  });
  lines.push(
    labeled('Yhteensä', `${sum}/${max} p${suffix}${done < required ? ' (arviointi kesken)' : ''}`),
  );
  if (done === required) lines.push(labeled('Kouluarvosana', grade));
  const good = [],
    improve = [];
  items.forEach((it, i) => {
    const p = scores[i];
    if (it.penalty && p === 0) return;
    if (it.bonus) {
      if (p > 0) good.push(it.label + ' (lisäpiste)');
      return;
    }
    if (p === it.max) good.push(it.label);
    else if (p !== null)
      improve.push(it.feedbackByLevel[p] || it.feedback || `${it.label}: ${it.levels[p]}`);
  });
  if (good.length) lines.push('', labeled('Kunnossa', good.join(', ') + '.'));
  if (improve.length) lines.push('', labeled('Kehitettävää'), ...improve.map((s) => '- ' + s));
  if ($('notes').value.trim()) lines.push('', $('notes').value.trim());

  $('status').textContent = '';
  return renderFeedback(lines);
}

function bindFeedbackActions(getState) {
  $('copy').onclick = async () => {
    const { feedbackText } = getState();
    const output = $('output'),
      status = $('status');
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([feedbackText], { type: 'text/plain' }),
          'text/html': new Blob([output.innerHTML], { type: 'text/html' }),
        }),
      ]);
    } catch {
      output.focus();
      const selection = window.getSelection();
      selection.selectAllChildren(output);
      try {
        if (!document.execCommand('copy')) throw Error();
      } catch {
        try {
          await navigator.clipboard.writeText(feedbackText);
          status.textContent = 'Palaute kopioitu ilman muotoilua.';
          selection.removeAllRanges();
        } catch {
          status.textContent = 'Teksti valittu – kopioi Ctrl+C.';
        }
        return;
      }
      selection.removeAllRanges();
    }
    status.textContent = 'Palaute kopioitu.';
  };
  $('print').onclick = () => window.print();
  function openEmail(useGmail) {
    const { active, items, scores, feedbackText } = getState();
    if (!active) return;
    const email = $('email');
    const recipient = email.value.trim();
    if (!recipient) {
      $('emailStatus').textContent = 'Anna oppilaan sähköpostiosoite.';
      email.focus();
      return;
    }
    if (!email.checkValidity() || /[\r\n,;?&#]/.test(recipient)) {
      $('emailStatus').textContent = 'Tarkista sähköpostiosoite.';
      email.focus();
      return;
    }
    if (
      scores.some((s, i) => !items[i].optional && s === null) &&
      !confirm('Arviointi on kesken. Avataanko sähköpostiluonnos silti?')
    )
      return;
    const subject = active.title + ' – työselostuksen arviointi';
    const body = feedbackText.replace(/\r?\n/g, '\r\n');
    const address = encodeURIComponent(recipient).replace(/%40/g, '@');
    const uri = `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    if (useGmail) {
      const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      $('emailStatus').textContent =
        'Avataan Gmail uudessa välilehdessä. Jos se ei avaudu, tarkista selaimen ponnahdusikkuna-asetukset.';
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      $('emailStatus').textContent =
        'Jos mitään ei tapahdu, käytä Gmail-painiketta tai määritä Windowsin oletussähköpostiohjelma.';
      window.location.href = uri;
    }
  }
  $('sendEmail').onclick = () => openEmail(false);
  $('sendGmail').onclick = () => openEmail(true);
  $('email').addEventListener('input', () => {
    $('emailStatus').textContent = '';
  });
}

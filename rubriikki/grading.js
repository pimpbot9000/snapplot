'use strict';

// Opinnot.net 4–10: one failing grade and 22 passing bands, cutoffs rounded to 0.01 points.
function gradeCutoff(q, max) {
  const pass = 0.2 * max;
  const step = (max - pass) / 22;
  return Math.round((pass + (q - 19) * step) * 100) / 100;
}
function schoolGrade(sum, max) {
  if (!Number.isFinite(sum) || !Number.isFinite(max) || max <= 0) return '–';
  if (sum < gradeCutoff(19, max)) return '4';
  // q is the grade in quarter steps. Bonus points cannot raise it above 10.
  let q = 40;
  while (q > 19 && sum < gradeCutoff(q, max)) q--;
  const whole = Math.floor(q / 4);
  switch (q % 4) {
    case 0:
      return String(whole);
    case 1:
      return whole + '+';
    case 2:
      return whole + '½';
    case 3:
      return whole + 1 + '−';
  }
}

function initialScore(item) {
  return item.optional ? 0 : null;
}

function scoreSummary(items, scores, max) {
  let sum = 0,
    done = 0,
    required = 0,
    bonus = 0,
    deduction = 0;
  items.forEach((item, index) => {
    const score = scores[index];
    sum += score ?? 0;
    if (item.bonus) bonus += score ?? 0;
    else if (item.penalty) deduction += score ?? 0;
    else {
      required++;
      if (score !== null) done++;
    }
  });
  sum = Math.max(0, sum);
  const adjustments = [
    bonus ? '+' + bonus + ' lisäp.' : '',
    deduction ? 'vähennys ' + deduction + ' p' : '',
  ]
    .filter(Boolean)
    .join(', ');
  const suffix = adjustments ? ' (' + adjustments + ')' : '';
  const grade = done === required ? schoolGrade(sum, max) : '–';

  return { sum, done, required, suffix, grade, max };
}

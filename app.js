const t = (key, params) => I18n.t(key, params);

const body = document.getElementById("dataBody");
const canvas = document.getElementById("chart");
const ctx = canvas.getContext("2d");
const AXIS_POLICY = Object.freeze({ maxIntervals: 20, targetIntervals: 10, inputDelay: 300, maxMinorDivisions: 10, maxMinorIntervals: 1000 });
const AXIS_FIELDS = ["xMin", "xMax", "yMin", "yMax", "xStep", "yStep"];
const DEFAULT_CHART = Object.freeze({
  xTitle: t("defaults.xTitle"), yTitle: t("defaults.yTitle"), xMin: 0, xMax: 10, yMin: 0, yMax: 20, xStep: 1, yStep: 2,
  xMinorDivisions: 2, yMinorDivisions: 2,
  axisFontSize: 100, gridContrast: 100, pointSize: 100, showGrid: true, showMinorGrid: false, showAdvancedSettings: false, showMinValues: false,
  xAxisPosition: "edge", yAxisPosition: "edge", axisTitlesNearAxes: false, showAxisArrows: false, showXZero: true, showYZero: true
});

document.getElementById("xTitle").value = DEFAULT_CHART.xTitle;
document.getElementById("yTitle").value = DEFAULT_CHART.yTitle;

// Application model. Raw cell text is retained even while an edit is incomplete.
let nextRowId = 1;
let nextSeriesId = 2;
const seriesColors = ["#2563eb", "#ff0000", "#059669", "#9333ea", "#dc2626", "#0891b2"];
const appState = {
  activeSeriesId: "series-1",
  series: [createSeries(1, "series-1", 0)],
  chart: { ...DEFAULT_CHART },
  trace: { enabled: false, x: null }
};
let currentTraceGeometry = null;
const axisStepErrors = { x: "", y: "" };
const axisCommitters = new Map();
const axisRangeErrors = { xMin: "", xMax: "", yMin: "", yMax: "" };
const axisDrafts = {};

const slogan = slogans.length > 1 && Math.random() < 0.05
    ? slogans[1 + Math.floor(Math.random() * (slogans.length - 1))]
    : slogans[0];

document.getElementById("slogan").textContent = slogan;

function activeSeries() {
  return appState.series.find(series => series.id === appState.activeSeriesId);
}

function createDataRow(x = "", y = "", ignored = false) {
  return { id: `row-${nextRowId++}`, xText: String(x), yText: String(y), ignored };
}

const DEFAULT_ROWS = 6; // empty rows at the start

function createSeries(number, id, rowCount = DEFAULT_ROWS) {
  return {
    id, number, name: t("series.default", { number }), color: seriesColors[(number - 1) % seriesColors.length], hidden: false, hideLegend: false,
    rows: Array.from({ length: rowCount }, () => createDataRow()),
    fit: { type: "none", throughOrigin: false, showEquation: false, showParameters: false, hidePoints: false, area: null, fixInitialValue: false, initialValue: "1", fixExponent: false, exponent: "2", initialValueEdited: false, range: null }
  };
}

function seriesName(series) {
  return series.name.trim() || t("series.unnamed");
}

function addSeries() {
  // Reuse free display numbers, while internal IDs remain unique.
  let number = 1;
  while (appState.series.some(series => series.number === number || series.name.trim() === t("series.default", { number }))) number++;
  const series = createSeries(number, `series-${nextSeriesId++}`);
  appState.series.push(series);
  selectSeries(series.id);
}

function removeSeries() {
  if (appState.series.length <= 1) return;
  const index = appState.series.findIndex(series => series.id === appState.activeSeriesId);
  if (index < 0) return;
  const series = appState.series[index];
  if (seriesHasData(series) && !window.confirm(
    t("series.deleteConfirm", { name: seriesName(series) })
  )) return;
  appState.series.splice(index, 1);
  // The checkbox is only available with several series.
  if (appState.series.length === 1) appState.series[0].hidden = false;
  selectSeries(appState.series[Math.min(index, appState.series.length - 1)].id);
}

function selectSeries(id) {
  if (!appState.series.some(series => series.id === id)) return;
  appState.activeSeriesId = id;
  appState.trace.x = null;
  syncActiveSeriesControls();
  refreshAfterEdit();
}

function syncActiveSeriesControls() {
  const series = activeSeries();
  renderDataTable(series);
  document.getElementById("seriesName").value = series.name;
  document.getElementById("seriesColor").value = series.color;
  document.getElementById("showSeries").checked = !series.hidden;
  document.getElementById("showLegend").checked = !series.hideLegend;
  document.getElementById("fitType").value = series.fit.type;
  document.getElementById("throughOrigin").checked = series.fit.throughOrigin;
  document.getElementById("showFitEquation").checked = series.fit.showEquation;
  document.getElementById("showFitParameters").checked = series.fit.showParameters;
  document.getElementById("hidePoints").checked = series.fit.hidePoints;
  document.getElementById("fixInitialValue").checked = series.fit.fixInitialValue;
  document.getElementById("initialValue").value = series.fit.initialValue;
  document.getElementById("fixExponent").checked = series.fit.fixExponent;
  document.getElementById("exponent").value = series.fit.exponent;
  setCopyStatus("tableCopyStatus", "");
  updateSeriesLabels();
  updateOriginConstraintVisibility();
}

// Whether the name, color and visibility of the chosen series show below the tabs.
let seriesPropertiesOpen = false;

function toggleSeriesProperties() {
  seriesPropertiesOpen = !seriesPropertiesOpen;
  updateSeriesLabels();
  // The tabs were built again, so the keyboard focus must be put back.
  const tabs = [...document.getElementById("seriesTabs").children];
  tabs[appState.series.findIndex(series => series.id === appState.activeSeriesId)].focus();
}

function seriesTabPart(className, text = "") {
  const part = document.createElement("span");
  part.className = className;
  part.textContent = text;
  return part;
}

function updateSeriesLabels() {
  const multiple = appState.series.length > 1;
  document.getElementById("removeSeriesBtn").hidden = !multiple;
  document.getElementById("removeSeriesBtn").title = t("series.deleteTitle", { name: seriesName(activeSeries()) });
  const tabs = document.getElementById("seriesTabs");
  tabs.hidden = !multiple;
  if (!multiple) seriesPropertiesOpen = false;
  document.getElementById("seriesProperties").hidden = !seriesPropertiesOpen;
  const themeColors = CHART_PALETTES[activeTheme].series;
  document.getElementById("seriesFitContext").hidden = !multiple;
  setThemeText(document.getElementById("clearBtn"), multiple ? t("clear.series") : t("clear"));
  document.getElementById("clearBtn").title = multiple ? t("clear.selected") : t("clear.table");
  document.getElementById("copyTableBtn").title = multiple ? t("copy.selected") : t("copy.table");
  tabs.replaceChildren();
  for (const series of appState.series) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary";
    button.classList.toggle("series-hidden", series.hidden);
    const active = series.id === appState.activeSeriesId;
    const dot = seriesTabPart("series-dot");
    dot.style.backgroundColor = themeColors?.[series.color.toLowerCase()] || series.color;
    button.appendChild(dot);
    button.appendChild(seriesTabPart("series-tab-name", seriesName(series)));
    button.title = active ? t("series.properties", { name: seriesName(series) }) : seriesName(series);
    button.setAttribute("aria-pressed", String(active));
    if (active) {
      button.appendChild(seriesTabPart("series-arrow"));
      button.setAttribute("aria-expanded", String(seriesPropertiesOpen));
      button.setAttribute("aria-controls", "seriesProperties");
    }
    button.addEventListener("click", active ? toggleSeriesProperties : () => selectSeries(series.id));
    tabs.appendChild(button);
  }
  document.getElementById("activeSeriesLabel").textContent = seriesName(activeSeries());
  document.getElementById("traceBtn").title = multiple
    ? t("trace.series", { name: seriesName(activeSeries()) }) : t("trace.tip");
}

const preparedSeriesCache = new WeakMap();

function prepareSeries(series) {
  // Keys include raw input, so incomplete edits and direct snapshot restores cannot leave stale fits.
  const rowsKey = JSON.stringify(series.rows.map(({ xText, yText, ignored }) => [xText, yText, ignored]));
  const fitKey = JSON.stringify([I18n.language, series.fit.type, series.fit.throughOrigin, series.fit.fixInitialValue, series.fit.initialValue, series.fit.fixExponent, series.fit.exponent, series.fit.range]);
  let cached = preparedSeriesCache.get(series);
  if (!cached || cached.rowsKey !== rowsKey) {
    cached = { rowsKey, points: parseSeriesRows(series.rows) };
    preparedSeriesCache.set(series, cached);
  }
  if (cached.fitKey !== fitKey) {
    cached.fit = calculateFit(cached.points, series.fit);
    // Blame the range only when the same fit works without it.
    if (cached.fit.error && series.fit.range && !calculateFit(cached.points, { ...series.fit, range: null }).error) {
      cached.fit = fitFailure(t("error.fitRange"));
    }
    cached.fitKey = fitKey;
  }
  return { id: series.id, name: seriesName(series), color: series.color, hidden: series.hidden, hideLegend: series.hideLegend, range: series.fit.range,
    points: cached.points, fit: series.fit.showParameters && cached.fit.evaluate
      ? { ...cached.fit, equation: formatFitParameters(cached.fit) } : cached.fit, showEquation: series.fit.showEquation,
    // Without a curve the points always show, so that data cannot vanish from the chart.
    hidePoints: series.fit.hidePoints && Boolean(cached.fit.evaluate),
    area: series.fit.area && cached.fit.evaluate ? { ...series.fit.area, value: signedArea(cached.fit, series.fit.area) } : null };
}

// DOM adapters: these are the only readers of settings controls.
function updateSetting(id, userEdit = false) {
  const element = document.getElementById(id);
  const fitKeys = { fitType: "type", throughOrigin: "throughOrigin", showFitEquation: "showEquation", showFitParameters: "showParameters", hidePoints: "hidePoints", fixInitialValue: "fixInitialValue", initialValue: "initialValue", fixExponent: "fixExponent", exponent: "exponent" };
  if (id in fitKeys) {
    activeSeries().fit[fitKeys[id]] = (id === "fitType" || id === "initialValue" || id === "exponent") ? element.value : element.checked;
    if (id === "initialValue" && userEdit) activeSeries().fit.initialValueEdited = true;
  } else if (["xMin", "xMax", "yMin", "yMax"].includes(id)) {
    const value = parseNum(element.value);
    if (Number.isFinite(value)) appState.chart[id] = value;
  } else if (["xStep", "yStep"].includes(id)) {
    const value = parseNum(element.value);
    if (Number.isFinite(value) && value > 0) appState.chart[id] = value;
  } else if (id === "xMinorDivisions" || id === "yMinorDivisions") {
    const value = parseNum(element.value);
    appState.chart[id] = Number.isFinite(value) && value >= 1
      ? Math.min(AXIS_POLICY.maxMinorDivisions, Math.round(value)) : 2;
    if (value > AXIS_POLICY.maxMinorDivisions) element.value = String(AXIS_POLICY.maxMinorDivisions);
  } else if (id === "showGrid" || id === "showMinorGrid" || id === "showMinValues" || id === "axisTitlesNearAxes" || id === "showAxisArrows" || id === "showXZero" || id === "showYZero") {
    appState.chart[id] = element.checked;
  } else if (id === "pointSize") {
    appState.chart.pointSize = Math.max(50, Math.min(150, Number(element.value) || 100));
  } else if (id === "gridContrast") {
    appState.chart[id] = Math.max(50, Math.min(300, Number(element.value) || 100));
  } else if (id === "axisFontSize") {
    appState.chart[id] = Number(element.value) || 100;
  } else {
    appState.chart[id] = element.value;
  }
}

function addRow(x = "", y = "", ignored = false) {
  const row = createDataRow(x, y, ignored);
  const series = activeSeries();
  series.rows.push(row);
  renderDataRow(row, series);
}

function renderDataTable(series) {
  body.replaceChildren();
  series.rows.forEach(row => renderDataRow(row, series));
}

function tableNavigationTarget(rowIndex, column, key) {
  if (key === "ArrowLeft" && column > 0) return { rowIndex, column: column - 1 };
  if (key === "ArrowRight" && column < 1) return { rowIndex, column: column + 1 };
  if (key === "ArrowUp" && rowIndex > 0) return { rowIndex: rowIndex - 1, column };
  if (key === "ArrowDown") return { rowIndex: rowIndex + 1, column };
  return null;
}

function focusDataCell(rowIndex, column) {
  const row = body.querySelectorAll("tr")[rowIndex];
  const target = row?.querySelectorAll("input.data-input")[column];
  if (target) { target.focus(); target.select(); }
}

function navigateDataCell(event, row, column, series) {
  const rowIndex = series.rows.indexOf(row);
  const target = tableNavigationTarget(rowIndex, column, event.key);
  if (!target) return;
  event.preventDefault();
  if (target.rowIndex === series.rows.length) addRow();
  focusDataCell(target.rowIndex, target.column);
}

function parseTablePaste(text) {
  if (!/[\t\r\n]/.test(text)) return null; // Leave normal single-cell editing to the browser.
  const normalized = text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  return normalized.split("\n").map(line => line.split("\t"));
}

function applyTablePaste(series, rowIndex, column, cells) {
  if (cells.length > SHARE_LIMITS.rows || cells.some(row => row.length > 2 - column)) {
    throw new Error(t("error.paste"));
  }
  while (series.rows.length < rowIndex + cells.length) series.rows.push(createDataRow());
  cells.forEach((values, offset) => values.forEach((value, c) => {
    series.rows[rowIndex + offset][column + c === 0 ? "xText" : "yText"] = value;
  }));
}

function pasteDataCells(event, row, column, series) {
  const cells = parseTablePaste(event.clipboardData?.getData("text/plain") || "");
  if (!cells) return;
  event.preventDefault();
  try {
    const rowIndex = series.rows.indexOf(row);
    applyTablePaste(series, rowIndex, column, cells);
    renderDataTable(series);
    refreshAfterEdit();
    focusDataCell(rowIndex + cells.length - 1, column + cells[cells.length - 1].length - 1);
    if (cells.some(values => values.some(unreadableNumber))) {
      setCopyStatus("tableCopyStatus", t("status.pastedUnreadable"), { error: true });
    } else setCopyStatus("tableCopyStatus", t("status.pasted"), { timeout: 1800 });
  } catch (error) {
    setCopyStatus("tableCopyStatus", error.message, { error: true });
  }
}

function renderDataRow(row, series) {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td><input class="data-input x-input" type="text" inputmode="decimal" value=""></td>
    <td><input class="data-input y-input" type="text" inputmode="decimal" value=""></td>
    <td class="ignore-cell"><input class="ignore-toggle" type="checkbox" data-i18n-title="row.ignoreFit" data-i18n-aria-label="row.ignoreFit" ></td>
    <td><button class="delete" data-i18n-title="row.delete" data-i18n-aria-label="row.delete"><span class="delete-default" aria-hidden="true">×</span></button></td>
  `;

  const xInput = tr.querySelector(".x-input");
  const yInput = tr.querySelector(".y-input");
  const dataInputs = [xInput, yInput];
  const ignoreToggle = tr.querySelector(".ignore-toggle");

  xInput.value = row.xText;
  yInput.value = row.yText;
  ignoreToggle.checked = row.ignored;
  tr.dataset.rowId = row.id;

  function syncIgnoredState() {
    tr.classList.toggle("ignored-row", ignoreToggle.checked);
  }

  tr.querySelector(".delete").addEventListener("click", () => {
    series.rows = series.rows.filter(item => item.id !== row.id);
    tr.remove();
    refreshAfterEdit();
  });

  dataInputs.forEach((inp, column) => {
    I18n.bind(inp, column === 0 ? "row.x" : "row.y", {}, "aria-label");
    inp.addEventListener("input", () => {
      row.xText = xInput.value;
      row.yText = yInput.value;
      // Do not flag a half-typed number such as "-"; blur checks the finished text.
      if (!unreadableNumber(inp.value)) markUnreadableCell(inp);
      refreshAfterEdit();
    });
    inp.addEventListener("blur", () => markUnreadableCell(inp));
    markUnreadableCell(inp);

    inp.addEventListener("keydown", event => navigateDataCell(event, row, column, series));
    inp.addEventListener("paste", event => pasteDataCells(event, row, column, series));
  });

  ignoreToggle.addEventListener("change", () => {
    row.ignored = ignoreToggle.checked;
    syncIgnoredState();
    refreshAfterEdit();
  });

  syncIgnoredState();
  I18n.apply(tr);
  body.appendChild(tr);
}

function unreadableNumber(text) {
  return text.trim() !== "" && !Number.isFinite(parseNum(text));
}

function markUnreadableCell(input) {
  const unreadable = unreadableNumber(input.value);
  if (unreadable === (input.getAttribute("aria-invalid") === "true")) return;
  if (unreadable) {
    input.setAttribute("aria-invalid", "true");
    I18n.bind(input, "row.unreadable", {}, "title");
  } else {
    for (const name of ["aria-invalid", "title", "data-i18n-title"]) input.removeAttribute(name);
  }
}

function usesDecimalPoint(value) {
  return /\.\d/.test(value) && Number.isFinite(parseNum(value));
}

function parseNum(v) {
  if (v == null) return NaN;

  // Spreadsheets and Word use a real minus sign and spaces between thousands.
  const s = String(v).trim().replace(/[\u2212\u2013]/g, "-")
    .replace(/^([+-]?)\s+(?=[\d.,])/, "$1")
    .replace(/^[+-]?\d{1,3}(?:\s\d{3})+(?!\d)/, digits => digits.replace(/\s/g, ""));
  if (s === "") return NaN;

  return Number(s.replace(",", "."));
}


function syncMinorGridControls() {
  const enabled = appState.chart.showMinorGrid;
  document.getElementById("xMinorDivisions").disabled = !enabled;
  document.getElementById("yMinorDivisions").disabled = !enabled;
}

function syncTableHeaders() {
  const xTitle = appState.chart.xTitle.trim() || "x";
  const yTitle = appState.chart.yTitle.trim() || "y";

  for (const [id, label] of [["tableXHeader", xTitle], ["tableYHeader", yTitle]]) {
    const header = document.getElementById(id);
    header.textContent = label;
    header.title = label;
  }
}

function syncAdvancedSettings() {
  for (const axis of ["x", "y"]) {
    document.getElementById(`${axis}MinField`).hidden = !appState.chart.showMinValues;
  }
  document.getElementById("axisPositionControls").hidden = !appState.chart.showAdvancedSettings;
  document.getElementById("showAdvancedSettings").setAttribute("aria-expanded", String(appState.chart.showAdvancedSettings));
}

// Pure data conversion; the source rows and their order are never modified.
function parseSeriesRows(rows) {
  return rows.map(row => ({
    x: parseNum(row.xText), y: parseNum(row.yText), ignored: row.ignored
  }))
    .filter(p => Number.isFinite(p.x) && Number.isFinite(p.y))
    .sort((a, b) => a.x - b.x);
}

function fmt(n, significantDigits = 3) {
  // Keep useful precision without exposing floating-point rounding noise.
  const rounded = Number(n.toPrecision(significantDigits));
  const magnitude = Math.abs(rounded);
  if (magnitude >= 1e8 || (magnitude > 0 && magnitude < 0.0001)) {
    const [mantissa, exponent] = rounded.toExponential(significantDigits - 1).split("e");
    return `${Number(mantissa)}e${exponent}`.replace(".", I18n.decimal).replace(/-/g, "–");
  }
  return String(rounded).replace(".", I18n.decimal).replace("-", "–");
}




// Least squares by orthogonalizing the basis columns. Unlike normal equations,
// this keeps its accuracy when the columns are nearly parallel.
function solveLeastSquares(columns, values) {
  const n = columns.length;
  const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
  const Q = [], R = Array.from({ length: n }, () => Array(n).fill(0));
  let residual = [...values];
  const projected = [];
  for (let j = 0; j < n; j++) {
    let column = [...columns[j]];
    const originalNorm = Math.sqrt(dot(column, column));
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < j; i++) {
        const amount = dot(Q[i], column);
        R[i][j] += amount;
        column = column.map((value, k) => value - amount * Q[i][k]);
      }
    }
    const norm = Math.sqrt(dot(column, column));
    if (!(norm > originalNorm * 1e-12)) return null;
    R[j][j] = norm;
    Q.push(column.map(value => value / norm));
    projected[j] = dot(Q[j], residual);
    residual = residual.map((value, k) => value - projected[j] * Q[j][k]);
  }
  const result = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let value = projected[i];
    for (let j = i + 1; j < n; j++) value -= R[i][j] * result[j];
    result[i] = value / R[i][i];
  }
  return result;
}


// Render Unicode exponent runs using normal glyphs at a smaller size.
function equationRuns(text) {
  const normal = { "⁰":"0", "¹":"1", "²":"2", "³":"3", "⁴":"4", "⁵":"5", "⁶":"6", "⁷":"7", "⁸":"8", "⁹":"9",
    "⁻":"–", "⁺":"+", "⁽":"(", "⁾":")", "ˣ":"x", "ᵉ":"e", "ᵇ":"b", "ⁿ":"n", "˙":".", "˒":"," };
  // Leave ordinary polynomial text and messages unchanged.
  if (!/[ˣᵇⁿ˒⁽]/u.test(text)) return [{ text, raised: false }];
  return text.split(/([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺⁽⁾ˣᵉᵇⁿ˙˒]+)/u).filter(Boolean).map(part => {
    const raised = Object.hasOwn(normal, part[0]);
    let value = raised ? [...part].map(character => normal[character]).join("") : part;
    if (raised && value.startsWith("(") && value.endsWith(")")) value = value.slice(1, -1);
    return { text: value, raised };
  });
}

// Both Canvas and SVG export use this same layout for exponents.
function equationText(ctx, text, x, y, maxWidth = Infinity) {
  const runs = equationRuns(text);
  if (!runs.some(run => run.raised)) {
    if (x !== undefined) ctx.fillText(text, x, y, maxWidth);
    return ctx.measureText(text).width;
  }
  const font = ctx.font;
  const fontSize = Number(font.match(/([\d.]+)px/)[1]);
  const smallFont = font.replace(/[\d.]+px/, `${fontSize * 0.72}px`);
  const widths = runs.map(run => {
    ctx.font = run.raised ? smallFont : font;
    return ctx.measureText(run.text).width;
  });
  const width = widths.reduce((sum, value) => sum + value, 0);
  const scale = Math.min(1, maxWidth / (width || 1));
  if (x !== undefined) {
    let offset = 0;
    runs.forEach((run, index) => {
      ctx.font = run.raised ? smallFont : font;
      ctx.fillText(run.text, x + offset, y - (run.raised ? fontSize * 0.22 : 0), widths[index] * scale);
      offset += widths[index] * scale;
    });
  }
  ctx.font = font;
  return width;
}

function setFitMessage(element, text) {
  setThemeText(element, text);
  const runs = equationRuns(element.textContent);
  if (runs.some(run => run.raised)) {
    element.replaceChildren();
    for (const run of runs) {
      const part = document.createElement(run.raised ? "sup" : "span");
      part.textContent = run.text;
      element.appendChild(part);
    }
  }
  element.style.color = text.startsWith(t("error.prefix")) ? "#dc2626" : "";
}

// Fit in t = (x - center) / scale, where |t| <= 1, so the size of the x values
// (years, micrometres) does not affect accuracy. Shifting needs a constant term.
function fitPolynomialPowers(data, powers) {
  if (data.length < powers.length) return null;

  // Scaling by a power of two adds no rounding error of its own.
  const powerOfTwo = value => 2 ** Math.ceil(Math.log2(value));
  const center = powers.includes(0) ? data.reduce((sum, p) => sum + p.x, 0) / data.length : 0;
  const scale = powerOfTwo(data.reduce((max, p) => Math.max(max, Math.abs(p.x - center)), 0));
  const yScale = powerOfTwo(data.reduce((max, p) => Math.max(max, Math.abs(p.y)), 0)) || 1;
  if (!scale || !Number.isFinite(scale) || !Number.isFinite(yScale)) return null;

  const scaled = solveLeastSquares(
    powers.map(power => data.map(p => ((p.x - center) / scale) ** power)),
    data.map(p => p.y / yScale)
  // Remove rounding noise, so 3.125 stays 3.125 and a missing term is exactly zero.
  )?.map(value => Math.abs(value) < 1e-12 ? 0 : Number(value.toPrecision(15)));
  if (!scaled) return null;

  // Expand back to powers of x for the equation.
  const coeffs = powers.map(power => {
    let sum = 0, size = 0;
    powers.forEach((from, i) => {
      if (from < power) return;
      let binomial = 1;
      for (let k = 0; k < power; k++) binomial = binomial * (from - k) / (k + 1);
      const term = scaled[i] * binomial * (-center / scale) ** (from - power);
      sum += term;
      size += Math.abs(term);
    });
    return Math.abs(sum) <= size * 1e-12 ? 0 : sum * yScale / scale ** power;
  });
  if (!coeffs.every(Number.isFinite)) return null;

  return {
    coeffs,
    fn: x => yScale * scaled.reduce((sum, value, i) => sum + value * ((x - center) / scale) ** powers[i], 0),
    derivative: x => yScale / scale * scaled.reduce((sum, value, i) =>
      powers[i] ? sum + value * powers[i] * ((x - center) / scale) ** (powers[i] - 1) : sum, 0)
  };
}

function polynomialTerm(coefficient, power, isFirst) {
  const absCoefficient = Math.abs(coefficient);
  const sign = coefficient < 0 ? "–" : "+";

  let variable = "";
  if (power === 1) variable = "x";
  else if (power === 2) variable = "x²";
  else if (power === 3) variable = "x³";
  else if (power === 4) variable = "x⁴";
  else if (power > 4) variable = `x^${power}`;

  const term = power === 0
    ? fmt(absCoefficient)
    : `${fmt(absCoefficient)}${variable}`;

  if (isFirst) {
    return coefficient < 0 ? `–${term}` : term;
  }

  return ` ${sign} ${term}`;
}

function formatPolynomial(coeffs, powers) {
  return "y = " + coeffs
    .map((coefficient, i) => polynomialTerm(coefficient, powers[i], i === 0))
    .join("");
}

function superscript(value) {
  const characters = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
    "-": "⁻", "–": "⁻", "+": "⁺", "(": "⁽", ")": "⁾", "x": "ˣ", "e": "ᵉ", ".": "˙", ",": "˒" };
  return String(value).replace(/[0-9–+()xe.,-]/g, character => characters[character]);
}

function formatFitParameters(fit) {
  if (!fit.model || !fit.parameters) return fit.equation;
  return [fit.model, ...Object.entries(fit.parameters).map(([name, value]) => `${name} = ${fmt(value)}`)].join("\n");
}

function fitFailure(error) {
  return { evaluate: null, equation: "", error };
}

function calculatePolynomialFit(data, powers, errorMessage) {
  const result = fitPolynomialPowers(data, powers);
  if (!result) return fitFailure(errorMessage);
  const names = powers[0] === 1 ? ["k", "b"] : ["a", "b", "c", "d", "e"];
  const variable = power => ({ 0: "", 1: "x", 2: "x²", 3: "x³", 4: "x⁴" })[power];
  const model = "y = " + powers.map((power, i) => names[i] + variable(power)).join(" + ");
  const derivative = powers[0] > 1 ? result.derivative : null;
  return { evaluate: result.fn, derivative, equation: formatPolynomial(result.coeffs, powers), error: null,
    model, parameters: Object.fromEntries(result.coeffs.map((value, i) => [names[i], value])) };
}

function calculateFixedExponential(points, type, initialValue) {
  const fail = fitFailure;
  const a = parseNum(initialValue);
  if (!Number.isFinite(a) || a <= 0) return fail(t("error.initial"));
  const data = points.filter(p => p.y > 0 && p.x !== 0);
  if (!data.length) return fail(t("error.expPoint"));
  // Same log-space least squares as the free exponential fit, with ln(a) fixed.
  const scale = data.reduce((max, p) => Math.max(max, Math.abs(p.x)), 0);
  const logA = Math.log(a);
  let numerator = 0, denominator = 0;
  for (const p of data) {
    const t = p.x / scale;
    numerator += t * (Math.log(p.y) - logA);
    denominator += t * t;
  }
  const slope = numerator / denominator;
  const b = slope / scale;
  const q = Math.exp(b);
  if (!Number.isFinite(b) || (type === "exponentialQ" && (!Number.isFinite(q) || q <= 0))) {
    return fail(t("error.fitValues"));
  }
  return {
    evaluate: x => x === 0 ? a : Math.exp(logA + slope * (x / scale)),
    derivative: (x, y) => b * y,
    model: type === "exponentialE" ? "y = aeᵇˣ" : "y = a·qˣ",
    parameters: type === "exponentialE" ? { a, b } : { a, q },
    equation: type === "exponentialE" ? `y = ${fmt(a)}e${superscript(`(${fmt(b)}x)`)}` : `y = ${fmt(a)}·${fmt(q)}ˣ`,
    error: null
  };
}

function calculateExponentialFit(points, type) {
  const data = points.filter(p => p.y > 0);
  const failure = t("error.expDistinct");
  if (data.length < 2) return fitFailure(failure);
  const meanX = data.reduce((sum, p) => sum + p.x / data.length, 0);
  const meanLogY = data.reduce((sum, p) => sum + Math.log(p.y) / data.length, 0);
  const scale = data.reduce((max, p) => Math.max(max, Math.abs(p.x - meanX)), 0);
  if (data.every(p => p.x === data[0].x) || !Number.isFinite(scale)) return fitFailure(failure);
  let numerator = 0, denominator = 0;
  for (const p of data) {
    const z = (p.x - meanX) / scale;
    numerator += z * (Math.log(p.y) - meanLogY);
    denominator += z * z;
  }
  const b = numerator / denominator / scale;
  const a = Math.exp(meanLogY - b * meanX);
  const q = Math.exp(b);
  if (!Number.isFinite(a) || a <= 0 || !Number.isFinite(b) ||
      (type === "exponentialQ" && (!Number.isFinite(q) || q <= 0))) {
    return fitFailure(t("error.expValues"));
  }
  return type === "exponentialE"
    ? { evaluate: x => a * Math.exp(b * x), derivative: (x, y) => b * y, equation: `y = ${fmt(a)}e${superscript(`(${fmt(b)}x)`)}`, model: "y = aeᵇˣ", parameters: { a, b }, error: null }
    : { evaluate: x => a * Math.pow(q, x), derivative: (x, y) => b * y, equation: `y = ${fmt(a)}·${fmt(q)}ˣ`, model: "y = a·qˣ", parameters: { a, q }, error: null };
}

function calculatePowerFit(points, fixed, exponent) {
  let a, q, logA;
  if (fixed) {
    q = parseNum(exponent);
    if (!Number.isFinite(q)) return fitFailure(t("error.powerExponent"));
    const data = points.filter(p => (p.x >= 0 || Number.isInteger(q)) && !(p.x === 0 && q < 0));
    if (!data.length) return fitFailure(t("error.powerPoints"));
    const basis = data.map(p => Math.pow(p.x, q));
    if (!basis.every(Number.isFinite)) return fitFailure(t("error.fitValues"));
    const scale = basis.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    if (!scale) return fitFailure(t("error.powerPoints"));
    const yScale = data.reduce((max, p) => Math.max(max, Math.abs(p.y)), 0) || 1;
    let numerator = 0, denominator = 0;
    for (let i = 0; i < data.length; i++) {
      const z = basis[i] / scale;
      numerator += z * (data[i].y / yScale);
      denominator += z * z;
    }
    a = (numerator / denominator) * yScale / scale;
  } else {
    // Linear least squares in log space: ln(y) = ln(a) + q ln(x).
    const data = points.filter(p => p.x > 0 && p.y > 0);
    if (data.length < 2) return fitFailure(t("error.powerDistinct"));
    const logs = data.map(p => ({ x: Math.log(p.x), y: Math.log(p.y) }));
    const meanX = logs.reduce((sum, p) => sum + p.x, 0) / logs.length;
    const meanY = logs.reduce((sum, p) => sum + p.y, 0) / logs.length;
    let numerator = 0, denominator = 0;
    for (const p of logs) {
      numerator += (p.x - meanX) * (p.y - meanY);
      denominator += (p.x - meanX) ** 2;
    }
    if (!denominator) return fitFailure(t("error.powerDistinct"));
    q = numerator / denominator;
    logA = meanY - q * meanX;
    a = Math.exp(logA);
    if (a === 0) return fitFailure(t("error.fitValues"));
  }
  if (!Number.isFinite(a) || !Number.isFinite(q)) return fitFailure(t("error.fitValues"));
  return {
    evaluate: x => {
      if ((x < 0 && (!fixed || !Number.isInteger(q))) || (x === 0 && q < 0)) return NaN;
      return fixed || x === 0 ? a * Math.pow(x, q) : Math.exp(logA + q * Math.log(x));
    },
    derivative: (x, y) => {
      if (q === 0 || a === 0) return 0;
      if (x === 0) return q === 1 ? a : q > 1 ? 0 : Math.sign(a) * Infinity;
      return q * (y / x);
    },
    equation: `y = ${fmt(a)}x${superscript(`(${fmt(q)})`)}`, model: "y = axⁿ", parameters: { a, n: q },
    error: null, discontinuities: q < 0 ? [0] : []
  };
}

function calculateFit(points, { type: fitType, throughOrigin = false, fixInitialValue = false, initialValue = "1", fixExponent = false, exponent = "2", range = null }) {
  const fitData = points.filter(point => !point.ignored && (!range || (point.x >= range.min && point.x <= range.max)));
  if (fitType === "power") return calculatePowerFit(fitData, fixExponent, exponent);
  if (fixInitialValue && (fitType === "exponentialE" || fitType === "exponentialQ")) {
    return calculateFixedExponential(fitData, fitType, initialValue);
  }
  let fitFn = null, derivative = null;
  let equation = "";
  let model = "", parameters = null;
  let error = null;

  if (fitType === "linear") {
    return calculatePolynomialFit(
      fitData,
      [1, 0],
      t("error.linearDistinct")
    );
  }

  if (fitType === "proportional") {
    return calculatePolynomialFit(
      fitData,
      [1],
      t("error.proportional")
    );
  }

  if (fitType === "quadratic") {
    return calculatePolynomialFit(
      fitData,
      [2],
      t("error.quadratic")
    );
  }

  if (fitType === "quadraticGeneral") {
    const powers = throughOrigin ? [2, 1] : [2, 1, 0];

    return calculatePolynomialFit(
      fitData,
      powers,
      throughOrigin
        ? t("error.quadraticOrigin")
        : t("error.quadraticPoints")
    );
  }

  if (fitType === "cubic") {
    const powers = throughOrigin ? [3, 2, 1] : [3, 2, 1, 0];

    return calculatePolynomialFit(
      fitData,
      powers,
      throughOrigin
        ? t("error.cubicOrigin")
        : t("error.cubicPoints")
    );
  }

  if (fitType === "quartic") {
    const powers = throughOrigin ? [4, 3, 2, 1] : [4, 3, 2, 1, 0];

    return calculatePolynomialFit(
      fitData,
      powers,
      throughOrigin
        ? t("error.quarticOrigin")
        : t("error.quarticPoints")
    );
  }

  if (fitType === "exponentialE" || fitType === "exponentialQ") {
    return calculateExponentialFit(fitData, fitType);
  }

  if (fitType === "sqrt") {
    // Least-squares fit through the origin for y = k*sqrt(x).
    const sqrtData = fitData.filter(p => p.x >= 0);

    if (sqrtData.length >= 1) {
      const num = sqrtData.reduce((s,p) => s + Math.sqrt(p.x)*p.y, 0);
      const den = sqrtData.reduce((s,p) => s + p.x, 0);

      if (den > 0 && Number.isFinite(num) && Number.isFinite(den)) {
        const k = num / den;
        if (!Number.isFinite(k)) return fitFailure(t("error.sqrtValues"));
        fitFn = x => k * Math.sqrt(x);
        derivative = x => k === 0 ? 0 : k / (2 * Math.sqrt(x));
        equation = `y = ${fmt(k)}√x`;
        model = "y = k√x"; parameters = { k };
      }
    }
  }

  if (fitType === "inverse") {
    // y = k/x  ->  least squares in y = k*(1/x)
    // Any x = 0 makes the model undefined, so do not attempt the fit.
    const hasZeroX = fitData.some(p => p.x === 0);

    if (hasZeroX) {
      fitFn = null;
      error = t("error.inverseZero");
    } else if (fitData.length >= 1) {
      // Scale by the smallest |x| so very large and very small x values both work.
      const unit = fitData.reduce((min, p) => Math.min(min, Math.abs(p.x)), Infinity);
      const num = fitData.reduce((s,p) => s + (unit / p.x) * p.y, 0);
      const den = fitData.reduce((s,p) => s + (unit / p.x) ** 2, 0);

      if (Number.isFinite(num) && Number.isFinite(den)) {
        const k = num / den * unit;
        if (!Number.isFinite(k)) return fitFailure(t("error.inverseValues"));
        fitFn = x => {
          if (x === 0) return NaN;
          return k / x;
        };
        derivative = (x, y) => -y / x;
        equation = `y = ${fmt(k)}/x`;
        model = "y = k/x"; parameters = { k };
      } else {
        fitFn = null;
        error = t("error.fit");
      }
    }
  }

  if (!fitFn && fitType !== "none") {
    return fitFailure(error || (fitType === "sqrt"
      ? t("error.sqrtPoint")
      : t("error.fitValues")));
  }
  return { evaluate: fitFn, derivative, equation, model, parameters, error, discontinuities: fitType === "inverse" ? [0] : [] };
}

function updateOriginConstraintVisibility() {
  const field = document.getElementById("originConstraintField");
  if (!field) return;

  const fitType = activeSeries().fit.type;
  document.getElementById("exponentialConstraintField").style.display =
    (fitType === "exponentialE" || fitType === "exponentialQ") ? "block" : "none";
  document.getElementById("initialValue").disabled = !activeSeries().fit.fixInitialValue;
  document.getElementById("powerConstraintField").style.display = fitType === "power" ? "block" : "none";
  document.getElementById("exponent").disabled = !activeSeries().fit.fixExponent;
  I18n.bind(document.getElementById("powerFitHint"), activeSeries().fit.fixExponent ? "fit.powerFixedHint" : "fit.powerFreeHint");
  document.getElementById("fitHeading").hidden = fitType === "none";
  document.getElementById("showFitEquationField").style.display = fitType === "none" ? "none" : "flex";
  document.getElementById("showFitParametersField").style.display = fitType === "none" ? "none" : "flex";
  field.style.display = ["quadraticGeneral", "cubic", "quartic"].includes(fitType)
    ? "block"
    : "none";
}

// Bound work independently of user input, including overflowing ratios and
// minor steps that underflow to zero. Multiply indices instead of accumulating.
function axisTicks(max, step, maxIntervals = AXIS_POLICY.maxIntervals, min = 0) {
  const span = max - min;
  const ratio = span / step;
  const reduced = !Number.isFinite(ratio) || ratio > maxIntervals;
  let effectiveStep = step;
  if (reduced) {
    const stride = Math.ceil(ratio / maxIntervals);
    effectiveStep = Number.isFinite(stride) ? step * stride : span / maxIntervals;
    if (!Number.isFinite(effectiveStep) || effectiveStep <= 0) effectiveStep = span;
  }

  const values = [];
  for (let i = 0; i <= maxIntervals; i++) {
    const value = i * effectiveStep;
    if (!Number.isFinite(value) || value / span > 1 + 1e-12) break;
    values.push(Math.min(min + value, max));
  }
  return { values, reduced, step: effectiveStep };
}

function niceAxisStep(span, minimum = span / AXIS_POLICY.targetIntervals) {
  const lowerBound = Math.max(Number.MIN_VALUE, minimum, span / AXIS_POLICY.targetIntervals);
  const exponent = Math.floor(Math.log10(lowerBound));
  for (const factor of [1, 2, 5, 10]) {
    const step = Number(`${factor}e${exponent}`);
    if (Number.isFinite(step) && step >= lowerBound && span / step <= AXIS_POLICY.maxIntervals) return step;
  }
  return Math.max(span, lowerBound);
}

function readAxis(chart, axis) {
  return { min: chart[`${axis}Min`], max: chart[`${axis}Max`], step: chart[`${axis}Step`] };
}

function validAxisRange({ min, max }) {
  return Number.isFinite(min) && Number.isFinite(max) && max > min && Number.isFinite(max - min);
}

function denseAxisStep({ min, max, step }) {
  return !Number.isFinite((max - min) / step) || (max - min) / step > AXIS_POLICY.maxIntervals;
}

// Pure edit policy. Draft text is never replaced unless a range edit adjusts the step.
function evaluateAxisEdit(current, field, draft, axisName, finalize = false) {
  const axis = { ...current };
  const result = { axis, rangeError: null, stepError: null, stepInput: null };
  const value = parseNum(draft);
  if (field === "max" && String(draft).trim() === "") {
    result.rangeError = "";
    return result;
  }
  if (field === "min" || field === "max") {
    const candidate = { ...axis, [field]: value };
    if (!validAxisRange(candidate)) {
      result.rangeError = t("error.axisRange", { axis: axisName });
      return result;
    }
    const span = candidate.max - candidate.min;
    if ((field === "max" && value !== current.max && span <= current.step) || denseAxisStep(candidate)) {
      candidate.step = niceAxisStep(span);
      result.stepInput = String(candidate.step);
    }
    result.axis = candidate;
    result.rangeError = result.stepError = "";
    return result;
  }
  if (Number.isFinite(value) && value > 0) {
    if (value > axis.max - axis.min) {
      result.stepError = t(axis.min === 0 ? "error.axisStepMaximum" : "error.axisStepRange", { axis: axisName });
    } else if (denseAxisStep({ ...axis, step: value })) {
      result.stepError = t("error.axisStepSmall", { axis: axisName });
    } else {
      axis.step = value;
      result.stepError = "";
    }
  } else if (finalize) {
    result.stepError = t("error.axisStepPositive", { axis: axisName, step: fmt(axis.step, 8) });
  }
  return result;
}

// Axis fields show the decimal separator of the interface language; parseNum reads both.
function setAxisInput(id, value) {
  axisDrafts[id] = String(value).replace(".", I18n.decimal);
  document.getElementById(id).value = axisDrafts[id];
}

function setAxisStepInput(axis, value) {
  setAxisInput(`${axis}Step`, value);
}

function syncAxisSteps() {
  for (const axis of ["x", "y"]) {
    const id = `${axis}Step`;
    if (!denseAxisStep(readAxis(appState.chart, axis))) continue;
    const step = niceAxisStep(appState.chart[`${axis}Max`] - appState.chart[`${axis}Min`]);
    appState.chart[id] = step;
    setAxisStepInput(axis, step);
  }
}

function defaultInitialValue(rows) {
  const row = rows.find(row => parseNum(row.xText) === 0 && Number.isFinite(parseNum(row.yText)));
  return row ? row.yText.trim() : "1";
}

function syncInitialValueDefaults() {
  for (const series of appState.series) {
    if (!series.fit.initialValueEdited) series.fit.initialValue = defaultInitialValue(series.rows);
  }
  const series = activeSeries();
  if (!series.fit.initialValueEdited) document.getElementById("initialValue").value = series.fit.initialValue;
}

function refreshAfterEdit() {
  syncInitialValueDefaults();
  draw();
}

let activeTheme = "light";
const themeFontsReady = new Map();
function ensureThemeFont(theme) {
  const font = THEMES[theme].fontLoad;
  if (!font || !document.fonts) return Promise.resolve();
  if (!themeFontsReady.has(font)) themeFontsReady.set(font, document.fonts.load(font).catch(() => []));
  return themeFontsReady.get(font);
}

// A theme whose font lacks some letters can replace them on screen.
function themeDisplayText(text) {
  const { displayText } = THEMES[activeTheme].palette;
  return displayText ? displayText(text) : text;
}

// Keep source text on each node so changing themes never loses Finnish spelling.
const themeTextSources = new WeakMap();
// Dynamic messages update only their own text node. Retain the source for theme changes.
function setThemeText(element, text) {
  const source = String(text);
  const display = themeDisplayText(source);
  if (element.textContent !== display) element.textContent = display;
  if (element.firstChild) themeTextSources.set(element.firstChild, { source, display });
}

// Full UI text refresh is only needed when the theme or language changes.
function refreshThemeText() {
  if (!document.createTreeWalker) return;
  const walker = document.createTreeWalker(document.body, 4);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentElement.closest("script, style, textarea, #tableXHeader, #tableYHeader, #seriesTabs, #activeSeriesLabel")) continue;
    const saved = themeTextSources.get(node);
    const source = saved && node.nodeValue === saved.display ? saved.source : node.nodeValue;
    const display = themeDisplayText(source);
    if (display !== node.nodeValue) node.nodeValue = display;
    themeTextSources.set(node, {source, display});
  }
}

function refreshSlogan(theme = activeTheme) {
  document.getElementById("slogan").textContent = THEMES[theme].slogan || slogan;
}

// One <img> serves every theme, so only the selected theme's logo is downloaded.
function showThemeLogo(logo) {
  const image = document.getElementById("themeLogo");
  document.getElementById("brandName").hidden = Boolean(logo);
  image.hidden = !logo;
  if (!logo || image.getAttribute("src") === logo.src) return;
  // Browsers keep painting the previous picture until the next one has loaded.
  image.style.visibility = "hidden";
  image.onload = image.onerror = () => { image.style.visibility = ""; };
  image.alt = logo.alt;
  image.setAttribute("src", logo.src);
}

function applyTheme(theme) {
  if (!Object.hasOwn(THEMES, theme)) return;
  const settings = THEMES[theme];
  const previous = activeTheme;
  applyThemeColors(settings);
  activeTheme = theme;
  I18n.setTheme(theme);
  const allowedFits = settings.allowedFits;
  const fitSelect = document.getElementById("fitType");
  for (const option of fitSelect.options || []) {
    option.hidden = option.disabled = Boolean(allowedFits && !allowedFits.includes(option.value));
  }
  if (allowedFits) {
    for (const series of appState.series) {
      if (!allowedFits.includes(series.fit.type)) series.fit.type = settings.defaultFit;
    }
    fitSelect.value = activeSeries().fit.type;
    updateOriginConstraintVisibility();
  }
  document.getElementById("brandName").textContent = settings.brandName;
  showThemeLogo(settings.logo);
  if (previous !== theme) THEMES[previous].leave?.();
  settings.enter?.();
  settings.load?.().then(() => {
    if (activeTheme === theme) draw();
  });
  if (settings.fontLoad) ensureThemeFont(theme).then(() => {
    if (activeTheme === theme) draw();
  });
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.setAttribute("data-theme-tone", settings.tone);
  refreshSlogan(theme);
  updateSeriesLabels(); // the theme can change the colors of the series
  document.getElementById("themeSelect").value = theme;
  document.getElementById("chartCopyOptionsBtn").hidden = !settings.showCopyOptions;
  setChartCopyMenuOpen(false);
  I18n.apply();
  refreshThemeText();
}

let embedded = false; // only the chart is shown, inside another page

function chartViewport() {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.parentElement.getBoundingClientRect();
  // Fit the original aspect ratio to whole physical pixels.
  // Round the available edges inward so the canvas cannot be clipped.
  const minX = Math.ceil(rect.left * dpr);
  const minY = Math.ceil(rect.top * dpr);
  const maxX = Math.floor(rect.right * dpr);
  const maxY = Math.floor(rect.bottom * dpr);
  // An embedded chart fills the frame that the other page gave it.
  const pixelHeight = Math.max(1, embedded ? maxY - minY : Math.min(Math.floor((maxX - minX) / 1.1), maxY - minY));
  const pixelWidth = Math.max(1, embedded ? maxX - minX : Math.min(Math.round(pixelHeight * 1.1), maxX - minX));
  const cssWidth = pixelWidth / dpr;
  const cssHeight = pixelHeight / dpr;
  const left = Math.round((minX + maxX - pixelWidth) / 2) / dpr - rect.left;
  const top = Math.round((minY + maxY - pixelHeight) / 2) / dpr - rect.top;
  return { cssWidth, cssHeight, pixelWidth, pixelHeight, left, top, dpr };
}

// Two significant digits, or more when the ends of a narrow range would look the same.
function formatRange({ min, max }) {
  let digits = 2;
  while (digits < 12 && fmt(min, digits) === fmt(max, digits)) digits++;
  return { min: fmt(min, digits), max: fmt(max, digits) };
}

function draw(previewX = null) {
  document.getElementById("tableDecimalHint").hidden = I18n.language !== "fi" ||
    !activeSeries().rows.some(row => usesDecimalPoint(row.xText) || usesDecimalPoint(row.yText));
  const { cssWidth, cssHeight, pixelWidth, pixelHeight, left, top } = chartViewport();
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  canvas.style.left = `${left}px`;
  canvas.style.top = `${top}px`;
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
  ctx.setTransform(canvas.width / cssWidth, 0, 0, canvas.height / cssHeight, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  const seriesResults = appState.series.map(prepareSeries);
  const { fit, area, hidden } = seriesResults.find(series => series.id === appState.activeSeriesId);
  syncTraceControls(fit);
  const { range } = activeSeries().fit;
  document.getElementById("fitRangeField").hidden = !range;
  if (range) setThemeText(document.getElementById("fitRangeText"), t("fit.range", formatRange(range)));
  // Let illustrated theme backgrounds show through the on-screen chart.
  // Export keeps its opaque palette background.
  const palette = THEMES[activeTheme].transparentChart
    ? { ...CHART_PALETTES[activeTheme], gridBackground: CHART_PALETTES[activeTheme].background, background: null }
    : CHART_PALETTES[activeTheme];
  // Only a pinned point belongs in shared links and exports.
  const trace = previewX === null ? appState.trace : { ...appState.trace, x: previewX };
  const result = renderChart(ctx, { cssWidth, cssHeight }, appState.chart,
    seriesResults, appState.activeSeriesId, trace, palette);
  currentTraceGeometry = result.traceGeometry;
  const point = result.traceGeometry.point;
  const coordinates = document.getElementById("traceCoordinates");
  const lines = point ? ["x = " + fmt(point.x), "y = " + fmt(point.y)] : [];
  if (point?.k !== undefined) lines.push("k = " + (Number.isFinite(point.k) ? fmt(point.k) : "—"));
  if (area && !hidden) lines.push(`${formatRange(area).min} ≤ x ≤ ${formatRange(area).max}`, "A = " + (area.value === null ? "—" : fmt(area.value)));
  coordinates.hidden = !lines.length;
  coordinates.textContent = lines.join("\n");
  setFitMessage(document.getElementById("fitEquation"), fit.error || fit.equation);
  document.getElementById("hidePointsField").style.display = fit.evaluate ? "flex" : "none";
  setThemeText(document.getElementById("gridStatus"),
    [...Object.values(axisRangeErrors), ...Object.values(axisStepErrors)].filter(Boolean).map(value => I18n.retranslate(value)).join(" ") || result.gridMessage);
  document.getElementById("axisFontSizeValue").textContent = appState.chart.axisFontSize;
  document.getElementById("pointSizeValue").textContent = appState.chart.pointSize;
  document.getElementById("gridContrastValue").textContent = appState.chart.gridContrast;
}

// Blend toward the axes to strengthen grid lines in both light and dark themes.
function gridContrastPalette(palette, contrast = 100) {
  const amount = Math.max(50, Math.min(300, contrast));
  if (amount === 100) return palette;
  const target = amount < 100 ? (palette.gridBackground || palette.background || "#ffffff") : palette.axes;
  const blend = amount < 100 ? 1 - amount / 100 : (amount - 100) / 200 * 0.75;
  const mix = color => "#" + [1, 3, 5].map(offset => {
    const from = parseInt(color.slice(offset, offset + 2), 16);
    const to = parseInt(target.slice(offset, offset + 2), 16);
    return Math.round(from + (to - from) * blend).toString(16).padStart(2, "0");
  }).join("");
  return { ...palette, grid: mix(palette.grid), minor: mix(palette.minor) };
}

// Canvas renderer: no form reads, DOM messages, model writes or fit calculations.
function renderChart(ctx, viewport, chart, seriesResults, activeId, trace, palette = CHART_PALETTES.light) {
  if (palette.displayText) {
    chart = {...chart, xTitle: palette.displayText(chart.xTitle), yTitle: palette.displayText(chart.yTitle)};
    seriesResults = seriesResults.map(series => ({...series, name: palette.displayText(series.name)}));
  }
  const layout = calculateChartLayout(viewport, chart);
  layout.palette = gridContrastPalette(palette, chart.gridContrast);
  if (palette.background) {
    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, viewport.cssWidth, viewport.cssHeight);
  }
  if (palette.series) seriesResults = seriesResults.map(series => ({ ...series,
    color: palette.series[series.color.toLowerCase()] || series.color }));
  const gridMessage = drawGridAndAxes(ctx, layout, chart);
  // Hiding a series must not change how the remaining ones are drawn.
  const multiple = seriesResults.length > 1;
  seriesResults = seriesResults.filter(series => !series.hidden);
  const active = seriesResults.find(series => series.id === activeId);
  if (active?.range) drawFitRange(ctx, layout, active.range);
  if (active?.area?.value != null) drawArea(ctx, layout, active);
  const point = tracePoint(layout, active?.fit.evaluate, trace);
  if (point && trace.tangent && active.fit.derivative) {
    point.k = active.fit.derivative(point.x, point.y);
  }
  const drawMarks = target => {
    for (const series of seriesResults) {
      drawFitCurve(target, layout, series.fit.evaluate, multiple ? series.color : palette.fit, series.fit.discontinuities);
    }
    if (point?.k === undefined) drawTrace(target, layout, active?.fit.evaluate, trace, point);
    for (const series of seriesResults.filter(series => !series.hidePoints)) drawDataPoints(target, layout, series.points, series.color);
    if (point?.k !== undefined) drawTrace(target, layout, active?.fit.evaluate, trace, point);
  };
  if (palette.renderMarks) palette.renderMarks(ctx, viewport, drawMarks);
  else drawMarks(ctx);
  if (multiple) drawSeriesLegend(ctx, layout, seriesResults);
  else if (active) drawFitEquation(ctx, layout, active.fit, active.showEquation);
  drawAxisTitles(ctx, layout, chart);
  return { traceGeometry: { ...layout, fitFn: active?.fit.evaluate, point }, gridMessage };
}

// The part of the x-axis whose points the active series' fit uses. Neutral gray suits every theme.
function drawFitRange(ctx, { xMin, xMax, sx, margin, plotH }, range) {
  if (range.max < xMin || range.min > xMax) return;
  const left = sx(Math.max(xMin, range.min)), right = sx(Math.min(xMax, range.max));
  ctx.fillStyle = "rgba(128, 134, 145, 0.28)";
  ctx.fillRect(left, margin.top, right - left, plotH);
}

// The integral of the fitted curve over the range: below the x-axis it is negative.
// Null when the curve is not defined on the whole range, such as 1/x at zero.
function signedArea({ evaluate, discontinuities = [] }, { min, max }) {
  if (discontinuities.some(x => x >= min && x <= max)) return null;
  const width = max - min, steps = 1000;
  let sum = 0, size = 0;
  // Simpson's rule. The substitution x = min + width * u²(3 - 2u) keeps it accurate where a curve starts vertically, such as √x.
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    let y;
    try { y = evaluate(i === steps ? max : min + width * u * u * (3 - 2 * u)); } catch { return null; }
    if (!Number.isFinite(y)) return null;
    const part = y * 6 * u * (1 - u) * (i % 2 ? 4 : 2);
    sum += part;
    size += Math.abs(part);
  }
  if (Math.abs(sum) < size * 1e-12) return 0; // Only rounding noise is left when the two sides cancel out.
  const area = sum * width / (3 * steps);
  return Number.isFinite(area) ? area : null;
}

function drawArea(ctx, { xMin, xMax, yMin, yMax, sx, sy }, { area, color, fit }) {
  const left = Math.max(xMin, area.min), right = Math.min(xMax, area.max);
  if (left >= right) return;
  const y = value => sy(Math.max(yMin, Math.min(yMax, value)));
  const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.4)`;
  ctx.beginPath();
  ctx.moveTo(sx(left), y(0));
  for (let i = 0; i <= 400; i++) {
    const x = left + (right - left) * i / 400;
    ctx.lineTo(sx(x), y(fit.evaluate(x)));
  }
  ctx.lineTo(sx(right), y(0));
  ctx.closePath();
  ctx.fill();
}

// Reuse one transparent low-resolution layer per output canvas.
function drawSeriesLegend(ctx, layout, seriesResults) {
  const { margin, plotW, responsiveAxisFontSize } = layout;
  const padding = 6;
  const lineHeight = responsiveAxisFontSize * 1.5;
  const x = margin.left + 12, y = layout.annotationTop + 12;
  const availableWidth = plotW - 24;
  if (availableWidth <= 2 * padding) return;
  ctx.save();
  ctx.font = `600 ${responsiveAxisFontSize}px ${layout.palette.fontFamily || "system-ui, sans-serif"}`;
  const entries = seriesResults.flatMap(series => {
    const lines = series.showEquation && series.fit.evaluate ? series.fit.equation.split("\n") : [];
    // An equation that was asked for shows even when the name does not.
    if (!series.hideLegend) lines[0] = series.name + (lines.length ? ": " + lines[0] : "");
    return lines.map(text => ({ text, color: series.color }));
  });
  if (!entries.length) return;
  const labels = entries.map(entry => entry.text);
  const textWidth = labels.reduce((width, label) => Math.max(width, equationText(ctx, label)), 0);
  const width = Math.min(availableWidth, textWidth + 2 * padding);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = layout.palette.overlay;
  ctx.fillRect(x, y, width, lineHeight * entries.length + 2 * padding);
  entries.forEach((entry, index) => {
    ctx.fillStyle = entry.color;
    equationText(ctx, labels[index], x + padding, y + padding + index * lineHeight, width - 2 * padding);
  });
  ctx.restore();
}

function calculateChartLayout({ cssWidth, cssHeight, centerPlot = false }, chart) {
  // Akselirajat eivät skaalaudu automaattisesti datan perusteella.
  // Jos kenttä käy muokkauksen aikana tyhjänä/virheellisenä,
  // käytetään viimeisintä kelvollista arvoa.
  const xMax = chart.xMax;
  const xMin = chart.xMin ?? 0;
  const yMax = chart.yMax;
  const yMin = chart.yMin ?? 0;

  // Axis text scales with the chart dimensions, so browser zoom keeps
  // the visual proportions much more consistent.
  const axisScalePercent = chart.axisFontSize;
  const axisScale = axisScalePercent / 100;

  const chartReference = Math.min(cssWidth, cssHeight);
  const baseSize = Math.max(10, Math.min(22, chartReference * 0.026));
  const pointRadius = baseSize * 0.35 * ((chart.pointSize ?? 100) / 100);
  const responsiveAxisFontSize = baseSize * axisScale;
  const responsiveTitleFontSize = responsiveAxisFontSize * 1.2;

  const compact = cssHeight < 540;
  const margin = {
    left: Math.max(70, responsiveAxisFontSize * 5.2),
    right: Math.max(22, responsiveAxisFontSize * 1.8),
    top: Math.max(compact ? 12 : 20, responsiveAxisFontSize * (compact ? 1.2 : 1.7)),
    bottom: Math.max(compact ? 48 : 66, responsiveTitleFontSize * (compact ? 3.2 : 4.1))
  };
  if (centerPlot) margin.right = margin.left;
  const plotW = cssWidth - margin.left - margin.right;
  const plotH = cssHeight - margin.top - margin.bottom;

  const sx = x => margin.left + ((x - xMin) / (xMax - xMin)) * plotW;
  const sy = y => margin.top + plotH - ((y - yMin) / (yMax - yMin)) * plotH;

  const xStep = chart.xStep;
  const yStep = chart.yStep;
  const xAxisY = chart.xAxisPosition === "zero" && yMin <= 0 && yMax >= 0
    ? sy(0) : margin.top + plotH;
  const yAxisX = chart.yAxisPosition === "zero" && xMin <= 0 && xMax >= 0
    ? sx(0) : margin.left;
  const annotationTop = margin.top + (chart.axisTitlesNearAxes && chart.yTitle.trim()
    ? responsiveTitleFontSize * 1.6 : 0);
  return { cssWidth, cssHeight, xMin, xMax, yMin, yMax, xStep, yStep, margin,
    plotW, plotH, sx, sy, xAxisY, yAxisX, annotationTop, responsiveAxisFontSize, responsiveTitleFontSize, pointRadius, palette: CHART_PALETTES.light };
}

function drawGridAndAxes(ctx, layout, chart) {
  const { xMin, xMax, yMin, yMax, xStep, yStep, margin, plotW, plotH, sx, sy, xAxisY, yAxisX, responsiveAxisFontSize } = layout;
  ctx.font = `${responsiveAxisFontSize}px ${layout.palette.fontFamily || "system-ui, sans-serif"}`;
  // Align straight lines to the backing-store pixel grid. Leave curves,
  // points and text antialiased; do not change their mathematical coordinates.
  const { a: scaleX, d: scaleY } = ctx.getTransform();
  function verticalLine(x, y1, y2, width, color) {
    const pixels = Math.max(1, Math.round(width * scaleX));
    const left = Math.round(x * scaleX - pixels / 2);
    const top = Math.round(Math.min(y1, y2) * scaleY);
    const bottom = Math.round(Math.max(y1, y2) * scaleY);
    ctx.fillStyle = color;
    ctx.fillRect(left / scaleX, top / scaleY, pixels / scaleX, (bottom - top) / scaleY);
  }
  function horizontalLine(y, x1, x2, width, color) {
    const pixels = Math.max(1, Math.round(width * scaleY));
    const top = Math.round(y * scaleY - pixels / 2);
    const left = Math.round(Math.min(x1, x2) * scaleX);
    const right = Math.round(Math.max(x1, x2) * scaleX);
    ctx.fillStyle = color;
    ctx.fillRect(left / scaleX, top / scaleY, (right - left) / scaleX, pixels / scaleY);
  }

  const { showGrid, showMinorGrid, xMinorDivisions, yMinorDivisions } = chart;
  // Keep the grid light at common laptop display scales (125–150%).
  // Major lines still become thicker with contrast, while minor lines stay fine.
  const majorGridWidth = 0.8 + Math.max(0, Math.min(200, (chart.gridContrast ?? 100) - 100)) / 250;
  const minorGridWidth = 0.65;

  const xTicks = axisTicks(xMax, xStep, AXIS_POLICY.maxIntervals, xMin);
  const yTicks = axisTicks(yMax, yStep, AXIS_POLICY.maxIntervals, yMin);
  const xMinorTicks = axisTicks(xMax, xStep / xMinorDivisions, AXIS_POLICY.maxMinorIntervals, xMin);
  const yMinorTicks = axisTicks(yMax, yStep / yMinorDivisions, AXIS_POLICY.maxMinorIntervals, yMin);
  const gridMessage =
    xTicks.reduced || yTicks.reduced ||
    (showGrid && showMinorGrid && (xMinorTicks.reduced || yMinorTicks.reduced))
      ? t("warning.grid")
      : "";

  // Minor grid first, so the darker main grid stays visually dominant.
  if (showGrid && showMinorGrid) {
    for (const x of xMinorTicks.values) {
      const majorIndex = (x - xMin) / xStep;
      if (Math.abs(majorIndex - Math.round(majorIndex)) < 1e-8) continue;
      verticalLine(sx(x), margin.top, margin.top + plotH, minorGridWidth, layout.palette.minor);
    }
    for (const y of yMinorTicks.values) {
      const majorIndex = (y - yMin) / yStep;
      if (Math.abs(majorIndex - Math.round(majorIndex)) < 1e-8) continue;
      horizontalLine(sy(y), margin.left, margin.left + plotW, minorGridWidth, layout.palette.minor);
    }
  }

  for (const x of xTicks.values) {
    const px = sx(x);
    if (showGrid) verticalLine(px, margin.top, margin.top + plotH, majorGridWidth, layout.palette.grid);
    ctx.fillStyle = layout.palette.numbers;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const atMovedCrossing = x === 0 && yAxisX !== margin.left && px === yAxisX;
    if (atMovedCrossing) ctx.textAlign = "left";
    if (x !== 0 || chart.showXZero !== false) ctx.fillText(fmt(x, 8), px + (atMovedCrossing ? 6 : 0), xAxisY + 10);
  }

  for (const y of yTicks.values) {
    const py = sy(y);
    if (showGrid) horizontalLine(py, margin.left, margin.left + plotW, majorGridWidth, layout.palette.grid);
    ctx.fillStyle = layout.palette.numbers;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    // One zero label is enough when both axes meet inside the plot.
    if ((y !== 0 || chart.showYZero !== false) && !(y === 0 && xAxisY !== margin.top + plotH && yAxisX !== margin.left && xTicks.values.includes(0) && chart.showXZero !== false)) {
      ctx.fillText(fmt(y, 8), yAxisX - 10, py);
    }
  }

  // Draw each axis and its arrow stem as one pixel-aligned rectangle.
  const arrow = chart.showAxisArrows ? axisArrowSize(layout) : null;
  const extension = arrow ? arrow.length - arrow.head / 2 : 0;
  verticalLine(yAxisX, margin.top - extension, margin.top + plotH + (xAxisY === margin.top + plotH ? 1 : 0), 1.6, layout.palette.axes);
  horizontalLine(xAxisY, margin.left - (yAxisX === margin.left ? 1 : 0), margin.left + plotW + extension, 1.6 , layout.palette.axes);

  // Overlap ticks through the full axis thickness, including the outer corner pixels.
  const axisPixelsX = Math.max(1, Math.round(1.6 * scaleX));
  const axisPixelsY = Math.max(1, Math.round(1.6 * scaleY));
  const tickTop = Math.round(xAxisY * scaleY - axisPixelsY / 2) / scaleY;
  const tickRight = (Math.round(yAxisX * scaleX - axisPixelsX / 2) + axisPixelsX) / scaleX;
  for (const x of xTicks.values) {
    verticalLine(sx(x), tickTop, xAxisY + 6, 1.4, layout.palette.axes);
  }
  for (const y of yTicks.values) {
    horizontalLine(sy(y), yAxisX - 6, tickRight, 1.4, layout.palette.axes);
  }

  if (chart.showAxisArrows) drawAxisArrows(ctx, layout);
  return gridMessage;
}

function axisArrowSize({ margin, responsiveAxisFontSize }) {
  const length = Math.min(16, responsiveAxisFontSize * 0.9, margin.top - 2, margin.right - 2);
  return { length, head: length * 0.6, halfWidth: length * 0.22 };
}

function drawAxisArrows(ctx, layout) {
  const { margin, plotW } = layout;
  const { length, head, halfWidth } = axisArrowSize(layout);
  const { a: scaleX, d: scaleY } = ctx.getTransform();
  const centered = (value, scale) => {
    const pixels = Math.max(1, Math.round(1.6 * scale));
    return (Math.round(value * scale - pixels / 2) + pixels / 2) / scale;
  };
  const xAxisY = centered(layout.xAxisY, scaleY);
  const yAxisX = centered(layout.yAxisX, scaleX);
  const right = margin.left + plotW;
  ctx.save();
  ctx.fillStyle = layout.palette.axes;
  ctx.beginPath();
  ctx.moveTo(right + length, xAxisY);
  ctx.lineTo(right + length - head, xAxisY - halfWidth);
  ctx.lineTo(right + length - head, xAxisY + halfWidth);
  ctx.closePath();
  ctx.moveTo(yAxisX, margin.top - length);
  ctx.lineTo(yAxisX - halfWidth, margin.top - length + head);
  ctx.lineTo(yAxisX + halfWidth, margin.top - length + head);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// A fit through values exactly on the axis limit may differ from it by rounding.
function insideYRange({ yMin, yMax }, y) {
  const tolerance = (yMax - yMin) * 1e-9;
  return Number.isFinite(y) && y >= yMin - tolerance && y <= yMax + tolerance;
}

function drawFitCurve(ctx, layout, fitFn, color = "#111827", discontinuities = []) {
  if (!fitFn) return;
  const { xMin, xMax, yMin, yMax, sx, sy } = layout;
  const evaluate = x => {
    try { return fitFn(x); } catch { return NaN; }
  };
  const inside = y => insideYRange(layout, y);
  const plot = (method, { x, y }) => ctx[method](sx(x), sy(Math.max(yMin, Math.min(yMax, y))));
  // Last visible point on the way from a visible point to one that is not.
  const edge = (visible, hidden) => {
    let a = visible, b = hidden.x;
    for (let i = 0; i < 60; i++) {
      const x = a.x + (b - a.x) / 2;
      if (x === a.x || x === b) break;
      const y = evaluate(x);
      if (inside(y)) a = { x, y }; else b = x;
    }
    return a;
  };
  // A steep curve can cross the whole plot between two samples.
  const crossing = (from, to) => {
    const rising = from.y < yMin && to.y > yMax;
    if (!rising && !(from.y > yMax && to.y < yMin)) return null;
    let a = from.x, b = to.x;
    for (let i = 0; i < 60; i++) {
      const x = a + (b - a) / 2;
      const y = evaluate(x);
      if (inside(y)) return { x, y };
      if (!Number.isFinite(y) || x === a || x === b) return null;
      if ((y < yMin) === rising) a = x; else b = x;
    }
    return null;
  };

  const samples = 400;
  const xs = Array.from({ length: samples + 1 }, (_, i) => xMin + (xMax - xMin) * i / samples);
  const breaks = discontinuities.filter(x => x >= xMin && x <= xMax);
  const points = [...new Set([...xs, ...breaks])].sort((a, b) => a - b)
    .map(x => ({ x, y: breaks.includes(x) ? NaN : evaluate(x) }));

  if (layout.palette?.glow) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = layout.palette.glow;
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  points.forEach((point, i) => {
    const previous = points[i - 1];
    if (inside(point.y)) {
      if (!previous) plot("moveTo", point);
      else {
        if (!inside(previous.y)) plot("moveTo", edge(point, previous));
        plot("lineTo", point);
      }
    } else if (previous && inside(previous.y)) {
      plot("lineTo", edge(previous, point));
    } else if (previous) {
      const middle = crossing(previous, point);
      if (middle) {
        plot("moveTo", edge(middle, previous));
        plot("lineTo", edge(middle, point));
      }
    }
  });
  ctx.stroke();
  if (layout.palette?.glow) ctx.restore();
}

function tracePoint(layout, fitFn, trace) {
  if (!trace.enabled || trace.x == null || !fitFn) return null;
  const x = Math.max(layout.xMin, Math.min(layout.xMax, trace.x));
  const y = fitFn(x);
  return insideYRange(layout, y) ? { x, y } : null;
}

// Limit the line in data coordinates so canvas and SVG share the same endpoints.
function drawTangent(ctx, { sx, sy, xMin, xMax, yMin, yMax }, { x, y, k }) {
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (!Number.isFinite(k)) {
    ctx.moveTo(sx(x), sy(yMin));
    ctx.lineTo(sx(x), sy(yMax));
  } else {
    const left = k === 0 ? xMin : Math.max(xMin, x + ((k > 0 ? yMin : yMax) - y) / k);
    const right = k === 0 ? xMax : Math.min(xMax, x + ((k > 0 ? yMax : yMin) - y) / k);
    ctx.moveTo(sx(left), sy(y + k * (left - x)));
    ctx.lineTo(sx(right), sy(y + k * (right - x)));
  }
  ctx.stroke();
}

function drawTrace(ctx, layout, fitFn, trace, point = tracePoint(layout, fitFn, trace)) {
  if (!point) return;
  const { sx, sy, xAxisY, yAxisX } = layout;
  const { x, y } = point;
  const px = sx(x);
  const py = sy(y);

  ctx.save();
  ctx.strokeStyle = layout.palette.trace;
  ctx.fillStyle = layout.palette.trace;
  if (point.k !== undefined) {
    drawTangent(ctx, layout, point);
  } else {
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);

    // Pysty- ja vaakasuora apuviiva akseleille.
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, xAxisY);
    ctx.moveTo(px, py);
    ctx.lineTo(yAxisX, py);
    ctx.stroke();

    ctx.setLineDash([]);
  }
  ctx.beginPath();
  ctx.arc(px, py, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDataPoints(ctx, layout, allData, color = "#2563eb") {
  const { xMin, xMax, yMin, yMax, sx, sy } = layout;
  const radius = layout.pointRadius;
  const visible = allData.filter(p => p.x >= xMin && p.x <= xMax && p.y >= yMin && p.y <= yMax);
  const visibleIncluded = visible.filter(p => !p.ignored);
  const visibleIgnored = visible.filter(p => p.ignored);
  if (layout.palette.glow) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = layout.palette.glow * 0.5;
  }

  // Mittauspisteet
  ctx.fillStyle = color;
  visibleIncluded.forEach(p => {
    if (layout.palette.drawMarker?.(ctx, sx(p.x), sy(p.y), layout)) return;
    ctx.beginPath();
    ctx.arc(sx(p.x), sy(p.y), radius, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.strokeStyle = color;
  ctx.lineWidth = radius * 0.35;
  visibleIgnored.forEach(p => {
    const px = sx(p.x);
    const py = sy(p.y);
    const r = radius * 0.9;

    ctx.beginPath();
    ctx.moveTo(px - r, py - r);
    ctx.lineTo(px + r, py + r);
    ctx.moveTo(px + r, py - r);
    ctx.lineTo(px - r, py + r);
    ctx.stroke();
  });
  if (layout.palette.glow) ctx.restore();
}

function drawFitEquation(ctx, layout, fit, showEquation) {
  const { plotW, margin, responsiveTitleFontSize } = layout;
  const { evaluate: fitFn, equation } = fit;
  // Draw the equation above the grid and data, inset from the y-axis.
  if (showEquation && fitFn && equation) {
    const inset = 12;
    const padding = 6;
    const availableWidth = plotW - 2 * inset;
    if (availableWidth > 2 * padding) {
      const fontSize = responsiveTitleFontSize;
      const textX = margin.left + inset + padding;
      const textY = layout.annotationTop + inset + padding;

      ctx.save();
      ctx.font = `600 ${fontSize}px ${layout.palette.fontFamily || "system-ui, sans-serif"}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const lines = equation.split("\n");
      const textWidth = Math.min(Math.max(...lines.map(line => equationText(ctx, line))), availableWidth - 2 * padding);
      ctx.fillStyle = layout.palette.overlay;
      ctx.fillRect(textX - padding, textY - padding, textWidth + 2 * padding, fontSize * 1.3 * lines.length + 2 * padding);
      ctx.fillStyle = layout.palette.text;
      lines.forEach((line, i) => equationText(ctx, line, textX, textY + i * fontSize * 1.3, availableWidth - 2 * padding));
      ctx.restore();
    }
  }

}

function drawAxisTitles(ctx, layout, chart) {
  const { cssHeight, margin, plotW, plotH, responsiveTitleFontSize } = layout;
  // axis titles
  ctx.fillStyle = layout.palette.text;
  ctx.font = `600 ${responsiveTitleFontSize}px ${layout.palette.fontFamily || "system-ui, sans-serif"}`;

  const xTitle = chart.xTitle.trim();
  const yTitle = chart.yTitle.trim();

  if (chart.axisTitlesNearAxes) {
    const gap = Math.max(6, responsiveTitleFontSize * 0.4);
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText(xTitle, margin.left + plotW - gap, layout.xAxisY - gap, Math.max(1, plotW - 2 * gap));
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(yTitle, layout.yAxisX + gap + 4, margin.top + gap - 4,
      Math.max(1, layout.cssWidth - layout.yAxisX - 2 * gap - 4));
    return;
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(xTitle, margin.left + plotW/2, cssHeight - (cssHeight < 540 ? 4 : 12));

  ctx.save();
  // A small embedded chart has no room to spare between the title and the numbers.
  ctx.translate(embedded ? 6 : 22, margin.top + plotH/2);
  ctx.rotate(-Math.PI/2);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(yTitle, 0, 0);
  ctx.restore();
}

// The new row goes below the cell being edited, or to the end when no cell is.
// Pressing the button takes the focus from the cell, so the row is noted before that.
let rowBeingEdited = null;
document.getElementById("addRow").addEventListener("pointerdown", () => {
  const cell = document.activeElement;
  rowBeingEdited = cell?.classList?.contains("data-input") ? cell.closest("tr")?.dataset.rowId : null;
});
document.getElementById("addRow").addEventListener("click", () => {
  const series = activeSeries();
  const above = series.rows.findIndex(row => row.id === rowBeingEdited);
  rowBeingEdited = null;
  addRow();
  const index = above < 0 ? series.rows.length - 1 : above + 1;
  if (index < series.rows.length - 1) {
    series.rows.splice(index, 0, series.rows.pop());
    const rows = body.querySelectorAll("tr");
    body.insertBefore(rows[rows.length - 1], rows[index]);
  }
  focusDataCell(index, 0);
});

document.getElementById("clearBtn").addEventListener("click", () => {
  const series = activeSeries();
  if (seriesHasData(series) && !window.confirm(t("clear.confirm", { name: seriesName(series) }))) return;
  series.rows = Array.from({ length: DEFAULT_ROWS }, () => createDataRow());
  series.fit.range = null;
  renderDataTable(series);
  syncMinorGridControls();
  refreshAfterEdit();
});

AXIS_FIELDS.forEach(id => {
  const element = document.getElementById(id);
  axisDrafts[id] = String(element.value);
  let debounceTimer = null;

  function commitAxisValue({ finalize = false, render = true } = {}) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
    axisDrafts[id] = String(element.value);
    const axis = id[0];
    const result = evaluateAxisEdit(readAxis(appState.chart, axis), id.slice(1).toLowerCase(), axisDrafts[id], axis, finalize);
    for (const field of ["Min", "Max", "Step"]) appState.chart[`${axis}${field}`] = result.axis[field.toLowerCase()];
    if (result.rangeError !== null) axisRangeErrors[id] = result.rangeError;
    if (result.stepError !== null) axisStepErrors[axis] = result.stepError;
    if (result.stepInput !== null) setAxisStepInput(axis, result.stepInput);
    if (render) draw();
  }

  element.addEventListener("input", () => {
    axisDrafts[id] = String(element.value);
    axisStepErrors[id[0]] = "";
    clearTimeout(debounceTimer);
    if (id.endsWith("Max") && String(element.value).trim() === "") {
      commitAxisValue();
      return;
    }

    // Odota, onko käyttäjä vielä kirjoittamassa tai pyyhkimässä.
    // Näin esim. 20 -> 2 -> "" nopeasti ei koskaan piirrä arvoa 2.
    debounceTimer = setTimeout(() => {
      commitAxisValue();
    }, AXIS_POLICY.inputDelay);
  });

  axisCommitters.set(id, commitAxisValue);

  element.addEventListener("blur", () => {
    commitAxisValue({ finalize: true });
  });

  element.addEventListener("change", () => {
    commitAxisValue({ finalize: true });
  });

  element.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;

    event.preventDefault();
    commitAxisValue({ finalize: true });
    element.blur();
  });
});

const deferredAxisFields = new Set(AXIS_FIELDS);

function handleSettingEdit(id) {
  updateSetting(id, true);
  if (id === "xTitle" || id === "yTitle") syncTableHeaders();
  if (id === "fitType" || id === "fixInitialValue" || id === "fixExponent") updateOriginConstraintVisibility();
  if (id === "showMinorGrid") syncMinorGridControls();
  if (id === "showMinValues") syncAdvancedSettings();
  refreshAfterEdit();
}

["xTitle","yTitle","xMin","xMax","yMin","yMax","xStep","yStep","xMinorDivisions","yMinorDivisions","fitType","throughOrigin","axisFontSize","gridContrast","pointSize","showGrid","showMinorGrid","showMinValues","xAxisPosition","yAxisPosition","axisTitlesNearAxes","showAxisArrows","showXZero","showYZero","showFitEquation","showFitParameters","hidePoints","fixInitialValue","initialValue","fixExponent","exponent"].forEach(id => {
  const element = document.getElementById(id);
  updateSetting(id);

  // Axis max/step fields are intentionally NOT redrawn on every keystroke.
  // This prevents temporary values such as 20 -> 2 -> "" from making
  // the graph jump while the user is replacing a number.
  if (deferredAxisFields.has(id)) return;
  const handleEdit = () => handleSettingEdit(id);
  element.addEventListener("input", handleEdit);
  element.addEventListener("change", handleEdit);
});

document.getElementById("showAdvancedSettings").addEventListener("click", () => {
  appState.chart.showAdvancedSettings = !appState.chart.showAdvancedSettings;
  syncAdvancedSettings();
});

for (let i = 0; i < DEFAULT_ROWS; i++) addRow();


const statusTimers = new Map();
const statusMessages = new Map();

function setCopyStatus(id, message, { error = false, timeout = 0 } = {}) {
  clearTimeout(statusTimers.get(id));
  statusTimers.delete(id);
  const element = document.getElementById(id);
  statusMessages.set(id, message);
  setThemeText(element, message);
  element.classList.toggle("grid-warning", error);
  if (timeout) statusTimers.set(id, setTimeout(() => {
    statusMessages.delete(id);
    element.textContent = "";
    element.classList.remove("grid-warning");
    statusTimers.delete(id);
  }, timeout));
}

async function writeClipboardPayload({ plainText, htmlTable, image }) {
  const clipboard = navigator.clipboard;
  if (!clipboard) throw new Error(t("error.clipboard"));
  const richData = image ? { "image/png": image } : htmlTable ? {
    "text/html": new Blob([htmlTable], { type: "text/html" }),
    "text/plain": new Blob([plainText], { type: "text/plain" })
  } : null;
  if (richData) {
    try {
      await clipboard.write([new ClipboardItem(richData)]);
      return image ? "image" : "html";
    } catch (error) {
      if (plainText === undefined) throw error;
    }
  }
  await clipboard.writeText(plainText);
  return "text";
}

// Wide enough to stay sharp across a document page; SVG covers print quality.
const COPY_IMAGE_MIN_WIDTH = 1400;

async function createChartImage(theme = activeTheme) {
  await ensureThemeFont(theme);
  await THEMES[theme].load?.();
  if (!Object.hasOwn(CHART_PALETTES, theme)) throw new Error(t("error.theme"));
  const viewport = chartViewport();
  // The right margin grows as wide as the left one to center the plot. The image grows by the same amount, so the plot keeps its shape.
  const { margin } = calculateChartLayout(viewport, appState.chart);
  const scale = viewport.pixelWidth / viewport.cssWidth;
  viewport.cssWidth += margin.left - margin.right;
  const output = document.createElement("canvas");
  // Same layout as on screen, drawn with more pixels when the screen has few.
  const enlarge = Math.max(1, COPY_IMAGE_MIN_WIDTH / (viewport.cssWidth * scale));
  output.width = Math.round(viewport.cssWidth * scale * enlarge);
  output.height = Math.round(viewport.pixelHeight * enlarge);
  const outputContext = output.getContext("2d");
  outputContext.setTransform(output.width / viewport.cssWidth, 0, 0, output.height / viewport.cssHeight, 0, 0);
  // The export is opaque, including light mode, and never redraws the visible canvas.
  const palette = { ...CHART_PALETTES[theme], background: CHART_PALETTES[theme].background || "#ffffff" };
  // Canvas shadows ignore the transform, so enlarge the glow separately.
  if (palette.glow) palette.glow *= enlarge;
  renderChart(outputContext, { ...viewport, centerPlot: true }, appState.chart, appState.series.map(prepareSeries),
    appState.activeSeriesId, appState.trace, palette);
  const blob = await new Promise(resolve => output.toBlob(resolve, "image/png"));
  if (!blob) throw new Error(t("error.image"));
  return blob;
}

async function createChartSvg(theme = activeTheme) {
  if (!Object.hasOwn(CHART_PALETTES, theme)) throw new Error(t("error.theme"));
  await ensureThemeFont(theme);
  await THEMES[theme].load?.();
  const viewport = chartViewport();
  const svg = new SvgChartContext(viewport.cssWidth, viewport.cssHeight, document.createElement("canvas").getContext("2d"));
  // SVG keeps marks as vectors instead of an on-screen raster layer.
  const palette = { ...CHART_PALETTES[theme], renderMarks: null, background: CHART_PALETTES[theme].background || "#ffffff" };
  renderChart(svg, viewport, appState.chart, appState.series.map(prepareSeries), appState.activeSeriesId, appState.trace, palette);
  return new Blob([svg.serialize(THEMES[theme].svgStyle)], { type: "image/svg+xml;charset=utf-8" });
}

async function downloadChartSvg() {
  const button = document.getElementById("downloadSvgBtn");
  if (button.disabled) return;
  button.disabled = true;
  try {
    const blob = await createChartSvg();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    try {
      link.href = url;
      link.download = "fuzzplot.svg";
      link.hidden = true;
      document.body.appendChild(link);
      link.click();
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    setCopyStatus("shareStatus", t("status.downloaded"), { timeout: 1800 });
  } catch {
    setCopyStatus("shareStatus", t("error.svgDownload"), { error: true });
  } finally { button.disabled = false; }
}
document.getElementById("downloadSvgBtn").addEventListener("click", downloadChartSvg);

async function copyChartToClipboard(theme = "light") {
  try {
    await writeClipboardPayload({ image: await createChartImage(theme) });
    setCopyStatus("chartCopyStatus", t("status.copied"), { timeout: 1500 });
  } catch {
    setCopyStatus("chartCopyStatus", t("status.copyFailed"), { error: true });
  }
}

function buildTableClipboard(series, chart) {
  const rows = series.rows.map(row => [row.xText.trim(), row.yText.trim()])
    .filter(([x, y]) => x !== "" || y !== "");
  const xHeader = chart.xTitle.trim() || "x";
  const yHeader = chart.yTitle.trim() || "y";
  const plainText = [`${xHeader}\t${yHeader}`, ...rows.map(([x, y]) => `${x}\t${y}`)].join("\r\n");

  // Excel-like Office HTML. This is intentionally close to the kind of HTML
  // Microsoft Office places on the clipboard when copying a small cell range.
  const htmlRows = rows.map(([x, y]) => `
    <tr>
      <td class="xl65">${escapeHtml(x)}</td>
      <td class="xl65">${escapeHtml(y)}</td>
    </tr>
  `).join("");

  const htmlTable = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:x="urn:schemas-microsoft-com:office:excel"
          xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta charset="utf-8">
      <meta name="ProgId" content="Excel.Sheet">
      <meta name="Generator" content="Microsoft Excel">
      <style>
        table {
          border-collapse: collapse;
          table-layout: auto;
          width: auto;
          font-family: Calibri, Arial, sans-serif;
          font-size: 11pt;
          mso-table-lspace: 0pt;
          mso-table-rspace: 0pt;
        }

        th, td {
          border: 1px solid #000;
          padding: 0 14px;
          margin: 0;
          text-align: center;
          vertical-align: middle;
          white-space: nowrap;
          height: 18px;
          mso-number-format: General;
        }

        th {
          font-weight: 700;
        }

        .xl65 {
          mso-number-format: General;
        }
      </style>
    </head>
    <body>
      <!--StartFragment-->
      <table align="center" cellspacing="0" cellpadding="0" style="margin-left:auto;margin-right:auto;">
        <tr>
          <th>${escapeHtml(xHeader)}</th>
          <th>${escapeHtml(yHeader)}</th>
        </tr>
        ${htmlRows}
      </table>
      <!--EndFragment-->
    </body>
    </html>
  `;

  return { plainText, htmlTable };
}

async function copyTableToClipboard() {
  try {
    await writeClipboardPayload(buildTableClipboard(activeSeries(), appState.chart));
    setCopyStatus("tableCopyStatus", t("status.copied"), { timeout: 1800 });
  } catch {
    setCopyStatus("tableCopyStatus", t("status.copyFailed"), { error: true, timeout: 1800 });
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

const traceBtn = document.getElementById("traceBtn");

const tangentBtn = document.getElementById("tangentBtn");

const areaBtn = document.getElementById("areaBtn");

function syncTraceControls(fit) {
  tangentBtn.hidden = !fit.derivative;
  const areaShown = Boolean(activeSeries().fit.area);
  areaBtn.hidden = !fit.evaluate || activeSeries().hidden;
  areaBtn.classList.toggle("active", areaShown);
  areaBtn.setAttribute("aria-pressed", String(areaShown));
  if (tangentBtn.hidden && appState.trace.tangent) {
    appState.trace = { enabled: false, x: null };
  }
  const { enabled, tangent } = appState.trace;
  for (const button of [traceBtn, tangentBtn]) {
    const pressed = enabled && (button === tangentBtn) === Boolean(tangent);
    button.classList.toggle("active", pressed);
    button.setAttribute("aria-pressed", String(pressed));
  }
  syncChartCursor();
}

let pointerInPlot = false;

function syncChartCursor() {
  const { enabled, x } = appState.trace;
  canvas.style.cursor = enabled && x !== null && !rangeDrag?.moved ? "pointer"
    : enabled || (pointerInPlot && !embedded) ? "crosshair" : "";
}

function toggleTrace(tangent) {
  const { enabled, x, tangent: current } = appState.trace;
  const turnOff = enabled && Boolean(current) === tangent;
  appState.trace = { enabled: !turnOff, x: turnOff ? null : x };
  if (!turnOff && tangent) appState.trace.tangent = true;
  draw();
}

traceBtn.addEventListener("click", () => toggleTrace(false));
tangentBtn.addEventListener("click", () => toggleTrace(true));
areaBtn.addEventListener("click", () => {
  setRange("area", activeSeries().fit.area ? null : firstAreaRange());
});

function traceGridTick(pixel, axis, layout, chart, tolerance) {
  const { min, max, step } = readAxis(layout, axis);
  const scale = axis === "x" ? layout.sx : layout.sy;
  const ticks = axisTicks(max, step, AXIS_POLICY.maxIntervals, min).values;
  if (chart.showMinorGrid) {
    const minorStep = step / chart[axis + "MinorDivisions"];
    ticks.push(...axisTicks(max, minorStep, AXIS_POLICY.maxMinorIntervals, min).values);
  }
  const distance = tick => Math.abs(scale(tick) - pixel);
  const nearest = ticks.reduce((best, tick) => distance(tick) < distance(best) ? tick : best);
  return distance(nearest) <= tolerance ? nearest : null;
}

// Search outward from the click so a curve with several branches uses the nearest crossing.
function nearestTraceIntersection(x, target, layout) {
  const { xMin, xMax, yMin, yMax, fitFn, plotW, sy } = layout;
  const step = (xMax - xMin) / plotW;
  let best = null;
  for (const edge of [xMin, xMax]) {
    const direction = Math.sign(edge - x);
    let a = x;
    let ya = fitFn(a);
    for (let i = 1; i <= Math.ceil(plotW) && a !== edge; i++) {
      let b = Math.max(xMin, Math.min(xMax, x + direction * i * step));
      let yb = fitFn(b);
      if (!Number.isFinite(yb)) break;
      if (yb === target || (ya < target) !== (yb < target)) {
        for (let n = 0; n < 60 && yb !== target; n++) {
          const mid = a + (b - a) / 2;
          if (mid === a || mid === b) break;
          const value = fitFn(mid);
          if (!Number.isFinite(value)) break;
          if (value !== target && (value < target) === (ya < target)) a = mid;
          else { b = mid; yb = value; }
        }
        // A sign change across a vertical asymptote is not an intersection.
        if (yb >= yMin && yb <= yMax && Math.abs(sy(yb) - sy(target)) < 1e-6 &&
            (best === null || Math.abs(b - x) < Math.abs(best - x))) best = b;
        break;
      }
      a = b;
      ya = yb;
    }
  }
  return best;
}

function traceClickX(clickX, clickY, layout, chart, touch) {
  const tolerance = touch ? 12 : 4;
  const { xMin, xMax, yMin, yMax, margin, plotW, plotH, fitFn, sy } = layout;
  const x = xMin + ((clickX - margin.left) / plotW) * (xMax - xMin);
  const y = fitFn(x);
  // Choose the tracking axis before snapping, even directly over a vertical grid line.
  if (Number.isFinite(y) && clickY < sy(y) - 1e-6) {
    const pointerY = yMin + ((margin.top + plotH - clickY) / plotH) * (yMax - yMin);
    const target = chart.showGrid ? traceGridTick(clickY, "y", layout, chart, tolerance) ?? pointerY : pointerY;
    if (Math.abs(sy(target) - sy(y)) < 1e-6) return x;
    return nearestTraceIntersection(x, target, layout) ?? x;
  }
  return chart.showGrid ? traceGridTick(clickX, "x", layout, chart, tolerance) ?? x : x;
}

function plotPointer(event, layout) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * layout.cssWidth / rect.width;
  const py = (event.clientY - rect.top) * layout.cssHeight / rect.height;
  const { margin, plotW, plotH } = layout;
  return { px, py, inside: px >= margin.left && px <= margin.left + plotW &&
    py >= margin.top && py <= margin.top + plotH };
}

function tracePointerX(event) {
  const layout = currentTraceGeometry;
  if (!layout?.fitFn) return null;
  const { px, py, inside } = plotPointer(event, layout);
  if (!inside) return null;
  return traceClickX(px, py, layout, appState.chart, event.pointerType === "touch");
}

// Dragging sideways on the chart selects the x range that the active series' fit uses,
// or the one whose area is computed while the area tool is on. Neither changes the other.
const RANGE_DRAG_PIXELS = 5; // A shorter movement is a click.
let rangeDrag = null;
let suppressChartClick = false;

function setRange(target, range) {
  activeSeries().fit[target] = range;
  draw();
}

function setFitRange(range) {
  setRange("range", range);
}

function rangeTarget() {
  return activeSeries().fit.area && !areaBtn.hidden ? "area" : "range";
}

function wholeRange() {
  return { min: currentTraceGeometry.xMin, max: currentTraceGeometry.xMax };
}

function firstAreaRange() {
  return activeSeries().fit.range ? { ...activeSeries().fit.range } : wholeRange();
}

function dragRange(from, to, { xMin, xMax, margin, plotW }) {
  const span = xMax - xMin;
  // Keep no more digits than the pointer can resolve; shared links stay short.
  const unit = 10 ** Math.floor(Math.log10(span / plotW));
  const value = px => {
    const ratio = Math.max(0, Math.min(1, (px - margin.left) / plotW));
    if (ratio === 0) return xMin;
    if (ratio === 1) return xMax;
    return Number((Math.round((xMin + ratio * span) / unit) * unit).toPrecision(12));
  };
  return { min: value(Math.min(from, to)), max: value(Math.max(from, to)) };
}

canvas.addEventListener("pointerdown", event => {
  suppressChartClick = false;
  if (embedded || event.button || event.isPrimary === false || activeSeries().hidden) return;
  const { px, inside } = plotPointer(event, currentTraceGeometry);
  if (!inside) return;
  const target = rangeTarget();
  rangeDrag = { px, moved: false, target, previous: activeSeries().fit[target], pointerId: event.pointerId };
  canvas.setPointerCapture?.(event.pointerId); // Follow the drag even outside the chart.
});

canvas.addEventListener("pointermove", event => {
  const { px, inside } = plotPointer(event, currentTraceGeometry);
  pointerInPlot = inside;
  syncChartCursor();
  if (!rangeDrag || event.pointerId !== rangeDrag.pointerId) return;
  if (!rangeDrag.moved && Math.abs(px - rangeDrag.px) < RANGE_DRAG_PIXELS) return;
  if (!rangeDrag.moved) {
    rangeDrag.moved = true;
    cancelTraceFrame();
  }
  const range = dragRange(rangeDrag.px, px, currentTraceGeometry);
  if (range.max > range.min) setRange(rangeDrag.target, range);
});

function endRangeDrag(keep) {
  if (!rangeDrag) return;
  const { moved, target, previous } = rangeDrag;
  rangeDrag = null;
  if (!moved) return;
  suppressChartClick = true;
  if (!keep) setRange(target, previous);
  else syncChartCursor();
}

canvas.addEventListener("pointerup", () => endRangeDrag(true));
canvas.addEventListener("pointercancel", () => endRangeDrag(false)); // For example the page started to scroll.
window.addEventListener("keydown", event => {
  if (event.key === "Escape" && rangeDrag?.moved) endRangeDrag(false);
});
// Ctrl+A (Cmd+A) with the pointer on the chart selects its whole width, like a drag from edge to edge.
let pointerOnChart = false;
canvas.addEventListener("pointermove", () => { pointerOnChart = true; });
canvas.addEventListener("pointerleave", () => { pointerOnChart = false; });
window.addEventListener("keydown", event => {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key?.toLowerCase() !== "a") return;
  if (!pointerOnChart || embedded || rangeDrag || activeSeries().hidden) return;
  // In a text field the shortcut keeps selecting the text.
  if (event.target?.closest?.('input:not([type="checkbox"], [type="range"], [type="color"]), textarea, dialog')) return;
  event.preventDefault();
  setRange(rangeTarget(), wholeRange());
});
document.getElementById("clearFitRange").addEventListener("click", () => {
  setFitRange(null);
  document.getElementById("fitType").focus();
});

let traceFrame = null;

function cancelTraceFrame() {
  if (traceFrame !== null) window.cancelAnimationFrame(traceFrame);
  traceFrame = null;
}

canvas.addEventListener("pointermove", event => {
  if (event.pointerType === "touch" || rangeDrag?.moved || !appState.trace.enabled || appState.trace.x !== null) return;
  cancelTraceFrame();
  traceFrame = window.requestAnimationFrame(() => {
    traceFrame = null;
    if (!appState.trace.enabled || appState.trace.x !== null) return;
    const x = tracePointerX(event);
    if (x !== (currentTraceGeometry?.point?.x ?? null)) draw(x);
  });
});

function clearTracePreview() {
  cancelTraceFrame();
  if (appState.trace.enabled && appState.trace.x === null && currentTraceGeometry?.point) draw();
}

canvas.addEventListener("pointerleave", clearTracePreview);
canvas.addEventListener("pointercancel", clearTracePreview);

canvas.addEventListener("click", event => {
  if (suppressChartClick) {
    suppressChartClick = false;
    return;
  }
  const trace = appState.trace;
  if (!trace.enabled) {
    if (embedded || !plotPointer(event, currentTraceGeometry).inside) return;
    if (rangeTarget() === "area") setRange("area", firstAreaRange());
    else if (activeSeries().fit.range) setFitRange(null);
    return;
  }
  cancelTraceFrame();
  const x = tracePointerX(event);
  if (x === null) return;
  // Touch has no hover, so each tap places the point directly.
  if (trace.x !== null && event.pointerType !== "touch") {
    trace.x = null;
    draw(x);
  } else if (tracePoint(currentTraceGeometry, currentTraceGeometry.fitFn, { enabled: true, x })) {
    trace.x = x;
    draw();
  }
});

function setChartCopyMenuOpen(open) {
  document.getElementById("chartCopyMenu").hidden = !open;
  document.getElementById("chartCopyOptionsBtn").setAttribute("aria-expanded", String(open));
}
document.getElementById("copyChartBtn").addEventListener("click", () => {
  setChartCopyMenuOpen(false);
  return copyChartToClipboard();
});
document.getElementById("chartCopyOptionsBtn").addEventListener("click", () => {
  setChartCopyMenuOpen(document.getElementById("chartCopyMenu").hidden);
});
for (const id of ["copyChartThemedBtn", "copyChartLightBtn"]) {
  document.getElementById(id).addEventListener("click", () => {
    setChartCopyMenuOpen(false);
    document.getElementById("chartCopyOptionsBtn").focus();
    return copyChartToClipboard(id === "copyChartLightBtn" ? "light" : activeTheme);
  });
}
window.addEventListener("pointerdown", event => {
  if (!document.getElementById("chartCopyActions").contains(event.target)) setChartCopyMenuOpen(false);
});
window.addEventListener("keydown", event => {
  if (event.key === "Escape" && !document.getElementById("chartCopyMenu").hidden) {
    setChartCopyMenuOpen(false);
    document.getElementById("chartCopyOptionsBtn").focus();
  }
});
document.getElementById("chartCopyActions").addEventListener("focusout", event => {
  if (!document.getElementById("chartCopyActions").contains(event.relatedTarget)) setChartCopyMenuOpen(false);
});
document.getElementById("copyTableBtn").addEventListener("click", copyTableToClipboard);
document.getElementById("addSeriesBtn").addEventListener("click", addSeries);
document.getElementById("removeSeriesBtn").addEventListener("click", removeSeries);
document.getElementById("seriesName").addEventListener("input", event => {
  activeSeries().name = event.target.value;
  updateSeriesLabels();
  draw();
});
document.getElementById("seriesColor").addEventListener("input", event => {
  activeSeries().color = event.target.value;
  updateSeriesLabels();
  draw();
});
document.getElementById("showLegend").addEventListener("change", event => {
  activeSeries().hideLegend = !event.target.checked;
  draw();
});
document.getElementById("showSeries").addEventListener("change", event => {
  activeSeries().hidden = !event.target.checked;
  updateSeriesLabels();
  draw();
});

// Versioned sharing format. Internal IDs, DOM state and calculated fits are omitted.
const SHARE_LIMITS = { url: 8000, bytes: 262144, series: 50, rows: 2000 };
const sharedChartKeys = ["xTitle", "yTitle", "xMin", "xMax", "yMin", "yMax", "xStep", "yStep",
  "xMinorDivisions", "yMinorDivisions", "axisFontSize", "gridContrast", "pointSize", "showGrid", "showMinorGrid", "showAdvancedSettings", "showMinValues",
  "xAxisPosition", "yAxisPosition", "axisTitlesNearAxes", "showAxisArrows", "showXZero", "showYZero"];
const sharedFitTypes = ["none", "linear", "proportional", "quadratic", "quadraticGeneral",
  "cubic", "quartic", "exponentialE", "exponentialQ", "power", "sqrt", "inverse"];

function createSnapshot(state = appState) {
  return validateSnapshot({
    version: 1,
    chart: Object.fromEntries(sharedChartKeys.map(key => [key, state.chart[key]])),
    active: state.series.findIndex(series => series.id === state.activeSeriesId),
    trace: { ...state.trace },
    series: state.series.map(series => ({
      number: series.number, name: series.name, color: series.color, ...(series.hidden ? { hidden: true } : {}), ...(series.hideLegend ? { hideLegend: true } : {}),
      rows: series.rows.map(row => [row.xText, row.yText, row.ignored]),
      fit: { ...series.fit, initialValueEdited: !!series.fit.initialValueEdited }
    }))
  });
}

function validateSnapshot(value) {
  const invalid = () => { throw new Error(t("error.shareInvalid")); };
  const object = v => { if (!v || typeof v !== "object" || Array.isArray(v)) invalid(); return v; };
  const text = (v, max) => { if (typeof v !== "string" || v.length > max) invalid(); return v; };
  const bool = v => { if (typeof v !== "boolean") invalid(); return v; };
  const number = (v, min, max = Number.MAX_VALUE, integer = false) => {
    if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max || (integer && !Number.isInteger(v))) invalid();
    return v;
  };
  object(value);
  if (value.version !== 1) throw new Error(t("error.shareVersion"));
  const c = object(value.chart), chart = {};
  for (const key of ["xTitle", "yTitle"]) chart[key] = text(c[key], 512);
  for (const key of ["xStep", "yStep"]) chart[key] = number(c[key], Number.MIN_VALUE);
  for (const axis of ["x", "y"]) {
    // Older links omit minima; reveal any nonzero minimum saved before the toggle existed.
    const min = chart[`${axis}Min`] = number(c[`${axis}Min`] === undefined ? 0 : c[`${axis}Min`], -Number.MAX_VALUE);
    const max = chart[`${axis}Max`] = number(c[`${axis}Max`], -Number.MAX_VALUE);
    if (!validAxisRange({ min, max }) || denseAxisStep(readAxis(chart, axis))) invalid();
  }
  chart.showAdvancedSettings = c.showAdvancedSettings === undefined
    ? chart.xMin !== 0 || chart.yMin !== 0 : bool(c.showAdvancedSettings);
  const minimumFields = c.showMinValues === undefined ? false : bool(c.showMinValues);
  chart.showMinValues = minimumFields || chart.xMin !== 0 || chart.yMin !== 0;
  chart.axisTitlesNearAxes = c.axisTitlesNearAxes === undefined ? false : bool(c.axisTitlesNearAxes);
  chart.showAxisArrows = c.showAxisArrows === undefined ? false : bool(c.showAxisArrows);
  const legacyZero = c.showOrigin === undefined ? true : bool(c.showOrigin);
  chart.showXZero = c.showXZero === undefined ? legacyZero : bool(c.showXZero);
  chart.showYZero = c.showYZero === undefined ? legacyZero : bool(c.showYZero);
  // Older links could store zero positions behind an unchecked enable box.
  const positionsEnabled = c.customAxisPositions === undefined ? true : bool(c.customAxisPositions);
  for (const key of ["xAxisPosition", "yAxisPosition"]) {
    chart[key] = c[key] === undefined ? "edge" : c[key];
    if (!["edge", "zero"].includes(chart[key])) invalid();
    if (!positionsEnabled) chart[key] = "edge";
  }
  for (const key of ["xMinorDivisions", "yMinorDivisions"]) chart[key] = number(c[key], 1, AXIS_POLICY.maxMinorDivisions, true);
  chart.axisFontSize = number(c.axisFontSize, 70, 160);
  chart.gridContrast = number(c.gridContrast === undefined ? 100 : c.gridContrast, 50, 300);
  chart.pointSize = c.pointSize === undefined ? 100 : number(c.pointSize, 50, 150);
  for (const key of ["showGrid", "showMinorGrid"]) chart[key] = bool(c[key]);
  if (!Array.isArray(value.series) || !value.series.length || value.series.length > SHARE_LIMITS.series) invalid();
  let rowCount = 0;
  const numbers = new Set();
  const series = value.series.map(raw => {
    object(raw);
    const n = number(raw.number, 1, 1000000, true);
    if (numbers.has(n)) invalid();
    numbers.add(n);
    const color = text(raw.color, 7);
    if (!/^#[0-9a-f]{6}$/i.test(color)) invalid();
    if (!Array.isArray(raw.rows) || (rowCount += raw.rows.length) > SHARE_LIMITS.rows) invalid();
    const rows = raw.rows.map(row => {
      if (!Array.isArray(row) || row.length !== 3) invalid();
      return [text(row[0], 128), text(row[1], 128), bool(row[2])];
    });
    const f = object(raw.fit);
    if (!sharedFitTypes.includes(f.type)) invalid();
    const fit = { type: f.type, throughOrigin: bool(f.throughOrigin), showEquation: bool(f.showEquation),
      showParameters: f.showParameters === undefined ? false : bool(f.showParameters),
      ...(f.hidePoints !== undefined && bool(f.hidePoints) ? { hidePoints: true } : {}),
      fixInitialValue: bool(f.fixInitialValue), initialValue: text(f.initialValue, 128),
      fixExponent: f.fixExponent === undefined ? false : bool(f.fixExponent),
      exponent: f.exponent === undefined ? "2" : text(f.exponent, 128),
      initialValueEdited: bool(f.initialValueEdited) };
    for (const key of ["range", "area"]) {
      if (f[key] === undefined || f[key] === null) continue;
      const range = object(f[key]);
      fit[key] = { min: number(range.min, -Number.MAX_VALUE), max: number(range.max, -Number.MAX_VALUE) };
      if (fit[key].max <= fit[key].min) invalid();
    }
    // Only hidden series carry the flag; a lone series is always shown.
    const hidden = raw.hidden !== undefined && bool(raw.hidden) && value.series.length > 1;
    return { number: n, name: text(raw.name, 200), color, ...(hidden ? { hidden } : {}),
      ...(raw.hideLegend !== undefined && bool(raw.hideLegend) ? { hideLegend: true } : {}), rows, fit };
  });
  const trace = object(value.trace);
  return { version: 1, chart, series, active: number(value.active, 0, series.length - 1, true),
    trace: { enabled: bool(trace.enabled),
      ...(trace.tangent !== undefined && bool(trace.tangent) ? { tangent: true } : {}),
      x: trace.x === null ? null : number(trace.x, -Number.MAX_VALUE) } };
}

async function readBoundedStream(stream, limit) {
  const reader = stream.getReader(), chunks = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > limit) throw new Error(t("error.shareSize"));
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

async function encodeSnapshot(snapshot) {
  if (typeof CompressionStream === "undefined") throw new Error(t("error.compression"));
  const bytes = new TextEncoder().encode(JSON.stringify(validateSnapshot(snapshot)));
  if (bytes.length > SHARE_LIMITS.bytes) throw new Error(t("error.chartSize"));
  const compressed = await readBoundedStream(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate")), SHARE_LIMITS.bytes);
  let binary = "";
  for (const byte of compressed) binary += String.fromCharCode(byte);
  return "v1." + btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function decodeSnapshot(payload) {
  if (payload.length > SHARE_LIMITS.url) throw new Error(t("error.linkLength"));
  if (!payload.startsWith("v1.")) throw new Error(t("error.shareVersion"));
  if (typeof DecompressionStream === "undefined") throw new Error(t("error.decompression"));
  const encoded = payload.slice(3);
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) throw new Error(t("error.linkCorrupt"));
  try {
    const binary = atob(encoded.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
    const decoded = await readBoundedStream(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")), SHARE_LIMITS.bytes);
    return validateSnapshot(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(decoded)));
  } catch (error) {
    throw new Error(t("error.openLink", { error: error.message }));
  }
}

function stateFromSnapshot(snapshot) {
  const value = validateSnapshot(snapshot);
  let rowId = 1;
  const series = value.series.map((s, i) => ({ ...s, fit: { range: null, hidePoints: false, area: null, ...s.fit }, hidden: Boolean(s.hidden), hideLegend: Boolean(s.hideLegend), id: `series-${i + 1}`,
    rows: s.rows.map(([xText, yText, ignored]) => ({ id: `row-${rowId++}`, xText, yText, ignored })) }));
  return { chart: value.chart, series, activeSeriesId: series[value.active].id, trace: value.trace };
}

function syncAllControls() {
  for (const key of sharedChartKeys) {
    if (key === "showAdvancedSettings") continue;
    const element = document.getElementById(key);
    const value = appState.chart[key];
    if (typeof value === "boolean") element.checked = value;
    else if (AXIS_FIELDS.includes(key)) setAxisInput(key, value);
    else element.value = String(value);
  }
  syncActiveSeriesControls();
  syncAdvancedSettings();
  syncTableHeaders();
  syncMinorGridControls();
}

// The sender may have used the other language; text that is not a number stays as it is.
function localizeNumberText(text) {
  return Number.isFinite(parseNum(text)) ? text.replace(/[.,]/, I18n.decimal) : text;
}

function applySnapshot(snapshot) {
  // Build a complete replacement before mutating the live model or controls.
  const state = stateFromSnapshot(snapshot);
  for (const { rows, fit } of state.series) {
    for (const row of rows) {
      row.xText = localizeNumberText(row.xText);
      row.yText = localizeNumberText(row.yText);
    }
    for (const key of ["initialValue", "exponent"]) fit[key] = localizeNumberText(fit[key]);
  }
  Object.assign(appState, state);
  seriesPropertiesOpen = false;
  nextSeriesId = state.series.length + 1;
  nextRowId = state.series.reduce((total, series) => total + series.rows.length, 1);
  axisStepErrors.x = axisStepErrors.y = "";
  for (const key of Object.keys(axisRangeErrors)) axisRangeErrors[key] = "";
  syncAllControls();
  refreshAfterEdit();
}

function finishAxisEdits() {
  for (const commit of axisCommitters.values()) commit({ finalize: true, render: false });
  draw();
  for (const id of AXIS_FIELDS) {
    if (parseNum(axisDrafts[id]) !== appState.chart[id]) {
      throw new Error(t("error.axisBeforeShare"));
    }
  }
}

// The axes-only format is readable and stores only differences from its v1 defaults.
// Keep these defaults stable; introduce a new version if the link defaults change.
// Wire-format defaults are fixed for old links, independent of the launch language.
const AXES_LINK_DEFAULTS = Object.freeze({ ...DEFAULT_CHART, xTitle: "aika (s)", yTitle: "matka (m)" });
const MATH_CHART = Object.freeze({
  ...AXES_LINK_DEFAULTS,
  xTitle: "", yTitle: "", xMin: -8, xMax: 8, yMin: -8, yMax: 8, xStep: 1, yStep: 1,
  axisFontSize: 85, showXZero: false, showYZero: false, showAxisArrows: true,
  xAxisPosition: "zero", yAxisPosition: "zero", axisTitlesNearAxes: true, showAdvancedSettings: true, showMinValues: true
});
const AXES_LINK_FIELDS = Object.freeze({
  xt: "xTitle", yt: "yTitle", xmin: "xMin", xmax: "xMax", ymin: "yMin", ymax: "yMax",
  xstep: "xStep", ystep: "yStep", xminor: "xMinorDivisions", yminor: "yMinorDivisions",
  font: "axisFontSize", contrast: "gridContrast", points: "pointSize", grid: "showGrid", minor: "showMinorGrid", advanced: "showAdvancedSettings", minima: "showMinValues",
  xaxis: "xAxisPosition", yaxis: "yAxisPosition", names: "axisTitlesNearAxes", arrows: "showAxisArrows", xzero: "showXZero", yzero: "showYZero"
});

function createAxesSnapshot(chart) {
  return validateSnapshot({ version: 1, chart, active: 0, trace: { enabled: false, x: null },
    series: [{ ...createSeries(1, "", 0), rows: Array.from({ length: DEFAULT_ROWS }, () => ["", "", false]) }]
  });
}

function encodeAxesLink(chart) {
  const validated = createAxesSnapshot(chart).chart;
  if (sharedChartKeys.every(key => validated[key] === MATH_CHART[key])) return "math";
  const params = new URLSearchParams({ axes: "1" });
  for (const [key, field] of Object.entries(AXES_LINK_FIELDS)) {
    const value = validated[field];
    if (value !== AXES_LINK_DEFAULTS[field]) params.set(key, typeof value === "boolean" ? (value ? "1" : "0") : String(value));
  }
  return params.toString();
}

function decodeAxesLink(payload) {
  if (payload.length > SHARE_LIMITS.url) throw new Error(t("error.linkLength"));
  const params = new URLSearchParams(payload);
  if (params.get("axes") !== "1") throw new Error(t("error.shareVersion"));
  sharedAxesHidden(params, true);
  const chart = { ...AXES_LINK_DEFAULTS }, seen = new Set();
  for (const [key, value] of params) {
    if (seen.has(key)) throw new Error(t("error.axesInvalid"));
    seen.add(key);
    if (key === "axes" || key === "tools") continue;
    if (key === "origin") {
      if (value !== "0" && value !== "1") throw new Error(t("error.axesInvalid"));
      if (!params.has("xzero")) chart.showXZero = value === "1";
      if (!params.has("yzero")) chart.showYZero = value === "1";
      continue;
    }
    if (!Object.hasOwn(AXES_LINK_FIELDS, key)) throw new Error(t("error.axesUnknown"));
    const field = AXES_LINK_FIELDS[key];
    const type = typeof AXES_LINK_DEFAULTS[field];
    if ((type === "boolean" && value !== "0" && value !== "1") || (type === "number" && !value.trim())) {
      throw new Error(t("error.axesInvalid"));
    }
    chart[field] = type === "boolean" ? value === "1" : type === "number" ? Number(value) : value;
  }
  return createAxesSnapshot(chart);
}

function decodeMathLink(payload) {
  const params = new URLSearchParams(payload);
  if (params.getAll("math").length !== 1 || !["math", "math=true"].includes(payload.split("&", 1)[0]) ||
      [...params.keys()].some(key => key !== "math" && key !== "tools")) {
    throw new Error(t("error.mathInvalid"));
  }
  sharedAxesHidden(params, true);
  return createAxesSnapshot(MATH_CHART);
}

function sharedAxesHidden(params, defaultHidden) {
  const values = params.getAll("tools");
  if (values.length > 1 || (values.length === 1 && values[0] !== "0" && values[0] !== "1")) {
    throw new Error(t("error.axesVisibility"));
  }
  return values.length ? values[0] === "0" : defaultHidden;
}

async function createShareURL(scope = "chart") {
  const url = new URL(window.location.href);
  finishAxisEdits();
  if (scope === "axes") {
    url.hash = encodeAxesLink(appState.chart);
  } else {
    syncInitialValueDefaults();
    const payload = await encodeSnapshot(createSnapshot());
    url.hash = `plot=${payload}`;
  }
  const params = new URLSearchParams(url.hash.slice(1));
  const hideAxes = scope === "axes" || document.getElementById("axisControls").hidden;
  if (url.hash !== "#math") {
    params.set("tools", hideAxes ? "0" : "1");
    url.hash = params.toString();
  }
  if (url.href.length > SHARE_LIMITS.url) throw new Error(t("error.linkTooLong"));
  return url.href;
}

async function copyShareLink(scope = "chart") {
  const button = document.getElementById("shareChartBtn");
  button.disabled = true;
  setCopyStatus("shareStatus", t("status.creating"));
  try {
    const url = await createShareURL(scope);
    try {
      await writeClipboardPayload({ plainText: url });
      setCopyStatus("shareStatus", t("status.linkCopied"));
    } catch {
      const field = document.getElementById("shareLinkText");
      field.value = url;
      document.getElementById("shareLinkDialog").showModal();
      field.focus(); field.select();
      setCopyStatus("shareStatus", t("status.manual"));
    }
  } catch (error) {
    setCopyStatus("shareStatus", error.message, { error: true });
  } finally {
    button.disabled = false;
  }
}

let appInitializationVersion = 0;
// Another page can show only the chart of a full link in an <iframe>: #plot=...&embed=dark&lang=fi
// embed is the theme, light or dark. lang is optional and does not change the reader's saved choice.
const EMBED_THEMES = ["light", "dark"];

function checkPlotParams(params) {
  const keys = [...params.keys()];
  if (keys.some(key => !["plot", "tools", "embed", "lang"].includes(key)) ||
      params.getAll("plot").length !== 1 || params.getAll("embed").length > 1 || params.getAll("lang").length > 1 ||
      (params.has("embed") && !EMBED_THEMES.includes(params.get("embed"))) ||
      (params.has("lang") && (!params.has("embed") || !I18n.languages.some(({ code }) => code === params.get("lang"))))) {
    throw new Error(t("error.linkInvalid"));
  }
}

// Data that came from a link and was not changed can be opened again, so replacing it needs no question.
let openedLinkData = null;

function enteredData() {
  return JSON.stringify(appState.series.map(series => series.rows.map(row => [row.xText, row.yText])));
}

async function initializeApp(event) {
  const version = ++appInitializationVersion;
  const hash = window.location?.hash || "";
  const embedParams = new URLSearchParams(hash.startsWith("#plot=") ? hash.slice(1) : "");
  embedded = EMBED_THEMES.includes(embedParams.get("embed"));
  document.documentElement.setAttribute("data-embed", String(embedded));
  if (embedded && embedParams.has("lang")) I18n.setLanguage(embedParams.get("lang"), { save: false });
  const requestedTheme = embedded ? embedParams.get("embed") : hash.slice(1);
  const theme = Object.keys(THEMES).find(id => id === requestedTheme || THEMES[id].alias === requestedTheme) || "light";
  const mathPreset = /^#math(?:$|&|=)/.test(hash);
  const isLink = hash.startsWith("#plot=") || hash.startsWith("#axes=") || mathPreset;
  const askFirst = isLink && !embedded && hasEnteredData() && enteredData() !== openedLinkData;
  if (!askFirst) applyTheme(theme);
  const shell = document.getElementById("appShell");
  shell.inert = false;
  // A theme with an intro shows it instead of the app until the reader gets through it.
  for (const { intro } of Object.values(THEMES)) intro?.show(false);
  if (THEMES[theme].intro) {
    THEMES[theme].intro.show(true);
    return;
  }
  if (isLink) {
    shell.inert = true;
    try {
      const axesOnly = hash.startsWith("#axes=") || mathPreset;
      const params = new URLSearchParams(hash.slice(1));
      const hideAxes = sharedAxesHidden(params, axesOnly);
      if (!axesOnly) checkPlotParams(params);
      const snapshot = mathPreset ? decodeMathLink(hash.slice(1))
        : axesOnly ? decodeAxesLink(hash.slice(1)) : await decodeSnapshot(params.get("plot"));
      // A newer navigation wins even if an older compressed link finishes later.
      if (version !== appInitializationVersion) return;
      if (askFirst) {
        if (!window.confirm(t("link.replaceConfirm"))) {
          // Restore the address too, so the same link can be opened again.
          window.history.replaceState(null, "", event?.oldURL || window.location.pathname + window.location.search);
          return;
        }
        applyTheme(theme);
      }
      applySnapshot(snapshot);
      openedLinkData = enteredData();
      setAxisControlsCollapsed(hideAxes);
      setCopyStatus("shareStatus", axesOnly ? t("status.axesOpened") : t("status.chartOpened"));
      return;
    } catch (error) {
      if (version !== appInitializationVersion) return;
      setCopyStatus("shareStatus", error.message, { error: true });
    } finally {
      if (version === appInitializationVersion) shell.inert = false;
    }
  }
  syncAxisSteps(); syncTableHeaders(); syncMinorGridControls();
  syncAdvancedSettings();
  updateOriginConstraintVisibility(); updateSeriesLabels(); draw();
}

document.getElementById("shareChartBtn").addEventListener("click", () => document.getElementById("shareOptionsDialog").showModal());
document.getElementById("shareOptionsClose").addEventListener("click", () => document.getElementById("shareOptionsDialog").close());
for (const [id, scope] of [["shareFullBtn", "chart"], ["shareAxesBtn", "axes"]]) {
  document.getElementById(id).addEventListener("click", () => {
    document.getElementById("shareOptionsDialog").close();
    return copyShareLink(scope);
  });
}
document.getElementById("shareLinkClose").addEventListener("click", () => document.getElementById("shareLinkDialog").close());

const aboutDialog = document.getElementById("aboutDialog");
document.getElementById("aboutLink").addEventListener("click", event => {
  // Keep modified clicks, new tabs and no-JavaScript navigation as real links.
  if (event.defaultPrevented || (event.button != null && event.button !== 0)
    || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
    || typeof aboutDialog.showModal !== "function") return;
  event.preventDefault();
  aboutDialog.showModal();
  aboutDialog.scrollTop = 0;
  document.getElementById("aboutFrame").setAttribute("src", "about.html#embedded");
});
document.getElementById("aboutClose").addEventListener("click", () => aboutDialog.close());
aboutDialog.addEventListener("close", () => document.getElementById("aboutLink").focus());

const titleSymbols = [
  ["Ω", "symbol.ohm"], ["°", "symbol.degree"], ["°C", "symbol.celsius"],
  ["²", "symbol.sup2"], ["³", "symbol.sup3"], ["⁻¹", "symbol.supMinus1"],
  ["µ", "symbol.micro"], ["Δ", "symbol.delta"], ["λ", "symbol.lambda"],
  ["ρ", "symbol.rho"], ["θ", "symbol.theta"], ["₀", "symbol.sub0"],
  ["₁", "symbol.sub1"], ["₂", "symbol.sub2"], ["·", "symbol.multiply"]
];

function setupAxisDialog() {
  const dialog = document.getElementById("axisDialog");
  const picker = document.getElementById("axisSymbols");
  const draft = document.getElementById("axisDraft");
  let input, trigger, original, editing, openedByPointer;


  function open(axis, source, edit) {
    input = document.getElementById(axis + "Title");
    trigger = source;
    original = input.value;
    editing = edit;
    document.getElementById("axisFields").hidden = !edit;
    document.getElementById("axisActions").hidden = !edit;
    document.getElementById("axisHeading").textContent = t(edit ? "axis.edit" + axis.toUpperCase() : "symbols.insert");
    draft.value = original;
    trigger.setAttribute("aria-expanded", "true");
    dialog.showModal();
    if (edit) {
      draft.focus();
      draft.selectionStart = draft.selectionEnd = draft.value.length;
    } else {
      picker.children[0].focus();
    }
  }

  function apply(value) {
    input.value = value;
    handleSettingEdit(input.id);
  }

  function finish(accept) {
    if (editing && !accept) apply(original);
    trigger.setAttribute("aria-expanded", "false");
    dialog.close();
    if (editing && openedByPointer) trigger.blur();
  }

  for (const axis of ["x", "y"]) {
    const toggle = document.getElementById(axis + "TitleSymbolsBtn");
    const header = document.getElementById("table" + axis.toUpperCase() + "Header");
    toggle.addEventListener("click", () => open(axis, toggle, false));
    header.addEventListener("click", event => {
      openedByPointer = event.detail > 0;
      open(axis, header, true);
    });
  }
  draft.addEventListener("input", () => apply(draft.value));
  draft.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      finish(true);
    }
  });
  document.getElementById("axisDone").addEventListener("click", () => finish(true));
  for (const id of ["axisClose", "axisCancel"]) {
    document.getElementById(id).addEventListener("click", () => finish(false));
  }
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    finish(false);
  });

  for (const [symbol, descriptionKey] of titleSymbols) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary";
    button.textContent = symbol;
    I18n.bind(button, descriptionKey, {}, "title");
    I18n.bind(button, descriptionKey, {}, "aria-label");
    button.addEventListener("click", () => {
      const target = editing ? draft : input;
      target.setRangeText(symbol, target.selectionStart, target.selectionEnd, "end");
      if (editing) {
        apply(draft.value);
      } else {
        handleSettingEdit(input.id);
        finish(true);
      }
      target.focus();
    });
    picker.appendChild(button);
  }
}

setupAxisDialog();
function setAxisControlsCollapsed(collapsed) {
  const controls = document.getElementById("axisControls");
  controls.hidden = collapsed;
  document.getElementById("appLayout").classList.toggle("axes-collapsed", collapsed);
  const button = document.getElementById("toggleAxisControls");
  button.hidden = !collapsed;
  button.setAttribute("aria-expanded", String(!collapsed));
  (collapsed ? button : document.getElementById("collapseAxisControls")).focus();
  draw();
}

document.getElementById("collapseAxisControls").addEventListener("click", () => setAxisControlsCollapsed(true));
document.getElementById("toggleAxisControls").addEventListener("click", () => setAxisControlsCollapsed(false));

window.addEventListener("resize", () => draw());
if (typeof ResizeObserver !== "undefined") {
  const chartResizeObserver = new ResizeObserver(() => draw());
  chartResizeObserver.observe(canvas.parentElement);
}
function watchPixelDensity() {
  const query = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
  query.addEventListener("change", () => {
    draw();
    watchPixelDensity();
  }, { once: true });
}
watchPixelDensity();
document.getElementById("themeSelect").addEventListener("change", event => {
  const { intro } = THEMES[event.target.value];
  if (intro) {
    intro.show(true);
    return;
  }
  applyTheme(event.target.value);
  draw();
});
window.addEventListener("hashchange", initializeApp);
const languageSelect = document.getElementById("languageSelect");
const languageButtons = new Map();
for (const language of [...I18n.languages].sort((a, b) => a.code === 'fi' ? -1 : b.code === 'fi' ? 1 : a.code.localeCompare(b.code))) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = language.code.toUpperCase();
  button.title = language.name;
  button.setAttribute("aria-label", language.name);
  button.setAttribute("lang", language.code);
  button.setAttribute("aria-pressed", String(language.code === I18n.language));
  button.addEventListener("click", () => I18n.setLanguage(language.code));
  languageButtons.set(language.code, button);
  languageSelect.appendChild(button);
}
I18n.subscribe(() => {
  for (const [code, button] of languageButtons) button.setAttribute("aria-pressed", String(code === I18n.language));
  // Only repaint UI. Never commit drafts, replace rows, restore a snapshot or reapply a theme.
  updateSeriesLabels();
  refreshSlogan();
  for (const [id, message] of statusMessages) {
    setThemeText(document.getElementById(id), I18n.retranslate(message));
  }
  refreshThemeText();
  draw();
});
const startupReady = initializeApp();

function seriesHasData(series) {
  return series.rows.some(row =>
    row.xText.trim() !== "" || row.yText.trim() !== ""
  );
}

function hasEnteredData() {
  return appState.series.some(seriesHasData);
}

window.addEventListener("beforeunload", (event) => {
  if (embedded || !hasEnteredData()) return;

  event.preventDefault();
  event.returnValue = "";
});

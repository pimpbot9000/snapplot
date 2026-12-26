// Matrix (1999) reference: carlnewton.github.io/digital-rain-analysis/
// Simulation owns integer grid positions; rendering never advances the simulation.
function createMatrixSimulation(width, height, random = Math.random) {
  const rowHeight = 17, columnWidth = 17, rows = Math.ceil(height / rowHeight);
  const kana = Array.from("ﾊﾋｼﾂｳﾅﾐﾓﾆｻﾜｵﾘﾎﾏｹﾒｴｶｷﾑﾃﾗﾕ");
  const others = Array.from("2345678901=+<>÷");
  function glyph() {
    const mirrored = random() < 0.78;
    const pool = mirrored ? kana : others;
    return {text: pool[Math.floor(random() * pool.length)], mirrored};
  }
  function stream(column, initial = false) {
    const start = random() < 0.45 ? Math.floor(random() * Math.max(1, rows - 4)) : 0;
    return {column, start, head: start - 1, erase: start, cells: new Map(),
      length: 10 + Math.floor(random() * 32), speed: 5 + random() * 5,
      brightness: 0.5 + random() * 0.5, highlighted: random() < 0.2,
      next: random() * (initial ? 1.5 : 3), eraseClock: 0, erasing: false,
      mutation: 0.1 + random() * 0.4, done: false, idle: 0};
  }
  const streams = Array.from({length: Math.ceil(width / columnWidth)}, (_, i) => stream(i, true));
  function update(dt) {
    for (let i = 0; i < streams.length; i++) {
      const s = streams[i];
      for (const cell of s.cells.values()) cell.fade = Math.min(1, cell.fade + dt / 0.09);
      if (s.done) {
        s.idle -= dt;
        if (s.idle <= 0) streams[i] = stream(i);
        continue;
      }
      s.next -= dt;
      while (s.next <= 0 && s.head < rows - 1) {
        s.head++;
        s.cells.set(s.head, {glyph: glyph(), previous: null, fade: 1, strength: 0.65 + random() * 0.35});
        s.next += 1 / s.speed;
        if (random() < 0.035) s.next += 0.12 + random() * 0.25;
        if (s.head - s.start >= s.length) s.erasing = true;
      }
      if (s.head === rows - 1) s.erasing = true;
      if (s.erasing) {
        s.eraseClock += dt * s.speed * 0.9;
        while (s.eraseClock >= 1) {
          s.cells.delete(s.erase++);
          s.eraseClock--;
          if (s.erase > s.head) {
            s.done = true;
            s.idle = 0.15 + random() * 1.2;
            break;
          }
        }
      }
      s.mutation -= dt;
      if (s.mutation <= 0) {
        s.mutation += 0.12 + random() * 0.35;
        for (const cell of s.cells.values()) {
          if (random() < 0.07) {
            cell.previous = cell.glyph;
            cell.glyph = glyph();
            cell.fade = 0;
          }
        }
      }
    }
  }
  return {width, height, rowHeight, columnWidth, rows, streams, update};
}

function renderMatrixRain(ctx, simulation) {
  ctx.clearRect(0, 0, simulation.width, simulation.height);
  ctx.font = '14px "MS Gothic", "Yu Gothic", monospace';
  ctx.textBaseline = "top";
  ctx.textAlign = "center";
  function paint(glyph, x, y, alpha) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (glyph.mirrored) ctx.scale(-1, 1);
    ctx.fillText(glyph.text, 0, 0);
    ctx.restore();
  }
  for (const s of simulation.streams) {
    for (const [row, cell] of s.cells) {
      const head = s.highlighted && row === s.head && !s.done;
      const distance = (s.head - row) / Math.max(s.length, 1);
      const fade = Math.max(0.08, 1 - distance * 0.7);
      const intensity = s.brightness * cell.strength * fade;
      ctx.fillStyle = head ? "#e5ffed" : intensity > 0.65 ? "#75ffa0" : intensity > 0.35 ? "#25c95b" : "#117f38";
      ctx.shadowColor = "#39ff78";
      ctx.shadowBlur = head ? 10 : 2;
      const alpha = head ? 1 : 0.35 + intensity * 0.65;
      const x = s.column * simulation.columnWidth + simulation.columnWidth / 2;
      const y = row * simulation.rowHeight;
      if (cell.previous && cell.fade < 1) paint(cell.previous, x, y, alpha * (1 - cell.fade));
      paint(cell.glyph, x, y, alpha * cell.fade);
    }
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
}

// This canvas is decorative and never included in exported plots.
const matrixRain = (() => {
  let canvas, context, simulation, frame = null, last = null, accumulator = 0, ratio = 1;
  const step = 1 / 60;
  function resize() {
    const width = window.innerWidth, height = window.innerHeight;
    ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    simulation = createMatrixSimulation(width, height);
    for (let i = 0; i < 180; i++) simulation.update(step);
  }
  function render() { renderMatrixRain(context, simulation); }
  function tick(time) {
    frame = null;
    if (activeTheme !== "matrix" || document.hidden) return;
    if (simulation.width !== window.innerWidth || simulation.height !== window.innerHeight ||
        ratio !== (window.devicePixelRatio || 1)) resize();
    accumulator += last === null ? 0 : Math.min((time - last) / 1000, 0.25);
    last = time;
    while (accumulator >= step) {
      simulation.update(step);
      accumulator -= step;
    }
    render();
    frame = window.requestAnimationFrame(tick);
  }
  function sync() {
    if (!window.requestAnimationFrame) return;
    if (frame !== null) window.cancelAnimationFrame(frame);
    frame = null;
    last = null;
    accumulator = 0;
    if (activeTheme !== "matrix") {
      if (canvas) canvas.hidden = true;
      return;
    }
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.id = "matrixRain";
      canvas.setAttribute("aria-hidden", "true");
      document.body.appendChild(canvas);
      context = canvas.getContext("2d");
    }
    canvas.hidden = false;
    if (!simulation || simulation.width !== window.innerWidth || simulation.height !== window.innerHeight ||
        ratio !== (window.devicePixelRatio || 1)) resize();
    render();
    if (!document.hidden) frame = window.requestAnimationFrame(tick);
  }
  if (document.addEventListener) document.addEventListener("visibilitychange", sync);
  window.addEventListener("resize", () => {
    if (activeTheme === "matrix" && canvas) { resize(); sync(); }
  });
  return {sync};
})();

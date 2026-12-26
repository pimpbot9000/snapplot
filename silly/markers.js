// Data point markers of SillyPlot themes. Each returns true when it has drawn the point.

// The pad covers the measurement. Use the same path for canvas and SVG.
function trexFootprintPath(ctx, x, y, radius) {
  const u = radius / 5;
  const curve = (a, b, c, d, e, f) =>
    ctx.bezierCurveTo(x + a*u, y + b*u, x + c*u, y + d*u, x + e*u, y + f*u);
  ctx.moveTo(x, y - 14*u);
  curve(3, -10, 2, -6, 3, -2);
  curve(6, -6, 9, -8, 12, -8);
  curve(9, -5, 10, -2, 6, 1);
  curve(3, 4, 5, 9, 0, 9);
  curve(-5, 9, -3, 4, -6, 1);
  curve(-10, -2, -9, -5, -12, -8);
  curve(-9, -8, -6, -6, -3, -2);
  curve(-2, -6, -3, -10, 0, -14);
  ctx.closePath();
}

function drawTrexFootprint(ctx, x, y, { pointRadius }) {
  ctx.beginPath();
  trexFootprintPath(ctx, x, y, pointRadius);
  ctx.fill();
  return true;
}

function drawHeart(ctx, x, y, { pointRadius, palette }) {
  const r = pointRadius * 2.6;
  ctx.beginPath();
  ctx.fillStyle = palette.markerColor;
  ctx.moveTo(x, y - 0.45 * r);
  ctx.bezierCurveTo(x - 1.15 * r, y - 1.65 * r, x - 1.65 * r, y - 0.05 * r, x, y + r);
  ctx.bezierCurveTo(x + 1.65 * r, y - 0.05 * r, x + 1.15 * r, y - 1.65 * r, x, y - 0.45 * r);
  ctx.closePath();
  ctx.fill();
  return true;
}

let bicepImage, bicepReady;
function loadBicep() {
  if (typeof Image === "undefined") return Promise.resolve();
  return bicepReady ||= new Promise(resolve => {
    bicepImage = new Image();
    bicepImage.onload = () => resolve();
    bicepImage.onerror = () => { bicepImage = null; resolve(); };
    bicepImage.src = "assets/bicep.webp";
  });
}

function drawBicep(ctx, x, y, { responsiveAxisFontSize }) {
  if (!bicepImage?.naturalWidth) return false;
  const height = responsiveAxisFontSize * 2.24;
  const width = height * bicepImage.naturalWidth / bicepImage.naturalHeight;
  ctx.save();
  ctx.filter = "brightness(1.4)";
  ctx.drawImage(bicepImage, x - width / 2, y - height / 2, width, height);
  ctx.restore();
  return true;
}

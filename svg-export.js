// Canvas drawing subset used by renderChart, serialized as standalone SVG.
// Shapes and text stay vector-based; illustrated point markers are embedded images.
class SvgChartContext {
  constructor(width, height, measureContext) {
    this.width = width; this.height = height; this.measureContext = measureContext;
    this.elements = []; this.defs = []; this.stack = []; this.path = [];
    this.matrix = [1, 0, 0, 1, 0, 0]; this.dash = [];
    this.fillStyle = '#000'; this.strokeStyle = '#000'; this.lineWidth = 1;
    this.font = '10px sans-serif'; this.textAlign = 'left'; this.textBaseline = 'alphabetic';
    this.shadowBlur = 0; this.shadowColor = '#000'; this.filter = 'none';
  }
  static escape(value) {
    return String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
      .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
  }
  save() {
    this.stack.push(Object.fromEntries(['matrix', 'dash', 'fillStyle', 'strokeStyle', 'lineWidth',
      'font', 'textAlign', 'textBaseline', 'shadowBlur', 'shadowColor', 'filter'].map(key => [key, this[key]])));
  }
  restore() { Object.assign(this, this.stack.pop()); }
  getTransform() { const [a,b,c,d,e,f] = this.matrix; return {a,b,c,d,e,f}; }
  translate(x,y) { const [a,b,c,d,e,f]=this.matrix; this.matrix=[a,b,c,d,e+a*x+c*y,f+b*x+d*y]; }
  rotate(angle) {
    const [a,b,c,d,e,f]=this.matrix, co=Math.cos(angle), si=Math.sin(angle);
    this.matrix=[a*co+c*si,b*co+d*si,c*co-a*si,d*co-b*si,e,f];
  }
  setLineDash(dash) { this.dash = [...dash]; }
  beginPath() { this.path=[]; }
  moveTo(x,y) { this.path.push(`M ${x} ${y}`); }
  lineTo(x,y) { this.path.push(`L ${x} ${y}`); }
  bezierCurveTo(a,b,c,d,e,f) { this.path.push(`C ${a} ${b} ${c} ${d} ${e} ${f}`); }
  closePath() { this.path.push('Z'); }
  arc(x,y,r,start,end) {
    if (Math.abs(end-start) < Math.PI*2-1e-8) throw new Error('Unsupported partial SVG arc');
    this.path.push(`M ${x+r} ${y} A ${r} ${r} 0 1 0 ${x-r} ${y} A ${r} ${r} 0 1 0 ${x+r} ${y} Z`);
  }
  attributes() {
    let result=`transform="matrix(${this.matrix.join(' ')})"`;
    if (this.shadowBlur || this.filter === 'brightness(1.4)') {
      const id=`effect${this.defs.length}`;
      const effect=this.shadowBlur
        ? `<feDropShadow dx="0" dy="0" stdDeviation="${this.shadowBlur/2}" flood-color="${SvgChartContext.escape(this.shadowColor)}"/>`
        : '<feComponentTransfer><feFuncR type="linear" slope="1.4"/><feFuncG type="linear" slope="1.4"/><feFuncB type="linear" slope="1.4"/></feComponentTransfer>';
      this.defs.push(`<filter id="${id}" x="-100%" y="-100%" width="300%" height="300%" color-interpolation-filters="sRGB">${effect}</filter>`);
      result+=` filter="url(#${id})"`;
    }
    return result;
  }
  fillRect(x,y,width,height) {
    this.elements.push(`<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${SvgChartContext.escape(this.fillStyle)}" ${this.attributes()}/>`);
  }
  fill() { this.elements.push(`<path d="${this.path.join(' ')}" fill="${SvgChartContext.escape(this.fillStyle)}" ${this.attributes()}/>`); }
  stroke() {
    this.elements.push(`<path d="${this.path.join(' ')}" fill="none" stroke="${SvgChartContext.escape(this.strokeStyle)}" stroke-width="${this.lineWidth}" stroke-dasharray="${this.dash.length ? this.dash.join(' ') : 'none'}" ${this.attributes()}/>`);
  }
  measureText(text) { this.measureContext.font=this.font; return this.measureContext.measureText(text); }
  fillText(text,x,y,maxWidth) {
    const anchor={center:'middle',right:'end',left:'start'}[this.textAlign] || 'start';
    const baseline={top:'text-before-edge',middle:'central',bottom:'text-after-edge'}[this.textBaseline] || 'alphabetic';
    const compressed=maxWidth && this.measureText(text).width>maxWidth ? ` textLength="${maxWidth}" lengthAdjust="spacingAndGlyphs"` : '';
    this.elements.push(`<text x="${x}" y="${y}" text-anchor="${anchor}" dominant-baseline="${baseline}" style="font: ${SvgChartContext.escape(this.font)}" fill="${SvgChartContext.escape(this.fillStyle)}"${compressed} ${this.attributes()}>${SvgChartContext.escape(text)}</text>`);
  }
  drawImage(image,x,y,width,height) {
    const bitmap=document.createElement('canvas');
    bitmap.width=image.naturalWidth; bitmap.height=image.naturalHeight;
    bitmap.getContext('2d').drawImage(image,0,0);
    this.elements.push(`<image x="${x}" y="${y}" width="${width}" height="${height}" href="${bitmap.toDataURL('image/png')}" ${this.attributes()}/>`);
  }
  serialize(embeddedFont = '') {
    const font=embeddedFont ? `<style>@font-face{font-family:"C64 Pro Mono";src:url("${embeddedFont}") format("woff2");font-weight:400 700;}</style>` : '';
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${this.width}" height="${this.height}" viewBox="0 0 ${this.width} ${this.height}"><defs>${font}${this.defs.join('')}</defs>${this.elements.join('')}</svg>`;
  }
}

/* silly */
// Embedded for standalone C64 exports; license: assets/fonts/C64-STYLE-license.txt.
const SVG_C64_FONT = "data:font/woff2;base64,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";
/* /silly */

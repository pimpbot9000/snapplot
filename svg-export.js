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
  serialize(style = '') {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${this.width}" height="${this.height}" viewBox="0 0 ${this.width} ${this.height}"><defs>${style}${this.defs.join('')}</defs>${this.elements.join('')}</svg>`;
  }
}

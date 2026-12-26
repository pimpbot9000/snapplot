// Canonical UI colors and canvas palettes. Layout and decorative effects remain in styles.css.
// A palette may reuse colors from the UI; intentional chart-only colors stay separate.
const BASE_COLORS = {
  "bg": "#f0f3f7",
  "panel": "#ffffff",
  "surface": "#f8fafc",
  "button": "#edf1f6",
  "button-hover": "#e2e8f0",
  "text": "#1e293b",
  "muted": "#64748b",
  "line": "#d7dfe9",
  "line-soft": "#e4eaf1",
  "accent-soft": "#eaf1ff",
  "grid": "#e5e7eb",
  "accent": "#2563eb",
  "danger": "#b91c1c"
};
const DARK_COLORS = {
  "bg": "#06151d",
  "panel": "#091e29",
  "surface": "#0b2330",
  "button": "#123342",
  "button-hover": "#1b495a",
  "text": "#d2f6ff",
  "muted": "#91b3c0",
  "line": "#2a5668",
  "line-soft": "#194354",
  "grid": "#164356",
  "accent": "#35dcf5",
  "accent-soft": "#103b4b",
  "danger": "#ff7395"
};

// Besides colors and data, a theme may define:
//   enter(), leave()    run when the theme is taken into use and when another one replaces it
//   load()              returns a promise that resolves when the theme's pictures are ready
//   intro.show(visible) a screen shown before the theme itself
//   alias, svgStyle     another name for the address, <style> for exported SVG files
// and its palette:
//   displayText(text), drawMarker(ctx, x, y, layout), renderMarks(ctx, viewport, drawMarks)
function defineTheme(colors, settings) { return { ...settings(colors), colors }; }

const THEMES = {
"light": defineTheme({ ...BASE_COLORS,  }, colors => ({
  "tone": "light",
  "brandName": "FuzzPlot",
  "showCopyOptions": false,
  "palette": {
    "minor": colors["grid"],
    "grid": "#b8c2cf",
    "numbers": "#4b5563",
    "axes": "#111827",
    "fit": "#111827",
    "text": "#111827",
    "overlay": "rgba(255, 255, 255, 0.92)",
    "trace": "#dc2626"
  }
})),
"dark": defineTheme({ ...BASE_COLORS, ...DARK_COLORS, 
  "bg": "#07151e",
  "panel": "#0b202b",
  "surface": "#102630",
  "button": "#1b3442",
  "button-hover": "#294653",
  "text": "#e4ebf0",
  "muted": "#a6b7c6",
  "line": "#344b58",
  "line-soft": "#263e4a",
  "grid": "#2a424e",
  "accent": "#9dbfff",
  "accent-soft": "#203957",
  "danger": "#ff8796"
 }, colors => ({
  "tone": "dark",
  "brandName": "FuzzPlot",
  "showCopyOptions": true,
  "palette": {
    "background": colors["panel"],
    "minor": "#1b333f",
    "grid": "#304955",
    "numbers": "#adbfcc",
    "axes": "#b8cad7",
    "fit": "#d4e1ea",
    "text": "#d4e1ea",
    "overlay": "rgba(11, 32, 43, 0.94)",
    "trace": colors["danger"],
    "series": {
      "#2563eb": "#4785f5",
      "#ff0000": "#ff465d",
      "#059669": "#42c99a",
      "#9333ea": "#b984f2",
      "#dc2626": "#f77380",
      "#0891b2": "#48bfd8"
    }
  }
})),
"cyberpunk": defineTheme({ ...BASE_COLORS, ...DARK_COLORS,  }, colors => ({
  "tone": "dark",
  "brandName": "FuzzPlot",
  "showCopyOptions": true,
  "palette": {
    "background": colors["panel"],
    "minor": "#102f3e",
    "grid": "#1b4a5d",
    "numbers": "#b4dce8",
    "axes": "#83edff",
    "fit": "#61ddff",
    "text": "#bcefff",
    "overlay": "rgba(9, 30, 41, 0.94)",
    "trace": "#ffb33c",
    "glow": 12,
    "series": {
      "#2563eb": "#61ddff",
      "#ff0000": "#ff4b75",
      "#059669": "#59efb9",
      "#9333ea": "#ce8cff",
      "#dc2626": "#ff8c9f",
      "#0891b2": "#69f4ed"
    }
  }
})),
};

const CHART_PALETTES = {};
const THEME_COLOR_KEYS = [];
function registerThemes(themes) {
  for (const [id, theme] of Object.entries(themes)) {
    THEMES[id] = theme;
    CHART_PALETTES[id] = theme.palette;
    for (const key of Object.keys(theme.colors)) if (!THEME_COLOR_KEYS.includes(key)) THEME_COLOR_KEYS.push(key);
  }
}
registerThemes(THEMES);

function applyThemeColors(theme, style = document.documentElement.style) {
  for (const key of THEME_COLOR_KEYS) style.setProperty(`--${key}`, theme.colors[key] || "");
}

// Set initial colors before the page body is painted.
applyThemeColors(THEMES.light);

// The first slogan is the default (95%). Any others share the remaining 5%.
const slogans = ["Zero Fuss. Just Plot!"];

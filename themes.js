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
"jurassic-plot": defineTheme({ ...BASE_COLORS, ...DARK_COLORS,
  "bg": "#1c2017",
  "panel": "#22291e",
  "surface": "#303726",
  "button": "#474b30",
  "button-hover": "#60613a",
  "text": "#fff3d9",
  "muted": "#d2c4ac",
  "line": "#8f805c",
  "line-soft": "#514e3b",
  "grid": "#373d2e",
  "accent": "#ffd16a",
  "accent-soft": "#624224",
  "danger": "#ff9281"
 }, colors => ({
  "tone": "dark",
  "brandName": "Jurassic Plot",
  "logo": { "src": "assets/jurassic-plot.webp", "alt": "Jurassic Plot" },
  "showCopyOptions": true,
  "slogan": "“ROAR!”\n– T.Rex, Jurassic Park (1993)",
  "transparentChart": true,
  "palette": {
    "background": colors.panel,
    "minor": colors.grid,
    "grid": colors["line-soft"],
    "numbers": colors.text,
    "axes": "#f4dfb1",
    "markerShape": "trex",
    "fit": colors.danger,
    "text": colors.text,
    "overlay": "rgba(34, 41, 30, 0.96)",
    "trace": colors.accent,
    "series": {
      "#2563eb": colors.accent,
      "#ff0000": colors.danger,
      "#059669": "#b6dc83",
      "#9333ea": "#cdb4ec",
      "#dc2626": "#ffab68",
      "#0891b2": "#87dcdc"
    }
  }
})),
"gta6": defineTheme({ ...BASE_COLORS, ...DARK_COLORS, 
  "bg": "#160f26",
  "panel": "#21172e",
  "surface": "#281b35",
  "button": "#39243f",
  "button-hover": "#50304e",
  "text": "#fff1e5",
  "muted": "#c9a9c2",
  "line": "#875174",
  "line-soft": "#67415e",
  "accent": "#ff80cf",
  "accent-soft": "#662350",
  "danger": "#ffc18e"
 }, colors => ({
  "tone": "dark",
  "brandName": "FuzzPlot",
  "logo": { "src": "assets/fuzzplot-gta6.webp", "alt": "FuzzPlot" },
  "showCopyOptions": true,
  "slogan": "Grand Theft Data.",
  "transparentChart": true,
  "palette": {
    "background": colors["panel"],
    "minor": "#32223f",
    "grid": colors["line-soft"],
    "numbers": "#e5c4d6",
    "axes": "#ffd0ae",
    "fit": "#ff91ae",
    "text": colors["text"],
    "overlay": "rgba(33, 23, 46, 0.96)",
    "trace": "#73ded0",
    "series": {
      "#2563eb": "#73ded0",
      "#ff0000": "#ff91ae",
      "#059669": "#abd991",
      "#9333ea": "#c6a0fa",
      "#dc2626": "#ffbd86",
      "#0891b2": "#8acaff"
    }
  }
})),
"plotmaxxing": defineTheme({ ...BASE_COLORS, ...DARK_COLORS, 
  "bg": "#101214",
  "surface": "#171b1e",
  "panel": "#101417",
  "text": "#f2f4f6",
  "muted": "#b7c0c7",
  "button": "#303940",
  "button-hover": "#164e73",
  "line": "#8b959c",
  "line-soft": "#454e55",
  "accent": "#21baff",
  "accent-soft": "#073b60",
  "danger": "#ff7777"
 }, colors => ({
  "tone": "dark",
  "brandName": "Plotmaxxing",
  "logo": { "src": "assets/plotmaxxing.webp", "alt": "Plotmaxxing" },
  "showCopyOptions": true,
  "slogan": "No pain. No gain. Just Plot.",
  "transparentChart": true,
  "markerImage": "assets/bicep.webp",
  "allowedFits": [
    "none",
    "exponentialE",
    "exponentialQ"
  ],
  "defaultFit": "exponentialE",
  "palette": {
    "background": colors["panel"],
    "minor": "#272f35",
    "grid": "#657078",
    "numbers": "#e5eaed",
    "axes": "#f4f6f8",
    "fit": "#00aeff",
    "text": "#f4f6f8",
    "overlay": "rgba(16, 20, 23, 0.94)",
    "trace": "#ffffff",
    "markerShape": "bicep",
    "series": {
      "#2563eb": "#00aeff",
      "#ff0000": "#ff6262",
      "#059669": "#64dbb2",
      "#9333ea": "#c39bff",
      "#dc2626": "#ffac6b",
      "#0891b2": "#81e9f5"
    }
  }
})),
"c64": defineTheme({ ...BASE_COLORS, ...DARK_COLORS, 
  "bg": "#3535a4",
  "panel": "#3535a4",
  "surface": "#3535a4",
  "button": "#a6a1ff",
  "button-hover": "#c2bfff",
  "text": "#b6b1ff",
  "muted": "#a6a1ef",
  "line": "#a6a1ff",
  "line-soft": "#7878de",
  "accent": "#c2bfff",
  "accent-soft": "#5050bc",
  "danger": "#e0dcff"
 }, colors => ({
  "tone": "dark",
  "brandName": "FuzzPlot",
  "showCopyOptions": true,
  "slogan": "*** COMMODORE 64 EDITION ***",
  "fontLoad": "16px \"C64 Pro Mono\"",
  "asciiText": true,
  "palette": {
    "background": colors["panel"],
    "minor": "#5050b5",
    "grid": "#7878de",
    "numbers": colors["text"],
    "axes": colors["accent"],
    "fit": colors["accent"],
    "text": colors["accent"],
    "overlay": "rgba(53, 53, 164, 0.94)",
    "trace": "#ffffff",
    "fontFamily": "\"C64 Pro Mono\", monospace",
    "pixelated": true,
    "series": {
      "#2563eb": "#b6b1ff",
      "#ff0000": "#ffffff",
      "#059669": "#a0e0b0",
      "#9333ea": "#e6a6ee",
      "#dc2626": "#ffb7b7",
      "#0891b2": "#8ce0ef"
    }
  }
})),
"matrix": defineTheme({ ...BASE_COLORS, ...DARK_COLORS, 
  "bg": "#020805",
  "panel": "#031009",
  "surface": "#06150d",
  "button": "#10291b",
  "button-hover": "#19452c",
  "text": "#bcf5cd",
  "muted": "#80b78f",
  "line": "#287744",
  "line-soft": "#164c2b",
  "accent": "#52f58a",
  "accent-soft": "#123d24",
  "danger": "#ff9292"
 }, colors => ({
  "tone": "dark",
  "brandName": "FuzzPlot",
  "showCopyOptions": true,
  "slogan": "Follow the white rabbit.",
  "matrixRain": true,
  "transparentChart": true,
  "palette": {
    "background": colors["panel"],
    "minor": "#0c2415",
    "grid": "#205336",
    "numbers": "#9cdbaf",
    "axes": colors["accent"],
    "fit": colors["accent"],
    "text": colors["text"],
    "overlay": "rgba(3, 16, 9, 0.94)",
    "trace": "#e5ffab",
    "glow": 4,
    "fontFamily": "system-ui, \"Segoe UI\", Arial, sans-serif",
    "series": {
      "#2563eb": "#52f58a",
      "#ff0000": "#e5ffab",
      "#059669": "#48d6b1",
      "#9333ea": "#bac8ff",
      "#dc2626": "#ffb6a1",
      "#0891b2": "#76dfff"
    }
  }
})),
"msdos": defineTheme({ ...BASE_COLORS, ...DARK_COLORS, 
  "bg": "#000000",
  "panel": "#000000",
  "surface": "#000000",
  "button": "#071407",
  "button-hover": "#123012",
  "text": "#71ff45",
  "muted": "#80b880",
  "line": "#489448",
  "line-soft": "#285428",
  "accent": "#71ff45",
  "accent-soft": "#173812",
  "danger": "#aaffaa",
  "dos-border": "#71c771",
  "dos-disabled": "#0d200d",
  "dos-muted": "#608860"
 }, colors => ({
  "tone": "dark",
  "brandName": "FuzzPlot",
  "showCopyOptions": true,
  "slogan": "C:\\> PLOT.EXE ",
  "fontLoad": "16px \"Modern DOS\"",
  "palette": {
    "background": colors["panel"],
    "minor": colors["accent-soft"],
    "grid": "#34782a",
    "numbers": colors["text"],
    "axes": colors["text"],
    "fit": colors["text"],
    "text": colors["text"],
    "overlay": "rgba(0, 0, 0, 0.94)",
    "trace": "#c0ffc0",
    "fontFamily": "system-ui, \"Segoe UI\", Arial, sans-serif",
    "series": {
      "#2563eb": "#71ff45",
      "#ff0000": "#b0ffb0",
      "#059669": "#55ff55",
      "#9333ea": "#70b870",
      "#dc2626": "#8cdb8c",
      "#0891b2": "#449944"
    }
  }
})),
"barbie": defineTheme({ ...BASE_COLORS, 
  "bg": "#fce0f0",
  "panel": "#fff9fd",
  "surface": "#fff0f8",
  "button": "#fbd4e9",
  "button-hover": "#f6b9da",
  "text": "#622044",
  "muted": "#86516c",
  "line": "#e9a6cb",
  "line-soft": "#f0c2dc",
  "accent": "#bb126b",
  "accent-soft": "#fce0ef",
  "danger": "#b51b42"
 }, colors => ({
  "tone": "light",
  "brandName": "FuzzPlot",
  "logo": { "src": "assets/Barbie%20logo.webp", "alt": "Barbie" },
  "showCopyOptions": true,
  "slogan": "\"Math class is tough.\"\n– Teen Talk Barbie (1992)",
  "palette": {
    "background": colors["panel"],
    "minor": "#f8e8f2",
    "grid": "#e6bfd6",
    "numbers": "#79516a",
    "axes": colors["text"],
    "fit": colors["accent"],
    "text": colors["text"],
    "overlay": "rgba(255, 249, 253, 0.94)",
    "trace": colors["accent"],
    "markerShape": "heart",
    "markerColor": "#ff8ac5"
  }
})),
"geoplot99": defineTheme({ ...BASE_COLORS, 
  "bg": "#008080",
  "panel": "#c0c0c0",
  "surface": "#c0c0c0",
  "button": "#c0c0c0",
  "button-hover": "#d4d0c8",
  "text": "#000000",
  "muted": "#444444",
  "line": "#808080",
  "line-soft": "#a0a0a0",
  "accent": "#000080",
  "accent-soft": "#dddded",
  "danger": "#b00000"
 }, colors => ({
  "tone": "light",
  "brandName": "FuzzPlot",
  "showCopyOptions": true,
  "slogan": "Welcome to my Plot Page! [1999]",
  "palette": {
    "background": "#ffffff",
    "minor": "#e6e6e6",
    "grid": "#c0c0c0",
    "numbers": colors["text"],
    "axes": colors["text"],
    "fit": colors["accent"],
    "text": colors["text"],
    "overlay": "rgba(255, 255, 255, 0.94)",
    "trace": colors["danger"],
    "fontFamily": "Tahoma, Verdana, Arial, sans-serif"
  }
})),
"cyberpunk": defineTheme({ ...BASE_COLORS, ...DARK_COLORS,  }, colors => ({
  "tone": "dark",
  "brandName": "FuzzPlot",
  "showCopyOptions": true,
  "slogan": "Do androids dream of electric sheep?",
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
"kpop": defineTheme({ ...BASE_COLORS, ...DARK_COLORS, 
  "bg": "#100c2c",
  "panel": "#1b153f",
  "surface": "#21194c",
  "button": "#382269",
  "button-hover": "#513184",
  "text": "#fff0ff",
  "muted": "#c8b6e5",
  "line": "#7950aa",
  "line-soft": "#4b3473",
  "accent": "#ff80df",
  "accent-soft": "#46235d",
  "danger": "#ff91b6"
 }, colors => ({
  "tone": "dark",
  "brandName": "K-Plot Data Hunters",
  "logo": { "src": "assets/kplot-data-hunters-logo.webp", "alt": "K-Plot Data Hunters" },
  "showCopyOptions": true,
  "slogan": "They sing. They dance. They plot data. ♡",
  "palette": {
    "background": "#fbf2ff",
    "minor": "#eee2f6",
    "grid": "#dec8ef",
    "numbers": "#56366c",
    "axes": "#382052",
    "fit": "#7733b7",
    "text": "#56306f",
    "overlay": "rgba(251, 242, 255, 0.94)",
    "trace": "#c32a83",
    "series": {
      "#2563eb": "#3553df",
      "#ff0000": "#d51d71",
      "#059669": "#087b68",
      "#9333ea": "#8b37b3",
      "#dc2626": "#bd3434",
      "#0891b2": "#087992"
    }
  }
})),
"mordor": defineTheme({ ...BASE_COLORS, ...DARK_COLORS,
  "bg": "#100e0e",
  "panel": "#171414",
  "surface": "#211b19",
  "button": "#432b22",
  "button-hover": "#67402a",
  "text": "#ffebcf",
  "muted": "#d8bfa9",
  "line": "#93613f",
  "line-soft": "#66534a",
  "accent": "#ffb456",
  "accent-soft": "#532b1c",
  "danger": "#ff7958"
 }, colors => ({
  "tone": "dark",
  "brandName": "FuzzPlot",
  "showCopyOptions": true,
  "slogan": "One Ring to rule them all, One Ring to find them,\nOne Ring to bring them all and in the darkness bind them\nIn the Land of Mordor where the Shadows lie.",
  "transparentChart": true,
  "palette": {
    "background": "#171414",
    "minor": "#362e2b",
    "grid": "#66534a",
    "numbers": "#edd9be",
    "axes": "#ffebcf",
    "fit": "#ff7958",
    "text": "#ffebcf",
    "overlay": "rgba(23, 20, 20, 0.94)",
    "trace": "#ffcd77",
    "fontFamily": "Georgia, \"Times New Roman\", serif",
    "series": {
      "#2563eb": colors.accent, "#ff0000": colors.danger, "#059669": "#a7d6a0",
      "#9333ea": "#cdb4ec", "#dc2626": "#ff9387", "#0891b2": "#87dcdc"
    }
  }
})),
};

/* silly */
// Amber inherits DOS behavior and UI colors, overriding only the variant colors.
THEMES["msdos-amber"] = defineTheme({ ...THEMES.msdos.colors, 
  "button": "#1c1205",
  "button-hover": "#352309",
  "text": "#ffb641",
  "muted": "#bc985d",
  "line": "#966b28",
  "line-soft": "#573d17",
  "accent": "#ffb641",
  "accent-soft": "#382608",
  "danger": "#ffdda0",
  "dos-border": "#c79748",
  "dos-disabled": "#241a09",
  "dos-muted": "#94733d"
 }, colors => ({ ...THEMES.msdos, palette: {
    "background": colors["panel"],
    "minor": colors["accent-soft"],
    "grid": "#78551e",
    "numbers": colors["text"],
    "axes": colors["text"],
    "fit": colors["text"],
    "text": colors["text"],
    "overlay": "rgba(0, 0, 0, 0.94)",
    "trace": "#ffe2ac",
    "fontFamily": "system-ui, \"Segoe UI\", Arial, sans-serif",
    "series": {
      "#2563eb": "#ffb641",
      "#ff0000": "#ffdda0",
      "#059669": "#ffc65c",
      "#9333ea": "#b88a43",
      "#dc2626": "#dbab61",
      "#0891b2": "#996f2c"
    }
  } }));
/* /silly */

const CHART_PALETTES = Object.fromEntries(Object.entries(THEMES).map(([id, theme]) => [id, theme.palette]));
const THEME_COLOR_KEYS = [...new Set(Object.values(THEMES).flatMap(theme => Object.keys(theme.colors)))];
function applyThemeColors(theme, style = document.documentElement.style) {
  for (const key of THEME_COLOR_KEYS) style.setProperty(`--${key}`, theme.colors[key] || "");
}

// Set initial colors before the page body is painted.
applyThemeColors(THEMES.light);

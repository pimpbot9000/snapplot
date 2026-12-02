# FuzzPlot translations

`en.json` is the fallback catalog; `fi.json` supplies Finnish. Each catalog has:

- `meta.code`: language tag, e.g. `fi` or `pt-BR`.
- `meta.name`: native language name displayed in the selector.
- `meta.decimal`: decimal separator used in chart numbers and equations.
- `messages`: stable translation keys and plain text values.
- `themes`: optional per-theme overrides of individual message keys.

## Adding or editing a language

1. Copy `en.json` to a new JSON file in this directory.
2. Update `meta` and translate `messages`. Keep named placeholders such as `{axis}` and `{name}` intact. Omitted keys fall back to English.
3. Add any overrides under `themes`. For example, Plotmaxxing overrides `axis.maximum`, `axis.step`, and `axis.minor`.
4. Run `node tools/build-locales.cjs` from the project root.
5. Run `node --test tests/refactor.test.cjs tests/i18n.test.cjs`.

No application changes are required to register a language. `catalog.js` is generated from every JSON catalog, including language metadata. Commit it with the JSON changes. Never edit it by hand. Check that it is current with `node tools/build-locales.cjs --check`.

About content is intentionally English-only and maintained directly in `about.html`. The dialog displays that same page in an iframe; there is no duplicated article, translated About content, or About build step. Edit `about.html` to change the text. Only the small About / Tietoja link belongs to the UI translations. The real link always points to `about.html`; ordinary clicks open the dialog, while modified clicks and use without JavaScript navigate normally.

The small offline bundle is intentional: browsers generally block fetching JSON beside an `index.html` opened using `file://`. It keeps FuzzPlot usable by double-clicking the HTML file as well as over HTTP, without a server, CDN, or runtime network dependency. JSON files remain the translation source of truth.

## Using translations in the interface

- `t("key", { name: value })` produces a plain string. Dynamic UI messages use this helper.
- `data-i18n="key"` translates an element's text. Use a child span when the parent contains icons, inputs, or other elements that must survive.
- `data-i18n-title`, `data-i18n-aria-label`, `data-i18n-placeholder`, and `data-i18n-alt` translate attributes.
- `I18n.bind(element, key, params, attribute)` binds a dynamically created element. The default attribute is `text`.
- `I18n.apply(root)` refreshes explicitly marked nodes only. It never writes form values or HTML.
- `I18n.setTheme(theme)` selects key overrides. Lookup order is selected language's theme, English theme, selected language's messages, English messages.

Do not mark user data, series names, axis titles, or data table headers for translation. Initial default axis titles and series names use the launch language; after creation they are data and stay unchanged. Language changes repaint UI without reinitializing the application, applying the theme again, rebuilding table inputs, or committing unfinished edits. Numeric inputs accept both `,` and `.` in every language.

The selected language is stored only as `fuzzplot.language` in localStorage. On first launch the browser's preferred languages are matched, including regional variants; unsupported languages fall back to English. If storage is blocked, switching still works for the session. Language does not travel in shared chart links.

Slogans are catalog entries, but both initial catalogs deliberately keep the English pop-culture references. C64's simulated BASIC boot transcript is also preserved as part of the retro theme. A translator can explicitly translate slogan entries without editing the application.

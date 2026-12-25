/* Small, dependency-free translation manager. No network, cookies, or data-model access. */
(() => {
  'use strict';
  const catalogs = globalThis.FUZZPLOT_LOCALES;
  const fallback = 'en';
  const storageKey = 'fuzzplot.language';
  const listeners = new Set();
  const bindings = new WeakMap();
  const renderedMessages = new Map();
  let theme = 'light';
  const owns = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
  function match(code) {
    if (typeof code !== 'string') return null;
    const normalized = code.toLowerCase().replaceAll('_', '-');
    return Object.keys(catalogs).find(key => key.toLowerCase() === normalized)
      || Object.keys(catalogs).find(key => key.toLowerCase() === normalized.split('-')[0]) || null;
  }
  let stored;
  try { stored = globalThis.localStorage?.getItem(storageKey); } catch { /* Storage can be disabled. */ }
  const preferred = globalThis.navigator?.languages || [globalThis.navigator?.language];
  let language = match(stored) || preferred.map(match).find(Boolean) || fallback;

  function template(key) {
    for (const messages of [catalogs[language]?.themes?.[theme], catalogs[fallback]?.themes?.[theme],
      catalogs[language]?.messages, catalogs[fallback]?.messages]) {
      if (owns(messages, key) && typeof messages[key] === 'string') return messages[key];
    }
    return key;
  }
  function t(key, params = {}) {
    const value = template(key).replace(/\{(\w+)\}/g, (token, name) => owns(params, name) ? String(params[name]) : token);
    // Keep message identity for already-visible notifications and stored validation messages.
    renderedMessages.set(value, { key, params: { ...params } });
    if (renderedMessages.size > 2000) renderedMessages.delete(renderedMessages.keys().next().value);
    return value;
  }
  function retranslate(value, depth = 0) {
    const message = renderedMessages.get(value);
    if (!message || depth > 3) return value;
    const params = { ...message.params };
    // Only nested system errors are translated. Names and other user values are opaque.
    if (message.key === 'error.openLink') params.error = retranslate(params.error, depth + 1);
    return t(message.key, params);
  }
  function write(element, attribute, value) {
    if (attribute === 'text') element.textContent = value;
    else element.setAttribute(attribute, value);
  }
  function bind(element, key, params = {}, attribute = 'text') {
    const values = bindings.get(element) || {};
    values[attribute] = { key, params };
    bindings.set(element, values);
    element.setAttribute(attribute === 'text' ? 'data-i18n' : `data-i18n-${attribute}`, key);
    write(element, attribute, t(key, params));
  }
  function apply(root = globalThis.document) {
    if (!root?.querySelectorAll) return;
    const attributes = ['text', 'title', 'aria-label', 'placeholder', 'alt'];
    const selector = attributes.map(attr => attr === 'text' ? '[data-i18n]' : `[data-i18n-${attr}]`).join(',');
    const elements = [...root.querySelectorAll(selector)];
    if (root.matches?.(selector)) elements.unshift(root);
    for (const element of elements) {
      for (const attr of attributes) {
        const key = element.getAttribute(attr === 'text' ? 'data-i18n' : `data-i18n-${attr}`);
        if (key) write(element, attr, t(key, bindings.get(element)?.[attr]?.params));
      }
    }
  }
  function setLanguage(code, { save = true } = {}) {
    const next = match(code) || fallback;
    if (save) try { globalThis.localStorage?.setItem(storageKey, next); } catch { /* Session switching still works. */ }
    if (next === language) return;
    language = next;
    globalThis.document?.documentElement?.setAttribute('lang', language);
    apply();
    for (const listener of listeners) listener(language);
  }
  globalThis.I18n = Object.freeze({
    t, bind, apply, retranslate, setLanguage,
    get language() { return language; },
    get decimal() { return catalogs[language]?.meta?.decimal || catalogs.en.meta.decimal; },
    languages: Object.freeze(Object.values(catalogs).map(catalog => Object.freeze({ code: catalog.meta.code, name: catalog.meta.name }))),
    setTheme(value) { theme = value; },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
  });
  globalThis.document?.documentElement?.setAttribute('lang', language);
})();

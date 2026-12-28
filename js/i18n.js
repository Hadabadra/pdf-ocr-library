/* ספריית PDF+OCR — שכבת שפת ממשק: לפי אוצריא (ברירת מחדל) / עברית / English.
 *
 * בחירת השפה נשמרת ב-localStorage תחת pdf-ocr-library-lang (auto | he | en).
 *   auto — הולכים לפי שפת אוצריא: plugin.boot (app.language/app.locale),
 *          אחר כך app.getLocale, ואם אין אוצריא (תצוגה מקדימה בדפדפן) — navigator.language.
 *          בלי תשובה — עברית.
 *   he / en — בחירה ידנית.
 * האנגלית מוחלפת על ה-DOM עצמו (מילון מחרוזות מדויק + תבניות + MutationObserver),
 * ולכן אין צורך בטעינה מחדש — וזה גם מה שמונע לולאת טעינה כשהממשק באנגלית.
 */
(function () {
  'use strict';

  var KEY = 'pdf-ocr-library-lang';
  var I = { choice: 'auto', lang: 'he', dict: null, patterns: null };
  var ATTRS = ['title', 'placeholder', 'aria-label', 'data-empty'];
  // תוכן שאסור לתרגם: טקסט שחולץ, שכבת הטקסט של ה-PDF, תוכן עניינים של המסמך
  var SKIP = '#tp-output, .textLayer, #pages, .toc-list, #crop-img, .crop-preview, script, style, textarea, [contenteditable="true"]';

  var NS = (window.PDFOCR_I18N = {
    get choice() { return I.choice; },
    get lang() { return I.lang; },
    setChoice: setChoice,
    t: t
  });

  function stored() {
    try { var v = localStorage.getItem(KEY); if (v === 'auto' || v === 'he' || v === 'en') return v; } catch (e) { /* אין אחסון */ }
    return 'auto';
  }
  function remember(v) {
    try { localStorage.setItem(KEY, v); } catch (e) { /* אין אחסון */ }
  }

  /* ── תרגום מחרוזת אחת ── */
  function t(s) {
    if (!I.dict || s == null) return s;
    var str = String(s);
    var key = str.trim();
    if (!key || !/[\u0590-\u05FF]/.test(key)) return s;
    var hit = I.dict[key];
    if (hit) return str.replace(key, hit);
    for (var i = 0; i < I.patterns.length; i++) {
      var p = I.patterns[i];
      if (!p[0].test(key)) continue;
      var out = key.replace(p[0], p[1]);
      if (out !== key) return str.replace(key, out);
    }
    return s;
  }

  /* ── מעבר על ה-DOM ── */
  function trAttrs(el) {
    if (!el || !el.getAttribute) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i], v = el.getAttribute(a);
      if (!v) continue;
      var nv = t(v);
      if (nv !== v) el.setAttribute(a, nv);
    }
  }
  function skip(node) {
    var p = node.nodeType === 1 ? node : node.parentElement;
    return !!(p && p.closest && p.closest(SKIP));
  }
  function apply(root) {
    if (!I.dict || !root) return;
    try {
      if (root.nodeType === 3) {
        if (skip(root)) return;
        var nv = t(root.nodeValue);
        if (nv !== root.nodeValue) root.nodeValue = nv;
        return;
      }
      if (root.nodeType !== 1) return;
      if (skip(root)) return;
      trAttrs(root);
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      var n;
      while ((n = walker.nextNode())) {
        if (n.nodeType === 1) trAttrs(n);
        else if (n.nodeValue && n.nodeValue.trim()) {
          var v = t(n.nodeValue);
          if (v !== n.nodeValue) n.nodeValue = v;
        }
      }
    } catch (e) { /* בעיה בתרגום לא שוברת את הממשק */ }
  }

  /* ── הודעות שיוצאות מהתוסף (דיאלוגים והתראות של אוצריא) ── */
  var CALL_FIELDS = ['message', 'title', 'content', 'label', 'text', 'confirmText', 'cancelText'];
  function needsText(method) {
    return /^(ui|notifications)\./.test(method) || /^fs\.(pick|save|commit)/.test(method);
  }
  function wrapDialogs() {
    try {
      if (window.Otzaria && typeof window.Otzaria.call === 'function' && !window.Otzaria.__pdfocrI18n) {
        var orig = window.Otzaria.call.bind(window.Otzaria);
        window.Otzaria.call = function (method, params) {
          if (I.dict && params && typeof params === 'object' && needsText(String(method))) {
            var p = {}, k;
            for (k in params) if (Object.prototype.hasOwnProperty.call(params, k)) p[k] = params[k];
            for (var i = 0; i < CALL_FIELDS.length; i++) if (typeof p[CALL_FIELDS[i]] === 'string') p[CALL_FIELDS[i]] = t(p[CALL_FIELDS[i]]);
            return orig(method, p);
          }
          return orig(method, params);
        };
        window.Otzaria.__pdfocrI18n = true;
      }
      ['alert', 'confirm', 'prompt'].forEach(function (fn) {
        var f = window[fn];
        if (typeof f !== 'function' || f.__pdfocrI18n) return;
        var w = function (msg) {
          var args = Array.prototype.slice.call(arguments);
          args[0] = t(msg);
          return f.apply(window, args);
        };
        w.__pdfocrI18n = true;
        window[fn] = w;
      });
    } catch (e) { /* */ }
  }

  /* ── מצב אנגלית ── */
  var observer = null, busy = false;
  function startObserver() {
    if (observer || typeof MutationObserver === 'undefined' || !document.body) return;
    observer = new MutationObserver(function (muts) {
      if (busy || !I.dict) return;
      // ניתוק זמני: ההחלפה עצמה משנה את ה-DOM ולא צריכה להפעיל תרגום חוזר
      busy = true;
      try {
        observer.disconnect();
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          if (m.type === 'characterData') apply(m.target);
          else if (m.type === 'attributes') trAttrs(m.target);
          else for (var j = 0; j < m.addedNodes.length; j++) apply(m.addedNodes[j]);
        }
      } finally {
        observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
        busy = false;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  function applyEnglish() {
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    document.title = t('ספריית PDF+OCR');
    apply(document.body);
    startObserver();
  }

  function setLanguage(code) {
    I.lang = code === 'en' && window.PDFOCR_LANG_EN ? 'en' : 'he';
    I.dict = I.lang === 'en' ? window.PDFOCR_LANG_EN : null;
    I.patterns = I.lang === 'en' ? (window.PDFOCR_PATTERNS_EN || []) : [];
    if (I.dict) {
      wrapDialogs();
      if (document.body) applyEnglish();
      else document.addEventListener('DOMContentLoaded', applyEnglish);
    }
    return I.lang;
  }

  /* ── זיהוי שפת אוצריא (רק במצב auto) ── */
  function normalize(v) {
    var s = String(v || '').toLowerCase();
    return s.indexOf('en') === 0 ? 'en' : 'he';
  }
  function fromPayload(p) {
    if (!p || typeof p !== 'object') return null;
    var a = p.app || {};
    return a.language || a.locale || p.locale || p.language || null;
  }
  function detect(payload) {
    var v = fromPayload(payload);
    if (v) { setLanguage(normalize(v)); return Promise.resolve(); }
    if (window.Otzaria && typeof window.Otzaria.call === 'function') {
      return Promise.resolve(window.Otzaria.call('app.getLocale')).then(function (res) {
        var d = (res && (res.data !== undefined ? res.data : res)) || {};
        var l = d.locale || d.language || (typeof d === 'string' ? d : null);
        setLanguage(normalize(l || navigator.language));
      }, function () { setLanguage(normalize(navigator.language)); });
    }
    setLanguage(normalize(navigator.language));
    return Promise.resolve();
  }

  /* ── בחירה ידנית ── */
  function reloadOnce() {
    // הטלת מחדש רק לכיוון עברית, כשה-DOM כבר תורגם, ופעם אחת בלבד (בלי לולאה)
    try {
      if (sessionStorage.getItem(KEY + '-reload')) { sessionStorage.removeItem(KEY + '-reload'); return; }
      sessionStorage.setItem(KEY + '-reload', '1');
    } catch (e) { /* בלי sessionStorage — לא מטילים מחדש */ return; }
    location.reload();
  }
  function setChoice(v) {
    if (v !== 'auto' && v !== 'he' && v !== 'en') v = 'auto';
    var before = I.lang;
    I.choice = v;
    remember(v);
    if (v === 'auto') {
      // רענון רק אם ה-DOM כבר מתורגם לאנגלית (אי-אפשר להחזיר עברית במקום),
      // ומוגן בדגל sessionStorage כדי שלא יווצר לופ טעינה.
      if (before === 'en') { reloadOnce(); return; }
      detect(null);
      return;
    }
    if (v === I.lang) return;
    setLanguage(v);
    if (v === 'he' && before === 'en') reloadOnce();
    syncSelect();
  }

  /* ── בורר בהגדרות ── */
  function syncSelect() {
    var sel = document.getElementById('set-ui-lang');
    if (sel) sel.value = I.choice;
  }
  function wireSelect() {
    var sel = document.getElementById('set-ui-lang');
    if (!sel || sel.__pdfocrI18n) return;
    sel.__pdfocrI18n = true;
    sel.value = I.choice;
    sel.addEventListener('change', function () { setChoice(sel.value); });
  }

  function init() {
    try { sessionStorage.removeItem(KEY + '-reload'); } catch (e) { /* */ }
    I.choice = stored();
    wireSelect();
    if (I.choice === 'auto') { detect(null); return; }
    setLanguage(I.choice);
  }

  if (typeof window.Otzaria !== 'undefined' && window.Otzaria && typeof window.Otzaria.on === 'function') {
    window.Otzaria.on('plugin.boot', function (payload) {
      I.choice = stored();
      wireSelect();
      if (I.choice === 'auto') detect(payload);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

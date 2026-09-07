// Styles for bilingual translation blocks. Injected into the document and
// into every open shadow root that receives a translation (styles do not
// cross shadow boundaries).
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const STYLE_ID = 'ait-page-translation-styles';
  const CSS = `
.ait-translation-block {
  display: block;
  margin-top: 0.35em;
  padding-left: 0.6em;
  border-left: 3px solid rgba(79, 70, 229, 0.55);
  color: inherit;
  font: inherit;
  line-height: inherit;
  white-space: normal;
  text-align: inherit;
}
.ait-translation-block[data-ait-source="google-fallback"] {
  border-left-style: dashed;
  opacity: 0.85;
}
a > .ait-translation-block, button > .ait-translation-block, label > .ait-translation-block,
span > .ait-translation-block, strong > .ait-translation-block, em > .ait-translation-block {
  display: inline;
  margin: 0 0 0 0.4em;
  padding: 0;
  border: 0;
  opacity: 0.85;
}
`;

  // root: Document or ShadowRoot
  pt.ensurePageTranslationStyles = function ensurePageTranslationStyles(root = document) {
    const target = root && root.nodeType === 11 ? root : document;
    if (target.getElementById && target.getElementById(STYLE_ID)) return;
    if (target === document && document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    if (target === document) (document.head || document.documentElement).appendChild(style);
    else target.appendChild(style);
  };
})(globalThis.AITranslator);

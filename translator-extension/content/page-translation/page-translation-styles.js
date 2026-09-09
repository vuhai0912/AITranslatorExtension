// Styles for bilingual translation blocks and the per-segment loading
// indicator. Injected into the document and into every open shadow root that
// receives a translation (styles do not cross shadow boundaries).
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const STYLE_ID = 'ait-page-translation-styles';
  // The translated text sits in a soft rose box (same tint as Immersive
  // Translate's "background" theme): a 12% wash reads on light and dark sites
  // alike, so no dark-mode variant is needed. The spinner draws with
  // currentColor for the same reason. Layout and box rules carry !important
  // because sites style every span in a cell or caption (td.caption span
  // { display: inline } put a block next to its original) and would break a
  // 10px ring; typography stays inherited from the original on purpose.
  // The inline box is an inline-block (like Immersive Translate's inline
  // wrapper): an atomic inline always offers a line-break opportunity before
  // it, so a label that does not fit moves to the next line whole instead of
  // being broken mid-word after the original.
  // The block wrapper is a flow-root, not a plain block, because of floats.
  // An atomic inline cannot be split across a float, so an inline box as wide
  // as the column was pushed below it: on a Wikipedia article the translation
  // landed under the infobox, ~950px away from its own paragraph. A flow-root
  // establishes a block formatting context, which browsers keep clear of
  // floats by narrowing it into the space beside them, so the translation
  // stays under its paragraph. Giving the inner box `width: fit-content`
  // would fix the same thing but lose `text-align` (a shrink-to-fit block
  // ignores it), which left short centred image captions hanging on the left.
  const CSS = `
.ait-translation-block {
  display: flow-root !important;
  margin: 0.4em 0 0 !important;
  color: inherit;
  font: inherit;
  line-height: inherit;
  white-space: normal;
  text-align: inherit;
}
.ait-translation-text {
  display: inline-block !important;
  max-width: 100% !important;
  box-sizing: border-box !important;
  padding: 0.4em 0.65em !important;
  border-radius: 4px !important;
  background: rgba(219, 175, 175, 0.12) !important;
  vertical-align: top;
  overflow-wrap: break-word;
}
.ait-translation-block[data-ait-source="google-fallback"] > .ait-translation-text {
  outline: 1px dashed rgba(219, 175, 175, 0.7);
  outline-offset: -1px;
}
.ait-translation-block[data-ait-inline] {
  display: inline !important;
  margin: 0 !important;
  margin-inline-start: 0.35em !important;
}
.ait-translation-block[data-ait-inline] > .ait-translation-text {
  display: inline-block !important;
  padding: 0 0.3em !important;
  border-radius: 3px !important;
  vertical-align: baseline;
  line-height: inherit;
}
.ait-translation-pending {
  display: inline-block !important;
  box-sizing: border-box !important;
  width: 10px !important;
  height: 10px !important;
  margin: 0 4px !important;
  padding: 0 !important;
  vertical-align: middle !important;
  border: 2px solid currentColor !important;
  border-right-color: transparent !important;
  border-bottom-color: transparent !important;
  border-radius: 50% !important;
  opacity: 0.6;
  animation: ait-translation-spin 0.6s linear infinite !important;
}
@media (prefers-reduced-motion: reduce) {
  .ait-translation-pending { animation-duration: 1.5s !important; }
}
@keyframes ait-translation-spin {
  to { transform: rotate(360deg); }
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

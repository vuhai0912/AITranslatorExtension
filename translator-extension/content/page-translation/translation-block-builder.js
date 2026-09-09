// Builds the DOM for one translation: the decoded content (inline elements
// cloned back from their placeholders, plain text when the placeholders do
// not match) and the bilingual block that carries it, whose inner
// .ait-translation-text box gets the tint (page-translation-styles).
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const BLOCK_CLASS = 'ait-translation-block';
  const TEXT_CLASS = 'ait-translation-text';

  const documentOf = (segment) => segment.container.ownerDocument || document;

  pt.buildTranslationContent = function buildTranslationContent(segment, translation) {
    const decoded = pt.decodeTranslatedText(translation.text, segment.placeholders, { clone: true });
    if (decoded) return decoded;
    const doc = documentOf(segment);
    const fragment = doc.createDocumentFragment();
    fragment.appendChild(doc.createTextNode(pt.stripPlaceholderTags(translation.text)));
    return fragment;
  };

  // inline: same line as the original (data-ait-inline), else a block below.
  pt.buildTranslationBlock = function buildTranslationBlock(segment, translation, { inline = false } = {}) {
    const doc = documentOf(segment);
    const block = doc.createElement('span');
    block.className = BLOCK_CLASS;
    block.dataset.aitId = segment.id;
    block.dataset.aitSource = translation.source || 'ai';
    block.setAttribute('translate', 'no');
    if (inline) block.setAttribute('data-ait-inline', '');
    const text = doc.createElement('span');
    text.className = TEXT_CLASS;
    text.appendChild(pt.buildTranslationContent(segment, translation));
    block.appendChild(text);
    return block;
  };
})(globalThis.AITranslator);

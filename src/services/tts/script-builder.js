const { createHash } = require('node:crypto');

const SECTION_HEADINGS = Object.freeze({
  en: {
    name: 'Medicine',
    description: 'Description',
    indications: 'Indications',
    usageInstructions: 'Usage instructions',
    warnings: 'Important warnings',
    sideEffects: 'Possible side effects',
  },
  ar: {
    name: 'الدواء',
    description: 'نبذة عن الدواء',
    indications: 'دواعي الاستعمال',
    usageInstructions: 'طريقة الاستخدام',
    warnings: 'تحذيرات هامة',
    sideEffects: 'الآثار الجانبية المحتملة',
  },
  ku: {
    name: 'دەرمان',
    description: 'دەربارەی دەرمان',
    indications: 'بۆ چی بەکاردێت',
    usageInstructions: 'چۆنیەتی بەکارهێنان',
    warnings: 'ئاگادارییە گرنگەکان',
    sideEffects: 'کاریگەرییە لاوەکییەکان',
  },
  hi: {
    name: 'दवा',
    description: 'दवा के बारे में',
    indications: 'उपयोग',
    usageInstructions: 'उपयोग के निर्देश',
    warnings: 'महत्वपूर्ण चेतावनियाँ',
    sideEffects: 'संभावित दुष्प्रभाव',
  },
});

const FIELD_ORDER = Object.freeze([
  'name',
  'description',
  'indications',
  'usageInstructions',
  'warnings',
  'sideEffects',
]);

/**
 * Resolves the exact approved patient-facing text fields for a specific language.
 * Never falls back to another language's translation.
 */
function resolveApprovedLanguageFields(doc, language) {
  const sourceLanguage = doc?.sourceLanguage || 'en';
  const entry = doc?.translations?.[language] || {};

  const pick = (field) => {
    const translatedVal =
      typeof entry[field] === 'string' ? entry[field].trim() : '';
    if (translatedVal.length > 0) {
      return translatedVal;
    }
    if (language === sourceLanguage) {
      return typeof doc?.[field] === 'string' ? doc[field].trim() : '';
    }
    return '';
  };

  return {
    name: pick('name'),
    description: pick('description'),
    indications: pick('indications'),
    usageInstructions: pick('usageInstructions'),
    warnings: pick('warnings'),
    sideEffects: pick('sideEffects'),
  };
}

/**
 * Computes a deterministic SHA-256 hash of the approved content for a language.
 * Used to avoid duplicate TTS calls and invalidate outdated audio immediately.
 */
function computeApprovedContentHash(doc, language) {
  const fields = resolveApprovedLanguageFields(doc, language);
  const canonical = JSON.stringify({
    language,
    ...fields,
  });
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Builds the verbatim patient-facing narration script for a single language
 * without adding claims, paraphrasing instructions, or changing dosages.
 */
function buildApprovedMedicineSpeechScript(doc, language) {
  const fields = resolveApprovedLanguageFields(doc, language);
  const headings = SECTION_HEADINGS[language] || SECTION_HEADINGS.en;
  const parts = [];

  for (const field of FIELD_ORDER) {
    const value = fields[field];
    if (!value) continue;
    parts.push(`${headings[field]}: ${value}`);
  }

  return parts.join('\n\n').trim();
}

module.exports = {
  SECTION_HEADINGS,
  resolveApprovedLanguageFields,
  computeApprovedContentHash,
  buildApprovedMedicineSpeechScript,
};

const TRANSLATABLE_FIELDS = Object.freeze([
  'name',
  'description',
  'indications',
  'warnings',
  'sideEffects',
  'usageInstructions',
]);

const PROVIDER_LANGUAGE_NAMES = Object.freeze({
  en: 'English',
  ar: 'Arabic',
  ku: 'Central Kurdish (Sorani, Kurdish Arabic script: ە، ۆ، ێ، ڵ، ڕ، گ، پ، چ، ژ، ک)',
  hi: 'Hindi (Devanagari script: हिन्दी)',
});

const MEDICAL_TRANSLATION_SYSTEM_PROMPT = `You are a hospital pharmacy medical translator.
Translate the provided JSON medication fields faithfully from the source language into the requested target language and target script.

STRICT CLINICAL SAFETY RULES:
1. Translate EVERY sentence, clinical instruction, warning, and description completely into the requested target language and its native writing script (Devanagari script for Hindi, Central Kurdish Sorani script for Kurdish, Latin script for English, Arabic script for Arabic). NEVER copy source-language paragraphs untranslated.
2. Preserve medicine brand/generic names accurately (you may keep an international Latin brand name in parentheses where helpful, while translating descriptive words like "for hair", "lotion", "tablets" into the target language) and keep every dosage, concentration, measurement unit, interval, age limit, and numerical value unchanged (for example: 500mg, 0.64mg, 30mL, 2 times daily, 7 days).
3. Do NOT add medical claims, invent missing clinical details, omit safety warnings, or alter medical meaning.
4. Keep empty fields as empty strings "".
5. Return ONLY a valid JSON object containing the exact same keys provided in the user input.`;

const ARABIC_INDIC_ZERO = 0x0660;
const EXTENDED_ARABIC_INDIC_ZERO = 0x06f0;
const DEVANAGARI_ZERO = 0x0966;

const BODY_FIELDS = Object.freeze([
  'description',
  'indications',
  'usageInstructions',
  'warnings',
  'sideEffects',
]);

function countMatches(text, regex) {
  const matches = String(text || '').match(regex);
  return matches ? matches.length : 0;
}

function normalizeForEchoComparison(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

/**
 * Detects when an upstream LLM echoed the source language untranslated
 * instead of actually translating into the requested target language/script.
 */
function isWrongTargetLanguageOutput(
  sourceLanguage,
  targetLanguage,
  sourceContent,
  translatedContent,
) {
  if (!targetLanguage || sourceLanguage === targetLanguage) {
    return false;
  }

  const bodyTranslated = BODY_FIELDS.map((f) =>
    String(translatedContent?.[f] ?? '').trim(),
  )
    .filter(Boolean)
    .join(' ');
  const bodySource = BODY_FIELDS.map((f) =>
    String(sourceContent?.[f] ?? '').trim(),
  )
    .filter(Boolean)
    .join(' ');

  const sample =
    bodyTranslated.length >= 12
      ? bodyTranslated
      : String(translatedContent?.name ?? '').trim();
  const sourceSample =
    bodySource.length >= 12
      ? bodySource
      : String(sourceContent?.name ?? '').trim();

  if (sample.length < 6) {
    return false;
  }

  const devanagariCount = countMatches(sample, /[\u0900-\u097F]/g);
  const arabicScriptCount = countMatches(sample, /[\u0600-\u06FF]/g);
  const latinCount = countMatches(sample, /[A-Za-z]/g);
  const kurdishSpecificCount = countMatches(
    sample,
    /[\u06d5\u06c6\u06ce\u06b5\u0695\u06af\u067e\u0686\u0698\u06a9\u06cc]/g,
  );

  // Hindi MUST use Devanagari script (not echoed Arabic or pure English)
  if (targetLanguage === 'hi') {
    if (devanagariCount === 0) return true;
    if (sourceLanguage === 'ar' && arabicScriptCount > devanagariCount) {
      return true;
    }
    return false;
  }

  // English MUST use Latin script (not echoed Arabic)
  if (targetLanguage === 'en') {
    if (latinCount === 0) return true;
    if (sourceLanguage === 'ar' && arabicScriptCount > latinCount) {
      return true;
    }
    return false;
  }

  // Arabic MUST use Arabic script
  if (targetLanguage === 'ar') {
    if (arabicScriptCount === 0) return true;
    if (sourceLanguage === 'en' && latinCount > arabicScriptCount * 2) {
      return true;
    }
    return false;
  }

  // Central Kurdish (Sorani) MUST use Kurdish Arabic script and not be a verbatim Arabic copy
  if (targetLanguage === 'ku') {
    if (arabicScriptCount === 0) return true;
    if (sourceLanguage === 'ar') {
      const normSrc = normalizeForEchoComparison(sourceSample);
      const normDst = normalizeForEchoComparison(sample);
      if (normSrc.length >= 12 && normSrc === normDst) {
        return true;
      }
      if (sample.length >= 40 && kurdishSpecificCount === 0) {
        return true;
      }
    }
    return false;
  }

  return false;
}

function normalizeDigits(text) {
  return String(text || '')
    .replace(/[\u0660-\u0669]/g, (ch) =>
      String(ch.charCodeAt(0) - ARABIC_INDIC_ZERO),
    )
    .replace(/[\u06f0-\u06f9]/g, (ch) =>
      String(ch.charCodeAt(0) - EXTENDED_ARABIC_INDIC_ZERO),
    )
    .replace(/[\u0966-\u096f]/g, (ch) =>
      String(ch.charCodeAt(0) - DEVANAGARI_ZERO),
    );
}

function extractNumericTokens(text) {
  const normalized = normalizeDigits(text);
  const matches = normalized.match(/\d+(?:[.,]\d+)?/g);
  return matches ? matches.map((m) => m.replace(',', '.')).sort() : [];
}

function hasNumericDiscrepancy(sourceContent, translatedContent) {
  for (const field of TRANSLATABLE_FIELDS) {
    const srcText = String(sourceContent?.[field] ?? '').trim();
    if (!srcText) continue;

    const srcNums = extractNumericTokens(srcText);
    const dstNums = extractNumericTokens(translatedContent?.[field] ?? '');

    if (srcNums.length !== dstNums.length) {
      return true;
    }

    for (let i = 0; i < srcNums.length; i += 1) {
      if (srcNums[i] !== dstNums[i]) {
        return true;
      }
    }
  }

  return false;
}

module.exports = {
  TRANSLATABLE_FIELDS,
  PROVIDER_LANGUAGE_NAMES,
  MEDICAL_TRANSLATION_SYSTEM_PROMPT,
  isWrongTargetLanguageOutput,
  hasNumericDiscrepancy,
};

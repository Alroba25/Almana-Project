const SUPPORTED_LANGUAGES = Object.freeze(['ar', 'en', 'ku', 'hi']);
const SOURCE_LANGUAGES = Object.freeze(['en', 'ar']);
const DEFAULT_LANGUAGE = 'en';

const TRANSLATION_STATUSES = Object.freeze([
  'not_translated',
  'needs_review',
  'approved',
  'failed',
]);

const AUDIO_STATUSES = Object.freeze([
  'not_generated',
  'generating',
  'ready',
  'failed',
  'outdated',
]);

const LANGUAGE_LABELS = Object.freeze({
  ar: 'Arabic',
  en: 'English',
  ku: 'Kurdish',
  hi: 'Hindi',
});

function isSupportedLanguage(lang) {
  return typeof lang === 'string' && SUPPORTED_LANGUAGES.includes(lang);
}

function isSourceLanguage(lang) {
  return typeof lang === 'string' && SOURCE_LANGUAGES.includes(lang);
}

function isTranslationStatus(status) {
  return typeof status === 'string' && TRANSLATION_STATUSES.includes(status);
}

function isAudioStatus(status) {
  return typeof status === 'string' && AUDIO_STATUSES.includes(status);
}

module.exports = {
  SUPPORTED_LANGUAGES,
  SOURCE_LANGUAGES,
  DEFAULT_LANGUAGE,
  TRANSLATION_STATUSES,
  AUDIO_STATUSES,
  LANGUAGE_LABELS,
  isSupportedLanguage,
  isSourceLanguage,
  isTranslationStatus,
  isAudioStatus,
};

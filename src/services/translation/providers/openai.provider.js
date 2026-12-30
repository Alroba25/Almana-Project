const { z } = require('zod');
const {
  MEDICAL_TRANSLATION_SYSTEM_PROMPT,
  PROVIDER_LANGUAGE_NAMES,
  TRANSLATABLE_FIELDS,
} = require('../guardrails');

const translatedFieldsSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  indications: z.string().optional(),
  warnings: z.string().optional(),
  sideEffects: z.string().optional(),
  usageInstructions: z.string().optional(),
});

function createOpenAITranslationProvider(config, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const apiKey = config.OPENAI_API_KEY;
  const model = config.OPENAI_MODEL || 'gpt-4o-mini';
  const baseUrl = (config.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(
    /\/+$/,
    '',
  );

  return {
    id: 'openai',

    async translate({ sourceLanguage, targetLanguage, sourceContent }) {
      const nonEmptyPayload = {};
      for (const field of TRANSLATABLE_FIELDS) {
        const value = String(sourceContent?.[field] ?? '').trim();
        if (value.length > 0) {
          nonEmptyPayload[field] = value;
        }
      }

      if (Object.keys(nonEmptyPayload).length === 0) {
        return {
          name: '',
          description: '',
          indications: '',
          warnings: '',
          sideEffects: '',
          usageInstructions: '',
        };
      }

      const sourceLabel = PROVIDER_LANGUAGE_NAMES[sourceLanguage] || sourceLanguage;
      const targetLabel = PROVIDER_LANGUAGE_NAMES[targetLanguage] || targetLanguage;

      const userPromptParts = [
        `Translate the following medicine information fields from ${sourceLabel} to ${targetLabel}.`,
      ];

      if (sourceContent?.genericName?.trim()) {
        userPromptParts.push(
          `Reference generic name (preserve clinical accuracy): ${sourceContent.genericName.trim()}`,
        );
      }

      userPromptParts.push(JSON.stringify(nonEmptyPayload));

      const response = await fetchImpl(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(30_000),
        body: JSON.stringify({
          model,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: MEDICAL_TRANSLATION_SYSTEM_PROMPT },
            { role: 'user', content: userPromptParts.join('\n') },
          ],
        }),
      });

      if (!response.ok) {
        throw new Error(
          `Translation provider request failed with HTTP ${response.status}`,
        );
      }

      const body = await response.json();
      const rawText = body?.choices?.[0]?.message?.content;

      if (typeof rawText !== 'string' || rawText.trim().length === 0) {
        throw new Error('Translation provider returned an empty response');
      }

      const parsed = translatedFieldsSchema.parse(JSON.parse(rawText));

      return {
        name: nonEmptyPayload.name ? (parsed.name?.trim() ?? '') : '',
        description: nonEmptyPayload.description
          ? (parsed.description?.trim() ?? '')
          : '',
        indications: nonEmptyPayload.indications
          ? (parsed.indications?.trim() ?? '')
          : '',
        warnings: nonEmptyPayload.warnings ? (parsed.warnings?.trim() ?? '') : '',
        sideEffects: nonEmptyPayload.sideEffects
          ? (parsed.sideEffects?.trim() ?? '')
          : '',
        usageInstructions: nonEmptyPayload.usageInstructions
          ? (parsed.usageInstructions?.trim() ?? '')
          : '',
      };
    },
  };
}

module.exports = { createOpenAITranslationProvider };

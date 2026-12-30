class TranslationProviderError extends Error {
  constructor(code, publicMessage, details = {}) {
    super(publicMessage);
    this.name = 'TranslationProviderError';
    this.code = code;
    this.publicMessage = publicMessage;
    this.httpStatus = details.httpStatus ?? null;
    this.upstreamStatus = details.upstreamStatus ?? null;
  }
}

module.exports = { TranslationProviderError };

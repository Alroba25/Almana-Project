class TtsProviderError extends Error {
  constructor(code, publicMessage, details = {}) {
    super(publicMessage);
    this.name = 'TtsProviderError';
    this.code = code;
    this.publicMessage = publicMessage;
    this.stage = details.stage ?? 'tts_generation';
    this.httpStatus = details.httpStatus ?? null;
    this.upstreamStatus = details.upstreamStatus ?? null;
    this.retryAfterMs = details.retryAfterMs ?? null;
  }
}

module.exports = { TtsProviderError };

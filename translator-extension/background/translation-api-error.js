// Error thrown by the translation API client. `code` mirrors the server's
// error codes (INSTALL_TOKEN_INVALID, RATE_LIMITED, CHARACTER_BUDGET_EXCEEDED,
// TEXT_TOO_LONG, ...) plus client-side ones (NETWORK_ERROR, BAD_RESPONSE).
export class TranslationApiError extends Error {
  constructor(code, status, message, retryAfterSeconds) {
    super(message || code);
    this.name = 'TranslationApiError';
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

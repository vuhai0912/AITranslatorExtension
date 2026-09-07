// User-facing messages for translation API error codes (see server README
// "Error codes" and background/translation-api-error.js), in both UI languages.
const MESSAGES = {
  vi: {
    NETWORK_ERROR: () => 'Không kết nối được máy chủ dịch. Kiểm tra mạng rồi thử lại.',
    RATE_LIMITED: ({ retryAfterSeconds }) =>
      retryAfterSeconds
        ? `Bạn dịch hơi nhiều, thử lại sau ${retryAfterSeconds} giây.`
        : 'Bạn dịch hơi nhiều, thử lại sau ít phút.',
    CHARACTER_BUDGET_EXCEEDED: ({ retryAfterSeconds, minutes }) =>
      retryAfterSeconds
        ? `Đã hết hạn mức ký tự trong giờ này, thử lại sau ${minutes} phút.`
        : 'Đã hết hạn mức ký tự trong giờ này, thử lại sau.',
    TEXT_TOO_LONG: () => 'Văn bản quá dài (tối đa 5000 ký tự).',
    BAD_REQUEST: () => 'Yêu cầu không hợp lệ.',
    ORIGIN_NOT_ALLOWED: () => 'Máy chủ từ chối extension này.',
    INSTALL_TOKEN_MISSING: () => 'Không xác thực được với máy chủ. Thử lại một lần nữa.',
    INSTALL_TOKEN_INVALID: () => 'Không xác thực được với máy chủ. Thử lại một lần nữa.',
    TRANSLATION_UNAVAILABLE: () => 'Dịch vụ dịch tạm thời không khả dụng. Thử lại sau.',
    BAD_RESPONSE: () => 'Máy chủ trả về dữ liệu không hợp lệ.',
    CLIPBOARD_ERROR: () => 'Không sao chép được. Hãy bôi đen bản dịch và nhấn Ctrl+C.',
    DEFAULT: ({ code }) => `Lỗi không xác định (${code}).`,
  },
  en: {
    NETWORK_ERROR: () => 'Cannot reach the translation server. Check your connection and try again.',
    RATE_LIMITED: ({ retryAfterSeconds }) =>
      retryAfterSeconds
        ? `Too many requests, try again in ${retryAfterSeconds} seconds.`
        : 'Too many requests, try again in a few minutes.',
    CHARACTER_BUDGET_EXCEEDED: ({ retryAfterSeconds, minutes }) =>
      retryAfterSeconds
        ? `Hourly character limit reached, try again in ${minutes} minutes.`
        : 'Hourly character limit reached, try again later.',
    TEXT_TOO_LONG: () => 'Text is too long (5000 characters max).',
    BAD_REQUEST: () => 'Invalid request.',
    ORIGIN_NOT_ALLOWED: () => 'The server rejected this extension.',
    INSTALL_TOKEN_MISSING: () => 'Could not authenticate with the server. Please try once more.',
    INSTALL_TOKEN_INVALID: () => 'Could not authenticate with the server. Please try once more.',
    TRANSLATION_UNAVAILABLE: () => 'Translation service is temporarily unavailable. Try again later.',
    BAD_RESPONSE: () => 'The server returned an invalid response.',
    CLIPBOARD_ERROR: () => 'Could not copy. Select the translation and press Ctrl+C.',
    DEFAULT: ({ code }) => `Unexpected error (${code}).`,
  },
};

export function translationErrorMessage(error, uiLang) {
  const table = MESSAGES[uiLang] || MESSAGES.vi;
  const code = error && error.code ? String(error.code) : 'UNKNOWN';
  const retryAfterSeconds = Math.max(0, Math.ceil(Number(error && error.retryAfterSeconds) || 0));
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  const build = table[code] || table.DEFAULT;
  return build({ code, retryAfterSeconds, minutes });
}

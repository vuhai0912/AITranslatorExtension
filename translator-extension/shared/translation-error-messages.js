// User-facing messages for translation API error codes (see server README
// "Error codes" and background/translation-api-error.js). Texts live in the
// message catalogs under "error.*"; `t` comes from shared/i18n.js.
export function translationErrorMessage(error, t) {
  const code = error && error.code ? String(error.code) : 'UNKNOWN';
  const seconds = Math.max(0, Math.ceil(Number(error && error.retryAfterSeconds) || 0));
  const minutes = Math.max(1, Math.ceil(seconds / 60));

  if (code === 'RATE_LIMITED') {
    return seconds ? t('error.RATE_LIMITED', { seconds }) : t('error.RATE_LIMITED_LATER');
  }
  if (code === 'CHARACTER_BUDGET_EXCEEDED') {
    return seconds ? t('error.CHARACTER_BUDGET_EXCEEDED', { minutes }) : t('error.CHARACTER_BUDGET_EXCEEDED_LATER');
  }
  if (code === 'INSTALL_TOKEN_MISSING' || code === 'INSTALL_TOKEN_INVALID') {
    return t('error.INSTALL_TOKEN');
  }
  return t.has(`error.${code}`) ? t(`error.${code}`) : t('error.DEFAULT', { code });
}

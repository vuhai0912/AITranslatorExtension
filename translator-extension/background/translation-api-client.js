import { getApiBaseUrl } from './api-config.js';
import { getOrIssueInstallToken, issueInstallToken } from './install-token-store.js';
import { TranslationApiError } from './translation-api-error.js';

const TOKEN_REJECTED_CODES = new Set(['INSTALL_TOKEN_INVALID', 'INSTALL_TOKEN_MISSING']);

function cancelledError() {
  return new TranslationApiError('CANCELLED', 0, 'Request cancelled: the page it was for went away');
}

async function postJson(path, body, installToken, signal) {
  const baseUrl = await getApiBaseUrl();
  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Install-Token': installToken,
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal && signal.aborted) throw cancelledError();
    throw new TranslationApiError('NETWORK_ERROR', 0, `Cannot reach translation server: ${error.message}`);
  }
  let data = null;
  try {
    data = await response.json();
  } catch (_error) {
    if (signal && signal.aborted) throw cancelledError();
    data = null;
  }
  return { response, data };
}

// Sends an authenticated POST. If the server rejects the stored token, a new
// one is issued and the request is retried exactly once. Aborting `signal`
// cancels the request, which also stops the server's work on it.
export async function postAuthenticatedJson(path, body, { signal } = {}) {
  let token = await getOrIssueInstallToken();
  let { response, data } = await postJson(path, body, token, signal);

  if (response.status === 401 && data && TOKEN_REJECTED_CODES.has(data.error)) {
    token = await issueInstallToken();
    ({ response, data } = await postJson(path, body, token, signal));
  }

  if (!response.ok) {
    throw new TranslationApiError(
      (data && data.error) || 'HTTP_ERROR',
      response.status,
      (data && data.message) || `Request failed with status ${response.status}`,
      data && data.retryAfterSeconds
    );
  }
  return data;
}

export async function translateText({ text, targetLang, sourceLang }, { signal } = {}) {
  const data = await postAuthenticatedJson('/api/translate', { text, targetLang, sourceLang }, { signal });
  if (!data || typeof data.translation !== 'string') {
    throw new TranslationApiError('BAD_RESPONSE', 200, 'Translation response is malformed');
  }
  return { translation: data.translation, source: data.source || 'ai' };
}

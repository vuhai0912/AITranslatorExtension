import { getApiBaseUrl } from './api-config.js';
import { getOrIssueInstallToken, issueInstallToken } from './install-token-store.js';
import { TranslationApiError } from './translation-api-error.js';

const TOKEN_REJECTED_CODES = new Set(['INSTALL_TOKEN_INVALID', 'INSTALL_TOKEN_MISSING']);

async function postJson(path, body, installToken) {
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
    });
  } catch (error) {
    throw new TranslationApiError('NETWORK_ERROR', 0, `Cannot reach translation server: ${error.message}`);
  }
  let data = null;
  try {
    data = await response.json();
  } catch (_error) {
    data = null;
  }
  return { response, data };
}

// Sends an authenticated POST. If the server rejects the stored token, a new
// one is issued and the request is retried exactly once.
export async function postAuthenticatedJson(path, body) {
  let token = await getOrIssueInstallToken();
  let { response, data } = await postJson(path, body, token);

  if (response.status === 401 && data && TOKEN_REJECTED_CODES.has(data.error)) {
    token = await issueInstallToken();
    ({ response, data } = await postJson(path, body, token));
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

export async function translateText({ text, targetLang, sourceLang }) {
  const data = await postAuthenticatedJson('/api/translate', { text, targetLang, sourceLang });
  if (!data || typeof data.translation !== 'string') {
    throw new TranslationApiError('BAD_RESPONSE', 200, 'Translation response is malformed');
  }
  return { translation: data.translation, source: data.source || 'ai' };
}

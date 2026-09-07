import { getApiBaseUrl } from './api-config.js';
import { TranslationApiError } from './translation-api-error.js';

// Keeps the server-issued install token in chrome.storage.local and issues a
// new one on demand. One in-flight issue request is shared so concurrent
// callers do not mint several tokens at once.
const INSTALL_TOKEN_STORAGE_KEY = 'installToken';
let inFlightIssue = null;

export async function getOrIssueInstallToken() {
  const stored = await chrome.storage.local.get(INSTALL_TOKEN_STORAGE_KEY);
  const token = stored[INSTALL_TOKEN_STORAGE_KEY];
  if (typeof token === 'string' && token.length > 0) {
    return token;
  }
  return issueInstallToken();
}

export function issueInstallToken() {
  if (inFlightIssue) return inFlightIssue;
  inFlightIssue = requestNewToken().finally(() => {
    inFlightIssue = null;
  });
  return inFlightIssue;
}

export async function resetInstallToken() {
  await chrome.storage.local.remove(INSTALL_TOKEN_STORAGE_KEY);
}

async function requestNewToken() {
  const baseUrl = await getApiBaseUrl();
  let response;
  try {
    response = await fetch(`${baseUrl}/api/install-token`, { method: 'POST' });
  } catch (error) {
    throw new TranslationApiError('NETWORK_ERROR', 0, `Cannot reach translation server: ${error.message}`);
  }
  let data = null;
  try {
    data = await response.json();
  } catch (_error) {
    data = null;
  }
  if (!response.ok) {
    throw new TranslationApiError(
      (data && data.error) || 'HTTP_ERROR',
      response.status,
      (data && data.message) || `Install token request failed with status ${response.status}`,
      data && data.retryAfterSeconds
    );
  }
  if (!data || typeof data.token !== 'string' || !data.token) {
    throw new TranslationApiError('BAD_RESPONSE', response.status, 'Install token response is malformed');
  }
  await chrome.storage.local.set({ [INSTALL_TOKEN_STORAGE_KEY]: data.token });
  return data.token;
}

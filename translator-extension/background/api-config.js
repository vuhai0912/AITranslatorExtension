// Single place that knows where the translation server lives. Extensions
// cannot read env files, so the production URL is a constant; developers can
// point a dev build at a local server by writing an override into
// chrome.storage.local (see README "Local development").
export const DEFAULT_API_BASE_URL = 'https://translate-api.vuhai.io.vn';
export const API_BASE_URL_OVERRIDE_STORAGE_KEY = 'apiBaseUrlOverride';

export async function getApiBaseUrl() {
  const stored = await chrome.storage.local.get(API_BASE_URL_OVERRIDE_STORAGE_KEY);
  const override = stored[API_BASE_URL_OVERRIDE_STORAGE_KEY];
  if (typeof override === 'string' && override.trim()) {
    return override.trim().replace(/\/+$/, '');
  }
  return DEFAULT_API_BASE_URL;
}

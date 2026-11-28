import { clearTransientIdentityState } from '@/lib/authIdentity';

async function eraseLegacyStores(): Promise<void> {
  try { localStorage.removeItem('auth-token'); } catch {}
  if (typeof indexedDB !== 'undefined') await new Promise<void>(resolve => {
    const request = indexedDB.deleteDatabase('haoyouji_auth');
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
}
export async function idbGetToken(): Promise<string | null> { return null; }
export async function idbSetToken(_token: string): Promise<void> { await eraseLegacyStores(); }
export async function idbClearToken(): Promise<void> { await eraseLegacyStores(); }
export function cookieGetToken(): string | null { return null; }
export function cookieSetToken(_token: string): void { /* only server sets HttpOnly session */ }
export function cookieClearToken(): void { /* auth.logout owns server revocation and cookie removal */ }
export async function saveCredentials(_username: string, _password: string): Promise<void> { await eraseLegacyStores(); }
export async function getSavedCredentials(): Promise<{ username: string; password: string } | null> { await eraseLegacyStores(); return null; }
export async function clearCredentials(): Promise<void> { await eraseLegacyStores(); }
export async function saveToken(_token: string): Promise<void> { await eraseLegacyStores(); }
export async function clearToken(): Promise<void> { clearTransientIdentityState(); await eraseLegacyStores(); }
export async function restoreToken(): Promise<string | null> { await eraseLegacyStores(); return null; }

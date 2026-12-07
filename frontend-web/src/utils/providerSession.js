export const PROVIDER_TOKEN_KEY = 'breathdx.provider.token';
export const PROVIDER_ROLE_KEY = 'breathdx.provider.role';

export function restoreProviderSession(storage) {
  // Keep existing provider logins, but never import the mobile patient's session.
  if (!storage.getItem(PROVIDER_TOKEN_KEY) && storage.getItem('role') === 'medical') {
    const previousToken = storage.getItem('token');
    if (previousToken) {
      storage.setItem(PROVIDER_TOKEN_KEY, previousToken);
      storage.setItem(PROVIDER_ROLE_KEY, 'medical');
    }
  }
  return storage.getItem(PROVIDER_ROLE_KEY) === 'medical'
    ? storage.getItem(PROVIDER_TOKEN_KEY)
    : null;
}

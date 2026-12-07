import assert from 'node:assert/strict';
import { PROVIDER_TOKEN_KEY, PROVIDER_ROLE_KEY, restoreProviderSession } from './providerSession.js';

function storage(values) {
  const map = new Map(Object.entries(values));
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
}

const patient = storage({ token: 'patient-token', role: 'patient' });
assert.equal(restoreProviderSession(patient), null);
assert.equal(patient.getItem('token'), 'patient-token');
assert.equal(patient.getItem(PROVIDER_TOKEN_KEY), null);

const previousProvider = storage({ token: 'provider-token', role: 'medical' });
assert.equal(restoreProviderSession(previousProvider), 'provider-token');
previousProvider.setItem('token', 'new-patient-token');
previousProvider.setItem('role', 'patient');
assert.equal(restoreProviderSession(previousProvider), 'provider-token');
assert.equal(previousProvider.getItem('token'), 'new-patient-token');
assert.equal(previousProvider.getItem(PROVIDER_ROLE_KEY), 'medical');
console.log('PASS: provider session migration and mobile session isolation');

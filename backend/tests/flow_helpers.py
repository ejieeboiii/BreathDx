"""Shared test helpers: capture outgoing email and walk the real account flows."""
import re
from unittest.mock import patch

NEW_PASSWORD = 'NewPass123'


class Outbox:
    """Replaces send_email in the route modules and keeps every message."""

    def __init__(self):
        self.messages = []
        self.patches = [patch(f'{module}.send_email', side_effect=self.send)
                        for module in ('routes_auth', 'routes_patients')]

    def send(self, to, subject, html, text):
        self.messages.append({'to': to, 'subject': subject, 'html': html, 'text': text})
        return True

    def start(self):
        for item in self.patches:
            item.start()

    def stop(self):
        for item in self.patches:
            item.stop()

    def last(self, to, subject_contains=''):
        for message in reversed(self.messages):
            if message['to'] == to and subject_contains in message['subject']:
                return message
        raise AssertionError(f'No email to {to} containing {subject_contains!r}')

    def token(self, to, subject_contains=''):
        return re.search(r'token=([\w-]+)', self.last(to, subject_contains)['text']).group(1)


def bearer(response):
    return {'Authorization': f"Bearer {response.json()['access_token']}"}


def register_verified_provider(client, outbox, email='doc@example.com', name='Dr Example', password='secret123'):
    response = client.post('/auth/medical/register', json={'full_name': name, 'email': email, 'password': password})
    assert response.status_code == 200, response.text
    verified = client.post('/auth/verify-email', json={'token': outbox.token(email, 'Verify')})
    assert verified.status_code == 200, verified.text
    login = client.post('/auth/medical/login', json={'email': email, 'password': password})
    assert login.status_code == 200, login.text
    return bearer(login)


def create_active_patient(client, provider_headers, email='pat@example.com', name='Pat One'):
    """Create a patient, sign in with the emailed temporary password, and replace it."""
    created = client.post('/patients/', headers=provider_headers, json={
        'full_name': name, 'email': email, 'age': 40, 'gender': 'Female'})
    assert created.status_code == 200, created.text
    temporary = created.json()['temporary_password']
    first = bearer(client.post('/auth/patient/login', json={'email': email, 'password': temporary}))
    changed = client.post('/auth/change-password', headers=first,
                          json={'current_password': temporary, 'new_password': NEW_PASSWORD})
    assert changed.status_code == 200, changed.text
    login = client.post('/auth/patient/login', json={'email': email, 'password': NEW_PASSWORD})
    assert login.status_code == 200, login.text
    return created.json()['id'], bearer(login)

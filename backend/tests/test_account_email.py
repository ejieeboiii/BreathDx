"""Email verification, administrator-created accounts and forgot/reset password."""
import logging
import os
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import email_service
import email_templates
import models
from database import get_db
from flow_helpers import NEW_PASSWORD, Outbox, bearer, register_verified_provider
from routes_auth import router as auth_router
from routes_patients import router as patients_router
from routes_readings import router as readings_router


class AccountEmailTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        models.Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        app = FastAPI()
        app.include_router(auth_router, prefix='/auth')
        app.include_router(patients_router, prefix='/patients')
        app.include_router(readings_router, prefix='/readings')

        def override_db():
            with self.Session() as db:
                yield db

        app.dependency_overrides[get_db] = override_db
        self.patches = [
            patch('routes_auth.hash_password', side_effect=lambda p: 'h:' + p),
            patch('routes_auth.verify_password', side_effect=lambda p, h: h == 'h:' + p),
            patch('routes_patients.hash_password', side_effect=lambda p: 'h:' + p),
            patch('account_security.RESEND_COOLDOWN_SECONDS', 0),
        ]
        for item in self.patches:
            item.start()
        self.outbox = Outbox()
        self.outbox.start()
        self.client = TestClient(app)

    def tearDown(self):
        self.outbox.stop()
        for item in self.patches:
            item.stop()
        self.engine.dispose()

    def post(self, path, body=None, headers=None):
        return self.client.post(path, json=body, headers=headers)

    def expire_tokens(self):
        with self.Session() as db:
            for token in db.query(models.EmailToken):
                token.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
            db.commit()

    def create_patient(self, provider):
        created = self.post('/patients/', {'full_name': 'Pat One', 'email': 'pat@example.com', 'age': 40,
                                           'gender': 'Female', 'password': 'ignored-by-server'}, provider)
        self.assertEqual(created.status_code, 200, created.text)
        return created.json()

    # ── 2. Email verification on registration ─────────────────────────────
    def test_registration_requires_email_verification(self):
        response = self.post('/auth/medical/register', {'full_name': 'Dr A', 'email': 'a@example.com', 'password': 'secret123'})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()['email_sent'])
        self.assertNotIn('access_token', response.json())
        email = self.outbox.last('a@example.com', 'Verify')
        self.assertIn('/verify-email?token=', email['text'])
        login = {'email': 'a@example.com', 'password': 'secret123'}
        self.assertEqual(self.post('/auth/medical/login', login).status_code, 403)
        token = self.outbox.token('a@example.com', 'Verify')
        self.assertEqual(self.post('/auth/verify-email', {'token': token}).status_code, 200)
        self.assertEqual(self.post('/auth/medical/login', login).status_code, 200)
        reused = self.post('/auth/verify-email', {'token': token})
        self.assertEqual(reused.status_code, 400)
        self.assertIn('already been used', reused.json()['detail'])

    def test_verification_link_expires_and_resend_replaces_it(self):
        self.post('/auth/medical/register', {'full_name': 'Dr A', 'email': 'a@example.com', 'password': 'secret123'})
        old = self.outbox.token('a@example.com', 'Verify')
        self.expire_tokens()
        expired = self.post('/auth/verify-email', {'token': old})
        self.assertEqual(expired.status_code, 400)
        self.assertIn('expired', expired.json()['detail'])
        resend = self.post('/auth/resend-verification', {'email': 'a@example.com'})
        self.assertEqual(resend.status_code, 200)
        new = self.outbox.token('a@example.com', 'Verify')
        self.assertNotEqual(old, new)
        self.assertEqual(self.post('/auth/verify-email', {'token': new}).status_code, 200)
        self.assertEqual(self.post('/auth/verify-email', {'token': 'not-a-real-token'}).status_code, 400)

    def test_resend_does_not_reveal_whether_an_account_exists(self):
        unknown = self.post('/auth/resend-verification', {'email': 'nobody@example.com'})
        self.assertEqual(unknown.status_code, 200)
        self.assertEqual(self.outbox.messages, [])

    def test_registration_rejects_weak_passwords(self):
        response = self.post('/auth/medical/register', {'full_name': 'Dr A', 'email': 'a@example.com', 'password': 'short'})
        self.assertEqual(response.status_code, 400)

    # ── 2b. Accounts created by an administrator (provider) ───────────────
    def test_admin_created_account_uses_emailed_temporary_password(self):
        provider = register_verified_provider(self.client, self.outbox)
        created = self.create_patient(provider)
        temporary = created['temporary_password']
        self.assertTrue(created['must_change_password'])
        self.assertTrue(created['email_sent'])
        self.assertNotEqual(temporary, 'ignored-by-server')
        self.assertGreaterEqual(len(temporary), 12)
        email = self.outbox.last('pat@example.com', 'account is ready')
        self.assertIn(temporary, email['text'])
        self.assertIn(temporary, email['html'])

        first = bearer(self.post('/auth/patient/login', {'email': 'pat@example.com', 'password': temporary}))
        self.assertTrue(self.client.get('/auth/patient/me', headers=first).json()['must_change_password'])
        # Main features are blocked until the password is changed.
        for method, path in (('get', '/readings/my'), ('post', '/readings/my/scan/start')):
            blocked = getattr(self.client, method)(path, headers=first)
            self.assertEqual(blocked.status_code, 403)
            self.assertIn('Password change required', blocked.json()['detail'])

        weak = self.post('/auth/change-password', {'current_password': temporary, 'new_password': 'abc'}, first)
        self.assertEqual(weak.status_code, 400)
        changed = self.post('/auth/change-password', {'current_password': temporary, 'new_password': NEW_PASSWORD}, first)
        self.assertEqual(changed.status_code, 200)
        self.assertEqual(self.client.get('/readings/my', headers=first).status_code, 200)
        # The temporary password no longer works.
        self.assertEqual(self.post('/auth/patient/login', {'email': 'pat@example.com', 'password': temporary}).status_code, 401)
        self.assertEqual(self.post('/auth/patient/login', {'email': 'pat@example.com', 'password': NEW_PASSWORD}).status_code, 200)
        self.assertIn('password was changed', self.outbox.last('pat@example.com')['subject'])

    def test_temporary_password_expires(self):
        provider = register_verified_provider(self.client, self.outbox)
        temporary = self.create_patient(provider)['temporary_password']
        with self.Session() as db:
            patient = db.query(models.Patient).one()
            patient.temp_password_expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
            db.commit()
        response = self.post('/auth/patient/login', {'email': 'pat@example.com', 'password': temporary})
        self.assertEqual(response.status_code, 403)
        self.assertIn('expired', response.json()['detail'])

    def test_provider_reset_emails_new_temporary_password(self):
        provider = register_verified_provider(self.client, self.outbox)
        patient_id = self.create_patient(provider)['id']
        response = self.post(f'/patients/{patient_id}/reset-password', {}, provider)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertTrue(body['email_sent'])
        self.assertIn(body['temporary_password'], self.outbox.last('pat@example.com', 'reset')['text'])
        login = bearer(self.post('/auth/patient/login', {'email': 'pat@example.com', 'password': body['temporary_password']}))
        self.assertEqual(self.client.get('/readings/my', headers=login).status_code, 403)

    # ── 3. Forgot / reset password ───────────────────────────────────────
    def test_forgot_and_reset_password_is_single_use(self):
        register_verified_provider(self.client, self.outbox)
        response = self.post('/auth/forgot-password', {'email': 'doc@example.com', 'role': 'medical'})
        self.assertEqual(response.status_code, 200)
        token = self.outbox.token('doc@example.com', 'Reset')
        weak = self.post('/auth/reset-password', {'token': token, 'new_password': 'weak'})
        self.assertEqual(weak.status_code, 400)  # does not use up the link
        done = self.post('/auth/reset-password', {'token': token, 'new_password': 'Brand1New2'})
        self.assertEqual(done.status_code, 200, done.text)
        self.assertEqual(done.json()['role'], 'medical')
        again = self.post('/auth/reset-password', {'token': token, 'new_password': 'Other3Pass'})
        self.assertEqual(again.status_code, 400)
        self.assertEqual(self.post('/auth/medical/login', {'email': 'doc@example.com', 'password': 'secret123'}).status_code, 401)
        self.assertEqual(self.post('/auth/medical/login', {'email': 'doc@example.com', 'password': 'Brand1New2'}).status_code, 200)

    def test_reset_link_expires_and_newer_link_replaces_older(self):
        register_verified_provider(self.client, self.outbox)
        self.post('/auth/forgot-password', {'email': 'doc@example.com', 'role': 'medical'})
        first = self.outbox.token('doc@example.com', 'Reset')
        self.post('/auth/forgot-password', {'email': 'doc@example.com', 'role': 'medical'})
        second = self.outbox.token('doc@example.com', 'Reset')
        self.assertEqual(self.post('/auth/reset-password', {'token': first, 'new_password': 'Brand1New2'}).status_code, 400)
        self.expire_tokens()
        expired = self.post('/auth/reset-password', {'token': second, 'new_password': 'Brand1New2'})
        self.assertEqual(expired.status_code, 400)
        self.assertIn('expired', expired.json()['detail'])

    def test_patient_reset_clears_temporary_password_requirement(self):
        provider = register_verified_provider(self.client, self.outbox)
        self.create_patient(provider)
        self.post('/auth/forgot-password', {'email': 'PAT@example.com', 'role': 'patient'})
        token = self.outbox.token('pat@example.com', 'Reset')
        done = self.post('/auth/reset-password', {'token': token, 'new_password': 'Brand1New2'})
        self.assertEqual(done.json()['role'], 'patient')
        login = bearer(self.post('/auth/patient/login', {'email': 'pat@example.com', 'password': 'Brand1New2'}))
        self.assertEqual(self.client.get('/readings/my', headers=login).status_code, 200)

    def test_forgot_password_does_not_reveal_accounts(self):
        known = self.post('/auth/forgot-password', {'email': 'nobody@example.com', 'role': 'patient'})
        self.assertEqual(known.status_code, 200)
        self.assertEqual(self.outbox.messages, [])

    # ── Templates and delivery ──────────────────────────────────────────
    def test_templates_are_branded_and_escape_user_input(self):
        for subject, html, text_body in (
            email_templates.verification_email('<b>Eve</b>', 'https://x.test/verify-email?token=t', 24),
            email_templates.temporary_credentials_email('<b>Eve</b>', 'e@x.test', 'Pw123456', 'Dr <i>A</i>', 72),
            email_templates.password_reset_email('<b>Eve</b>', 'https://x.test/reset-password?token=t', 30),
            email_templates.password_changed_email('<b>Eve</b>'),
        ):
            self.assertIn('BreathDx', html)
            self.assertIn('breathdx-logo.png', html)
            self.assertIn('#0ba6de', html)
            self.assertIn('max-width:600px', html)
            self.assertNotIn('<b>Eve</b>', html)
            self.assertTrue(subject and text_body)

    def test_hosted_console_mode_never_logs_secrets(self):
        with patch.dict(os.environ, {'EMAIL_CONSOLE_SHOW_CONTENT': '0'}), \
             patch.dict(os.environ, {}, clear=False) as env:
            env.pop('BREVO_API_KEY', None)
            env.pop('SMTP_HOST', None)
            with self.assertLogs('email_service', level=logging.WARNING) as logs:
                self.assertFalse(email_service.send_email('a@x.test', 'S', '<p>secret-link</p>', 'secret-link'))
        self.assertNotIn('secret-link', '\n'.join(logs.output))

    def test_existing_databases_are_migrated_without_locking_anyone_out(self):
        engine = create_engine('sqlite://', poolclass=StaticPool)
        with engine.begin() as connection:
            connection.execute(text('CREATE TABLE medical_personnel (id INTEGER PRIMARY KEY, full_name VARCHAR, email VARCHAR, '
                                    'hashed_password VARCHAR, profession VARCHAR, created_at DATETIME)'))
            connection.execute(text('CREATE TABLE patients (id INTEGER PRIMARY KEY, full_name VARCHAR, email VARCHAR)'))
            connection.execute(text("INSERT INTO medical_personnel (id, full_name, email, hashed_password) VALUES (1, 'Old', 'o@x', 'h')"))
            connection.execute(text("INSERT INTO patients (id, full_name, email) VALUES (1, 'Old P', 'p@x')"))
        with patch('database.engine', engine):
            from database import ensure_account_security_columns
            ensure_account_security_columns()
            ensure_account_security_columns()  # safe to run on every start
        with engine.connect() as connection:
            self.assertEqual(connection.execute(text('SELECT email_verified FROM medical_personnel')).scalar(), 1)
            self.assertEqual(connection.execute(text('SELECT must_change_password FROM patients')).scalar(), 0)
        self.assertIn('temp_password_expires_at', {c['name'] for c in inspect(engine).get_columns('patients')})
        engine.dispose()


if __name__ == '__main__':
    unittest.main()

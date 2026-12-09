import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import listener_session
import models
import notifications
from audit import ensure_activity_log_protection
from database import get_db
from routes_auth import router as auth_router
from routes_notifications import router as notifications_router
from routes_patients import router as patients_router
from routes_readings import router as readings_router
from flow_helpers import Outbox, create_active_patient, register_verified_provider

NOW = datetime(2026, 12, 8, 12, 0, tzinfo=timezone.utc)


class NotificationTests(unittest.TestCase):
    def setUp(self):
        listener_session.disarm_listener()
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        models.Base.metadata.create_all(self.engine)
        ensure_activity_log_protection(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        app = FastAPI()
        app.include_router(auth_router, prefix='/auth')
        app.include_router(patients_router, prefix='/patients')
        app.include_router(readings_router, prefix='/readings')
        app.include_router(notifications_router, prefix='/notifications')

        def override_db():
            with self.Session() as db:
                yield db

        app.dependency_overrides[get_db] = override_db
        # The WebSocket route opens its own session; point it at the test database too.
        self.ws_session_patch = patch('routes_notifications.SessionLocal', self.Session)
        self.ws_session_patch.start()
        self.patches = [
            patch('routes_auth.hash_password', side_effect=lambda p: 'h:' + p),
            patch('routes_auth.verify_password', side_effect=lambda p, h: h == 'h:' + p),
            patch('routes_patients.hash_password', side_effect=lambda p: 'h:' + p),
        ]
        for item in self.patches:
            item.start()
        self.outbox = Outbox()
        self.outbox.start()
        self.client = TestClient(app)
        self.provider = register_verified_provider(self.client, self.outbox)
        self.patient_id, self.patient = create_active_patient(self.client, self.provider)
        # Start each test from an empty unread count.
        for headers in (self.provider, self.patient):
            self.client.post('/notifications/read-all', headers=headers)

    def tearDown(self):
        self.outbox.stop()
        for item in self.patches:
            item.stop()
        self.ws_session_patch.stop()
        listener_session.disarm_listener()
        self.engine.dispose()

    @staticmethod
    def auth(response):
        return {'Authorization': f"Bearer {response.json()['access_token']}"}

    def inbox(self, headers, **params):
        response = self.client.get('/notifications/', headers=headers, params=params)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def scan(self, glucose):
        self.assertEqual(self.client.post('/readings/my/scan/start', headers=self.patient).status_code, 200)
        with patch('routes_readings.validate_breath_signal', return_value=(True, 'ok')), \
             patch('routes_readings.raw_to_ppm', return_value=1.5), \
             patch('routes_readings.estimate_glucose', return_value=glucose):
            response = self.client.post('/readings/sensor', json={
                'raw_sensor_value': 1200, 'temperature': 26, 'humidity': 60})
        self.assertEqual(response.status_code, 200, response.text)

    def test_account_events_notify_the_right_people(self):
        patient_items = {item['category']: item for item in self.inbox(self.patient)['items']}
        self.assertIn('account', patient_items)  # welcome when the provider created the account
        self.assertIsNotNone(patient_items['account']['activity_log_id'])
        self.assertIn('security', patient_items)  # password changed
        provider_categories = [item['category'] for item in self.inbox(self.provider)['items']]
        self.assertIn('patient_activated', provider_categories)

    def test_reading_notifies_patient_and_provider(self):
        self.scan(100.0)
        patient_titles = [item['title'] for item in self.inbox(self.patient)['items']]
        self.assertIn('Your breath scan is complete', patient_titles)
        provider_items = self.inbox(self.provider)['items']
        categories = [item['category'] for item in provider_items]
        self.assertIn('reading', categories)  # normal reading
        self.assertIn('scan', categories)  # patient started a self-service scan

    def test_reading_needing_review_is_flagged_for_provider(self):
        self.scan(400.0)  # "Danger - High"
        review = [item for item in self.inbox(self.provider)['items'] if item['category'] == 'reading_review']
        self.assertEqual(len(review), 1)
        self.assertEqual(review[0]['severity'], 'warning')

    def test_failed_sign_in_warns_account_owner(self):
        self.client.post('/auth/patient/login', json={'email': 'pat@example.com', 'password': 'wrong'})
        self.client.post('/auth/medical/login', json={'email': 'doc@example.com', 'password': 'wrong'})
        for headers in (self.patient, self.provider):
            self.assertIn('security', [item['category'] for item in self.inbox(headers)['items']])

    def test_mark_read_unread_and_all(self):
        item_id = self.inbox(self.patient)['items'][0]['id']
        self.assertEqual(self.inbox(self.patient)['unread_count'], 0)
        read = self.client.post(f'/notifications/{item_id}/read', headers=self.patient).json()
        self.assertTrue(read['is_read'])
        self.assertEqual(self.client.get('/notifications/unread-count', headers=self.patient).json()['unread_count'], 0)
        self.assertFalse(self.client.post(f'/notifications/{item_id}/unread', headers=self.patient).json()['is_read'])
        self.assertEqual(self.inbox(self.patient, unread_only=True)['total'], 1)
        self.assertEqual(self.client.post('/notifications/read-all', headers=self.patient).json()['unread_count'], 0)
        self.assertEqual(self.inbox(self.patient)['unread_count'], 0)

    def test_users_cannot_touch_other_users_notifications(self):
        item_id = self.inbox(self.patient)['items'][0]['id']
        self.client.post(f'/notifications/{item_id}/unread', headers=self.patient)
        self.assertEqual(self.client.post(f'/notifications/{item_id}/read', headers=self.provider).status_code, 404)
        self.assertFalse(self.inbox(self.patient)['items'][0]['is_read'])
        self.assertEqual(self.client.get('/notifications/').status_code, 401)

    def test_websocket_receives_notification_without_reload(self):
        token = self.patient['Authorization'].split()[1]
        with self.client.websocket_connect('/notifications/ws') as socket:
            socket.send_json({'type': 'auth', 'token': token})
            self.assertEqual(socket.receive_json(), {'type': 'connected', 'unread_count': 0})
            # A failed sign-in elsewhere triggers a live security notification.
            self.client.post('/auth/patient/login', json={'email': 'pat@example.com', 'password': 'wrong'})
            event = socket.receive_json()
            self.assertEqual(event['type'], 'notification')
            self.assertEqual(event['notification']['category'], 'security')
            self.assertEqual(event['unread_count'], 1)
            # Reading it from another tab updates this tab's badge too.
            self.client.post('/notifications/read-all', headers=self.patient)
            sync = socket.receive_json()
            self.assertEqual((sync['type'], sync['unread_count']), ('read_state', 0))

    def test_websocket_rejects_bad_token(self):
        for first_message in ({'type': 'auth', 'token': 'bad'}, {'type': 'hello'}):
            with self.client.websocket_connect('/notifications/ws') as socket:
                socket.send_json(first_message)
                with self.assertRaises(Exception):
                    socket.receive_json()

    def test_scheduler_reminds_inactive_patients_once_per_period(self):
        # Reminders are stamped with the real clock, so this test must use the current time, not NOW.
        now = datetime.now(timezone.utc)
        with self.Session() as db:
            patient = db.get(models.Patient, self.patient_id)
            patient.created_at = (now - timedelta(days=10)).replace(tzinfo=None)
            db.commit()
            self.assertEqual(notifications.run_scan_reminders(db, now), 1)
            self.assertEqual(notifications.run_scan_reminders(db, now + timedelta(days=1)), 0)
            self.assertEqual(notifications.run_scan_reminders(db, now + timedelta(days=8)), 1)
        self.assertIn('scan_reminder', [item['category'] for item in self.inbox(self.patient)['items']])
        self.assertIn('scan_overdue', [item['category'] for item in self.inbox(self.provider)['items']])

    def test_scheduler_skips_patients_who_scanned_recently(self):
        with self.Session() as db:
            db.get(models.Patient, self.patient_id).created_at = (NOW - timedelta(days=30)).replace(tzinfo=None)
            db.add(models.Reading(patient_id=self.patient_id, acetone_ppm=1, temperature=26, humidity=60,
                                  diabetes_level='Normal', taken_at=NOW - timedelta(days=2)))
            db.commit()
            self.assertEqual(notifications.run_scan_reminders(db, NOW), 0)


if __name__ == '__main__':
    unittest.main()

import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.exc import DatabaseError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import models
from audit import ensure_activity_log_protection, record_activity
from database import get_db
from routes_activity import router as activity_router
from routes_auth import router as auth_router
from routes_patients import router as patients_router
from flow_helpers import Outbox, create_active_patient, register_verified_provider


class ActivityLogTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        models.Base.metadata.create_all(self.engine)
        ensure_activity_log_protection(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        app = FastAPI()
        app.include_router(auth_router, prefix='/auth')
        app.include_router(patients_router, prefix='/patients')
        app.include_router(activity_router, prefix='/activity-logs')

        def override_db():
            db = self.Session()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_db
        self.client = TestClient(app)
        # Fast, deterministic hashing for tests.
        self.hash_patches = [
            patch('routes_auth.hash_password', side_effect=lambda p: 'h:' + p),
            patch('routes_auth.verify_password', side_effect=lambda p, h: h == 'h:' + p),
            patch('routes_patients.hash_password', side_effect=lambda p: 'h:' + p),
        ]
        for item in self.hash_patches:
            item.start()
        self.outbox = Outbox()
        self.outbox.start()

    def tearDown(self):
        self.outbox.stop()
        for item in self.hash_patches:
            item.stop()
        self.engine.dispose()

    def register(self, email='doc@example.com', name='Dr Example'):
        return register_verified_provider(self.client, self.outbox, email, name)

    def logs(self, headers, **params):
        response = self.client.get('/activity-logs/', headers=headers, params=params)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def test_actions_are_recorded_with_required_fields(self):
        headers = self.register()
        self.client.post('/auth/medical/login', json={'email': 'doc@example.com', 'password': 'wrong'})
        create_active_patient(self.client, headers)
        self.client.post('/auth/logout', headers=headers)

        page = self.logs(headers)
        actions = [(item['module'], item['action'], item['status'], item['actor_role']) for item in page['items']]
        self.assertIn(('Authentication', 'Register', 'Success', 'medical'), actions)
        self.assertIn(('Authentication', 'Verify Email', 'Success', 'medical'), actions)
        self.assertIn(('Authentication', 'Change Password', 'Success', 'patient'), actions)
        self.assertIn(('Authentication', 'Login', 'Failed', 'medical'), actions)
        self.assertIn(('Patients', 'Create', 'Success', 'medical'), actions)
        self.assertIn(('Authentication', 'Login', 'Success', 'patient'), actions)
        self.assertIn(('Authentication', 'Logout', 'Success', 'medical'), actions)
        for item in page['items']:
            for field in ('actor_name', 'actor_role', 'action', 'module', 'description', 'created_at', 'status'):
                self.assertTrue(item[field])

    def test_providers_only_see_their_own_scope(self):
        first = self.register()
        second = self.register('other@example.com', 'Dr Other')
        create_active_patient(self.client, first)
        other_items = self.logs(second)['items']
        self.assertTrue(other_items)
        self.assertTrue(all(item['actor_name'] == 'Dr Other' for item in other_items))

    def test_patients_cannot_read_logs(self):
        headers = self.register()
        _, patient = create_active_patient(self.client, headers)
        response = self.client.get('/activity-logs/', headers=patient)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.client.get('/activity-logs/').status_code, 401)

    def test_search_and_filters(self):
        headers = self.register()
        self.client.post('/auth/medical/login', json={'email': 'doc@example.com', 'password': 'wrong'})
        self.assertEqual(self.logs(headers, status='Failed')['total'], 1)
        self.assertEqual(self.logs(headers, module='Authentication', action='Register')['total'], 1)
        self.assertEqual(self.logs(headers, q='failed provider')['total'], 1)
        self.assertEqual(self.logs(headers, date_from='2000-01-01', date_to='2000-01-02')['total'], 0)
        self.assertEqual(self.logs(headers, limit=1)['total'], 4)  # register, verify, login, failed login
        self.assertEqual(len(self.logs(headers, limit=1)['items']), 1)
        filters = self.client.get('/activity-logs/filters', headers=headers).json()
        self.assertEqual(filters['statuses'], ['Failed', 'Success'])

    def test_entries_cannot_be_modified_or_deleted(self):
        db = self.Session()
        entry = record_activity(db, action='Test', module='Tests', description='original')
        self.assertIsNotNone(entry)
        for statement in ("UPDATE activity_logs SET description = 'tampered'", 'DELETE FROM activity_logs'):
            with self.engine.connect() as connection, self.assertRaises(DatabaseError):
                connection.execute(text(statement))
        entry.description = 'tampered'
        with self.assertRaises(PermissionError):
            db.commit()
        db.rollback()
        db.close()
        with self.engine.connect() as connection:
            self.assertEqual(connection.execute(text('SELECT description FROM activity_logs')).scalar(), 'original')

    def test_logging_failure_never_breaks_the_action(self):
        db = self.Session()
        self.assertIsNone(record_activity(db, actor=object(), action='X', module='Y', description='Z'))
        db.close()


if __name__ == '__main__':
    unittest.main()

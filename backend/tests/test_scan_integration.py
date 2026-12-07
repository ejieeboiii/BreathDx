"""End-to-end API workflow with an isolated in-memory DB and simulated sensor/model."""
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import listener_session
import models
from auth import get_current_patient, get_current_medical
from database import Base, get_db
from routes_readings import router


class ScanIntegrationTests(unittest.TestCase):
    def setUp(self):
        listener_session.disarm_listener()
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.sessions = sessionmaker(bind=self.engine)
        with self.sessions() as db:
            db.add(models.MedicalPersonnel(id=1, full_name='Provider', email='provider@example.com', hashed_password='unused'))
            db.add(models.Patient(id=2, medical_personnel_id=1, full_name='Example', email='patient@example.com', hashed_password='unused', age=30, gender='Other'))
            db.commit()
        self.app = FastAPI()
        self.app.include_router(router, prefix='/readings')

        def db_session():
            with self.sessions() as db:
                yield db

        self.app.dependency_overrides[get_db] = db_session
        self.app.dependency_overrides[get_current_patient] = lambda: SimpleNamespace(id=2, medical_personnel_id=1, full_name='Example')
        self.app.dependency_overrides[get_current_medical] = lambda: SimpleNamespace(id=99)
        self.client = TestClient(self.app)

    def tearDown(self):
        listener_session.disarm_listener()
        self.engine.dispose()

    def test_patient_start_sensor_upload_and_result_without_provider_session(self):
        self.assertEqual(self.client.post('/readings/my/scan/start').status_code, 200)
        with patch('routes_readings.validate_breath_signal', return_value=(True, 'ok')), \
             patch('routes_readings.raw_to_ppm', return_value=1.5), \
             patch('routes_readings.estimate_glucose', return_value=123.0):
            result = self.client.post('/readings/sensor', json={
                'patient_id': 999, 'raw_sensor_value': 1200, 'temperature': 26, 'humidity': 60,
            })
        self.assertEqual(result.status_code, 200, result.text)
        self.assertFalse(self.client.get('/readings/my/scan').json()['armed'])
        latest = self.client.get('/readings/my/latest').json()
        self.assertEqual(latest['patient_id'], 2)
        self.assertEqual(latest['predicted_bgl'], 123.0)
        self.assertEqual(len(self.client.get('/readings/my').json()), 1)
        # Completed session cannot accept another upload.
        duplicate = self.client.post('/readings/sensor', json={'raw_sensor_value': 1200, 'temperature': 26, 'humidity': 60})
        self.assertEqual(duplicate.status_code, 400)

    def test_provider_cannot_delete_another_providers_reading(self):
        with self.sessions() as db:
            db.add(models.Reading(id=1, patient_id=2, acetone_ppm=1, temperature=26, humidity=60, raw_sensor_value=1200, diabetes_level='Normal'))
            db.commit()
        self.assertEqual(self.client.delete('/readings/1').status_code, 404)
        with self.sessions() as db:
            self.assertIsNotNone(db.get(models.Reading, 1))

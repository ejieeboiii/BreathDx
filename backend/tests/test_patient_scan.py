import unittest
from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient

from auth import get_current_patient
from patient_scan import router
import listener_session


class PatientScanTests(unittest.TestCase):
    def setUp(self):
        listener_session.disarm_listener()
        self.app = FastAPI()
        self.app.include_router(router, prefix='/readings')
        self.client = TestClient(self.app)
        self.patient = SimpleNamespace(id=2, medical_personnel_id=1, full_name='Example Patient')

    def tearDown(self):
        listener_session.disarm_listener()

    def login(self):
        self.app.dependency_overrides[get_current_patient] = lambda: self.patient

    def test_scan_controls_require_authentication(self):
        for method, path in [('get', ''), ('post', '/start'), ('post', '/stop')]:
            response = getattr(self.client, method)('/readings/my/scan' + path)
            self.assertIn(response.status_code, (401, 403))

    def test_start_uses_authenticated_patient_not_supplied_id(self):
        self.login()
        self.assertEqual(self.client.post('/readings/my/scan/start', json={'patient_id': 99}).status_code, 200)
        self.assertEqual(listener_session.get_armed_session()['patient_id'], 2)
        self.assertTrue(self.client.get('/readings/my/scan').json()['armed'])
        self.assertEqual(self.client.post('/readings/my/scan/stop').status_code, 200)
        self.assertFalse(self.client.get('/readings/my/scan').json()['armed'])

    def test_other_patient_cannot_steal_stop_or_inspect_reservation(self):
        self.login()
        listener_session.arm_listener(1, 3, 'Private Name', patient_initiated=True)
        self.assertEqual(self.client.post('/readings/my/scan/start').status_code, 409)
        self.assertEqual(self.client.post('/readings/my/scan/stop').status_code, 409)
        self.assertEqual(self.client.get('/readings/my/scan').json(), {'armed': False, 'processing': False})
        self.assertEqual(listener_session.get_armed_session()['patient_id'], 3)

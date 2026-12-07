import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

import models
from routes_patients import add_patient
from schemas import PatientCreate


class PatientDuplicateTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine('sqlite:///:memory:')
        models.Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.current = SimpleNamespace(id=1)
        self.db.add(models.Patient(full_name='Juan  Dela Cruz', email='Juan@example.com',
                                  hashed_password='test-only', age=45, gender='Male', medical_personnel_id=1))
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def create(self, name='Different Person', email='different@example.com'):
        data = PatientCreate(full_name=name, email=email, password='test-only-123', age=30, gender='Male')
        with patch('routes_patients.hash_password', return_value='test-only-hash'):
            return add_patient(data, self.db, self.current)

    def test_duplicate_email_ignores_case_and_does_not_save(self):
        with self.assertRaises(HTTPException) as failure:
            self.create(email='JUAN@example.com')
        self.assertEqual(failure.exception.status_code, 409)
        self.assertIn('email is already registered', failure.exception.detail)
        self.assertEqual(self.db.query(models.Patient).count(), 1)

    def test_duplicate_name_ignores_case_and_extra_spaces(self):
        with self.assertRaises(HTTPException) as failure:
            self.create(name='  juan dela   CRUZ ')
        self.assertEqual(failure.exception.status_code, 409)
        self.assertIn('full name is already registered', failure.exception.detail)
        self.assertEqual(self.db.query(models.Patient).count(), 1)

    def test_reports_both_conflicts(self):
        with self.assertRaises(HTTPException) as failure:
            self.create(name='Juan Dela Cruz', email='juan@example.com')
        self.assertIn('full name', failure.exception.detail)
        self.assertIn('email', failure.exception.detail)

    def test_same_name_in_another_provider_list_is_allowed(self):
        self.current.id = 2
        patient = self.create(name='Juan Dela Cruz')
        self.assertEqual(patient.medical_personnel_id, 2)

    def test_unique_patient_is_saved_with_trimmed_name(self):
        patient = self.create(name='  New   Person ')
        self.assertEqual(patient.full_name, 'New Person')
        self.assertEqual(self.db.query(models.Patient).count(), 2)


if __name__ == '__main__':
    unittest.main()

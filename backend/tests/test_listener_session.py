import unittest
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import listener_session


class ListenerSessionTests(unittest.TestCase):
    def setUp(self):
        listener_session.disarm_listener()

    def tearDown(self):
        listener_session.disarm_listener()

    def test_only_one_concurrent_reading_can_claim_a_session(self):
        listener_session.arm_listener(1, 2, "Test Patient")
        session = listener_session.get_armed_session()
        barrier = Barrier(2)

        def claim():
            barrier.wait()
            return listener_session.claim_reading(session["session_id"])

        with ThreadPoolExecutor(max_workers=2) as executor:
            claims = list(executor.map(lambda _: claim(), range(2)))

        self.assertEqual(sum(claim is not None for claim in claims), 1)

    def test_failed_processing_can_be_retried_but_completion_closes_session(self):
        listener_session.arm_listener(1, 2, "Test Patient")
        session = listener_session.get_armed_session()
        session_id = session["session_id"]

        self.assertIsNotNone(listener_session.claim_reading(session_id))
        listener_session.release_reading(session_id)
        self.assertIsNotNone(listener_session.claim_reading(session_id))
        listener_session.complete_reading(session_id)

        self.assertIsNone(listener_session.get_armed_session())
        self.assertIsNone(listener_session.claim_reading(session_id))

    def test_starting_again_creates_an_independent_session(self):
        listener_session.arm_listener(1, 2, "Test Patient")
        first_session = listener_session.get_armed_session()
        listener_session.complete_reading(first_session["session_id"])

        listener_session.arm_listener(1, 2, "Test Patient")
        next_session = listener_session.get_armed_session()

        self.assertNotEqual(first_session["session_id"], next_session["session_id"])
        self.assertIsNotNone(listener_session.claim_reading(next_session["session_id"]))

    def test_active_session_cannot_be_reassigned_by_patient_or_provider(self):
        self.assertTrue(listener_session.arm_listener(1, 2, 'First'))
        self.assertFalse(listener_session.arm_listener(1, 3, 'Second', patient_initiated=True))
        self.assertFalse(listener_session.arm_listener(9, 4, 'Other provider'))
        self.assertEqual(listener_session.get_armed_session()['patient_id'], 2)

    def test_patient_cannot_cancel_other_patient_or_provider_reservation(self):
        listener_session.arm_listener(1, 2, 'First')
        self.assertFalse(listener_session.disarm_listener(1, patient_id=2))
        listener_session.disarm_listener()
        listener_session.arm_listener(1, 2, 'First', patient_initiated=True)
        self.assertFalse(listener_session.disarm_listener(1, patient_id=3))
        self.assertFalse(listener_session.disarm_listener(9, patient_id=2))
        self.assertTrue(listener_session.disarm_listener(1, patient_id=2))

    def test_processing_cannot_be_cancelled_or_reassigned(self):
        listener_session.arm_listener(1, 2, 'First', patient_initiated=True)
        session = listener_session.get_armed_session()
        listener_session.claim_reading(session['session_id'])
        self.assertFalse(listener_session.disarm_listener(1, patient_id=2))
        self.assertFalse(listener_session.arm_listener(1, 3, 'Second'))

    def test_patient_reservation_expires_after_five_minutes(self):
        from datetime import datetime, timedelta
        from unittest.mock import patch
        listener_session.arm_listener(1, 2, 'First', patient_initiated=True)
        with patch('listener_session.datetime') as clock:
            clock.utcnow.return_value = datetime.utcnow() + timedelta(minutes=6)
            self.assertIsNone(listener_session.get_armed_session())


if __name__ == "__main__":
    unittest.main()

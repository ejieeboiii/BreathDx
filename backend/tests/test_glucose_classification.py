import unittest

from classifier import classify_glucose_level


class GlucoseClassificationTests(unittest.TestCase):
    def test_decimal_boundaries_and_reported_reading(self):
        cases = {
            50: "Low", 69.99: "Low", 70: "Normal", 109.99: "Normal",
            110: "Borderline", 180.99: "Borderline", 181: "High",
            211.38: "High", 314.99: "High", 315: "Danger - High",
            400: "Danger - High", None: None, -1: "Review required",
        }
        for value, label in cases.items():
            with self.subTest(value=value):
                self.assertEqual(classify_glucose_level(value), label)

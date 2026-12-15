"""Unit tests run inside the built image by the pipeline's test step: python -m unittest unit_checks."""
import unittest

import orders as app


class OrdersTest(unittest.TestCase):
    def test_total_units(self):
        self.assertEqual(app.total_units([{'quantity': 2}, {'quantity': 3}]), 5)

    def test_catalogue_is_synthetic_and_complete(self):
        self.assertEqual(len(app.ORDERS), 10)
        self.assertTrue(all(o['sku'].startswith('SKU-') for o in app.ORDERS))


if __name__ == '__main__':
    unittest.main()

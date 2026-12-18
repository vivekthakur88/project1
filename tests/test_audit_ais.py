import tempfile
import unittest
from pathlib import Path

from data_pipeline.audit_ais import audit


class AuditTest(unittest.TestCase):
    def test_cleaning_and_segments(self):
        csv = ('MMSI,BaseDateTime,LAT,LON,SOG,COG\n'
               '123456789,2024-01-01T03:00:00Z,12,72,7,360\n'
               '123456789,2024-01-01T00:00:00Z,12,72,0,90\n'
               '123456789,2024-01-01T00:00:00Z,12,72,0,90\n'
               '123456789,2024-01-01T01:00:00Z,92,72,0,90\n'
               '234567891,2024-01-01T02:03:00+02:00,12,72,102.3,90\n')
        with tempfile.TemporaryDirectory() as d:
            source = Path(d) / 'raw.csv'; source.write_text(csv)
            output = Path(d) / 'tracks.csv'
            report = audit(source, tracks=output)
            self.assertEqual(report['rows'], 5)
            self.assertEqual(report['valid'], 3)
            self.assertEqual(report['duplicates'], 1)
            self.assertEqual(report['rejected'], 1)
            self.assertEqual(report['segments'], 3)
            self.assertEqual(report['invalidOrMissing']['sog'], 1)
            self.assertEqual(report['invalidOrMissing']['cog'], 1)
            self.assertIn('2024-01-01T00:03:00+00:00', output.read_text())

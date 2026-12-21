import unittest
from datetime import datetime, timezone, timedelta
from saints.slots import due_at, published, SLOTS, MAD


class Slots(unittest.TestCase):
    def test_summer_winter_and_retries(self):
        for month, shift in ((1, 1), (7, 2)):
            for hour, label in SLOTS.items():
                due = datetime(2026, month, 7, hour - shift, 17, tzinfo=timezone.utc)
                self.assertIsNone(due_at(due - timedelta(minutes=1)))
                for delay in (0, 26, 60, 86, 120, 146):
                    now = due + timedelta(minutes=delay)
                    self.assertEqual(due_at(now), due)
                    self.assertEqual(due_at(now).hour, hour)
                    self.assertFalse(published({}, due_at(now), now))
                    day = due.date().isoformat()
                    data = dict(briefs=[dict(label=label, session=day, stamp=now.isoformat())])
                    self.assertEqual(published(data, due_at(now), now), hour != 23)
                    data['plan'] = dict(confirmed={day:dict(Selector=['A'], Tendencia=['B'], Adaptativo=['C'])})
                    self.assertTrue(published(data, due_at(now), now))
                    data['briefs'][0]['stamp'] = (due - timedelta(days=1)).isoformat()
                    self.assertFalse(published(data, due_at(now), now))

    def test_close_after_midnight(self):
        friday = datetime(2026, 12, 18, 23, 17, tzinfo=MAD)
        self.assertEqual(due_at(friday + timedelta(hours=1)), friday)
        self.assertIsNone(due_at(friday + timedelta(hours=9)))
        self.assertIsNone(due_at(friday + timedelta(days=2)))

    def test_intraday_needs_today(self):
        now = datetime(2026, 12, 21, 17, 33, tzinfo=MAD)
        due = due_at(now)
        self.assertEqual(due.hour, 16)
        data = dict(briefs=[dict(label="Morning", stamp="2026-12-21T11:22+00:00")])
        self.assertFalse(published(data, due, now))
        data["briefs"].append(dict(label="Intradiario", stamp=now.isoformat(), session="2026-12-18"))
        self.assertFalse(published(data, due, now))
        data["briefs"][-1]["session"] = "2026-12-21"
        self.assertTrue(published(data, due, now))


if __name__ == "__main__":
    unittest.main()

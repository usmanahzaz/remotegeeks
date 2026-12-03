"""Unit tests for the backup agent's decisions (no Docker or restic needed): python3 -m unittest test_agent.py"""
import time, unittest
import agent


def snap(i, ref, iso, kind='scheduled', size=10, files='1', dbs='1'):
    return {'id': f'{i:064x}', 'time': iso, 'tags': [f'app:{ref}', f'kind:{kind}', f'files:{files}', f'dbs:{dbs}', f'size:{size}']}


class AgentTest(unittest.TestCase):
    def test_restic_times_with_nanoseconds_and_offsets(self):
        a = agent.parse_time('2026-12-04T03:00:01.123456789+00:00')
        b = agent.parse_time('2026-12-04T03:00:01Z')
        self.assertAlmostEqual(a - b, 0.123456, places=5)
        self.assertEqual(agent.parse_time('2026-12-04T05:00:01+02:00'), b)
        self.assertEqual(agent.parse_time('nonsense'), 0.0)

    def test_due_on_the_plan_schedule_with_a_little_slack(self):
        now = agent.parse_time('2026-12-04T12:00:00Z')
        lst = [snap(1, 'app1', '2026-12-03T12:05:00Z')]
        self.assertTrue(agent.due(lst, 'app1', 24, now), '23h55m ago counts as due (10 minutes slack)')
        self.assertFalse(agent.due(lst, 'app1', 24, now - 3600))
        self.assertTrue(agent.due(lst, 'other', 24, now), 'never backed up')
        self.assertTrue(agent.due([snap(2, 'app1', '2026-12-04T05:55:00Z')], 'app1', 6, now))

    def test_report_view(self):
        v = agent.report_view(snap(3, 'app1', '2026-12-04T01:00:00Z', kind='before-restore', size=2048, files='0', dbs='2'))
        self.assertEqual((v['kind'], v['sizeBytes'], v['files'], v['databases']), ('before-restore', 2048, False, 2))

    def test_backups_of_deleted_apps_go_only_after_the_plan_days(self):
        now = agent.parse_time('2026-12-20T00:00:00Z')
        lst = [snap(1, 'gone', '2026-12-10T00:00:00Z'), snap(2, 'gone', '2026-12-11T00:00:00Z'), snap(3, 'recent', '2026-12-18T00:00:00Z'), snap(4, 'live', '2026-12-01T00:00:00Z')]
        out = agent.orphans(lst, {'live'}, 7, now)
        self.assertEqual(sorted(out), sorted([lst[0]['id'], lst[1]['id']]))
        self.assertEqual(agent.orphans(lst, {'live'}, 30, now), [])

    def test_repository_per_environment_and_account(self):
        agent.REPOSITORY = 'gs:bucket:/{env}/{org}'
        self.assertEqual(agent.repo_for('production', 12), 'gs:bucket:/production/12')
        self.assertEqual(agent.repo_for('staging', '7'), 'gs:bucket:/staging/7')
        self.assertEqual(agent.repo_for('../etc', 7), 'gs:bucket:/etc/7')
        with self.assertRaises(ValueError):
            agent.repo_for('production', '7; rm')

    def test_restic_never_sees_the_launchpad_secret(self):
        import os
        os.environ['LP_SECRET_LIVE'] = 'x' * 40
        e = agent.restic_env('production', 3, 'key')
        self.assertNotIn('LP_SECRET_LIVE', e)
        self.assertEqual(e['RESTIC_PASSWORD'], 'key')

    def test_only_the_apps_own_containers_are_stopped(self):
        names = 'abc123\nabc123-20261204\nabc1234-x\nmockdb-mysql-1\nabc123db'
        orig = agent.run
        agent.run = lambda *a, **k: type('R', (), {'stdout': names, 'returncode': 0})()
        try:
            self.assertEqual(agent.app_containers('abc123'), ['abc123', 'abc123-20261204'])
        finally:
            agent.run = orig


if __name__ == '__main__':
    unittest.main()

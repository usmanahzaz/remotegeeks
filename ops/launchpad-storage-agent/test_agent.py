"""Unit tests for the storage agent's decisions (no Docker or XFS needed): python3 -m unittest test_agent.py"""
import unittest
from unittest import mock
import agent


class AgentTest(unittest.TestCase):
    def setUp(self):
        agent.targets.clear(); agent.owner.clear(); agent.assigned.clear(); agent.limits.clear()
        agent.targets['live'] = {'url': 'https://x', 'secret': 's' * 40, 'env': 'production', 'ok': True,
                                 'accounts': {7: {'quotaGb': 5, 'resources': ['a' * 24]}, 8: {'quotaGb': 50, 'resources': ['b' * 24]}}}
        agent.targets['staging'] = {'url': 'https://y', 'secret': 's' * 40, 'env': 'staging', 'ok': True,
                                    'accounts': {7: {'quotaGb': 1, 'resources': ['c' * 24]}}}
        agent.owner.update({'a' * 24: ('live', 7), 'b' * 24: ('live', 8), 'c' * 24: ('staging', 7)})

    def test_volume_goes_to_its_accounts_project_with_the_plan_limit(self):
        self.assertEqual(agent.claim_for('a' * 24 + '-data'), (1_000_007, '5120m'))
        self.assertEqual(agent.claim_for('postgres-data-' + 'b' * 24), (1_000_008, '51200m'))

    def test_same_org_id_in_staging_and_live_never_share_a_quota(self):
        self.assertNotEqual(agent.claim_for('a' * 24 + '-data')[0], agent.claim_for('c' * 24 + '-data')[0])

    def test_zero_quota_blocks_writes_instead_of_meaning_unlimited(self):
        agent.targets['live']['accounts'][7]['quotaGb'] = 0
        self.assertEqual(agent.claim_for('a' * 24 + '-data')[1], '1m')

    def test_unknown_volumes_are_quarantined_only_from_events_when_launchpad_answered(self):
        calls = []
        with mock.patch.object(agent, 'volume_path', return_value='/lpdata/docker/volumes/v/_data'), \
             mock.patch.object(agent, 'xfs', side_effect=lambda c: calls.append(c) or ''):
            agent.assign('z' * 24 + '-data', allow_quarantine=False)
            self.assertEqual(calls, [], 'reconcile never quarantines')
            agent.assign('z' * 24 + '-data', allow_quarantine=True)
            self.assertIn(f'project -s -p /lpdata/docker/volumes/v/_data {agent.QUARANTINE_ID}', calls)
            calls.clear()
            agent.assign('my-system-volume', allow_quarantine=True)
            self.assertEqual(calls, [], 'non-customer volumes are left alone')

    def test_volumes_outside_the_quota_disk_are_ignored(self):
        with mock.patch.object(agent, 'volume_path', return_value='/var/lib/docker/volumes/v/_data'), \
             mock.patch.object(agent, 'xfs') as x:
            agent.assign('a' * 24 + '-data', allow_quarantine=True)
            x.assert_not_called()

    def test_usage_report_parsing(self):
        out = 'Project ID   Used   Soft   Hard Warn/Grace\n---------- ---------------------------------\n#1000007    2048   5242880   5242880  00 [------]\n#9000000       0    102400    102400  00 [------]\n'
        with mock.patch.object(agent, 'xfs', return_value=out):
            self.assertEqual(agent.usage_by_project(), {1000007: 2048 * 1024, 9000000: 0})


if __name__ == '__main__':
    unittest.main()

/** Pure helpers for GitHub push webhooks (tested in tests/launchpad/github.test.ts). */

export type PushEvent = {
  ref?: string;
  deleted?: boolean;
  repository?: { full_name?: string };
  installation?: { id?: number };
  head_commit?: { id?: string; message?: string; author?: { username?: string; name?: string } } | null;
};

export type PushTarget = { repo: string; branch: string; installationId: string; commit: { sha: string; message: string; author: string } };

/** What a push means for Launchpad, or null when it shouldn't trigger anything (tags, deleted branches, empty pushes). */
export function parsePush(e: PushEvent): PushTarget | null {
  if (e.deleted || !e.head_commit?.id || !e.ref?.startsWith('refs/heads/')) return null;
  const repo = e.repository?.full_name;
  const installationId = e.installation?.id;
  if (!repo || !installationId) return null;
  const msg = e.head_commit.message ?? '';
  // "[skip deploy]" / "[skip ci]" in the commit message skips the deploy, like most hosts
  if (/\[(skip deploy|skip ci|ci skip|deploy skip)\]/i.test(msg)) return null;
  return {
    repo,
    branch: e.ref.slice('refs/heads/'.length),
    installationId: String(installationId),
    commit: { sha: e.head_commit.id.slice(0, 7), message: msg.split('\n')[0].slice(0, 200), author: e.head_commit.author?.username ?? e.head_commit.author?.name ?? 'unknown' },
  };
}

/** Whether an app should redeploy for this push. */
export function appMatchesPush(app: { status?: string | null; autoDeploy?: boolean | null; source?: { kind?: string | null; repo?: string | null; branch?: string | null } | null }, t: PushTarget) {
  return app.source?.kind === 'github' && !!app.autoDeploy && app.status !== 'suspended'
    && app.source.repo?.toLowerCase() === t.repo.toLowerCase() && app.source.branch === t.branch;
}

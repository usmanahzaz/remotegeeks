import { Conversion } from '@/components/tracking/Tracking';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { AutoRefresh } from '@/components/panel/AutoRefresh';
import { Board } from '@/components/launchpad/Board';
import { NewService } from '@/components/launchpad/NewService';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getEntitlements, launchpadService } from '@/lib/launchpad/entitlements';
import { GITHUB_NOTICES, loadBoard } from '@/lib/launchpad/board';
import { githubConfigured } from '@/lib/launchpad/github';
import { storageFor } from '@/lib/launchpad/storage';
import { providerName } from '@/lib/launchpad/provider';
import { syncOrgDeployments } from '@/lib/launchpad/service';
import { templateCards } from '@/lib/launchpad/template-deploy';
import b from '@/components/launchpad/board.module.css';
import p from '@/components/panel/panel.module.css';

export const metadata = { title: 'Launchpad' };

/**
 * Launchpad's home is the board: projects and their apps on a canvas, "+ New" to deploy another.
 * No plan yet → the plans (a plan is needed before anything can be deployed).
 */
export default async function LaunchpadHome({ searchParams }: { searchParams: Promise<{ welcome?: string; new?: string; installation?: string; github?: string }> }) {
  const sp = await searchParams;
  const { customer, organisation, role } = await requirePanel();
  await syncOrgDeployments(organisation.id);
  const payload = await getPayloadClient();
  const real = githubConfigured();
  const [board, ent, disk, installs] = await Promise.all([
    loadBoard(organisation.id, customer),
    getEntitlements(organisation.id),
    storageFor(payload, organisation.id),
    payload.find({ collection: 'launchpad-github-installations', where: { and: [{ organisation: { equals: organisation.id } }, { suspendedAt: { exists: false } }, ...(real ? [{ mock: { not_equals: true } }] : [])] }, limit: 20, depth: 0, user: customer, overrideAccess: false }),
  ]);
  if (ent.source === 'none' && board.total === 0) redirect('/panel/launchpad/plans?need=1');

  // A plan was just bought: the ad conversion carries its price
  const welcomeSvc = sp.welcome ? await launchpadService(organisation.id) : null;
  const welcomePlan = welcomeSvc && typeof welcomeSvc.plan === 'object' ? welcomeSvc.plan : null;
  const welcomePrice = welcomePlan ? (welcomeSvc!.interval === 'year' && welcomePlan.yearlyPrice ? welcomePlan.yearlyPrice : welcomePlan.monthlyPrice) ?? undefined : undefined;
  const usedGb = Math.round(((disk?.usedBytes ?? 0) / 1024 ** 3) * 10) / 10;
  const canManage = role === 'owner' || role === 'developer';
  const full = ent.maxApps === 0
    ? 'Your account doesn’t have an active Launchpad plan, so nothing new can be deployed. Pick a plan to carry on.'
    : board.total >= ent.maxApps
      ? `Your ${ent.plan} plan includes ${ent.maxApps} app${ent.maxApps === 1 ? '' : 's'} and you’re using ${ent.maxApps === 1 ? 'it' : 'them all'}. Upgrade to deploy more, or delete an app you no longer need.`
      : null;
  const templates = canManage && !full ? await templateCards(organisation.id) : [];
  const fresh = {
    templates,
    installations: installs.docs.map((i) => ({ id: i.id, login: i.accountLogin })),
    demo: !real, canManage, full,
    initialInstall: Number(sp.installation) || null,
  };
  const openNew = sp.new === 'github' ? ('github' as const) : sp.new === 'upload' ? ('upload' as const) : sp.new === 'templates' ? ('templates' as const) : null;
  const githubNotice = sp.github ? GITHUB_NOTICES[sp.github] ?? null : null;

  return (
    <>
      <AutoRefresh active={board.inProgress} every={4000} />
      <div className={`enter ${b.head}`}>
        <div>
          <h1>Launchpad</h1>
          <p>{board.total ? 'Your apps. Open one to see its deployments, variables and domains.' : 'Pick a GitHub repository, upload your files or start from a template, and it’s live on its own address.'}</p>
        </div>
        <div className={b.headRight}>
          <span className={b.chip}>Apps <b>{board.total}</b> of {ent.maxApps}</span>
          <span className={b.chip}>Disk <b>{usedGb} GB</b> of {ent.storageGb} GB</span>
          <Link href="/panel/launchpad/plans" className={b.chip}><b>{ent.plan}</b>{ent.source === 'plan' ? ' plan' : ''}</Link>
          {board.total > 0 && <NewService {...fresh} open={openNew} notice={githubNotice} />}
          {board.total === 0 && <NewService {...fresh} />}
        </div>
      </div>

      {sp.welcome && welcomeSvc && <Conversion kind="purchase" id={`launchpad-${welcomeSvc.id}`} value={welcomePrice} currency="USD" />}
      {sp.welcome && <div className={`${p.notice} ${p.noticeOk}`} role="status"><Icon name="check" size={16} /><span><strong>Your {ent.plan} plan is active.</strong> {board.total ? 'Your allowance applies to all your apps now.' : 'Deploy your first app: connect GitHub and pick a repository.'}</span></div>}
      {providerName() === 'mock' && (
        <div className={`${p.notice} ${p.noticeInfo}`}><Icon name="sparkle" size={16} /><span><strong>Preview mode.</strong> Deployments are simulated with demo repositories while Launchpad’s servers are being set up. Everything else works as it will for real.</span></div>
      )}

      <Board projects={board.projects}>
        {board.total === 0 && (
          <div className={`enter ${b.empty}`}>
            <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name="rocket" stroke="var(--accent)" /></span>
            <h2>Deploy your first app</h2>
            <p>Pick a GitHub repository, or upload a zip of your project. We detect the framework, build it and put it on a secure address.</p>
            <div className={b.emptySteps}><span><i>1</i>GitHub or a zip</span><span><i>2</i>We build it</span><span><i>3</i>It’s live</span></div>
            {canManage
              ? <NewService {...fresh} variant="hero" open={openNew} notice={githubNotice} />
              : <span className="muted" style={{ fontSize: 14 }}>Ask an account owner or developer to deploy.</span>}
            {canManage && <div className={b.emptyAlt}><Link href="/panel/launchpad/new/prompt" className="link-inline">Describe it instead</Link><Link href="/panel/launchpad/ai-tools" className="link-inline">Use your AI tool</Link></div>}
          </div>
        )}
      </Board>
    </>
  );
}

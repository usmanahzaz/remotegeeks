import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { PageHead } from '@/components/panel/ui';
import { requirePanel } from '@/lib/panel/session';
import { requirePlan } from '@/lib/launchpad/gate';
import s from '@/components/launchpad/portal.module.css';

export const metadata = { title: 'New deployment · Launchpad' };

export default async function NewDeployment() {
  const { organisation } = await requirePanel();
  await requirePlan(organisation.id);
  return (
    <>
      <PageHead title="New deployment" lead="Choose how you want to deploy. You can use any of them later." />
      <div className={`enter ${s.options}`}>
        <Link href="/panel/launchpad/new/github" className={s.option}>
          <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name="branch" stroke="var(--accent)" /></span>
          <h3>Deploy from GitHub</h3>
          <p>Pick a repository and branch. We detect the framework and settings, and redeploy on every push.</p>
          <span className="link-arrow" style={{ marginTop: 'auto', fontSize: 14, fontWeight: 600 }}>Choose a repository <Icon name="arrow" size={14} /></span>
        </Link>
        <Link href="/panel/launchpad?new=upload" className={s.option}>
          <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name="file" stroke="var(--accent)" /></span>
          <h3>Upload files</h3>
          <p>No GitHub needed. Upload a zip of a static site, a Node app or a Python app and we build it.</p>
          <span className="link-arrow" style={{ marginTop: 'auto', fontSize: 14, fontWeight: 600 }}>Upload a zip <Icon name="arrow" size={14} /></span>
        </Link>
        <Link href="/panel/launchpad?new=templates" className={s.option}>
          <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name="layout" stroke="var(--accent)" /></span>
          <h3>Start from a template</h3>
          <p>WordPress, n8n, Uptime Kuma, or a starter project you can build on. One click and it’s online.</p>
          <span className="link-arrow" style={{ marginTop: 'auto', fontSize: 14, fontWeight: 600 }}>See the templates <Icon name="arrow" size={14} /></span>
        </Link>
        <Link href="/panel/launchpad/ai-tools" className={s.option}>
          <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name="sparkle" stroke="var(--accent)" /></span>
          <h3>Deploy with AI</h3>
          <p>Connect Claude Code, Cursor or ChatGPT with a personal token and deploy right from your editor.</p>
          <span className="link-arrow" style={{ marginTop: 'auto', fontSize: 14, fontWeight: 600 }}>Connect your AI tool <Icon name="arrow" size={14} /></span>
        </Link>
        <Link href="/panel/launchpad/new/prompt" className={s.option}>
          <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name="bolt" stroke="var(--accent)" /></span>
          <h3>Deploy with a prompt</h3>
          <p>Describe what you want. Review the plan the assistant makes, then click Confirm.</p>
          <span className="link-arrow" style={{ marginTop: 'auto', fontSize: 14, fontWeight: 600 }}>Write a prompt <Icon name="arrow" size={14} /></span>
        </Link>
      </div>
    </>
  );
}

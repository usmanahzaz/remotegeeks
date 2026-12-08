import type { Plan } from './plan';
import type { Files } from './template';

/**
 * The stand-in builder: writes a real, working multi-page React site from the plan, and handles a few simple
 * changes (colours, name, new pages) by editing src/site.js. No AI and no cost: it exists so the whole builder can be
 * developed and tested before the real model is switched on. Customers never get it on the live site.
 */

type Site = { name: string; tagline: string; accent: string; background: string; font: 'sans' | 'serif'; pages: { name: string; path: string; about: string }[]; features: string[] };

const pathFor = (name: string, i: number) => (i === 0 ? '/' : `/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `page-${i}`}`);
const js = (v: unknown) => JSON.stringify(v, null, 2);

export function siteFromPlan(plan: Plan): Site {
  return {
    name: plan.name,
    tagline: plan.summary.replace(/^A[n]? [^:]+: /, '').replace(/^\w/, (c) => c.toUpperCase()),
    accent: plan.look.accent,
    background: plan.look.background,
    font: plan.look.font,
    pages: plan.pages.map((p, i) => ({ name: p.name, path: pathFor(p.name, i), about: p.about })),
    features: plan.features,
  };
}

export function readSite(files: Files): Site | null {
  const m = files['src/site.js']?.match(/export const site = ([\s\S]*);\s*$/);
  if (!m) return null;
  try { return JSON.parse(m[1]) as Site; } catch { return null; }
}

export function siteFiles(site: Site): Files {
  return {
    'src/site.js': `// Your site's name, colours and pages. Change them here.\nexport const site = ${js(site)};\n`,
    'src/App.jsx': `import { Routes, Route } from 'react-router-dom';
import { site } from './site.js';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import Page from './pages/Page.jsx';
import Home from './pages/Home.jsx';

export default function App() {
  return (
    <div className={\`min-h-screen flex flex-col \${site.font === 'serif' ? 'font-serif' : 'font-sans'}\`} style={{ background: site.background, '--accent': site.accent }}>
      <Header />
      <main className="flex-1">
        <Routes>
          {site.pages.map((p, i) => (
            <Route key={p.path} path={p.path} element={i === 0 ? <Home /> : <Page page={p} />} />
          ))}
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}
`,
    'src/components/Header.jsx': `import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { site } from '../site.js';

export default function Header() {
  const [open, setOpen] = useState(false);
  const link = ({ isActive }) => \`px-3 py-2 rounded-full text-sm transition \${isActive ? 'bg-[var(--accent)] text-white' : 'text-stone-700 hover:bg-black/5'}\`;
  return (
    <header className="sticky top-0 z-10 backdrop-blur bg-white/70 border-b border-black/5">
      <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
        <NavLink to="/" className="text-xl font-semibold tracking-tight" style={{ color: 'var(--accent)' }}>{site.name}</NavLink>
        <nav className="hidden md:flex gap-1">
          {site.pages.map((p) => <NavLink key={p.path} to={p.path} end className={link}>{p.name}</NavLink>)}
        </nav>
        <button className="md:hidden p-2" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X size={22} /> : <Menu size={22} />}</button>
      </div>
      {open && (
        <nav className="md:hidden px-5 pb-4 flex flex-col gap-1">
          {site.pages.map((p) => <NavLink key={p.path} to={p.path} end className={link} onClick={() => setOpen(false)}>{p.name}</NavLink>)}
        </nav>
      )}
    </header>
  );
}
`,
    'src/components/Footer.jsx': `import { site } from '../site.js';

export default function Footer() {
  return (
    <footer className="border-t border-black/5 py-10 text-center text-sm text-stone-500">
      © {new Date().getFullYear()} {site.name}
    </footer>
  );
}
`,
    'src/pages/Home.jsx': `import { Link } from 'react-router-dom';
import { Check, ArrowRight } from 'lucide-react';
import { site } from '../site.js';

export default function Home() {
  const next = site.pages[1];
  return (
    <>
      <section className="max-w-6xl mx-auto px-5 pt-20 pb-16 text-center">
        <h1 className="text-5xl md:text-6xl font-semibold tracking-tight text-stone-900">{site.name}</h1>
        <p className="mt-5 text-lg text-stone-600 max-w-2xl mx-auto">{site.tagline}</p>
        {next && (
          <Link to={next.path} className="inline-flex items-center gap-2 mt-8 px-6 py-3 rounded-full text-white font-medium" style={{ background: 'var(--accent)' }}>
            {next.name} <ArrowRight size={18} />
          </Link>
        )}
      </section>
      <section className="max-w-6xl mx-auto px-5 pb-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {site.features.map((f) => (
          <div key={f} className="rounded-2xl bg-white border border-black/5 p-6 flex gap-3 items-start shadow-sm">
            <span className="rounded-full p-1.5 text-white" style={{ background: 'var(--accent)' }}><Check size={16} /></span>
            <p className="font-medium text-stone-800">{f}</p>
          </div>
        ))}
      </section>
    </>
  );
}
`,
    'src/pages/Page.jsx': `export default function Page({ page }) {
  return (
    <section className="max-w-3xl mx-auto px-5 py-20">
      <h1 className="text-4xl font-semibold tracking-tight text-stone-900">{page.name}</h1>
      <p className="mt-4 text-lg text-stone-600">{page.about}</p>
      <div className="mt-10 rounded-2xl border border-dashed border-black/10 p-10 text-center text-stone-400">
        Ask the builder to fill in this page.
      </div>
    </section>
  );
}
`,
  };
}

const COLOURS: Record<string, string> = {
  red: '#dc2626', orange: '#ea580c', yellow: '#ca8a04', gold: '#b45309', green: '#16a34a', teal: '#0d9488', blue: '#2563eb',
  navy: '#1e3a8a', purple: '#7c3aed', violet: '#7c3aed', pink: '#db2777', black: '#111827', brown: '#78350f', grey: '#4b5563', gray: '#4b5563',
};

export type StandinChange = { files: Files; reply: string; changed: string[] } | null;

/** A few changes the stand-in understands. Anything else gets an honest "I can't do that yet". */
export function standinChange(files: Files, message: string): StandinChange {
  const site = readSite(files);
  if (!site) return null;
  const text = message.toLowerCase();
  const done: string[] = [];

  const colour = Object.keys(COLOURS).find((c) => new RegExp(`\\b${c}\\b`).test(text));
  if (colour && /colou?r|accent|theme|make it|button/.test(text)) {
    site.accent = COLOURS[colour];
    done.push(`made the main colour ${colour}`);
  }
  if (/\b(dark|darker)\b/.test(text) && /background|mode|theme/.test(text)) {
    site.background = '#f1f0ec';
    done.push('made the background a little darker');
  }
  if (/\bserif\b/.test(text) && !/sans/.test(text)) { site.font = 'serif'; done.push('switched to a serif font'); }
  if (/\bsans\b|modern font/.test(text)) { site.font = 'sans'; done.push('switched to a clean sans font'); }

  const rename = message.match(/(?:call it|rename (?:it|the site) to|change the name to|name it)\s+["“]?([^"”.\n]{2,40})/i);
  if (rename) { site.name = rename[1].trim(); done.push(`renamed the site to ${site.name}`); }

  const add = message.match(/add (?:a|an)?\s*["“]?([A-Za-z][A-Za-z ]{1,28}?)["”]?\s+page/i);
  if (add) {
    const name = add[1].trim().replace(/\b\w/g, (c) => c.toUpperCase());
    if (!site.pages.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      site.pages.push({ name, path: pathFor(name, site.pages.length), about: `All about ${name.toLowerCase()}.` });
      done.push(`added a ${name} page`);
    }
  }

  if (!done.length) {
    return { files, changed: [], reply: 'The practice builder can only change colours, fonts and the name, and add pages. The full AI builder does everything else; it’s switched on for the final test.' };
  }
  const reply = `Done: I ${done.join(', ')}.`;
  return { files: { ...files, 'src/site.js': siteFiles(site)['src/site.js'] }, reply, changed: ['src/site.js'] };
}

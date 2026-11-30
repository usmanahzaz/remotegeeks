/**
 * Demo repositories used while no GitHub App is configured (DEPLOYMENT_PROVIDER=mock).
 * The files are real enough for the real framework detection to run on them, and `behaviour`
 * tells the mock engine how the app behaves when deployed, so failures (and their fixes) can be demoed.
 */

export type MockRepo = {
  fullName: string;
  description: string;
  private: boolean;
  defaultBranch: string;
  branches: string[];
  commits: { sha: string; message: string; author: string }[];
  files: Record<string, string>;
  behaviour: {
    /** Port the app really listens on. If the configured port differs, the health check fails. */
    listensOn: number;
    /** Variables the app crashes without at runtime. */
    requiredEnv?: { key: string; error: string }[];
    /** Build always fails with this output (fixed by a commit, not by settings). */
    buildError?: { log: string; summary: string; hint: string };
  };
};

const pkg = (o: object) => JSON.stringify(o, null, 2);

export const MOCK_REPOS: MockRepo[] = [
  {
    fullName: 'kitefield/store',
    description: 'Online store built with Next.js',
    private: true,
    defaultBranch: 'main',
    branches: ['main', 'develop'],
    commits: [
      { sha: 'a41f9c2', message: 'Add checkout page', author: 'sam' },
      { sha: '7d03e11', message: 'Product grid: lazy-load images', author: 'sam' },
      { sha: 'c9b2a40', message: 'Initial commit', author: 'sam' },
    ],
    files: {
      'package.json': pkg({ name: 'store', private: true, scripts: { dev: 'next dev', build: 'next build', start: 'next start' }, dependencies: { next: '15.4.2', react: '19.2.0', 'react-dom': '19.2.0' }, engines: { node: '>=20' } }),
      'package-lock.json': '{}',
      'next.config.mjs': 'export default {};',
      '.env.example': 'NEXT_PUBLIC_SITE_NAME=Kitefield Store\nSTRIPE_SECRET_KEY=\n',
      'app/page.tsx': 'export default function Page() { return <h1>Kitefield</h1>; }',
    },
    behaviour: { listensOn: 3000 },
  },
  {
    fullName: 'kitefield/express-api',
    description: 'REST API on Express',
    private: true,
    defaultBranch: 'main',
    branches: ['main'],
    commits: [
      { sha: '3e8812b', message: 'Add /health route', author: 'lee' },
      { sha: '19ac0f7', message: 'Orders endpoint', author: 'lee' },
    ],
    files: {
      'package.json': pkg({ name: 'express-api', main: 'server.js', scripts: { start: 'node server.js' }, dependencies: { express: '^4.21.0', pg: '^8.12.0' } }),
      'pnpm-lock.yaml': 'lockfileVersion: 9.0',
      'server.js': "const express = require('express');\nconst app = express();\napp.get('/health', (_, res) => res.send('ok'));\nconst port = process.env.PORT || 8080;\napp.listen(port);\n",
      '.env.example': 'DATABASE_URL=\nJWT_SECRET=\n',
      '.nvmrc': '20',
    },
    behaviour: { listensOn: 8080, requiredEnv: [{ key: 'DATABASE_URL', error: 'Error: DATABASE_URL is not set. Cannot connect to the database.' }] },
  },
  {
    fullName: 'kitefield/flask-dashboard',
    description: 'Internal dashboard (Flask)',
    private: true,
    defaultBranch: 'main',
    branches: ['main', 'staging'],
    commits: [{ sha: 'f00d1e5', message: 'Charts for weekly sales', author: 'ria' }],
    files: {
      'requirements.txt': 'flask==3.0.3\ngunicorn==22.0.0\n',
      'Procfile': 'web: python app.py\n',
      'app.py': "from flask import Flask\napp = Flask(__name__)\n\n@app.route('/')\ndef home():\n    return 'Dashboard'\n\nif __name__ == '__main__':\n    app.run(host='0.0.0.0', port=5001)\n",
      'runtime.txt': 'python-3.12.4',
    },
    behaviour: { listensOn: 5001 },
  },
  {
    fullName: 'kitefield/marketing-site',
    description: 'Marketing site (Vite + React)',
    private: false,
    defaultBranch: 'main',
    branches: ['main'],
    commits: [{ sha: '5bb0e2c', message: 'New pricing section', author: 'max' }],
    files: {
      'package.json': pkg({ name: 'marketing-site', private: true, scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' }, dependencies: { react: '19.2.0', 'react-dom': '19.2.0' }, devDependencies: { vite: '^6.0.0', '@vitejs/plugin-react': '^4.3.0' } }),
      'yarn.lock': '# yarn lockfile v1',
      'vite.config.ts': "import react from '@vitejs/plugin-react';\nexport default { plugins: [react()] };",
      'index.html': '<div id="root"></div>',
    },
    behaviour: { listensOn: 80 },
  },
  {
    fullName: 'kitefield/laravel-shop',
    description: 'Shop backend (Laravel)',
    private: true,
    defaultBranch: 'main',
    branches: ['main'],
    commits: [{ sha: '0a7c3d9', message: 'Coupons', author: 'jo' }],
    files: {
      'composer.json': pkg({ name: 'kitefield/laravel-shop', require: { php: '^8.3', 'laravel/framework': '^11.0' } }),
      'composer.lock': '{}',
      'artisan': '#!/usr/bin/env php',
      '.env.example': 'APP_NAME=Shop\nAPP_ENV=production\nAPP_KEY=\nDB_CONNECTION=mysql\n',
    },
    behaviour: { listensOn: 80, requiredEnv: [{ key: 'APP_KEY', error: 'RuntimeException: No application encryption key has been specified.' }] },
  },
  {
    fullName: 'kitefield/payments',
    description: 'Next.js app with a missing package',
    private: true,
    defaultBranch: 'main',
    branches: ['main'],
    commits: [{ sha: 'dead0b1', message: 'Add payments', author: 'sam' }],
    files: {
      'package.json': pkg({ name: 'payments', scripts: { build: 'next build', start: 'next start' }, dependencies: { next: '15.4.2', react: '19.2.0', 'react-dom': '19.2.0' } }),
      'package-lock.json': '{}',
      'app/pay/page.tsx': "import Stripe from 'stripe';",
    },
    behaviour: {
      listensOn: 3000,
      buildError: {
        log: "Module not found: Can't resolve 'stripe' in '/app/app/pay'",
        summary: 'Build failed: the package “stripe” is not installed.',
        hint: 'Add it with `npm install stripe` and commit the updated package.json and package-lock.json, then push again.',
      },
    },
  },
  {
    fullName: 'kitefield/worker',
    description: 'Background worker with a Dockerfile',
    private: true,
    defaultBranch: 'main',
    branches: ['main'],
    commits: [{ sha: '8c1d4aa', message: 'Retry failed jobs', author: 'lee' }],
    files: {
      'Dockerfile': 'FROM node:20-alpine\nWORKDIR /app\nCOPY . .\nRUN npm ci\nEXPOSE 9000\nCMD ["node", "worker.js"]\n',
      'package.json': pkg({ name: 'worker', scripts: { start: 'node worker.js' } }),
      'package-lock.json': '{}',
    },
    behaviour: { listensOn: 9000 },
  },
];

export const findMockRepo = (fullName: string) => MOCK_REPOS.find((r) => r.fullName === fullName) ?? null;

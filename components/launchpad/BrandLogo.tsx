import {
  siNextdotjs, siReact, siNodedotjs, siExpress, siVuedotjs, siNuxt, siPhp, siLaravel, siPython, siDjango, siFlask,
  siDocker, siHtml5, siVite, siSvelte, siAstro, siFastapi, siGo, siRubyonrails, siBun, siPostgresql, siMysql, siRedis,
  siGithub, siClaude, siCursor, siGooglecloud, siWordpress, siN8n, siUptimekuma,
  type SimpleIcon,
} from 'simple-icons';

/**
 * Official brand marks from Simple Icons (CC0), looked up by the name shown on the page.
 * Brands that don't allow their logo in Simple Icons (e.g. AWS, Microsoft Azure) have none here;
 * callers fall back to a text badge or a file in /public/brand/.
 */
const BY_NAME: Record<string, SimpleIcon> = {
  'next.js': siNextdotjs, react: siReact, 'node.js': siNodedotjs, express: siExpress, vue: siVuedotjs, nuxt: siNuxt,
  php: siPhp, laravel: siLaravel, python: siPython, django: siDjango, flask: siFlask, docker: siDocker,
  'static sites': siHtml5, vite: siVite, svelte: siSvelte, sveltekit: siSvelte, astro: siAstro, fastapi: siFastapi, go: siGo,
  'ruby on rails': siRubyonrails, bun: siBun, postgresql: siPostgresql, mysql: siMysql, redis: siRedis,
  wordpress: siWordpress, n8n: siN8n, uptimekuma: siUptimekuma, html5: siHtml5,
  github: siGithub, 'claude code': siClaude, claude: siClaude, cursor: siCursor, google_cloud: siGooglecloud, 'google cloud': siGooglecloud,
};

export const hasBrandLogo = (name: string) => !!BY_NAME[name.toLowerCase()];

/** Dark marks (black/near-black) follow the text colour so they stay visible in every theme. */
const isDark = (hex: string) => {
  const n = parseInt(hex, 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 60;
};

export function BrandLogo({ name, size = 24, mono = false, className }: { name: string; size?: number; mono?: boolean; className?: string }) {
  const icon = BY_NAME[name.toLowerCase()];
  if (!icon) return null;
  const fill = mono || isDark(icon.hex) ? 'currentColor' : `#${icon.hex}`;
  return (
    <svg role="img" aria-label={icon.title} viewBox="0 0 24 24" width={size} height={size} className={className} fill={fill}>
      <path d={icon.path} />
    </svg>
  );
}

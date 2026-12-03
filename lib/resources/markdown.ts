/**
 * Markdown for Resources articles: a small, dependency-free renderer for the subset the articles use
 * (## and ### headings, paragraphs, lists, tables, fenced code with highlighting, callouts, images, links).
 *
 * Output is an HTML string. Every piece of text is escaped first, and only tags made here are emitted, so the
 * article body can't inject markup. "@" is written as &#64; so Cloudflare's email obfuscation leaves the page alone
 * (it rewrote addresses in the HTML and broke React hydration).
 */

export type TocItem = { id: string; label: string };
export type FaqItem = { question: string; answer: string };
export type Rendered = { html: string; toc: TocItem[]; faq: FaqItem[]; words: number };

/* ---------------- Front matter ---------------- */

/** `key: value` lines between `---` fences; `[a, b]` is a list. Returns the fields and the body after them. */
export function parseFrontMatter(src: string): { data: Record<string, string | string[]>; body: string } {
  const text = src.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  if (!m) return { data: {}, body: text };
  const data: Record<string, string | string[]> = {};
  for (const line of m[1].split('\n')) {
    const at = line.indexOf(':');
    if (at < 1 || line.trimStart().startsWith('#')) continue;
    const key = line.slice(0, at).trim();
    let value = line.slice(at + 1).trim();
    if (/^\[.*\]$/.test(value)) {
      data[key] = value.slice(1, -1).split(',').map((v) => unquote(v.trim())).filter(Boolean);
      continue;
    }
    value = value.replace(/\s+#.*$/, ''); // trailing comment
    data[key] = unquote(value);
  }
  return { data, body: text.slice(m[0].length) };
}

const unquote = (v: string) => (/^(["']).*\1$/.test(v) ? v.slice(1, -1) : v);

/* ---------------- Helpers ---------------- */

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/@/g, '&#64;');

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[`*_]/g, '')
    .replace(/&[a-z]+;/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80) || 'section';

/** Strip inline Markdown to plain text (TOC labels, FAQ answers, word counts). */
export const plain = (s: string) =>
  s
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

function safeHref(href: string) {
  const h = href.trim();
  if (/^(https?:\/\/|\/(?!\/)|#|mailto:)/i.test(h)) return h;
  return '#';
}

/** Inline Markdown → HTML: code spans, links, bold, italic. */
export function inline(src: string): string {
  const codes: string[] = [];
  let s = src.replace(/`([^`]+)`/g, (_, c: string) => {
    codes.push(`<code>${esc(c)}</code>`);
    return `\u0000${codes.length - 1}\u0000`;
  });
  const links: string[] = [];
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, href: string) => {
    const url = safeHref(href);
    const external = /^https?:\/\//i.test(url);
    links.push(`<a href="${esc(url)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${emphasis(esc(label))}</a>`);
    return `\u0001${links.length - 1}\u0001`;
  });
  s = emphasis(esc(s));
  s = s.replace(/\u0001(\d+)\u0001/g, (_, i) => links[Number(i)]);
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[Number(i)]);
}

const emphasis = (s: string) =>
  s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');

/* ---------------- Code highlighting ---------------- */

type Rule = [cls: string, re: RegExp];
const STR: Rule = ['s', /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/];
const NUM: Rule = ['n', /\b\d+(?:\.\d+)?\b/];
const HASH: Rule = ['c', /#.*/];
const SLASH: Rule = ['c', /\/\/.*|\/\*[\s\S]*?\*\//];
const kw = (words: string) => ['k', new RegExp(`\\b(?:${words.trim().split(/\s+/).join('|')})\\b`)] as Rule;

const JS_KW = 'const let var function return if else for while do switch case break continue new class extends import export from default async await try catch finally throw typeof instanceof in of this null undefined true false type interface';
const LANGS: Record<string, Rule[]> = {
  js: [SLASH, ['s', /`(?:[^`\\]|\\.)*`/], STR, kw(JS_KW), NUM],
  python: [HASH, ['s', /"""[\s\S]*?"""|'''[\s\S]*?'''/], STR, kw('def class return if elif else for while in not and or import from as with try except finally raise async await yield lambda None True False pass is global'), ['f', /@[\w.]+/], NUM],
  php: [SLASH, HASH, STR, ['v', /\$\w+/], kw('function return if else elseif foreach for while as new class public private protected static use namespace echo null true false array fn match'), NUM],
  bash: [HASH, STR, ['v', /\$\{?\w+\}?/], ['f', /(?<=\s)--?[\w-]+/], kw('sudo cd export if then fi else for do done echo source exec')],
  yaml: [HASH, ['k', /^[\s-]*[\w.\-/]+(?=:(?:\s|$))/m], STR, kw('true false null yes no on off'), NUM],
  json: [['k', /"(?:[^"\\]|\\.)*"(?=\s*:)/], STR, kw('true false null'), NUM],
  toml: [HASH, ['k', /^\s*\[[^\]]+\]|^\s*[\w.-]+(?=\s*=)/m], STR, kw('true false'), NUM],
  dockerfile: [HASH, ['k', /^\s*(?:FROM|RUN|CMD|COPY|ADD|WORKDIR|ENV|ARG|EXPOSE|ENTRYPOINT|USER|LABEL|VOLUME|HEALTHCHECK|SHELL|STOPSIGNAL|ONBUILD)\b/im], ['k', /\bAS\b/], STR, ['v', /\$\{?\w+\}?/]],
  nginx: [HASH, STR, ['k', /^\s*[a-z_]+(?=\s)/m], ['v', /\$\w+/], NUM],
  sql: [['c', /--.*/], STR, ['k', /\b(?:SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|INDEX|ON|PRIMARY|KEY|REFERENCES|NOT|NULL|DEFAULT|ALTER|ADD|DROP|JOIN|LEFT|INNER|GROUP|BY|ORDER|LIMIT|AND|OR|AS|GRANT|EXTENSION|IF|EXISTS|UNIQUE|BEGIN|COMMIT|RETURNING|USING)\b/i], NUM],
  ini: [['c', /[#;].*/], ['k', /^\s*\[[^\]]+\]|^\s*[\w.-]+(?=\s*=)/m], STR],
  dns: [['c', /;.*/], ['k', /\b(?:IN|A|AAAA|CNAME|MX|TXT|NS|SOA|CAA|SRV|PTR)\b/], STR, NUM],
  html: [['c', /<!--[\s\S]*?-->/], ['k', /<\/?[\w-]+|\/?>/], ['f', /\b[\w-]+(?==)/], STR],
};
const ALIAS: Record<string, string> = { javascript: 'js', ts: 'js', typescript: 'js', tsx: 'js', jsx: 'js', py: 'python', sh: 'bash', shell: 'bash', zsh: 'bash', console: 'bash', yml: 'yaml', docker: 'dockerfile', env: 'ini', conf: 'nginx', xml: 'html', zone: 'dns' };
const LABELS: Record<string, string> = { js: 'JavaScript', ts: 'TypeScript', typescript: 'TypeScript', python: 'Python', php: 'PHP', bash: 'Terminal', yaml: 'YAML', json: 'JSON', toml: 'TOML', dockerfile: 'Dockerfile', nginx: 'nginx', sql: 'SQL', ini: 'Config', env: '.env', dns: 'DNS', html: 'HTML', text: 'Text' };

export function highlight(code: string, lang: string): string {
  const rules = LANGS[ALIAS[lang] ?? lang];
  if (!rules) return esc(code);
  const re = new RegExp(rules.map(([, r]) => `(${r.source})`).join('|'), 'gm');
  let out = '';
  let last = 0;
  for (const m of code.matchAll(re)) {
    if (!m[0]) continue;
    const at = m.index ?? 0;
    const group = m.slice(1).findIndex((g) => g !== undefined);
    out += esc(code.slice(last, at)) + `<span class="tok-${rules[group][0]}">${esc(m[0])}</span>`;
    last = at + m[0].length;
  }
  return out + esc(code.slice(last));
}

/* ---------------- Blocks ---------------- */

const CALLOUTS: Record<string, string> = { TIP: 'Tip', NOTE: 'Note', WARNING: 'Warning', IMPORTANT: 'Important' };

/** Markdown → HTML plus the table of contents (## headings), FAQ entries and a word count. */
export function renderMarkdown(md: string): Rendered {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const html: string[] = [];
  const toc: TocItem[] = [];
  const faq: FaqItem[] = [];
  const ids = new Set<string>();
  const uniqueId = (text: string) => {
    const base = slugify(plain(text));
    let id = base;
    for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
    ids.add(id);
    return id;
  };
  let inFaq = false;
  let question: FaqItem | null = null;
  const addAnswer = (text: string) => {
    if (inFaq && question) question.answer = `${question.answer} ${plain(text)}`.trim();
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Fenced code
    const fence = /^```\s*([\w+#.-]*)\s*$/.exec(line);
    if (fence) {
      const lang = fence[1].toLowerCase() || 'text';
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) body.push(lines[i++]);
      i++;
      const code = body.join('\n');
      const label = LABELS[lang] ?? LABELS[ALIAS[lang] ?? ''] ?? lang;
      html.push(
        `<div class="code-block"><div class="code-head"><span>${esc(label)}</span><button type="button" class="code-copy" data-copy aria-label="Copy code">Copy</button></div><pre tabindex="0"><code class="language-${esc(lang)}">${highlight(code, lang)}</code></pre></div>`,
      );
      continue;
    }

    // Headings
    const head = /^(#{2,4})\s+(.+?)\s*#*\s*$/.exec(line);
    if (head) {
      const level = head[1].length;
      const text = head[2];
      const id = uniqueId(text);
      if (level === 2) {
        toc.push({ id, label: plain(text) });
        inFaq = /frequently asked|^faqs?$/i.test(plain(text));
        question = null;
      } else if (level === 3 && inFaq) {
        question = { question: plain(text), answer: '' };
        faq.push(question);
      }
      html.push(`<h${level} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${inline(text)}</h${level}>`);
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      html.push('<hr />');
      i++;
      continue;
    }

    // Image on its own line: ![alt](src "caption")
    const img = /^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)\s*$/.exec(line);
    if (img) {
      const [, alt, src, caption] = img;
      const svg = /\.svg$/i.test(src);
      html.push(
        `<figure class="figure${svg ? ' figure--diagram' : ''}"><img src="${esc(safeHref(src))}" alt="${esc(alt)}" loading="lazy" decoding="async"${svg ? ' width="1200" height="600"' : ''} />${caption ? `<figcaption>${inline(caption)}</figcaption>` : ''}</figure>`,
      );
      i++;
      continue;
    }

    // Blockquote / callout
    if (/^>/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^>/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ''));
      const kind = /^\[!(\w+)\]\s*$/.exec(quote[0] ?? '');
      const content = kind ? quote.slice(1) : quote;
      const paras = content.join('\n').split(/\n\s*\n/).map((p) => p.replace(/\n/g, ' ').trim()).filter(Boolean);
      paras.forEach(addAnswer);
      if (kind) {
        const type = kind[1].toUpperCase();
        html.push(`<aside class="callout callout--${esc(type.toLowerCase())}"><strong class="callout-label">${esc(CALLOUTS[type] ?? type)}</strong>${paras.map((p) => `<p>${inline(p)}</p>`).join('')}</aside>`);
      } else {
        html.push(`<blockquote>${paras.map((p) => `<p>${inline(p)}</p>`).join('')}</blockquote>`);
      }
      continue;
    }

    // Table
    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const cells = (row: string) => row.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
      const header = cells(line);
      const align = cells(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'right' : ''));
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(cells(lines[i++]));
      const td = (tag: string, c: string, k: number) => `<${tag}${align[k] ? ` style="text-align:${align[k]}"` : ''}${tag === 'th' ? ' scope="col"' : ''}>${inline(c)}</${tag}>`;
      html.push(
        `<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(plain(header.join(', ')))}"><table><thead><tr>${header.map((c, k) => td('th', c, k)).join('')}</tr></thead><tbody>${rows
          .map((r) => `<tr>${header.map((_, k) => td('td', r[k] ?? '', k)).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      );
      rows.forEach((r) => addAnswer(r.join(', ')));
      continue;
    }

    // Lists
    const listItem = /^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/;
    const first = listItem.exec(line);
    if (first) {
      const ordered = !!first[2];
      const items: string[] = [];
      while (i < lines.length) {
        const m = listItem.exec(lines[i]);
        if (m && !!m[2] === ordered) {
          items.push(m[3]);
          i++;
        } else if (lines[i].trim() && /^\s{2,}\S/.test(lines[i]) && items.length) {
          items[items.length - 1] += ` ${lines[i].trim()}`; // wrapped continuation line
          i++;
        } else if (!lines[i].trim() && listItem.exec(lines[i + 1] ?? '') && !!listItem.exec(lines[i + 1])?.[2] === ordered) {
          i++; // loose list: blank line between items
        } else break;
      }
      items.forEach(addAnswer);
      const start = ordered && first[2] !== '1' ? ` start="${Number(first[2])}"` : '';
      html.push(`<${ordered ? 'ol' : 'ul'}${start}>${items.map((t) => `<li>${inline(t)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }

    // Blank
    if (!line.trim()) {
      i++;
      continue;
    }

    // Paragraph: until a blank line or another block starts
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(```|#{2,4}\s|>|\s*\||!\[)/.test(lines[i]) &&
      !(para.length && listItem.test(lines[i]))
    ) {
      para.push(lines[i++].trim());
    }
    const text = para.join(' ');
    addAnswer(text);
    html.push(`<p>${inline(text)}</p>`);
  }

  const words = plain(md.replace(/```[\s\S]*?```/g, ' ')).split(/\s+/).filter((w) => /\w/.test(w)).length;
  return { html: html.join('\n'), toc, faq, words };
}

/** Minutes to read: prose at about 220 words a minute, never less than one. */
export const readingMinutes = (md: string) => Math.max(1, Math.round(renderMarkdown(md).words / 220));

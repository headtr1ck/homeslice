// Markdown for the house book's notes and steps: the parts a note needs (paragraphs, line
// breaks, bold, italic, code, headings, lists, links and pictures), drawn with lit
// templates, which escape every text: a note can't put HTML or scripts on the page.
// Pictures come only from Home Assistant itself (its www folder, /local/…): the house book
// stays local, and a picture on another site is shown as a link instead of loaded.
import { html, nothing, type TemplateResult } from "lit";
import { PHOTO, photoUrl } from "../model/info";

export type Inline =
  | { t: "text"; v: string }
  | { t: "b" | "i"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "a"; href: string; c: Inline[] }
  | { t: "img"; src: string; alt: string }
  | { t: "br" };

export type Block =
  | { t: "p"; c: Inline[] }
  | { t: "h"; level: 1 | 2 | 3; c: Inline[] }
  | { t: "ul" | "ol"; items: Inline[][] }
  | { t: "img"; src: string; alt: string };

/** Where links may go: the web, mail and phone numbers. */
const LINK = /^(https?:\/\/|mailto:|tel:)\S+$/i;
/** Pictures Home Assistant serves itself (its www folder), without a way out of it. */
const LOCAL_IMAGE = /^\/local\/(?!.*\.\.)[^\s?#]+\.(jpe?g|png|webp|gif|svg)$/i;

/** Whether a picture may be shown: only from Home Assistant itself. */
export const localImage = (src: string) => LOCAL_IMAGE.test(src);

/** A picture's address on Home Assistant: one from its www folder as it is, an uploaded photo by its file name; null for anything else. */
export function imageUrl(src: string): string | null {
  if (LOCAL_IMAGE.test(src)) return src;
  return PHOTO.test(src) ? photoUrl(src) : null;
}

// one pattern for every inline mark, earliest match first; bare web addresses become links
const INLINE = /!\[([^\]]*)\]\(([^()\s]+)\)|\[([^\]]+)\]\(([^()\s]+)\)|\*\*(.+?)\*\*|__(.+?)__|\*(?!\s)(.+?)\*|(?<![\w])_(?!\s)(.+?)_(?![\w])|`([^`]+)`|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  const push = (v: string) => v && out.push({ t: "text", v });
  for (const m of text.matchAll(INLINE)) {
    push(text.slice(at, m.index));
    at = m.index + m[0].length;
    const [, alt, src, label, href, bold1, bold2, it1, it2, code, bare] = m;
    if (src !== undefined) out.push({ t: "img", src, alt });
    else if (href !== undefined) out.push(LINK.test(href) ? { t: "a", href, c: parseInline(label) } : { t: "text", v: m[0] });
    else if (bold1 !== undefined || bold2 !== undefined) out.push({ t: "b", c: parseInline(bold1 ?? bold2) });
    else if (it1 !== undefined || it2 !== undefined) out.push({ t: "i", c: parseInline(it1 ?? it2) });
    else if (code !== undefined) out.push({ t: "code", v: code });
    else if (bare !== undefined) out.push({ t: "a", href: bare, c: [{ t: "text", v: bare }] });
  }
  push(text.slice(at));
  return out;
}

/** A note as blocks: lines next to each other are one paragraph (with their line breaks). */
export function parseMarkdown(md: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  // (in a box: the helpers below change it)
  const open: { list: { t: "ul" | "ol"; items: Inline[][] } | null } = { list: null };
  const endPara = () => {
    if (para.length) blocks.push({ t: "p", c: para.flatMap((l, i) => (i ? [{ t: "br" } as Inline, ...parseInline(l)] : parseInline(l))) });
    para = [];
  };
  const endList = () => {
    if (open.list) blocks.push(open.list);
    open.list = null;
  };
  for (const raw of md.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    const bullet = /^[-*+]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const picture = /^!\[([^\]]*)\]\(([^()\s]+)\)$/.exec(line);
    if (!line) {
      endPara();
      endList();
    } else if (bullet || numbered) {
      endPara();
      const t = bullet ? "ul" : "ol";
      if (open.list?.t !== t) endList();
      open.list ??= { t, items: [] };
      open.list.items.push(parseInline((bullet ?? numbered)![1]));
    } else if (heading) {
      endPara();
      endList();
      blocks.push({ t: "h", level: heading[1].length as 1 | 2 | 3, c: parseInline(heading[2]) });
    } else if (picture) {
      // a picture on a line of its own: shown large, as a figure
      endPara();
      endList();
      blocks.push({ t: "img", alt: picture[1], src: picture[2] });
    } else {
      endList();
      para.push(line);
    }
  }
  endPara();
  endList();
  return blocks;
}

/** A note without its marks, for a tooltip: "**Main** valve" → "Main valve". */
export function plainText(md: string): string {
  const flat = (c: Inline[]): string =>
    c.map((n) => (n.t === "text" || n.t === "code" ? n.v : n.t === "br" ? " " : n.t === "img" ? n.alt : flat(n.c))).join("");
  return parseMarkdown(md)
    .map((b) => ("items" in b ? b.items.map(flat).join(", ") : "alt" in b ? b.alt : flat(b.c)))
    .filter(Boolean)
    .join(" ");
}

/** A picture: shown if it comes from Home Assistant (www folder, uploaded photo), else a link to it (web) or its name. */
function picture(src: string, alt: string, figure: boolean): TemplateResult {
  const url = imageUrl(src);
  if (url)
    return figure
      ? html`<figure><a href=${url} target="_blank" rel="noopener"><img src=${url} alt=${alt} loading="lazy" /></a>${alt ? html`<figcaption>${alt}</figcaption>` : nothing}</figure>`
      : html`<img class="inline" src=${url} alt=${alt} loading="lazy" />`;
  return /^https?:\/\//i.test(src) ? html`<a href=${src} target="_blank" rel="noopener noreferrer">${alt || src}</a>` : html`${alt}`;
}

function inline(nodes: Inline[]): TemplateResult[] {
  return nodes.map((n) => {
    switch (n.t) {
      case "text":
        return html`${n.v}`;
      case "br":
        return html`<br />`;
      case "b":
        return html`<strong>${inline(n.c)}</strong>`;
      case "i":
        return html`<em>${inline(n.c)}</em>`;
      case "code":
        return html`<code>${n.v}</code>`;
      case "a":
        return html`<a href=${n.href} target="_blank" rel="noopener noreferrer">${inline(n.c)}</a>`;
      case "img":
        return picture(n.src, n.alt, false);
    }
  });
}

/** A note drawn: inside an element with the `markdown` class (see markdownStyles). */
export function renderMarkdown(md: string): TemplateResult {
  return html`<div class="markdown">
    ${parseMarkdown(md).map((b) => {
      switch (b.t) {
        case "p":
          return html`<p>${inline(b.c)}</p>`;
        case "h":
          return b.level === 1 ? html`<h3>${inline(b.c)}</h3>` : b.level === 2 ? html`<h4>${inline(b.c)}</h4>` : html`<h5>${inline(b.c)}</h5>`;
        case "ul":
          return html`<ul>${b.items.map((i) => html`<li>${inline(i)}</li>`)}</ul>`;
        case "ol":
          return html`<ol>${b.items.map((i) => html`<li>${inline(i)}</li>`)}</ol>`;
        case "img":
          return picture(b.src, b.alt, true);
      }
    })}
  </div>`;
}

/** The look of a drawn note, for the card's and the editor's styles. */
export const markdownCss = `
  .markdown { line-height: 1.45; overflow-wrap: anywhere; }
  .markdown > :first-child { margin-top: 0; }
  .markdown > :last-child { margin-bottom: 0; }
  .markdown p, .markdown ul, .markdown ol { margin: 0 0 8px; }
  .markdown ul, .markdown ol { padding-inline-start: 20px; }
  .markdown h3, .markdown h4, .markdown h5 { margin: 10px 0 4px; }
  .markdown code { font-family: var(--code-font-family, monospace); font-size: 0.92em; padding: 1px 4px; border-radius: 4px; background: rgba(127, 127, 127, 0.18); }
  .markdown a { color: var(--primary-color, #03a9f4); }
  .markdown figure { margin: 8px 0; }
  .markdown figure img { display: block; max-width: 100%; max-height: 320px; border-radius: 8px; }
  .markdown figcaption { font-size: 12px; color: var(--secondary-text-color, #9b9b9b); margin-top: 4px; }
  .markdown img.inline { height: 1.4em; vertical-align: middle; border-radius: 3px; }
`;

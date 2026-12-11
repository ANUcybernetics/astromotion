// Extract the readable text of a deck as plain markdown --- the thing you
// print out and mark up with a pen, with none of the visual layer.
//
// This runs entirely on the mdast source tree: parse the `.deck.mdx`, splice
// in `@include` partials, throw away everything that only exists to be
// *looked at* (images, backgrounds, QR codes, components, layout directives),
// and serialise what's left back to markdown. No Astro, no build, no browser.
//
// Plain JavaScript, typed by deck-text.d.mts, because astromotion-text runs it
// from node_modules, where Node will not strip types (see AGENTS.md).

import { readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import remarkGfm from "remark-gfm";
import remarkStringify from "remark-stringify";
import { unified } from "unified";
import { parse as parseYaml } from "yaml";
import { deckParser as parser, spliceIncludes } from "./deck-includes.mjs";
import {
  isCommentFence,
  isLegacyNotesDirective,
  isMultilineMdxComment,
  isNotesFence,
  parseAnimateDirectiveMdx,
  parseClassDirectiveMdx,
  parseIdDirectiveMdx,
  parseIfDirectiveMdx,
  parseMdxFlowExpression,
} from "./parse-helpers.mjs";

// `rule: "-"` keeps the slide separators looking like the ones in the source.
// Everything MDX is removed before this runs, so an unhandled node type here
// is a serialiser error rather than silent data loss --- which is what we
// want.
const serialiser = unified().use(remarkGfm).use(remarkStringify, {
  bullet: "-",
  emphasis: "_",
  fences: true,
  listItemIndent: "one",
  rule: "-",
  ruleRepetition: 3,
  ruleSpaces: false,
  strong: "*",
});

function isFrontmatter(node) {
  return node.type === "yaml" || node.type === "toml";
}

/* ---------- text extraction ---------- */

function text(value) {
  return { type: "text", value };
}

function paragraph(value) {
  return { type: "paragraph", children: [text(value)] };
}

// Placeholders are wrapped in parentheses rather than square brackets because
// remark-stringify escapes a leading `[` (it could otherwise start a link
// label) and `\(image: …\)` on the page is exactly the sort of noise this
// export exists to remove.
function placeholder(label, detail) {
  return `(${detail ? `${label}: ${detail}` : label})`;
}

// The alt text carries astromotion's image syntax: `qr` for a QR code,
// `bg`-prefixed for backgrounds and split layouts. Everything else is a
// content image, where the alt is the only text worth keeping --- falling
// back to the filename when there isn't one, so the marker still says which
// image it was.
function imagePlaceholder(node, options) {
  const alt = (node.alt ?? "").trim();
  const file = basename(node.url ?? "");
  // A QR code's whole content is its URL, so that one keeps the address ---
  // as a link node, which serialises to the bare `<https://…>` autolink form
  // instead of the backslash-escaped `https\://` a text node would produce.
  if (alt === "qr") {
    return [text("(qr: "), { type: "link", url: node.url, children: [text(node.url)] }, text(")")];
  }
  if (alt === "bg" || alt.startsWith("bg ")) {
    return options.placeholders === "content" ? [] : [text(placeholder("background image", file))];
  }
  return [text(placeholder("image", alt || file))];
}

// Speaker-notes bodies are HTML. Tags that end a block become a space so the
// words either side don't run together; inline tags (`<em>`, `<code>`) become
// nothing, so the punctuation after them stays put.
function stripTags(html) {
  return html
    .replace(/<(br|\/p|\/div|\/li|\/ul|\/ol|\/h[1-6])\b[^>]*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// remark-stringify never re-wraps, so text it emits is as long as the string
// it was handed. Deck prose keeps the source's own wrapping; reflowed asides
// need wrapping here or they print as one very long line.
function wrap(value, width) {
  const lines = [];
  let line = "";
  for (const word of value.split(" ")) {
    if (line === "") line = word;
    else if (line.length + 1 + word.length <= width) line += " " + word;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line !== "") lines.push(line);
  return lines.join("\n");
}

// A fenced `notes`/`comment` body is markdown, so it parses into real nodes ---
// a list in the source stays a list here --- and keeps the source's own
// wrapping, the same as slide prose.
function fenceAside(label, markdown) {
  const children = parser.parse(markdown).children;
  const first = children[0];
  if (first?.type === "paragraph") {
    first.children = [{ type: "strong", children: [text(label)] }, text(" "), ...first.children];
    return { type: "blockquote", children };
  }
  return {
    type: "blockquote",
    children: [
      { type: "paragraph", children: [{ type: "strong", children: [text(label)] }] },
      ...children,
    ],
  };
}

// A single-line `{/* … *​/}` comment is one long line of prose, so this
// one reflows: remark-stringify never re-wraps, and an unwrapped comment prints
// as a single very long line.
function aside(label, body) {
  // Comments are indented to sit inside `{/* … */}` in the source, and that
  // indentation survives into the node value; a line starting with a space
  // serialises as `&#x20;`. Reflow each paragraph instead.
  const lines = body
    .split(/\n{2,}/)
    .map((para) => wrap(para.replace(/\s+/g, " ").trim(), 76))
    .filter(Boolean);
  const children = lines.map((line, i) =>
    i === 0
      ? {
          type: "paragraph",
          children: [{ type: "strong", children: [text(label)] }, text(" " + line)],
        }
      : paragraph(line),
  );
  return { type: "blockquote", children: children.length > 0 ? children : [paragraph(label)] };
}

// Directives that only steer presentation (`_class`, `_id`, `_if`,
// `_animate`) leave nothing behind. A free-form single-line comment becomes an
// aside when asked for. An unrecognised directive --- a consumer's own, e.g.
// `{/* embed: topics/foo */}` --- is left visible as a comment rather than
// silently dropped, so the export never quietly omits content. The two shapes
// that no longer parse fail loudly, with the same message the build gives.
function convertExpression(node, options) {
  const body = parseMdxFlowExpression(node.value);
  if (body === null) return null;
  if (isLegacyNotesDirective(node.value)) throw new Error(legacyNotesError(node));
  if (isMultilineMdxComment(node.value)) throw new Error(multilineCommentError(node));
  if (
    parseClassDirectiveMdx(node.value) !== null ||
    parseIdDirectiveMdx(node.value) !== null ||
    parseIfDirectiveMdx(node.value) !== null ||
    parseAnimateDirectiveMdx(node.value) !== null
  ) {
    return null;
  }
  return options.comments ? aside("comment:", body) : null;
}

// Returns the node's replacement: `null` to drop it, an array to splice its
// surviving children into the parent in its place.
function convert(node, options) {
  if (isFrontmatter(node) || node.type === "mdxjsEsm") return null;

  if (node.type === "mdxFlowExpression" || node.type === "mdxTextExpression") {
    return convertExpression(node, options);
  }

  // A component with no text of its own (`<CourseTimeline />`) is a widget:
  // mark its place. One that wraps content keeps the content and loses the
  // wrapper.
  if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
    const children = convertChildren(node.children ?? [], options);
    if (children.length > 0) return children;
    if (!options.placeholders || options.placeholders === "content") return null;
    const label = placeholder("component", node.name ?? "");
    return node.type === "mdxJsxFlowElement" ? paragraph(label) : text(label);
  }

  if (node.type === "code" && isNotesFence(node.lang)) {
    return options.notes ? fenceAside("notes:", node.value) : null;
  }

  if (node.type === "code" && isCommentFence(node.lang)) {
    return options.comments ? fenceAside("comment:", node.value) : null;
  }

  if (node.type === "image" || node.type === "imageReference") {
    return options.placeholders ? imagePlaceholder(node, options) : null;
  }

  // Raw HTML in the source is markup, but it can carry text between the tags.
  if (node.type === "html") {
    const stripped = stripTags(node.value);
    return stripped ? paragraph(stripped) : null;
  }

  if (Array.isArray(node.children)) {
    const children = convertChildren(node.children, options);
    // A paragraph that held nothing but an image is now empty; so is a list
    // item whose only content was a component. Drop the husk.
    if (children.length === 0 && node.children.length > 0) return null;
    return { ...node, children };
  }

  return node;
}

function convertChildren(children, options) {
  return children.flatMap((child) => {
    const converted = convert(child, options);
    if (converted === null) return [];
    return Array.isArray(converted) ? converted : [converted];
  });
}

// A slide whose only content was dropped (a background, a widget) leaves its
// separators behind; an index reader gets nothing from a run of `---`.
function dropEmptySlides(children) {
  const kept = [];
  for (const node of children) {
    if (
      node.type === "thematicBreak" &&
      (kept.length === 0 || kept.at(-1).type === "thematicBreak")
    ) {
      continue;
    }
    kept.push(node);
  }
  if (kept.at(-1)?.type === "thematicBreak") kept.pop();
  return kept;
}

/* ---------- removed syntax ---------- */

function at(node) {
  return node.position ? `line ${node.position.start.line}: ` : "";
}

function legacyNotesError(node) {
  return (
    `${at(node)}{/* notes: … */} was removed in astromotion v0.23.0. ` +
    "Speaker notes are a fenced `notes` block, authored in markdown."
  );
}

function multilineCommentError(node) {
  return (
    `${at(node)}a multi-line {/* … */} comment does not survive a formatter. ` +
    "Use a fenced `comment` block instead."
  );
}

/* ---------- entry point ---------- */

/**
 * Render a deck's text content as markdown.
 *
 * @param {string} deckPath - path to a `.deck.mdx` file
 * @param {object} [options]
 * @param {boolean} [options.notes=true] - keep fenced `notes` blocks
 * @param {boolean} [options.comments=true] - keep authoring comments
 * @param {boolean | "content"} [options.placeholders=true] - mark where
 *   visuals were; `"content"` keeps only the markers that carry content (an
 *   image's alt text, a QR code's URL) and drops backgrounds and widgets
 * @param {boolean} [options.title=true] - lead with the frontmatter title
 * @returns {string} markdown, slides separated by `---`
 */
export function deckToMarkdown(deckPath, options = {}) {
  const opts = {
    comments: true,
    notes: true,
    placeholders: true,
    title: true,
    ...options,
  };
  const absPath = resolve(deckPath);
  const tree = parser.parse(readFileSync(absPath, "utf-8"));
  spliceIncludes(tree, absPath);

  const frontmatterNode = tree.children.find((n) => n.type === "yaml");
  const frontmatter = frontmatterNode ? (parseYaml(frontmatterNode.value) ?? {}) : {};

  const children = dropEmptySlides(convertChildren(tree.children, opts));
  if (opts.title && frontmatter.title) {
    children.unshift(
      { type: "heading", depth: 1, children: [text(String(frontmatter.title))] },
      // The deck's own slides are separated by the source's thematic breaks;
      // this one keeps the title from running into the first slide.
      { type: "thematicBreak" },
    );
  }

  return serialiser.stringify({ type: "root", children });
}

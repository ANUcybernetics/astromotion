// The `@include` walk, shared by remarkDeckIncludes, the Vite include watcher
// and astromotion-text. Plain JavaScript, typed by deck-includes.d.mts, so the
// bins can import it from node_modules (see AGENTS.md).

import { readFileSync } from "node:fs";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { parseIncludeDirectiveMdx, resolveIncludePath } from "./parse-helpers.mjs";

const MAX_DEPTH = 10;

/** The parser for deck sources and partials: markdown, GFM, frontmatter, MDX. */
export const deckParser = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkFrontmatter)
  .use(remarkMdx);

// Included content is parsed from a *different* source file, so its node
// positions point into that file --- meaningless (and misleading) once spliced
// into the deck's tree. Drop them so downstream code can treat "has a
// position" as "came from the deck's own source" --- e.g. remarkDeckBg re-reads
// an image's raw alt from file.value for genuine inline images only.
function stripPositions(node) {
  delete node.position;
  for (const child of node.children ?? []) stripPositions(child);
}

function spliceIn(root, ancestors, options) {
  const fromFile = ancestors.at(-1);
  for (let i = root.children.length - 1; i >= 0; i--) {
    const node = root.children[i];
    if (node.type !== "mdxFlowExpression") continue;
    const includePath = parseIncludeDirectiveMdx(node.value);
    if (!includePath) continue;
    if (!includePath.endsWith(".mdx")) {
      throw new Error(
        `@include only supports .mdx files, got: ${includePath}. Rename the file to .mdx.`,
      );
    }
    const absPath = resolveIncludePath(includePath, fromFile);
    if (ancestors.includes(absPath)) {
      throw new Error(`@include cycle: ${[...ancestors, absPath].join(" → ")}`);
    }
    if (ancestors.length > MAX_DEPTH) {
      throw new Error(`@include nesting deeper than ${MAX_DEPTH} levels: ${ancestors.join(" → ")}`);
    }
    options.onInclude?.(absPath);
    let content;
    try {
      content = readFileSync(absPath, "utf-8");
    } catch {
      throw new Error(`@include file not found: ${includePath} (included from ${fromFile})`);
    }
    const includeRoot = deckParser.parse(content);
    // While the partial's own positions still mean something, so an error
    // can name a line in it.
    options.check?.(includeRoot, absPath);
    spliceIn(includeRoot, [...ancestors, absPath], options);
    const contentNodes = includeRoot.children.filter((n) => n.type !== "yaml" && n.type !== "toml");
    for (const contentNode of contentNodes) stripPositions(contentNode);
    root.children.splice(i, 1, ...contentNodes);
  }
}

/**
 * Replace every `{/* @include path *​/}` flow expression in `root` with the
 * partial's content (minus its frontmatter), recursively. `deckPath` is the
 * file `root` was parsed from; include paths resolve against the file that
 * names them. Throws on a non-`.mdx` include, a missing file, a cycle, or
 * nesting deeper than ten levels.
 *
 * `check` runs on each partial's tree before it is spliced in; `onInclude`
 * receives each partial's absolute path before it is read, so a caller sees
 * the partials found up to the point of any error.
 */
export function spliceIncludes(root, deckPath, options = {}) {
  spliceIn(root, [deckPath], options);
}

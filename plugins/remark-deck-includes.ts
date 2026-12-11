import type { Root } from "mdast";
import { spliceIncludes } from "../src/deck-includes.mjs";
import { assertNoInlineDirectives } from "./remark-deck-directive-guard.ts";

/**
 * Splice `{/* @include path *​/}` partials into the deck, so every plugin
 * after this one sees the whole deck. Each partial is checked for folded
 * directives before the splice, so the error names the partial and its line
 * rather than the deck that included it.
 */
export function remarkDeckIncludes() {
  return (tree: Root, file: { path?: string }) => {
    if (!file.path?.endsWith(".deck.mdx")) return;
    spliceIncludes(tree, file.path, { check: assertNoInlineDirectives });
  };
}

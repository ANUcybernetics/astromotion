/** Types for `deck-includes.mjs`; the documentation is in that file. */

import type { Root } from "mdast";

export const deckParser: { parse(source: string): Root };

export interface SpliceIncludesOptions {
  check?: (partial: Root, partialPath: string) => void;
  onInclude?: (partialPath: string) => void;
}

export function spliceIncludes(root: Root, deckPath: string, options?: SpliceIncludesOptions): void;

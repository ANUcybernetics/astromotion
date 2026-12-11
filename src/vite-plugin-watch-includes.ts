import { readFileSync } from "node:fs";
import { deckParser, spliceIncludes } from "./deck-includes.mjs";

/**
 * Absolute paths of every partial a deck source includes, at any depth. A
 * broken include (missing file, cycle) ends the walk, keeping the partials
 * found before it: the build reports the error, and the partials stay watched
 * so that fixing one reloads the deck.
 */
export function collectIncludePaths(source: string, fromFile: string): string[] {
  const paths = new Set<string>();
  try {
    spliceIncludes(deckParser.parse(source), fromFile, { onInclude: (path) => paths.add(path) });
  } catch {
    // reported by remarkDeckIncludes when the deck compiles
  }
  return [...paths];
}

/**
 * Watch each deck's `@include` partials in the dev server. A file passed to
 * `addWatchFile` during `transform` is recorded in the module graph as a
 * dependency of the deck, so editing a partial invalidates the deck's compiled
 * module and reloads the page.
 */
export function viteDeckWatchIncludes() {
  return {
    name: "astromotion:watch-includes",
    apply: "serve" as const,
    transform(this: { addWatchFile: (id: string) => void }, _code: string, id: string) {
      const deckPath = id.split("?")[0];
      if (!deckPath.endsWith(".deck.mdx")) return null;
      const source = readFileSync(deckPath, "utf-8");
      for (const path of collectIncludePaths(source, deckPath)) this.addWatchFile(path);
      return null;
    },
  };
}

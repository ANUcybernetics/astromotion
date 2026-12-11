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

// The slice of Vite's dev server this plugin uses; `vite` is not a dependency
// of this package.
interface ViteDevServer {
  watcher: { add: (path: string) => unknown };
  moduleGraph: { getModulesByFile: (file: string) => Set<unknown> | undefined };
}

/**
 * Watch each deck's `@include` partials in the dev server, so that editing one
 * reloads the deck.
 *
 * The partials are watched by path, not through `addWatchFile`: Vite records a
 * file added that way as a module the deck imports, and Astro's dev server
 * crawls the deck's imports and compiles each one. A partial compiled alone is
 * not a deck, so the deck plugins skip it and its `notes` and `comment` fences
 * reach the syntax highlighter, which warns once per fence. Kept out of the
 * module graph, a partial is compiled only where it is spliced into its deck.
 */
export function viteDeckWatchIncludes() {
  const decksByPartial = new Map<string, Set<string>>();
  let server: ViteDevServer | undefined;
  return {
    name: "astromotion:watch-includes",
    apply: "serve" as const,
    configureServer(devServer: ViteDevServer) {
      server = devServer;
    },
    transform(_code: string, id: string) {
      const deckPath = id.split("?")[0];
      if (!deckPath.endsWith(".deck.mdx")) return null;
      for (const decks of decksByPartial.values()) decks.delete(deckPath);
      const source = readFileSync(deckPath, "utf-8");
      for (const path of collectIncludePaths(source, deckPath)) {
        const decks = decksByPartial.get(path) ?? new Set<string>();
        decks.add(deckPath);
        decksByPartial.set(path, decks);
        server?.watcher.add(path);
      }
      return null;
    },
    // Returning the decks' modules has Vite invalidate them and reload the page.
    handleHotUpdate({ file, server }: { file: string; server: ViteDevServer }) {
      const decks = decksByPartial.get(file);
      if (!decks) return undefined;
      return [...decks].flatMap((deck) => [...(server.moduleGraph.getModulesByFile(deck) ?? [])]);
    },
  };
}

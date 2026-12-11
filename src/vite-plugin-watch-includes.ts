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

type ViteServer = {
  moduleGraph: { onFileChange: (file: string) => void };
  watcher: { add: (paths: string | string[]) => void };
  ws: { send: (payload: { type: "full-reload"; path?: string }) => void };
};

export function viteDeckWatchIncludes() {
  const decksByInclude = new Map<string, Set<string>>();
  const includesByDeck = new Map<string, Set<string>>();

  function record(deckId: string, includes: string[]): void {
    const prev = includesByDeck.get(deckId);
    if (prev) {
      for (const p of prev) decksByInclude.get(p)?.delete(deckId);
    }
    const next = new Set(includes);
    includesByDeck.set(deckId, next);
    for (const p of next) {
      let set = decksByInclude.get(p);
      if (!set) {
        set = new Set();
        decksByInclude.set(p, set);
      }
      set.add(deckId);
    }
  }

  let server: ViteServer | null = null;

  return {
    name: "astromotion:watch-includes",
    apply: "serve" as const,
    configureServer(s: ViteServer) {
      server = s;
    },
    transform(_code: string, id: string) {
      const cleanId = id.split("?")[0];
      if (!cleanId.endsWith(".deck.mdx")) return null;
      let source: string;
      try {
        source = readFileSync(cleanId, "utf-8");
      } catch {
        return null;
      }
      const paths = collectIncludePaths(source, cleanId);
      record(cleanId, paths);
      if (server) server.watcher.add(paths);
      return null;
    },
    handleHotUpdate(ctx: { file: string }) {
      const decks = decksByInclude.get(ctx.file);
      if (!decks || decks.size === 0 || !server) return undefined;
      // Invalidate each parent deck's compiled module before reloading;
      // without this the dev server re-serves the stale compiled MDX and the
      // full-reload shows no change.
      for (const deck of decks) {
        server.moduleGraph.onFileChange(deck);
      }
      server.ws.send({ type: "full-reload" });
      return [];
    },
  };
}

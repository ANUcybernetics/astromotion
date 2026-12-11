import { glob, readFile } from "node:fs/promises";
import { join } from "node:path";
import { DECKS_DIR, deckSlugFromPath } from "./deck-slug.mjs";
import { type DeckFrontmatter, parseDeckFrontmatter } from "./meta.ts";

export interface DeckSource {
  /** Absolute path of the `.deck.mdx` file. */
  file: string;
  slug: string;
  data: DeckFrontmatter;
}

/**
 * Every `*.deck.mdx` under `<root>/src/decks`, at any depth --- the files the
 * deck route builds pages from --- with its slug and parsed frontmatter. A
 * missing decks directory yields none.
 */
export async function deckSources(root: string): Promise<DeckSource[]> {
  const dir = join(root, DECKS_DIR);
  const sources: DeckSource[] = [];
  for await (const path of glob("**/*.deck.mdx", { cwd: dir })) {
    const file = join(dir, path);
    const slug = deckSlugFromPath(file);
    if (!slug) continue;
    const { data } = parseDeckFrontmatter(await readFile(file, "utf-8"), slug);
    sources.push({ file, slug, data });
  }
  return sources;
}

/**
 * Where decks live, and how a deck file's path becomes its route slug.
 *
 * The injected deck route, `deckTextEntries` and the bins all need this
 * mapping, and a disagreement between them would mean a URL that 404s. It is
 * plain JavaScript, typed by deck-slug.d.mts, so the bins can import it from
 * node_modules (see AGENTS.md), and it imports nothing beyond `node:fs`, so
 * the deck page can import it without pulling in the markdown exporter.
 */

import { readdirSync } from "node:fs";

/** Deck source directory, relative to the project root. */
export const DECKS_DIR = "src/decks";

const DECK_SUFFIX = ".deck.mdx";
const SLIDES_SUFFIX = "/slides";

/**
 * The slug for a deck at `name` (its path under the decks directory, without
 * the `.deck.mdx` suffix): a trailing `/slides` segment is dropped, so that
 * `week-3/slides.deck.mdx` (a deck kept in a directory beside its assets)
 * mounts at `week-3` rather than `week-3/slides`.
 */
function slugFromName(name) {
  return name.endsWith(SLIDES_SUFFIX) ? name.slice(0, -SLIDES_SUFFIX.length) : name;
}

/**
 * A deck's route slug, from either an absolute filesystem path or a
 * project-relative glob key (`/src/decks/week-3.deck.mdx`). Returns null for
 * anything that isn't a deck under `src/decks`, which callers treat as a bug
 * rather than a skip.
 */
export function deckSlugFromPath(path) {
  const normalised = path.replaceAll("\\", "/");
  if (!normalised.endsWith(DECK_SUFFIX)) return null;

  const marker = `/${DECKS_DIR}/`;
  const at = normalised.lastIndexOf(marker);
  if (at === -1) return null;

  const name = normalised.slice(at + marker.length, -DECK_SUFFIX.length);
  return name ? slugFromName(name) : null;
}

/**
 * Route slugs for every `*.deck.mdx` under `dir`, at any depth, sorted so
 * that week-10 follows week-9. Throws if `dir` is missing.
 */
export function deckSlugsIn(dir) {
  return readdirSync(dir, { recursive: true })
    .map((path) => String(path).replaceAll("\\", "/"))
    .filter((path) => path.endsWith(DECK_SUFFIX))
    .map((path) => slugFromName(path.slice(0, -DECK_SUFFIX.length)))
    .toSorted((a, b) => a.localeCompare(b, "en", { numeric: true }));
}

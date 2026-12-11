/**
 * Types for `deck-text.mjs`, which is plain JavaScript by necessity (see
 * AGENTS.md) and so carries none of its own.
 *
 * A declaration file rather than `allowJs` in this package's tsconfig,
 * because `src/deck-entries.ts` imports it and ships as TypeScript: every
 * consumer type-checks that file under *its* tsconfig, and one without
 * `allowJs` would fail on the untyped import.
 */

export interface DeckToMarkdownOptions {
  /** Keep fenced `notes` blocks (default: true). */
  notes?: boolean;
  /** Keep authoring comments (default: true). */
  comments?: boolean;
  /** Mark where visuals were, e.g. `(image: …)` (default: true). `"content"`
   *  keeps only the markers that carry content (an image's alt text, a QR
   *  code's URL) and drops backgrounds and widgets. */
  placeholders?: boolean | "content";
  /** Lead with the frontmatter title as an `h1` (default: true). */
  title?: boolean;
}

/** Render a deck's text content as markdown, slides separated by `---`. */
export function deckToMarkdown(deckPath: string, options?: DeckToMarkdownOptions): string;

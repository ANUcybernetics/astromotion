import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { deckSources } from "../src/deck-sources.ts";

let root: string | undefined;

afterEach(async () => {
  if (root) await rm(root, { recursive: true });
  root = undefined;
});

test("finds the .deck.mdx files the route builds, with slug and frontmatter", async () => {
  root = await mkdtemp(join(tmpdir(), "astromotion-sources-"));
  const decks = join(root, "src/decks");
  await mkdir(join(decks, "week-3"), { recursive: true });
  await writeFile(join(decks, "live.deck.mdx"), "# Live");
  await writeFile(join(decks, "week-3/slides.deck.mdx"), "---\npublished: false\n---\n# Draft");
  await writeFile(join(decks, "old.deck.md"), "# Not built by the route");
  await writeFile(join(decks, "notes.mdx"), "not a deck");

  const sources = (await deckSources(root)).toSorted((a, b) => a.slug.localeCompare(b.slug));
  expect(sources.map(({ slug, data }) => [slug, data.published])).toEqual([
    ["live", undefined],
    ["week-3", false],
  ]);
});

test("yields nothing when the site has no decks directory", async () => {
  root = await mkdtemp(join(tmpdir(), "astromotion-sources-"));
  await expect(deckSources(root)).resolves.toEqual([]);
});

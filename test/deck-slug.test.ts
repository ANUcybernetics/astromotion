import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { deckSlugsIn } from "../src/deck-slug.mjs";

const FILES = [
  "intro.deck.mdx",
  "week-3/slides.deck.mdx",
  "week-3/diagram.svg",
  "talks/2026/keynote.deck.mdx",
  "talks/2026/notes.md",
];

let root: string | undefined;

function decksDir() {
  root = mkdtempSync(join(tmpdir(), "astromotion-decks-"));
  const dir = join(root, "src", "decks");
  for (const file of FILES) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), "");
  }
  return dir;
}

afterEach(() => {
  if (root) rmSync(root, { force: true, recursive: true });
  root = undefined;
});

describe("deckSlugsIn", () => {
  it("finds decks at any depth and mounts slides.deck.mdx at its directory", () => {
    expect(deckSlugsIn(decksDir())).toEqual(["intro", "talks/2026/keynote", "week-3"]);
  });

  it("throws when the directory is missing", () => {
    expect(() => deckSlugsIn(join(tmpdir(), "astromotion-no-such-dir"))).toThrow();
  });
});

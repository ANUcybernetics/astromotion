#!/usr/bin/env node
// Export an astromotion deck's text to markdown --- headings, prose, lists,
// code and tables, with the visual layer stripped out. For reading a deck
// away from the screen: print it, mark it up, type the edits back in.
//
// Runs straight on the source file: no build, no preview server, no browser.
// `@include` partials are spliced in the same way the build does it, so what
// you print is the whole deck.
//
// Usage: astromotion-text <deck.deck.mdx> [output.md] [options]
//   --stdout            write to stdout instead of a file
//   --no-notes          drop speaker notes
//   --no-comments       drop authoring comments ({/* … */} blocks)
//   --no-placeholders   drop the (image: …) / (component: …) markers
//   --no-title          don't lead with the frontmatter title

import { writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { parseArgs } from "node:util";
import { deckToMarkdown } from "../src/deck-text.mjs";

const usage =
  "Usage: astromotion-text <deck.deck.mdx> [output.md] " +
  "[--stdout] [--no-notes] [--no-comments] [--no-placeholders] [--no-title]";

let values, positionals;
try {
  ({ values, positionals } = parseArgs({
    allowNegative: true,
    allowPositionals: true,
    options: {
      comments: { default: true, type: "boolean" },
      notes: { default: true, type: "boolean" },
      placeholders: { default: true, type: "boolean" },
      stdout: { default: false, type: "boolean" },
      title: { default: true, type: "boolean" },
    },
  }));
} catch (error) {
  console.error(`✗ ${error.message}\n${usage}`);
  process.exit(1);
}

const deck = positionals[0];
if (!deck) {
  console.error(usage);
  process.exit(1);
}
if (!deck.endsWith(".deck.mdx")) {
  console.error(`✗ Not a deck file: ${deck} (expected a path ending in .deck.mdx)`);
  process.exit(1);
}

let markdown;
try {
  const { comments, notes, placeholders, title } = values;
  markdown = deckToMarkdown(deck, { comments, notes, placeholders, title });
} catch (error) {
  console.error(`✗ ${error.message}`);
  process.exit(1);
}

if (values.stdout) {
  process.stdout.write(markdown);
} else {
  const output = resolve(positionals[1] ?? `${basename(deck, ".deck.mdx")}.md`);
  writeFileSync(output, markdown, "utf-8");
  console.log(`✓ Wrote ${output}`);
}

import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import { defineConfig, passthroughImageService } from "astro/config";
import { astromotion } from "../../../index.ts";
import { deckRemarkPlugins } from "../../../plugins/index.ts";

// Fixture for deck-pdf.test.ts, which runs astromotion-pdf against it. Its own
// site, so that build never shares a cache directory with another test's.
export default defineConfig({
  image: { service: passthroughImageService() },
  markdown: { processor: unified({ remarkPlugins: deckRemarkPlugins }) },
  integrations: [mdx(), astromotion()],
});

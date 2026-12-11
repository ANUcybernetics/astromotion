import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import { defineConfig } from "astro/config";
import { astromotion } from "../../../index.ts";
import { deckRemarkPlugins } from "../../../plugins/index.ts";

// Fixture for the dev-server include-watch test, separate from base-path-site
// so a dev server and that test's builds never share a cache directory.
export default defineConfig({
  markdown: { processor: unified({ remarkPlugins: deckRemarkPlugins }) },
  integrations: [mdx(), astromotion()],
});

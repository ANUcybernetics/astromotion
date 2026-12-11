import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import { defineConfig, passthroughImageService } from "astro/config";
import { astromotion } from "../../../index.ts";
import { deckRemarkPlugins } from "../../../plugins/index.ts";

// Fixture for the base-path build test. The favicon/ogImage/head options are driven
// by env vars so one fixture covers both the configured and the omitted case.
// mdx is registered the way a real consumer does it — with deckRemarkPlugins —
// so the build exercises the plugins' URL rewriting (notably remarkDeckBg's
// base-prefixed background-image), not just the deck <head>.
export default defineConfig({
  site: "https://example.test",
  base: "/test-base",
  // The fixture deliberately ships no sharp; deck bg images bypass Astro's
  // image pipeline anyway (they live in inline styles, copied verbatim).
  image: { service: passthroughImageService() },
  // Opt-in, so the other builds prove the deck head works without a CSP.
  security: { csp: Boolean(process.env.FIXTURE_CSP) },
  // Registered on the shared markdown processor (which plain mdx() inherits),
  // the way the real consumers do it.
  markdown: { processor: unified({ remarkPlugins: deckRemarkPlugins }) },
  integrations: [
    mdx(),
    astromotion({
      favicon: process.env.FIXTURE_FAVICON || undefined,
      ogImage: process.env.FIXTURE_OG_IMAGE || undefined,
      ogImageAlt: process.env.FIXTURE_OG_IMAGE_ALT || undefined,
      routePrefix: process.env.FIXTURE_ROUTE_PREFIX || undefined,
      head: process.env.FIXTURE_HEAD || undefined,
    }),
  ],
});

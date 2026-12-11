import type { AstroIntegration } from "astro";
import mdx from "@astrojs/mdx";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { collectDeckAssets } from "./src/asset-collector.ts";
import { buildState } from "./src/build-config.ts";
import { deckAssetPath } from "./src/deck-assets.ts";
import { deckSources } from "./src/deck-sources.ts";
import { checkDecks } from "./src/deck-structure.ts";
import { speakerViewScript } from "./src/speaker-view.ts";
import { viteDeckWatchIncludes } from "./src/vite-plugin-watch-includes.ts";

export interface AstromotionOptions {
  /** Path to the deck theme CSS, resolved against the project root (default: the built-in black theme). */
  theme?: string;
  injectRoutes?: boolean;
  /** Route prefix for injected deck pages (default: "/decks"). */
  routePrefix?: string;
  /** Check the structure of built deck pages after a production build (default: true). */
  checkStructure?: boolean;
  /**
   * `cssVariable` names registered via Astro's top-level `fonts` config.
   * For each variable, astromotion injects `<Font cssVariable={v} preload />`
   * into the deck `<head>` so deck pages get self-hosted fonts with
   * automatic preloading. Defaults to every font in the final config's
   * `fonts` array --- including ones a theme integration registers --- since
   * a deck theme's `font-family` can only resolve against those. Set it to
   * narrow the list; the fonts themselves must be declared in
   * `astro.config`'s `fonts` array either way.
   */
  fontVariables?: string[];
  /**
   * Favicon for deck pages, as a path served by the site (e.g.
   * `/favicon.svg`, from `public/`). Resolved against the site's `base`.
   * When omitted, no `<link rel="icon">` is emitted — a dangling icon link
   * is worse than none.
   */
  favicon?: string;
  /**
   * Default social-card image for deck pages, as a site-served path or an
   * absolute URL. A deck's `image:` frontmatter overrides it. When neither
   * is set, the `og:image` / `twitter:image` tags are omitted entirely.
   */
  ogImage?: string;
  /**
   * Alt text for `ogImage`, emitted as `og:image:alt` / `twitter:image:alt`
   * on decks that use `ogImage`. A deck with its own `image:` takes only its
   * own `imageAlt:`, never this one. Ignored when `ogImage` is unset.
   */
  ogImageAlt?: string;
  /**
   * Path to an `.astro` component, resolved against the project root,
   * rendered at the end of every deck's `<head>`. For site-wide head content
   * the deck route can't otherwise get, such as an analytics snippet.
   */
  head?: string;
}

export function normalizeRoutePrefix(prefix: string): string {
  const trimmed = prefix.trim();
  if (trimmed === "" || trimmed === "/") return "";
  const segments = trimmed.split("/").filter(Boolean);
  if (
    segments.some(
      (segment) => segment === "." || segment === ".." || !/^[A-Za-z0-9._~-]+$/.test(segment),
    )
  ) {
    throw new Error(`Invalid astromotion routePrefix: ${JSON.stringify(prefix)}`);
  }
  return `/${segments.join("/")}`;
}

export function astromotion(options: AstromotionOptions = {}): AstroIntegration {
  const { injectRoutes = true } = options;
  const routePrefix = normalizeRoutePrefix(options.routePrefix ?? "/decks");
  const shouldCheckStructure = options.checkStructure !== false;
  let fontVariables = options.fontVariables ?? [];
  // Read at config:done; DeckHead only touches Astro.csp when the site enables
  // it, since Astro warns on every page that reads it otherwise.
  let cspEnabled = false;

  let projectRoot = "";

  return {
    name: "astromotion",
    hooks: {
      "astro:config:setup"({ updateConfig, injectRoute, config }) {
        projectRoot = fileURLToPath(config.root);
        buildState.base = config.base;
        buildState.root = projectRoot;
        buildState.routePrefix = routePrefix;
        const themePath = options.theme
          ? resolve(projectRoot, options.theme)
          : resolve(import.meta.dirname, "theme/default.css");
        const headPath = options.head ? resolve(projectRoot, options.head) : null;

        // A site that registers mdx itself owns its markdown and Shiki config.
        const hasMdx = config.integrations.some((i) => i.name === "@astrojs/mdx");
        if (!hasMdx) {
          updateConfig({
            integrations: [mdx({ shikiConfig: { theme: "vitesse-dark" } })],
          });
        }

        const fontsModuleId = "virtual:astromotion/fonts";
        const resolvedFontsModuleId = "\0" + fontsModuleId;

        const headModuleId = "virtual:astromotion/head";
        const resolvedHeadModuleId = "\0" + headModuleId;

        updateConfig({
          vite: {
            resolve: {
              alias: {
                "virtual:astromotion/theme": themePath,
              },
            },
            plugins: [
              viteDeckWatchIncludes(),
              {
                name: "astromotion:virtual-fonts",
                resolveId(id: string) {
                  if (id === fontsModuleId) return resolvedFontsModuleId;
                  return null;
                },
                load(id: string) {
                  if (id === resolvedFontsModuleId) {
                    return `export const fontVariables = ${JSON.stringify(fontVariables)};\n`;
                  }
                  return null;
                },
              },
              {
                name: "astromotion:virtual-head",
                resolveId(id: string) {
                  if (id === headModuleId) return resolvedHeadModuleId;
                  return null;
                },
                load(id: string) {
                  if (id === resolvedHeadModuleId) {
                    return (
                      `export const favicon = ${JSON.stringify(options.favicon ?? null)};\n` +
                      `export const ogImage = ${JSON.stringify(options.ogImage ?? null)};\n` +
                      `export const ogImageAlt = ${JSON.stringify(options.ogImageAlt ?? null)};\n` +
                      `export const cspEnabled = ${cspEnabled};\n` +
                      `export const speakerViewScript = ${JSON.stringify(cspEnabled ? speakerViewScript() : "")};\n` +
                      (headPath
                        ? `export { default as HeadExtra } from ${JSON.stringify(headPath)};\n`
                        : `export const HeadExtra = null;\n`)
                    );
                  }
                  return null;
                },
              },
            ],
          },
        });

        if (injectRoutes) {
          injectRoute({
            pattern: `${routePrefix}/[...slug]`,
            entrypoint: "astromotion/pages/[...slug].astro",
          });
        }
      },
      // The final config is only known here: a theme integration listed
      // before astromotion registers its fonts through updateConfig, and one
      // listed after it wouldn't be visible in config:setup at all.
      "astro:config:done"({ config }) {
        cspEnabled = Boolean(config.security?.csp);
        if (options.fontVariables === undefined) {
          fontVariables = (config.fonts ?? []).map((font) => font.cssVariable);
        }
      },
      async "astro:build:done"({ dir, logger }) {
        const decksDir = resolve(projectRoot, "src/decks");
        // No src/decks directory means there are no source assets. Anything
        // else (a broken symlink, a permission error mid-copy) should fail the
        // build rather than leave it green with assets missing.
        if (existsSync(decksDir)) {
          const assets = collectDeckAssets(decksDir);
          for (const asset of assets) {
            // Same mapping the deck pages use for their asset URLs.
            const relPath = deckAssetPath(projectRoot, asset);
            if (relPath === null) continue;
            const dest = resolve(fileURLToPath(dir), relPath);
            mkdirSync(dirname(dest), { recursive: true });
            copyFileSync(asset, dest);
          }
          if (assets.length > 0) {
            logger.info(`Copied ${assets.length} deck asset(s) to build output.`);
          }
        }

        if (shouldCheckStructure) {
          const distDir = fileURLToPath(dir);
          const { checked, violations } = await checkDecks(distDir);
          if (violations.length > 0) {
            const lines = violations
              .slice(0, 30)
              .map((violation) => `  ${violation.page}: ${violation.rule} — ${violation.detail}`);
            if (violations.length > 30) lines.push(`  ... and ${violations.length - 30} more`);
            throw new Error(`Found ${violations.length} deck violation(s):\n${lines.join("\n")}`);
          }

          if (checked > 0) {
            logger.info(`Checked ${checked} deck(s) — no structural violations.`);
          } else {
            const sourceDecks = (await deckSources(projectRoot)).filter(
              (deck) => deck.data.published !== false,
            ).length;
            if (sourceDecks > 0) {
              logger.warn(
                `Found ${sourceDecks} published source deck(s) but no built deck pages (.reveal slides) in dist — deck structure checks did not run. Check the route configuration.`,
              );
            } else {
              logger.info("Checked 0 decks — none to build.");
            }
          }
        }
      },
    },
  };
}

export { deckRemarkPlugins } from "./plugins/index.ts";
export { deckTextEntries } from "./src/deck-entries.ts";
export type { DeckTextEntriesOptions, DeckTextEntry, DeckTextOptions } from "./src/deck-entries.ts";
export { DECKS_DIR, deckSlugFromPath } from "./src/deck-slug.mjs";
export { type DeckFrontmatter, parseDeckFrontmatter } from "./src/meta.ts";

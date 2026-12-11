import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, symlink } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { parseHTML } from "linkedom";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { speakerViewScript } from "../src/speaker-view.ts";

const execFileAsync = promisify(execFile);
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixture = resolve(repoRoot, "test/fixtures/base-path-site");
const astroBin = resolve(
  dirname(createRequire(import.meta.url).resolve("astro/package.json")),
  "bin/astro.mjs",
);
const BASE = "/test-base";

/**
 * Deck pages are injected routes, so nothing the consumer writes can correct a
 * root-absolute URL astromotion emits into `<head>`. A build under a base path
 * is the only thing that catches it: `astro-broken-links-checker` cannot, since
 * `/favicon.svg` and `/test-base/favicon.svg` resolve to the same dist file.
 */
/**
 * The injected deck route names its entrypoint by package specifier
 * ("astromotion/pages/..."), so the fixture has to resolve the package. Linking
 * it here rather than committing the symlink keeps a repo-root cycle out of the
 * tree, and makes the fixture work on a fresh clone.
 */
async function linkPackage() {
  const dir = resolve(fixture, "node_modules");
  await mkdir(dir, { recursive: true });
  await symlink(repoRoot, resolve(dir, "astromotion"), "dir").catch((err) => {
    if (err.code !== "EEXIST") throw err;
  });
}

/** Build output (stdout + stderr) by outDir, for assertions on what Astro logged. */
const buildLogs: Record<string, string> = {};

async function build(outDir: string, env: Record<string, string> = {}) {
  // Vitest injects BASE_URL/MODE/DEV/PROD/SSR into process.env. Inherited by the
  // child, they override the fixture's own `base`, and the build silently emits
  // root-absolute URLs — masking the very bug this test exists to catch.
  // NODE_ENV=test leaks the same way: Vite derives `import.meta.env.PROD` from
  // `(NODE_ENV || mode) === "production"`, so an inherited `test` would make a
  // real `astro build` look non-production and stop the published:false filter
  // firing. Dropping it lets Astro set NODE_ENV=production as a real build does.
  const parentEnv = { ...process.env };
  for (const key of ["BASE_URL", "MODE", "DEV", "PROD", "SSR", "NODE_ENV"]) delete parentEnv[key];

  const { stdout, stderr } = await execFileAsync(
    process.execPath,
    [astroBin, "build", "--outDir", outDir],
    { cwd: fixture, env: { ...parentEnv, ...env } },
  );
  buildLogs[outDir] = stdout + stderr;
  const prefix = (env.FIXTURE_ROUTE_PREFIX ?? "/decks").replace(/^\//, "");
  const html = await readFile(resolve(fixture, outDir, prefix, "sample/index.html"), "utf8");
  return parseHTML(html).document;
}

/**
 * Every internal URL the page emits, minus anchors and absolute URLs. Inline
 * `style` attributes matter as much as href/src: remarkDeckBg emits
 * `background-image: url(...)` there, which no downstream pass rewrites.
 */
function internalUrls(doc: Document): string[] {
  const attrUrls = Array.from(
    doc.querySelectorAll("[href], [src]"),
    (el) => el.getAttribute("href") ?? el.getAttribute("src") ?? "",
  );
  const styleUrls = [...doc.querySelectorAll("[style]")].flatMap((el) =>
    Array.from(
      (el.getAttribute("style") ?? "").matchAll(/url\(['"]?([^'")]+)['"]?\)/g),
      (m) => m[1],
    ),
  );
  return [...attrUrls, ...styleUrls].filter((u) => u.startsWith("/") && !u.startsWith("//"));
}

async function deckHead(outDir: string, slug: string): Promise<Document> {
  const html = await readFile(resolve(fixture, outDir, `decks/${slug}/index.html`), "utf8");
  return parseHTML(html).document;
}

function socialTags(doc: Document) {
  const content = (selector: string) => doc.querySelector(selector)?.getAttribute("content");
  return {
    og: content('meta[property="og:image"]'),
    ogAlt: content('meta[property="og:image:alt"]'),
    twitter: content('meta[name="twitter:image"]'),
    twitterAlt: content('meta[name="twitter:image:alt"]'),
  };
}

describe("deck head under a base path", () => {
  let configured: Document;
  let omitted: Document;
  let remounted: Document;
  let withCsp: Document;

  beforeAll(async () => {
    await linkPackage();
    configured = await build("dist-configured", {
      FIXTURE_FAVICON: "/favicon.svg",
      FIXTURE_OG_IMAGE: "/og-image.svg",
      FIXTURE_OG_IMAGE_ALT: "The site card",
      FIXTURE_HEAD: "src/components/DeckExtra.astro",
    });
    omitted = await build("dist-omitted");
    remounted = await build("dist-remounted", { FIXTURE_ROUTE_PREFIX: "/lectures/" });
    withCsp = await build("dist-csp", { FIXTURE_CSP: "1" });
  }, 240_000);

  afterAll(async () => {
    await rm(resolve(fixture, "dist-configured"), { recursive: true, force: true });
    await rm(resolve(fixture, "dist-omitted"), { recursive: true, force: true });
    await rm(resolve(fixture, "dist-remounted"), { recursive: true, force: true });
    await rm(resolve(fixture, "dist-csp"), { recursive: true, force: true });
  });

  it("prefixes every internal URL with the base path", () => {
    const unprefixed = internalUrls(configured).filter((u) => !u.startsWith(`${BASE}/`));
    expect(unprefixed).toEqual([]);
  });

  it("base-prefixes deck bg images and copies the asset into dist", async () => {
    const bg = configured.querySelector(".slide-bg");
    expect(bg?.getAttribute("style")).toContain(`url('${BASE}/src/decks/assets/bg.svg')`);
    const copied = resolve(fixture, "dist-configured/src/decks/assets/bg.svg");
    await expect(readFile(copied, "utf8")).resolves.toContain("<svg");
  });

  it("emits a base-prefixed favicon when one is configured", () => {
    const icon = configured.querySelector('link[rel="icon"]');
    expect(icon?.getAttribute("href")).toBe(`${BASE}/favicon.svg`);
  });

  it("qualifies og:image against the site and base", () => {
    const og = configured.querySelector('meta[property="og:image"]');
    expect(og?.getAttribute("content")).toBe(`https://example.test${BASE}/og-image.svg`);
  });

  it("pairs ogImage with ogImageAlt on a deck with no image of its own", () => {
    expect(socialTags(configured)).toEqual({
      og: `https://example.test${BASE}/og-image.svg`,
      ogAlt: "The site card",
      twitter: `https://example.test${BASE}/og-image.svg`,
      twitterAlt: "The site card",
    });
  });

  it("pairs a deck's image with its own imageAlt", async () => {
    expect(socialTags(await deckHead("dist-configured", "social"))).toEqual({
      og: `https://example.test${BASE}/deck-card.svg`,
      ogAlt: "The deck card",
      twitter: `https://example.test${BASE}/deck-card.svg`,
      twitterAlt: "The deck card",
    });
  });

  it("gives a deck's image no alt text when it has no imageAlt, even with ogImageAlt set", async () => {
    expect(socialTags(await deckHead("dist-configured", "social-bare"))).toEqual({
      og: `https://example.test${BASE}/deck-card.svg`,
      ogAlt: undefined,
      twitter: `https://example.test${BASE}/deck-card.svg`,
      twitterAlt: undefined,
    });
  });

  it("emits no alt text without an image", () => {
    expect(socialTags(omitted)).toEqual({
      og: undefined,
      ogAlt: undefined,
      twitter: undefined,
      twitterAlt: undefined,
    });
  });

  it("emits no favicon link when none is configured", () => {
    expect(omitted.querySelector('link[rel="icon"]')).toBeNull();
  });

  it("emits no social image tags when none is configured", () => {
    expect(omitted.querySelector('meta[property="og:image"]')).toBeNull();
    expect(omitted.querySelector('meta[name="twitter:image"]')).toBeNull();
    expect(omitted.querySelector('meta[name="twitter:card"]')?.getAttribute("content")).toBe(
      "summary",
    );
  });

  it("renders the head option's component into the deck head", () => {
    const extra = configured.head.querySelector('meta[name="fixture-head"]');
    expect(extra?.getAttribute("content")).toBe("from the head option");
    expect(omitted.querySelector('meta[name="fixture-head"]')).toBeNull();
  });

  // Astro hashes the scripts it bundles into a site's CSP, but not an
  // `is:inline` one, so any inline script the deck head emits has to register
  // its own hash or the browser blocks it on a site with security.csp.
  it("covers every inline script with the page's CSP when the site enables one", () => {
    const csp = withCsp
      .querySelector('meta[http-equiv="content-security-policy"]')
      ?.getAttribute("content");
    const scriptSrc = csp?.match(/script-src([^;]*)/)?.[1] ?? "";
    const inline = Array.from(
      withCsp.querySelectorAll("script:not([src])"),
      (s) => s.textContent ?? "",
    ).filter((body) => body.trim());
    for (const body of inline) {
      const hash = createHash("sha256").update(body).digest("base64");
      expect(scriptSrc).toContain(`'sha256-${hash}'`);
    }
  });

  // The speaker view runs in a popup that inherits the deck page's CSP, so its
  // inline script needs a hash here too or the notes never load.
  it("covers the reveal.js speaker view script with the page's CSP", () => {
    const csp = withCsp
      .querySelector('meta[http-equiv="content-security-policy"]')
      ?.getAttribute("content");
    const hash = createHash("sha256").update(speakerViewScript()).digest("base64");
    expect(csp).toContain(`'sha256-${hash}'`);
  });

  // Astro warns once per page that reads Astro.csp on a site without a CSP,
  // so the deck head must not touch it unless the site enabled one.
  it("emits no CSP, and no CSP warning, when the site doesn't enable one", () => {
    expect(configured.querySelector('meta[http-equiv="content-security-policy"]')).toBeNull();
    expect(buildLogs["dist-configured"]).not.toMatch(/csp/i);
  });

  // The fixture ships three decks: `sample` (published), `draft`
  // (published:false) and `hidden` (unlisted:true). A production build must emit the first and drop the
  // second, so its URL serves nothing and Pagefind has no HTML to index.
  it("drops a published:false deck from the production build", async () => {
    const draft = resolve(fixture, "dist-omitted/decks/draft/index.html");
    await expect(readFile(draft, "utf8")).rejects.toThrow();
    const sample = resolve(fixture, "dist-omitted/decks/sample/index.html");
    await expect(readFile(sample, "utf8")).resolves.toContain("Slide one");
  });

  // `unlisted` is the other half of the pair: `published: false` removes the
  // page, `unlisted: true` keeps it at its URL and takes it out of the
  // indexes instead — a link you can hand out, that search doesn't surface.
  it("builds an unlisted:true deck but marks it noindex and pagefind-ignored", async () => {
    const built = resolve(fixture, "dist-omitted/decks/hidden/index.html");
    const doc = parseHTML(await readFile(built, "utf8")).document;
    expect(doc.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex");
    expect(doc.body.getAttribute("data-pagefind-ignore")).toBe("all");
  });

  it("leaves a listed deck indexable", async () => {
    expect(configured.querySelector('meta[name="robots"]')).toBeNull();
    expect(configured.body.hasAttribute("data-pagefind-ignore")).toBe(false);
  });

  it("mounts the injected route at a normalized custom prefix", async () => {
    expect(remounted.querySelector(".reveal .slides section")?.textContent).toContain("Slide one");
    const custom = resolve(fixture, "dist-remounted/lectures/sample/index.html");
    await expect(readFile(custom, "utf8")).resolves.toContain('class="reveal"');
  });
});

import { type ChildProcess, spawn } from "node:child_process";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { collectIncludePaths } from "../src/vite-plugin-watch-includes.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const fixturesDir = path.join(__dirname, "fixtures");
const fixturesDeckPath = path.join(fixturesDir, "fixture.deck.mdx");
const partialPath = path.join(fixturesDir, "includes", "partial.mdx");
const mainPath = path.join(fixturesDir, "includes", "main.mdx");

describe("collectIncludePaths", () => {
  it("returns the absolute path of a single include", () => {
    const source = "# Header\n\n{/* @include ./includes/partial.mdx */}\n";
    expect(collectIncludePaths(source, fixturesDeckPath)).toEqual([partialPath]);
  });

  it("recurses into nested includes", () => {
    const source = "{/* @include ./includes/main.mdx */}\n";
    expect(collectIncludePaths(source, fixturesDeckPath)).toEqual([mainPath, partialPath]);
  });

  it("ignores non-.mdx include paths", () => {
    const source = "{/* @include ./includes/partial.md */}\n";
    expect(collectIncludePaths(source, fixturesDeckPath)).toEqual([]);
  });

  it("returns the path for missing includes (so they're still watched)", () => {
    const source = "{/* @include ./does-not-exist.mdx */}\n";
    expect(collectIncludePaths(source, fixturesDeckPath)).toEqual([
      path.join(fixturesDir, "does-not-exist.mdx"),
    ]);
  });

  it("returns empty for source without include directives", () => {
    expect(collectIncludePaths("# Heading\n\nNo directives.\n", fixturesDir)).toEqual([]);
  });

  it("deduplicates the same include referenced twice", () => {
    const source =
      "{/* @include ./includes/partial.mdx */}\n\n{/* @include ./includes/partial.mdx */}\n";
    expect(collectIncludePaths(source, fixturesDeckPath)).toEqual([partialPath]);
  });

  it("ignores non-include MDX flow expressions", () => {
    const source = "{/* notes: speaker note */}\n{/* _class: banner */}\n";
    expect(collectIncludePaths(source, fixturesDeckPath)).toEqual([]);
  });
});

async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((ok) => probe.listen(0, ok));
  const address = probe.address();
  await new Promise((ok) => probe.close(ok));
  if (typeof address !== "object" || !address) throw new Error("no port");
  return address.port;
}

describe("include watching in the dev server", () => {
  const repoRoot = path.resolve(__dirname, "..");
  const site = path.join(fixturesDir, "dev-site");
  const partial = path.join(site, "src/decks/partial.mdx");
  const astroBin = path.resolve(
    path.dirname(createRequire(import.meta.url).resolve("astro/package.json")),
    "bin/astro.mjs",
  );
  let server: ChildProcess | undefined;
  let deckUrl = "";
  let log = "";

  // The partial's notes and comment fences are consumed by the deck's plugins
  // when it is spliced in; compiled on its own, they would reach Shiki.
  const fence = "```";
  const partialSource = (marker: string) =>
    [
      marker,
      "",
      `${fence}notes`,
      "PARTIAL-NOTE",
      fence,
      "",
      `${fence}comment`,
      "authoring comment",
      fence,
      "",
    ].join("\n");

  async function served(): Promise<string> {
    const res = await fetch(deckUrl).catch(() => null);
    return res?.ok ? res.text() : "";
  }

  async function until(predicate: (html: string) => boolean): Promise<string> {
    let html = "";
    for (let i = 0; i < 100; i++) {
      html = await served();
      if (predicate(html)) return html;
      await new Promise((r) => setTimeout(r, 200));
    }
    return html;
  }

  beforeAll(async () => {
    // The injected route names its entrypoint by package specifier.
    await mkdir(path.join(site, "node_modules"), { recursive: true });
    await symlink(repoRoot, path.join(site, "node_modules/astromotion"), "dir").catch((err) => {
      if (err.code !== "EEXIST") throw err;
    });
    await writeFile(partial, partialSource("PARTIAL-BEFORE"));
    // As in base-path-build.test.ts, Vitest's env vars would override the
    // fixture's own config in the child; with VITEST set, Astro also skips
    // its dev-server middleware and serves no pages.
    const env = { ...process.env };
    for (const key of ["BASE_URL", "MODE", "DEV", "PROD", "SSR", "NODE_ENV", "VITEST"]) {
      delete env[key];
    }
    const port = await freePort();
    deckUrl = `http://localhost:${port}/decks/watched/`;
    server = spawn(process.execPath, [astroBin, "dev", "--ignore-lock", "--port", String(port)], {
      cwd: site,
      detached: true,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    for (const stream of [server.stdout, server.stderr]) {
      stream?.on("data", (chunk) => (log += chunk));
    }
  }, 30_000);

  afterAll(async () => {
    if (server?.pid) process.kill(-server.pid, "SIGTERM");
    await rm(partial, { force: true });
    await rm(path.join(site, ".astro"), { recursive: true, force: true });
  });

  it("serves the edited partial after a change", async () => {
    expect(await until((html) => html.includes("PARTIAL-BEFORE"))).toContain("PARTIAL-BEFORE");
    await writeFile(partial, partialSource("PARTIAL-AFTER"));
    expect(await until((html) => html.includes("PARTIAL-AFTER"))).toContain("PARTIAL-AFTER");
  }, 60_000);

  it("renders the partial's notes in the deck and compiles no standalone partial", async () => {
    const html = await until((html) => html.includes("PARTIAL-NOTE"));
    expect(html).toContain('<aside class="notes"');
    expect(html).not.toContain("authoring comment");
    expect(log).not.toContain("[Shiki]");
  });
});

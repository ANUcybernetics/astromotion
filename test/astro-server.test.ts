import { createServer } from "node:net";
import { rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freePort, startAstroServer } from "../src/astro-server.mjs";

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "fixtures/server-site");

// The bins' own server must never land on a port other than the one they
// drive: a site's `astro dev` usually holds the default, and Vite's answer to a
// taken port is to move to the next one.
describe("the bins' Astro server", () => {
  const vitest = process.env.VITEST;

  // As in vite-plugin-watch-includes.test.ts: with VITEST set, Astro skips its
  // dev-server middleware and serves no pages. The server runs in this process,
  // so the variable goes from this process.
  beforeAll(() => {
    delete process.env.VITEST;
  });

  afterAll(async () => {
    process.env.VITEST = vitest;
    await rm(path.join(site, ".astro"), { recursive: true, force: true });
  });

  it("serves the site on the free port it picked", async () => {
    const server = await startAstroServer("dev", { root: site });
    try {
      const res = await fetch(`http://localhost:${server.port}/`);
      expect(await res.text()).toContain("server-site");
    } finally {
      await server.stop();
    }
  }, 60_000);

  it("fails on a taken port rather than moving to another", async () => {
    const port = await freePort();
    const holder = createServer();
    await new Promise<void>((ok) => holder.listen(port, "localhost", ok));
    try {
      await expect(startAstroServer("dev", { root: site, port })).rejects.toThrow(/in use/);
    } finally {
      await new Promise((ok) => holder.close(ok));
    }
  }, 60_000);
});

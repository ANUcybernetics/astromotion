import { execFile, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ghostscriptSupported } from "../src/pdf-compress.mjs";

const execFileAsync = promisify(execFile);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const site = path.join(repoRoot, "test/fixtures/pdf-site");
const bin = path.join(repoRoot, "scripts/deck-pdf.mjs");

// Page objects and media boxes in a raw Chrome PDF, which writes both as plain
// dictionaries outside its compressed streams.
function pdfPages(pdf: string): string[] {
  return Array.from(pdf.matchAll(/\/Type\s*\/Page\b[^]*?\/MediaBox\s*\[([^\]]*)\]/g), (m) =>
    m[1].trim().split(/\s+/).map(Number).join(" "),
  );
}

// The whole of `astromotion-pdf --slides` against a real build and a real
// Chrome: the fixture deck is a background slide, a slide with two fragments
// and speaker notes, and a code slide.
describe("astromotion-pdf --slides", () => {
  let out = "";
  let pdf = "";

  beforeAll(async () => {
    // The injected route names its entrypoint by package specifier.
    await mkdir(path.join(site, "node_modules"), { recursive: true });
    await symlink(repoRoot, path.join(site, "node_modules/astromotion"), "dir").catch((err) => {
      if (err.code !== "EEXIST") throw err;
    });
    out = await mkdtemp(path.join(tmpdir(), "astromotion-pdf-"));
    // As in base-path-build.test.ts: Vitest's variables would override the
    // fixture's own config in the build, and with VITEST set Astro serves no
    // pages. Chrome's sandbox is off as in video-canvas.test.ts.
    const env = { ...process.env };
    for (const key of ["BASE_URL", "MODE", "DEV", "PROD", "SSR", "NODE_ENV", "VITEST"]) {
      delete env[key];
    }
    env.ASTROMOTION_CHROME_ARGS = [env.ASTROMOTION_CHROME_ARGS, "--no-sandbox"]
      .filter(Boolean)
      .join(",");
    await execFileAsync(
      process.execPath,
      [bin, "sample", path.join(out, "deck.pdf"), "--no-compress"],
      {
        cwd: site,
        env,
      },
    );
    pdf = (await readFile(path.join(out, "deck.pdf"))).toString("latin1");
  }, 180_000);

  afterAll(async () => {
    await rm(out, { recursive: true, force: true });
    for (const dir of ["dist", ".astro"]) {
      await rm(path.join(site, dir), { recursive: true, force: true });
    }
  });

  it("prints a page per slide and per fragment step, and no notes pages", () => {
    expect(pdfPages(pdf)).toHaveLength(1 + 3 + 1);
  });

  it("prints every page at the 1280x720 canvas size", () => {
    for (const box of pdfPages(pdf)) expect(box).toBe("0 0 960 540");
  });
});

const gsVersion = spawnSync("gs", ["--version"], { encoding: "utf8" });
const haveGhostscript = gsVersion.status === 0 && ghostscriptSupported(gsVersion.stdout);

// The fixture's `tiny` deck is one background slide, a capture of about 1 KB
// that Ghostscript can only grow, by its fixed overhead.
describe.skipIf(!haveGhostscript)("astromotion-pdf on a deck too small to compress", () => {
  let out = "";
  let stdout = "";

  beforeAll(async () => {
    await mkdir(path.join(site, "node_modules"), { recursive: true });
    await symlink(repoRoot, path.join(site, "node_modules/astromotion"), "dir").catch((err) => {
      if (err.code !== "EEXIST") throw err;
    });
    out = await mkdtemp(path.join(tmpdir(), "astromotion-pdf-"));
    const env = { ...process.env };
    for (const key of ["BASE_URL", "MODE", "DEV", "PROD", "SSR", "NODE_ENV", "VITEST"]) {
      delete env[key];
    }
    env.ASTROMOTION_CHROME_ARGS = [env.ASTROMOTION_CHROME_ARGS, "--no-sandbox"]
      .filter(Boolean)
      .join(",");
    ({ stdout } = await execFileAsync(process.execPath, [bin, "tiny", path.join(out, "deck.pdf")], {
      cwd: site,
      env,
    }));
  }, 180_000);

  afterAll(async () => {
    await rm(out, { recursive: true, force: true });
    for (const dir of ["dist", ".astro"]) {
      await rm(path.join(site, dir), { recursive: true, force: true });
    }
  });

  it("exits cleanly and keeps the raw capture as the output", async () => {
    expect(stdout).toContain("kept the raw capture");
    expect(await readdir(out)).toEqual(["deck.pdf"]);
    const pdf = (await readFile(path.join(out, "deck.pdf"))).toString("latin1");
    expect(pdf).not.toContain("Ghostscript");
    expect(pdfPages(pdf)).toHaveLength(1);
  });
});

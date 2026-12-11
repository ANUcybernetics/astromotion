#!/usr/bin/env node
// Export an astromotion deck to PDF.
//
// Pipeline: astro build -> astro preview -> headless Chrome prints Reveal's
// print view (?print-pdf) -> Ghostscript compression (on by default: the raw
// capture embeds every background at source resolution, so a deck with
// full-bleed images lands at 100 MB+; the settings and the Ghostscript version
// floor are explained in src/pdf-compress.mjs).
//
// Every mode prints the same view. --slides is the deck as projected, a page
// per fragment step; --notes adds Reveal's `showNotes=separate-page`, so each
// slide is followed by its speaker-notes page; --handout imposes that material
// three rows to a landscape A4 page with each slide beside its own notes.
// Chrome is driven through puppeteer-core, an optional peer dependency your
// project must install to export at all.
//
// Several modes may be asked for at once, and then share the one `astro build`
// and preview server. Each mode still prints and compresses separately.
//
// Usage: astromotion-pdf <slug> [output.pdf] [options]
//   --prefix=/decks   route prefix the site serves decks under
//   --port=4400       preview server port (default: a free one the OS picks)
//   --no-compress     skip Ghostscript and keep the raw Chrome PDF
//   --slides          the projection deck (the default when no mode is named;
//                     name it explicitly to ask for it alongside another mode)
//   --notes           presenter guide: slides + interleaved speaker-notes
//                     pages (default output <slug>-notes.pdf)
//   --handout         lectern handout: three slide-and-notes rows to a
//                     landscape A4 page (default output <slug>-handout.pdf)
//
// Each mode flag also takes its own output path --- `--notes=guide.pdf` ---
// which is how a multi-mode run names its files. The positional output path
// names one file, so it is only accepted when one mode was asked for.
//
// Environment:
//   ASTROMOTION_CHROME_PATH  Chrome/Chromium binary (overrides discovery)
//   ASTROMOTION_CHROME_ARGS  comma-separated Chrome flags, e.g. "--no-sandbox"
//                            (needed in containers and some Linux setups)

import { spawnSync } from "node:child_process";
import { renameSync, statSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";

import { startAstroServer } from "../src/astro-server.mjs";
import { findChrome, chromeArgs as resolveChromeArgs } from "../src/chrome.mjs";
import { ghostscriptArgs, ghostscriptSupported, MIN_GHOSTSCRIPT } from "../src/pdf-compress.mjs";
import { resolveModes } from "../src/pdf-modes.mjs";

const args = process.argv.slice(2);
const flags = args.filter((a) => a.startsWith("--"));
const positional = args.filter((a) => !a.startsWith("--"));
const flagValue = (name) =>
  flags
    .find((f) => f.startsWith(`--${name}=`))
    ?.split("=")
    .slice(1)
    .join("=");

const slug = positional[0];
if (!slug) {
  console.error(
    "Usage: astromotion-pdf <slug> [output.pdf] [--prefix=/decks] [--port=4400]" +
      " [--no-compress] [--slides[=path]] [--notes[=path]] [--handout[=path]]",
  );
  process.exit(1);
}

// Which artefacts this run produces, and where each goes (src/pdf-modes.mjs).
const {
  modes,
  outputs,
  error: modeError,
} = resolveModes({
  flags,
  positionalOutput: positional[1],
  slug,
  flagValue,
  resolvePath: resolve,
});
if (modeError) {
  console.error(`✗ ${modeError}`);
  process.exit(1);
}
const compress = !flags.includes("--no-compress");
const prefix = (flagValue("prefix") ?? "/decks").replace(/\/+$/, "");
const portFlag = flagValue("port");
const port = portFlag === undefined ? undefined : Number(portFlag);
if (port !== undefined && !(Number.isInteger(port) && port > 0 && port < 65536)) {
  console.error("✗ --port must be a port number");
  process.exit(1);
}

function run(command, cmdArgs) {
  const result = spawnSync(command, cmdArgs, { stdio: "inherit" });
  if (result.status !== 0) {
    console.error(`\n✗ ${command} failed (exit ${result.status})`);
    process.exit(result.status ?? 1);
  }
}

// Checked before the build so an unusable Ghostscript fails in seconds, not
// after the capture. Missing, the export keeps the raw capture (large but
// correct); too old, it would write a file with overlays silently missing.
let ghostscriptVersion;
if (compress) {
  const gs = spawnSync("gs", ["--version"], { encoding: "utf8" });
  if (gs.status !== 0) {
    console.warn("⚠ Ghostscript not found; keeping the uncompressed PDF.");
  } else if (!ghostscriptSupported(gs.stdout)) {
    console.error(
      `✗ Ghostscript ${gs.stdout.trim()} is too old to compress decks (${MIN_GHOSTSCRIPT} or later is\n` +
        "  needed; older versions drop translucent overlays). Upgrade it, or pass --no-compress.",
    );
    process.exit(1);
  } else {
    ghostscriptVersion = gs.stdout.trim();
  }
}

// Checked before the build too, so a missing browser fails in seconds.
// puppeteer-core is an optional peer: a site that never exports PDFs should
// not have to carry it.
let puppeteer;
try {
  ({ default: puppeteer } = await import("puppeteer-core"));
} catch {
  console.error(
    "✗ astromotion-pdf needs puppeteer-core (an optional peer dependency).\n" +
      "  Install it in your project:  pnpm add -D puppeteer-core",
  );
  process.exit(1);
}
const chromePath = findChrome();
if (!chromePath) {
  console.error(
    "✗ No Chrome or Chromium found. Install one, or point ASTROMOTION_CHROME_PATH\n" +
      "  at a binary, or fetch one with:  npx puppeteer browsers install chrome",
  );
  process.exit(1);
}
console.log(`Using browser: ${chromePath}`);

console.log("Building site...");
run("npx", ["astro", "build"]);

// The preview server runs in-process on a free port (see
// src/astro-server.mjs), so a server the site already has keeps running and is
// never the one captured.
let server;
try {
  server = await startAstroServer("preview", { root: process.cwd(), port });
} catch (error) {
  console.error(`✗ The preview server failed to start: ${error.message}`);
  process.exit(1);
}
const url = `http://localhost:${server.port}${prefix}/${slug}/`;
const response = await fetch(url).catch((error) => ({ ok: false, status: error.message }));
if (!response.ok) {
  console.error(`✗ No deck at ${url} (${response.status}); check the slug and --prefix.`);
  process.exit(1);
}
// `astromotion-export` marks the page as an export (`data-astromotion-export`
// on <html>), for theme/print.css and any deck that styles its PDF.
const exportUrl = `${url}?astromotion-export`;

const chromeArgs = resolveChromeArgs();

// Every mode loads Reveal's print view and lets Chrome print it.
// `preferCSSPageSize: true` is essential --- the page size comes from a CSS
// `@page` rule (Reveal's own `1280px 720px` for --slides and --notes, the
// landscape A4 the handout swaps in for it), and letting Chrome letterbox that
// onto its default paper drifts every page break (see theme/print.css).
//
// `prepare` runs in the page once it has settled and before the print, and is
// where --handout rewrites the DOM.
async function printWithChrome(rawOutput, query, prepare) {
  const printUrl = `${exportUrl}&print-pdf${query}`;
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    args: chromeArgs,
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
    // networkidle0 waits for every slide's assets (the print view renders the
    // whole deck at once); a deck with a long-polling embed may never go
    // idle, so a timeout degrades to a warning rather than aborting.
    try {
      await page.goto(printUrl, { waitUntil: "networkidle0", timeout: 60_000 });
    } catch {
      console.warn("⚠ Page never went network-idle; printing anyway.");
    }
    await page.evaluate(() => document.fonts.ready);
    // Backgrounds and late layout work have no load event to await.
    await new Promise((r) => setTimeout(r, 5000));
    if (prepare) await page.evaluate(prepare);
    await page.pdf({
      path: rawOutput,
      preferCSSPageSize: true,
      printBackground: true,
      timeout: 300_000,
    });
  } finally {
    await browser.close();
  }
}

// Reveal's default `pdfSeparateFragments` prints a page per fragment step, so
// the deck steps through its builds as it does when projected.
function captureSlides(rawOutput) {
  console.log("Printing slides with headless Chrome...");
  return printWithChrome(rawOutput, "");
}

const NOTES = "&showNotes=separate-page";

function captureNotes(rawOutput) {
  console.log("Printing slides + notes with headless Chrome...");
  return printWithChrome(rawOutput, NOTES);
}

// The handout is the notes print view re-imposed: Reveal leaves `.slides`
// holding a flat run of `.pdf-page` elements, each followed by the
// `.speaker-notes-pdf` page for that slide (a slide without notes gets none),
// and this pairs them up into rows that theme/print.css lays out three to a
// landscape A4 page.
//
// `pdfSeparateFragments=false` is what makes the pairing one row per slide:
// left on, Reveal emits a page per fragment step and hangs the notes off the
// first of them, so a slide with a three-step build would take four rows, one
// carrying the notes and three blank beside a nearly identical thumbnail. Off,
// each slide prints once with its build complete --- which is what a lectern
// copy wants anyway.
function captureHandout(rawOutput) {
  console.log("Printing handout with headless Chrome...");
  return printWithChrome(rawOutput, `${NOTES}&pdfSeparateFragments=false`, () => {
    const slides = document.querySelector(".reveal .slides");
    const children = [...slides.children];

    // The canvas size has to be read before the rewrite: `.pdf-page` gets its
    // width from filling `.slides`, so once it sits in a thumbnail box it
    // would measure 88mm rather than the deck's own 1280px.
    const first = children.find((el) => el.classList.contains("pdf-page"));
    if (!first) throw new Error("handout: the print view produced no slide pages");
    const canvasWidth = first.offsetWidth;
    const canvasHeight = first.offsetHeight;

    const boxes = [];
    for (let i = 0; i < children.length; i++) {
      const slide = children[i];
      if (!slide.classList.contains("pdf-page")) continue;

      const row = document.createElement("div");
      row.className = "astromotion-handout-row";
      slides.insertBefore(row, slide);

      const box = document.createElement("div");
      box.className = "astromotion-handout-slide";
      row.appendChild(box);
      box.appendChild(slide);
      slide.style.width = `${canvasWidth}px`;
      slide.style.height = `${canvasHeight}px`;
      boxes.push(box);

      const next = children[i + 1];
      const notes = next?.classList.contains("speaker-notes-pdf")
        ? next
        : Object.assign(document.createElement("div"), {
            className: "speaker-notes speaker-notes-pdf",
          });
      // A stand-in for a slide with no notes still needs the attribute the
      // notes styles key off, so the empty cell measures like a full one.
      notes.setAttribute("data-layout", "separate-page");
      row.appendChild(notes);
      if (notes === next) i++;
    }

    document.documentElement.classList.add("astromotion-handout");

    // Reveal sizes the printed page by injecting `@page { size: <slide> }`
    // into a <style> element; the handout is landscape A4, so drop that rule
    // and write our own. Only Reveal's rule matches: the deck's own CSS
    // arrives as a linked stylesheet, and this is the one @page in the
    // document that names a size.
    for (const style of document.head.querySelectorAll("style")) {
      if (/@page\s*\{[^}]*\bsize\b/.test(style.textContent)) style.remove();
    }
    const pageRule = document.createElement("style");
    pageRule.textContent = "@page { size: A4 landscape; margin: 10mm; }";
    document.head.appendChild(pageRule);

    // The thumbnail's width is set in millimetres by the stylesheet and the
    // canvas is in pixels, so the scale between them can only be measured, and
    // only once the row is laid out. The height then has to be written back as
    // a definite length rather than left to `aspect-ratio`: a grid item with an
    // auto height stretches to the row, and Chrome resolves that stretch
    // differently when paginating than it does on screen.
    const scale = boxes[0].getBoundingClientRect().width / canvasWidth;
    document.documentElement.style.setProperty("--astromotion-handout-slide-scale", `${scale}`);
    for (const box of boxes) box.style.height = `${canvasHeight * scale}px`;
  });
}

// Ghostscript's output carries about 1.7 KB of its own (measured: +1.7 KB on
// 1 KB captures of an empty and a background-only slide); 4 KB leaves margin.
const GHOSTSCRIPT_FIXED_OVERHEAD = 4096;

const mb = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`;

const captures = { slides: captureSlides, notes: captureNotes, handout: captureHandout };

// If we're compressing, the capture writes a raw file we hand to Ghostscript;
// the caller only ever sees the mode's own output path.
const rawOutputs = Object.fromEntries(
  modes.map((m) => [m, compress ? `${outputs[m]}.raw.pdf` : outputs[m]]),
);

// Capture every mode against the one preview server, then take the server
// down: it exists for the captures and nothing after them needs it.
for (const mode of modes) {
  await captures[mode](rawOutputs[mode]);
}

await server.stop();

if (ghostscriptVersion) {
  for (const mode of modes) {
    const output = outputs[mode];
    const rawOutput = rawOutputs[mode];
    console.log(`Compressing ${mode} with Ghostscript...`);
    run("gs", ghostscriptArgs(rawOutput, output));
    // Compression shrinks a Chrome capture of any real size. A bigger file
    // means Ghostscript rasterised the page content instead of carrying it
    // over, which has come with lost overlays each time it has happened, so
    // discard it and keep the raw capture to inspect. A deck of a few KB has
    // nothing to compress and grows by Ghostscript's fixed overhead, so growth
    // within that is not a failure: the raw capture is the output.
    const before = statSync(rawOutput).size;
    const after = statSync(output).size;
    if (after > before && after - before <= GHOSTSCRIPT_FIXED_OVERHEAD) {
      unlinkSync(output);
      renameSync(rawOutput, output);
      console.log(
        `Ghostscript would grow the ${mode} PDF from ${String(before)} to ${String(after)} bytes; kept the raw capture.`,
      );
      continue;
    }
    if (after > before) {
      unlinkSync(output);
      console.error(
        `\n✗ Ghostscript ${ghostscriptVersion} grew the ${mode} PDF from ${mb(before)} to ${mb(after)}.\n` +
          `  It has rasterised the pages rather than compressing them. The raw capture is at\n` +
          `  ${rawOutput} (or pass --no-compress to keep it as the output).`,
      );
      process.exit(1);
    }
    unlinkSync(rawOutput);
  }
} else if (compress) {
  for (const mode of modes) renameSync(rawOutputs[mode], outputs[mode]);
}

console.log(`\n${modes.map((m) => `✓ Wrote ${outputs[m]}`).join("\n")}`);

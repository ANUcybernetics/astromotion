import { glob, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { parseHTML } from "linkedom";

export interface DeckViolation {
  page: string;
  rule: string;
  detail: string;
}

export interface DeckPage {
  file: string;
  html: string;
}

/** Identify built decks by their Reveal wrapper rather than their route: a
 * consumer can mount decks at any prefix. */
export async function collectDeckPages(distDir: string): Promise<DeckPage[]> {
  const decks: DeckPage[] = [];
  for await (const path of glob("**/*.html", { cwd: distDir })) {
    const file = join(distDir, path);
    const html = await readFile(file, "utf-8");
    if (!html.includes("reveal")) continue;
    const { document } = parseHTML(html);
    if (document.querySelector(".reveal .slides")) decks.push({ file, html });
  }
  return decks;
}

export function checkDeckHtml(html: string, page: string): DeckViolation[] {
  const { document } = parseHTML(html);
  const violations: DeckViolation[] = [];

  const reveal = document.querySelector(".reveal");
  if (!reveal) {
    violations.push({ page, rule: "reveal-wrapper", detail: "Missing .reveal container" });
    return violations;
  }

  const slidesContainer = reveal.querySelector(".slides");
  if (!slidesContainer) {
    violations.push({
      page,
      rule: "slides-wrapper",
      detail: "Missing .slides container inside .reveal",
    });
    return violations;
  }

  const sections = slidesContainer.querySelectorAll(":scope > section");
  if (sections.length === 0) {
    violations.push({ page, rule: "no-slides", detail: "Deck has no <section> slides" });
    return violations;
  }

  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];
    const slideLabel = `slide ${i + 1}`;

    const bg = section.querySelector(".slide-bg");
    if (bg && !(bg.getAttribute("style") ?? "").includes("background-image")) {
      violations.push({
        page,
        rule: "bg-missing-image",
        detail: `${slideLabel}: .slide-bg has no background-image style`,
      });
    }

    const split = section.querySelector(".split-layout");
    if (split) {
      if (!split.querySelector(".split-content")) {
        violations.push({
          page,
          rule: "split-missing-content",
          detail: `${slideLabel}: .split-layout missing .split-content`,
        });
      }
      if (!split.querySelector(".split-image")) {
        violations.push({
          page,
          rule: "split-missing-image",
          detail: `${slideLabel}: .split-layout missing .split-image`,
        });
      }
    }

    for (const pre of section.querySelectorAll("pre.astro-code")) {
      if (!pre.querySelector("code")) {
        violations.push({
          page,
          rule: "shiki-missing-code",
          detail: `${slideLabel}: <pre class="astro-code"> has no <code> child`,
        });
      }
    }

    const qr = section.querySelector(".qr-code");
    if (qr && !qr.querySelector("svg")) {
      violations.push({
        page,
        rule: "qr-missing-svg",
        detail: `${slideLabel}: .qr-code has no <svg> element`,
      });
    }
  }

  return violations;
}

export async function checkDecks(
  distDir: string,
): Promise<{ checked: number; violations: DeckViolation[] }> {
  const deckPages = await collectDeckPages(distDir);
  const violations: DeckViolation[] = [];

  for (const { file, html } of deckPages) {
    const page = "/" + relative(distDir, file).replace(/index\.html$/, "");
    violations.push(...checkDeckHtml(html, page));
  }

  return { checked: deckPages.length, violations };
}

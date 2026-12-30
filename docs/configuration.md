# Configuration

## Options

```ts
astromotion({
  theme: "./src/my-theme.css", // custom theme CSS, relative to the project root (default: built-in black theme)
  injectRoutes: true, // inject /decks/[...slug] route (default: true)
  routePrefix: "/decks", // mount the injected route elsewhere, e.g. /lectures
  checkStructure: true, // verify generated deck markup after builds (default: true)
  fontVariables: ["--font-deck"], // cssVariable names from astro.config's `fonts` to put in every deck head (default: all of them)
  head: "./src/components/DeckHeadExtra.astro", // component rendered at the end of every deck head (see "Head assets")
});
```

Use `routePrefix` when only the public mount point differs. If you set
`injectRoutes: false`, you'll need to create your own route pages; see
`pages/[...slug].astro` in this package for the reference implementation.

After a production build, astromotion checks every generated Reveal deck for the
wrapper, slide, background, split-layout, highlighted-code and QR structures
that its renderer should produce. A site with published source decks but no
built deck pages gets a warning rather than a report that zero decks passed. Set
`checkStructure: false` only when another build integration runs an equivalent
check.

## Head assets

Deck pages are injected routes, so their `<head>` comes from astromotion and
your layout has no part in it. These options fill it:

```js
astromotion({
  favicon: "/favicon.svg", // omit and no <link rel="icon"> is emitted
  ogImage: "/og-image.png", // omit and the og:/twitter: image tags are omitted
  ogImageAlt: "The course logo on a navy background", // alt text for ogImage; optional
});
```

`favicon` and `ogImage` take a path served by your site (typically from
`public/`), or an absolute URL, and are resolved against the site's `base`, so
they stay correct on a site deployed under a subpath. Nothing is emitted for an
option you leave unset, because a dangling icon or social-card URL is worse than
none.

`ogImageAlt` is the alt text for `ogImage`. Decks that use `ogImage` emit it as
`og:image:alt` and `twitter:image:alt`. It is ignored when `ogImage` is unset,
and it never goes with a deck's own `image` (see
[Frontmatter](writing-slides.md#frontmatter)).

Anything else your site puts in every `<head>`, such as an analytics snippet,
goes in a component named by the `head` option:

```js
astromotion({
  head: "./src/components/DeckHeadExtra.astro", // resolved against the project root
});
```

It renders at the end of every deck's `<head>`. On a site with `security.csp`,
the component registers hashes for any inline scripts it emits.

## Slide events

Each deck dispatches an `astromotion:slidechange` event on `document` for the
slide it opens on and after every slide change, so a script in the `head`
component can follow the deck:

```js
document.addEventListener("astromotion:slidechange", (e) => {
  const { index, total, id, title } = e.detail;
  // index is one-based, as in the #/n URL hash; title is the first heading's text
});
```

The speaker view's preview frames and the print and export views (`?print-pdf`,
`?astromotion-export`) dispatch nothing, so a listener sees only the slides
someone is actually looking at.

## Reveal.js configuration

The integration configures Reveal.js with these options:

- 1280×720 slide dimensions, no margin
- linear navigation (no 2D grid) with no on-screen controls
- hash-based URLs with 1-based indexing (`#/1`, `#/2`, etc.)
- no transitions between slides
- CSS grid display with centering (so `place-content: center` works in your
  theme CSS)
- `viewDistance: 10` for preloading nearby slides

These are hardcoded in the catch-all route, so you can't currently configure
them. If you need different settings, set `injectRoutes: false` and write your
own route.

## Deck listing page

The integration doesn't inject a listing page since it would need your site's
layout. Create your own at `src/pages/decks/index.astro`:

```astro
---
import YourLayout from "../../layouts/YourLayout.astro";
import { parseDeckFrontmatter } from "astromotion";
import fs from "node:fs";
import path from "node:path";

const decksDir = path.resolve("src/decks");
const decks = [];

for (const entry of fs.readdirSync(decksDir, { withFileTypes: true })) {
  if (entry.isDirectory()) {
    for (const file of fs.readdirSync(path.join(decksDir, entry.name))) {
      const match = file.match(/^(.+)\.deck\.mdx$/);
      if (!match) continue;
      const raw = fs.readFileSync(
        path.join(decksDir, entry.name, file),
        "utf-8",
      );
      const { data } = parseDeckFrontmatter(raw, entry.name);
      if (data.published === false || data.unlisted === true) continue;
      const slug =
        match[1] === "slides" ? entry.name : `${entry.name}/${match[1]}`;
      decks.push({
        slug,
        title: data.title ?? slug,
        description: data.description,
      });
    }
  } else if (entry.isFile()) {
    const match = entry.name.match(/^(.+)\.deck\.mdx$/);
    if (!match) continue;
    const raw = fs.readFileSync(path.join(decksDir, entry.name), "utf-8");
    const { data } = parseDeckFrontmatter(raw, match[1]);
    if (data.published === false || data.unlisted === true) continue;
    decks.push({
      slug: match[1],
      title: data.title ?? match[1],
      description: data.description,
    });
  }
}

decks.sort((a, b) => a.slug.localeCompare(b.slug));
---

<YourLayout title="Decks">
  <h1>Decks</h1>
  <ul>
    {decks.map((deck) => (
      <li>
        <a href={`/decks/${deck.slug}/`}>{deck.title}</a>
        {deck.description && <span> --- {deck.description}</span>}
      </li>
    ))}
  </ul>
</YourLayout>
```

## Package exports

The package exports:

- **`astromotion(options?)`** --- the Astro integration (this is what you use)
- **`deckRemarkPlugins`** --- the array of remark plugins in the correct order,
  exported for use when you manage `@astrojs/mdx` yourself
- **`parseDeckFrontmatter(raw, slug?)`** --- parse YAML frontmatter from a deck
  file (useful for listing pages), typed by the exported `DeckFrontmatter`
- **`deckToMarkdown(deckPath, options?)`** (from
  `astromotion/src/deck-text.mjs`) --- the [text export](export.md#text-export),
  as a function
- **`deckTextEntries(options?)`** --- every published deck as
  `{ url, title, description, body }`, for a site generator building a text
  index of the decks
- **`deckSlugFromPath(path)`** and **`DECKS_DIR`** --- the deck-path-to-route
  mapping the injected route uses, for anything else that needs it
- **`astromotion/video/motion.js`** --- a Web Animations motion engine for HTML
  video compositions rendered frame by frame, with a Canvas 2D layer
  (`video/canvas.js`); see `video/README.md`

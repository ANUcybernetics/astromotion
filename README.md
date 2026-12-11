# astromotion

Astro integration for markdown-authored slide decks powered by
[Reveal.js](https://revealjs.com), with a bit of [Marp](https://marp.app) syntax
mixed in.

This is shared in the spirit of openness and bonhomie, but it's really quite
idiosyncratic, and I don't expect anyone apart from
[me](https://github.com/benswift/) is going to find it useful.

### About the name

The name is a portmanteau of Astro + [Animotion](https://animotion.pages.dev).
Animotion (a Svelte wrapper around Reveal.js) was the original runtime, but it
was removed in favour of using Reveal.js directly --- the Svelte runtime and
SvelteKit shims weren't worth the cost when 98% of decks are pure markdown. The
name stuck because renaming a package used across several projects isn't worth
the churn.

## Install

```sh
npm install github:ANUcybernetics/astromotion
```

## Setup

In your `astro.config.ts`:

```js
import { defineConfig } from "astro/config";
import { astromotion, deckRemarkPlugins } from "astromotion";

export default defineConfig({
  markdown: { remarkPlugins: deckRemarkPlugins },
  integrations: [astromotion()],
});
```

The integration registers `@astrojs/mdx` when no other integration has already
done so. Add `deckRemarkPlugins` to Astro's shared markdown configuration (or
the theme option that owns that configuration); Astro exposes one processor, so
astromotion cannot safely retrofit plugins into an MDX integration another
integration has already registered. It also injects the `/decks/[...slug]`
catch-all route and resolves your theme CSS. Slides are server-rendered HTML by
default; interactive components opt in to client-side hydration per component
via Astro's `client:*` directives.

**Important:** deck pages must not use Astro's `<ClientRouter />` --- it
conflicts with Reveal.js keyboard navigation.

### Head assets

Deck pages are injected routes, so astromotion --- not your layout --- owns
their `<head>`. Two options fill it:

```js
astromotion({
  favicon: "/favicon.svg", // omit and no <link rel="icon"> is emitted
  ogImage: "/og-image.png", // omit and the og:/twitter: image tags are omitted
});
```

Both take a path served by your site (typically from `public/`), or an absolute
URL, and are resolved against the site's `base` --- so they stay correct on a
site deployed under a subpath. Nothing is emitted for an option you leave unset:
a dangling icon or social-card URL is worse than none.

Anything else your site puts in every `<head>`, such as an analytics snippet,
goes in a component named by the `head` option:

```js
astromotion({
  head: "./src/components/DeckHeadExtra.astro", // resolved against the project root
});
```

It renders at the end of every deck's `<head>`. On a site with `security.csp`,
the component registers hashes for any inline scripts it emits.

### Slide events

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

## Writing slides

Create `.deck.mdx` files in `src/decks/`:

```
src/decks/
  my-talk.deck.mdx             -> /decks/my-talk/
  assets/
    photo.jpg
```

Top-level files use the filename stem as the slug. Subdirectories also work ---
a file named `slides.deck.mdx` maps to the folder root URL, and other names
become sub-paths:

```
src/decks/
  my-series/
    slides.deck.mdx            -> /decks/my-series/
    bonus.deck.mdx             -> /decks/my-series/bonus/
```

### Frontmatter

Decks support YAML frontmatter with these fields:

```mdx
---
title: My Talk
description: A talk about things
image: /og-image.png
published: false
unlisted: true
---
```

All fields are optional. `title` falls back to the filename slug. `description`
defaults to "Slide deck". `image` overrides the integration's `ogImage` option
for this deck. These are used for the page `<title>` and Open Graph / Twitter
Card meta tags; when neither `image` nor `ogImage` is set, the social-image tags
are omitted.

`published` and `unlisted` are two different ways to keep a deck back, and they
compose. Absent, a deck is published and listed. `published: false` drops the
deck from a production build entirely --- no route, no HTML, nothing to
index --- while the dev server still serves it, so it is the flag for a deck
still being written. `unlisted: true` keeps the deck in the build at its own
URL, and takes it out of the indexes instead: the page emits
`<meta name="robots" content="noindex">` and carries
`data-pagefind-ignore="all"`, and `deckTextEntries()` skips it, so a link works
for whoever holds it while search engines, the site's own search and its text
index all pass it by. A deck a consumer lists somewhere --- a grid, a content
collection --- needs that listing to honour the flag too; astromotion only owns
the page. The parsed frontmatter type, `DeckFrontmatter` from
`astromotion/src/meta.ts`, carries both flags.

The spelling is shared with the wider family (`astro-theme-university` and
`astro-course-university` read `unlisted: true` on every content collection), so
one word means one thing across a site. The retired `listed: false` fails the
build rather than being ignored: a flag nobody reads would put the deck back
into every index without a word.

### Slide syntax

Slides are separated by `---` (thematic breaks). Each section becomes a
Reveal.js `<section>` element.

### Minimal example

````mdx
---
title: My Deck
---

import MyWidget from "../components/MyWidget.svelte";

# Hello

![bg](./photo.jpg)

---

## Slide with widget

<MyWidget client:visible prop="value" />

---

{/* _class: impact */}

**Big statement slide**

```notes
This is a speaker note, authored in markdown:

- a reminder
- another
```
````

### Directives

MDX does not support HTML comments. Directives use MDX expression comment
syntax:

- `{/* _class: name */}` --- set a CSS class on the enclosing slide (e.g.
  `impact`, `banner`, `quote`, `centered`, or any custom class your theme
  defines)
- `{/* _if: name */}` --- gate the slide on a URL query param: it is removed
  before Reveal.js initialises unless the deck URL carries `?name`, so slide
  numbers and `#/` hashes count only the slides that survive
- `{/* _id: name */}` --- put an `id` on the slide so Reveal.js can address it
  by name: a link to `#/name` (from anywhere in the deck, or from outside it)
  navigates to that slide, and the URL shows `#/name` rather than a slide number
  while it's on screen --- handy for a running-order or index slide whose
  entries jump to their sections
- `{/* _animate */}` --- flag the slide for Reveal.js
  [auto-animate](https://revealjs.com/auto-animate/): adjacent slides that both
  carry `_animate` smoothly tween matching elements (matched by `data-id`, or by
  text for headings/paragraphs) from one slide to the next. Use
  `{/* _animate: id */}` to scope independent sequences --- only slides whose
  ids match animate across their shared boundary.
- `{/* @include ./path.mdx */}` --- inline slides from another `.mdx` file (see
  Include directives below)

Every directive is a **single-line** comment. Prose about a slide --- speaker
notes, and notes to whoever edits the deck next --- goes in a fence instead (see
below), because a multi-line `{/* … */}` comment does not survive a formatter:
prettier's markdown printer escapes the `*` inside one, and astromotion rejects
them for that reason.

### Speaker notes and authoring comments

Prose _about_ a slide rather than on it goes in a fenced block, authored in
markdown:

````mdx
## Big statement slide

```notes
- open with the question, not the answer
- the *point* is the contrast with the [previous claim](#/claim)
```

```comment
Why this slide is the way it is, for whoever edits the deck next.
```
````

- ` ```notes ` --- presenter notes: rendered into
  `<aside class="notes" aria-hidden="true">` and visible in the Reveal.js
  speaker view (press **S**). Two fences on one slide read as one set of notes.
  To read them on a phone, add `?showNotes=true` to the deck URL: Reveal shows
  each slide's notes beneath it, and on a portrait screen the slide fits the
  width and the notes scroll in the rest. Swipe to change slides.
- ` ```comment ` --- authoring comments: stripped from the deck entirely, and
  surfaced again by `astromotion-text --comments`.

Fences rather than comments because no formatter reflows fence contents, at any
`proseWrap` setting --- so notes come back byte-identical from `pnpm format`,
and the deck stays valid MDX.

### Background images

Marp-inspired background image syntax:

- `![bg](./assets/photo.jpg)` --- full-bleed background
- `![bg contain](url)` / `![bg cover](url)` --- sizing
- `![bg left:50%](url)` / `![bg right:40%](url)` --- split layout (the
  percentage controls the image panel width)
- `![bg blur:5px brightness:0.7 saturate:1.5](url)` --- CSS filters (blur,
  brightness, and saturate can be combined freely)

Image paths must be relative to the deck file (e.g. `./assets/photo.jpg`).
Absolute paths like `/images/...` are not resolved and will 404 on subpath
deployments.

The build copies media under `src/decks/` (images, video, audio, captions, PDFs
and fonts) into the output verbatim, so a deck can link to it by URL. Nothing
else there is published: partials, components, scripts and data files stay build
input.

Deck pages work under a site's `security.csp`. Astro hashes the scripts it
bundles, and the one inline script astromotion adds to the deck `<head>`
registers its own hash, so a consumer needs no hand-written `hashes` entry.

### QR codes

```mdx
![qr](https://example.com)
```

Generates an SVG QR code at build time, with CSS animations on the modules (the
little squares morph and shift colour). The animations respect
`prefers-reduced-motion`. The URL is displayed as a clickable link beneath the
code.

### Include directives

Inline slides from another `.mdx` file:

```mdx
{/* @include ./shared-intro.mdx */}
```

Paths are relative to the current deck file. Included content participates in
slide splitting --- thematic breaks inside the included file create new slides.
Only `.mdx` files are supported; rename any `.md` partials to `.mdx` first. This
is handy for sharing common slides (acknowledgements, logos, boilerplate) across
multiple decks.

### Components

Import any component framework Astro supports (Svelte, React, Vue, Solid, etc.)
at the top of the file and use it directly in slide content. Hydration is opt-in
per component:

```mdx
import MyWidget from "../components/MyWidget.svelte";
import AnotherWidget from "../components/AnotherWidget.jsx";

---

## Slide with components

<MyWidget client:visible />
<AnotherWidget client:load prop="value" />
```

Available `client:*` directives:

- `client:load` --- hydrate immediately on page load
- `client:visible` --- hydrate when the component enters the viewport
- `client:only="svelte"` --- render only client-side (skip SSR entirely)
- No directive --- render as static HTML, no JavaScript

### Code blocks

Fenced code blocks get syntax highlighting at build time via
[Shiki](https://shiki.style), configured by the site's `@astrojs/mdx` and
`markdown.shikiConfig`. When astromotion registers mdx itself, the theme is
`vitesse-dark`.

### Smart typography

[Smartypants](https://www.npmjs.com/package/smartypants) runs on all slide
content, converting straight quotes to curly quotes, triple dashes to em dashes,
double dashes to en dashes, and triple dots to ellipsis characters.

## Theming

The default theme re-exports Reveal.js's built-in black theme. For custom
styling, create a CSS file and pass it to the integration:

```js
astromotion({ theme: "./src/decks/theme.css" });
```

Your theme CSS sets Reveal.js CSS variables and slide class styles. At a minimum
you'll want:

- **Reveal.js CSS variables** --- `--r-background-color`, `--r-main-color`,
  `--r-main-font`, `--r-main-font-size`, `--r-heading-color`,
  `--r-heading-font`, `--r-link-color`
- **Slide section base styles** --- padding, text-align, font-weight under
  `.reveal .slides section`
- **Slide classes** --- visual treatments for `banner`, `impact`, `quote`,
  `centered` (the classes available via `{/* _class: ... */}` directives)

### Structural classes reference

These classes are generated by the build pipeline and styled by the base theme.
Your custom theme layers on top:

| Class            | Purpose                                           |
| ---------------- | ------------------------------------------------- |
| `.slide-bg`      | Full-bleed background image (absolute positioned) |
| `.split-layout`  | Flex wrapper for split image/content slides       |
| `.split-image`   | Image panel in split layout (width set inline)    |
| `.split-content` | Content panel in split layout                     |
| `.qr-code`       | Container for generated QR code SVGs              |

### Sharing styles between your site and your decks

If your Astro site and your slide decks share a visual identity, extract the
common CSS custom properties into a shared file (e.g. `src/styles/common.css`)
and `@import` it from both your site's global stylesheet and your deck theme.

Keep context-specific things separate --- the website and decks have
fundamentally different rendering models (responsive layout vs a fixed 1280×720
viewport scaled to fill the screen), so root font size, layout tokens, and
Reveal.js `--r-*` variables should stay in their respective files.

### Font loading

The theme CSS should only _reference_ fonts (via `font-family`), not _load_
them. Use Astro's built-in font system in your `astro.config.ts`:

```js
export default defineConfig({
  fonts: [
    {
      name: "Your Font",
      cssVariable: "--font-your-font",
      provider: fontProviders.google(),
    },
  ],
});
```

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
wrapper, slide, background, split-layout, highlighted-code and QR structures its
renderer promises. A site with published source decks but no built deck pages
gets a warning instead of silently reporting that zero decks passed. Set
`checkStructure: false` only when another build integration owns an equivalent
check.

## Reveal.js configuration

The integration configures Reveal.js with these options:

- **1280×720** slide dimensions, no margin
- **linear navigation** (no 2D grid) with no on-screen controls
- **hash-based URLs** with 1-based indexing (`#/1`, `#/2`, etc.)
- **no transitions** between slides
- **CSS grid display** with centering (so `place-content: center` works in your
  theme CSS)
- **`viewDistance: 10`** for preloading nearby slides

These aren't currently configurable by the consumer --- they're hardcoded in the
catch-all route. If you need different settings, set `injectRoutes: false` and
write your own route.

## Keyboard help

Reveal's help overlay lists every key binding, astromotion's included, and **?**
brings it up. Since that only helps someone who already suspects there's help, a
small card appears by itself the first time a deck is loaded in a browser tab,
saying the page is a reveal.js deck, that **←** and **→** move through it, and
that **?** lists the rest. Any key, any click, or twelve seconds dismisses it;
because it isn't a real modal, the arrow key that dismisses it also advances the
slide.

That "first time" is per tab, not per browser: the flag lives in
`sessionStorage` keyed by the deck's path, so a reload doesn't re-show the card,
a second deck opened in the same tab gets its own showing, and a fresh tab is
treated as a fresh viewer. The speaker-notes view, the `?print-pdf` export view,
and any browser driven by automation (`navigator.webdriver`) never show it.

Themes can restyle the card through `--astromotion-hint-scrim`,
`--astromotion-hint-bg`, `--astromotion-hint-color`,
`--astromotion-hint-border`, `--astromotion-hint-radius`,
`--astromotion-hint-shadow`, `--astromotion-hint-padding`,
`--astromotion-hint-font-family`, `--astromotion-hint-font-size`,
`--astromotion-hint-kbd-bg` and `--astromotion-hint-kbd-edge`.

## Whiteboard

The whiteboard has two surfaces, and each key toggles its own (both are listed
on Reveal's help overlay, press **?**):

- **W** --- the opaque board the theme paints, for a diagram drawn from nothing.
- **⇧W** --- a transparent surface over the slide you're on, for marking up
  what's already there: circling a term, arrowing between two boxes, ticking off
  a list as the room works through it.

Pressing the other key crosses over without losing either drawing, and
**Escape** closes whichever is showing. Strokes are drawn with
[perfect-freehand](https://github.com/steveruizok/perfect-freehand), so they get
variable-width ink: real pressure when drawing with a stylus, and pressure
simulated from drawing speed with a mouse or trackpad.

The pen claims only the keys it needs --- the leading **digit keys** switch pen
colour and the next three pick the brush: fine, broad or laser (with the default
four-colour palette that's **1–4** for colour, **5–6** for size and **7** for
the laser, or click the toolbar buttons), plus **Z** to undo, **C** to clear and
**D** to save. Everything else belongs to the deck, so you can keep navigating
with the board up, and **F**, **S** and **B** still work.

None of these keys reach the pen while you're typing in a form field on a slide,
so a deck that collects input can still take a **w**.

The laser draws fine strokes in the current colour that fade on their own: they
hold for a moment after you lift the pen, then all of them fade together, so a
circle followed by an arrow goes as one gesture. Laser marks never join the
drawing --- undo skips them, a save leaves them out, and changing slide or
surface takes them away.

The two surfaces remember their ink differently, because they're used
differently. The board keeps one shared drawing until **C** clears it, so you
can flip back to the slides and return to it. Annotations belong to a slide:
navigate away and back and yours is still there, but closing the layer discards
the lot. Ink is positioned against the window rather than the slide, so resizing
mid-scribble moves it out of place --- fine for something that lives about as
long as the point being made, and the reason annotations aren't meant to be
kept. It's all in memory only: a reload discards it, and `?print-pdf` renders no
ink.

**D** saves what's on screen. From the board that's the board itself, composited
onto its surface colour and background image, as
`whiteboard-20260703-152410.png`. From an annotation it's the slide _with_ the
ink over it, as `annotation-3-1-20260703-152410.png` (the numbers are the
slide's, one-based, matching the deck's own `#/` hash). That one goes through
the browser's screen-capture picker, because nothing else reproduces a slide
faithfully --- so expect a share prompt on the first save, once per opened layer
rather than once per save, and choose this tab. Cancel it, or use a browser
without the API, and the ink alone is saved on a transparent background.

Consuming themes can restyle the board via four CSS custom properties:

- `--astromotion-wb-mode` --- `light` (the default) or `dark`. It picks which
  way round the board runs: a pale surface with near-black as the opening pen
  colour, or a near-black surface with pale ink. The mode also flips the toolbar
  chrome, so the swatches stay legible either way.
- `--astromotion-wb-bg` --- the board surface colour, overriding the mode's
  default (`#fcfcf9` light, `#131313` dark).
- `--astromotion-wb-bg-image` --- an image printed over that surface, sized like
  a `cover` background. It's the caller's job to supply artwork that suits the
  mode: a mostly-dark image for a dark board, a mostly-pale one for a light
  board. The image is composited into the saved PNG too, so a downloaded board
  looks like the one on screen (a cross-origin image needs CORS headers, or it
  is skipped and the export falls back to the surface colour). Use it for a URL
  that needs no bundler resolution --- a `public/` path, an absolute URL, a data
  URI; for an asset sitting beside your theme file, set `background-image`
  directly (see below).
- `--astromotion-wb-inks` --- a comma-separated colour list defining the pen
  palette, any length from one to six inks (the digit keys, minus the three the
  brushes claim), replacing the mode's built-in four-colour palette entirely.
  Any CSS colour syntax works, including `var()` references and legacy
  comma-form `rgb()`.

All but the last describe the board. The annotation surface is transparent by
definition, so it ignores the surface colour and image, takes the same ink
palette, and switches its toolbar to the dark chrome whatever the board's
mode --- it has to read against slide artwork rather than a surface the theme
chose.

Note that the mode only chooses the _defaults_: if your theme sets its own inks,
switching to `dark` won't recolour them, so set a pale first ink to match. For
example, ANU-flavoured inks on a light board:

```css
:root {
  --astromotion-wb-bg: var(--anu-white);
  --astromotion-wb-inks:
    var(--anu-dark-grey), var(--anu-gold), var(--anu-copper), var(--anu-teal);
}
```

and the same palette on a dark board carrying a bundled background image. The
image is set as a plain rule on `.astromotion-whiteboard` rather than through
the custom property, because a relative `url()` inside a custom property
resolves against wherever the `var()` is _used_ (astromotion's own CSS), not
where it's declared --- lightningcss rejects it outright as ambiguous. Declared
this way your bundler hashes and base-prefixes it like any other asset:

```css
:root {
  --astromotion-wb-mode: dark;
  --astromotion-wb-inks:
    var(--anu-white), var(--anu-gold), var(--anu-copper), var(--anu-teal);
}

.astromotion-whiteboard {
  background-image: url("./assets/whiteboard-bg.avif");
}
```

## Presenter clock

Press **T** while presenting to show a small 24-hour clock (`HH:MM`) in the
bottom-right corner, and **T** again to hide it (it's listed on Reveal's help
overlay, press **?**). It's for the presenter's own glance at the time when
Reveal's speaker view isn't on a second screen, so it's deliberately quiet ---
white on a translucent scrim, at a fixed size outside the scaled slide
canvas --- and it starts hidden, so a deck read on the web or exported to PDF
never shows one.

Consuming themes can restyle it via CSS custom properties:
`--astromotion-clock-bg`, `--astromotion-clock-color`,
`--astromotion-clock-opacity`, `--astromotion-clock-radius`,
`--astromotion-clock-font-family` and `--astromotion-clock-font-size`.

## Countdown timer

`astromotion/components/Timer.astro` is a countdown for activity slides, with
start/pause, reset and ±1 minute buttons. It needs no `client:*` directive:

```mdx
import Timer from "astromotion/components/Timer.astro";

---

## Ten minutes, in pairs

<Timer minutes={10} overlay />
```

`minutes` sets the length (default 10). `overlay` pins it large in the slide's
bottom-right corner, over a background image or the image panel of a split
slide. At zero it turns red and pulses (no pulse under
`prefers-reduced-motion`); set `--astromotion-timer-done` to change the colour.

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
    {decks.map((deck) => <li>
      <a href={`/decks/${deck.slug}/`}>{deck.title}</a>
      {deck.description && <span> --- {deck.description}</span>}
    </li>)}
  </ul>
</YourLayout>
```

## PDF export

The bundled `astromotion-pdf` command exports the projection deck by default,
and a presenter guide (`--notes`) or a lectern handout (`--handout`) on request.
For the deck it builds the site, starts a preview server, captures it with
[decktape](https://github.com/astefanutti/decktape), compresses the result with
Ghostscript, and cleans up:

```sh
npx astromotion-pdf my-talk output.pdf
```

Ask for several modes in one run and they share the build and the preview
server. Each mode flag then takes its own output path, since the positional
argument names only one file:

```sh
npx astromotion-pdf my-talk --slides=deck.pdf --notes=guide.pdf
```

The build is the only thing the modes share --- each still captures and
compresses on its own, and capture dominates the run (decktape pauses between
slides), so this saves the build rather than a proportion of the total. Naming
no mode at all means `--slides`, so every existing invocation keeps working.

Options:

- `--prefix=/decks` --- route prefix the site serves decks under (pass this if
  you've remounted the deck route, e.g. `--prefix=/lectures`)
- `--port=4400` --- port for the command's own preview server. By default it
  takes a free port from the OS, so the server runs alongside any the site
  already has; a `--port` that is in use is an error.
- `--no-compress` --- keep the raw decktape PDF. The raw capture embeds every
  slide background at its source resolution, so decks with full-bleed images
  land at 100 MB+; compression cuts that to a few MB with no visible loss at
  presentation scale. It needs Ghostscript 10.07 or later (see
  [Compression](#compression)); with `gs` missing the script keeps the raw PDF
  and says so, and with an older one it stops before building.
- `--slides` --- the projection deck. This is what you get when no mode is
  named, so it only needs saying to ask for the deck alongside another mode.
- `--notes` --- export a presenter guide: each slide followed by a page of its
  speaker notes (default output `<slug>-notes.pdf`). This mode skips decktape
  and prints Reveal's `?print-pdf&showNotes=separate-page` view with headless
  Chrome (`preferCSSPageSize: true`, so the page size comes from Reveal's
  `@page` rule). It needs the optional [puppeteer-core](https://pptr.dev) peer
  dependency (`pnpm add -D puppeteer-core`) and a local Chrome/Chromium ---
  unlike decktape mode there's no bundled-browser fallback. The
  `ASTROMOTION_CHROME_PATH` / `ASTROMOTION_CHROME_ARGS` variables apply here
  too.
- `--handout` --- export a lectern handout (default output
  `<slug>-handout.pdf`): the same slides and notes imposed three rows to a
  landscape A4 page, each slide thumbnail beside its own notes. Prints through
  headless Chrome like `--notes`, and has the same requirements. One row per
  slide, with any fragment build shown complete, and the notes set as live text
  rather than a scaled image --- a row whose notes run past its height clips
  rather than reflowing the page. The layout is `html.astromotion-handout` in
  `theme/print.css`, so a consuming theme can retune the row geometry
  (`--astromotion-handout-slide-width`, `--astromotion-handout-row-height`, and
  the gutter and gap beside them).

Every mode flag also accepts its own output path in the `--notes=guide.pdf`
form. A run that names one mode may use the positional path instead; a run that
names several must give each mode its own, and says so rather than guessing.

Environment variables:

- `ASTROMOTION_CHROME_PATH` --- Chrome/Chromium binary to drive. When unset the
  script looks in the usual macOS and Linux install locations, and only falls
  back to decktape's bundled Chromium (a large one-off download) if none is
  found.
- `ASTROMOTION_CHROME_ARGS` --- comma-separated Chrome flags, e.g.
  `--no-sandbox` (needed in containers and some Linux setups)
- `DECKTAPE_MAX_SLIDES` --- safety cap on exported slides (default 500)
- `DECKTAPE_VERSION` --- decktape version npx runs (default 3.16.1)

The script uses generous pauses between slides (5 seconds load, 2.5 seconds per
slide) to handle heavy decks. decktape's `reveal` plugin can't drive astromotion
decks (reveal.js 6 is initialised as an ES module and never lands on `window`),
so the script uses the `generic` plugin, stepping through slides by key
press --- if you invoke decktape by hand, do the same:

```sh
npx decktape generic --key=ArrowRight --size=1280x720 http://localhost:4321/decks/my-talk/ output.pdf
```

`--size` sets the browser viewport, not the slide canvas: the canvas is fixed at
1280x720 and Reveal scales it to fit, so a larger viewport does **not** sharpen
the export. Chrome embeds slide background images at their source resolution
either way (measured identical at 1280x720 and 1920x1080) and text is vector ---
only the PDF's nominal page size in points changes. Keep any override at 16:9;
another ratio letterboxes the canvas into the page.

### Compression

Compression runs Ghostscript's `pdfwrite` with the `/ebook` preset (images
downsampled to 150 ppi and re-encoded as JPEG) and the colour strategy set
explicitly to `RGB`, so Chrome's sRGB-tagged images come out as plain DeviceRGB,
which every renderer draws the same. The details, and the settings not to reach
for, are in `src/pdf-compress.mjs`.

Pin Ghostscript in your project's `mise.toml` so every machine compresses with
the same one:

```toml
[tools]
"conda:ghostscript" = "10.08.0"
```

Anything from 10.07 works (Homebrew's is current); older versions (Ubuntu 24.04
ships 10.02) drop translucent overlays, so the export refuses them. If
compression ever makes a file larger, Ghostscript has rasterised the pages
rather than compressing them, and the export stops with the raw capture kept
beside the output for inspection.

### Translucent overlays

Draw an overlay that ends up in a PDF --- the `hero` scrim that darkens a
full-bleed background so the title stays legible is the usual one --- as
constant alpha (`rgb(0 0 0 / 50%)`, `opacity`) or as an **image with an alpha
channel**, stretched over the slide. Those are the transparency primitives every
PDF renderer agrees on.

A gradient whose alpha varies is the one to keep off the page. Chrome writes it
as a shading behind a luminosity soft mask, which PDFium (Chrome's own PDF
viewer), pdf.js and iOS Safari mishandle. It is fine on screen, so switch it for
the export: `?astromotion-export` sets `data-astromotion-export` on `<html>`
(see below), and the print views also match `@media print`.
astro-theme-university's scrim does exactly this, a CSS gradient on screen and a
1x256 alpha ramp under either selector. Avoid `mix-blend-mode` for overlays too:
macOS Quartz (Preview, Safari, Quick Look) misdraws it.

### Export mode

Both capture modes load the deck with `?astromotion-export`. A deck served that
way sets `data-astromotion-export` on `<html>` and stops `setInterval` from
scheduling anything, so a live widget renders its first frame and then holds
still. `setTimeout` is left alone (Reveal and Astro use it for one-shot startup
work), so nothing about how the deck builds itself changes.

That matters because the `generic` plugin decides the deck is over when a
`MutationObserver` over the whole document sees nothing change for a second
after ArrowRight. Any element that keeps redrawing --- a talk timer, a
countdown, a marquee --- means it never stops, and the export runs to
`DECKTAPE_MAX_SLIDES`, silently appending hundreds of copies of the final slide.

Freezing timers covers the usual case. A widget animating by another route (CSS
keyframes that mutate the DOM, a canvas driven by `requestAnimationFrame`) can
still run an export away, so if a deck exports far more slides than it has,
that's where to look: hide the offender for the export rather than raising the
cap. `{/* _if: live */}` gates a whole slide behind a query param, and
`[data-astromotion-export] .my-widget { display: none }` gates any part of one.

## Text export

For reading a deck away from the screen --- printing it out, marking it up with
a pen, typing the edits back in --- `astromotion-text` writes the deck's text as
plain markdown:

```sh
npx astromotion-text src/decks/week-3.deck.mdx        # writes week-3.md
npx astromotion-text src/decks/week-3.deck.mdx --stdout | less
```

Unlike the PDF export this runs straight on the source file: no build, no
preview server, no browser. It parses the deck, splices in `@include` partials
exactly as the build does (so the export is the whole deck, not just the deck
file), drops everything that only exists to be looked at, and serialises what's
left. Slides stay separated by `---`.

Kept: headings, prose, lists, code blocks, tables, links, blockquotes. Replaced
with a one-line marker so an image-only slide doesn't print blank:

| In the deck                  | In the export                    |
| ---------------------------- | -------------------------------- |
| `![bg](./assets/title.avif)` | `(background image: title.avif)` |
| `![a diagram](./x.png)`      | `(image: a diagram)`             |
| `![qr](https://example.com)` | `(qr: <https://example.com>)`    |
| `<CourseTimeline />`         | `(component: CourseTimeline)`    |
| a ` ```notes ` fence         | `> **notes:** …`                 |
| a ` ```comment ` fence       | `> **comment:** …`               |
| `{/* a note to self */}`     | `> **comment:** …`               |

Dropped entirely: `import` statements and the presentation-only directives
(`_class`, `_id`, `_if`, `_animate`). A directive astromotion doesn't
recognise --- one your own remark plugin handles --- survives as a comment
rather than being silently swallowed.

Options:

- `--stdout` --- write to stdout instead of `<slug>.md`
- `--no-notes` --- drop speaker notes
- `--no-comments` --- drop authoring comments
- `--no-placeholders` --- drop the `(image: …)` / `(component: …)` markers
- `--no-title` --- don't lead with the frontmatter title as an `h1`

The same thing is available programmatically:

```js
import { deckToMarkdown } from "astromotion/src/deck-text.mjs";

const md = deckToMarkdown("src/decks/week-3.deck.mdx", { comments: false });
```

### Decks in a text index

`deckTextEntries()` pairs that text with the URL each deck builds at, for a site
generator putting the decks into an index of its own --- an `llms.txt`, say. It
reads every published, listed deck under `src/decks`:

```js
import { deckTextEntries } from "astromotion";

const entries = await deckTextEntries();
// [{ url: "/lectures/week-3/", title: "Week 3: Backpressure",
//    description: "…", body: "## Backpressure\n\n…" }]
```

Called with no arguments inside a build hook, it uses the project root and
`routePrefix` the integration resolved during `astro:config:setup` --- so it
returns the right URLs whether the integration was registered by you or by a
theme, with the prefix declared in one place only. `{ root, routePrefix }`
override both for use outside a build, and `{ text }` forwards options to
`deckToMarkdown`.

Three differences from the CLI's defaults, all because the output is destined
for publication rather than a printout: authoring comments are dropped (they're
stripped from the built HTML, so an index carrying them would publish something
the site itself doesn't), placeholders are `"content"` (an image keeps its alt
text and a QR code its URL, but backgrounds and widgets leave no marker, and a
slide that held nothing else leaves no separator), and the title is left off the
body, since it travels as a field on the entry. Pass `text: { comments: true }`,
`text: { placeholders: true }` or `text: { title: true }` to get them back.

Decks marked `published: false` are skipped, since no route is built for them
and the entry would point at a 404; `unlisted: true` decks are skipped too,
being decks their author kept out of every index.

## Overflow check

A Reveal deck scales a fixed 1280x720 canvas, so "too much for one slide" is a
layout fact rather than a matter of taste --- but it is invisible until you
present it. `astromotion-check` walks every slide of every deck in headless
Chrome and reports what does not fit:

```sh
npx astromotion-check                          # every deck under src/decks
npx astromotion-check week-3 --prefix=/lectures
```

```
✗ 2 slide issue(s):

  week-3 slide 6 "Backpressure, channel by channel" — overflow: content runs 43px below the content area (the slide's gutter there is 64px)
  week-3 slide 9 "Wiring it up" — clipped: pre.astro-code hides 72px of its content below the visible box
```

Three rules, because a deck overflows in three visibly different ways:

- **`overflow`** --- a text element's box extends past the slide's content area,
  into the gutter the theme pads the slide with. Loud: the last line runs into
  the margin, under the footer, or off the bottom edge. The gutter is the
  measure rather than the canvas edge because a slide whose last line sits in
  the padding is already too full --- and on a split slide that is where a
  scrollbar would appear, not 64px later at the edge of the canvas.
- **`clipped`** --- an element whose overflow is not `visible` is hiding part of
  its own content. This is the quiet one. A code block inside a split panel is a
  flex item, and a flex item with a non-visible overflow has an automatic
  minimum size of zero, so on a full slide it is silently squashed and the last
  command simply is not on screen. Nothing about the rendered slide says so.
- **`scrollbar`** --- a scroll container (`overflow: auto` or `scroll`) whose
  scrollable area is larger than its box, so the browser draws a scrollbar on
  the slide even though every child is inside the visible box. Scrollable
  overflow counts the last child's trailing margin and the container's own end
  padding, so a column whose content merely reaches the gutter still scrolls by
  margin plus padding. Astromotion's own split column is not a scroll container
  for exactly this reason; the rule is there for a theme that adds one.

Backgrounds, split-image panels and decorative art bleed off the canvas by
design, so only text-bearing elements are measured for `overflow`. Entrance
animations are jumped to their end state before a slide is measured, so a title
that fades up from below is measured where it settles.

It runs against `astro dev` rather than a production build, deliberately: a deck
with `published: false` is absent from a production build, and those are exactly
the decks still being written. It exits non-zero on any violation, so it can
gate a release --- but because it needs a browser and a dev server it is a
deliberate command, not part of `astro build`.

Options:

- `--prefix=/decks` --- route prefix the site serves decks under
- `--dir=src/decks` --- where the `*.deck.mdx` files live
- `--port=4400` --- port for the command's own dev server. By default it takes a
  free port from the OS, so the server runs alongside any the site already has;
  a `--port` that is in use is an error.
- `--tolerance=4` --- canvas px of slack before a slide is reported
- `--json` --- machine-readable output

It needs [`puppeteer-core`](https://pptr.dev/) (an optional peer dependency:
`pnpm add -D puppeteer-core`) and a local Chrome or Chromium.
`ASTROMOTION_CHROME_PATH` overrides browser discovery and
`ASTROMOTION_CHROME_ARGS` passes flags --- on Linux distributions that restrict
unprivileged user namespaces you will need
`ASTROMOTION_CHROME_ARGS=--no-sandbox`.

Slides gated behind `_if:` are checked in their default state only, since the
conditional slides are removed from the DOM before Reveal reads it; a deck whose
`?presenters` view differs needs its own run against that URL.

## Exports

The package exports:

- **`astromotion(options?)`** --- the Astro integration (this is what you use)
- **`deckRemarkPlugins`** --- the array of remark plugins in the correct order,
  exported for use when you manage `@astrojs/mdx` yourself
- **`parseDeckFrontmatter(raw, slug?)`** --- parse YAML frontmatter from a deck
  file (useful for listing pages), typed by the exported `DeckFrontmatter`
- **`deckToMarkdown(deckPath, options?)`** (from
  `astromotion/src/deck-text.mjs`) --- the text export above, as a function
- **`deckTextEntries(options?)`** --- every published deck as
  `{ url, title, description, body }`, for a site generator building a text
  index of the decks
- **`deckSlugFromPath(path)`** and **`DECKS_DIR`** --- the deck-path-to-route
  mapping the injected route uses, for anything that needs to agree with it
- **`astromotion/video/motion.js`** --- a Web Animations motion engine for HTML
  video compositions rendered frame by frame, with a Canvas 2D layer
  (`video/canvas.js`); see `video/README.md`

## Migration from `.deck.md` / `.deck.svelte`

1. Rename `*.deck.md` and `*.deck.svelte` to `*.deck.mdx`.
2. For `.deck.svelte` files with a `<script lang="ts">` block, lift its contents
   to top-level MDX `import` and `export const` statements and drop the
   `<script>` wrapper.
3. Convert directive syntax from HTML comments to MDX expression syntax:
   - `<!-- @include ./path -->` → `{/* @include ./path.mdx */}`
   - `<!-- _class: name -->` → `{/* _class: name */}`
   - `<!-- notes: ... -->` → a ` ```notes ` fence (see Speaker notes and
     authoring comments)
4. Rename any `.md` partial files used by `@include` to `.mdx`.
5. Remove `@astrojs/svelte` and `deckPreprocessor` from your Astro config if
   they were only there for deck support. Add `@astrojs/mdx` as a dependency
   (the integration will register it automatically, but it must be installed).

Background image syntax, QR images, and slide separators are unchanged.

## Licence

MIT --- (c) Ben Swift

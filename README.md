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
was removed in favour of using Reveal.js directly, because the Svelte runtime
and SvelteKit shims weren't worth the cost when 98% of decks are pure markdown.
The name stuck because renaming a package used across several projects isn't
worth the churn.

## Install

```sh
npm install github:ANUcybernetics/astromotion
```

## Setup

In your `astro.config.ts`:

```js
import { unified } from "@astrojs/markdown-remark";
import { defineConfig } from "astro/config";
import { astromotion, deckRemarkPlugins } from "astromotion";

export default defineConfig({
  markdown: { processor: unified({ remarkPlugins: deckRemarkPlugins }) },
  integrations: [astromotion()],
});
```

The integration registers `@astrojs/mdx` when no other integration has already
done so. Pass `deckRemarkPlugins` to the `unified()` processor of Astro's shared
markdown configuration (install `@astrojs/markdown-remark` to import it), or to
the theme option that owns that configuration; Astro exposes one processor, so
astromotion cannot safely add plugins to an MDX integration another integration
has already registered. It also injects the `/decks/[...slug]` catch-all route
and resolves your theme CSS. Slides are server-rendered HTML by default;
interactive components opt in to client-side hydration per component via Astro's
`client:*` directives.

Deck pages must not use Astro's `<ClientRouter />`, because it conflicts with
Reveal.js keyboard navigation.

### Head assets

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
and it never goes with a deck's own `image` (see [Frontmatter](#frontmatter)).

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

Top-level files use the filename stem as the slug. Subdirectories also work. A
file named `slides.deck.mdx` maps to the folder root URL, and other names become
sub-paths:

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
imageAlt: A title card reading "My Talk"
published: false
unlisted: true
---
```

All fields are optional. `title` defaults to "Deck", and `description` to "Slide
deck". `image` overrides the integration's `ogImage` option for this deck. These
are used for the page `<title>` and Open Graph / Twitter Card meta tags; when
neither `image` nor `ogImage` is set, the social-image tags are omitted.

`imageAlt` is the alt text for `image`, emitted as `og:image:alt` and
`twitter:image:alt`. Alt text goes with the image it describes: a deck with its
own `image` and no `imageAlt` emits no alt tags, even when `ogImageAlt` is set,
and a deck without an `image` uses `ogImage` with `ogImageAlt`. A deck's
`imageAlt` without an `image` is ignored.

`published` and `unlisted` are two different ways to keep a deck back, and they
can be combined. A deck with neither field is published and listed.
`published: false` drops the deck from a production build entirely (no route, no
HTML, nothing to index), while the dev server still serves it, so it is the flag
for a deck still being written. `unlisted: true` keeps the deck in the build at
its own URL, and takes it out of the indexes instead: the page emits
`<meta name="robots" content="noindex">` and carries
`data-pagefind-ignore="all"`, and `deckTextEntries()` skips it, so a link works
for whoever holds it while search engines, the site's own search and its text
index all pass it by. If a consumer lists a deck somewhere (a grid, a content
collection), that listing needs to check the flag too, because astromotion only
controls the page. The parsed frontmatter type, `DeckFrontmatter` from
`astromotion/src/meta.ts`, carries both flags.

The spelling is shared with the wider family (`astro-theme-university` and
`astro-course-university` read `unlisted: true` on every content collection), so
one word means one thing across a site. The retired `listed: false` fails the
build, because a flag nobody reads would put the deck back into every index
without any sign that it had.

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
- `{/* _if: name */}` --- gate the slide on a URL query param. The slide is
  removed before Reveal.js initialises unless the deck URL carries `?name`, so
  slide numbers and `#/` hashes count only the slides that survive
- `{/* _id: name */}` --- put an `id` on the slide so Reveal.js can address it
  by name. A link to `#/name` (from anywhere in the deck, or from outside it)
  navigates to that slide, and the URL shows `#/name` rather than a slide number
  while it's on screen. This is handy for a running-order or index slide whose
  entries jump to their sections
- `{/* _animate */}` --- flag the slide for Reveal.js
  [auto-animate](https://revealjs.com/auto-animate/): adjacent slides that both
  carry `_animate` smoothly tween matching elements (matched by `data-id`, or by
  text for headings/paragraphs) from one slide to the next. Use
  `{/* _animate: id */}` to scope independent sequences. Only slides whose ids
  match animate across their shared boundary.
- `{/* @include ./path.mdx */}` --- inline slides from another `.mdx` file (see
  Include directives below)

Every directive is a single-line comment. Prose about a slide (speaker notes,
and notes to whoever edits the deck next) goes in a fence instead (see below),
because a multi-line `{/* … */}` comment does not survive a formatter.
Prettier's markdown printer escapes the `*` inside one, so astromotion rejects
multi-line comments.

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

These are fences because no formatter reflows fence contents at any `proseWrap`
setting. `pnpm format` leaves your notes exactly as you wrote them, and the deck
stays valid MDX.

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
else there is published, so partials, components, scripts and data files are
only used as input to the build.

Deck pages work under a site's `security.csp`. Astro hashes the scripts it
bundles, and the one inline script astromotion adds to the deck `<head>`
registers its own hash, so a consumer needs no hand-written `hashes` entry.

### QR codes

```mdx
![qr](https://example.com)
```

Generates an SVG QR code at build time, with CSS animations on the modules (the
dots morph and shift colour). The three corner patterns are solid and only shift
colour, because readers find the code by them. The animations respect
`prefers-reduced-motion`. The URL is displayed as a clickable link beneath the
code.

### Include directives

Inline slides from another `.mdx` file:

```mdx
{/* @include ./shared-intro.mdx */}
```

Paths are relative to the file that has the directive, so a partial can include
others that sit beside it. A path that doesn't start with `./`, `../` or `/`
names a file in a package, such as `astro-theme-anu/partials/anu-logo.mdx`.
Included content participates in slide splitting, so thematic breaks inside the
included file create new slides. Only `.mdx` files are supported; rename any
`.md` partials to `.mdx` first. This is handy for sharing common slides
(acknowledgements, logos, boilerplate) across multiple decks.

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

Keep context-specific things separate. The website and decks render differently
(a responsive layout versus a fixed 1280×720 viewport scaled to fill the
screen), so root font size, layout tokens, and Reveal.js `--r-*` variables
should stay in their respective files.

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
wrapper, slide, background, split-layout, highlighted-code and QR structures
that its renderer should produce. A site with published source decks but no
built deck pages gets a warning rather than a report that zero decks passed. Set
`checkStructure: false` only when another build integration runs an equivalent
check.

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

## Keyboard help

Reveal's help overlay lists every key binding, astromotion's included, and **?**
brings it up. Since that only helps someone who already suspects there's help, a
small card appears by itself the first time a deck is loaded in a browser tab,
saying the page is a reveal.js deck, that **←** and **→** move through it, and
that **?** lists the rest. Any key, any click, or twelve seconds dismisses it;
because it isn't a real modal, the arrow key that dismisses it also advances the
slide.

That "first time" is per tab, not per browser. The flag lives in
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

The pen uses only a few keys. The first digit keys switch pen colour and the
next three pick the brush: fine, broad or laser (with the default four-colour
palette that's **1–4** for colour, **5–6** for size and **7** for the laser, or
click the toolbar buttons), plus **Z** or **U** to undo, **C**, **Backspace** or
**Delete** to clear, and **D** to save. Everything else belongs to the deck, so
you can keep navigating with the board up, and **F**, **S** and **B** still
work.

None of these keys reach the pen while you're typing in a form field on a slide,
so a deck that collects input can still take a **w**.

The laser draws fine strokes in the current colour that fade on their own: they
hold for a moment after you lift the pen, then all of them fade together, so a
circle followed by an arrow goes as one gesture. Laser marks never join the
drawing. Undo skips them, a save leaves them out, and changing slide or surface
removes them.

The two surfaces remember their ink differently. The board keeps one shared
drawing until **C** clears it, so you can flip back to the slides and return to
it. Each slide has its own annotations. If you navigate away and back, yours are
still there, but closing the layer discards the lot. Ink is positioned against
the window rather than the slide, so resizing mid-scribble moves it out of
place. That's fine for an annotation that only needs to last as long as the
point being made, and it's why annotations aren't meant to be kept. All ink is
held in memory only, so a reload discards it, and `?print-pdf` renders none of
it.

**D** saves what's on screen. From the board that's the board itself, composited
onto its surface colour and background image, as
`whiteboard-20260703-152410.png`. From an annotation it's the slide _with_ the
ink over it, as `annotation-3-1-20260703-152410.png` (the numbers are the
slide's, one-based, matching the deck's own `#/` hash). That one goes through
the browser's screen-capture picker, because nothing else reproduces a slide
faithfully. Expect a share prompt on the first save (once per opened layer
rather than once per save) and choose this tab. Cancel it, or use a browser
without the API, and the ink alone is saved on a transparent background.

Consuming themes can restyle the board via four CSS custom properties:

- `--astromotion-wb-mode` --- `light` (the default) or `dark`. It chooses
  between a pale surface with near-black as the opening pen colour and a
  near-black surface with pale ink. The mode also flips the toolbar chrome, so
  the swatches stay legible either way.
- `--astromotion-wb-bg` --- the board surface colour, overriding the mode's
  default (`#fcfcf9` light, `#131313` dark).
- `--astromotion-wb-bg-image` --- an image printed over that surface, sized like
  a `cover` background. You need to supply artwork that suits the mode: a
  mostly-dark image for a dark board, a mostly-pale one for a light board. The
  image is composited into the saved PNG too, so a downloaded board looks like
  the one on screen (a cross-origin image needs CORS headers, or it is skipped
  and the export falls back to the surface colour). Use it for a URL that needs
  no bundler resolution (a `public/` path, an absolute URL or a data URI). For
  an asset sitting beside your theme file, set `background-image` directly (see
  below).
- `--astromotion-wb-inks` --- a comma-separated colour list defining the pen
  palette, any length from one to six inks (the digit keys, minus the three the
  brushes use), replacing the mode's built-in four-colour palette entirely. Any
  CSS colour syntax works, including `var()` references and legacy comma-form
  `rgb()`.

All but the last describe the board. The annotation surface is transparent by
definition, so it ignores the surface colour and image, takes the same ink
palette, and switches its toolbar to the dark chrome whatever the board's mode,
because it has to be legible against whatever artwork is on the slide.

The mode only chooses the _defaults_: if your theme sets its own inks, switching
to `dark` won't recolour them, so set a pale first ink to match. For example,
ANU-flavoured inks on a light board:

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
where it's declared. lightningcss rejects it as ambiguous. Declared this way,
your bundler hashes and base-prefixes it like any other asset:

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
Reveal's speaker view isn't on a second screen. It's white on a translucent
scrim, at a fixed size outside the scaled slide canvas, and it starts hidden, so
a deck read on the web or exported to PDF never shows one.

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

## PDF export

The bundled `astromotion-pdf` command exports the projection deck by default,
and a presenter guide (`--notes`) or a lectern handout (`--handout`) on request.
It builds the site, starts a preview server, prints Reveal's print view
(`?print-pdf`) with headless Chrome, compresses the result with Ghostscript, and
cleans up:

```sh
npx astromotion-pdf my-talk output.pdf
```

Ask for several modes in one run and they share the build and the preview
server. Each mode flag then takes its own output path, since the positional
argument names only one file:

```sh
npx astromotion-pdf my-talk --slides=deck.pdf --notes=guide.pdf
```

Each mode still prints and compresses on its own. Naming no mode at all means
`--slides`.

It needs the optional [puppeteer-core](https://pptr.dev) peer dependency
(`pnpm add -D puppeteer-core`) and a local Chrome or Chromium, and checks for
both before it builds. Every mode prints with `preferCSSPageSize: true`, so the
page size comes from the `@page` rule: Reveal's own 1280x720 canvas for the deck
and the presenter guide, landscape A4 for the handout.

Options:

- `--prefix=/decks` --- route prefix the site serves decks under (pass this if
  you've remounted the deck route, e.g. `--prefix=/lectures`)
- `--port=4400` --- port for the command's own preview server. By default it
  takes a free port from the OS, so the server runs alongside any the site
  already has; a `--port` that is in use is an error.
- `--no-compress` --- keep the raw Chrome PDF. The raw capture embeds every
  slide background at its source resolution, so decks with full-bleed images
  land at 100 MB+; compression cuts that to a few MB with no visible loss at
  presentation scale. It needs Ghostscript 10.07 or later (see
  [Compression](#compression)); with `gs` missing the script keeps the raw PDF
  and says so, and with an older one it stops before building.
- `--slides` --- the projection deck, a page per fragment step, as the deck
  steps through its builds when projected. This is what you get when no mode is
  named, so you only need the flag to ask for the deck alongside another mode.
- `--notes` --- export a presenter guide: each slide followed by a page of its
  speaker notes (default output `<slug>-notes.pdf`), from Reveal's
  `?print-pdf&showNotes=separate-page` view.
- `--handout` --- export a lectern handout (default output
  `<slug>-handout.pdf`): the same slides and notes imposed three rows to a
  landscape A4 page, each slide thumbnail beside its own notes. One row per
  slide, with any fragment build shown complete, and the notes set as live text
  rather than a scaled image. A row whose notes run past its height is clipped,
  and the page doesn't reflow. The layout is `html.astromotion-handout` in
  `theme/print.css`, so a consuming theme can retune the row geometry
  (`--astromotion-handout-slide-width`, `--astromotion-handout-row-height`, and
  the gutter and gap beside them).

Every mode flag also accepts its own output path in the `--notes=guide.pdf`
form. A run that names one mode may use the positional path instead; a run that
names several must give each mode its own, and exits with an error if it
doesn't.

Environment variables:

- `ASTROMOTION_CHROME_PATH` --- Chrome/Chromium binary to drive. When unset the
  script looks in the usual macOS and Linux install locations, then in
  puppeteer's browser cache (`npx puppeteer browsers install chrome` fills it).
- `ASTROMOTION_CHROME_ARGS` --- comma-separated Chrome flags, e.g.
  `--no-sandbox` (needed in containers and some Linux setups)

The script waits for the deck's network to go idle and its fonts to load, then
pauses 5 seconds for backgrounds and late layout before printing. The canvas is
fixed at 1280x720 whatever the browser window, and Chrome embeds slide
background images at their source resolution, so there is no resolution to
choose.

### Compression

Compression runs Ghostscript's `pdfwrite` with the `/ebook` preset (images
downsampled to 150 ppi and re-encoded as JPEG) and the colour strategy set
explicitly to `RGB`, so Chrome's sRGB-tagged images come out as plain DeviceRGB,
which every renderer draws the same. The details, and the settings to avoid, are
in `src/pdf-compress.mjs`.

Pin Ghostscript in your project's `mise.toml` so every machine compresses with
the same one:

```toml
[tools]
"conda:ghostscript" = "10.08.0"
```

Anything from 10.07 works (Homebrew's is current); older versions (Ubuntu 24.04
ships 10.02) drop translucent overlays, so the export stops with an error when
it finds one of those versions. If compression makes a file more than 4 KB
larger, Ghostscript has rasterised the pages rather than compressing them, and
the export stops with the raw capture kept beside the output for inspection. A
deck of a few KB can grow by less than that, and the export then uses the raw
capture.

### Translucent overlays

Draw an overlay that ends up in a PDF --- the `hero` scrim that darkens a
full-bleed background so the title stays legible is the usual one --- as
constant alpha (`rgb(0 0 0 / 50%)`, `opacity`) or as an image with an alpha
channel, stretched over the slide. Every PDF renderer draws both of these the
same way.

Keep gradients with varying alpha out of the PDF. Chrome writes such a gradient
as a shading behind a luminosity soft mask, which PDFium (Chrome's own PDF
viewer), pdf.js and iOS Safari mishandle. These gradients are fine on screen, so
swap them out in the export: `?astromotion-export` sets
`data-astromotion-export` on `<html>` (see below), and the print views also
match `@media print`. astro-theme-university's scrim does this, with a CSS
gradient on screen and a 1x256 alpha ramp under either selector. Avoid
`mix-blend-mode` for overlays too, because macOS Quartz (Preview, Safari, Quick
Look) misdraws it.

### Export mode

Every mode loads the deck with `?astromotion-export`, which sets
`data-astromotion-export` on `<html>`. Style the export with it:
`[data-astromotion-export] .my-widget { display: none }` hides a live widget
from the PDF, and `{/* _if: live */}` gates a whole slide behind a query param.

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
(`_class`, `_id`, `_if`, `_animate`). A directive astromotion doesn't recognise
(one your own remark plugin handles) is kept as a comment.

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
generator putting the decks into an index of its own, such as an `llms.txt`. It
reads every published, listed deck under `src/decks`:

```js
import { deckTextEntries } from "astromotion";

const entries = await deckTextEntries();
// [{ url: "/lectures/week-3/", title: "Week 3: Backpressure",
//    description: "…", body: "## Backpressure\n\n…" }]
```

Called with no arguments inside a build hook, it uses the project root and
`routePrefix` the integration resolved during `astro:config:setup`. It returns
the right URLs whether the integration was registered by you or by a theme, and
you only declare the prefix in one place. `{ root, routePrefix }` override both
for use outside a build, and `{ text }` forwards options to `deckToMarkdown`.

The defaults differ from the CLI's in three ways, because this output is going
to be published. Authoring comments are dropped. They're stripped from the built
HTML, so an index that included them would publish something the site itself
doesn't. Placeholders are `"content"`: an image keeps its alt text and a QR code
its URL, but backgrounds and widgets leave no marker, and a slide that held
nothing else leaves no separator. The title is left off the body, since it is a
field on the entry. Pass `text: { comments: true }`,
`text: { placeholders: true }` or `text: { title: true }` to get them back.

Decks marked `published: false` are skipped, since no route is built for them
and the entry would point at a 404; `unlisted: true` decks are skipped too,
because their author has kept them out of every index.

## Overflow check

A Reveal deck scales a fixed 1280x720 canvas, so you can measure whether there's
too much on a slide, but you might not see the problem until you present it.
`astromotion-check` walks every slide of every deck in headless Chrome and
reports what does not fit:

```sh
npx astromotion-check                          # every deck under src/decks
npx astromotion-check week-3 --prefix=/lectures
```

```
✗ 2 slide issue(s):

  week-3 slide 6 "Backpressure, channel by channel" — overflow: content runs 43px below the content area (the slide's gutter there is 64px)
  week-3 slide 9 "Wiring it up" — clipped: pre.astro-code hides 72px of its content below the visible box
```

There are three rules, one for each way a deck overflows:

- **`overflow`** --- a text element's box extends past the slide's content area,
  into the gutter the theme pads the slide with. This one is easy to see,
  because the last line runs into the margin, under the footer, or off the
  bottom edge. The check measures against the gutter rather than the canvas edge
  because a slide whose last line sits in the padding is already too full. On a
  split slide, that is also where a scrollbar would appear, 64px before the edge
  of the canvas.
- **`clipped`** --- an element whose overflow is not `visible` is hiding part of
  its own content. This one is easy to miss. A code block inside a split panel
  is a flex item, and a flex item with a non-visible overflow has an automatic
  minimum size of zero, so on a full slide it is squashed and the last command
  is not on screen, with nothing on the slide to show that it's missing.
- **`scrollbar`** --- a scroll container (`overflow: auto` or `scroll`) whose
  scrollable area is larger than its box, so the browser draws a scrollbar on
  the slide even though every child is inside the visible box. Scrollable
  overflow counts the last child's trailing margin and the container's own end
  padding, so a column whose content merely reaches the gutter still scrolls by
  margin plus padding. Astromotion's own split column is not a scroll container
  for this reason. The rule is there for a theme that adds one.

Backgrounds, split-image panels and decorative art bleed off the canvas by
design, so only text-bearing elements are measured for `overflow`. Entrance
animations are jumped to their end state before a slide is measured, so a title
that fades up from below is measured where it settles.

It runs against `astro dev` rather than a production build, because a deck with
`published: false` is absent from a production build, and those are the decks
still being written. It exits non-zero on any violation, so it can gate a
release. It needs a browser and a dev server, so you run it yourself and it
isn't part of `astro build`.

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
`ASTROMOTION_CHROME_ARGS` passes flags. On Linux distributions that restrict
unprivileged user namespaces you will need
`ASTROMOTION_CHROME_ARGS=--no-sandbox`.

Slides gated behind `_if:` are checked in their default state only, since the
conditional slides are removed from the DOM before Reveal reads it. The check
can't load a deck with a query such as `?presenters`, so look at those slides
yourself.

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
  mapping the injected route uses, for anything else that needs it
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

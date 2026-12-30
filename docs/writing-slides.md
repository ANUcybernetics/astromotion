# Writing slides

## Subdirectories

A file named `slides.deck.mdx` maps to the folder root URL, and other names
become sub-paths:

```
src/decks/
  my-series/
    slides.deck.mdx            -> /decks/my-series/
    bonus.deck.mdx             -> /decks/my-series/bonus/
```

## Frontmatter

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
controls the page. The parsed frontmatter type, `DeckFrontmatter`, exported by
`astromotion`, carries both flags.

The spelling is shared with the wider family (`astro-theme-university` and
`astro-course-university` read `unlisted: true` on every content collection), so
one word means one thing across a site. The retired `listed: false` fails the
build, because a flag nobody reads would put the deck back into every index
without any sign that it had.

## Directives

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

## Speaker notes and authoring comments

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

## Background images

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

## QR codes

```mdx
![qr](https://example.com)
```

Generates an SVG QR code at build time, with CSS animations on the modules (the
dots morph and shift colour). The three corner patterns are solid and only shift
colour, because readers find the code by them. The animations respect
`prefers-reduced-motion`. The URL is displayed as a clickable link beneath the
code.

## Include directives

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

## Components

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

## Code blocks

Fenced code blocks get syntax highlighting at build time via
[Shiki](https://shiki.style), configured by the site's `@astrojs/mdx` and
`markdown.shikiConfig`. When astromotion registers mdx itself, the theme is
`vitesse-dark`.

## Smart typography

[Smartypants](https://www.npmjs.com/package/smartypants) runs on all slide
content, converting straight quotes to curly quotes, triple dashes to em dashes,
double dashes to en dashes, and triple dots to ellipsis characters.

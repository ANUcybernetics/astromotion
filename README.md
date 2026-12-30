# astromotion

Astro integration for markdown-authored slide decks powered by
[Reveal.js](https://revealjs.com), with a bit of [Marp](https://marp.app) syntax
mixed in.

This is shared in the spirit of openness and bonhomie, but it's really quite
idiosyncratic, and I don't expect anyone apart from
[me](https://github.com/benswift/) is going to find it useful.

## Setup

```sh
npm install github:ANUcybernetics/astromotion
```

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

## Usage

Create `.deck.mdx` files in `src/decks/`:

```
src/decks/
  my-talk.deck.mdx             -> /decks/my-talk/
  assets/
    photo.jpg
```

Top-level files use the filename stem as the slug, and
[subdirectories](docs/writing-slides.md#subdirectories) also work.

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

The commands that come with the package:

- `npx astromotion-pdf my-talk output.pdf`
  [exports a deck to PDF](docs/export.md#pdf-export), with optional presenter
  guide and lectern handout
- `npx astromotion-text src/decks/week-3.deck.mdx`
  [writes the deck's text as markdown](docs/export.md#text-export)
- `npx astromotion-check`
  [reports content that doesn't fit on its slide](docs/overflow-check.md)

## Documentation

- [Writing slides](docs/writing-slides.md): frontmatter (including unpublished
  and unlisted decks), directives, speaker notes, background images, QR codes,
  includes, components, code blocks and smart typography
- [Theming](docs/theming.md): your own theme CSS, structural classes, sharing
  styles with your site and loading fonts
- [Presenting](docs/presenting.md): keyboard help, whiteboard and slide
  annotation, presenter clock and countdown timer
- [Configuration](docs/configuration.md): integration options, favicon, social
  image and other head assets, slide events, Reveal.js settings, a deck listing
  page and the package exports
- [Export](docs/export.md): PDF, plain text and decks in a text index
- [Overflow check](docs/overflow-check.md): finding slides with too much on them
- [Migration](docs/migration.md): moving from `.deck.md` or `.deck.svelte`

## About the name

The name is a portmanteau of Astro + [Animotion](https://animotion.pages.dev).
Animotion (a Svelte wrapper around Reveal.js) was the original runtime, but it
was removed in favour of using Reveal.js directly, because the Svelte runtime
and SvelteKit shims weren't worth the cost when most decks are pure markdown.
The name stuck because renaming a package used across several projects isn't
worth the churn.

## Licence

MIT --- (c) Ben Swift

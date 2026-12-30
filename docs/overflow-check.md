# Overflow check

A Reveal deck scales a fixed 1280x720 canvas, so you can measure whether there's
too much on a slide, but you might not see the problem until you present it.
`astromotion-check` walks every slide of every deck in headless Chrome and
reports what does not fit:

```sh
npx astromotion-check                          # every deck under src/decks
npx astromotion-check week-3 --prefix=/lectures
```

Each report names the deck, the slide, the rule it broke and how much content
doesn't fit. Each rule is one way a deck overflows:

- **`overflow`** --- a text element's box extends past the slide's content area,
  into the gutter the theme pads the slide with. This one is easy to see,
  because the last line runs into the margin, under the footer, or off the
  bottom edge. The check measures against the gutter rather than the canvas edge
  because a slide whose last line sits in the padding is already too full. On a
  split slide, that is also where a scrollbar would appear.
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

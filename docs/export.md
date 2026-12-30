# Export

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
pauses a few seconds for backgrounds and late layout before printing. The canvas
is fixed at 1280x720 whatever the browser window, and Chrome embeds slide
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

Anything from 10.07 works; older versions (Ubuntu 24.04 ships 10.02) drop
translucent overlays, so the export stops with an error when it finds one of
those versions. If compression makes a file more than a few KB larger,
Ghostscript has rasterised the pages rather than compressing them, and the
export stops with the raw capture kept beside the output for inspection. A tiny
deck can grow by less than that, and the export then uses the raw capture.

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
gradient on screen and an alpha ramp image under either selector. Avoid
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

The defaults differ from the CLI's, because this output is going to be
published. Authoring comments are dropped. They're stripped from the built HTML,
so an index that included them would publish something the site itself doesn't.
Placeholders are `"content"`: an image keeps its alt text and a QR code its URL,
but backgrounds and widgets leave no marker, and a slide that held nothing else
leaves no separator. The title is left off the body, since it is a field on the
entry. Pass `text: { comments: true }`, `text: { placeholders: true }` or
`text: { title: true }` to get them back.

Decks marked `published: false` are skipped, since no route is built for them
and the entry would point at a 404; `unlisted: true` decks are skipped too,
because their author has kept them out of every index.

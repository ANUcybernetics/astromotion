# Presenting

## Keyboard help

Reveal's help overlay lists every key binding, astromotion's included, and **?**
brings it up. Since that only helps someone who already suspects there's help, a
small card appears by itself the first time a deck is loaded in a browser tab,
saying the page is a reveal.js deck, that **←** and **→** move through it, and
that **?** lists the rest. Any key or click dismisses it, and it goes away by
itself after a short while; because it isn't a real modal, the arrow key that
dismisses it also advances the slide.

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

Consuming themes can restyle the board via these CSS custom properties:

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
  brushes use), replacing the mode's built-in palette entirely. Any CSS colour
  syntax works, including `var()` references and legacy comma-form `rgb()`.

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

# Migration from `.deck.md` / `.deck.svelte`

1. Rename `*.deck.md` and `*.deck.svelte` to `*.deck.mdx`.
2. For `.deck.svelte` files with a `<script lang="ts">` block, lift its contents
   to top-level MDX `import` and `export const` statements and drop the
   `<script>` wrapper.
3. Convert directive syntax from HTML comments to MDX expression syntax:
   - `<!-- @include ./path -->` → `{/* @include ./path.mdx */}`
   - `<!-- _class: name -->` → `{/* _class: name */}`
   - `<!-- notes: ... -->` → a ` ```notes ` fence (see
     [Speaker notes and authoring comments](writing-slides.md#speaker-notes-and-authoring-comments))
4. Rename any `.md` partial files used by `@include` to `.mdx`.
5. Remove `@astrojs/svelte` and `deckPreprocessor` from your Astro config if
   they were only there for deck support. Add `@astrojs/mdx` as a dependency
   (the integration will register it automatically, but it must be installed).

Background image syntax, QR images, and slide separators are unchanged.

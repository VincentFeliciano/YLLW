<p align="center"><img src="logo.png" width="128" alt="milk crate logo"></p>

# milk crate

A prototype dev browser for front-end design: device panes side by side, synced scroll, clicks and typing, and live color, font and theme-token editing across every pane.

## What's in it

- **Device panes:** phone, tablet and desktop presets, custom sizes, rotate, panes from a page's own CSS breakpoints, side-by-side, grid or focus layout, zoom to fit.
- **Live editing:** pick any element and change color, font, size, weight, line height, tracking, alignment, fill, radius and padding in every pane at once. Edit `:root` CSS variables as theme tokens. Undo, and copy the result as clean CSS.
- **Emulation:** light or dark scheme (globally or per pane), reduced motion, touch cursor, device frames, and color-blindness and blur filters.
- **Overlays:** element outlines, layout grid, baseline grid, rulers and a design-mockup overlay with difference blend.
- **Accessibility:** WCAG contrast check, tab focus order, headings outline and quick page checks.
- **Tools:** per-pane and all-pane screenshots, a console with logs tagged by device, social card previews and a ⌘K command palette.

## Running it

It's one file. Open `index.html` in a browser, or serve the folder:

```
npx serve .
```

It loads a built-in sample site (Fieldkit, made up) or HTML you paste in. A web page can't load or script other live websites, so opening any live site would need a desktop (Electron/Chromium) build.

## How it works

Each pane is a `srcdoc` iframe with a small bridge script injected into its head. The app and the panes talk only through `postMessage`, so it also works inside sandboxed hosts.

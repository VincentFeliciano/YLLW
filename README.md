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

In a browser it loads a built-in sample site (Fieldkit, made up) or HTML you paste in. A web page can't load or script other live websites, so live sites and localhost need the desktop app.

## Desktop app (Windows)

`desktop/` wraps the same `index.html` in Electron. Each pane is a real Chromium `<webview>`, so you can type any URL or a dev server like `localhost:5173` into the address bar and every pane loads it with sync, live editing, checks and screenshots.

Desktop extras:

- Dark scheme, reduced motion and touch are emulated by Chromium itself, so they work on any site.
- Phone and tablet panes send mobile user agents and use mobile viewport rules.
- Clicking a link in one pane takes every pane there.
- F12, or "Open DevTools" in the command palette, opens DevTools for a pane.
- Panes share one session, so signing in to a site once signs in every pane.

Build it:

```
cd desktop
npm install
npm start                # run it
npm run dist:win         # portable .exe in desktop/dist
npm run installer:win    # setup .exe (needs makensis, run after dist:win)
```

The builds aren't code-signed, so Windows SmartScreen warns on first run: choose **More info**, then **Run anyway**.

## Logo

`tools/logo.cjs` draws the logo (`logo.svg`, `logo.png` and the app icons).

## How it works

Each pane is a `srcdoc` iframe with a small bridge script injected into its head. The app and the panes talk only through `postMessage`, so it also works inside sandboxed hosts. In the desktop app the same bridge runs in each `<webview>` and talks to the app over Electron IPC.

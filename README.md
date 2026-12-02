<p align="center"><img src="logo.png" width="128" alt="milk crate logo"></p>

# milk crate

A prototype dev browser for front-end design: device panes side by side, synced scroll, clicks and typing, and live color, font and theme-token editing across every pane.

**Download for Windows:** [vincentfeliciano.github.io/YLLW](https://vincentfeliciano.github.io/YLLW/) (installer or portable, with [pictures of getting past the SmartScreen warning](https://vincentfeliciano.github.io/YLLW/#install)).

## What's in it

- **Device panes:** opens on a phone, tablet, laptop and desktop side by side, scaled to fit and scrolling sideways when they overflow. Layout presets (mixed, phones, tablets, desktops, the page's own breakpoints, light and dark, other browsers) and your own saved layouts. Custom sizes, rotate, grid or focus layout, and line-drawn device frames you can turn on or off per pane.
- **Style editor:** pick any element, then drag its handles to resize it or change padding and margin, or use the Design tab: flexbox and grid controls, size, spacing with linked sides, position, type, fill and border. The Code tab shows the matched rules with file and line, lets you click any value to edit it (arrow keys nudge), and has a CSS/SCSS editor that stays in sync with the visual controls both ways. Force `:hover`, `:focus` and other states, scope edits to a breakpoint, and pick which pane the values come from. Every pane updates live.
- **Export:** a diff of what changed, your stylesheet with the changes merged in, and, when the page ships a source map with sources, the SCSS file patched in place.
- **Shadow DOM:** the picker and style editor reach elements inside open shadow roots, including roots inside roots. The style panel shows which component an element sits in, edits are written as `host-tag >>> selector` and applied inside every instance of that component, and export includes each component's stylesheets.
- **Theme tokens:** edit `:root` CSS variables. Undo, and copy the result as clean CSS.
- **Emulation:** light or dark scheme (globally or per pane), reduced motion, touch cursor, device frames, and color-blindness and blur filters.
- **Overlays:** element outlines, layout grid, baseline grid, rulers and a design-mockup overlay with difference blend.
- **Accessibility:** WCAG contrast check, tab focus order, headings outline and quick page checks.
- **Tabs:** each tab is its own workspace with its own address, layout preset, device panes and style edits. Ctrl+T opens a tab with your home page, Ctrl+W closes it, Ctrl+Tab and Ctrl+1 to 9 switch, and tabs can be dragged to reorder. Open tabs are restored on relaunch.
- **Scroll to nudge:** in the style editor, click a number field and use the scroll wheel to change it, keeping its unit. Shift steps by 10, Alt by 0.1.
- **Settings:** the gear in the top bar, or Ctrl+,. Search engine (Google by default), home page, theme (light, dark or match the system), the layout for new tabs, downloads folder, clearing browsing data, and updates. Panel sizes, settings and saved layouts are kept between launches.
- **Resizable panels:** drag the left edge of the side panel or the top edge of the console. Double-click an edge to reset it.
- **Tour:** a short walkthrough on first launch, replayable from Settings or the command palette.
- **Devices:** iPhone SE, 16e, 16, 17 Pro, Air, 16 Plus, 17 Pro Max, iPhone Duo (front screen and opened inner screen), Pixel 8, iPads, laptops and desktops. The iPhone Duo sizes are Apple's published pixel sizes divided by 3, as on every recent iPhone.
- **Tools:** per-pane and all-pane screenshots at the device's full size, a console with logs tagged by device, social card previews and a ⌘K command palette.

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
- **Projects:** open a project folder from the Project panel, choose one of its package.json scripts (like `npm run dev`) and press Run. milk crate runs it with npm, pnpm, yarn or bun to match the lockfile, shows its output, finds the local address it prints and loads it into every pane. Stop ends it, and it also stops when milk crate quits. milk crate doesn't install the project's packages.
- **Save to project:** finds where each style edit belongs in the project: the stylesheet file the page loads, the SCSS behind compiled CSS (through its source map), or the rule's selector in the project's CSS, SCSS and component files, including CSS inside a component's JavaScript. You review a diff of every file before anything is written. A file that changed on disk since the review is never overwritten, a copy of each original is kept in the app's data folder, and Undo last save puts the files back. Only existing files inside the project folder are written. A small web-components sample for trying it is in `examples/web-components-sample`.
- **Other browsers:** Firefox and WebKit (the engine inside Safari) panes run the page in that engine and show it live, with clicks, scrolling and typing passed through and the same edits applied. The engines download once (about 150 MB) to the app's data folder. A compatibility check compares which of the page's CSS each engine supports. WebKit isn't Safari itself, and Firefox has no mobile mode.

Build it:

```
cd desktop
npm install
npm start                # run it
npm run dist:win         # portable .exe in desktop/dist
npm run installer:win    # setup .exe (needs makensis, run after dist:win)
```

### Updates

The app checks `updateFeed` in `desktop/package.json` (now `https://raw.githubusercontent.com/VincentFeliciano/milk-crate-updates/main/latest.json`) at start and every 6 hours, or from Settings. When a newer version is there it offers to download it, checks its SHA-512, then the installed app runs the setup silently (`/S /RELAUNCH`), which waits for milk crate to close, updates it in place and opens it again. A portable copy downloads the new portable .exe next to itself and opens it.

The feed lives in a separate public repo that holds only builds, so the app needs no token and this source repo stays private. To publish an update:

1. Raise `version` in `desktop/package.json` and `VERSION` in `desktop/installer/milkcrate.nsi`, and write `desktop/release-notes.md`.
2. Build: `npm run dist:win`, then `npm run installer:win`, then `npm run feed`. That writes `desktop/dist/update-feed/` with `latest.json` and both .exe files.
3. Commit those three files to the main branch of the public `milk-crate-updates` repo. Each file must stay under GitHub's 100 MB limit.

Apps on the old version find it at their next check.

The builds aren't code-signed, so Windows SmartScreen warns on first run: choose **More info**, then **Run anyway**.

## Logo

`tools/logo.cjs` draws the logo (`logo.svg`, `logo.png` and the app icons).

## How it works

Each pane is a `srcdoc` iframe with a small bridge script injected into its head. The app and the panes talk only through `postMessage`, so it also works inside sandboxed hosts. In the desktop app the same bridge runs in each `<webview>` and talks to the app over Electron IPC.

# Web components sample

A small shop page for testing milk crate's Projects panel and Shadow DOM tools.

- `npm install` once, then `npm run dev` (or open the folder in milk crate's Projects panel and press Run).
- `src/styles/main.scss` is compiled on each request with a source map, so page edits can be saved back to the SCSS.
- `<site-header>` keeps its styles in its JS file as an adopted stylesheet.
- `<product-card>` loads `product-card.css` through a link inside its shadow root.
- `<product-list>` has a `<style>` inside its shadow root, and its cards are shadow roots inside that shadow root.

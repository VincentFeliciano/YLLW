// Styles live in this file and are shared through an adopted stylesheet.
const styles = `
:host {
  display: block;
  background: #14213d;
  color: #ffffff;
}
.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  max-width: 1080px;
  margin: 0 auto;
  padding: 14px 24px;
}
.logo {
  font-weight: 700;
  font-size: 20px;
  letter-spacing: 0.02em;
}
nav a {
  color: #fca311;
  margin-left: 18px;
  text-decoration: none;
}
`;
const sheet = new CSSStyleSheet();
sheet.replaceSync(styles);

class SiteHeader extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [sheet];
    root.innerHTML = `
      <div class="bar">
        <span class="logo">Field Shop</span>
        <nav><a href="#shop">Shop</a><a href="#about">About</a><a href="#help">Help</a></nav>
      </div>`;
  }
}
customElements.define('site-header', SiteHeader);

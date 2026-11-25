// Styles live in product-card.css and load through a <link> inside the shadow root.
class ProductCard extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <link rel="stylesheet" href="/src/components/product-card.css">
      <article class="card">
        <div class="swatch" part="swatch"></div>
        <h3 class="title"></h3>
        <div class="price"></div>
        <button class="buy" type="button">Add to bag</button>
      </article>`;
  }
  connectedCallback() {
    this.shadowRoot.querySelector('.title').textContent = this.getAttribute('name') || 'Product';
    this.shadowRoot.querySelector('.price').textContent = this.getAttribute('price') || '';
    this.shadowRoot.querySelector('.swatch').style.background = this.getAttribute('color') || '#e5e5e5';
  }
}
customElements.define('product-card', ProductCard);

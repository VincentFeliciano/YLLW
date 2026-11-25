// Styles live in this file as a <style> element inside the shadow root.
// The cards inside are web components too, so they sit in a shadow root within a shadow root.
const items = [
  ['Trail jacket', '$180', '#2b59c3'],
  ['Wool beanie', '$32', '#fca311'],
  ['Day pack', '$95', '#14213d'],
];
class ProductList extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        :host {
          display: block;
          max-width: 1080px;
          margin: 0 auto;
          padding: 32px 24px;
        }
        .grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 20px;
        }
        .count {
          color: #5c6370;
          font-size: 14px;
        }
      </style>
      <slot name="title"></slot>
      <p class="count">${items.length} items</p>
      <div class="grid">
        ${items.map(([n, p, c]) => `<product-card name="${n}" price="${p}" color="${c}"></product-card>`).join('')}
      </div>`;
  }
}
customElements.define('product-list', ProductList);

// milk crate logo: corner-on isometric crate (close to a cube) with a thick
// rim, handle slots on both sides and vertical bars with crossbars.
const fs = require('fs');
const INK = '#1c1c1f', WHITE = '#fff', SIDE = '#f2f0eb', INNER = '#e2dfd8';
function face(detail, S) {
  const full = detail === 'full';
  const w = 24, h = 26, rim = 4.6, band = full ? 21.5 : 21;
  let s = `<path d="M0 ${rim}H${w}M0 ${band}H${w}" fill="none" ${S}/>`;
  s += `<rect x="7" y="6.3" width="10" height="4" rx="2" fill="${INNER}" ${S}/>`;
  const bars = full ? [4.8, 9.6, 14.4, 19.2] : [8, 16];
  const top = 12.4;
  let d = `M0 ${top}H${w}`;
  if (full) d += `M0 ${(top + band) / 2}H${w}`;
  bars.forEach((u) => { d += `M${u} ${top}V${band}`; });
  s += `<path d="${d}" fill="none" ${S}/>`;
  return s;
}
function crate(detail = 'full', size = 64) {
  const full = detail === 'full', sw = full ? 1.15 : 2.1;
  const S = `stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"`;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">`;
  // top: outer rim and the open inside
  s += `<path d="M32 6L56 18L32 30L8 18Z" fill="${WHITE}" ${S}/>`;
  s += `<path d="M32 ${full ? 9.6 : 10.5}L${full ? 50.6 : 49}  18L32 ${full ? 26.4 : 25.5}L${full ? 13.4 : 15} 18Z" fill="${INNER}" ${S}/>`;
  if (full) s += `<path d="M32 9.6V15.5M13.4 18L32 27.3" fill="none" ${S} opacity=".45"/>`;
  // sides
  s += `<g transform="matrix(1 .5 0 1 8 18)"><rect width="24" height="26" fill="${WHITE}" ${S}/>${face(detail, S)}</g>`;
  s += `<g transform="matrix(1 -.5 0 1 32 30)"><rect width="24" height="26" fill="${SIDE}" ${S}/>${face(detail, S)}</g>`;
  return s + `</svg>`;
}
module.exports = { crate };
if (require.main === module) { fs.writeFileSync('full.svg', crate('full', 256)); fs.writeFileSync('small.svg', crate('small', 32)); }

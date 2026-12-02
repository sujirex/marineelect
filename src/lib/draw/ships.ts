/** Simple side-profile silhouettes by ship type (bow to the right), 240 × 70 viewBox. */
import type { ShipType } from '../model';

const hull = (bow = 228, stern = 14, deck = 34, keel = 56) =>
  `<path class="hullp" d="M${stern},${deck} L${bow - 10},${deck} L${bow},${deck - 6} L${bow - 14},${keel} L${stern + 12},${keel} Q${stern},${keel - 4} ${stern},${deck} Z" />`;
const wl = `<line x1="6" x2="234" y1="48" y2="48" class="wl" />`;

export function silhouette(t: ShipType, label: string) {
  let g = '';
  switch (t) {
    case 'bulk':
      g = hull() + `<rect x="22" y="14" width="26" height="20" class="sup" /><rect x="40" y="8" width="5" height="8" class="fun" />`
        + [70, 110, 150, 190].map((x) => `<rect x="${x - 14}" y="30" width="28" height="4" class="sup" /><path d="M${x + 16},34 V16 L${x - 6},6" class="feat" />`).join('');
      break;
    case 'tanker':
      g = hull() + `<rect x="20" y="12" width="28" height="22" class="sup" /><rect x="40" y="6" width="5" height="8" class="fun" /><path d="M60,30 H218" class="feat" /><path d="M128,30 V22 M138,30 V22 M128,22 H138" class="feat" /><circle cx="210" cy="28" r="3" class="feat" />`;
      break;
    case 'container':
      g = hull() + `<rect x="30" y="10" width="20" height="24" class="sup" /><rect x="44" y="4" width="5" height="8" class="fun" />`
        + Array.from({ length: 8 }, (_, i) => `<rect x="${58 + i * 20}" y="${20 - (i % 3 === 1 ? 4 : 0)}" width="18" height="${14 + (i % 3 === 1 ? 4 : 0)}" class="box" />`).join('');
      break;
    case 'offshore':
      g = `<path class="hullp" d="M14,38 L150,38 L160,26 L222,26 L230,20 L216,56 L26,56 Q14,52 14,38 Z" /><rect x="160" y="6" width="44" height="20" class="sup" /><rect x="168" y="10" width="30" height="5" class="box" /><path d="M24,38 V32 M150,38 V32 M24,32 H150" class="feat" />`;
      break;
    case 'ropax':
      g = hull(230, 12, 30, 56) + `<rect x="40" y="10" width="150" height="20" class="sup" /><rect x="60" y="2" width="110" height="8" class="sup" /><rect x="84" y="-4" width="8" height="8" class="fun" /><rect x="140" y="-4" width="8" height="8" class="fun" />`;
      break;
    case 'tug':
      g = `<path class="hullp" d="M70,36 L180,36 L190,30 L176,56 L84,56 Q70,52 70,36 Z" /><rect x="128" y="18" width="34" height="18" class="sup" /><rect x="136" y="10" width="20" height="8" class="sup" /><path d="M96,36 V28 H104 V36" class="feat" />`;
      break;
    case 'lng':
      g = hull() + `<rect x="20" y="12" width="26" height="22" class="sup" />` + [80, 125, 170].map((x) => `<path d="M${x - 18},34 A20,18 0 0 1 ${x + 18},34" class="box" />`).join('');
      break;
    default:
      g = hull() + `<rect x="24" y="14" width="26" height="20" class="sup" /><rect x="40" y="8" width="5" height="8" class="fun" />` + [90, 150].map((x) => `<path d="M${x},34 V12 L${x + 20},20" class="feat" />`).join('');
  }
  return `<svg viewBox="0 -6 240 70" class="silh" role="img" aria-label="${label}">${g}${wl}</svg>`;
}

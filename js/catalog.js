// The game list. To add a game: make a page in /games, then add an entry here.
// (Later, games made in your Studio can be loaded from the database and merged in.)
import { svgImg, fmtNum } from "./ui.js";
import { gameArt, ART_KINDS } from "./art.js";

const T_OBBY = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4cb8ff"/><stop offset="1" stop-color="#bfeaff"/></linearGradient>
<linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc21e"/><stop offset=".5" stop-color="#ff6a1a"/><stop offset="1" stop-color="#d9230f"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#s)"/>
<circle cx="246" cy="58" r="26" fill="#fff7c9"/>
<rect x="30" y="60" width="54" height="14" rx="7" fill="#fff" opacity=".8"/><rect x="48" y="52" width="30" height="14" rx="7" fill="#fff" opacity=".8"/>
<path d="M0 238 Q25 222 50 238 T100 238 T150 238 T200 238 T250 238 T300 238 V300 H0Z" fill="url(#l)"/>
<circle cx="70" cy="262" r="6" fill="#ffd56a"/><circle cx="190" cy="270" r="4" fill="#ffd56a"/><circle cx="250" cy="258" r="5" fill="#ffd56a"/>
<rect x="18" y="200" width="62" height="18" rx="3" fill="#4ade80"/><rect x="18" y="212" width="62" height="6" rx="2" fill="#16a34a"/>
<rect x="98" y="172" width="44" height="16" rx="3" fill="#60a5fa"/><rect x="98" y="183" width="44" height="5" rx="2" fill="#2563eb"/>
<rect x="160" y="142" width="44" height="16" rx="3" fill="#a78bfa"/><rect x="160" y="153" width="44" height="5" rx="2" fill="#7c3aed"/>
<rect x="214" y="110" width="70" height="18" rx="3" fill="#fbbf24"/><rect x="214" y="122" width="70" height="6" rx="2" fill="#d97706"/>
<line x1="262" y1="60" x2="262" y2="110" stroke="#374151" stroke-width="4"/><path d="M264 62 L292 72 L264 82Z" fill="#ef4444"/>
<g transform="translate(140 104) rotate(-12)">
<rect x="-7" y="-36" width="14" height="13" rx="2" fill="#ffcf9e"/><rect x="-10" y="-22" width="20" height="16" rx="2" fill="#4f7cff"/>
<rect x="-16" y="-30" width="6" height="14" rx="2" fill="#ffcf9e"/><rect x="10" y="-30" width="6" height="14" rx="2" fill="#ffcf9e"/>
<rect x="-10" y="-6" width="9" height="14" rx="2" fill="#2f3542"/><rect x="1" y="-8" width="9" height="14" rx="2" fill="#2f3542"/></g>
<rect x="0" y="0" width="300" height="300" fill="none"/></svg>`;

const T_TYCOON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#86efac"/><stop offset="1" stop-color="#22a35a"/></linearGradient>
<radialGradient id="f" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#ff9f1a"/><stop offset="1" stop-color="#e5470f"/></radialGradient></defs>
<rect width="300" height="300" fill="url(#g)"/>
<rect x="20" y="186" width="200" height="34" rx="6" fill="#374151"/>
<g fill="#4b5563"><rect x="30" y="192" width="14" height="22" rx="2"/><rect x="60" y="192" width="14" height="22" rx="2"/><rect x="90" y="192" width="14" height="22" rx="2"/><rect x="120" y="192" width="14" height="22" rx="2"/><rect x="150" y="192" width="14" height="22" rx="2"/><rect x="180" y="192" width="14" height="22" rx="2"/></g>
<rect x="212" y="140" width="72" height="96" rx="8" fill="#52525b"/><rect x="224" y="166" width="48" height="50" rx="6" fill="url(#f)"/>
<rect x="32" y="62" width="40" height="44" rx="5" fill="#6b7280"/><rect x="32" y="62" width="40" height="10" rx="4" fill="#9ca3af"/><rect x="44" y="106" width="16" height="10" fill="#4b5563"/>
<rect x="100" y="48" width="40" height="58" rx="5" fill="#d97706"/><rect x="100" y="48" width="40" height="10" rx="4" fill="#fbbf24"/><rect x="112" y="106" width="16" height="10" fill="#92400e"/>
<rect x="160" y="62" width="40" height="44" rx="5" fill="#0891b2"/><rect x="160" y="62" width="40" height="10" rx="4" fill="#22d3ee"/><rect x="172" y="106" width="16" height="10" fill="#155e75"/>
<rect x="45" y="140" width="14" height="14" rx="2" fill="#d1d5db"/><rect x="113" y="128" width="14" height="14" rx="2" fill="#fbbf24"/><rect x="173" y="152" width="14" height="14" rx="2" fill="#67e8f9"/>
<rect x="70" y="172" width="14" height="14" rx="2" fill="#d1d5db"/><rect x="140" y="172" width="14" height="14" rx="2" fill="#fbbf24"/>
<g font-family="Arial Black,Arial,sans-serif" font-weight="900" text-anchor="middle">
<circle cx="250" cy="70" r="26" fill="#facc15" stroke="#ca8a04" stroke-width="5"/><text x="250" y="81" font-size="30" fill="#a16207">$</text>
<circle cx="214" cy="40" r="15" fill="#facc15" stroke="#ca8a04" stroke-width="4"/><text x="214" y="47" font-size="18" fill="#a16207">$</text></g>
<rect x="20" y="246" width="260" height="34" rx="8" fill="#15803d" opacity=".5"/></svg>`;

const T_RAIN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e1b4b"/><stop offset="1" stop-color="#6d28d9"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#b)"/>
<g fill="#fff" opacity=".5"><circle cx="30" cy="40" r="1.5"/><circle cx="120" cy="20" r="1.2"/><circle cx="210" cy="50" r="1.6"/><circle cx="270" cy="120" r="1.2"/><circle cx="60" cy="140" r="1.3"/></g>
<g stroke-width="3" stroke-linecap="round" opacity=".45"><line x1="62" y1="20" x2="62" y2="60" stroke="#f472b6"/><line x1="176" y1="40" x2="176" y2="96" stroke="#38bdf8"/><line x1="246" y1="100" x2="246" y2="150" stroke="#facc15"/><line x1="112" y1="110" x2="112" y2="150" stroke="#4ade80"/></g>
<rect x="44" y="60" width="36" height="36" rx="5" fill="#f472b6" transform="rotate(14 62 78)"/>
<rect x="152" y="96" width="48" height="48" rx="6" fill="#38bdf8" transform="rotate(-10 176 120)"/>
<rect x="230" y="150" width="32" height="32" rx="5" fill="#facc15" transform="rotate(22 246 166)"/>
<rect x="96" y="150" width="32" height="32" rx="5" fill="#4ade80" transform="rotate(-18 112 166)"/>
<circle cx="220" cy="60" r="13" fill="#fde047" stroke="#ca8a04" stroke-width="4"/>
<rect x="0" y="262" width="300" height="38" fill="#312e81"/>
<g transform="translate(150 262)"><rect x="-10" y="-62" width="20" height="18" rx="3" fill="#ffcf9e"/>
<rect x="-6" y="-56" width="3" height="5" fill="#1b1d22"/><rect x="3" y="-56" width="3" height="5" fill="#1b1d22"/>
<rect x="-14" y="-43" width="28" height="22" rx="2" fill="#ef4444"/><rect x="-22" y="-43" width="8" height="20" rx="2" fill="#ffcf9e"/><rect x="14" y="-43" width="8" height="20" rx="2" fill="#ffcf9e"/>
<rect x="-14" y="-21" width="13" height="21" rx="2" fill="#1f2937"/><rect x="1" y="-21" width="13" height="21" rx="2" fill="#1f2937"/></g></svg>`;

const C = ["#ef4444", "#3b82f6", "#22c55e", "#facc15", "#a855f7", "#f97316"];
const tiles = (() => {
  let out = "", k = 7;
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
    k = (k * 37 + 11) % 97;
    const gone = (x + y * 3) % 5 === 0 && !(x === 2 && y === 3);
    out += `<rect x="${x * 30}" y="${y * 30}" width="27" height="27" rx="3" fill="${gone ? "#1f2030" : C[k % 6]}"/>`;
  }
  return out;
})();
const T_COLOR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<rect width="300" height="300" fill="#141526"/>
<g transform="translate(150 186) scale(1 .58) rotate(45) translate(-90 -90)">${tiles}</g>
<g transform="translate(154 190)"><rect x="-8" y="-46" width="16" height="15" rx="3" fill="#ffcf9e"/><rect x="-11" y="-32" width="22" height="18" rx="2" fill="#4f7cff"/><rect x="-11" y="-14" width="10" height="16" rx="2" fill="#2f3542"/><rect x="1" y="-14" width="10" height="16" rx="2" fill="#2f3542"/></g>
<rect x="88" y="26" width="124" height="46" rx="23" fill="#ef4444"/>
<text x="150" y="60" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="28" fill="#fff">RED!</text></svg>`;


// Gamepass icons (simple original shapes)
const PI = paths => `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
const PASS_ICON = {
  speed: PI(`<path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="#fff" stroke="none"/>`),
  jump: PI(`<path d="M12 21V8M6 13l6-6 6 6M6 4h12"/>`),
  cash: PI(`<path d="M12 2v20M17 6.5C17 4.6 14.8 4 12 4S7 5 7 7.5 9.5 10.5 12 11s5 1.5 5 4-2.2 3.5-5 3.5-5-.8-5-2.8"/>`),
  clock: PI(`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`),
  shield: PI(`<path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z" fill="#fff" stroke="none"/>`),
  magnet: PI(`<path d="M6 3v8a6 6 0 0 0 12 0V3M6 7h4M14 7h4"/>`),
  crown: PI(`<path d="M3 18h18L19 7l-4 4-3-6-3 6-4-4z" fill="#fff" stroke="none"/>`),
  heart: PI(`<path d="M12 21s-7-4.4-9.3-9C1 8.4 3 4.5 6.8 4.5c2.2 0 3.6 1.3 5.2 3.2 1.6-1.9 3-3.2 5.2-3.2C21 4.5 23 8.4 21.3 12 19 16.6 12 21 12 21z" fill="#fff" stroke="none"/>`),
  snow: PI(`<path d="M12 2v20M4 6l16 12M20 6L4 18M9 3l3 3 3-3M9 21l3-3 3 3"/>`),
  bolt: PI(`<path d="M7 2h10l-3 7h5L9 22l2-9H6z" fill="#fff" stroke="none"/>`),
  box: PI(`<path d="M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10"/>`),
  spark: PI(`<path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5L19 19M19 5l-3.5 3.5M8.5 15.5L5 19"/>`),
};

const T_CANDY = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb3dc"/><stop offset="1" stop-color="#ffe4f1"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#s)"/>
<g opacity=".9"><rect x="20" y="40" width="20" height="260" fill="#f472b6"/><rect x="20" y="40" width="20" height="14" fill="#fff"/><rect x="20" y="80" width="20" height="14" fill="#fff"/><rect x="20" y="120" width="20" height="14" fill="#fff"/>
<rect x="258" y="70" width="20" height="230" fill="#a78bfa"/><rect x="258" y="100" width="20" height="14" fill="#fff"/><rect x="258" y="140" width="20" height="14" fill="#fff"/></g>
<path d="M60 250 L150 210 L240 250 L150 290Z" fill="#fb7185"/><path d="M60 250 L150 290 L150 300 L60 260Z" fill="#e11d74"/>
<path d="M100 196 L150 174 L200 196 L150 218Z" fill="#38bdf8"/>
<path d="M120 140 L150 127 L180 140 L150 153Z" fill="#22c55e"/><path d="M140 150 v-30 M160 150 v-30" stroke="#16a34a" stroke-width="4"/>
<path d="M130 92 L150 84 L170 92 L150 100Z" fill="#ffc83d"/><line x1="150" y1="40" x2="150" y2="90" stroke="#374151" stroke-width="4"/><path d="M152 42 L176 50 L152 58Z" fill="#ef4444"/>
<circle cx="110" cy="166" r="8" fill="#fde047" stroke="#ca8a04" stroke-width="3"/><circle cx="200" cy="120" r="8" fill="#fde047" stroke="#ca8a04" stroke-width="3"/></svg>`;

const T_SPIRAL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fb6ff"/><stop offset="1" stop-color="#c9ecff"/></linearGradient>
<linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb21e"/><stop offset="1" stop-color="#e5300f"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#s)"/><rect y="250" width="300" height="50" fill="url(#l)"/>
<rect x="140" y="40" width="20" height="215" fill="#57534e"/>
<g><rect x="40" y="215" width="34" height="40" fill="#4ade80"/><rect x="86" y="190" width="30" height="65" fill="#60a5fa"/><rect x="190" y="170" width="30" height="85" fill="#a78bfa"/>
<rect x="232" y="140" width="30" height="115" fill="#f472b6"/><rect x="186" y="104" width="28" height="18" fill="#fff" opacity=".85"/><rect x="88" y="92" width="30" height="163" fill="#fbbf24" opacity=".9"/>
<rect x="128" y="34" width="44" height="14" fill="#ffc83d"/></g>
<line x1="150" y1="0" x2="150" y2="34" stroke="#374151" stroke-width="4"/><path d="M152 4 L176 12 L152 20Z" fill="#ef4444"/>
<rect x="72" y="88" width="62" height="6" fill="#ff3d1a" transform="rotate(-15 103 91)"/></svg>`;

const T_LAVA = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1030"/><stop offset="1" stop-color="#7a1d1d"/></linearGradient>
<linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd23e"/><stop offset=".4" stop-color="#ff6a1a"/><stop offset="1" stop-color="#b3200f"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#s)"/>
<rect x="40" y="70" width="60" height="14" rx="3" fill="#a3a8b3"/><rect x="150" y="40" width="60" height="14" rx="3" fill="#a3a8b3"/><rect x="200" y="120" width="60" height="14" rx="3" fill="#a3a8b3"/>
<rect x="90" y="150" width="60" height="14" rx="3" fill="#a3a8b3"/><rect x="30" y="200" width="60" height="14" rx="3" fill="#a3a8b3"/>
<path d="M0 195 Q30 180 60 195 T120 195 T180 195 T240 195 T300 195 V300 H0Z" fill="url(#l)"/>
<g fill="#fff3b0" opacity=".8"><circle cx="70" cy="230" r="6"/><circle cx="200" cy="250" r="8"/><circle cx="250" cy="215" r="5"/></g>
<path d="M150 180 l8 -18 l8 18" stroke="#ffd23e" stroke-width="5" fill="none"/><path d="M128 200 l8 -26 l8 26" stroke="#ffd23e" stroke-width="5" fill="none"/>
<g transform="translate(120 150)"><rect x="-7" y="-36" width="14" height="13" rx="2" fill="#ffcf9e"/><rect x="-10" y="-22" width="20" height="16" rx="2" fill="#22c55e"/><rect x="-10" y="-6" width="9" height="6" fill="#2f3542"/><rect x="1" y="-6" width="9" height="6" fill="#2f3542"/></g></svg>`;

const T_ARENA = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e1b4b"/><stop offset=".55" stop-color="#7c3aed"/><stop offset="1" stop-color="#f97316"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#s)"/>
<path d="M0 210 L300 210 L300 300 L0 300Z" fill="#2a2f45"/>
<rect x="18" y="150" width="56" height="60" fill="#14b8a6"/><rect x="18" y="150" width="56" height="8" fill="#5eead4"/>
<rect x="226" y="132" width="58" height="78" fill="#f59e0b"/><rect x="226" y="132" width="58" height="8" fill="#fcd34d"/>
<rect x="110" y="176" width="80" height="34" fill="#4f7cff"/><rect x="110" y="176" width="80" height="6" fill="#93b0ff"/>
<path d="M70 120 L250 96" stroke="#fff1a8" stroke-width="4" stroke-linecap="round" opacity=".9"/>
<path d="M60 100 L248 82" stroke="#fff1a8" stroke-width="2" stroke-linecap="round" opacity=".6"/>
<g transform="translate(78 128)"><rect x="-9" y="-46" width="18" height="17" rx="2" fill="#ffcf9e"/><rect x="-13" y="-28" width="26" height="22" rx="2" fill="#ef4444"/>
<rect x="-13" y="-6" width="12" height="20" rx="2" fill="#2f3542"/><rect x="1" y="-6" width="12" height="20" rx="2" fill="#2f3542"/>
<rect x="10" y="-26" width="30" height="8" rx="2" fill="#ffcf9e"/><rect x="24" y="-31" width="36" height="9" rx="2" fill="#2f3542"/><rect x="58" y="-29" width="12" height="5" fill="#111"/></g>
<g transform="translate(250 92)" fill="none" stroke="#fff" stroke-width="5"><circle r="24"/><path d="M0 -36V-14M0 14V36M-36 0H-14M14 0H36"/></g>
<circle cx="250" cy="92" r="4" fill="#ff4d4d"/>
<text x="150" y="268" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="38" fill="#fff" stroke="#1e1b4b" stroke-width="6" paint-order="stroke">BLITZ</text></svg>`;

const T_JET = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0ea5e9"/><stop offset="1" stop-color="#bae6fd"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#s)"/>
<rect x="30" y="200" width="70" height="20" rx="10" fill="#fff" opacity=".8"/><rect x="200" y="60" width="80" height="20" rx="10" fill="#fff" opacity=".8"/>
<rect x="180" y="0" width="44" height="110" fill="#22c55e"/><rect x="174" y="96" width="56" height="18" fill="#16a34a"/>
<rect x="180" y="190" width="44" height="110" fill="#22c55e"/><rect x="174" y="186" width="56" height="18" fill="#16a34a"/>
<circle cx="250" cy="150" r="10" fill="#fde047" stroke="#ca8a04" stroke-width="3"/>
<g transform="translate(110 160) rotate(-12)"><rect x="-26" y="-20" width="12" height="28" rx="3" fill="#6b7280"/>
<path d="M-26 8 l6 22 l6 -22z" fill="#f97316"/><path d="M-23 8 l3 12 l3 -12z" fill="#fde047"/>
<rect x="-7" y="-36" width="14" height="13" rx="2" fill="#ffcf9e"/><rect x="-10" y="-22" width="20" height="18" rx="2" fill="#ef4444"/>
<rect x="-10" y="-4" width="9" height="14" rx="2" fill="#2f3542"/><rect x="1" y="-4" width="9" height="14" rx="2" fill="#2f3542"/></g></svg>`;


const T_GARDEN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#d9f99d"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#s)"/>
<circle cx="248" cy="56" r="28" fill="#fde047"/><circle cx="248" cy="56" r="38" fill="#fde047" opacity=".25"/>
<rect x="34" y="52" width="60" height="16" rx="8" fill="#fff" opacity=".85"/><rect x="52" y="42" width="34" height="16" rx="8" fill="#fff" opacity=".85"/>
<rect x="0" y="150" width="300" height="150" fill="#5cae4a"/>
<path d="M30 168 H270 L286 284 H14Z" fill="#7a4a24"/><path d="M30 168 H270 L272 178 H28Z" fill="#9a6232"/>
<g stroke="#62391b" stroke-width="5" opacity=".7"><path d="M28 205 H272"/><path d="M22 245 H278"/></g>
<g><path d="M78 188 l-9 34 l-9 -34z" fill="#f97316"/><path d="M69 186 l-7 -14 M69 186 l0 -16 M69 186 l7 -14" stroke="#22c55e" stroke-width="5" stroke-linecap="round"/></g>
<g><path d="M150 188 l-9 34 l-9 -34z" fill="#f97316"/><path d="M141 186 l-7 -14 M141 186 l0 -16 M141 186 l7 -14" stroke="#22c55e" stroke-width="5" stroke-linecap="round"/></g>
<g transform="translate(222 200)"><circle r="17" fill="#16a34a"/><circle cx="-9" cy="-4" r="6" fill="#ef4444"/><circle cx="8" cy="-8" r="6" fill="#ef4444"/><circle cx="4" cy="8" r="6" fill="#ef4444"/></g>
<g transform="translate(100 252)"><circle r="16" fill="#facc15" stroke="#ca8a04" stroke-width="3"/><circle r="22" fill="#fde047" opacity=".35"/></g>
<g transform="translate(196 258)"><ellipse rx="22" ry="15" fill="#22c55e"/><path d="M-18 -4 Q0 -12 18 -4 M-20 4 Q0 -4 20 4" stroke="#14532d" stroke-width="3" fill="none"/></g>
<text x="150" y="140" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="30" fill="#fff" stroke="#166534" stroke-width="6" paint-order="stroke">GARDEN GROW</text></svg>`;

const T_BRAINROT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<rect width="300" height="300" fill="#4b9a45"/><rect x="110" y="0" width="80" height="300" fill="#b91c1c"/><rect x="104" y="0" width="6" height="300" fill="#facc15"/><rect x="190" y="0" width="6" height="300" fill="#facc15"/>
<rect x="10" y="40" width="90" height="110" fill="#1e3a8a" opacity=".55"/><rect x="200" y="160" width="90" height="110" fill="#7f1d1d" opacity=".55"/>
<rect x="196" y="190" width="8" height="60" fill="#ef4444"/>
<g transform="translate(150 205)"><g stroke="#1f2937" stroke-width="6" stroke-linecap="round"><path d="M-22 22 V48 M-8 22 V48 M8 22 V48 M22 22 V48"/></g>
<rect x="-46" y="-30" width="92" height="56" rx="12" fill="#f97316" stroke="#7c2d12" stroke-width="4"/><path d="M-24 -30 l8 -24 l10 22 M24 -30 l-8 -24 l-10 22" fill="#f97316" stroke="#7c2d12" stroke-width="4"/>
<circle cx="-15" cy="-8" r="10" fill="#fff"/><circle cx="15" cy="-8" r="10" fill="#fff"/><circle cx="-13" cy="-6" r="5"/><circle cx="17" cy="-6" r="5"/><path d="M-10 8 Q0 16 10 8" stroke="#111" stroke-width="3" fill="none"/></g>
<g transform="translate(58 112)"><rect x="-12" y="-36" width="24" height="26" rx="6" fill="#ffcf9e"/><rect x="-14" y="-10" width="28" height="30" fill="#4f7cff"/><rect x="-14" y="20" width="12" height="22" fill="#2f3542"/><rect x="2" y="20" width="12" height="22" fill="#2f3542"/>
<g transform="translate(0 -56)"><ellipse rx="16" ry="12" fill="#22c55e" stroke="#14532d" stroke-width="3"/><circle cx="-5" cy="-2" r="3" fill="#111"/><circle cx="5" cy="-2" r="3" fill="#111"/></g></g>
<text x="150" y="72" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="31" fill="#fff" stroke="#7f1d1d" stroke-width="6" paint-order="stroke">BRAINROT</text>
<text x="150" y="108" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="31" fill="#facc15" stroke="#7f1d1d" stroke-width="6" paint-order="stroke">HEIST</text></svg>`;

const T_CASINO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><radialGradient id="csfelt" cx=".5" cy=".45" r=".7"><stop offset="0" stop-color="#22a55a"/><stop offset="1" stop-color="#0b3d22"/></radialGradient>
<radialGradient id="cscoin" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fde68a"/><stop offset=".6" stop-color="#f59e0b"/><stop offset="1" stop-color="#b45309"/></radialGradient></defs>
<rect width="300" height="300" fill="url(#csfelt)"/><circle cx="150" cy="150" r="128" fill="none" stroke="#fbbf24" stroke-width="5" stroke-dasharray="10 12" opacity=".55"/>
<g transform="rotate(-14 86 196)"><rect x="46" y="156" width="80" height="80" rx="16" fill="#fff" stroke="#1f2937" stroke-width="5"/><circle cx="66" cy="176" r="8" fill="#ef4444"/><circle cx="86" cy="196" r="8" fill="#ef4444"/><circle cx="106" cy="216" r="8" fill="#ef4444"/></g>
<g transform="rotate(12 226 204)"><rect x="190" y="168" width="72" height="72" rx="14" fill="#fff" stroke="#1f2937" stroke-width="5"/><circle cx="208" cy="186" r="7" fill="#1f2937"/><circle cx="244" cy="186" r="7" fill="#1f2937"/><circle cx="208" cy="222" r="7" fill="#1f2937"/><circle cx="244" cy="222" r="7" fill="#1f2937"/></g>
<circle cx="150" cy="112" r="66" fill="url(#cscoin)" stroke="#92400e" stroke-width="7"/><circle cx="150" cy="112" r="48" fill="none" stroke="#fbbf24" stroke-width="5"/>
<path d="M118 132 L114 96 L132 110 L150 86 L168 110 L186 96 L182 132 Z" fill="#fde047" stroke="#92400e" stroke-width="5" stroke-linejoin="round"/>
<text x="150" y="282" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="40" fill="#fde047" stroke="#14532d" stroke-width="8" paint-order="stroke">CASINO</text>
</svg>`;
const T_DONATE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="dnsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#e0f2fe"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#dnsky)"/><rect y="215" width="300" height="85" fill="#4ade80"/>
<g transform="translate(150 150)"><rect x="-100" y="-70" width="200" height="140" fill="#3b82f6" stroke="#1e3a8a" stroke-width="6"/>
<rect x="-110" y="-86" width="220" height="22" rx="4" fill="#1d4ed8" stroke="#1e3a8a" stroke-width="5"/>
<rect x="-84" y="-52" width="168" height="66" rx="8" fill="#fff" stroke="#1e3a8a" stroke-width="4"/>
<text x="0" y="-25" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="26" fill="#1e3a8a">PLS</text>
<text x="0" y="6" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="26" fill="#1e3a8a">DONATE</text>
<rect x="-104" y="32" width="208" height="40" rx="6" fill="#f8fafc" stroke="#1e3a8a" stroke-width="5"/>
<rect x="-80" y="40" width="70" height="24" rx="6" fill="#22c55e"/><text x="-45" y="58" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-size="15" fill="#052e16">10</text>
<rect x="10" y="40" width="70" height="24" rx="6" fill="#22c55e"/><text x="45" y="58" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-size="15" fill="#052e16">100</text></g>
<g font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="34" fill="#16a34a" stroke="#fff" stroke-width="6" paint-order="stroke"><text x="34" y="62" transform="rotate(-14 34 62)">+50</text><text x="214" y="56" transform="rotate(12 214 56)">+500</text></g>
<text x="150" y="282" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="30" fill="#fde047" stroke="#1e3a8a" stroke-width="7" paint-order="stroke">🙏 BOOTHS</text>
</svg>`;
const T_BOAT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="bbsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#38bdf8"/><stop offset="1" stop-color="#bae6fd"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#bbsky)"/><circle cx="240" cy="58" r="26" fill="#fde047"/>
<rect y="190" width="300" height="110" fill="#2563eb"/><path d="M0 196 Q25 186 50 196 T100 196 T150 196 T200 196 T250 196 T300 196 V206 H0Z" fill="#93c5fd"/>
<g stroke="#111827" stroke-width="4" stroke-linejoin="round">
<rect x="60" y="164" width="30" height="30" fill="#b45309"/><rect x="90" y="164" width="30" height="30" fill="#b45309"/><rect x="120" y="164" width="30" height="30" fill="#94a3b8"/><rect x="150" y="164" width="30" height="30" fill="#b45309"/><rect x="180" y="164" width="30" height="30" fill="#b45309"/><rect x="210" y="164" width="30" height="30" fill="#ef4444"/>
<rect x="90" y="134" width="30" height="30" fill="#e5e7eb"/><rect x="180" y="134" width="30" height="30" fill="#e5e7eb"/>
<rect x="146" y="50" width="8" height="114" fill="#78350f"/><path d="M154 56 L222 128 L154 128Z" fill="#fff"/><path d="M146 66 L96 124 L146 124Z" fill="#fde68a"/></g>
<g transform="translate(250 232)"><rect x="-18" y="-14" width="36" height="24" rx="3" fill="#a16207" stroke="#111827" stroke-width="4"/><rect x="-20" y="-20" width="40" height="10" rx="3" fill="#facc15" stroke="#111827" stroke-width="4"/></g>
<text x="150" y="280" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="30" fill="#fde047" stroke="#1e3a8a" stroke-width="7" paint-order="stroke">BUILD A BOAT</text>
</svg>`;
const T_GOOBER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<rect width="300" height="300" fill="#8fd3ff"/><ellipse cx="150" cy="250" rx="190" ry="90" fill="#65c15c"/>
<ellipse cx="150" cy="215" rx="110" ry="34" fill="#4b5563"/><ellipse cx="150" cy="215" rx="70" ry="18" fill="#eadcb0"/>
<ellipse cx="90" cy="150" rx="42" ry="38" fill="#7dd3fc" stroke="#0369a1" stroke-width="4"/><circle cx="78" cy="144" r="9" fill="#fff"/><circle cx="104" cy="144" r="9" fill="#fff"/><circle cx="80" cy="146" r="4" fill="#111"/><circle cx="106" cy="146" r="4" fill="#111"/>
<rect x="190" y="118" width="62" height="62" rx="8" fill="#fcd34d" stroke="#b45309" stroke-width="4"/><circle cx="208" cy="144" r="8" fill="#fff"/><circle cx="234" cy="144" r="8" fill="#fff"/><circle cx="210" cy="146" r="4" fill="#111"/><circle cx="236" cy="146" r="4" fill="#111"/>
<line x1="221" y1="118" x2="221" y2="96" stroke="#b45309" stroke-width="4"/><circle cx="221" cy="92" r="8" fill="#fde047"/>
<text x="150" y="282" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="32" fill="#fff" stroke="#1e3a8a" stroke-width="7" paint-order="stroke">GOOBER GRAB</text>
</svg>`;
const T_ORBIT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><radialGradient id="oisun"><stop offset="0" stop-color="#fff7cc"/><stop offset=".5" stop-color="#ffd166"/><stop offset="1" stop-color="#ff9f1c" stop-opacity="0"/></radialGradient></defs>
<rect width="300" height="300" fill="#070a1f"/>
<g fill="#fff">${[[30,40],[260,30],[240,250],[50,260],[150,20],[280,150],[20,160],[200,280],[90,90],[220,90]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="1.6"/>`).join("")}</g>
<g fill="none" stroke-width="2.5"><ellipse cx="150" cy="150" rx="55" ry="22" stroke="#a8a29e" opacity=".6"/><ellipse cx="150" cy="150" rx="90" ry="36" stroke="#38bdf8" opacity=".6"/><ellipse cx="150" cy="150" rx="125" ry="50" stroke="#e879f9" opacity=".6"/></g>
<circle cx="150" cy="150" r="46" fill="url(#oisun)"/><circle cx="150" cy="150" r="24" fill="#ffd166"/>
<circle cx="200" cy="164" r="9" fill="#a8a29e" stroke="#111827" stroke-width="3"/><circle cx="64" cy="160" r="12" fill="#38bdf8" stroke="#111827" stroke-width="3"/><circle cx="248" cy="128" r="15" fill="#e879f9" stroke="#111827" stroke-width="3"/>
<text x="150" y="282" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="34" fill="#fde68a" stroke="#1e1b4b" stroke-width="7" paint-order="stroke">ORBIT IDLE</text>
</svg>`;
const T_COINS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="ccsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#38bdf8"/><stop offset="1" stop-color="#bae6fd"/></linearGradient><radialGradient id="ccg" cx=".35" cy=".35"><stop offset="0" stop-color="#fef9c3"/><stop offset=".6" stop-color="#facc15"/><stop offset="1" stop-color="#ca8a04"/></radialGradient></defs>
<rect width="300" height="300" fill="url(#ccsky)"/><rect y="200" width="300" height="100" fill="#4ade80"/>
${[[60,150,34],[150,110,52],[240,160,30],[100,225,24],[205,232,26]].map(([x,y,r])=>`<g><circle cx="${x}" cy="${y}" r="${r}" fill="url(#ccg)" stroke="#92400e" stroke-width="5"/><circle cx="${x}" cy="${y}" r="${r*0.62}" fill="none" stroke="#ca8a04" stroke-width="4"/><text x="${x}" y="${y+r*0.32}" text-anchor="middle" font-family="Arial Black, Arial" font-weight="900" font-size="${r*0.9}" fill="#92400e">$</text></g>`).join("")}
<text x="150" y="58" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="34" fill="#fde047" stroke="#713f12" stroke-width="7" paint-order="stroke">COLLECT 1M</text>
<text x="150" y="290" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="30" fill="#fff" stroke="#713f12" stroke-width="7" paint-order="stroke">COINS!</text>
</svg>`;
const T_SHRED = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<rect width="300" height="300" fill="#1e293b"/>
<g transform="rotate(-8 150 120)">${[0,1,2].map(i=>`<g transform="translate(${70+i*30} ${40+i*22})"><rect width="120" height="56" rx="6" fill="#86efac" stroke="#14532d" stroke-width="5"/><circle cx="60" cy="28" r="15" fill="none" stroke="#14532d" stroke-width="4"/><text x="60" y="36" text-anchor="middle" font-family="Arial Black, Arial" font-weight="900" font-size="22" fill="#14532d">$</text></g>`).join("")}</g>
<rect x="40" y="168" width="220" height="80" rx="10" fill="#dc2626" stroke="#111827" stroke-width="6"/>
<rect x="56" y="160" width="188" height="16" rx="4" fill="#111827"/>
${Array.from({length:14},(_,i)=>`<rect x="${62+i*13}" y="248" width="6" height="${22+((i*7)%18)}" fill="#86efac" stroke="#14532d" stroke-width="2"/>`).join("")}
<text x="150" y="218" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="30" fill="#fff" stroke="#7f1d1d" stroke-width="6" paint-order="stroke">SHRED $1B</text>
</svg>`;
const T_BEAT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="bbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e0b3a"/><stop offset="1" stop-color="#6d28d9"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#bbg)"/>
<g opacity=".55"><rect x="20" y="150" width="14" height="80" fill="#f472b6"/><rect x="40" y="120" width="14" height="110" fill="#a78bfa"/><rect x="60" y="170" width="14" height="60" fill="#38bdf8"/><rect x="226" y="130" width="14" height="100" fill="#38bdf8"/><rect x="246" y="160" width="14" height="70" fill="#a78bfa"/><rect x="266" y="110" width="14" height="120" fill="#f472b6"/></g>
<rect x="0" y="230" width="300" height="70" fill="#1e1235"/><rect x="0" y="228" width="300" height="5" fill="#f472b6"/>
<g stroke="#111" stroke-width="5" stroke-linejoin="round">
<path d="M40 60 l26 -24 v14 h30 v20 h-30 v14z" fill="#c24b99"/>
<path d="M128 36 h20 v30 h14 l-24 26 -24 -26 h14z" fill="#00e5ff"/>
<path d="M176 92 h20 v-30 h14 l-24 -26 -24 26 h14z" fill="#12fa05" transform="translate(24 0)"/>
<path d="M266 60 l-26 -24 v14 h-30 v20 h30 v14z" fill="#f9393f" transform="translate(0 0)"/>
</g>
<text x="150" y="170" font-family="Arial Black,Arial" font-size="40" font-weight="900" text-anchor="middle" fill="#fde047" stroke="#111" stroke-width="5" paint-order="stroke">BEAT</text>
<text x="150" y="212" font-family="Arial Black,Arial" font-size="34" font-weight="900" text-anchor="middle" fill="#f472b6" stroke="#111" stroke-width="5" paint-order="stroke">BATTLE</text>
</svg>`;

const T_NIGHT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><radialGradient id="nfg" cx=".5" cy=".55" r=".7"><stop offset="0" stop-color="#312e81"/><stop offset="1" stop-color="#020617"/></radialGradient></defs>
<rect width="300" height="300" fill="url(#nfg)"/>
<rect x="60" y="40" width="180" height="230" fill="#0b0f1a" stroke="#facc15" stroke-width="8" stroke-dasharray="16 10"/>
<g transform="translate(150 175)">
<rect x="-34" y="-20" width="68" height="70" rx="6" fill="#1d4ed8"/>
<rect x="-30" y="-78" width="60" height="50" rx="6" fill="#3b82f6"/>
<circle cx="-13" cy="-56" r="9" fill="#fde047"/><circle cx="13" cy="-56" r="9" fill="#fde047"/>
<circle cx="-13" cy="-56" r="18" fill="#fde047" opacity=".25"/><circle cx="13" cy="-56" r="18" fill="#fde047" opacity=".25"/>
<rect x="-14" y="-40" width="28" height="5" fill="#0b0f1a"/>
<line x1="0" y1="-78" x2="0" y2="-96" stroke="#94a3b8" stroke-width="4"/><circle cx="0" cy="-99" r="6" fill="#ef4444"/>
</g>
<text x="150" y="30" font-family="Arial Black,Arial" font-size="22" font-weight="900" text-anchor="middle" fill="#fde047">NIGHT SHIFT</text>
<rect x="196" y="236" width="80" height="46" rx="6" fill="#111827" stroke="#ef4444" stroke-width="3"/><text x="236" y="267" font-family="Arial Black,Arial" font-size="20" font-weight="900" text-anchor="middle" fill="#fff">12AM</text>
</svg>`;

const T_TAX = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="txg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#bbf7d0"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#txg)"/><rect y="210" width="300" height="90" fill="#65a30d"/>
<rect x="150" y="96" width="110" height="114" rx="6" fill="#475569"/><circle cx="205" cy="156" r="34" fill="#94a3b8" stroke="#334155" stroke-width="6"/><path d="M205 128v56M177 156h56" stroke="#334155" stroke-width="6"/>
<g fill="#22c55e" stroke="#14532d" stroke-width="3"><rect x="150" y="214" width="56" height="18" rx="3"/><rect x="160" y="196" width="56" height="18" rx="3"/><rect x="214" y="214" width="56" height="18" rx="3"/></g>
<g transform="translate(70 120)"><rect x="-22" y="0" width="44" height="58" fill="#111827"/><rect x="-6" y="2" width="12" height="40" fill="#fff"/><rect x="-3" y="4" width="6" height="34" fill="#dc2626"/>
<rect x="-18" y="58" width="15" height="34" fill="#111827"/><rect x="3" y="58" width="15" height="34" fill="#111827"/><rect x="-18" y="-36" width="36" height="36" fill="#fcd9b6"/><rect x="-19" y="-27" width="38" height="9" fill="#111827"/><rect x="-19" y="-42" width="38" height="9" fill="#111827"/>
<rect x="24" y="40" width="30" height="22" rx="3" fill="#78350f"/></g>
<text x="150" y="44" font-family="Arial Black,Arial" font-size="30" font-weight="900" text-anchor="middle" fill="#14532d" stroke="#fff" stroke-width="5" paint-order="stroke">TAX EVASION</text>
<text x="150" y="80" font-family="Arial Black,Arial" font-size="30" font-weight="900" text-anchor="middle" fill="#facc15" stroke="#14532d" stroke-width="5" paint-order="stroke">TYCOON</text>
</svg>`;

const T_SPIN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><radialGradient id="scg" cx=".5" cy=".6" r=".6"><stop offset="0" stop-color="#1e3a8a"/><stop offset="1" stop-color="#020617"/></radialGradient></defs>
<rect width="300" height="300" fill="url(#scg)"/>
<ellipse cx="150" cy="215" rx="130" ry="46" fill="#1e3a8a" stroke="#f472b6" stroke-width="6"/>
<g transform="translate(100 150)"><path d="M0 60 L-10 40 L10 40Z" fill="#cbd5e1"/><rect x="-18" y="28" width="36" height="14" rx="4" fill="#7f1d1d"/><ellipse cx="0" cy="26" rx="44" ry="12" fill="#cbd5e1"/><ellipse cx="0" cy="16" rx="42" ry="13" fill="#ef4444"/><path d="M-50 16 L-30 8 L-30 24Z M50 16 L30 8 L30 24Z" fill="#ef4444"/><ellipse cx="0" cy="6" rx="16" ry="6" fill="#7f1d1d"/></g>
<g transform="translate(200 140)"><path d="M0 60 L-10 40 L10 40Z" fill="#cbd5e1"/><rect x="-18" y="28" width="36" height="14" rx="4" fill="#1e3a8a"/><ellipse cx="0" cy="26" rx="44" ry="12" fill="#cbd5e1"/><ellipse cx="0" cy="16" rx="42" ry="13" fill="#38bdf8"/><ellipse cx="0" cy="6" rx="16" ry="6" fill="#1e3a8a"/></g>
<g fill="#fde047"><path d="M150 120 l8 18 l20 2 l-15 12 l5 20 l-18 -10 l-18 10 l5 -20 l-15 -12 l20 -2z"/></g>
<path d="M40 110 q30 -30 60 -10 M260 100 q-30 -30 -60 -6" stroke="#a5f3fc" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>
<text x="150" y="58" font-family="Arial Black,Arial" font-size="40" font-weight="900" text-anchor="middle" fill="#fff" stroke="#6366f1" stroke-width="6" paint-order="stroke">SPIN CLASH</text>
</svg>`;

const T_DRAW = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="dmbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4c1d95"/><stop offset="1" stop-color="#db2777"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#dmbg)"/>
<rect x="40" y="46" width="220" height="160" rx="14" fill="#fff" stroke="#111827" stroke-width="6" transform="rotate(-4 150 126)"/>
<g transform="rotate(-4 150 126)" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M80 170 Q110 90 150 130 T220 100" stroke="#3b82f6" stroke-width="9"/><circle cx="190" cy="92" r="20" stroke="#facc15" stroke-width="8"/><path d="M78 92 l18 18 M96 92 l-18 18" stroke="#ef4444" stroke-width="8"/></g>
<g transform="translate(206 156) rotate(40)"><rect x="-10" y="-60" width="20" height="96" rx="4" fill="#facc15" stroke="#111827" stroke-width="5"/><path d="M-10 36 L0 58 L10 36Z" fill="#fde68a" stroke="#111827" stroke-width="5"/><rect x="-10" y="-70" width="20" height="14" rx="4" fill="#f472b6" stroke="#111827" stroke-width="5"/></g>
<rect x="56" y="222" width="188" height="34" rx="12" fill="#111827" opacity=".7"/><text x="150" y="246" text-anchor="middle" font-family="Arial Black, Arial" font-weight="900" font-size="18" fill="#fff" letter-spacing="6">_ _ _ _ _</text>
<text x="150" y="290" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="32" fill="#fff" stroke="#4c1d95" stroke-width="7" paint-order="stroke">DRAW ME</text>
</svg>`;
const T_ZOMBIES = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="zsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4c1d95"/><stop offset="1" stop-color="#f97316"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#zsky)"/><circle cx="235" cy="70" r="34" fill="#fde68a" opacity=".9"/>
<rect x="0" y="150" width="70" height="80" fill="#1f2937"/><path d="M-6 152 L35 120 L76 152Z" fill="#111827"/><rect x="18" y="172" width="16" height="14" fill="#fbbf24"/>
<rect x="232" y="160" width="80" height="70" fill="#1f2937"/><path d="M226 162 L272 132 L318 162Z" fill="#111827"/>
<rect y="225" width="300" height="75" fill="#3f6b35"/><rect y="240" width="300" height="22" fill="#374151"/>
<g transform="translate(110 168)"><rect x="-14" y="-40" width="28" height="28" rx="5" fill="#7bb661"/><rect x="-8" y="-31" width="6" height="6" fill="#111"/><rect x="3" y="-31" width="6" height="6" fill="#b91c1c"/>
<rect x="-17" y="-12" width="34" height="36" fill="#475569"/><rect x="-17" y="-8" width="40" height="9" fill="#7bb661" transform="rotate(-8)"/><rect x="-46" y="-6" width="30" height="9" fill="#7bb661"/>
<rect x="-15" y="24" width="13" height="30" fill="#3f3f46"/><rect x="2" y="24" width="13" height="30" fill="#3f3f46"/></g>
<g transform="translate(190 176) scale(1.25)"><rect x="-14" y="-40" width="28" height="28" rx="5" fill="#4d7c0f"/><rect x="-8" y="-31" width="6" height="6" fill="#111"/><rect x="3" y="-31" width="6" height="6" fill="#111"/>
<rect x="-17" y="-12" width="34" height="36" fill="#7c2d12"/><rect x="-48" y="-8" width="32" height="9" fill="#4d7c0f"/><rect x="-48" y="6" width="32" height="9" fill="#4d7c0f"/>
<rect x="-15" y="24" width="13" height="30" fill="#3f3f46"/><rect x="2" y="24" width="13" height="30" fill="#3f3f46"/></g>
<text x="150" y="62" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="38" fill="#86efac" stroke="#14532d" stroke-width="7" paint-order="stroke">ZOMBIE</text>
<text x="150" y="102" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="25" fill="#fff" stroke="#14532d" stroke-width="6" paint-order="stroke">APOCALYPSE</text></svg>`;

const T_PETS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bae6fd"/><stop offset="1" stop-color="#fbcfe8"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#s)"/><rect x="0" y="190" width="300" height="110" fill="#7cc36a"/>
<path d="M170 120 L240 70 L310 120Z" fill="#db2777"/><rect x="185" y="118" width="110" height="80" fill="#fbcfe8"/><rect x="225" y="150" width="30" height="48" fill="#78350f"/>
<g transform="translate(95 205)"><ellipse rx="44" ry="30" fill="#c08552" stroke="#7c4a1e" stroke-width="4"/><circle cx="-34" cy="-30" r="26" fill="#c08552" stroke="#7c4a1e" stroke-width="4"/>
<ellipse cx="-56" cy="-30" rx="9" ry="18" fill="#8b5a2b"/><ellipse cx="-12" cy="-30" rx="9" ry="18" fill="#8b5a2b"/><circle cx="-42" cy="-32" r="4"/><circle cx="-26" cy="-32" r="4"/><ellipse cx="-34" cy="-20" rx="6" ry="4" fill="#111"/>
<path d="M40 -10 q20 -20 14 -36" stroke="#c08552" stroke-width="10" fill="none" stroke-linecap="round"/></g>
<g transform="translate(215 236)"><ellipse rx="22" ry="29" fill="#c084fc" stroke="#7e22ce" stroke-width="4"/><circle cx="-7" cy="-8" r="4" fill="#fff" opacity=".7"/><circle cx="8" cy="6" r="5" fill="#fff" opacity=".7"/></g>
<g fill="#ef4444"><path d="M60 80 c-10 -14 -30 -4 -20 12 l20 18 l20 -18 c10 -16 -10 -26 -20 -12z"/></g>
<text x="150" y="58" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="36" fill="#fff" stroke="#be185d" stroke-width="6" paint-order="stroke">PET HAVEN</text></svg>`;

// Optional per-game fields:
//   invis: false          turns off invisible avatars (hidden body parts / see-through pixels) in that game
//   shiftLockKey: "KeyC"   changes the shift lock key in 3D games that have it (Obby, Lava Rising). Any key from
//                          SHIFT_KEYS in js/shiftlock.js, or "off" for no shift lock. Leave it out for Shift.
// ---------- thumbnails ----------
const PHOTOS = new Set(["obby", "tycoon", "rain", "colorfloor", "candy", "spiral", "lava", "jet", "arena", "garden", "brainrot", "zombies", "pets",
  "casino", "donate", "boat", "orbit", "coins", "shred", "draw", "beat", "night", "tax", "spin"]);
// (new URL(..., import.meta.url) finds the picture from this file's folder, so it works from any page of the site)
const photoUrl = id => new URL(`../img/thumbs/${id}.jpg?v=3.27`, import.meta.url).href;
/** A picture that swaps to the drawn artwork if it fails to load. */
function photoImg(id, fallbackSvg, alt) {
  const backup = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(fallbackSvg).replace(/'/g, "%27")}`;
  return `<img src="${photoUrl(id)}" alt="${String(alt).replace(/[&<>"]/g, "")}" draggable="false" decoding="async" onerror="this.onerror=null;this.src='${backup}'">`;
}

export const GAMES = [
  {
    id: "obby", title: "Tower of Lava Obby", creator: "worm", genre: "Obby",
    url: "games/obby.html", added: "2026-11-19",
    passes: [
      { id: "speed", name: "Speed Coil", desc: "Run 30% faster.", price: 75, icon: PASS_ICON.speed, color: "#0ea5e9" },
      { id: "jump", name: "Double Jump", desc: "Jump again in mid-air.", price: 100, icon: PASS_ICON.jump, color: "#22c55e" },
    ],
    desc: "Climb a floating tower over a sea of lava: 8 stages of checkpoints, moving platforms, vanishing steps, bounce pads and spinning bars. Race other players to the golden finish. The fastest times make the leaderboard. Press R to go back to the start of your stage.",
    scoreBoard: "obby8", // the tower got 4 more stages, so times start a fresh leaderboard (old 4-stage times stay in scores/obby)
    scoreLabel: "Best time", lowerIsBetter: true, fmt: ms => (ms / 1000).toFixed(2) + "s",
    svg: T_OBBY,
  },
  {
    id: "tycoon", title: "Brick Factory Tycoon", creator: "worm", genre: "Tycoon",
    url: "games/tycoon.html", added: "2026-11-19",
    passes: [
      { id: "cash2x", name: "2x Cash", desc: "Your factory earns double, forever.", price: 150, icon: PASS_ICON.cash, color: "#16a34a" },
      { id: "speed", name: "Speed Coil", desc: "Walk 30% faster around your factory.", price: 60, icon: PASS_ICON.speed, color: "#0ea5e9" },
      { id: "overtime", name: "Overtime", desc: "Earn 100% while away, for up to 8 hours.", price: 80, icon: PASS_ICON.clock, color: "#8b5cf6" },
      { id: "instant", name: "Instant Hatch", desc: "Eggs and dropper crates open instantly: no waiting for the wobble.", price: 500, icon: PASS_ICON.bolt, color: "#f59e0b" },
    ],
    desc: "A 3D Roblox-style tycoon. Walk onto buttons to build a factory with glowing upgraders, furnaces, ramps, walls and a glass roof, then keep stacking floors forever. Roll lucky droppers from crates for your roof. Hatch pets that follow you and boost your factory, mine ore, research permanent boosts, finish contracts and rebirth for huge multipliers. Servers hold 4 players, and you can see everyone's factories and pets.",
    scoreLabel: "Lifetime cash", fmt: n => "$" + fmtNum(n),
    svg: T_TYCOON,
  },
  {
    id: "rain", title: "Block Rain", creator: "worm", genre: "Arcade",
    url: "games/rain.html", added: "2026-11-19",
    passes: [
      { id: "power", name: "Power Lover", desc: "Power-ups last twice as long.", price: 80, icon: PASS_ICON.bolt, color: "#f59e0b" },
      { id: "coins2x", name: "Lucky Coins", desc: "Coins are worth double points.", price: 70, icon: PASS_ICON.cash, color: "#16a34a" },
      { id: "shield", name: "Shield", desc: "Survive one hit every run.", price: 100, icon: PASS_ICON.shield, color: "#3b82f6" },
      { id: "magnet", name: "Coin Magnet", desc: "Coins fly towards you.", price: 60, icon: PASS_ICON.magnet, color: "#ef4444" },
    ],
    desc: "Blocks are raining down in waves: walls with one gap, bomb storms, zigzags and giants. Watch the shadows, dash through danger, grab power-ups (slow-mo, shield, magnet, double points, shrink, smash) and chain coins for big scores.",
    scoreLabel: "High score", fmt: n => fmtNum(n),
    svg: T_RAIN,
  },
  {
    id: "colorfloor", title: "Color Floor", creator: "worm", genre: "Party",
    url: "games/colorfloor.html", added: "2026-11-19",
    passes: [
      { id: "revive", name: "Second Chance", desc: "Survive your first fall in every match.", price: 120, icon: PASS_ICON.heart, color: "#ef4444" },
      { id: "glow", name: "Tile Glow", desc: "Tiles of the called colour glow for you.", price: 90, icon: PASS_ICON.spark, color: "#22c55e" },
      { id: "boots", name: "Speed Boots", desc: "Move 20% faster.", price: 80, icon: PASS_ICON.speed, color: "#f97316" },
      { id: "vip", name: "VIP Gold Name", desc: "A gold name everyone can see.", price: 40, icon: PASS_ICON.crown, color: "#eab308" },
    ],
    desc: "An online party game. A color gets called and everyone races onto it before the other tiles disappear. Play against real people, with bots filling any empty spots. Last one standing wins!",
    scoreLabel: "Most rounds", fmt: n => n + (n === 1 ? " round" : " rounds"),
    svg: T_COLOR,
  },
  {
    id: "candy", title: "Candy Speedway", creator: "worm", genre: "Obby",
    scoreBoard: "candy2",   // (new longer course in Dec 2026: fresh leaderboard)
    url: "games/play.html?map=candy", added: "2026-11-20", map: "candy",
    passes: [
      { id: "speed", name: "Speed Coil", desc: "Run 30% faster.", price: 75, icon: PASS_ICON.speed, color: "#0ea5e9" },
      { id: "jump", name: "Double Jump", desc: "Jump again in mid-air.", price: 100, icon: PASS_ICON.jump, color: "#22c55e" },
    ],
    desc: "A two-part sugar-rush obby: speed pads, bounce pads and spinning bars, then Sugar Rush with a backwards conveyor, a candy-cane ladder, a low-gravity cloud jump, sliding gumdrops and a spinner gauntlet. Grab all 20 coins and race for the best time!",
    scoreLabel: "Best time", lowerIsBetter: true, fmt: ms => (ms / 1000).toFixed(2) + "s",
    svg: T_CANDY,
  },
  {
    id: "spiral", title: "Sky Spiral", creator: "worm", genre: "Obby",
    scoreBoard: "spiral2",   // (new longer course in Dec 2026: fresh leaderboard)
    url: "games/play.html?map=spiral", added: "2026-11-20", map: "spiral",
    passes: [
      { id: "speed", name: "Speed Coil", desc: "Run 30% faster.", price: 75, icon: PASS_ICON.speed, color: "#0ea5e9" },
      { id: "jump", name: "Double Jump", desc: "Jump again in mid-air.", price: 100, icon: PASS_ICON.jump, color: "#22c55e" },
    ],
    desc: "Climb two laps of a floating spiral above the lava, round a glowing tower. Vanishing blocks, elevators, five spinning bars and smaller platforms on the second lap stand between you and the top.",
    scoreLabel: "Best time", lowerIsBetter: true, fmt: ms => (ms / 1000).toFixed(2) + "s",
    svg: T_SPIRAL,
  },
  {
    id: "lava", title: "Lava Rising", creator: "worm", genre: "Survival",
    url: "games/lava.html", added: "2026-11-20",
    passes: [
      { id: "frozen", name: "Frozen Start", desc: "The lava stays frozen for the first 8 seconds of every climb.", price: 70, icon: PASS_ICON.snow, color: "#38bdf8" },
      { id: "orbs", name: "Orb Magnet", desc: "Grab ❄️ and 🚀 orbs from much further away.", price: 60, icon: PASS_ICON.magnet, color: "#a855f7" },
      { id: "slow", name: "Cool Lava", desc: "Lava rises 20% slower.", price: 90, icon: PASS_ICON.clock, color: "#f97316" },
      { id: "jump", name: "Double Jump", desc: "Jump again in mid-air.", price: 120, icon: PASS_ICON.jump, color: "#22c55e" },
    ],
    desc: "The lava is rising and it never stops! Climb today's tower (the same for everyone, new every day) through 5 zones, from Grassy Base to Outer Space. Grab ❄️ orbs to freeze the lava and 🚀 orbs for super jumps. Get too far ahead and the lava speeds up!",
    scoreLabel: "Highest climb", fmt: n => n + "m",
    svg: T_LAVA,
  },
  {
    id: "jet", title: "Jet Brick", creator: "worm", genre: "Arcade",
    url: "games/jet.html", added: "2026-11-20",
    passes: [
      { id: "magnet", name: "Coin Magnet", desc: "Coins fly towards you.", price: 60, icon: PASS_ICON.magnet, color: "#ef4444" },
      { id: "shield", name: "Shield", desc: "Survive one crash every run.", price: 110, icon: PASS_ICON.shield, color: "#3b82f6" },
    ],
    desc: "Strap on a jetpack and fly through the gaps with everyone online. Rounds start together on the same course: hold to fly up, let go to drop, and be the last one still flying to win the round.",
    scoreLabel: "High score", fmt: n => fmtNum(n),
    svg: T_JET,
  },
  {
    id: "arena", title: "Blitz Arena", creator: "worm", genre: "Shooter",
    url: "games/arena-lobby.html", added: "2026-11-20",
    invis: false, // no invisible avatars in a shooter
    passes: [
      { id: "gold", name: "Golden Arsenal", desc: "Every weapon you hold turns solid gold, and everyone can see it.", price: 150, icon: PASS_ICON.crown, color: "#eab308" },
      { id: "fireworks", name: "Firework Finisher", desc: "Your eliminations end in a burst of fireworks.", price: 90, icon: PASS_ICON.spark, color: "#ec4899" },
    ],
    desc: "First-person shooter with a Rivals-style lobby: walk around, invite friends to your party and step on a glowing pad to queue for 1v1 to 5v5 duels, Ranked, Free For All, Team Deathmatch, Gun Game, Snipers, Shotguns or Melee. If nobody else is queuing, bots fill the match after 5 seconds. Level up to unlock 14 weapons (LMG, Marksman Rifle, Crossbow, Sawed-Off, Katana and more) and climb the ranks from Bronze to Champion. Every elimination pays Bricks.",
    scoreLabel: "Most KOs in a match", fmt: n => n + " KOs",
    svg: T_ARENA,
  },
  {
    id: "garden", title: "Garden Grow", creator: "worm", genre: "Simulator",
    url: "games/garden.html", added: "2026-11-23",
    desc: "Buy seeds, plant them anywhere in your plot, harvest and sell for Sheckles. Weather mutates your crops into Gold, Frozen, Shocked and more. Hatch pets that help your garden, trade with other players, and grow the richest garden in the server. Selling milestones pay Bricks!",
    scoreLabel: "Most Sheckles", fmt: n => "🪙 " + (n >= 1e18 ? Number(n).toExponential(2).replace("e+", "e") : fmtNum(n)),
    svg: T_GARDEN,
  },
  {
    id: "brainrot", title: "Brainrot Heist", creator: "worm", genre: "Simulator",
    url: "games/brainrot.html", added: "2026-12-01",
    passes: [
      { id: "cash2x", name: "2x Cash", desc: "Every brainrot in your base earns double.", price: 150, icon: PASS_ICON.cash, color: "#16a34a" },
      { id: "speed", name: "Speedy Thief", desc: "Run 25% faster, even while carrying a brainrot.", price: 100, icon: PASS_ICON.speed, color: "#0ea5e9" },
    ],
    desc: "Buy silly brainrots off the red carpet and they earn cash in your base. Sneak into other bases to steal theirs, slap thieves to get yours back, and lock your door before someone robs you. Rare brainrots, Gold/Diamond/Rainbow mutations, Lucky Hours, rebirths, and bots when the server is quiet.",
    scoreLabel: "Most cash earned", fmt: n => "$" + fmtNum(n),
    svg: T_BRAINROT,
  },
  {
    id: "goober", title: "Goober Grab 3D", creator: "worm", genre: "Simulator",
    url: "games/goober.html", added: "2026-12-17",
    passes: [
      { id: "cash2x", name: "2x Cash", desc: "Every goober in your base earns double.", price: 150, icon: PASS_ICON.cash, color: "#16a34a" },
      { id: "speed", name: "Zoomy Shoes", desc: "Run 25% faster, even while carrying a goober.", price: 100, icon: PASS_ICON.speed, color: "#0ea5e9" },
    ],
    desc: "Goobers parade around a spinning belt in a round 3D plaza. Buy them and they earn cash in your base. Sneak into an unlocked rival base, grab a goober and run it home, bonk thieves, and shield your door with the lock. Six rarities, upgrades, and rivals who sneak around too.",
    scoreLabel: "Most cash earned", fmt: n => "$" + fmtNum(n),
    svg: T_GOOBER,
  },
  {
    id: "pets", title: "Pet Haven", creator: "worm", genre: "Roleplay",
    url: "games/pets.html", added: "2026-12-01",
    passes: [
      { id: "bucks2x", name: "Double Bucks", desc: "Earn twice the Bucks from every pet task.", price: 120, icon: PASS_ICON.cash, color: "#16a34a" },
      { id: "luck", name: "Lucky Hatcher", desc: "Ultra-Rare and Legendary pets hatch 60% more often.", price: 150, icon: PASS_ICON.spark, color: "#a855f7" },
    ],
    desc: "Hatch eggs at the Nursery and raise your pets by looking after them: feed them, bath them, take them to school, camping and the beach. Grow them up to Full Grown, fuse four into a glowing Neon (and Mega Neon), ride or fly them with potions, decorate your house, and trade pets with other players.",
    scoreLabel: "Most Bucks earned", fmt: n => "$" + fmtNum(n),
    svg: T_PETS,
  },
  {
    id: "zombies", title: "Zombie Apocalypse", creator: "worm", genre: "Survival",
    url: "games/zombies.html", added: "2026-12-01",
    passes: [
      { id: "coins2x", name: "2x Coins", desc: "Earn double coins for every zombie and every wave.", price: 120, icon: PASS_ICON.cash, color: "#16a34a" },
      { id: "medic", name: "Medic", desc: "Start every run with +50 max health.", price: 100, icon: PASS_ICON.shield, color: "#ef4444" },
      { id: "speed", name: "Sprinter", desc: "Run 15% faster.", price: 80, icon: PASS_ICON.speed, color: "#0ea5e9" },
    ],
    desc: "Zombies are coming in waves! Shoot them down in a ruined little town, earn coins and buy better guns (SMG, shotgun, rifle, sniper, minigun, ray gun) and upgrades at the gun shop. Runners, tanks and a boss every 5 waves. How long can you survive?",
    scoreLabel: "Best wave", fmt: n => "Wave " + n,
    svg: T_ZOMBIES,
  },
  {
    id: "casino", title: "Brick Casino", creator: "worm", genre: "Casino",
    url: "games/casino.html", added: "2026-12-02",
    desc: "Bet real Bricks! Coinflip other players (winner takes the pot), or take on the house at Blackjack, Roulette, Slots with a shared jackpot, and Crash. Only bet what you're OK losing.",
    scoreLabel: "Biggest win", fmt: n => fmtNum(n) + " Bricks",
    svg: T_CASINO,
  },
  {
    id: "donate", title: "PLS DONATE", creator: "worm", genre: "Hangout",  online: true,   // needs other players (and the internet): it is switched off in offline mode
    url: "games/donate.html", added: "2026-12-03",
    passes: [
      { id: "goldbooth", name: "Golden Booth", desc: "Your booth shines gold (with sparkles) for everyone.", price: 60, icon: PASS_ICON.crown, color: "#eab308" },
    ],
    desc: "Claim a booth, write your sign and pick your donation buttons. Other players walk up and donate their Bricks to you, and you can donate to them. Big donations get confetti!",
    scoreLabel: "Most raised", fmt: n => fmtNum(n) + " Bricks",
    svg: T_DONATE,
  },
  {
    id: "boat", title: "Build a Boat", creator: "worm", genre: "Building",
    url: "games/boat.html", added: "2026-12-03",
    passes: [
      { id: "gold2x", name: "2x Gold", desc: "Earn double gold from every stage, wave and the treasure.", price: 120, icon: PASS_ICON.cash, color: "#eab308" },
      { id: "builder", name: "Builder's Pack", desc: "+50 of every block type.", price: 100, icon: PASS_ICON.box, color: "#b45309" },
    ],
    desc: "Build a boat out of blocks with real physics: every block floats or sinks by its weight, motors push, balloons lift, and broken pieces fall off. Sail one long river (20 stages through meadows, log jams, ice, scrap, coral, lava, pirate coves and crystal caves) past falling rocks, mines, whirlpools and cliff cannons, with cannons that break rocks and other players' boats. Build on your own team plot with Paint, Pixel art, Scale, Screwdriver, Trowel and Vertex tools, select lots of blocks at once, open chests for Spikes, Turbo motors and Diamond, and race to the treasure",
    scoreLabel: "Furthest stage", fmt: n => (n > 20 ? "Treasure!" : "Stage " + n),
    svg: T_BOAT,
  },
  {
    id: "orbit", title: "Orbit Idle", creator: "worm", genre: "Idle",
    url: "games/orbit.html", added: "2026-12-04",
    passes: [
      { id: "dust2x", name: "2x Stardust", desc: "Every planet earns double, forever.", price: 150, icon: PASS_ICON.spark, color: "#eab308" },
      { id: "fast", name: "Fast Orbits", desc: "Every planet goes round 50% faster.", price: 120, icon: PASS_ICON.speed, color: "#6366f1" },
    ],
    desc: "Planets circle the sun, and every lap earns stardust. Each lap an outer planet makes the planet inside it stronger, so unlock all 10 rings, upgrade speed and value, click the sun for Solar Flares, then go Supernova for permanent Nova Stars. It keeps earning while you're away!",
    scoreLabel: "Most stardust", fmt: n => fmtNum(n),
    svg: T_ORBIT,
  },
  {
    id: "coins", title: "Collect 1M Coins", creator: "worm", genre: "Simulator",
    url: "games/coins.html", added: "2026-12-04",
    passes: [
      { id: "coins2x", name: "2x Coins", desc: "Every coin is worth double.", price: 150, icon: PASS_ICON.cash, color: "#eab308" },
      { id: "magnet", name: "Super Magnet", desc: "Your magnet reaches 60% further.", price: 90, icon: PASS_ICON.magnet, color: "#ef4444" },
      { id: "speed", name: "Speed Coil", desc: "Walk 20% faster.", price: 70, icon: PASS_ICON.speed, color: "#0ea5e9" },
      { id: "coinrain", name: "Coin Rain", desc: "15 extra coins on the ground at once.", price: 110, icon: PASS_ICON.spark, color: "#16a34a" },
    ],
    desc: "Run around grabbing coins! Upgrade your speed, magnet and coin value, open gates to the Desert, Snowfield, Crystal Caves and Rainbow Road for bigger coins, and reach 1,000,000. Then rebirth to make every coin worth more forever.",
    scoreLabel: "Most coins", fmt: n => fmtNum(n),
    svg: T_COINS,
  },
  {
    id: "shred", title: "Shred 1B Dollars", creator: "worm", genre: "Idle",
    url: "games/shred.html", added: "2026-12-04",
    passes: [
      { id: "shred2x", name: "2x Money", desc: "Every bill is worth double.", price: 150, icon: PASS_ICON.cash, color: "#16a34a" },
      { id: "auto", name: "Overdrive Printer", desc: "Prints 25% faster, forever.", price: 100, icon: PASS_ICON.bolt, color: "#0ea5e9" },
    ],
    desc: "A money printer, conveyor belts and a giant shredder. Upgrade from $1 bills all the way to gold bars, add more belts, click bills to fling them in and hit TURBO. Can you shred a billion dollars? Then melt down for double money forever.",
    scoreLabel: "Most shredded", fmt: n => "$" + fmtNum(n),
    svg: T_SHRED,
  },
  {
    id: "draw", title: "Draw Me", creator: "worm", genre: "Party",  online: true,   // needs other players (and the internet): it is switched off in offline mode
    url: "games/draw.html", added: "2026-12-04",
    desc: "Take turns drawing a secret word while everyone else races to guess it in the chat. Faster guesses score more, letters get revealed as time runs out, and the drawer scores for every correct guess. 3 rounds, then the podium! (2+ players)",
    scoreLabel: "Best game", fmt: n => fmtNum(n) + " pts",
    svg: T_DRAW,
  },
  {
    id: "beat", title: "Beat Battle", creator: "worm", genre: "Rhythm",
    url: "games/beat.html", added: "2026-12-04",
    passes: [
      { id: "steady", name: "Steady Voice", desc: "Misses only hurt half as much.", price: 75, icon: PASS_ICON.heart, color: "#ec4899" },
      { id: "encore", name: "Encore", desc: "2x Bricks for every song you win.", price: 120, icon: PASS_ICON.cash, color: "#16a34a" },
    ],
    desc: "A rhythm battle on a neon stage! Your opponent sings a pattern of arrows, then it's your turn to sing it back. Hit the arrows on the beat with ← ↓ ↑ → (or D F J K, or tap), keep the health bar on your side, and beat all 4 singers on Easy, Normal and Hard.",
    scoreLabel: "Best song score", fmt: n => fmtNum(n),
    svg: T_BEAT,
  },
  {
    id: "night", title: "Night Shift at Bricky's", creator: "worm", genre: "Horror",
    url: "games/night.html", added: "2026-12-04",
    passes: [
      { id: "battery", name: "Big Battery", desc: "Start every night with 120% power.", price: 100, icon: PASS_ICON.bolt, color: "#eab308" },
      { id: "solarcam", name: "Solar Cameras", desc: "Looking at cameras uses no power.", price: 125, icon: PASS_ICON.spark, color: "#0ea5e9" },
    ],
    desc: "You're the night guard at Bricky's Toy Factory, and the toy robots wander at night! Watch the cameras, check your doors with the lights, shut them in time and don't run out of power. Survive from 12 AM to 6 AM for 5 nights, then try the Custom Night. (A little spooky, nothing gory.)",
    scoreLabel: "Best night", fmt: n => n <= 5 ? `Night ${n}` : `Custom ${n - 5}/80`,
    svg: T_NIGHT,
  },
  {
    id: "tax", title: "Tax Evasion Tycoon", creator: "worm", genre: "Tycoon",
    url: "games/tax.html", added: "2026-12-04",
    passes: [
      { id: "lawyer", name: "Fancy Lawyer", desc: "Agent Audit only takes 10% instead of 35%.", price: 125, icon: PASS_ICON.shield, color: "#0f172a" },
      { id: "money2x", name: "2x Money", desc: "Every business makes double.", price: 150, icon: PASS_ICON.cash, color: "#16a34a" },
    ],
    desc: "Build a money empire from a lemonade stand to a private island! But watch out for Agent Audit from the Tax Office: he takes a cut of any cash you haven't hidden. Stuff it under the mattress, in a giant piggy bank or a secret bunker, click him to make him run, and get new disguises for bonus money. (It's a silly game, not real advice!)",
    scoreLabel: "Most money earned", fmt: n => "$" + fmtNum(n),
    svg: T_TAX,
  },
  {
    id: "spin", title: "Spin Clash", creator: "worm", genre: "Battle",
    url: "games/spin.html", added: "2026-12-04",
    passes: [
      { id: "gold", name: "Golden Top", desc: "Your top is solid gold.", price: 75, icon: PASS_ICON.crown, color: "#eab308" },
      { id: "power", name: "Mega Launcher", desc: "Every launch starts with extra spin.", price: 120, icon: PASS_ICON.bolt, color: "#6366f1" },
    ],
    desc: "Build a battle top from a ring, a disc and a tip, then launch it into the stadium! Crash into your rival, use your ring's special move, and win by Spin Finish, Ring Out or Burst. Beat 6 rivals and unlock better parts with Spin Coins.",
    scoreLabel: "Most wins", fmt: n => fmtNum(n) + " wins",
    svg: T_SPIN,
  },
// artwork: a square icon for cards and a wide picture for the game page.
// Every built-in game has a real picture in img/thumbs/<id>.jpg (a 3D screenshot of the game with its logo on top,
// or the drawn scene from js/art.js). The drawing is kept as a backup in case the picture can't load.
].map(g => {
  const art = ART_KINDS.includes(g.id);
  const sq = art ? gameArt(g.id, { square: true }) : g.svg, wd = art ? gameArt(g.id) : g.svg;
  if (!PHOTOS.has(g.id)) return { ...g, thumb: svgImg(sq, g.title), wide: svgImg(wd, g.title) };
  return { ...g, thumb: photoImg(g.id, sq, g.title), wide: photoImg(g.id, wd, g.title) };
});

// ---------- games made in the Studio ----------
let userGames = [];
let hostedGames = [];
const placeholderThumb = svgImg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="#2a2d35"/><rect x="90" y="120" width="120" height="70" rx="10" fill="#4f7cff"/><rect x="110" y="90" width="30" height="34" rx="6" fill="#7da2ff"/><rect x="160" y="90" width="30" height="34" rx="6" fill="#7da2ff"/></svg>`);
const safeImg = (src, title, id) => (typeof src === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src) ? `<img src="${src}" alt="" draggable="false">` : svgImg(gameArt("studio", { title, seed: id, square: true }), title));
/** Turn a published Studio game (from ugc/games) into a game entry. */
export function userGame(id, m) {
  return {
    id, ugc: true, title: String(m.title || "Untitled game").slice(0, 50), creator: String(m.creatorName || "Player").slice(0, 20),
    creatorUid: m.creator, genre: "Made by players", url: `games/play.html?id=${encodeURIComponent(id)}`, added: m.t,
    desc: String(m.desc || "A game made in Blockhaven Studio.").slice(0, 400), hasFinish: !!m.hasFinish,
    scoreLabel: "Best time", lowerIsBetter: true, fmt: ms => (ms / 1000).toFixed(2) + "s",
    thumb: safeImg(m.thumb, m.title, id), wide: m.thumb ? safeImg(m.thumb) : svgImg(gameArt("studio", { title: m.title, seed: id }), m.title), adv: !!m.adv, invis: m.noInvis ? false : undefined,
    updated: m.updated || m.t, maxPlayers: 20,
    kind: m.kind === "html" || m.kind === "sb3" ? m.kind : null,   // uploaded HTML / Scratch games (filegame.js)
    passes: Object.entries(m.passes || {}).slice(0, 6).filter(([pid, p]) => /^[A-Za-z0-9]{1,12}$/.test(pid) && p && Number(p.price) >= 1).map(([pid, p]) => ({
      id: pid, name: String(p.name || "Gamepass").slice(0, 30), desc: String(p.desc || "").slice(0, 80) || "Supports the creator.",
      price: Math.floor(Number(p.price)), perk: ["speed", "jump"].includes(p.perk) ? p.perk : "none",
      color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : "#4f7cff",
      icon: p.perk === "speed" ? PASS_ICON.speed : p.perk === "jump" ? PASS_ICON.jump : PASS_ICON.crown,
    })),
  };
}
export function setUserGames(obj) {
  userGames = Object.entries(obj || {}).filter(([, m]) => m && !m.hidden).map(([id, m]) => userGame(id, m));
}
/** Games published to Neocities by the Blockhaven Publisher Worker (games/catalog.json). */
export function setHostedGames(list) {
  hostedGames = (Array.isArray(list) ? list : []).filter(m => m && /^[A-Za-z0-9_-]+$/.test(m.id || "") && m.hostedUrl)
    .map(m => userGame(m.id, { ...m, creator: m.creatorUid, t: m.added, kind: "html" }));
}
export const allGames = () => {
  const ids = new Set(userGames.map(g => g.id));
  return [...GAMES, ...userGames, ...hostedGames.filter(g => !ids.has(g.id))];
};
export const gameById = id => GAMES.find(g => g.id === id) || userGames.find(g => g.id === id) || hostedGames.find(g => g.id === id);

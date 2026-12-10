// Alternative layouts of the service center map, for review.
//
// Usage: THEME=dark|blue|panel node build-alt.cjs <natural-earth-geojson-dir> <out.svg> [font-dir]
//   BLEED=<inches>, VARIANT=full|map|base work as in build-map.cjs
//   dark   charcoal background, Atlas Copco blue land, white pins
//   blue   full Atlas Copco blue gradient background, white land, dark pins
//   panel  beige side panel with a numbered location list, neutral map, numbered pins
// Same canvas as build-map.cjs: 36 x 24 in, 1 unit = 1 pt.

const fs = require("fs");
const path = require("path");
const d3 = require("d3-geo");

const [geoDir, outFile, fontDir] = process.argv.slice(2);
const THEME = process.env.THEME || "dark";
const B = Math.round(parseFloat(process.env.BLEED || "0") * 72); // bleed, pt
const VARIANT = process.env.VARIANT || "full"; // full | map (no header/panel) | base (geography only)
const read = (name) => JSON.parse(fs.readFileSync(path.join(geoDir, name + ".geojson"), "utf8"));

const C = {
  blue: "#0092BC", blue11: "#006F8F", blue13: "#004B61", blueLight: "#1F9FC4",
  blue07: "#3DACCC", blue05: "#7AC6DC", blue03: "#B8E0EC", blue02: "#D6EDF4", blue01: "#F5FBFC",
  gray13: "#1E2326", gray11: "#2F363A", gray10: "#3B4348", gray09: "#5B6770", gray07: "#828B92",
  gray05: "#AAB0B5", gray03: "#D1D4D7", gray02: "#E5E7E8", gray01: "#F8F9F9",
  beige01: "#F5F2EF", beige03: "#EFEBE6", beige05: "#E7E0DA", beige07: "#DFD6CE", white: "#FFFFFF",
};
const W = 2592, H = 1728;

// ---------------------------------------------------------------- themes
const THEMES = {
  dark: {
    bg: [C.gray11, C.gray13],                 // background gradient (diagonal)
    land: [C.blueLight, C.blue, C.blue11],    // US + Canada fill gradient
    border: C.gray11, borderOpacity: 0.55, countryBorder: C.gray13,
    neighbor: C.gray10, lake: C.gray13,
    pin: "white",                             // teardrop style
    label: { plate: true, plateFill: C.gray13, text: C.white, size: 38 },
    title: C.white, sub: C.blue05, logo: "white",
    map: { x0: 170, y0: 540, x1: 2350, y1: 1590 }, fade: true,
    header: "top", bar: true,
  },
  blue: {
    bg: [C.blueLight, C.blue, C.blue11],
    land: [C.white, C.white, C.blue01],
    border: C.blue03, borderOpacity: 1, countryBorder: C.blue05,
    neighbor: C.white, neighborOpacity: 0.16, lake: C.blue,
    pin: "dark",
    label: { plate: true, plateFill: C.gray11, text: C.white, size: 38 },
    title: C.white, sub: C.white, logo: "white",
    map: { x0: 170, y0: 540, x1: 2350, y1: 1590 }, fade: true,
    header: "top", bar: false,
  },
  panel: {
    bg: [C.white, C.white],
    land: [C.gray02, C.gray03, C.gray03],
    border: C.white, borderOpacity: 1, countryBorder: C.white,
    neighbor: C.gray01, lake: C.white,
    pin: "numbered",
    label: { plate: false, text: C.gray11, size: 34, halo: C.white },
    title: C.gray11, sub: C.gray09, logo: "color",
    map: { x0: 950, y0: 320, x1: 2380, y1: 1560 }, fade: true,
    header: "panel", bar: true,
  },
};
const T = THEMES[THEME];
if (!T) throw new Error("unknown THEME " + THEME);

// ---------------------------------------------------------------- data
// Listed west to east, so numbers read left to right on the map.
const centers = [
  { name: "Anaheim, CA", lon: -117.8711, lat: 33.8553, side: "left" },
  { name: "White Oak, TX", lon: -94.8605, lat: 32.5285, side: "left" },
  { name: "Baytown, TX", lon: -94.915, lat: 29.7838, side: "right" },
  { name: "Covington, GA", lon: -83.8602, lat: 33.5968, side: "left" },
  { name: "Broadview Heights, OH", lon: -81.6851, lat: 41.3139, side: "left" },
  { name: "Rock Hill, SC", lon: -81.0251, lat: 34.9249, side: "right" },
  { name: "Varennes, QC", lon: -73.4333, lat: 45.6833, side: "right" },
];

const admin1 = read("ne_50m_admin_1_states_provinces");
const countries = read("ne_50m_admin_0_countries");
const lakes = read("ne_50m_lakes");
const states = admin1.features.filter((f) => f.properties.adm0_a3 === "USA" && f.properties.postal !== "HI");
const provinces = admin1.features.filter((f) => f.properties.adm0_a3 === "CAN");
const lower48 = states.filter((f) => f.properties.postal !== "AK");
const neighbors = countries.features.filter(
  (f) => !["USA", "CAN"].includes(f.properties.ADM0_A3) && f.properties.CONTINENT === "North America"
);
const usa = countries.features.find((f) => f.properties.ADM0_A3 === "USA");
const can = countries.features.find((f) => f.properties.ADM0_A3 === "CAN");
const bigLakes = lakes.features.filter((f) => f.properties.scalerank <= 2);

const projection = d3.geoConicEqualArea().parallels([29.5, 45.5]).rotate([96, 0]);
projection.fitExtent(
  [[T.map.x0, T.map.y0], [T.map.x1, T.map.y1]],
  { type: "FeatureCollection", features: [...lower48, { type: "Feature", geometry: { type: "Point", coordinates: [-66.5, 47.2] } }] }
);
projection.clipExtent([[-B - 20, -B - 20], [W + B + 20, H + B + 20]]);
const geoPath = d3.geoPath(projection).digits(1);
const d = (f) => geoPath(f) || "";

// ---------------------------------------------------------------- helpers
function textWidth(s, size) {
  let w = 0;
  for (const ch of s) {
    if (ch === " ") w += 0.2;
    else if (ch === ",") w += 0.22;
    else if (/[iIl.]/.test(ch)) w += 0.26;
    else if (/[rtfj]/.test(ch)) w += 0.36;
    else if (/[mwMW]/.test(ch)) w += 0.82;
    else if (/[A-Z]/.test(ch)) w += 0.6;
    else w += 0.52;
  }
  return w * size;
}
function pinPath(r, h) {
  const cy = -(h - r);
  const a = Math.asin(r / (h - r));
  const tx = r * Math.cos(a), ty = cy + r * Math.sin(a);
  return `M0,0 L${-tx.toFixed(2)},${ty.toFixed(2)} A${r},${r} 0 1 1 ${tx.toFixed(2)},${ty.toFixed(2)} Z`;
}
const grad = (id, stops, x2 = 1, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">` +
  stops.map((c, i, a) => `<stop offset="${a.length === 2 ? [0.04, 0.96][i] : [0.04, 0.48, 0.96][i]}" stop-color="${c}"/>`).join("") +
  `</linearGradient>`;

// ---------------------------------------------------------------- markers
const PIN_H = 74, PIN_R = 25;
const PIN = pinPath(PIN_R, PIN_H);

function marker(c, i) {
  const [x, y] = projection([c.lon, c.lat]);
  const L = T.label;
  let shape, labelY, reach;
  if (T.pin === "numbered") {
    const r = 30;
    shape = `
    <circle r="${r + 14}" fill="${C.blue}" opacity="0.18"/>
    <circle r="${r}" fill="url(#pinGrad)" stroke="${C.white}" stroke-width="4" filter="url(#pinShadow)"/>
    <text y="${(r * 0.42).toFixed(1)}" class="num">${i + 1}</text>`;
    labelY = 0; reach = r + 18;
  } else {
    const fill = T.pin === "white" ? C.white : "url(#pinGradDark)";
    const dot = T.pin === "white" ? C.blue : C.white;
    shape = `
    <ellipse rx="16" ry="5.5" fill="${C.gray13}" opacity="0.3"/>
    <path d="${PIN}" fill="${fill}" stroke="${T.pin === "white" ? C.blue : C.white}" stroke-width="3.5" stroke-linejoin="round" filter="url(#pinShadow)"/>
    <circle cy="${-(PIN_H - PIN_R)}" r="${PIN_R * 0.42}" fill="${dot}"/>`;
    labelY = -(PIN_H - PIN_R); reach = PIN_R + 14;
  }
  const tw = textWidth(c.name, L.size);
  let label;
  if (L.plate) {
    const pad = 22, lh = L.size * 1.68, lw = tw + pad * 2;
    const lx = c.side === "left" ? -(reach + lw) : reach;
    label = `<rect x="${lx.toFixed(1)}" y="${(labelY - lh / 2).toFixed(1)}" width="${lw.toFixed(1)}" height="${lh.toFixed(1)}" rx="6" fill="${L.plateFill}" filter="url(#labelShadow)"/>
    <text x="${(lx + pad).toFixed(1)}" y="${(labelY + L.size * 0.34).toFixed(1)}" class="label">${c.name}</text>`;
  } else {
    const lx = c.side === "left" ? -(reach + tw) : reach;
    label = `<text x="${lx.toFixed(1)}" y="${(labelY + L.size * 0.34).toFixed(1)}" class="label halo">${c.name}</text>
    <text x="${lx.toFixed(1)}" y="${(labelY + L.size * 0.34).toFixed(1)}" class="label">${c.name}</text>`;
  }
  return `
  <g transform="translate(${x.toFixed(1)},${y.toFixed(1)})">${label}${shape}
  </g>`;
}

// ---------------------------------------------------------------- logo
let logo = fs.readFileSync(path.join(__dirname, "..", "logo.svg"), "utf8")
  .replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "")
  .replace(/paint(\d)_linear_8620_16943/g, "logoGrad$1");
if (T.logo === "white") logo = logo.replace(/fill="(url\(#logoGrad\d\)|#006F8F|#B8E0EC)"/g, 'fill="#FFFFFF"');
const logoAt = (x, y, w) => `<g transform="translate(${x},${y}) scale(${(w / 166.667).toFixed(4)})">${logo}</g>`;

// ---------------------------------------------------------------- fonts
let fontCss = "";
if (fontDir) {
  fontCss = [400, 600].map((wt) => {
    const b64 = fs.readFileSync(path.join(fontDir, `source-sans-3-latin-${wt}-normal.woff2`)).toString("base64");
    return `@font-face{font-family:"Source Sans 3";font-weight:${wt};src:url(data:font/woff2;base64,${b64}) format("woff2");}`;
  }).join("");
}

// ---------------------------------------------------------------- header / panel
const M = 120;
let header = "";
let panelBg = "";
const legendPin = T.pin === "numbered"
  ? `<circle cy="-34" r="18" fill="url(#pinGrad)" stroke="${C.white}" stroke-width="3"/>`
  : `<path d="${pinPath(17, 50)}" fill="${T.pin === "white" ? C.white : "url(#pinGradDark)"}" stroke="${T.pin === "white" ? C.blue : C.white}" stroke-width="2.5"/>
     <circle cy="-33" r="7" fill="${T.pin === "white" ? C.blue : C.white}"/>`;

if (T.header === "top") {
  const titleY = M + 150 + 108;
  header = `
  <g id="Header">
    ${logoAt(M, M, 300)}
    <text x="${M - 6}" y="${titleY}" class="title">Atlas Copco service centers</text>
    <text x="${M}" y="${titleY + 82}" class="sub">Seven service centers across the United States and Canada</text>
  </g>
  <g id="Legend" transform="translate(${M + 18},${H - M - 6})">
    ${legendPin}
    <text x="40" y="-22" class="legend">Atlas Copco service center</text>
  </g>`;
} else {
  // Side panel: logo, stacked title, numbered list.
  const PW = 820;
  panelBg = `<rect id="Panel" x="${-B}" y="${-B}" width="${PW + B}" height="${H + 2 * B}" fill="url(#panelGrad)"/>`;
  const listTop = 1010;
  const rows = centers.map((c, i) => `
    <g transform="translate(${M},${listTop + i * 84})">
      <circle cx="26" cy="-13" r="26" fill="url(#pinGrad)"/>
      <text x="26" y="-1" class="num small">${i + 1}</text>
      <text x="76" y="0" class="list">${c.name}</text>
    </g>`).join("");
  header = `
  <g id="Header">
    ${logoAt(M, M, 300)}
    <text x="${M - 5}" y="520" class="title">Atlas Copco</text>
    <text x="${M - 5}" y="630" class="title">service centers</text>
    <rect x="${M}" y="690" width="120" height="8" fill="url(#barGradH)"/>
    <text x="${M}" y="780" class="sub">Seven locations across the</text>
    <text x="${M}" y="836" class="sub">United States and Canada</text>
  </g>
  <g id="List">${rows}
  </g>`;
}

// ---------------------------------------------------------------- assemble
const full = VARIANT === "full";
const FADE_H = T.header === "panel" ? 420 : 680; // map fades out above this line
const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${(W + 2 * B) / 72}in" height="${(H + 2 * B) / 72}in" viewBox="${-B} ${-B} ${W + 2 * B} ${H + 2 * B}">
  <title>Atlas Copco service centers</title>
  <defs>
    <style>
      ${fontCss}
      text { font-family: "Source Sans 3", "Source Sans Pro", Arial, sans-serif; }
      .label { font-size: ${T.label.size}px; font-weight: 600; fill: ${T.label.text}; }
      .halo { stroke: ${T.label.halo || "none"}; stroke-width: 9px; stroke-linejoin: round; fill: ${T.label.halo || "none"}; }
      .title { font-size: ${T.header === "panel" ? 100 : 128}px; font-weight: 600; fill: ${T.title}; letter-spacing: -1px; }
      .sub { font-size: ${T.header === "panel" ? 44 : 50}px; font-weight: 400; fill: ${T.sub}; }
      .legend { font-size: 36px; font-weight: 400; fill: ${T.sub}; }
      .num { font-size: 34px; font-weight: 600; fill: ${C.white}; text-anchor: middle; }
      .num.small { font-size: 30px; }
      .list { font-size: 40px; font-weight: 600; fill: ${C.gray11}; }
    </style>
    ${grad("bgGrad", T.bg)}
    ${grad("landGrad", T.land)}
    ${grad("pinGrad", [C.blueLight, C.blue, C.blue11])}
    ${grad("pinGradDark", [C.gray10, C.gray11, C.gray13])}
    ${grad("barGrad", [C.blueLight, C.blue, C.blue11], 1, 0)}
    ${grad("barGradH", [C.blueLight, C.blue, C.blue11], 1, 0)}
    ${grad("panelGrad", [C.beige01, C.beige03])}
    <linearGradient id="fadeGrad" x1="0" y1="0" x2="0" y2="${FADE_H}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#000"/>
      <stop offset="0.55" stop-color="#0f0f0f"/>
      <stop offset="1" stop-color="#fff"/>
    </linearGradient>
    <mask id="fadeMask" maskUnits="userSpaceOnUse" x="${-B}" y="${-B}" width="${W + 2 * B}" height="${H + 2 * B}">
      <rect x="${-B}" y="${-B}" width="${W + 2 * B}" height="${H + 2 * B}" fill="url(#fadeGrad)"/>
    </mask>
    <filter id="pinShadow" x="-60%" y="-30%" width="220%" height="170%">
      <feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="${C.gray13}" flood-opacity="0.35"/>
    </filter>
    <filter id="labelShadow" x="-10%" y="-40%" width="120%" height="200%">
      <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="${C.gray13}" flood-opacity="0.25"/>
    </filter>
  </defs>

  <rect id="Background" x="${-B}" y="${-B}" width="${W + 2 * B}" height="${H + 2 * B}" fill="url(#bgGrad)"/>
  <g id="Map" mask="url(#fadeMask)">
    <path d="${neighbors.map(d).join("")}" fill="${T.neighbor}" opacity="${T.neighborOpacity ?? 1}"/>
    <path d="${[...states, ...provinces].map(d).join("")}" fill="url(#landGrad)" stroke="${T.border}" stroke-opacity="${T.borderOpacity}" stroke-width="2" stroke-linejoin="round"/>
    <path d="${d(usa)}${d(can)}" fill="none" stroke="${T.countryBorder}" stroke-width="4" stroke-linejoin="round"/>
    <path d="${bigLakes.map(d).join("")}" fill="${T.lake}"/>
  </g>
  ${full ? panelBg : ""}
  ${VARIANT !== "base" ? `<g id="Pins">${centers.map(marker).join("")}
  </g>` : ""}
  ${full ? header : ""}
  ${full && T.bar ? `<rect id="Brand-bar" x="${-B}" y="${H - 24}" width="${W + 2 * B}" height="${24 + B}" fill="url(#barGrad)"/>` : ""}
</svg>
`;
fs.writeFileSync(outFile, svg);
console.log(`wrote ${outFile} (${THEME})`);

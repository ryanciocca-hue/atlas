// Builds the Atlas Copco service center map for trade show print.
//
// Output: an SVG sized 36 x 24 in (1 unit = 1 pt). It is vector, so it scales to any
// 3:2 size (48 x 32, 72 x 48, 96 x 64 in).
//
// Usage: node build-map.cjs <natural-earth-geojson-dir> <out.svg> [font-dir]
//   BLEED=<inches>   add bleed on every side (default 0)
//   VARIANT=full|map|base   full poster | map + pins, no header | geography only
// Needs d3-geo. Map data: Natural Earth 1:50m (public domain) —
// ne_50m_admin_1_states_provinces, ne_50m_admin_0_countries, ne_50m_lakes.

const fs = require("fs");
const path = require("path");
const d3 = require("d3-geo");

const [geoDir, outFile, fontDir] = process.argv.slice(2);
const read = (name) => JSON.parse(fs.readFileSync(path.join(geoDir, name + ".geojson"), "utf8"));

// ---------------------------------------------------------------- brand tokens
// Atlas Copco Brand Identity Manual: Source Sans, Atlas Copco blue and its tints,
// grays, beige; gradients with stops at 4% / 48% / 96%; sentence case.
const C = {
  blue: "#0092BC",
  blue11: "#006F8F",
  blueLight: "#1F9FC4",
  blue05: "#7AC6DC",
  blue03: "#B8E0EC",
  blue02: "#D6EDF4",
  blue01: "#F5FBFC",
  gray11: "#2F363A",
  gray09: "#5B6770",
  gray03: "#D1D4D7",
  beige01: "#F5F2EF",
  beige03: "#EFEBE6",
  beige05: "#E7E0DA",
  white: "#FFFFFF",
};

// ---------------------------------------------------------------- canvas
const W = 2592; // 36 in
const H = 1728; // 24 in
const BG = C.white;
const B = Math.round(parseFloat(process.env.BLEED || "0") * 72); // bleed, pt
const VARIANT = process.env.VARIANT || "full";
const show = (...v) => v.includes(VARIANT);

// ---------------------------------------------------------------- locations
// side: where the label sits relative to the pin.
const centers = [
  { name: "Anaheim, CA", lon: -117.8711, lat: 33.8553, side: "left" },
  { name: "White Oak, TX", lon: -94.8605, lat: 32.5285, side: "left" },
  { name: "Baytown, TX", lon: -94.9150, lat: 29.7838, side: "right" },
  { name: "Broadview Heights, OH", lon: -81.6851, lat: 41.3139, side: "left" },
  { name: "Rock Hill, SC", lon: -81.0251, lat: 34.9249, side: "right" },
  { name: "Covington, GA", lon: -83.8602, lat: 33.5968, side: "left" },
  { name: "Varennes, QC", lon: -73.4333, lat: 45.6833, side: "right" },
];

// ---------------------------------------------------------------- geography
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
// Large lakes only (Great Lakes, Winnipeg, etc.) — small ones read as noise at this scale.
const bigLakes = lakes.features.filter((f) => f.properties.scalerank <= 2);

// Albers equal-area conic, the standard projection for North American maps.
const projection = d3
  .geoConicEqualArea()
  .parallels([29.5, 45.5])
  .rotate([96, 0]);

// Fit the lower 48 plus Varennes into the map area; Canada runs off the top and fades.
const fitTarget = {
  type: "FeatureCollection",
  features: [...lower48, { type: "Feature", geometry: { type: "Point", coordinates: [-66.5, 47.2] } }],
};
const MAP = { x0: 170, y0: 540, x1: 2350, y1: 1590 };
projection.fitExtent([[MAP.x0, MAP.y0], [MAP.x1, MAP.y1]], fitTarget);
projection.clipExtent([[-B - 20, -B - 20], [W + B + 20, H + B + 20]]);

const geoPath = d3.geoPath(projection).digits(1);
const d = (f) => geoPath(f) || "";

// ---------------------------------------------------------------- pins
// Teardrop pin, tip at (0,0), pointing down.
const PIN_H = 74;
const PIN_R = 25;
function pinPath(r, h) {
  // circle of radius r centred at (0, -(h - r)); tangents meet at the tip.
  const cy = -(h - r);
  const a = Math.asin(r / (h - r)); // half-angle at the tip
  const tx = r * Math.cos(a);
  const ty = cy + r * Math.sin(a);
  return `M0,0 L${-tx.toFixed(2)},${ty.toFixed(2)} A${r},${r} 0 1 1 ${tx.toFixed(2)},${ty.toFixed(2)} Z`;
}
const PIN = pinPath(PIN_R, PIN_H);

const LABEL_SIZE = 38;
const LABEL_PAD_X = 22;
const LABEL_H = 64;
// Rough Source Sans 3 Semibold advance width, used only to size the label plate.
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

function pinMarkup(c, i) {
  const [x, y] = projection([c.lon, c.lat]);
  const cy = -(PIN_H - PIN_R);
  const tw = textWidth(c.name, LABEL_SIZE);
  const lw = tw + LABEL_PAD_X * 2;
  const gap = 14;
  const lx = c.side === "left" ? -(PIN_R + gap + lw) : PIN_R + gap;
  const ly = cy - LABEL_H / 2;
  return `
  <g class="center" transform="translate(${x.toFixed(1)},${y.toFixed(1)})">
    <ellipse cx="0" cy="0" rx="16" ry="5.5" fill="${C.gray11}" opacity="0.22"/>
    <g filter="url(#labelShadow)">
      <rect x="${lx.toFixed(1)}" y="${ly}" width="${lw.toFixed(1)}" height="${LABEL_H}" rx="6" fill="${C.white}"/>
    </g>
    <text x="${(lx + LABEL_PAD_X).toFixed(1)}" y="${(cy + LABEL_SIZE * 0.34).toFixed(1)}" class="label">${c.name}</text>
    <path d="${PIN}" fill="url(#pinGrad)" stroke="${C.white}" stroke-width="3.5" stroke-linejoin="round" filter="url(#pinShadow)"/>
    <circle cx="0" cy="${cy}" r="${PIN_R * 0.42}" fill="${C.white}"/>
  </g>`;
}

// ---------------------------------------------------------------- logo
// Atlas Copco gradient logotype (../logo.svg, 167 x 80), placed inline.
const logoSrc = fs.readFileSync(path.join(__dirname, "..", "logo.svg"), "utf8");
const logoInner = logoSrc
  .replace(/^[\s\S]*?<svg[^>]*>/, "")
  .replace(/<\/svg>\s*$/, "")
  .replace(/paint(\d)_linear_8620_16943/g, "logoGrad$1");
const LOGO_W = 300;
const LOGO_SCALE = LOGO_W / 166.667;

// ---------------------------------------------------------------- fonts
let fontCss = "";
if (fontDir) {
  const face = (weight) => {
    const file = path.join(fontDir, `source-sans-3-latin-${weight}-normal.woff2`);
    const b64 = fs.readFileSync(file).toString("base64");
    return `@font-face{font-family:"Source Sans 3";font-weight:${weight};font-style:normal;src:url(data:font/woff2;base64,${b64}) format("woff2");}`;
  };
  fontCss = [400, 600].map(face).join("");
}

// ---------------------------------------------------------------- layout
const M = 120; // outer margin, 1.67 in
const titleY = M + 150 + 108; // baseline under the logo
const legendY = H - M - 6;

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${(W + 2 * B) / 72}in" height="${(H + 2 * B) / 72}in" viewBox="${-B} ${-B} ${W + 2 * B} ${H + 2 * B}">
  <title>Atlas Copco service centers</title>
  <defs>
    <style>
      ${fontCss}
      text { font-family: "Source Sans 3", "Source Sans Pro", Arial, sans-serif; }
      .label { font-size: ${LABEL_SIZE}px; font-weight: 600; fill: ${C.gray11}; }
      .title { font-size: 128px; font-weight: 600; fill: ${C.gray11}; letter-spacing: -1px; }
      .sub { font-size: 50px; font-weight: 400; fill: ${C.gray09}; }
      .legend { font-size: 36px; font-weight: 400; fill: ${C.gray09}; }
    </style>
    <linearGradient id="pinGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0.04" stop-color="${C.blueLight}"/>
      <stop offset="0.48" stop-color="${C.blue}"/>
      <stop offset="0.96" stop-color="${C.blue11}"/>
    </linearGradient>
    <linearGradient id="landGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0.04" stop-color="${C.blue02}"/>
      <stop offset="0.48" stop-color="${C.blue03}"/>
      <stop offset="0.96" stop-color="${C.blue05}"/>
    </linearGradient>
    <linearGradient id="barGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0.04" stop-color="${C.blueLight}"/>
      <stop offset="0.48" stop-color="${C.blue}"/>
      <stop offset="0.96" stop-color="${C.blue11}"/>
    </linearGradient>
    <linearGradient id="fadeTop" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${BG}" stop-opacity="1"/>
      <stop offset="0.55" stop-color="${BG}" stop-opacity="0.94"/>
      <stop offset="1" stop-color="${BG}" stop-opacity="0"/>
    </linearGradient>
    <filter id="pinShadow" x="-60%" y="-30%" width="220%" height="170%">
      <feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="${C.gray11}" flood-opacity="0.28"/>
    </filter>
    <filter id="labelShadow" x="-10%" y="-40%" width="120%" height="200%">
      <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="${C.gray11}" flood-opacity="0.18"/>
    </filter>
  </defs>

  <rect id="Background" x="${-B}" y="${-B}" width="${W + 2 * B}" height="${H + 2 * B}" fill="${BG}"/>

  <!-- map -->
  <g id="Map">
    <path d="${neighbors.map(d).join("")}" fill="${C.beige03}"/>
    <path d="${[...states, ...provinces].map(d).join("")}" fill="url(#landGrad)" stroke="${C.white}" stroke-width="2" stroke-linejoin="round"/>
    <path d="${d(usa)}${d(can)}" fill="none" stroke="${C.white}" stroke-width="5" stroke-linejoin="round"/>
    <path d="${bigLakes.map(d).join("")}" fill="${BG}"/>
  </g>

  <!-- Canada's north fades into the page behind the title -->
  <rect id="Map-fade" x="${-B}" y="${-B}" width="${W + 2 * B}" height="${680 + B}" fill="url(#fadeTop)"/>

  <!-- pins -->
  ${show("full", "map") ? `<g id="Pins">${centers.map(pinMarkup).join("")}
  </g>` : ""}

  ${show("full") ? `<g id="Header">
  <g transform="translate(${M},${M}) scale(${LOGO_SCALE.toFixed(4)})">${logoInner}</g>
  <text x="${M - 6}" y="${titleY}" class="title">Atlas Copco service centers</text>
  <text x="${M}" y="${titleY + 82}" class="sub">Seven service centers across the United States and Canada</text>
  </g>

  <g id="Legend" transform="translate(${M + 18},${legendY})">
    <path d="${pinPath(17, 50)}" fill="url(#pinGrad)" stroke="${C.white}" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="0" cy="${-(50 - 17)}" r="7" fill="${C.white}"/>
    <text x="40" y="-22" class="legend">Atlas Copco service center</text>
  </g>` : ""}

  ${show("full") ? `<rect id="Brand-bar" x="${-B}" y="${H - 24}" width="${W + 2 * B}" height="${24 + B}" fill="url(#barGrad)"/>` : ""}
</svg>
`;

fs.writeFileSync(outFile, svg);
const pts = centers.map((c) => `${c.name} -> ${projection([c.lon, c.lat]).map((v) => v.toFixed(0)).join(",")}`);
console.log(`wrote ${outFile} (${(svg.length / 1024).toFixed(0)} KB)\n` + pts.join("\n"));

// Renders the map SVG to a vector PDF at the SVG's size, and a PNG.
// pdf or png may be "-" to skip it.
// Usage: node render.cjs <map.svg> <out.pdf> <out.png> [pngScale]
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

(async () => {
  const [svgFile, pdfFile, pngFile, scale = "1"] = process.argv.slice(2);
  const svg = fs.readFileSync(svgFile, "utf8").replace(/^<\?xml[^>]*>\s*/, "");
  const [, wIn, hIn] = svg.match(/<svg[^>]*width="([\d.]+)in" height="([\d.]+)in"/).map(Number);
  const vw = Math.round(wIn * 96), vh = Math.round(hIn * 96);
  const html = `<!DOCTYPE html><html><head><style>
    @page { size: ${wIn}in ${hIn}in; margin: 0 }
    html, body { margin: 0; padding: 0; }
    svg { display: block; width: ${wIn}in; height: ${hIn}in; }
  </style></head><body>${svg}</body></html>`;

  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: vw, height: vh }, // 96 css px per inch
    deviceScaleFactor: Number(scale),
  });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  if (pdfFile !== "-") {
    await page.pdf({ path: pdfFile, width: `${wIn}in`, height: `${hIn}in`, printBackground: true, pageRanges: "1" });
  }
  if (pngFile !== "-") await page.screenshot({ path: pngFile, clip: { x: 0, y: 0, width: vw, height: vh } });
  await browser.close();
  console.log("rendered", path.basename(pdfFile), path.basename(pngFile));
})();

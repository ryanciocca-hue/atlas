// Renders the map SVG to a print PDF (36 x 24 in, vector) and a PNG.
// Usage: node render.cjs <map.svg> <out.pdf> <out.png> [pngScale]
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

(async () => {
  const [svgFile, pdfFile, pngFile, scale = "1"] = process.argv.slice(2);
  const svg = fs.readFileSync(svgFile, "utf8").replace(/^<\?xml[^>]*>\s*/, "");
  const html = `<!DOCTYPE html><html><head><style>
    @page { size: 36in 24in; margin: 0 }
    html, body { margin: 0; padding: 0; }
    svg { display: block; width: 36in; height: 24in; }
  </style></head><body>${svg}</body></html>`;

  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 3456, height: 2304 }, // 36 x 24 in at 96 css px/in
    deviceScaleFactor: Number(scale),
  });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  if (pdfFile !== "-") {
    await page.pdf({ path: pdfFile, width: "36in", height: "24in", printBackground: true, pageRanges: "1" });
  }
  await page.screenshot({ path: pngFile, clip: { x: 0, y: 0, width: 3456, height: 2304 } });
  await browser.close();
  console.log("rendered", path.basename(pdfFile), path.basename(pngFile));
})();

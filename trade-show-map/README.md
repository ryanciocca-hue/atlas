# Service center map (trade show graphic)

A map of the US and Canada with a pin on each Atlas Copco service center. It is styled
to the Atlas Copco Brand Identity Manual: the gradient logotype, Source Sans 3, Atlas Copco
blue tints, and gradients with stops at 4% / 48% / 96%. It shows only city names, with no
contact details.

| File | Use |
| ---- | --- |
| `atlas-copco-service-centers-map.pdf` | **Send this to the printer.** 36 x 24 in, vector, fonts embedded |
| `atlas-copco-service-centers-map.svg` | Vector source, for Illustrator or the web |
| `atlas-copco-service-centers-map.png` | 5184 x 3456 px preview (144 dpi at 36 x 24 in) |
| `build-map.cjs` | Draws the map. Locations, colors, and copy are at the top |
| `render.cjs` | Turns the SVG into the PDF and PNG with Playwright |

The artwork is 3:2, so it scales cleanly to 48 x 32, 72 x 48, or 96 x 64 in. For any other
shape, such as a 10 ft backwall or a banner stand, change `W`, `H`, and `MAP` in `build-map.cjs`.

## Rebuild

Map data is Natural Earth 1:50m (public domain): `ne_50m_admin_1_states_provinces`,
`ne_50m_admin_0_countries`, and `ne_50m_lakes` GeoJSON from
github.com/nvkelso/natural-earth-vector, saved to one folder.

```bash
npm i d3-geo @fontsource/source-sans-3 playwright
node build-map.cjs <geojson-dir> atlas-copco-service-centers-map.svg node_modules/@fontsource/source-sans-3/files
node render.cjs atlas-copco-service-centers-map.svg atlas-copco-service-centers-map.pdf atlas-copco-service-centers-map.png 1.5
```

Pins are placed at each city's latitude and longitude, accurate to the city.

This folder is listed in `/.vercelignore`, so it is not deployed with the landing page.

## Designer and vendor package

`package.sh` builds `Atlas-Copco-Service-Centers-Map.zip` (about 12 MB, not committed). It holds:
- a CMYK print PDF with 0.5 in bleed and outlined text
- RGB PDFs with and without bleed
- layered SVGs, plus map-only and base-map variants
- 150 ppi JPG, PNG, and CMYK TIFF images, and screen-size JPGs
- Source Sans 3 OTF fonts and the logo

`PACKAGE-README.txt` goes inside the zip as its README.

```bash
package.sh <geojson-dir> <node_modules-dir> <otf-font-dir> <out-dir>
```

It also needs Ghostscript and qpdf (`apt-get install ghostscript qpdf`).

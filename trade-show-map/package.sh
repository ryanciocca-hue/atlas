#!/usr/bin/env bash
# Builds the designer / print vendor package for the service center map, then zips it.
#
# Usage: package.sh <geojson-dir> <node_modules-dir> <otf-font-dir> <out-dir> [design]
#   design: light (default, build-map.cjs) | dark | blue | panel (build-alt.cjs)
#   node_modules-dir must hold d3-geo and @fontsource/source-sans-3.
#   otf-font-dir holds SourceSans3-{Regular,Semibold,Bold}.otf and LICENSE.md.
# Needs: node, Playwright (Chromium), Ghostscript, Python with Pillow.
set -euo pipefail

GEO=$1; NM=$2; OTF=$3; OUT=$4; DESIGN=${5:-light}
HERE=$(cd "$(dirname "$0")" && pwd)
case $DESIGN in
  light) SUFFIX=""; LABEL="Option A, light" ;;
  dark)  SUFFIX=_Option-B_Dark; LABEL="Option B, dark" ;;
  blue)  SUFFIX=_Option-C_Brand-blue; LABEL="Option C, brand blue" ;;
  panel) SUFFIX=_Option-D_Side-panel; LABEL="Option D, side panel" ;;
  *) echo "unknown design $DESIGN" >&2; exit 1 ;;
esac
NAME=Atlas-Copco-Service-Centers-Map$SUFFIX
PKG=$OUT/$NAME
BASE=AtlasCopco_ServiceCenters_Map$SUFFIX
WOFF=$NM/@fontsource/source-sans-3/files
PW=$(npm root -g)

rm -rf "$PKG" "$OUT/$NAME.zip"
mkdir -p "$PKG"/{01_Print-ready,02_Editable-vector,03_Images,04_Fonts,05_Logo}
TMP=$(mktemp -d)

build() { # variant bleed out.svg
  if [ "$DESIGN" = light ]; then
    VARIANT=$1 BLEED=$2 NODE_PATH=$NM node "$HERE/build-map.cjs" "$GEO" "$3" "$WOFF" >/dev/null
  else
    THEME=$DESIGN VARIANT=$1 BLEED=$2 NODE_PATH=$NM node "$HERE/build-alt.cjs" "$GEO" "$3" "$WOFF" >/dev/null
  fi
}
render() { NODE_PATH=$PW node "$HERE/render.cjs" "$@" >/dev/null; }

# ---- vector sources
build full 0   "$PKG/02_Editable-vector/${BASE}_36x24in_layered.svg"
build full 0.5 "$PKG/02_Editable-vector/${BASE}_36x24in_0.5in-bleed_layered.svg"
build map  0   "$PKG/02_Editable-vector/${BASE}_map-with-pins_no-text-header.svg"
build base 0   "$PKG/02_Editable-vector/${BASE}_base-map-only.svg"

# ---- PDFs from Chromium (RGB, live fonts embedded)
V=$PKG/02_Editable-vector
render "$V/${BASE}_36x24in_layered.svg"            "$PKG/01_Print-ready/${BASE}_36x24in_no-bleed_RGB.pdf" -
render "$V/${BASE}_36x24in_0.5in-bleed_layered.svg" "$TMP/bleed_rgb.pdf" -
render "$V/${BASE}_map-with-pins_no-text-header.svg" "$V/${BASE}_map-with-pins_no-text-header.pdf" -
render "$V/${BASE}_base-map-only.svg"               "$V/${BASE}_base-map-only.pdf" -

# Trim and bleed boxes for the 0.5 in bleed file: page 37 x 25 in, trim 36 x 24 in.
# Ghostscript ignores box pdfmarks here, so write them into the page with qpdf.
setboxes() { # in.pdf out.pdf
  qpdf --qdf --object-streams=disable "$1" "$TMP/boxes.qdf"
  python3 -I -c '
import re, sys
d = open(sys.argv[1], "rb").read()
d = re.sub(rb"(/MediaBox \[[^\]]*\])", rb"\1\n  /TrimBox [ 36 36 2628 1764 ]\n  /BleedBox [ 0 0 2664 1800 ]", d, count=1)
open(sys.argv[1], "wb").write(d)' "$TMP/boxes.qdf"
  fix-qdf "$TMP/boxes.qdf" > "$TMP/boxes2.qdf"
  qpdf --object-streams=generate --compress-streams=y "$TMP/boxes2.qdf" "$2"
}
GS="gs -q -dSAFER -dBATCH -dNOPAUSE"

setboxes "$TMP/bleed_rgb.pdf" "$PKG/01_Print-ready/${BASE}_36x24in_0.5in-bleed_RGB.pdf"

# Vendor file: CMYK, text converted to outlines, trim box set.
$GS -sDEVICE=pdfwrite -dNoOutputFonts \
  -sColorConversionStrategy=CMYK -sProcessColorModel=DeviceCMYK \
  -o "$TMP/bleed_cmyk.pdf" "$TMP/bleed_rgb.pdf"
setboxes "$TMP/bleed_cmyk.pdf" "$PKG/01_Print-ready/${BASE}_36x24in_0.5in-bleed_CMYK_outlined_PRINT.pdf"

# ---- raster images at 150 ppi at full 36 x 24 in size (large-format standard)
render "$V/${BASE}_36x24in_layered.svg" - "$TMP/full_150.png" 1.5625   # 5400 x 3600 px
python3 -I - "$TMP/full_150.png" "$PKG/03_Images" "$BASE" <<'PY'
import sys
from PIL import Image
src, out, base = sys.argv[1:]
im = Image.open(src).convert("RGB")
im.save(f"{out}/{base}_36x24in_150ppi_RGB.png", dpi=(150, 150), optimize=True)
im.save(f"{out}/{base}_36x24in_150ppi_RGB.jpg", dpi=(150, 150), quality=95, subsampling=0)
im.resize((1920, 1280), Image.LANCZOS).save(f"{out}/{base}_1920x1280_screen.jpg", dpi=(72, 72), quality=90)
im.resize((3840, 2560), Image.LANCZOS).save(f"{out}/{base}_3840x2560_screen.jpg", dpi=(72, 72), quality=90)
PY
# CMYK TIFF, separated by Ghostscript through its default CMYK profile.
$GS -sDEVICE=tiff32nc -r150 -sCompression=lzw -dTextAlphaBits=4 -dGraphicsAlphaBits=4 \
  -o "$PKG/03_Images/${BASE}_36x24in_150ppi_CMYK.tif" "$PKG/01_Print-ready/${BASE}_36x24in_no-bleed_RGB.pdf"

# ---- fonts and logo
cp "$OTF"/SourceSans3-{Regular,Semibold,Bold}.otf "$PKG/04_Fonts/"
cp "$OTF/LICENSE.md" "$PKG/04_Fonts/OFL-LICENSE.md"
cp "$HERE/../logo.svg" "$PKG/05_Logo/AtlasCopco_logo.svg"
if [ "$DESIGN" = dark ] || [ "$DESIGN" = blue ]; then
  sed -E 's/fill="(url\(#paint[0-9]_linear_8620_16943\)|#006F8F|#B8E0EC)"/fill="#FFFFFF"/g' \
    "$HERE/../logo.svg" > "$PKG/05_Logo/AtlasCopco_logo_white.svg"
fi
python3 -I - "$HERE/PACKAGE-README.txt" "$PKG/README.txt" "$DESIGN" "$LABEL" <<'PY'
# Fill the README template: keep shared text plus the blocks for this design.
import re, sys
src, out, design, label = sys.argv[1:]
t = open(src).read().replace("{{DESIGN}}", label)
t = re.sub(r"\[\[(\w+(?:,\w+)*)\]\]\n(.*?)\[\[/\]\]\n",
           lambda m: m.group(2) if design in m.group(1).split(",") else "", t, flags=re.S)
open(out, "w").write(t)
PY

rm -rf "$TMP"
(cd "$OUT" && zip -qr -X "$NAME.zip" "$NAME")
echo "built $OUT/$NAME.zip"

# Scatterplot typeface

XENOS 0.13 checks for locally installed `Scatterplot Light` / `Scatterplot VF Light` and `Scatterplot Regular` / `Scatterplot VF Regular` through CSS `local()` sources. Latin display text uses the Light face; controls use Regular. Missing glyphs (including Cyrillic) fall back automatically to Avenir Next / Helvetica Neue.

The font files are intentionally not bundled: Scatterplot is a commercial CAST typeface. CAST provides trial licences by application and Fontstand offers a time-limited desktop trial; self-hosting/redistribution requires the appropriate licence. Official family: https://www.c-a-s-t.com/typefaces/scatterplot/

After obtaining a licensed webfont, place the Light and Regular WOFF2 files in this directory and add them to the two `@font-face` blocks in `src/ui/styles.css`. Do not rename or redistribute trial files outside their licence terms.

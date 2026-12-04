const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Opens an SVG in a new tab, at its own size on a checkerboard, to see it as it will be saved.
 *
 * The SVG is never opened as a document: a blob: URL shares this site's origin, so a <script> inside
 * a pasted SVG would run with access to its storage. It is shown through an <img>, which never runs
 * scripts, in a page whose CSP allows nothing but data: images and inline styles.
 */
export function openSvgInTab(svg: string, title: string): void {
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  html, body { margin: 0; min-height: 100%; }
  body {
    display: grid;
    place-items: center;
    min-height: 100vh;
    background: repeating-conic-gradient(#e5e5e5 0% 25%, #fff 0% 50%) 0 0 / 20px 20px;
  }
  img { max-width: 95vw; max-height: 95vh; }
</style>
</head>
<body><img src="${src}" alt="${escapeHtml(title)}"></body>
</html>`;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  window.open(url, "_blank", "noopener");
  // The tab has loaded it by then; the URL is only needed to open it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

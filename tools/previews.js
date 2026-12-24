// Writes the page behind each share link: s/<photo>/index.html and its preview.jpg, plus preview.jpg for the home page.
// Messaging apps read a link's preview from the HTML without running the game, so every photo needs its own page.
// Run it after changing PHOTOS in index.html:  node tools/previews.js   (needs Playwright with Chromium)
// To write only some photos' pages, name them:  node tools/previews.js custom-1 custom-2
"use strict";
const {chromium} = require("playwright");
const fs = require("fs"), http = require("http"), path = require("path");

const ROOT = path.join(__dirname, ".."), SITE = "https://evermeire.github.io/photorama/";
const TYPES = {".html":"text/html", ".js":"text/javascript", ".svg":"image/svg+xml", ".jpg":"image/jpeg", ".png":"image/png", ".woff2":"font/woff2"};
const esc = s => s.replace(/[&<>"]/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;"}[c]));

const page = ([slug, title, by], {w, h}) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}: a Photorama puzzle</title>
<meta property="og:type" content="website">
<meta property="og:site_name" content="Photorama">
<meta property="og:title" content="${esc(title)}: a Photorama puzzle">
<meta property="og:description" content="Can you solve this jigsaw?${by ? ` Photo by ${esc(by)}, CC BY 2.0.` : ""}">
<meta property="og:image" content="${SITE}s/${slug}/preview.jpg">
<meta property="og:image:width" content="${w}">
<meta property="og:image:height" content="${h}">
<meta property="og:image:alt" content="${esc(title)}, cut into jigsaw pieces">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../../icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="../../apple-touch-icon.png">
<script>location.replace("../../?p=${slug}&d=" + encodeURIComponent(new URLSearchParams(location.search).get("d") || "easy"));</script>
<style>body{margin:0;background:#26333d;color:#fff}</style>
</head>
<body><noscript>Photorama needs JavaScript to run the puzzle.</noscript></body>
</html>
`;

// Runs inside the game's page, so the pieces are cut by the game's own code.
async function draw(slug){
  const img = await loadImage(`images/${slug}.jpg`), icon = await loadImage("icon.svg");
  const a = img.naturalWidth/img.naturalHeight, c = document.createElement("canvas"), x = c.getContext("2d");
  // Tall photos sit whole on a wide card, because apps crop tall previews.
  const wide = a >= 1.3; c.width = 960; c.height = wide ? Math.round(960/a) : 640;
  x.fillStyle = "#26333d"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high";
  const h = wide ? c.height : 600, w = wide ? 960 : Math.round(600*a);
  x.save(); x.translate((c.width-w)/2, (c.height-h)/2); x.drawImage(img, 0, 0, w, h);
  const g = gridFor(a, 24), E = cutEdges(g.cols, g.rows, w, h, 7);
  const cut = new Path2D([...E.h.slice(1,-1).flat(), ...E.v.flatMap(r => r.slice(1,-1))].map(e => "M" + P(e[0]) + seg(e)).join(""));
  x.lineWidth = 5; x.strokeStyle = "rgba(0,0,0,.3)"; x.stroke(cut);
  x.lineWidth = 2.5; x.strokeStyle = "rgba(255,255,255,.9)"; x.stroke(cut); x.restore();
  x.drawImage(icon, c.width-124, c.height-124, 100, 100);
  return {w:c.width, h:c.height, jpg:c.toDataURL("image/jpeg", .75).split(",")[1]};
}
async function drawHome(){
  const icon = await loadImage("icon.svg");
  await document.fonts.load("400 100px Dela");
  const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = 1200; c.height = 630;
  x.fillStyle = "#f4c430"; x.fillRect(0, 0, 1200, 630); x.imageSmoothingQuality = "high";
  x.drawImage(icon, 410, 20, 380, 380);
  x.fillStyle = "#d63a24"; x.textAlign = "center"; x.font = "400 132px Dela"; x.fillText("Photorama", 600, 485);
  x.fillStyle = "#20242c"; x.font = "700 42px Figtree"; x.fillText("Turn any photo into a jigsaw puzzle", 600, 560);
  return c.toDataURL("image/jpeg", .85).split(",")[1];
}

(async () => {
  const server = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
    if (!f.startsWith(path.resolve(ROOT) + path.sep) || !fs.existsSync(f)) return r.writeHead(404).end();
    r.writeHead(200, {"content-type": TYPES[path.extname(f)] || "application/octet-stream"}); fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  const browser = await chromium.launch();
  try {
    const tab = await browser.newPage();
    await tab.goto(`http://127.0.0.1:${server.address().port}/`);
    const all = await tab.evaluate(() => Object.values(PHOTOS).flat()), only = process.argv.slice(2);
    const unknown = only.filter(slug => !all.some(p => p[0] === slug));
    if (unknown.length) throw new Error(`Not in PHOTOS: ${unknown.join(", ")}`);
    const photos = only.length ? all.filter(p => only.includes(p[0])) : all;
    for (const p of photos){
      const shot = await tab.evaluate(draw, p[0]), dir = path.join(ROOT, "s", p[0]);
      fs.mkdirSync(dir, {recursive:true});
      fs.writeFileSync(path.join(dir, "preview.jpg"), Buffer.from(shot.jpg, "base64"));
      fs.writeFileSync(path.join(dir, "index.html"), page(p, shot));
    }
    if (!only.length) fs.writeFileSync(path.join(ROOT, "preview.jpg"), Buffer.from(await tab.evaluate(drawHome), "base64"));
    console.log(`Wrote ${photos.length} share pages.`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });

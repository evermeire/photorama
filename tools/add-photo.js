// Adds a picture to the Custom category: the photo, its thumbnail, its line in PHOTOS and its share page.
//   node tools/add-photo.js picture.png "Title"   (needs Playwright with Chromium)
"use strict";
const {chromium} = require("playwright");
const {execFileSync} = require("child_process");
const fs = require("fs"), path = require("path");

const ROOT = path.join(__dirname, ".."), INDEX = path.join(ROOT, "index.html");
const TYPES = {".jpg":"image/jpeg", ".jpeg":"image/jpeg", ".png":"image/png", ".webp":"image/webp"};

// Runs in the browser. Drawing on a canvas applies the phone's rotation tag and drops all metadata, including location.
async function resize(src){
  const img = new Image(); img.src = src; await img.decode();
  const jpeg = (long, quality) => {
    const k = Math.min(1, long/Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth*k); c.height = Math.round(img.naturalHeight*k);
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high";
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", quality).split(",")[1];
  };
  return {photo:jpeg(1600, .82), thumb:jpeg(480, .8)};
}

(async () => {
  const [file, title] = process.argv.slice(2);
  if (!file || !title) throw new Error('Usage: node tools/add-photo.js picture.png "Title"');
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) throw new Error("Use a JPEG, PNG or WebP picture.");

  const html = fs.readFileSync(INDEX, "utf8"), block = /  "Custom": \[\n([\s\S]*?)  \],\n/.exec(html);
  if (!block) throw new Error("There is no Custom category in index.html.");
  const used = [...block[1].matchAll(/"custom-(\d+)"/g)].map(m => +m[1]), slug = `custom-${Math.max(0, ...used) + 1}`;

  const browser = await chromium.launch();
  let out;
  try {
    const tab = await browser.newPage();
    out = await tab.evaluate(resize, `data:${type};base64,${fs.readFileSync(file, "base64")}`);
  } finally { await browser.close(); }

  fs.writeFileSync(path.join(ROOT, "images", `${slug}.jpg`), Buffer.from(out.photo, "base64"));
  fs.writeFileSync(path.join(ROOT, "images/thumbs", `${slug}.jpg`), Buffer.from(out.thumb, "base64"));
  const end = block.index + block[0].length - "  ],\n".length;
  fs.writeFileSync(INDEX, `${html.slice(0, end)}    [${JSON.stringify(slug)}, ${JSON.stringify(title)}],\n${html.slice(end)}`);
  execFileSync(process.execPath, [path.join(__dirname, "previews.js"), slug], {stdio:"inherit"});
  console.log(`Added "${title}" as ${slug}. Now run node tools/qr-codes.js to make its QR codes.`);
})().catch(e => { console.error(e.message); process.exit(1); });

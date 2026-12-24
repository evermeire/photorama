// Makes the QR code for each share link on https://qqwik.com, with the photo's preview in the middle:
// s/<photo>/qr-<difficulty>.webp. Run tools/previews.js first, because the previews come from there.
// Makes only the codes that are missing:  node tools/qr-codes.js   (needs Playwright with Chromium, and internet)
// To make some photos' codes again, name them:  node tools/qr-codes.js custom-1 custom-2
"use strict";
const {chromium} = require("playwright");
const fs = require("fs"), path = require("path");

const ROOT = path.join(__dirname, ".."), SITE = "https://evermeire.github.io/photorama/";
const IMAGE_SIZE = 25; // percent of the code's width; much bigger covers too much of it to scan
const PIXELS = 800, MARGIN = 80; // scanners need the white margin

const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const levels = [...html.match(/const LEVELS = \[([\s\S]*?)\];/)[1].matchAll(/id:"(\w+)"/g)].map(m => m[1]);
const file = (slug, level) => path.join(ROOT, "s", slug, `qr-${level}.webp`);
const preview = slug => path.join(ROOT, "s", slug, "preview.jpg");

// The code on qqwik's page: the only large square picture made on the spot.
const current = tab => tab.evaluate(() => {
  const i = [...document.images].find(i => i.src.startsWith("data:") && i.naturalWidth > 500 && i.naturalWidth === i.naturalHeight);
  return i ? i.src : null;
});
// Does something that redraws the code, then waits for the new one to settle.
async function redraw(tab, act){
  const before = await current(tab); let last = before, since = Date.now();
  await act();
  for (const end = Date.now() + 20000; Date.now() < end; await tab.waitForTimeout(100)){
    const now = await current(tab);
    if (now !== last){ last = now; since = Date.now(); }
    else if (now && now !== before && Date.now() - since > 500) return now;
  }
  throw new Error("qqwik.com didn't draw the code");
}
const setUrl = (tab, url) => redraw(tab, async () => {
  const box = tab.locator("input[type=url]");
  await box.fill(url); await box.press("Tab");
});
// qqwik first redraws the code with no picture, so wait until its small copy of the picture has changed too.
const thumbnail = tab => tab.evaluate(() => ([...document.images].find(i => i.src.startsWith("data:") && i.naturalWidth < 200) || {}).src || null);
async function setImage(tab, slug){
  // A small copy uploads faster, and is still sharper than the code needs.
  const small = await tab.evaluate(async src => {
    const i = new Image(); i.src = src; await i.decode();
    const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = 480; c.height = Math.round(480*i.naturalHeight/i.naturalWidth);
    x.imageSmoothingQuality = "high"; x.drawImage(i, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", .85).split(",")[1];
  }, `data:image/jpeg;base64,${fs.readFileSync(preview(slug), "base64")}`);
  const before = await thumbnail(tab);
  await redraw(tab, async () => {
    // Each upload adds a new file box after the used one.
    await tab.locator("input[type=file]").last().setInputFiles({name:`${slug}.jpg`, mimeType:"image/jpeg", buffer:Buffer.from(small, "base64")});
    for (const end = Date.now() + 15000; await thumbnail(tab) === before; await tab.waitForTimeout(100))
      if (Date.now() > end) throw new Error("qqwik.com didn't take the picture");
  });
}

async function openEditor(browser, slug){
  const tab = await browser.newPage({viewport:{width:1300, height:1600}});
  await tab.goto("https://qqwik.com/"); await tab.waitForTimeout(3000); // its controls work only once it has connected
  await setUrl(tab, SITE);
  await tab.getByText("Inner Image", {exact:true}).click();
  await tab.locator("[role=combobox][aria-label=Type]").click();
  await tab.locator(".mud-popover-open .mud-list-item", {hasText:"Upload an image"}).click();
  await tab.locator("input[type=file]").last().waitFor({state:"attached"}); await tab.waitForTimeout(2000); // a picture chosen too early is ignored
  await setImage(tab, slug);
  const label = tab.getByText(/^Size: \d+%$/);
  await label.waitFor();
  const slider = tab.locator(".mud-slider", {has:label}).locator("input[type=range]");
  const size = async () => +(await label.innerText()).match(/\d+/)[0];
  while (await size() < IMAGE_SIZE) await redraw(tab, () => slider.press("ArrowRight"));
  if (await size() !== IMAGE_SIZE) throw new Error(`Image size is ${await size()}%`);
  return tab;
}

(async () => {
  const named = process.argv.slice(2), all = fs.readdirSync(path.join(ROOT, "s")).filter(slug => fs.existsSync(preview(slug)));
  const unknown = named.filter(slug => !all.includes(slug));
  if (unknown.length) throw new Error(`No share page for: ${unknown.join(", ")}`);
  const slugs = named.length ? named : all.filter(slug => levels.some(l => !fs.existsSync(file(slug, l))));
  const browser = await chromium.launch(); let tab = null, made = 0;
  try {
    for (const slug of slugs) for (let tries = 1; ; tries++){
      try {
        if (tab) await setImage(tab, slug); else tab = await openEditor(browser, slug);
        for (const level of levels){
          const code = await setUrl(tab, `${SITE}s/${slug}/?d=${level}`);
          const webp = await tab.evaluate(async ([src, n, m]) => {
            const i = new Image(); i.src = src; await i.decode();
            const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = c.height = n;
            x.fillStyle = "#fff"; x.fillRect(0, 0, n, n);
            x.imageSmoothingQuality = "high"; x.drawImage(i, m, m, n - 2*m, n - 2*m);
            return c.toDataURL("image/webp", .9).split(",")[1];
          }, [code, PIXELS, MARGIN]);
          fs.writeFileSync(file(slug, level), Buffer.from(webp, "base64")); made++;
        }
        console.log(slug); break;
      } catch (e) {
        if (tab) await tab.close(); tab = null;
        if (tries === 3) throw e;
        console.log(`${slug}: trying again (${e.message.split("\n")[0]})`);
      }
    }
    console.log(`Made ${made} QR codes.`);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });

# Photorama

Turn any photo into a jigsaw puzzle, in the browser.

**Play:** https://evermeire.github.io/photorama/

- Pick from 56 photos in seven year-round categories, or use a photo from your phone. The **Custom** category holds our own pictures. Your own photos stay on your device and are never uploaded.
- Seasonal photos come first and change with the date: Christmas and Hanukkah in December, Halloween in October, July 4th, spring, and so on.
- Four difficulty levels, from about 12 to about 150 pieces.
- Drag pieces from the tray onto the board. They lock when they land in the right place.
- **Guide** shows a faint picture on the board, **Peek** shows the whole photo, **Edges** filters the tray to edge pieces, and **Hint** places one piece for you.
- Pinch, scroll or use the +/− buttons to zoom.
- **Share this puzzle** gives a link that opens one photo from the site at one difficulty, with no way to pick another photo. Photos you use from your device can't be shared this way, because they never leave your device.
- **QR Code** shows a code for the same link, with the photo's preview in the middle.
- An unfinished puzzle is saved in the browser, so you can continue later.

## Development

Everything is in `index.html`: no build step and no dependencies. Run it locally with:

```sh
python3 -m http.server
```

then open http://localhost:8000.

### Add a custom photo

```sh
node tools/add-photo.js picture.png "Title"
```

This needs [Playwright](https://playwright.dev). It resizes the picture, removes its metadata (such as where it was taken), adds it to the **Custom** category and makes its share page. Then run `node tools/qr-codes.js` to make its QR codes. Commit everything it changed. The site and this repository are public, so anyone can see and download the picture.

### Add a stock photo

Put it in `images/` with a thumbnail of the same name in `images/thumbs/`, and add a line to `PHOTOS` in `index.html`.

### Share links

Shared links look like `s/animals-2/?d=hard`, using a photo's name in `PHOTOS` and a difficulty id in `LEVELS`. Each `s/<photo>/` folder holds the picture and title that messaging apps show for the link, then opens the game. **After adding or renaming a photo, run `node tools/previews.js`** (needs [Playwright](https://playwright.dev)) and commit the result, or its share link won't work. Renaming or removing a photo or difficulty breaks links people have already sent. The older `?p=animals-2&d=hard` form still works.

### QR codes

Each share link has a ready-made QR code, `s/<photo>/qr-<difficulty>.webp`, made on [qqwik.com](https://qqwik.com). **After adding a photo and its share page, run `node tools/qr-codes.js`** (needs [Playwright](https://playwright.dev) and internet) and commit the result. It uploads the photo's preview to qqwik.com and makes only the missing codes, about 8 seconds per photo. To redo a photo's codes, for example after its preview changes, name it: `node tools/qr-codes.js custom-1`.

## Photo credits

The stock photos come from the [Open Images Dataset](https://storage.googleapis.com/openimages/web/index.html), which lists them as [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). They have been resized. Each photographer is credited in the app under "See photo credits".

Fonts: Dela Gothic One and Figtree, under the SIL Open Font License (see `fonts/`).

## Seasonal photos

Seasonal categories are also in `PHOTOS`. `inSeason` in `index.html` decides when each one shows, using the visitor's own date, Northern Hemisphere seasons and US holidays. To see another day, add a date to the address, such as `?date=2027-10-15`.

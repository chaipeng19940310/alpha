// Photo: https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?w=960&q=90
// Serve the built site locally and pass its origin as the first argument.
import { chromium } from 'playwright';
import sharp from 'sharp';
const dir = 'public/images/earbuds/';
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(process.argv[2], {waitUntil:'networkidle'});
  await page.locator('input[type=file]').first().setInputFiles(dir+'photo.jpg');
  await page.locator('[data-tool-start]').first().click();
  const pending = page.waitForEvent('download');
  await page.locator('[data-download]').first().click();
  const exportFile = await (await pending).path();
  const region = {left:140, top:250, width:420, height:280};
  for (const [src,name] of [[dir+'photo.jpg','original'],[exportFile,'cut']]) {
    const image = sharp(src);
    const {width,height} = await image.metadata();
    if (width !== 960 || height !== 640) throw Error('Unexpected image dimensions');
    await image.extract(region).png().toFile(dir+name+'.png');
  }
} finally { await browser.close(); }

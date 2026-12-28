import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
for (const u of ['remove-object-from-photo','remove-background-from-logo','remove-background-from-signature','remove-object-from-video','video-background-remover','transparent-png','remove-background-from-gif','account','refund','privacy','pricing']) {
  await p.goto(`https://alphacutonline.com/${u}/`, { waitUntil: 'networkidle' }).catch(e=>console.log(u,'NAV ERR'));
  await p.waitForTimeout(600);
  const r = await p.evaluate(() => {
    const grids = document.querySelectorAll('.ac-tool-grid').length;
    const frames = document.querySelectorAll('.ac-tool-frame').length;
    let framed = null;
    const grid = document.querySelector('.ac-tool-grid');
    if (grid) framed = !!grid.closest('.ac-tool-frame');
    return { grids, frames, framed };
  });
  console.log(u, JSON.stringify(r));
}
await b.close();

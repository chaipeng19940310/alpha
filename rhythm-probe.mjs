import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
for (const url of ['https://alphacutonline.com/', 'https://alphacutonline.com/privacy/']) {
  await p.goto(url, { waitUntil: 'networkidle' });
  const rooms = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('section.pg-section').forEach(s => {
      const st = s.getBoundingClientRect().top;
      // first visible text node
      const w = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        const r = document.createRange(); r.selectNodeContents(n);
        const rect = r.getBoundingClientRect();
        if (rect.width && rect.height && n.textContent.trim()) {
          out.push({ id: s.id, room: Math.round(rect.top - st), cls: n.parentElement.className, tag: n.parentElement.tagName });
          break;
        }
      }
    });
    return out;
  });
  const vals = rooms.map(r => r.room).sort((a,b)=>a-b);
  const med = vals[Math.floor(vals.length/2)];
  console.log(url, 'median', med, JSON.stringify(vals));
  console.log(JSON.stringify(rooms));
}
await b.close();

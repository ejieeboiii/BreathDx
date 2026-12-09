const { chromium } = require(process.argv[2]);
const fs = require('fs'); const path = require('path');
const html = require('url').pathToFileURL(path.resolve('manual.html')).href;
const pages = fs.existsSync('toc.json') ? fs.readFileSync('toc.json', 'utf8') : '{}';
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  // Body (everything except the cover), with page numbers in the footer.
  const p = await b.newPage();
  await p.addInitScript(`window.TOC_PAGES = ${pages};`);
  await p.goto(html, { waitUntil: 'load' });
  await p.addStyleTag({ content: '.cover{display:none} .toc{break-before:auto}' });
  const heads = await p.evaluate(() => [...document.querySelectorAll('[data-toc]')].map((h) => ({ id: h.id, text: h.innerText })));
  fs.writeFileSync('heads.json', JSON.stringify(heads));
  await p.pdf({ path: 'body.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: '<div style="width:100%;font-family:Segoe UI,Arial;font-size:8px;color:#64748b;padding:0 18mm;display:flex;justify-content:space-between"><span>BreathDx User Manual · Version 1.0</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>' });
  // Cover only, full bleed.
  const c = await b.newPage();
  await c.goto(html, { waitUntil: 'load' });
  await c.addStyleTag({ content: 'body > section:not(.cover){display:none} script{display:none}' });
  await c.addStyleTag({ content: '@page { margin: 0 }' });
  await c.pdf({ path: 'cover.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, pageRanges: '1' });
  await b.close();
})();

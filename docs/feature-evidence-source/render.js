const { chromium } = require('C:/Users/Kian/AppData/Local/Temp/claude/s/913203512398/scratchpad/shots/node_modules/playwright-core');
const path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage();
  await p.goto(require('url').pathToFileURL(path.resolve('evidence.html')).href, { waitUntil: 'load' });
  await p.pdf({ path: 'out.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: '<div style="width:100%;font-family:Segoe UI,Arial;font-size:8px;color:#64748b;padding:0 16mm;display:flex;justify-content:space-between"><span>BreathDx · Feature Implementation Evidence · Group MPB</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>' });
  await b.close();
})();

const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('file://' + __dirname + '/portfolio.html', { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  const fonts = await p.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + ' ' + f.style));
  console.log('loaded fonts:', [...new Set(fonts)].join(', '));
  // overflow check per page
  const over = await p.evaluate(() => [...document.querySelectorAll('.page')].map((s, i) => {
    const bad = [...s.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(), pr = s.getBoundingClientRect(); return r.bottom > pr.bottom + 1 || r.right > pr.right + 1; }).filter(e => !e.closest('.marquee')).map(e => e.className || e.tagName);
    return `page ${i + 1}: ${bad.length ? 'OVERFLOW ' + [...new Set(bad)].slice(0,5) : 'ok'}`; }));
  console.log(over.join('\n'));
  const pages = await p.$$('.page');
  await p.pdf({ path: __dirname + '/Parth-Gohel-Portfolio.pdf', width: '1920px', height: '1080px', printBackground: true, preferCSSPageSize: true });
  await b.close();
})();

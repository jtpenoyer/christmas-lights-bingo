const {chromium}=require('playwright');const jsQR=require('jsqr');const {PNG}=require('pngjs');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage();await p.setContent('<body style="margin:0;background:#fff"></body>');
await p.addScriptTag({content:fs.readFileSync('/workspace/christmas-bingo/qr.js','utf8')});
const texts=['hello','https://example.com/christmas-bingo/#c='+'x'.repeat(300),'é🎄'+'y'.repeat(900),'a'.repeat(1500)];
for(const t of texts){for(const e of [0,1,2]){await p.evaluate(([t,e])=>{document.body.innerHTML='<div style="width:2000px">'+QR.svg(t,{ecl:e})+'</div>';},[t,e]);
const buf=await p.locator('div').screenshot();const png=PNG.sync.read(buf);const r=jsQR(new Uint8ClampedArray(png.data),png.width,png.height);
const v=await p.evaluate(([t,e])=>QR.encode(t,e).version,[t,e]);console.log(t.length,e,'v'+v,r&&r.data===t?'OK':'FAIL');}}
await b.close();})();

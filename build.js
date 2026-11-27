const fs=require('fs'),d=__dirname,r=f=>fs.readFileSync(d+'/'+f,'utf8');
// Build constant used to sign card links. Override with BINGO_SIGN_KEY=... when building for a new event
// (changing it invalidates previously generated links).
const KEY=process.env.BINGO_SIGN_KEY||'xlb-ftcollins-2026-9f3c7a1e5b2d4086';
let app=r('app.js').replace('__SIGN_KEY__',KEY.replace(/'/g,''));
let h=r('index.src.html');h=h.replace('/*CSS*/',()=>r('app.css')).replace('/*QR*/',()=>r('qr.js')).replace('/*APP*/',()=>app);
fs.writeFileSync(d+'/index.html',h);console.log('index.html',h.length,'bytes');

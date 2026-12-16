const fs=require('fs'),path=require('path'),d=__dirname,r=f=>fs.readFileSync(d+'/'+f,'utf8');
const KEY=process.env.BINGO_SIGN_KEY||'xlb-ftcollins-2026-9f3c7a1e5b2d4086';
const bank=require('./questions.js');
if(bank.length<80)throw new Error('Need at least 80 questions, got '+bank.length);
bank.forEach((q,i)=>{
  if(!q.q||!q.a||!q.d||q.d.length!==3)throw new Error('Bad question at '+i);
  if(new Set([q.a,...q.d]).size!==4)throw new Error('Duplicate options at '+i);
});
function obf(str){const k=Buffer.from('xlb-q-2026'),b=Buffer.from(str,'utf8'),o=Buffer.alloc(b.length);for(let i=0;i<b.length;i++)o[i]=b[i]^k[i%k.length];return o.toString('base64')}
function dataUri(file){const buf=fs.readFileSync(file),ext=path.extname(file).slice(1).toLowerCase();
 const mime={png:'image/png',webp:'image/webp',jpg:'image/jpeg',jpeg:'image/jpeg',svg:'image/svg+xml'}[ext]||'application/octet-stream';
 return 'url("data:'+mime+';base64,'+buf.toString('base64')+'")'}
const packed=obf(JSON.stringify(bank));
let app=r('app.js').replace('__SIGN_KEY__',KEY.replace(/'/g,'')).replace('__QBANK__',packed);
let css=r('app.css')
 .split('__IMG_SWEATER__').join(dataUri(d+'/themes/sweater-knit.png'))
 .split('__IMG_RUDOLPH__').join(dataUri(d+'/themes/rudolph-nose.webp'))
 .split('__IMG_VACATION__').join(dataUri(d+'/themes/vacation-house.webp'))
 .split('__IMG_MEANONE__').join(dataUri(d+'/themes/meanone-fur-suit.webp'));
if(/__IMG_/.test(css))throw new Error('Unreplaced theme image placeholder in CSS');
const config=r('board-config.js'), board=r('board.js'), boardCss=r('board.css');
let h=r('index.src.html');h=h.replace('/*CSS*/',()=>css).replace('/*QR*/',()=>r('qr.js')).replace('/*CONFIG*/',()=>config).replace('/*BOARD*/',()=>board).replace('/*APP*/',()=>app);
fs.writeFileSync(d+'/index.html',h);
let lb=r('leaderboard.src.html');
lb=lb.replace('/*CSS*/',()=>css).replace('/*BOARDCSS*/',()=>boardCss).replace('/*CONFIG*/',()=>config).replace('/*BOARD*/',()=>board);
fs.writeFileSync(d+'/leaderboard.html',lb);
console.log('index.html',h.length,'bytes, leaderboard.html',lb.length,'bytes, questions',bank.length);

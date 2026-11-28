const fs=require('fs'),d=__dirname,r=f=>fs.readFileSync(d+'/'+f,'utf8');
const KEY=process.env.BINGO_SIGN_KEY||'xlb-ftcollins-2026-9f3c7a1e5b2d4086';
const bank=require('./questions.js');
if(bank.length<80)throw new Error('Need at least 80 questions, got '+bank.length);
bank.forEach((q,i)=>{
  if(!q.q||!q.a||!q.d||q.d.length!==3)throw new Error('Bad question at '+i);
  if(new Set([q.a,...q.d]).size!==4)throw new Error('Duplicate options at '+i);
});
function obf(str){const k=Buffer.from('xlb-q-2026'),b=Buffer.from(str,'utf8'),o=Buffer.alloc(b.length);for(let i=0;i<b.length;i++)o[i]=b[i]^k[i%k.length];return o.toString('base64')}
const packed=obf(JSON.stringify(bank));
let app=r('app.js').replace('__SIGN_KEY__',KEY.replace(/'/g,'')).replace('__QBANK__',packed);
let h=r('index.src.html');h=h.replace('/*CSS*/',()=>r('app.css')).replace('/*QR*/',()=>r('qr.js')).replace('/*APP*/',()=>app);
fs.writeFileSync(d+'/index.html',h);
console.log('index.html',h.length,'bytes, questions',bank.length);

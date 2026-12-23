(function(){
'use strict';
var $=function(s,r){return (r||document).querySelector(s)};
var esc=function(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var DEFAULT_ITEMS=["👽 Baby Yoda (Grogu)", "🐻‍❄️ Polar Bear", "🎅 Giant Santa", "⛄ Giant Snowman", "🛷 Santa, Sleigh & Reindeer", "🐭 Mickey Mouse", "🧒 Charlie Brown", "❄️ Frozen Characters", "👑 3 Wise Men", "🍭 Candy Canes", "👶 Nativity", "⭐ Christmas Star", "🎄 Christmas Tree", "🐶 Snoopy", "💚 Grinch & Max", "🦌 Rudolph", "🧸 Teddy Bear", "🎁 Presents", "🧝 Buddy the Elf", "🍪 Gingerbread Men", "🎖️ Toy Soldiers", "✝️ A Cross", "🕊️ Dove", "🧭 North Pole", "🎉 Merry Christmas", "💐 Wreath", "🎀 Bows", "❄️ Snowflakes", "🚂 Train", "🔮 Snow Globe", "👼 Angels", "🐧 Penguin", "🕯️ Candles", "🧦 Stockings", "🔴 Ornaments", "🍄 Christmas Gnomes", "🎶 Carolers", "🎅 Santa Hat", "💛 Minions", "🙏 HOLY (the word)", "🌿 Holly (the plant)", "🔔 Bells", "🚀 Star Wars Character", "🎀 Minnie Mouse", "🍯 Pooh Bear", "🐯 Tigger", "🐶 Puppy w/ Santa Hat", "🎒 Santa's Sack of Toys", "🚒 Fire Truck", "🔥 S'mores", "🏔️ Abominable Snowman", "😊 JOY", "☮️ PEACE", "🙏 FAITH", "🌟 HOPE", "🏮 Lamppost", "🎵 NOEL", "✨ BELIEVE", "🦄 Unicorn", "🛻 Decorated Truck", "🏠 Santa in a Chimney", "🧝 Elf on the Shelf", "🐑 Shepherds", "🌲 The Biggest Christmas Tree", "🍬 Gum Drops", "🏈 Broncos Decor", "🏈 Bo Nix", "🐏 CSU Ram", "💂 Nutcracker"];
var THEMES={
 sweater:{name:"🧶 Ugly Sweater",bulbs:["#ff2a2a","#2aff6a","#ffffff","#ffd23f"],flakes:"❄",nfl:14,yes:"Ho Ho Ho! Lock it in!",no:"Bah Humbug, not yet",bingo:"HO HO HOLY BINGO!",cert:{bg:"#c41e30",paper:"#fff8e7",ink:"#5a0a10",acc:"#1a6b3c",acc2:"#ffd23f"}},
 rudolph:{name:"🦌 Rudolph",bulbs:["#ff0022","#ff0022","#ffcc4d","#ff6600"],flakes:"✦",nfl:12,yes:"Light the way! Lock it in!",no:"Not yet, Blitzen",bingo:"YOUR NOSE IS GLOWING!",cert:{bg:"#2b1a10",paper:"#f3d2a6",ink:"#3b220f",acc:"#e3001b",acc2:"#ffcc4d"}},
 vacation:{name:"💡 Griswold Vacation",bulbs:["#ff2a2a","#ffd400","#2a7fff","#2aff6a","#ff4fd8","#ffffff"],flakes:"❄",nfl:16,yes:"Hallelujah! Lock it in!",no:"Not yet, Clark",bingo:"25,000 TWINKLE LIGHTS OF VICTORY!",cert:{bg:"#0b1636",paper:"#fffdf3",ink:"#14213d",acc:"#c8102e",acc2:"#ffd400"}},
 wonderland:{name:"❄️ Winter Wonderland",bulbs:["#ffffff","#a9d3f5","#5aa9f0","#e8f5ff"],flakes:"❄",nfl:28,yes:"Let it snow! Lock it in!",no:"Brrr, not yet",bingo:"SNOW-BELIEVABLE BINGO!",cert:{bg:"#7fb6e6",paper:"#ffffff",ink:"#0d3b66",acc:"#2a7fd4",acc2:"#cfe9ff"}},
 candy:{name:"🍭 Candy Cane Lane",bulbs:["#e0115f","#ffffff","#11a84a","#ff8fb1"],flakes:"✧",nfl:10,yes:"Sweet! Lock it in!",no:"Not yet, sugarplum",bingo:"SWEET, SWEET BINGO!",cert:{bg:"#e0115f",paper:"#ffffff",ink:"#7a0030",acc:"#e0115f",acc2:"#11a84a"}},
 meanone:{name:"💚 Mean One",bulbs:["#3cff6a","#c8102e","#ffffff","#3cff6a"],flakes:"✦",nfl:10,yes:"Lock it in, you lovable grouch!",no:"Not yet — still a little sour",bingo:"MERRY, MEAN, AND MAGNIFICENT!",cert:{bg:"#1a3d1c",paper:"#fff8e7",ink:"#14210f",acc:"#c8102e",acc2:"#9dff7a"}}
};
var THEME_KEYS=Object.keys(THEMES);
var LINES=(function(){var L=[];for(var r=0;r<5;r++)L.push([0,1,2,3,4].map(function(c){return r*5+c}));for(var c=0;c<5;c++)L.push([0,1,2,3,4].map(function(r){return r*5+c}));L.push([0,6,12,18,24]);L.push([4,8,12,16,20]);return L})();
function all(m,idx){return idx.every(function(i){return m[i]})}
function linesDone(m){return LINES.filter(function(l){return all(m,l)})}
function nLines(n){return function(m){var d=linesDone(m);if(d.length<n)return null;var s={};d.forEach(function(l){l.forEach(function(i){s[i]=1})});return Object.keys(s).map(Number)}}
function shape(idx){return function(m){return all(m,idx)?idx:null}}
var FRAME=[0,1,2,3,4,5,9,10,14,15,19,20,21,22,23,24];
var GOALS={
 line:{name:"Single Line",desc:"Any row, column, or diagonal",test:nLines(1)},
 two:{name:"Two Lines",desc:"Any 2 rows/columns/diagonals",test:nLines(2)},
 three:{name:"Three Lines",desc:"Any 3 rows/columns/diagonals",test:nLines(3)},
 corners:{name:"Four Corners",desc:"All 4 corner squares",test:shape([0,4,20,24])},
 x:{name:"The Big X",desc:"Both diagonals",test:shape([0,6,12,18,24,4,8,16,20])},
 plus:{name:"Plus Sign",desc:"Middle row + middle column",test:shape([10,11,12,13,14,2,7,17,22])},
 frame:{name:"Picture Frame",desc:"Every square around the outside edge",test:shape(FRAME)},
 blackout:{name:"Blackout",desc:"Every single square!",test:function(m){var a=[];for(var i=0;i<25;i++)a.push(i);return all(m,a)?a:null}}
};
// ---------- encoding ----------
function b64e(s){var b=new TextEncoder().encode(s),bin='';for(var i=0;i<b.length;i++)bin+=String.fromCharCode(b[i]);return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function b64d(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';var bin=atob(s),b=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);return new TextDecoder().decode(b)}
// ---------- signing: HMAC-SHA256 keyed with a build constant (tamper *evidence*, not secrecy: the key ships in the file) ----------
var SIGN_KEY='__SIGN_KEY__';
var SHA_K=(function(){var k=[],n=2;while(k.length<64){var pr=true;for(var d=2;d*d<=n;d++)if(n%d==0){pr=false;break}if(pr){var c=Math.cbrt(n);k.push(Math.floor((c-Math.floor(c))*4294967296)|0)}n++}return k})();
function sha256(m){var H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],l=m.length,bl=((l+8)>>6)+1<<6,p=new Uint8Array(bl),W=new Int32Array(64),i,o;
 p.set(m);p[l]=0x80;var bits=l*8;p[bl-4]=bits>>>24;p[bl-3]=bits>>>16&255;p[bl-2]=bits>>>8&255;p[bl-1]=bits&255;p[bl-5]=Math.floor(l/536870912)&255;
 function r(x,n){return x>>>n|x<<(32-n)}
 for(o=0;o<bl;o+=64){for(i=0;i<16;i++)W[i]=p[o+i*4]<<24|p[o+i*4+1]<<16|p[o+i*4+2]<<8|p[o+i*4+3];
  for(i=16;i<64;i++){var a=W[i-15],b=W[i-2];W[i]=W[i-16]+(r(a,7)^r(a,18)^(a>>>3))+W[i-7]+(r(b,17)^r(b,19)^(b>>>10))|0}
  var A=H[0],B=H[1],Cc=H[2],D=H[3],E=H[4],F=H[5],Gg=H[6],Hh=H[7];
  for(i=0;i<64;i++){var t1=Hh+(r(E,6)^r(E,11)^r(E,25))+(E&F^~E&Gg)+SHA_K[i]+W[i]|0,t2=(r(A,2)^r(A,13)^r(A,22))+(A&B^A&Cc^B&Cc)|0;Hh=Gg;Gg=F;F=E;E=D+t1|0;D=Cc;Cc=B;B=A;A=t1+t2|0}
  H[0]=H[0]+A|0;H[1]=H[1]+B|0;H[2]=H[2]+Cc|0;H[3]=H[3]+D|0;H[4]=H[4]+E|0;H[5]=H[5]+F|0;H[6]=H[6]+Gg|0;H[7]=H[7]+Hh|0}
 var out=new Uint8Array(32);for(i=0;i<8;i++){out[i*4]=H[i]>>>24;out[i*4+1]=H[i]>>>16&255;out[i*4+2]=H[i]>>>8&255;out[i*4+3]=H[i]&255}return out}
function hmacHex(key,msg){var te=new TextEncoder(),k=te.encode(key);if(k.length>64)k=sha256(k);var kp=new Uint8Array(64);kp.set(k);var m=te.encode(msg),ip=new Uint8Array(64+m.length),op=new Uint8Array(96);
 for(var i=0;i<64;i++){ip[i]=kp[i]^0x36;op[i]=kp[i]^0x5c}ip.set(m,64);op.set(sha256(ip),64);return Array.from(sha256(op)).map(function(b){return(b<16?'0':'')+b.toString(16)}).join('')}
function sig(msg){return hmacHex(SIGN_KEY,msg).slice(0,16)}
// organizer code -> codeKey (what the generator stores; never the plaintext) -> per-card fingerprint
function orgKey(code){return sig('ock|'+String(code).trim().toLowerCase())}
function orgHashK(id,key){return sig('oc|'+id+'|'+key).slice(0,10)}
function orgHash(id,code){return orgHashK(id,orgKey(code))}
function encodeCard(c){var o={v:1,id:c.id,e:c.event,t:c.team,g:c.goal,th:c.theme,f:c.free?1:0};if(c.ct)o.ct=c.ct;if(c.oh)o.oh=c.oh;if(c.q!=null&&c.q>=0)o.q=c.q|0;
 var idx=c.items.map(function(x){return DEFAULT_ITEMS.indexOf(x)});
 if(idx.every(function(i){return i>=0}))o.d=idx.map(function(i){return i.toString(36)}).join('.');else o.i=c.items.map(function(x,k){return idx[k]>=0?idx[k]:x});
 return b64e(JSON.stringify(o))}
function decodeCard(s){var o=JSON.parse(b64d(s));var items=o.d!=null?o.d.split('.').map(function(x){return DEFAULT_ITEMS[parseInt(x,36)]}):(o.i||[]).map(function(x){return typeof x==='number'?DEFAULT_ITEMS[x]:x});
 if(!o.id||!items||items.length<24||items.some(function(x){return typeof x!=='string'}))throw new Error('bad card');
 return {id:o.id,event:o.e||'2026 Penoyer Family Christmas Lights',team:o.t||'Team',goal:GOALS[o.g]?o.g:'line',theme:THEMES[o.th]?o.th:'sweater',free:!!o.f,items:items,ct:o.ct||0,oh:o.oh||'',q:(o.q>=0?o.q|0:-1),raw:s}}
function cardFrag(c,tok){var p=c.raw||encodeCard(c),f='c='+p+'&s='+sig('c|'+p),w=tok!=null?tok:c.wt;if(w)f+='&wt='+encodeURIComponent(w);return f}
function marksToStr(m){var n=0;for(var i=0;i<25;i++)if(m[i])n+=Math.pow(2,i);return n.toString(36)}
function strToMarks(s){var n=parseInt(s,36)||0,m=[];for(var i=0;i<25;i++){m.push(Math.floor(n/Math.pow(2,i))%2==1)}return m}
function baseUrl(){return location.href.split('#')[0]}
function cardUrl(c,base){return (base||baseUrl())+'#'+cardFrag(c)}
// ---------- trivia ----------
var QBANK=(function(){try{var k='xlb-q-2026',raw=atob('__QBANK__'),b=new Uint8Array(raw.length),i;for(i=0;i<raw.length;i++)b[i]=raw.charCodeAt(i)^k.charCodeAt(i%k.length);return JSON.parse(new TextDecoder().decode(b))}catch(e){return []}})();
var TEST_BANK=[
 {q:"TEST 1: What color is Rudolph's nose?",a:"Red",d:["Green","Blue","Gold"]},
 {q:"TEST 2: What does Santa traditionally come down?",a:"The chimney",d:["The mailbox","The garage","The escalator"]},
 {q:"TEST 3: How many Wise Men are in the phrase “We Three Kings”?",a:"3",d:["2","7","12"]},
 {q:"TEST 4: What usually goes on top of a Christmas tree?",a:"A star or an angel",d:["A toaster","A traffic cone","A bicycle"]},
 {q:"TEST 5: What do kids often leave out for Santa?",a:"Cookies and milk",d:["Hot soup","A salad","French fries"]},
 {q:"TEST 6: What pulls Santa's sleigh in the usual story?",a:"Reindeer",d:["Goldfish","Kangaroos","Seals"]}
];
var Q_SECS=15,qTimer=null,qPromptOpen=false;
function qTestMode(){return /(?:^|[?#&])qtest=1(?:&|$)/.test(location.hash)||/(?:^|[?&])qtest=1(?:&|$)/.test(location.search)}
function hashStr(s){var n=0;for(var i=0;i<s.length;i++)n=(n*33+s.charCodeAt(i))>>>0;return n}
function qidFromId(id){return QBANK.length?hashStr(String(id))%QBANK.length:0}
function assignQ(c){if(!(c.q>=0&&c.q<QBANK.length))c.q=qidFromId(c.id);return c}
function qDeckFor(c,test){var n=(test?TEST_BANK:QBANK).length,start,rest=[],i,j,t,rng;if(!n)return[];
 start=test?(((c&&c.q>=0?c.q:0)%n)+n)%n:((c&&c.q>=0&&c.q<n)?c.q|0:qidFromId(c&&c.id));
 for(i=0;i<n;i++)if(i!==start)rest.push(i);
 rng=mulberry(hashStr(((c&&c.id)||'')+'|qdeck|'+(c&&c.q||0)+'|'+(test?'t':'r')));
 for(i=rest.length-1;i>0;i--){j=Math.floor(rng()*(i+1));t=rest[i];rest[i]=rest[j];rest[j]=t}
 return [start].concat(rest)}
function qDeck(c){return qDeckFor(c||C,qTestMode())}
function qBank(){return qTestMode()?TEST_BANK:QBANK}
function getQ(c){c=c||C;var bank=qBank(),deck=qDeck(c),k=(S&&S.qAttempt)|0;if(!bank.length||!deck.length)return TEST_BANK[0];return bank[deck[k%deck.length]]}
function qOrder(c,qi){var rng=mulberry(hashStr((c.id||'')+'|qopt|'+(c.q||0)+'|'+qi)),a=[0,1,2,3];for(var i=3;i>0;i--){var j=Math.floor(rng()*(i+1)),t=a[i];a[i]=a[j];a[j]=t}return a}
function qExtras(){return qTestMode()?'&qtest=1':''}
function resignCard(){delete C.raw;try{history.replaceState(null,'',location.pathname+location.search+'#'+cardFrag(C)+qExtras())}catch(e){location.hash=cardFrag(C)+qExtras()}C.raw=encodeCard(C)}
function cellToItem(i){if(C.free){if(i===12)return -1;return i>12?i-1:i}return i}
function lastSwappable(){var ord=S.markOrder||[];for(var k=ord.length-1;k>=0;k--){var i=ord[k];if(S.marks[i]&&!(C.free&&i===12))return i}
 for(var i=24;i>=0;i--)if(S.marks[i]&&!(C.free&&i===12))return i;return -1}
function unusedItems(){var on={},pool=DEFAULT_ITEMS.slice();C.items.forEach(function(x){on[x]=1;if(DEFAULT_ITEMS.indexOf(x)<0)pool.push(x)});return pool.filter(function(x){return !on[x]})}
// ---------- rng ----------
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function rid(n){var A="ABCDEFGHJKLMNPQRSTUVWXYZ23456789",a=new Uint32Array(n),s='';(window.crypto||{}).getRandomValues?crypto.getRandomValues(a):a.forEach(function(_,i){a[i]=Math.random()*1e9});for(var i=0;i<n;i++)s+=A[a[i]%A.length];return s}
// ---------- storage ----------
function lsGet(k,d){try{var v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
// ---------- ui helpers ----------
function hideToast(){var t=$('#toast');clearTimeout(toastT);t.style.opacity=0;t.classList.add('hidden')}
var toastT;function toast(msg,ms){var t=$('#toast');t.textContent=msg;t.classList.remove('hidden');t.style.opacity=1;clearTimeout(toastT);toastT=setTimeout(function(){t.style.opacity=0;setTimeout(function(){t.classList.add('hidden')},300)},ms||1800)}
function modal(html,onclick){var m=document.createElement('div');m.className='modal';m.innerHTML='<div class="box">'+html+'</div>';document.body.appendChild(m);
 m.addEventListener('click',function(e){var a=e.target.closest('[data-act]');if(a){onclick&&onclick(a.getAttribute('data-act'),m,a)}else if(e.target===m&&m.dataset.soft){m.remove()}});return m}
function setTheme(th){document.body.setAttribute('data-theme',th);var meta=$('meta[name=theme-color]');if(meta)meta.content=getComputedStyle(document.body).getPropertyValue('--bg').trim()||'#b3121f';buildLights();buildSnow(th)}
function buildLights(){document.querySelectorAll('.lights').forEach(function(el){var th=THEMES[document.body.getAttribute('data-theme')]||THEMES.sweater;var n=Math.max(8,Math.round(innerWidth/26));var h='';for(var i=0;i<n;i++)h+='<i class="bulb" style="--c:'+th.bulbs[i%th.bulbs.length]+';--d:'+(-(i*0.37)%1.6).toFixed(2)+'s"></i>';el.innerHTML=h})}
function buildSnow(th){document.querySelectorAll('.snow').forEach(function(el){var t=THEMES[th]||THEMES.sweater,h='';if(matchMedia('(prefers-reduced-motion: reduce)').matches){el.innerHTML='';return}
 for(var i=0;i<t.nfl;i++){var dur=6+Math.random()*8;h+='<span class="flake" style="left:'+(Math.random()*100).toFixed(1)+'%;font-size:'+(8+Math.random()*14).toFixed(0)+'px;animation-duration:'+dur.toFixed(1)+'s;animation-delay:'+(-Math.random()*dur).toFixed(1)+'s;--dx:'+((Math.random()-.5)*80).toFixed(0)+'px">'+t.flakes+'</span>'}el.innerHTML=h})}
function confetti(){var em=['🎄','⭐','🎁','❄️','🔔','🎅','✨','🦌'];for(var i=0;i<36;i++){var s=document.createElement('span');s.className='confetti';s.textContent=em[i%em.length];s.style.left=(innerWidth/2)+'px';s.style.top=(innerHeight/2)+'px';
 var a=Math.random()*Math.PI*2,r=120+Math.random()*Math.max(innerWidth,innerHeight)*.5;s.style.setProperty('--dx',Math.cos(a)*r+'px');s.style.setProperty('--dy',Math.sin(a)*r+'px');document.body.appendChild(s);setTimeout(function(x){return function(){x.remove()}}(s),2300)}}
var HYPH={characters:'char-ac-ters',abominable:'abom-i-na-ble',decorated:'dec-o-rat-ed',shepherds:'shep-herds',snowflakes:'snow-flakes',ornaments:'or-na-ments',carolers:'car-ol-ers',lamppost:'lamp-post',chimney:'chim-ney',biggest:'big-gest',believe:'be-lieve',stockings:'stock-ings',minions:'min-ions',reindeer:'rein-deer',gingerbread:'ginger-bread',snowflake:'snow-flake',snowman:'snow-man',christmas:'christ-mas',projection:'pro-jec-tion',projector:'pro-jec-tor',nutcracker:'nut-cracker',lanterns:'lan-terns',reindeer:'rein-deer',inflatable:'in-flat-able',lollipops:'lolli-pops',presents:'pre-sents',admiring:'ad-mir-ing',stockings:'stock-ings',flamingo:'fla-min-go',griswold:'gris-wold',overload:'over-load',dinosaur:'dino-saur',gathering:'gath-er-ing',climbing:'climb-ing',holiday:'holi-day',broncos:'bron-cos',nativity:'nativ-ity',driveway:'drive-way',village:'vil-lage',windows:'win-dows',window:'win-dow',candles:'can-dles',walkway:'walk-way',pumpkins:'pump-kins',penguin:'pen-guin',menorah:'meno-rah',teddy:'ted-dy',spiral:'spi-ral',glowing:'glow-ing',chasing:'chas-ing',outfit:'out-fit',tractor:'trac-tor',another:'an-oth-er',luminarias:'lu-mi-nar-ias',halloween:'hal-lo-ween',decorations:'dec-o-ra-tions',decor:'de-cor',antlers:'ant-lers',outside:'out-side',polar:'po-lar',sleigh:'sleigh',ladder:'lad-der',soldier:'sol-dier',santa:'san-ta',lights:'lights',synced:'synced',people:'peo-ple',castle:'cas-tle',charlie:'char-lie',brown:'brown',music:'mu-sic',giant:'gi-ant',super:'su-per',animal:'an-i-mal',globe:'globe'};
function softHyph(text){return text.replace(/[A-Za-z]{6,}/g,function(w){var h=HYPH[w.toLowerCase()];if(h&&h.replace(/-/g,'').length===w.length){var out='',k=0;for(var i=0;i<h.length;i++){if(h[i]==='-')out+='\u00AD';else out+=w[k++]}return out}
 if(w.length<9)return w;var o='';for(var j=0;j<w.length;j++){o+=w[j];if(j>=2&&j<w.length-3&&(j-2)%3===0)o+='\u00AD'}return o})}
function splitEmoji(t){var m=/^((?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|[\u200d\ufe0f\u20e3]|\p{Emoji_Modifier}|\p{Regional_Indicator})+)\s+(.+)$/u.exec(t);return m?{e:m[1],t:m[2]}:{e:'',t:t}}
async function copyText(t){try{await navigator.clipboard.writeText(t);return true}catch(e){var ta=document.createElement('textarea');ta.value=t;ta.style.position='fixed';ta.style.opacity=0;document.body.appendChild(ta);ta.select();var ok=false;try{ok=document.execCommand('copy')}catch(_){}ta.remove();return ok}}
async function shareOrCopy(data,label){if(navigator.share){try{await navigator.share(data);return}catch(e){if(e&&e.name==='AbortError')return}}
 var ok=await copyText((data.text?data.text+(data.url?'\n':''):'')+(data.url||''));toast(ok?'📋 Copied! Paste it into a text or email.':'Could not copy, long-press the link to copy it.',2600)}
function fmtLocal(d){if(typeof BingoBoard!=='undefined'&&BingoBoard.fmtLocal)return BingoBoard.fmtLocal(d);try{return new Intl.DateTimeFormat(undefined,{weekday:'short',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZoneName:'short'}).format(d)}catch(e){return d.toString()}}
function fmtUtc(d){if(typeof BingoBoard!=='undefined'&&BingoBoard.fmtUtc)return BingoBoard.fmtUtc(d);d=d instanceof Date?d:new Date(d);function z(n){return (n<10?'0':'')+n}return d.getUTCFullYear()+'-'+z(d.getUTCMonth()+1)+'-'+z(d.getUTCDate())+' '+z(d.getUTCHours())+':'+z(d.getUTCMinutes())+':'+z(d.getUTCSeconds())+' UTC'}
function fmtShortTime(d){if(typeof BingoBoard!=='undefined'&&BingoBoard.fmtClock)return BingoBoard.fmtClock(+d,false);try{return new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(d)}catch(e){function z(n){return (n<10?'0':'')+n}return z(d.getHours())+':'+z(d.getMinutes())+':'+z(d.getSeconds())}}

// =============== CARD ===============
var C=null,S=null,verifyMode=false,lastTap={i:-1,t:0,wasMarked:false},promptOpen=false;
var remotePrimary=null,remoteTriviaUntil=0,cardSyncSub=null,lastSeenRev=0,lastSeenLocked=false;
function myDeviceId(){return (typeof BingoBoard!=='undefined'&&BingoBoard.getDeviceId)?BingoBoard.getDeviceId():'local_dev'}
function isPrimaryDevice(){return !verifyMode&&(!remotePrimary||remotePrimary===myDeviceId())}
function stopCardSync(){if(cardSyncSub){try{cardSyncSub()}catch(e){}cardSyncSub=null}}
function syncIntervalMs(){try{var p=new URLSearchParams(location.search).get('syncMs');if(p&&+p>=50)return +p}catch(e){}return (typeof BingoBoard!=='undefined'&&BingoBoard.CARD_POLL_MS)||5000}
function stateKey(){return 'xlb:card:'+C.id+(qTestMode()?':test':'')}
function zeroTs(){var t=[],i;for(i=0;i<25;i++)t.push(0);return t}
function defaultState(){var m=[];for(var i=0;i<25;i++)m.push(false);if(C.free)m[12]=true;return {marks:m,cellTs:zeroTs(),locked:null,theme:null,seenHelp:false,markOrder:[],items:null,qAttempt:0,qStart:null,qClosed:false}}
function save(){if(!verifyMode)lsSet(stateKey(),S)}
function cellItems(){var it=C.items.slice(0,C.free?24:25);if(C.free)it.splice(12,0,null);return it}
var tamper=[];
function openCard(c,verify,problems){stopCardSync();remotePrimary=null;remoteTriviaUntil=0;lastSeenRev=0;lastSeenLocked=false;C=c;verifyMode=!!verify;tamper=problems||[];
 try{if(typeof BingoBoard!=='undefined'&&BingoBoard.setActiveCard)BingoBoard.setActiveCard((verifyMode||tamper.length)?null:C,qTestMode())}catch(e){}
 if(verify){S=defaultState();S.marks=strToMarks(verify.m);if(C.free)S.marks[12]=true;S.locked=verify.ts?{ms:+verify.ts,iso:new Date(+verify.ts).toISOString(),local:fmtLocal(new Date(+verify.ts))}:null}
 else{S=lsGet(stateKey(),null)||defaultState();if(!S.marks||S.marks.length!==25)S=defaultState();if(!Array.isArray(S.cellTs)||S.cellTs.length!==25)S.cellTs=zeroTs();if(C.free)S.marks[12]=true;if(!S.markOrder)S.markOrder=[];if(!(S.qAttempt>=0))S.qAttempt=0;
  if(S.items&&S.items.length===C.items.length&&S.items.join('\0')!==C.items.join('\0')){C.items=S.items.slice();resignCard()}}
 assignQ(C);
 document.title=(qTestMode()?'TEST MODE · ':'')+C.team+' – '+C.event;
 show('card');setTheme(S.theme||C.theme);document.body.classList.toggle('test-mode',qTestMode());
 var tb=$('#testBanner');if(tb){tb.classList.toggle('hidden',!qTestMode());if(qTestMode())tb.textContent='🧪 TEST MODE — dummy question; marks stay on this test card';}
 var g=GOALS[C.goal];
 var bn=$('#cBanner');if(bn)bn.textContent=cardBanner(C);$('#cTeam').textContent=C.team;$('#cGoal').textContent='🎯 Goal: '+g.name;
 $('#verifyBanner').classList.toggle('hidden',!verifyMode);
 if(verifyMode)$('#verifyBanner').textContent='🔍 Verification view (read-only) of '+C.team+"'s card"+(S.locked?' — locked '+S.locked.local:'');
 $('#tamperBanner').classList.toggle('hidden',!tamper.length);$('#tamperBanner').textContent='';if(tamper.length)$('#tamperBanner').textContent='⚠️ MODIFIED CARD: '+tamper.join(' ')+' Not valid as an official result. Ask the organizer for the original link.';
 var gh='',its=cellItems();
 its.forEach(function(t,i){if(t===null){gh+='<div class="cell free marked" data-i="'+i+'"><div class="txt"><span class="em">⭐</span>FREE</div></div>'}else{var p=splitEmoji(t);gh+='<div class="cell" data-i="'+i+'"><div class="txt">'+(p.e?'<span class="em">'+esc(p.e)+'</span>':'')+'<span class="lbl" data-p="'+esc(p.t)+'" data-h="'+esc(softHyph(p.t))+'">'+esc(p.t)+'</span></div></div>'}});
 $('#grid').innerHTML=gh;
 render();layoutCard();if(!verifyMode){queueBoardReport();startCardSync();}
 if(!verifyMode&&!S.seenHelp&&!S.locked&&!S.qStart){S.seenHelp=true;save();setTimeout(showHelp,350)}
 if(!verifyMode&&!S.locked&&S.qStart)setTimeout(resumeTrivia,400);
}
function goalResult(){return GOALS[C.goal].test(S.marks)}
function render(){var win=goalResult(),ws={};(win||[]).forEach(function(i){ws[i]=1});
 document.querySelectorAll('#grid .cell').forEach(function(el){var i=+el.dataset.i;el.classList.toggle('marked',!!S.marks[i]);el.classList.toggle('win',!!ws[i]&&!!S.marks[i])});
 $('#card').classList.toggle('card-locked',!!S.locked);
 $('#lockBanner').classList.toggle('hidden',!S.locked);if(S.locked)$('#lockBanner').textContent='🔒 Locked in '+S.locked.local;
 $('#btnLock').classList.toggle('hidden',!(win&&!S.locked&&isPrimaryDevice())||verifyMode);
 var rb=$('#roleBanner');if(rb)rb.classList.toggle('hidden',verifyMode||!!S.locked||!remotePrimary||isPrimaryDevice());
 $('#btnCert').classList.toggle('hidden',!S.locked);
 $('#btnMenu').classList.toggle('hidden',verifyMode);
}
function onCellTap(e){var el=e.target.closest('.cell');if(!el||verifyMode)return;var i=+el.dataset.i,now=Date.now();
 if(S.locked){toast('🔒 This card is locked in. Tap 🏆 for the certificate.');return}
 if(C.free&&i===12){toast('⭐ Free space! Always marked.');lastTap={i:-1,t:0};return}
 var wasMarked=!!S.marks[i];
 if(!Array.isArray(S.cellTs)||S.cellTs.length!==25)S.cellTs=zeroTs();
 if(!wasMarked){S.marks[i]=true;S.cellTs[i]=Math.max(now,(S.cellTs[i]||0)+1);if(S.markOrder)S.markOrder.push(i);lastTap={i:i,t:now,wasMarked:false};if(navigator.vibrate)navigator.vibrate(18);commit(true);return}
 if(lastTap.i===i&&lastTap.wasMarked&&now-lastTap.t<450){S.marks[i]=false;S.cellTs[i]=Math.max(now,(S.cellTs[i]||0)+1);if(S.markOrder)S.markOrder=S.markOrder.filter(function(x){return x!==i});lastTap={i:-1,t:0};if(navigator.vibrate)navigator.vibrate([10,40,10]);toast('↩️ Square un-marked');commit(false);return}
 lastTap={i:i,t:now,wasMarked:true};
 if(now-(onCellTap.hintT||0)>4000){onCellTap.hintT=now;setTimeout(function(){if(lastTap.i===i&&lastTap.t===now)toast('Double-tap a marked square to un-mark it')},460)}
}
function boardWriteKey(){try{if(C&&C.wt&&/^[0-9a-f]{32}$/.test(C.wt))return C.wt;return ''}catch(e){return ''}}
function queueBoardReport(extra){try{if(typeof BingoBoard==='undefined'||!C||!S||verifyMode||(tamper&&tamper.length))return;var opts=Object.assign({test:qTestMode(),wk:boardWriteKey(),verify:verifyMode,tamper:tamper&&tamper.length},extra||{});if(BingoBoard.syncProgress)BingoBoard.syncProgress(C,S,opts);else BingoBoard.reportProgress(C,S,opts)}catch(e){}}
function startCardSync(){stopCardSync();if(typeof BingoBoard==='undefined'||!BingoBoard.subscribeCardState||!C||verifyMode||(tamper&&tamper.length))return;var wt=boardWriteKey();if(!wt)return;cardSyncSub=BingoBoard.subscribeCardState(C,qTestMode(),wt,applyRemoteState,{intervalMs:syncIntervalMs()})}
function applyRemoteState(st){
  if(!C||!S||verifyMode||!st)return;
  if(st.card_id&&String(st.card_id)!==String(C.id))return;
  if(st.test!==undefined&&!!st.test!==qTestMode())return;
  if(!Array.isArray(S.cellTs)||S.cellTs.length!==25)S.cellTs=zeroTs();
  var prevPrimary=isPrimaryDevice();
  if(st.primary_device_id!==undefined)remotePrimary=st.primary_device_id||null;
  remoteTriviaUntil=+st.trivia_until_ms||0;
  var cm=st.cell_marks,ct=st.cell_ts,i;
  if(st.locked){
    if(Array.isArray(cm)&&cm.length===25)S.marks=cm.map(Boolean);
    if(Array.isArray(ct)&&ct.length===25)S.cellTs=ct.map(function(x){return Math.max(0,+x||0)});
    if(C.free)S.marks[12]=true;
  }else if(Array.isArray(cm)&&cm.length===25){
    for(i=0;i<25;i++){
      var rt=(Array.isArray(ct)&&+ct[i]>0)?+ct[i]:0;
      var lt=+S.cellTs[i]||0;
      var rm=!!cm[i];
      if(C.free&&i===12){S.marks[12]=true;S.cellTs[12]=Math.max(lt,rt)}
      else if(rt>lt||(rt===lt&&rm&&!S.marks[i])){S.marks[i]=rm;S.cellTs[i]=rt}
    }
  }
  if(Array.isArray(st.items)&&st.items.length===C.items.length&&st.items.join('\0')!==C.items.join('\0')){
    C.items=st.items.slice();S.items=C.items.slice();resignCard();rebuildGrid();layoutCard();
  }
  if(st.locked&&!S.locked&&+st.lock_ms>0){
    clearQTimer();sessionQ(false);S.qStart=null;S.qClosed=false;promptOpen=false;qPromptOpen=false;
    document.querySelectorAll('.modal').forEach(function(x){x.remove()});
    var d=new Date(+st.lock_ms);
    S.locked={ms:+st.lock_ms,iso:fmtUtc(d),local:fmtLocal(d),tz:(Intl.DateTimeFormat().resolvedOptions().timeZone||'')};
    toast('🔒 Card locked in!');
  }else if(!st.locked&&S.locked&&lastSeenLocked&&+st.state_rev>lastSeenRev){
    S.locked=null;
    if(Array.isArray(cm)&&cm.length===25)S.marks=cm.map(Boolean);
    if(Array.isArray(ct)&&ct.length===25)S.cellTs=ct.map(function(x){return Math.max(0,+x||0)});
    if(C.free)S.marks[12]=true;
    toast('Card reset by organizer');
  }
  if(+st.state_rev>lastSeenRev)lastSeenRev=+st.state_rev;
  lastSeenLocked=!!st.locked;
  if(prevPrimary&&!isPrimaryDevice()&&!S.locked&&promptOpen&&!qPromptOpen){
    document.querySelectorAll('.modal').forEach(function(x){x.remove()});
    promptOpen=false;
  }
  commit.wasWin=!!goalResult();
  save();render();
}
function takeOverPrimaryPrompt(){
  if(!C||!S||S.locked||verifyMode||isPrimaryDevice())return;
  modal('<div style="font-size:40px">🔄📱</div><h2>Take over Lock In?</h2><p style="font-weight:700">Take over Lock In on this device? Use this if the primary phone’s battery died. Only one device can run trivia and lock in at a time.</p><div class="row"><button class="btn big" data-act="yes" id="btnTakeOverConfirm">🔄 Take over</button><button class="btn" data-act="no">Cancel</button></div>',
  async function(a,m){
    m.remove();
    if(a!=='yes')return;
    if(typeof BingoBoard==='undefined'||!BingoBoard.postClaimPrimary)return;
    var r=await BingoBoard.postClaimPrimary(C.event,C.id,qTestMode(),myDeviceId(),boardWriteKey());
    if(r&&r.ok){
      if(r.data)applyRemoteState(r.data);
      toast('✅ This device now handles Lock In!',2800);
    }else if(r&&r.status===409&&/trivia/i.test(String(r.error||''))){
      toast('⏳ Trivia is currently in progress on the primary device — try again in a few seconds.',3600);
    }else if(r&&r.status===409&&/locked/i.test(String(r.error||''))){
      if(cardSyncSub)cardSyncSub.refresh();
      toast('🔒 This card is already locked in.');
    }else{
      toast('⚠️ Could not take over Lock In right now. Check your connection.',3000);
    }
  });
}
function openLeaderboard(event,test){var u=(typeof BingoBoard!=='undefined'&&BingoBoard.boardUrl)?BingoBoard.boardUrl(event,!!test):('leaderboard.html?event='+encodeURIComponent(event||'')+(test?'&test=1':''));try{window.open(u,'_blank')}catch(e){location.href=u}}
function commit(added){var before=commit.wasWin;save();render();queueBoardReport();var win=!!goalResult();if(added&&win&&!before){if(isPrimaryDevice())setTimeout(lockPrompt,250);else toast('🎉 Goal reached! Primary device can tap Lock In.',3200)}commit.wasWin=win}
function lockPrompt(){if(promptOpen||S.locked||!goalResult()||!isPrimaryDevice())return;promptOpen=true;hideToast();var t=THEMES[S.theme||C.theme]||THEMES.sweater;
 modal('<div style="font-size:48px">🎅🎄🦌</div><h2>'+esc(t.bingo)+'</h2><p style="font-weight:700;font-size:17px">You completed <b>'+esc(GOALS[C.goal].name)+'</b>!<br>Lock in your card now to record your official finish time. Once locked, the card is frozen.</p><div class="row"><button class="btn big pulse" data-act="yes" style="font-size:19px">🔒 '+esc(t.yes)+'</button><button class="btn" data-act="no">🙅 '+esc(t.no)+'</button></div>',
 function(a,m){m.remove();promptOpen=false;if(a==='yes')startTrivia();else toast('OK! Tap “Lock In” whenever you are ready.',2600)})}
function clearQTimer(){if(qTimer){clearInterval(qTimer);qTimer=null}}
function qElapsed(){return S&&S.qStart?Date.now()-S.qStart:0}
function qLeft(){return Math.max(0,Q_SECS-qElapsed()/1000)}
function qSessKey(){return 'xlb:q:'+C.id+(qTestMode()?':test':'')}
function sessionQ(on){try{if(on)sessionStorage.setItem(qSessKey(),'1');else sessionStorage.removeItem(qSessKey())}catch(e){}}
function hasSessionQ(){try{return sessionStorage.getItem(qSessKey())==='1'}catch(e){return false}}
function startTrivia(){if(S.locked||!goalResult()||!isPrimaryDevice())return;S.qStart=Date.now();S.qClosed=false;save();sessionQ(true);queueBoardReport({triviaActive:true,triviaUntilMs:S.qStart+Q_SECS*1000});showTrivia()}
function resumeTrivia(){if(!S||S.locked||!S.qStart)return;var expired=qElapsed()>=Q_SECS*1000;if(S.qClosed||!hasSessionQ()||expired){failTrivia(expired?'time':'close');return}showTrivia()}
function showTrivia(){if(S.locked||!goalResult())return;hideToast();document.querySelectorAll('.modal').forEach(function(x){x.remove()});promptOpen=true;qPromptOpen=true;
 var bank=qBank(),deck=qDeck(C),k=(S.qAttempt)|0,qi=deck.length?deck[k%deck.length]:0,Q=getQ(C),order=qOrder(C,qi);
 var opts=order.map(function(src,pos){return {pos:pos,src:src,ok:src===0,text:src===0?Q.a:Q.d[src-1]}});
 var btns=opts.map(function(o){return '<button type="button" class="qopt" data-act="ans:'+o.pos+'"'+(qTestMode()?' data-ok="'+(o.ok?1:0)+'"':'')+'>'+esc(o.text)+'</button>'}).join('');
 var wrap=(deck.length&&k>=deck.length)?'<p class="qwrap">You have already seen every trivia question. Questions will repeat.</p>':'';
 var m=modal('<div class="quiz" id="quizBox"><div class="qhat">🎅 Christmas Trivia 🎄</div><div class="qtimer" id="qTimer" aria-live="polite">'+Math.ceil(qLeft())+'</div><p class="qprompt">Answer in 15 seconds to lock in your card!</p><h2 class="qtext" id="qText">'+esc(Q.q)+'</h2>'+wrap+'<div class="qopts" id="qOpts">'+btns+'</div></div>',
  function(a,m,el){if(a.indexOf('ans:')===0){var pos=+a.slice(4),o=opts[pos];if(!o)return;clearQTimer();if(o.ok){S.qStart=null;S.qClosed=false;sessionQ(false);save();m.remove();promptOpen=false;qPromptOpen=false;lockIn()}else{m.remove();promptOpen=false;qPromptOpen=false;failTrivia('wrong')}}});
 m.querySelector('.box').classList.add('quizbox');
 clearQTimer();qTimer=setInterval(function(){var left=qLeft(),el=$('#qTimer');if(el){el.textContent=Math.ceil(left);el.classList.toggle('hurry',left<=5)}if(left<=0){clearQTimer();document.querySelectorAll('.modal').forEach(function(x){x.remove()});promptOpen=false;qPromptOpen=false;failTrivia('time')}},100)}
function failTrivia(why){clearQTimer();S.qStart=null;S.qClosed=false;S.qAttempt=(S.qAttempt||0)+1;sessionQ(false);save();hideToast();document.querySelectorAll('.modal').forEach(function(x){x.remove()});promptOpen=false;qPromptOpen=false;
 var overlay=document.createElement('div');overlay.className='humbug';overlay.innerHTML='<div class="humbugcard"><div class="humbugttl">Bah Humbug!</div><div class="humbugsub">'+(why==='wrong'?'That was not the answer.':'Time is up!')+'</div></div>';document.body.appendChild(overlay);
 setTimeout(function(){overlay.remove();applySwap(why)},1600)}
function applySwap(why){var i=lastSwappable();if(i<0){toast('No square could be swapped.');commit.wasWin=false;render();return}
 var oldTxt=cellItems()[i],ii=cellToItem(i),pool=unusedItems(),neu=null;
 if(pool.length){var rng=mulberry((hashStr(C.id+'|swap|'+(S.markOrder?S.markOrder.length:0))+(Date.now()%997))>>>0);neu=pool[Math.floor(rng()*pool.length)];C.items[ii]=neu;S.items=C.items.slice();resignCard()}
 S.marks[i]=false;if(!Array.isArray(S.cellTs)||S.cellTs.length!==25)S.cellTs=zeroTs();S.cellTs[i]=Math.max(Date.now(),(S.cellTs[i]||0)+1);if(S.markOrder)S.markOrder=S.markOrder.filter(function(x){return x!==i});save();
 rebuildGrid();commit.wasWin=false;render();layoutCard();queueBoardReport({includeItems:true,triviaActive:false});
 var msg=neu?('↩️ That square changed to a new item: '+neu):'↩️ That square was unmarked, but no unused items were left to swap in.';
 toast(msg,4200)}
function rebuildGrid(){var gh='',its=cellItems();
 its.forEach(function(t,i){if(t===null){gh+='<div class="cell free marked" data-i="'+i+'"><div class="txt"><span class="em">⭐</span>FREE</div></div>'}else{var p=splitEmoji(t);gh+='<div class="cell" data-i="'+i+'"><div class="txt">'+(p.e?'<span class="em">'+esc(p.e)+'</span>':'')+'<span class="lbl" data-p="'+esc(p.t)+'" data-h="'+esc(softHyph(p.t))+'">'+esc(p.t)+'</span></div></div>'}});
 $('#grid').innerHTML=gh}
function lockIn(){if(S.locked||!goalResult()||!isPrimaryDevice())return;var ms=(typeof BingoBoard!=='undefined'&&BingoBoard.secMs)?BingoBoard.secMs(Date.now()):Math.floor(Date.now()/1000)*1000,d=new Date(ms);S.locked={ms:ms,iso:fmtUtc(d),local:fmtLocal(d),tz:(Intl.DateTimeFormat().resolvedOptions().timeZone||'')};save();render();queueBoardReport({includeItems:true,triviaActive:false});confetti();setTimeout(function(){showCert(true)},900)}

var CHEERS={
 sweater:[
  "The stitches are screaming and {team} just yelled BINGO for {goal} at {time}!",
  "Somebody's sweater just got a whole lot uglier, in the best way. {team} locked in {goal} at {time}!",
  "Fair Isle? Fair enough. {team} knitted together a {goal} bingo at {time}!",
  "Itchy wool, blinking reindeer, zero shame: {team} hit {goal} at {time}!",
  "Hold on to your tinsel, {team} really did bingo {goal} at {time}!"
 ],
 rudolph:[
  "Abominables can bounce, and {team} can Bingo! They locked in {goal} at {time}!",
  "They used to laugh and call them names. Now {team} is calling BINGO: {goal} at {time}!",
  "Fog rolled in, nose lit up, card locked down: {team} hit {goal} at {time}!",
  "{team} didn't need a map. That shiny schnoz led them straight to {goal} at {time}!",
  "Even the Island of Misfit Toys is cheering: {team} claimed {goal} at {time}!"
 ],
 vacation:[
  "Real nice, Clark. Real nice. {team} just locked in {goal} at {time}!",
  "Forget the Jelly of the Month Club. {team} got the gift that keeps on giving: {goal} at {time}!",
  "25,000 imported Italian twinkle lights and {team} still found every square. {goal} at {time}!",
  "Hallelujah! Holy... bingo! {team} got {goal} at {time}!",
  "Squirrel in the tree, bingo on the card: {team} hit {goal} at {time}!"
 ],
 wonderland:[
  "The snow is falling, the squares are filling, and {team} drifted into {goal} at {time}!",
  "Bundle up: {team} just made a blizzard of a {goal} bingo at {time}!",
  "Later on we'll conspire... actually, {team} already conspired their way to {goal} at {time}!",
  "No two snowflakes are alike, but this {goal} bingo by {team} at {time} is one of a kind!",
  "Frosty would melt with envy: {team} hit {goal} at {time}!"
 ],
 candy:[
  "Minty, stripey, and slightly sticky with joy: {team} swirled into {goal} at {time}!",
  "{team} took a walk down Candy Cane Lane and skipped right into {goal} at {time}!",
  "Sugar rush incoming: {team} unwrapped {goal} at {time}!",
  "Lick it, twirl it, lock it in: {team} claimed {goal} at {time}!",
  "Peppermint twist, bingo bliss: {team} hit {goal} at {time}!"
 ],
 meanone:[
  "They stole Christmas, then ran away with a bingo! {team} locked in {goal} at {time}!",
  "They may be as charming as an eel, but {team} can bingo! {goal} at {time}!",
  "Their heart just grew three sizes: {team} claimed {goal} at {time}!",
  "Roast beast for everyone! {team} hit {goal} at {time}!",
  "Mean on the outside, festive on the card: {team} hit {goal} at {time}!"
 ]
};

function familyEvent(raw){var s=String(raw||'').trim()||'2026 Penoyer Family';s=s.replace(/\s*Christmas Lights\s*$/i,'').trim()||'2026 Penoyer Family';
 var suffix=' Christmas Lights',max=(typeof BingoBoard!=='undefined'&&BingoBoard.EVENT_MAX)||120,nameMax=Math.max(1,max-suffix.length);
 if(typeof BingoBoard!=='undefined'&&BingoBoard.truncateTo)s=BingoBoard.truncateTo(s,nameMax);
 return s+suffix}
function familyInput(event){return String(event||'').trim().replace(/\s*Christmas Lights\s*$/i,'').trim()||'2026 Penoyer Family'}
function cardBanner(c){var s=String((c&&c.event)||'2026 Penoyer Family Christmas Lights').trim();if(!/christmas lights/i.test(s))s+=' Christmas Lights';return '🎄 '+s+' 🎄'}
function cheerTime(locked){if(!locked)return '';var d=locked.ms!=null?new Date(+locked.ms):locked.iso?new Date(locked.iso):null;return (d&&!isNaN(+d))?fmtShortTime(d):''}
function cheerFill(tmpl,c,locked){return tmpl.replace(/\{team\}/g,(c&&c.team)||'This team').replace(/\{goal\}/g,(GOALS[c&&c.goal]||GOALS.line).name).replace(/\{time\}/g,cheerTime(locked))}
function cheerIndex(c,locked){var th=(c&&(S&&S.theme||c.theme))||'sweater',pool=CHEERS[th]||CHEERS.sweater;return hashStr(((c&&c.id)||'')+'|'+(locked&&locked.ms||0)+'|cheer')%pool.length}
function cheerLine(c,locked){c=c||C;locked=locked||(S&&S.locked);var th=(S&&S.theme)||(c&&c.theme)||'sweater',pool=CHEERS[th]||CHEERS.sweater;return cheerFill(pool[cheerIndex(c,locked)],c,locked)}
function claimFooter(){return 'Send this certificate to the group chat to claim it.\nThe official result is the lock-in time on this certificate.\nIf two teams tie, the first certificate image posted in the group chat wins.'}

function shareText(c,locked,test){return (test?'🧪 TEST 🎄 ':'🎄 ')+cheerLine(c,locked)}
function certText(){return shareText(C,S&&S.locked,qTestMode())}
/* Verification links are view-only, so they never carry the card's write token (&wt=). Only the play link from the generator does. */
function verifyUrl(){var w=marksToStr(S.marks)+'.'+S.locked.ms,p=C.raw||encodeCard(C);return baseUrl()+'#'+cardFrag(C,'')+'&w='+w+'&ws='+sig('w|'+p+'|'+w)}
function showCert(fresh){if(!S.locked)return;hideToast();document.querySelectorAll('.modal').forEach(function(x){x.remove()});var mini='';for(var i=0;i<25;i++)mini+='<i class="'+(S.marks[i]?'m':'')+'"></i>';
 var np=(fresh&&!verifyMode)?'<div class="northpole"><div class="npt">📲 Send it to the group chat</div><div>To claim this bingo, send the certificate now. Official result = the lock-in time. A tie goes to the first certificate image posted in the group chat.</div><button class="btn big pulse" data-act="send" id="btnNorthPole">📲 Send certificate to group chat</button></div>':'';
 var tw=tamper.length?'<div class="tamperwarn">⚠️ MODIFIED CARD: not valid as an official result</div>':'';
 var testb=qTestMode()?'<div class="testbadge">🧪 TEST MODE — not an official finish</div>':'';
 var m=modal(np+tw+testb+'<div class="cert"><div class="seal">🎄</div><div class="ttl">Bingo Claimed!</div><div class="big" style="margin-top:4px">Pending North Pole review</div><div class="sm" style="margin-top:6px">This certifies that</div><div class="tm">'+esc(C.team)+'</div><div class="sm">completed</div><div class="big">🎯 '+esc(GOALS[C.goal].name)+'</div><div class="sm">and locked in at</div><div class="big">'+esc(S.locked.local)+'</div><div class="sm">'+esc(S.locked.iso)+'</div><p class="sm claim">Send this certificate to the group chat to claim it. The official result is the lock-in time above. If two teams tie, the first certificate image posted in the group chat wins.</p><div class="mini">'+mini+'</div><div class="sm">'+esc(C.event)+' · Card ID <b>'+esc(C.id)+'</b></div><div class="festoon">🎅🦌🎄⭐🎁⛄</div></div>'+
 '<div class="row">'+(verifyMode?'':'<button class="btn big" data-act="copyimg" id="btnCopyImg">📋 Copy Image</button>')+'<button class="btn" data-act="close">Close</button></div>',
 function(a,m){if(a==='close')m.remove();else if(a==='send')sendCertToGroup();else if(a==='copyimg')copyCertImage()});
 if(np)m.querySelector('.box').classList.add('fresh');
 m.dataset.soft=1}
function isIOS(){var u=navigator.userAgent||'';return /iPad|iPhone|iPod/.test(u)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
function smsHref(body){return (isIOS()?'sms:?&body=':'sms:?body=')+encodeURIComponent(body)}
function openUrl(u){window.__lastOpenedUrl=u;location.href=u}
function certFileName(){return 'bingo-claim-'+C.id+'.png'}
function sendCertToGroup(){var body=certText();certCanvas().toBlob(async function(blob){var f=new File([blob],certFileName(),{type:'image/png'});
 if(navigator.share){var data={title:'Bingo claimed — send to the group chat',text:body};try{if(navigator.canShare&&navigator.canShare({files:[f]}))data.files=[f]}catch(e){}
  try{await navigator.share(data);return}catch(e){if(e&&e.name==='AbortError')return}}
 openUrl(smsHref(body));toast('Opened a text message with the announcement. Use Copy Image if you also want to paste the certificate.',3200)},'image/png')}
async function copyCertImage(){certCanvas().toBlob(async function(blob){var copied=false;
 try{if(navigator.clipboard&&window.ClipboardItem){await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);copied=true}}catch(e){copied=false}
 if(copied){toast('📋 Certificate image copied');return}
 var f=new File([blob],certFileName(),{type:'image/png'});
 if(navigator.canShare){try{if(navigator.canShare({files:[f]})){await navigator.share({files:[f],title:'Bingo certificate'});toast('Opened the share sheet — save or send the image from there.',2800);return}}catch(e){if(e&&e.name==='AbortError')return}}
 showImagePreview(blob);toast('Long-press the image to save it.',2800)},'image/png')}
function showImagePreview(blob){document.querySelectorAll('.imgpreview').forEach(function(x){x.remove()});var u=URL.createObjectURL(blob),d=document.createElement('div');d.className='imgpreview';d.innerHTML='<img alt="Bingo certificate"><p>Long-press the image to save it.</p><button type="button" class="btn big" data-act="close">Close</button>';d.querySelector('img').src=u;d.addEventListener('click',function(e){if(e.target===d||e.target.getAttribute('data-act')==='close'){d.remove();URL.revokeObjectURL(u)}});document.body.appendChild(d)}
function certCanvas(){var t=(THEMES[S.theme||C.theme]||THEMES.sweater).cert,W=1080,H=1440,cv=document.createElement('canvas');cv.width=W;cv.height=H;var x=cv.getContext('2d');
 x.fillStyle=t.bg;x.fillRect(0,0,W,H);
 var bul=(THEMES[S.theme||C.theme]||THEMES.sweater).bulbs;var k=0;
 function bulb(px,py){x.save();x.shadowColor=bul[k%bul.length];x.shadowBlur=22;x.fillStyle=bul[k%bul.length];x.beginPath();x.ellipse(px,py,13,18,0,0,7);x.fill();x.restore();k++}
 for(var px=40;px<W;px+=60){bulb(px,30);bulb(px,H-30)}for(var py=90;py<H-60;py+=60){bulb(30,py);bulb(W-30,py)}
 function rr(X,Y,w,h,r){x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+w,Y,X+w,Y+h,r);x.arcTo(X+w,Y+h,X,Y+h,r);x.arcTo(X,Y+h,X,Y,r);x.arcTo(X,Y,X+w,Y,r);x.closePath()}
 rr(70,70,W-140,H-140,40);x.fillStyle=t.paper;x.fill();x.lineWidth=14;x.strokeStyle=t.acc;x.stroke();rr(92,92,W-184,H-184,30);x.lineWidth=6;x.strokeStyle=t.acc2;x.stroke();
 x.textAlign='center';x.textBaseline='middle';var F='"Trebuchet MS","Segoe UI",system-ui,sans-serif';
 function txt(s,y,size,col,bold,maxW){x.font=(bold?'900 ':'600 ')+size+'px '+F;var sz=size;while(x.measureText(s).width>(maxW||W-240)&&sz>16){sz-=2;x.font=(bold?'900 ':'600 ')+sz+'px '+F}x.fillStyle=col;x.fillText(s,W/2,y);return sz}
 function wrapTxt(s,y,size,col,bold,maxW,lh){x.font=(bold?'900 ':'600 ')+size+'px '+F;x.fillStyle=col;var words=s.split(' '),line='',yy=y;for(var i=0;i<words.length;i++){var test=line?line+' '+words[i]:words[i];if(x.measureText(test).width>(maxW||W-260)&&line){x.fillText(line,W/2,yy);yy+=lh;line=words[i]}else line=test}if(line){x.fillText(line,W/2,yy);yy+=lh}return yy}
 if(qTestMode())txt('🧪 TEST MODE — not an official finish',136,28,'#c8102e',true);
 txt('🎄',188,90,t.ink,true);txt('BINGO CLAIMED!',292,58,t.acc,true);txt('Pending North Pole review',348,32,t.acc,true);
 txt('This certifies that',400,30,t.ink,false);txt(C.team,462,78,t.ink,true);
 txt('completed',524,30,t.ink,false);txt('🎯 '+GOALS[C.goal].name,576,50,t.acc,true);
 txt('and locked in at',626,30,t.ink,false);txt(S.locked.local,676,40,t.ink,true);txt(S.locked.iso,716,26,t.ink,false);
 var after=wrapTxt('Send this certificate to the group chat to claim it. The official result is the lock-in time above. If two teams tie, the first certificate image posted in the group chat wins.',760,26,t.ink,true,W-280,32);
 var cs=60,gx=W/2-cs*2.5-8,gy=Math.min(after+18,880);
 for(var i=0;i<25;i++){var r=Math.floor(i/5),c=i%5;rr(gx+c*(cs+4),gy+r*(cs+4),cs,cs,10);x.fillStyle=S.marks[i]?t.acc:'#ffffff';x.fill();x.lineWidth=3;x.strokeStyle=t.acc2;x.stroke();if(S.marks[i]){x.font='32px '+F;x.fillStyle='#fff';x.fillText('★',gx+c*(cs+4)+cs/2,gy+r*(cs+4)+cs/2+2)}}
 var foot=gy+5*(cs+4)+28;txt('🎅 🦌 🎄 ⭐ 🎁 ⛄',foot,40,t.ink,false);txt(C.event,foot+44,32,t.ink,true);txt('Card ID: '+C.id+'   ·   '+S.marks.filter(Boolean).length+'/25 squares',foot+82,26,t.ink,false);
 return cv}
function showHelp(){var t=THEMES[S.theme||C.theme];modal('<div style="font-size:40px">🚗🎄✨</div><h2>How to Play</h2><div style="text-align:left;font-weight:600;font-size:16px;line-height:1.45"><p>👆 <b>Tap</b> a square when your car spots it.</p><p>👆👆 <b>Double-tap</b> a marked square to un-mark a mistake.</p><p>🎯 Goal: <b>'+esc(GOALS[C.goal].name)+'</b> ('+esc(GOALS[C.goal].desc)+').</p><p>🔒 When you hit the goal, <b>lock in</b> and answer a short Christmas trivia question (15 seconds — no looking it up!). Get it right and your finish time is recorded to the second. A wrong answer or a timeout swaps your most recent square for a new item, and the next lock-in gets a new question.</p><p>💾 Your marks save automatically, so it is OK if the app closes. Just reopen the same link.</p></div><div class="row"><button class="btn big" data-act="ok">Let’s go! 🎅</button></div>',function(a,m){m.remove()}).dataset.soft=1}
function showMenu(){var th='';THEME_KEYS.forEach(function(k){var cc=THEMES[k].cert;th+='<button data-act="th:'+k+'" class="'+((S.theme||C.theme)===k?'sel':'')+'" style="background:'+cc.bg+';color:'+(k==='wonderland'?'#0d3b66':'#fff')+'">'+THEMES[k].name+'</button>'});
 modal('<h2>🎨 Pick a Theme</h2><div class="themes">'+th+'</div><div class="row"><button class="btn" data-act="help">❓ How to play</button>'+(S.locked?(C.oh?'<button class="btn" data-act="orgreset">🔑 Organizer reset</button>':''):'<button class="btn" data-act="reset">🧹 Reset card</button>')+'<button class="btn big" data-act="close">Done</button></div><p class="hint" style="margin-top:10px">Card ID '+esc(C.id)+' · '+esc(C.team)+(S.locked?'<br>🔒 Locked cards can only be reset by the organizer'+(C.oh?' with the organizer code.':' (no organizer code was set for this card).'):'')+'</p>',
 function(a,m){if(a.indexOf('th:')===0){S.theme=a.slice(3);save();setTheme(S.theme);m.querySelectorAll('.themes button').forEach(function(b){b.classList.toggle('sel',b.dataset.act===a)})}
  else if(a==='help'){m.remove();showHelp()}else if(a==='close')m.remove();
  else if(a==='reset'){if(S.locked)return;if(confirm('Clear all marks on this card?')){resetCard();m.remove();toast('Card cleared')}}
  else if(a==='orgreset'){m.remove();orgResetPrompt()}}).dataset.soft=1}
function resetCard(){var th2=S.theme,now=Date.now(),i;S=defaultState();for(i=0;i<25;i++)S.cellTs[i]=now;S.theme=th2;S.seenHelp=true;save();commit.wasWin=false;render();queueBoardReport()}
function orgResetPrompt(){if(!S.locked||!C.oh)return;var m=modal('<h2 style="font-size:28px">🔑 Organizer Reset</h2><p style="font-weight:700">This card is locked in at <b>'+esc(S.locked.local)+'</b>. Resetting erases the finish time. Enter the organizer code:</p><input id="orgCode" type="password" autocomplete="off" style="width:100%;padding:10px;font-size:18px;border-radius:10px;border:2px solid #999"><div id="orgErr" class="hint" style="color:#c00;min-height:1.2em"></div><div class="row"><button class="btn big" data-act="go">Reset card</button><button class="btn" data-act="cancel">Cancel</button></div>',
 function(a,m){if(a==='cancel')return m.remove();if(a==='go'){var v=$('#orgCode',m).value;if(v&&orgHash(C.id,v)===C.oh){var key=orgKey(v);if(typeof BingoBoard!=='undefined'&&BingoBoard.postResetCard){BingoBoard.postResetCard({id:C.id,event:C.event,test:qTestMode()},key,null).catch(function(){})}resetCard();m.remove();toast('Card reset by organizer')}else{$('#orgErr',m).textContent='❌ Wrong organizer code'}}})}
function layoutCard(){if(!C)return;var card=$('#card'),land=innerWidth>innerHeight*1.15;card.classList.toggle('land',land);
 var wrap=$('#boardwrap'),w=wrap.clientWidth,h=wrap.clientHeight;
 // board may stretch a bit (cells become rectangles) to use the screen better
 var bw,bh;if(land){bh=h;bw=Math.floor(Math.min(w,h*1.95))}else{bw=Math.floor(Math.min(w,h*1.25));bh=Math.floor(Math.min(h,bw*1.6));if(bh<bw*0.95)bw=Math.floor(bh/0.95)}
 var b=$('#board');b.style.width=bw+'px';b.style.height=bh+'px';
 var short=land&&innerHeight<460,lh=short?Math.max(14,bh*.07):Math.max(20,Math.min(bh*.09,bw*.11));card.classList.toggle('short',short);
 var ban=$('#cBanner');if(ban){var banFs=short?11:Math.max(11,Math.min(15,Math.round(bw*.042)));ban.style.fontSize=banFs+'px'}
 $('#board .letters').style.height=lh+'px';
 document.querySelectorAll('#board .letters span').forEach(function(s){s.style.fontSize=Math.floor(lh*.8)+'px'});
 var cells=document.querySelectorAll('#grid .cell');if(!cells.length)return;var cs=Math.min(cells[0].clientWidth,cells[0].clientHeight),csMax=Math.max(cells[0].clientWidth,cells[0].clientHeight);$('#grid').style.setProperty('--cs',cs+'px');
 cells.forEach(function(el){fitText(el,cs,csMax)})}
var FONT_FLOOR=11;
function fitText(el,cs,csMax){var t=el.firstChild,em=t.querySelector('.em'),lbl=t.querySelector('.lbl');el.classList.remove('tight');
 function avail(){var cst=getComputedStyle(el);return [el.clientWidth-parseFloat(cst.paddingLeft)-parseFloat(cst.paddingRight),el.clientHeight-parseFloat(cst.paddingTop)-parseFloat(cst.paddingBottom)]}
 function best(mode){if(lbl)lbl.textContent=mode.sh?lbl.dataset.h:lbl.dataset.p;t.style.hyphens=t.style.webkitHyphens=mode.hy?'auto':'manual';t.style.overflowWrap='normal';if(em)em.style.display=mode.inl?'inline':'';el.classList.toggle('tight',!!mode.tight);
  var ah=avail()[1],lo=4,hi=Math.max(9,Math.min(cs*.3,csMax*.22));
  for(var k=0;k<10;k++){var mid=(lo+hi)/2;t.style.fontSize=mid+'px';if(t.scrollHeight<=Math.ceil(ah)&&t.scrollWidth<=t.clientWidth)lo=mid;else hi=mid}return Math.floor(lo*10)/10}
 // prefer whole words; only allow soft-hyphen word breaks when whole words would get small
 var good=Math.max(FONT_FLOOR+2,cs*.17),modes=[{},{inl:1},{inl:1,tight:1},{sh:1},{sh:1,inl:1},{sh:1,inl:1,tight:1}],bestF=0,bestM=modes[0];
 for(var i=0;i<modes.length;i++){if(i===3&&bestF>=good)break;var f=best(modes[i]);if(f>bestF*(modes[i].sh&&!bestM.sh?1.12:1.04)){bestF=f;bestM=modes[i]}if(i===0&&f>=good)break}
 best(bestM);var fs=Math.max(bestF,FONT_FLOOR);t.style.fontSize=fs+'px';el.dataset.fs=fs;el.dataset.fit=bestF>=FONT_FLOOR?'1':'0';
 if(t.scrollWidth>t.clientWidth+1)t.style.overflowWrap='anywhere'}
// =============== GENERATOR ===============
function defaultBase(){try{if(typeof location!=='undefined'&&/^https?:/.test(location.protocol)){return location.href.split('#')[0].split('?')[0]}}catch(e){}return 'https://jtpenoyer.github.io/christmas-lights-bingo/'}
var G,DEFAULT_BASE=defaultBase();
function genDefaults(){return {event:'2026 Penoyer Family Christmas Lights',teams:'The Penoyers\nTeam Sleigh Bells\nTeam Jingle Jammers',goal:'line',theme:'sweater',free:true,items:DEFAULT_ITEMS.join('\n'),base:'',code:'',cards:[]}}
/* Generator password lives only in this variable for the page's lifetime. It is never written to sessionStorage/localStorage; a reload asks again. */
var ADMIN_PW='';
function adminPw(){return ADMIN_PW}
function setAdminPw(pw){ADMIN_PW=pw?String(pw):''}
try{sessionStorage.removeItem('xlb:genPw')}catch(e){} /* clear any copy left by an older build */
function generatorUnlocked(){return !!adminPw()}
function showGenerator(){if(!generatorUnlocked()){show('genGate');var inp=$('#gPw');if(inp){inp.value='';setTimeout(function(){try{inp.focus()}catch(e){}},50)}return false}show('gen');return true}
function openGen(){if(!showGenerator())return;G=Object.assign(genDefaults(),lsGet('xlb:gen',{}));setTheme(G.theme==='random'?'vacation':G.theme);
 var gs='',ts='<option value="random">🎲 Different theme per card</option>';Object.keys(GOALS).forEach(function(k){gs+='<option value="'+k+'">'+GOALS[k].name+' — '+GOALS[k].desc+'</option>'});THEME_KEYS.forEach(function(k){ts+='<option value="'+k+'">'+THEMES[k].name+'</option>'});
 $('#gGoal').innerHTML=gs;$('#gTheme').innerHTML=ts;
 if(/^Christmas Lights Bingo( \d{4})?$/.test(G.event||''))G.event=genDefaults().event;$('#gEvent').value=familyInput(G.event);$('#gTeams').value=G.teams;$('#gGoal').value=G.goal;$('#gTheme').value=G.theme;$('#gFree').checked=G.free;$('#gItems').value=G.items;if(!G.base)G.base=DEFAULT_BASE;$('#gBase').value=G.base;if(G.code){G.codeKey=orgKey(G.code);delete G.code;lsSet('xlb:gen',G)}$('#gCode').value='';codeUI();
 $('#fileWarn').classList.toggle('hidden',location.protocol!=='file:');
 var ev=$('#gEvent');if(ev)ev.setAttribute('maxlength',String((typeof BingoBoard!=='undefined'&&BingoBoard.EVENT_INPUT_MAX)||60));var hint=$('#gTeamHint');if(hint)hint.textContent='Each name can be up to '+(((typeof BingoBoard!=='undefined'&&BingoBoard.TEAM_MAX)||40))+' characters so it fits on the card and the leaderboard.';itemCount();checkTeams();renderCards()}
function readGen(){G.event=familyEvent($('#gEvent').value);G.teams=$('#gTeams').value;G.goal=$('#gGoal').value;G.theme=$('#gTheme').value;G.free=$('#gFree').checked;G.items=$('#gItems').value;G.base=$('#gBase').value.trim().split('#')[0];var cv=$('#gCode').value.trim();if(cv){G.codeKey=orgKey(cv);$('#gCode').value=''}delete G.code;codeUI();lsSet('xlb:gen',G)}
function codeUI(){var set=!!(G&&G.codeKey);$('#gCodeState').textContent=set?'✅ Code is set (stored only as a scrambled fingerprint). Type a new code to change it.':'No code set: locked cards can never be reset.';$('#gCode').placeholder=set?'•••• code set ••••':'e.g. rudolph42';$('#gCodeClear').classList.toggle('hidden',!set)}
function itemList(){var seen={},out=[];$('#gItems').value.split('\n').forEach(function(l){l=l.trim();if(l&&!seen[l.toLowerCase()]){seen[l.toLowerCase()]=1;out.push(l)}});return out}
var QR_SAFE_VERSION=22;// beyond this a phone-screen QR gets hard to scan
function qrInfo(u){try{var q=QR.encode(u,u.length>900?0:1);return {ok:q.version<=QR_SAFE_VERSION,version:q.version,len:u.length}}catch(e){return {ok:false,version:0,len:u.length,tooLong:true}}}
function itemCount(){checkTeams();var items=itemList(),n=items.length,need=$('#gFree').checked?24:25;$('#gCount').textContent=n+' unique items'+(n<need?' — need at least '+need+'!':n<need+8?' (add more for more variety between cards)':' ✔');$('#gCount').style.color=n<need?'#c00':'';
 var w=[],longOnes=items.filter(function(x){return splitEmoji(x).t.length>26});if(longOnes.length)w.push('✂️ '+longOnes.length+' item(s) are long and will be tiny on phones: '+longOnes.slice(0,3).map(function(x){return '“'+x+'”'}).join(', ')+'. Try 26 characters or fewer.');
 if(n>=need){var cost=function(x){return DEFAULT_ITEMS.indexOf(x)>=0?2:new TextEncoder().encode(x).length+3},worst=items.slice().sort(function(x,y){return cost(y)-cost(x)}).slice(0,need);
  var u=cardUrl({id:'XXXXX',event:$('#gEvent').value.trim(),team:((typeof BingoBoard!=='undefined'&&BingoBoard.truncateTo)?BingoBoard.truncateTo('W'.repeat(((typeof BingoBoard!=='undefined'&&BingoBoard.TEAM_MAX)||40)),((typeof BingoBoard!=='undefined'&&BingoBoard.TEAM_MAX)||40)):'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW'),goal:'line',theme:'sweater',free:true,items:worst,ct:Date.now(),oh:($('#gCode').value.trim()||G.codeKey)?'xxxxxxxxxx':''},$('#gBase').value.trim().split('#')[0]||DEFAULT_BASE),qi=qrInfo(u);
  if(!qi.ok)w.push('🔳 Custom items make card links up to ~'+qi.len+' characters. '+(qi.tooLong?'That is too long for a QR code.':'QR codes will be very dense and may not scan.')+' Share/Copy links still work. To fix, use shorter items or more of the built-in ones (those are stored as tiny numbers).')}
 $('#gItemWarn').classList.toggle('hidden',!w.length);$('#gItemWarn').innerHTML=w.map(esc).join('<br>')}
function teamLines(raw){return String(raw==null?($('#gTeams')?$('#gTeams').value:''):raw).split('\n').map(function(x){return x.trim()}).filter(Boolean)}
function longTeamNames(lines){var max=(typeof BingoBoard!=='undefined'&&BingoBoard.TEAM_MAX)||40;return (lines||teamLines()).filter(function(n){return ((typeof BingoBoard!=='undefined'&&BingoBoard.codePointCount)?BingoBoard.codePointCount(n):n.length)>max})}
function checkTeams(){
  var lines=teamLines(),long=longTeamNames(lines),box=$('#gTeamWarn'),block=long.length>0,max=(typeof BingoBoard!=='undefined'&&BingoBoard.TEAM_MAX)||40;
  if(box){box.classList.toggle('hidden',!block);
    if(block){box.innerHTML='⚠️ '+long.length+' team name(s) over '+max+' characters: '+long.map(function(n){var nlen=(typeof BingoBoard!=='undefined'&&BingoBoard.codePointCount)?BingoBoard.codePointCount(n):n.length;return '“'+esc(n)+'” ('+nlen+')'}).join(', ')+'. Shorten them so they fit on the card.<div><button type="button" class="btn" id="gTeamTrim" style="margin-top:8px">✂️ Trim to '+max+'</button></div>'}}
  if($('#gGen'))$('#gGen').disabled=block;
  if($('#gPreview'))$('#gPreview').disabled=block;
  return !block}
function trimTeams(){
  var max=(typeof BingoBoard!=='undefined'&&BingoBoard.TEAM_MAX)||40;
  var cut=(typeof BingoBoard!=='undefined'&&BingoBoard.truncateTo)?function(t){return BingoBoard.truncateTo(t,max)}:function(t){return t.slice(0,max)};
  $('#gTeams').value=$('#gTeams').value.split('\n').map(function(line){if(!line.trim())return line;var lead=line.match(/^\s*/)[0];return lead+cut(line.trim())}).join('\n');
  checkTeams();if(typeof readGen==='function')readGen()}
function confirmErase(n,eventName){return new Promise(function(resolve){
  var ev=eventName||'this event';
  var m=modal('<h2 style="font-size:28px">Replace existing cards?</h2><p id="gEraseMsg" style="font-weight:700">This will erase '+n+' existing cards and leaderboard progress for '+esc(ev)+'. Continue?</p><div class="row"><button class="btn big" data-act="yes" id="gEraseYes">Continue</button><button class="btn" data-act="no">Cancel</button></div>',
    function(a,m){m.remove();resolve(a==='yes')});
})}
function genCountError(){var msg='Could not check the leaderboard for existing cards for this event, so no cards were generated and nothing was erased. Check your connection and tap Generate again.';toast('⚠️ Could not check for existing cards. Nothing was generated.',3600);var el=$('#gGenErr');if(el){el.classList.remove('hidden');el.textContent='⚠️ '+msg}}
function emptyMarks(free){var m=[],i;for(i=0;i<25;i++)m.push(false);if(free)m[12]=true;return m}
function sha256HexStr(t){var b=sha256(new TextEncoder().encode(String(t||''))),i,s='';for(i=0;i<b.length;i++)s+=(b[i]<16?'0':'')+b[i].toString(16);return s}
async function generate(){readGen();var gErr=$('#gGenErr');if(gErr){gErr.classList.add('hidden');gErr.textContent=''}var items=itemList(),need=G.free?24:25;if(items.length<need){alert('Please enter at least '+need+' unique items (you have '+items.length+').');return}
 if(!checkTeams()){toast('Shorten the team names that are over '+(((typeof BingoBoard!=='undefined'&&BingoBoard.TEAM_MAX)||40))+' characters, or tap Trim.',3200);return}
 var teams=G.teams.split('\n').map(function(s){return s.trim()}).filter(Boolean);if(!teams.length){alert('Add at least one team / vehicle name.');return}
 if(typeof BingoBoard!=='undefined'&&BingoBoard.activeProvider()==='supabase'&&!adminPw()){toast('Enter the generator password first.');showGenerator();return}
 if(typeof BingoBoard!=='undefined'&&BingoBoard.eventCardCount){
   /* Fail closed: if we cannot read how many cards this event already has,
      do not register (registering wipes the event) and do not skip the confirm. */
   var counted=null;
   try{counted=await BingoBoard.eventCardCount(G.event,adminPw())}catch(e){counted=null}
   if(counted&&(counted.status===401||counted.status===403)){toast('Generator password was rejected.');setAdminPw('');showGenerator();return}
   var n=counted&&counted.ok?Number(counted.data):NaN;
   if(!counted||!counted.ok||!isFinite(n)||n<0){genCountError();return}
   if(n>0){var go=await confirmErase(n,G.event);if(!go)return}
 }
 var sigs={},cards=[];var nq=QBANK.length,qix=[];for(var i=0;i<Math.max(nq,1);i++)qix.push(i);for(var i=qix.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),tmp=qix[i];qix[i]=qix[j];qix[j]=tmp}
 var qWarn=teams.length>nq;
 var mint=(typeof BingoBoard!=='undefined'&&BingoBoard.mintWriteToken)?BingoBoard.mintWriteToken:function(){return rid(16).toLowerCase()+rid(16).toLowerCase()};
 teams.forEach(function(team,ti){var c,tries=0;do{var rng=mulberry((Math.random()*4294967296)>>>0),a=items.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(rng()*(i+1)),tmp=a[i];a[i]=a[j];a[j]=tmp}
   var pick=a.slice(0,need),sig=pick.join('|');tries++}while(sigs[sig]&&tries<100);sigs[sig]=1;
   var cid=rid(5),marks=emptyMarks(G.free),needed=(typeof BingoBoard!=='undefined'&&BingoBoard.squaresNeeded)?BingoBoard.squaresNeeded(G.goal,marks):(G.free?24:25),marked=(typeof BingoBoard!=='undefined'&&BingoBoard.markedCount)?BingoBoard.markedCount(marks):(G.free?1:0);
   cards.push({id:cid,event:G.event,team:team,goal:G.goal,theme:G.theme==='random'?THEME_KEYS[ti%THEME_KEYS.length]:G.theme,free:G.free,items:pick,ct:Date.now(),oh:G.codeKey?orgHashK(cid,G.codeKey):'',q:nq?qix[ti%nq]:0,wt:mint(),wtTest:mint(),needed:needed,marked:marked})});
 if(typeof BingoBoard!=='undefined'&&BingoBoard.postRegister){
   var payload={event:G.event,orgKeyHash:G.codeKey?sha256HexStr(G.codeKey):null,cards:cards.map(function(c){return {id:c.id,team:c.team,goal:c.goal,theme:c.theme,needed:c.needed,marked:c.marked,free:!!c.free,items:c.items.slice(),wt:c.wt,wtTest:c.wtTest}})};
   var reg=await BingoBoard.postRegister(payload,adminPw());
   if(!reg||!reg.ok){
     if(reg&&(reg.status===401||reg.status===403)){toast('Generator password was rejected.');setAdminPw('');showGenerator();return}
     toast('Could not register the cards on the leaderboard. They were not saved.');return;
   }
 }
 G.cards=cards;lsSet('xlb:gen',G);renderCards();
 var qw=$('#qBatchWarn');if(qw){qw.classList.toggle('hidden',!qWarn);if(qWarn)qw.textContent='⚠️ You generated '+teams.length+' cards but there are only '+nq+' trivia questions, so some cards will share a first question. Generate fewer cards so each car starts with a unique question.';}
 setTimeout(function(){$('#cardsPanel').scrollIntoView({behavior:'smooth'})},50)}
function renderCards(){var p=$('#cardsPanel');if(!G.cards||!G.cards.length){p.classList.add('hidden');return}p.classList.remove('hidden');
 var h='',bad=0;G.cards.forEach(function(c,i){var qi=qrInfo(linkFor(c));if(!qi.ok)bad++;h+='<div class="cardrow"><div class="nm">'+esc(c.team)+'<small>Card '+esc(c.id)+' · '+esc(GOALS[c.goal].name)+' · '+esc(THEMES[c.theme].name)+(c.oh?' · 🔑':'')+'</small>'+(qi.ok?'':'<small class="qrwarn">⚠️ Link is '+qi.len+' characters: '+(qi.tooLong?'too long for a QR code':'QR may not scan')+'. Use Share or Link.</small>')+'</div><button class="btn big" data-gact="share" data-i="'+i+'">📤 Share</button><button class="btn" data-gact="copy" data-i="'+i+'">📋 Link</button><button class="btn" data-gact="qr" data-i="'+i+'">🔳 QR</button><button class="btn" data-gact="open" data-i="'+i+'">▶️ Open</button><button class="btn testopen" data-gact="opentest" data-i="'+i+'">🧪 Open in test mode</button></div>'});
 $('#cardList').innerHTML=h;$('#qrWarnAll').classList.toggle('hidden',!bad);$('#qrWarnAll').textContent='⚠️ '+bad+' card link(s) are too long for a reliable QR code because of the custom item list. Share/Copy links still work; shorter items fix the QR.'}
function linkFor(c){return cardUrl(c,G.base||DEFAULT_BASE)}
function inviteText(c){return '🎄 Your '+c.event+' card for '+c.team+'! Goal: '+GOALS[c.goal].name+'. Tap to open (one card per car, keep this link):'}
function genAction(a,i){var c=G.cards[i];
 if(a==='share')shareOrCopy({title:c.event+' – '+c.team,text:inviteText(c),url:linkFor(c)});
 else if(a==='copy')copyText(linkFor(c)).then(function(ok){toast(ok?'📋 Link copied for '+c.team:'Copy failed')});
 else if(a==='open')location.hash=cardFrag(c,c.wt);
 else if(a==='opentest')location.hash=cardFrag(c,c.wtTest)+'&qtest=1';
 else if(a==='qr'){var u=linkFor(c),svg;var qi=qrInfo(u);try{svg=QR.svg(u,{ecl:u.length>900?0:1})+(qi.ok?'':'<p class="qrwarn">⚠️ This QR is very dense ('+qi.len+' characters) and may not scan. Use Share instead.</p>')}catch(e){svg='<p class="qrwarn">⚠️ Link too long for a QR code ('+u.length+' characters). Use Share instead.</p>'}
  modal('<h2 style="font-size:28px">'+esc(c.team)+'</h2><p class="hint">Scan with the phone camera to open this card</p><div class="qrbox">'+svg+'</div><div class="row"><button class="btn big" data-act="close">Done</button></div>',function(a,m){m.remove()}).dataset.soft=1}}
async function shareAll(){var t='🎄 '+G.event+' cards (one per car, each family taps their own link):\n\n'+G.cards.map(function(c){return c.team+':\n'+linkFor(c)}).join('\n\n');
 if(navigator.share){try{await navigator.share({title:G.event,text:t});return}catch(e){if(e.name==='AbortError')return}}var ok=await copyText(t);toast(ok?'📋 All links copied!':'Copy failed')}


async function unlockGenerator(){
  var inp=$('#gPw'),err=$('#gPwErr'),pw=inp?String(inp.value||''):'';
  if(err)err.textContent='';
  if(!pw){if(err)err.textContent='Enter the generator password.';return}
  if(typeof BingoBoard!=='undefined'&&BingoBoard.verifyAdmin){
    try{
      var r=await BingoBoard.verifyAdmin(pw);
      if(!r||!r.ok){if(err)err.textContent='That password was not accepted.';return}
    }catch(e){if(err)err.textContent='Could not reach the leaderboard to check the password.';return}
  }
  setAdminPw(pw);if(inp)inp.value='';openGen();
}
function wipeAllPrompt(){
  if(!adminPw()){showGenerator();return}
  var m=modal('<h2 style="font-size:28px">Clear every event?</h2><p style="font-weight:700">This permanently deletes all leaderboard rows for every event (live and test). Type <b>ERASE</b> to confirm.</p><input id="gEraseType" type="text" autocomplete="off" autocapitalize="characters" placeholder="ERASE" style="width:100%;padding:10px;font-size:18px;border-radius:10px;border:2px solid #999"><div id="gEraseErr" class="hint" style="color:#c00;min-height:1.2em"></div><div class="row"><button class="btn big" data-act="go" id="gEraseAllGo">Erase everything</button><button class="btn" data-act="cancel">Cancel</button></div>',
    async function(a,m){
      if(a==='cancel')return m.remove();
      if(a==='go'){
        var v=(($('#gEraseType',m)||{}).value||'').trim();
        if(v!=='ERASE'){$('#gEraseErr',m).textContent='Type ERASE in capital letters to confirm.';return}
        if(typeof BingoBoard!=='undefined'&&BingoBoard.postWipeAll){
          var r=await BingoBoard.postWipeAll(adminPw());
          if(!r||!r.ok){$('#gEraseErr',m).textContent=(r&&(r.status===401||r.status===403))?'Password was rejected.':'Could not clear the leaderboard.';if(r&&(r.status===401||r.status===403)){setAdminPw('');m.remove();showGenerator()}return}
        }
        m.remove();toast('All leaderboard events were cleared.');
      }
    });
}

// =============== ROUTER ===============
function show(id){document.querySelectorAll('.screen').forEach(function(s){s.classList.toggle('on',s.id===id)})}
function route(){var h=location.hash.slice(1),params={};h.split('&').forEach(function(p){var k=p.indexOf('=');if(k>0)params[p.slice(0,k)]=p.slice(k+1)});
 document.querySelectorAll('.modal').forEach(function(m){m.remove()});promptOpen=false;
 if(params.c){try{var c=decodeCard(params.c),v=null,probs=[];if(params.s!==sig('c|'+params.c))probs.push(params.s?'Card details (items, goal, team, etc.) do not match the organizer\'s signature.':'This link has no organizer signature.');
  if(params.wt)c.wt=String(params.wt).toLowerCase();
  if(params.w){var ww=params.w.split('.');v={m:ww[0],ts:ww[1]};if(params.ws!==sig('w|'+params.c+'|'+params.w))probs.push('The marks or lock-in time were edited.');
   var ts=+ww[1];if(!(ts>0)||(c.ct&&ts<c.ct-300000)||ts>Date.now()+300000)probs.push('The lock-in time is impossible for this card.')}
  openCard(c,v,probs);commit.wasWin=!!goalResult();return}catch(e){console.error(e);alert('Sorry, this bingo card link looks broken or incomplete. Ask the organizer to resend it.')}}
 stopCardSync();C=null;try{if(typeof BingoBoard!=='undefined'&&BingoBoard.setActiveCard)BingoBoard.setActiveCard(null)}catch(e){}document.body.classList.remove('test-mode');var tb=$('#testBanner');if(tb){tb.classList.add('hidden');tb.textContent=''}openGen()}
function iconize(){try{var cv=document.createElement('canvas');cv.width=cv.height=180;var x=cv.getContext('2d');var g=x.createLinearGradient(0,0,0,180);g.addColorStop(0,'#d4142a');g.addColorStop(1,'#7d0b14');x.fillStyle=g;x.fillRect(0,0,180,180);x.font='110px serif';x.textAlign='center';x.textBaseline='middle';x.fillText('🎄',90,96);
 var l=document.createElement('link');l.rel='apple-touch-icon';l.href=cv.toDataURL();document.head.appendChild(l);var l2=document.createElement('link');l2.rel='icon';l2.href=l.href;document.head.appendChild(l2)}catch(e){}}
// wire up
document.addEventListener('DOMContentLoaded',function(){
 $('#grid').addEventListener('click',onCellTap);
 $('#grid').addEventListener('dblclick',function(e){e.preventDefault()});
 $('#grid').addEventListener('contextmenu',function(e){e.preventDefault()});
 $('#btnLock').addEventListener('click',function(){promptOpen=false;lockPrompt()});
 var bto=$('#btnTakeOver');if(bto)bto.addEventListener('click',takeOverPrimaryPrompt);
 if(typeof BingoBoard!=='undefined'){
   if(BingoBoard.onCardState)BingoBoard.onCardState(applyRemoteState);
   if(BingoBoard.onSyncStatus)BingoBoard.onSyncStatus(function(st){if(st==='not_primary'&&cardSyncSub)cardSyncSub.refresh()});
 }
 $('#btnCert').addEventListener('click',function(){showCert(false)});var btnBoard=$('#btnBoard');if(btnBoard)btnBoard.addEventListener('click',function(){if(C)openLeaderboard(C.event,qTestMode())});$('#btnMenu').addEventListener('click',showMenu);$('#btnHelp').addEventListener('click',showHelp);var gBoard=$('#gBoard');if(gBoard)gBoard.addEventListener('click',function(){readGen();openLeaderboard(G.event,false)});
 var gPwGo=$('#gPwGo');if(gPwGo)gPwGo.addEventListener('click',unlockGenerator);var gPw=$('#gPw');if(gPw)gPw.addEventListener('keydown',function(e){if(e.key==='Enter')unlockGenerator()});
 var gWipe=$('#gWipeAll');if(gWipe)gWipe.addEventListener('click',wipeAllPrompt);
 $('#gGen').addEventListener('click',function(){generate()});$('#gReset').addEventListener('click',function(){if(confirm('Replace the item list with the default list?')){$('#gItems').value=DEFAULT_ITEMS.join('\n');itemCount();readGen()}});
 $('#gItems').addEventListener('input',itemCount);$('#gCode').addEventListener('change',function(){readGen();itemCount()});$('#gCodeClear').addEventListener('click',function(){delete G.codeKey;$('#gCode').value='';lsSet('xlb:gen',G);codeUI();itemCount();toast('Organizer code removed for new cards')});$('#gFree').addEventListener('change',function(){itemCount();readGen()});
 ['#gEvent','#gTeams','#gGoal','#gTheme','#gBase','#gItems'].forEach(function(s){$(s).addEventListener('change',function(){readGen();if(s==='#gTheme')setTheme(G.theme==='random'?'vacation':G.theme);if(s==='#gTeams'||s==='#gEvent')checkTeams()})});
 var gTeams=$('#gTeams');if(gTeams)gTeams.addEventListener('input',checkTeams);
 var gTeamWarn=$('#gTeamWarn');if(gTeamWarn)gTeamWarn.addEventListener('click',function(e){if(e.target&&e.target.closest&&e.target.closest('#gTeamTrim'))trimTeams()});
 $('#cardList').addEventListener('click',function(e){var b=e.target.closest('[data-gact]');if(b)genAction(b.dataset.gact,+b.dataset.i)});
 $('#gShareAll').addEventListener('click',shareAll);
 $('#gPreview').addEventListener('click',function(){readGen();if(!checkTeams()){toast('Shorten the team names that are over '+(((typeof BingoBoard!=='undefined'&&BingoBoard.TEAM_MAX)||40))+' characters, or tap Trim.',3200);return}var items=itemList(),need=G.free?24:25;if(items.length<need)return alert('Need '+need+' items');location.hash=cardFrag({ct:Date.now(),id:'DEMO'+rid(2),event:G.event,team:'Preview Team',goal:G.goal,theme:G.theme==='random'?'vacation':G.theme,free:G.free,items:items.slice(0,need),q:QBANK.length?Math.floor(Math.random()*QBANK.length):0})});
 var rt;function relayout(){clearTimeout(rt);rt=setTimeout(function(){buildLights();layoutCard()},60)}
 addEventListener('resize',relayout);addEventListener('orientationchange',relayout);if(window.visualViewport)visualViewport.addEventListener('resize',relayout);
 addEventListener('hashchange',route);
 document.addEventListener('gesturestart',function(e){e.preventDefault()});
 addEventListener('pagehide',function(){if(qPromptOpen&&S&&S.qStart&&!S.locked){save()}});
 addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden'&&qPromptOpen&&S&&S.qStart&&!S.locked)save()});
 iconize();route();
 if(document.fonts&&document.fonts.ready)document.fonts.ready.then(layoutCard);
});
window.__bingo={get state(){return S},get card(){return C},layoutCard:layoutCard,setTheme:setTheme,GOALS:GOALS,encodeCard:encodeCard,decodeCard:decodeCard,cardFrag:cardFrag,linkFor:linkFor,sig:sig,hmacHex:hmacHex,smsHref:smsHref,orgHash:orgHash,orgKey:orgKey,qrInfo:qrInfo,DEFAULT_ITEMS:DEFAULT_ITEMS,
 qCount:function(){return QBANK.length},qBankScan:function(){var n=QBANK.length,bad=0,curly=0,ellip=0,acute=0,legacy=0,i,blob,reBad=/â|\uFFFD/;
  for(i=0;i<n;i++){blob=[QBANK[i].q,QBANK[i].a].concat(QBANK[i].d||[]).join("\n");
   if(reBad.test(blob)||blob.indexOf("\uFFFD")>=0)bad++;
   if(/[\u201C\u201D]/.test(blob))curly++;
   if(/\u2026/.test(blob))ellip++;
   if(/\u00E9/.test(blob))acute++;
   if(/four main food groups/i.test(blob))legacy++;}
  return {n:n,bad:bad,curly:curly,ellip:ellip,acute:acute,legacy:legacy}},
 qDeckFor:qDeckFor,qTestCount:function(){return TEST_BANK.length},
 qMeta:function(){var bank=qBank(),deck=qDeck(C),k=(S&&S.qAttempt)|0,n=deck.length,idx=n?deck[k%n]:-1,Q=n?bank[idx]:null,lab=Q&&/^TEST(?: \d+)?:/.test(Q.q)?Q.q.split(":")[0]:null;
  return {n:bank.length,test:qTestMode(),attempt:k,start:C&&C.q,idx:idx,wrapped:k>=n,label:lab}},
 get qIndex(){return C&&C.q},qTestMode:qTestMode,stateKey:function(){return C?stateKey():''},get qAttempt(){return S&&S.qAttempt},get qLeft(){return qLeft()},
 startTrivia:startTrivia,forceTimeout:function(){if(S){S.qStart=Date.now()-Q_SECS*1000-50;save()}clearQTimer();document.querySelectorAll('.modal').forEach(function(x){x.remove()});promptOpen=false;qPromptOpen=false;failTrivia('time')},
 simulateClose:function(){if(S){S.qClosed=true;save()}sessionQ(false)},CHEERS:CHEERS,cheerLine:cheerLine,cheerIndex:cheerIndex,cheerFill:cheerFill,cardBanner:cardBanner,familyEvent:familyEvent,familyInput:familyInput,certText:certText,shareText:shareText,fmtShortTime:fmtShortTime,fmtLocal:fmtLocal,fmtUtc:fmtUtc,cheerTime:cheerTime,adminPw:function(){return !!adminPw()},defaultBase:defaultBase,verifyUrl:verifyUrl,certCanvas:certCanvas,claimFooter:claimFooter,copyCertImage:copyCertImage,sendCertToGroup:sendCertToGroup,queueBoardReport:queueBoardReport,boardWriteKey:boardWriteKey,openLeaderboard:openLeaderboard,squaresNeeded:function(g,m){return (typeof BingoBoard!=='undefined')?BingoBoard.squaresNeeded(g,m):null},checkTeams:checkTeams,trimTeams:trimTeams,teamLines:teamLines,generate:generate,lockAdmin:function(){setAdminPw('')},isPrimaryDevice:isPrimaryDevice,getRemotePrimary:function(){return remotePrimary},refreshCardState:function(){return cardSyncSub?cardSyncSub.refresh():Promise.resolve()},applyRemoteState:applyRemoteState};
})();

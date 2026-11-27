/* Tiny QR Code generator (byte mode, ECC L/M/Q/H, versions 1-40). Based on the public algorithm by Project Nayuki (MIT). */
var QR=(function(){
var ECW=[[-1,7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
[-1,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28],
[-1,13,22,18,26,18,24,18,22,20,24,28,26,24,20,30,24,28,28,26,30,28,30,30,30,30,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
[-1,17,28,22,16,22,28,26,26,24,28,24,28,22,24,24,30,28,28,26,28,30,24,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30]];
var NB=[[-1,1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25],
[-1,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,35,37,38,40,43,45,47,49],
[-1,1,1,2,2,4,4,6,6,8,8,8,10,12,16,12,17,16,18,21,20,23,23,25,27,29,34,34,35,38,40,43,45,48,51,53,56,59,62,65,68],
[-1,1,1,2,4,4,4,5,6,8,8,11,11,16,16,18,16,19,21,25,25,25,34,30,32,35,37,40,42,45,48,51,54,57,60,63,66,70,74,77,81]];
var FMT=[1,0,3,2];
function raw(v){var r=(16*v+128)*v+64;if(v>=2){var n=Math.floor(v/7)+2;r-=(25*n-10)*n-55;if(v>=7)r-=36;}return r;}
function ndc(v,e){return Math.floor(raw(v)/8)-ECW[e][v]*NB[e][v];}
function mul(x,y){var z=0;for(var i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11D);z^=((y>>>i)&1)*x;}return z&255;}
function rsDiv(d){var r=[];for(var i=0;i<d-1;i++)r.push(0);r.push(1);var root=1;for(var i=0;i<d;i++){for(var j=0;j<r.length;j++){r[j]=mul(r[j],root);if(j+1<r.length)r[j]^=r[j+1];}root=mul(root,2);}return r;}
function rsRem(data,div){var r=div.map(function(){return 0});data.forEach(function(b){var f=b^r.shift();r.push(0);div.forEach(function(c,i){r[i]^=mul(c,f);});});return r;}
function utf8(s){return Array.from(new TextEncoder().encode(s));}
function encode(text,ecl){
  var bytes=utf8(text),e=ecl==null?1:ecl,v;
  for(v=1;v<=40;v++){var cap=ndc(v,e)*8,used=4+(v<=9?8:16)+bytes.length*8;if(used<=cap)break;}
  if(v>40)throw new Error('Data too long for QR');
  var bits=[];function ap(val,len){for(var i=len-1;i>=0;i--)bits.push((val>>>i)&1);}
  ap(4,4);ap(bytes.length,v<=9?8:16);bytes.forEach(function(b){ap(b,8)});
  var capBits=ndc(v,e)*8;ap(0,Math.min(4,capBits-bits.length));ap(0,(8-bits.length%8)%8);
  for(var p=0xEC;bits.length<capBits;p^=0xEC^0x11)ap(p,8);
  var data=[];for(var i=0;i<bits.length;i+=8){var b=0;for(var j=0;j<8;j++)b=(b<<1)|bits[i+j];data.push(b);}
  // ecc + interleave
  var nb=NB[e][v],el=ECW[e][v],rc=Math.floor(raw(v)/8),nsb=nb-rc%nb,sbl=Math.floor(rc/nb),dv=rsDiv(el),blocks=[],k=0;
  for(var i=0;i<nb;i++){var dat=data.slice(k,k+sbl-el+(i<nsb?0:1));k+=dat.length;var ecc=rsRem(dat,dv);if(i<nsb)dat.push(0);blocks.push(dat.concat(ecc));}
  var cw=[];for(var i=0;i<blocks[0].length;i++)for(var j=0;j<blocks.length;j++)if(i!=sbl-el||j>=nsb)cw.push(blocks[j][i]);
  var size=v*4+17,M=[],F=[];for(var y=0;y<size;y++){M.push(new Array(size).fill(false));F.push(new Array(size).fill(false));}
  function sf(x,y,d){M[y][x]=d;F[y][x]=true;}
  for(var i=0;i<size;i++){sf(6,i,i%2==0);sf(i,6,i%2==0);}
  [[3,3],[size-4,3],[3,size-4]].forEach(function(c){for(var dy=-4;dy<=4;dy++)for(var dx=-4;dx<=4;dx++){var d=Math.max(Math.abs(dx),Math.abs(dy)),xx=c[0]+dx,yy=c[1]+dy;if(xx>=0&&xx<size&&yy>=0&&yy<size)sf(xx,yy,d!=2&&d!=4);}});
  var ap2=[];if(v>1){var na=Math.floor(v/7)+2,step=Math.floor((v*8+na*3+5)/(na*4-4))*2;ap2=[6];for(var pos=size-7;ap2.length<na;pos-=step)ap2.splice(1,0,pos);}
  for(var i=0;i<ap2.length;i++)for(var j=0;j<ap2.length;j++){if((i==0&&j==0)||(i==0&&j==ap2.length-1)||(i==ap2.length-1&&j==0))continue;for(var dy=-2;dy<=2;dy++)for(var dx=-2;dx<=2;dx++)sf(ap2[i]+dx,ap2[j]+dy,Math.max(Math.abs(dx),Math.abs(dy))!=1);}
  function fmt(mask){var d=FMT[e]<<3|mask,r=d;for(var i=0;i<10;i++)r=(r<<1)^((r>>>9)*0x537);var b=((d<<10)|r)^0x5412;function g(i){return((b>>>i)&1)!=0;}
    for(var i=0;i<=5;i++)sf(8,i,g(i));sf(8,7,g(6));sf(8,8,g(7));sf(7,8,g(8));for(var i=9;i<15;i++)sf(14-i,8,g(i));
    for(var i=0;i<8;i++)sf(size-1-i,8,g(i));for(var i=8;i<15;i++)sf(8,size-15+i,g(i));sf(8,size-8,true);}
  fmt(0);
  if(v>=7){var r=v;for(var i=0;i<12;i++)r=(r<<1)^((r>>>11)*0x1F25);var vb=(v<<12)|r;for(var i=0;i<18;i++){var bt=((vb>>>i)&1)!=0,a=size-11+i%3,bb=Math.floor(i/3);sf(a,bb,bt);sf(bb,a,bt);}}
  var i2=0;for(var right=size-1;right>=1;right-=2){if(right==6)right=5;for(var vert=0;vert<size;vert++)for(var j=0;j<2;j++){var x=right-j,up=((right+1)&2)==0,y=up?size-1-vert:vert;if(!F[y][x]&&i2<cw.length*8){M[y][x]=((cw[i2>>>3]>>>(7-(i2&7)))&1)!=0;i2++;}}}
  function mk(m,x,y){switch(m){case 0:return(x+y)%2==0;case 1:return y%2==0;case 2:return x%3==0;case 3:return(x+y)%3==0;case 4:return(Math.floor(x/3)+Math.floor(y/2))%2==0;case 5:return x*y%2+x*y%3==0;case 6:return(x*y%2+x*y%3)%2==0;default:return((x+y)%2+x*y%3)%2==0;}}
  function applyMask(m){for(var y=0;y<size;y++)for(var x=0;x<size;x++)if(!F[y][x]&&mk(m,x,y))M[y][x]=!M[y][x];}
  function penalty(){var p=0,dark=0;for(var y=0;y<size;y++){var rx=1,ry=1;for(var x=0;x<size;x++){if(M[y][x])dark++;if(x>0){if(M[y][x]==M[y][x-1]){rx++;if(rx==5)p+=3;else if(rx>5)p++;}else rx=1;if(M[x][y]==M[x-1][y]){ry++;if(ry==5)p+=3;else if(ry>5)p++;}else ry=1;}
      if(x<size-1&&y<size-1){var c=M[y][x];if(c==M[y][x+1]&&c==M[y+1][x]&&c==M[y+1][x+1])p+=3;}}}
    var t=size*size;p+=Math.floor(Math.abs(dark*20-t*10)/t)*10;return p;}
  var best=0,bp=1e9;for(var m=0;m<8;m++){applyMask(m);fmt(m);var pp=penalty();if(pp<bp){bp=pp;best=m;}applyMask(m);}
  applyMask(best);fmt(best);
  return {size:size,modules:M,version:v};
}
function svg(text,opt){opt=opt||{};var q=encode(text,opt.ecl),b=4,n=q.size+b*2,d='';for(var y=0;y<q.size;y++)for(var x=0;x<q.size;x++)if(q.modules[y][x])d+='M'+(x+b)+','+(y+b)+'h1v1h-1z';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+n+' '+n+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="'+d+'" fill="#000"/></svg>';}
return {encode:encode,svg:svg};
})();

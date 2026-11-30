#!/usr/bin/env node
/* Local stand-in of the Supabase REST surface used by the leaderboard.
   Enforces the same write rules as board.sql (own-card write key, no wk in reads). */
'use strict';
const http=require('http');
const path=require('path');
const B=require(path.join(__dirname,'..','board.js'));

function createBoardMock(opts){
  const store=B.makeStore();
  const port=(opts&&opts.port)||0;
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://127.0.0.1');
    const send=(code,body,type)=>{res.writeHead(code,{'Content-Type':type||'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization,Content-Type,apikey,Prefer'});res.end(typeof body==='string'?body:JSON.stringify(body))};
    if(req.method==='OPTIONS')return send(204,'');
    if(req.method==='POST'&&url.pathname==='/rest/v1/rpc/report_card'){
      let raw='';req.on('data',c=>raw+=c);req.on('end',()=>{
        try{
          const body=JSON.parse(raw||'{}');
          const r=store.upsert(body.payload,body.wk);
          if(!r.ok)return send(r.status||400,{message:r.error||'rejected'});
          send(204,'');
        }catch(e){send(400,{message:String(e&&e.message||e)})}
      });
      return;
    }
    if(req.method==='GET'&&url.pathname==='/rest/v1/board'){
      const ev=url.searchParams.get('event')||(url.searchParams.get('event')===null?null:null);
      // PostgREST style: event=eq.VALUE and test=eq.true
      let event=null,test=false;
      url.searchParams.forEach((v,k)=>{
        if(k==='event')event=String(v).replace(/^eq\./,'');
        if(k==='test')test=String(v).replace(/^eq\./,'')==='true';
      });
      if(!event){
        // also accept event=eq.x encoded as a single raw query
        const m=/[?&]event=eq\.([^&]*)/.exec('?'+url.searchParams.toString());
        // URLSearchParams already decoded event=eq.2026... as key event value eq.2026...
      }
      if(event&&event.indexOf('eq.')===0)event=event.slice(3);
      const rows=store.list(event,test).map(r=>({
        card_id:r.id,event:r.event,event_key:r.eventKey,team:r.team,goal:r.goal,
        needed:r.needed,marked:r.marked,locked:r.locked,lock_ms:r.lockMs,
        updated_ms:r.updatedMs,theme:r.theme,test:!!r.test
      }));
      if(JSON.stringify(rows).indexOf('"wk"')>=0)return send(500,{message:'wk leaked'});
      return send(200,rows);
    }
    send(404,{message:'not found'});
  });
  return new Promise(resolve=>{
    server.listen(port,'127.0.0.1',()=>{
      const addr=server.address();
      resolve({server,port:addr.port,url:'http://127.0.0.1:'+addr.port,store,close:()=>new Promise(r=>server.close(r))});
    });
  });
}

if(require.main===module){
  createBoardMock({port:process.env.PORT||8787}).then(m=>{
    console.log('board mock listening on',m.url);
  });
}

module.exports=createBoardMock;

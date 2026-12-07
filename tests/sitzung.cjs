const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const source=fs.readFileSync(require('path').resolve(__dirname,'../sitzung.js'),'utf8');
function verbindung(admin=true,angemeldet=true){
 const calls=[],redirects=[];
 const db={auth:{getSession:async()=>({data:{session:angemeldet?{user:{email:'test@example.test'}}:null}}),signOut:async()=>({})},rpc:async(name,args)=>{
  calls.push({name,args});return {data:name==='dashboard_ich'?{admin}:{name,args},error:null};
 }};
 const window={DASHBOARD_KONFIG:{supabaseUrl:'https://example.test',anonKey:'test'},supabase:{createClient:()=>db}};
 vm.runInNewContext(source,{window,document:{getElementById:()=>null},location:{replace:p=>redirects.push(p)},console:{error(){}}});
 return {window,calls,redirects};
}
(async()=>{
 const c=verbindung();
 const funnel=await c.window.dashboardFetch('/onboarding.json');assert(funnel.ok);assert.equal(c.calls.at(-1).name,'dashboard_onboarding');
 let retention=await c.window.dashboardFetch('/retention',{method:'POST',body:JSON.stringify({p_modus:'kohorte',p_chats_min:1,p_chats_max:4,p_quelle:'schattengruppe'})});
 assert(retention.ok);assert.deepEqual(JSON.parse(JSON.stringify(c.calls.at(-1))),{name:'dashboard_retention',args:{p_modus:'kohorte',p_chats_min:1,p_chats_max:4,p_quelle:'schattengruppe'}});
 retention=await c.window.dashboardFetch('/retention',{method:'POST',body:'{}'});assert(retention.ok);
 assert.deepEqual(JSON.parse(JSON.stringify(c.calls.at(-1).args)),{p_modus:'kalender',p_chats_min:0,p_chats_max:null,p_quelle:'alle'});
 let r=await c.window.dashboardFetch('/wachstum',{method:'POST',body:JSON.stringify({p_chats_min:2,p_chats_max:5,p_quelle:'schattenchat'})});
 assert(r.ok);assert.deepEqual(JSON.parse(JSON.stringify(c.calls.at(-1))),{name:'dashboard_wachstum',args:{p_chats_min:2,p_chats_max:5,p_quelle:'schattenchat'}});
 r=await c.window.dashboardFetch('/wachstum',{method:'POST',body:'{}'});assert(r.ok);
 assert.deepEqual(JSON.parse(JSON.stringify(c.calls.at(-1).args)),{p_chats_min:0,p_chats_max:null,p_quelle:'alle'});
 r=await c.window.dashboardFetch('/bestand.json');assert(r.ok);assert.equal(c.calls.at(-1).name,'dashboard_bestand');
 r=await c.window.dashboardFetch('/anfragen',{method:'POST',body:JSON.stringify({p_quelle:'meldung',p_vor:'2026-11-28',p_vor_id:'cursor'})});assert(r.ok);
 assert.equal(c.calls.at(-1).args.p_quelle,'meldung');assert.equal(c.calls.at(-1).args.p_vor_id,'cursor');
 r=await c.window.dashboardFetch('/nutzerliste',{method:'POST',body:JSON.stringify({p_suche:'Anna'})});assert(r.ok);assert.equal(c.calls.at(-1).args.p_suche,'Anna');
 r=await c.window.dashboardFetch('/markiere-bearbeitet',{method:'POST',body:JSON.stringify({quelle:'support_anfrage',eintragId:'a'})});assert(r.ok);assert.equal(c.calls.at(-1).args.p_eintrag_id,'a');
 r=await c.window.dashboardFetch('/setze-senden',{method:'POST',body:JSON.stringify({zustand:'ausgeloggt',an:true})});assert(r.ok);
 assert.deepEqual(JSON.parse(JSON.stringify(c.calls.at(-1))),{name:'dashboard_setze_senden',args:{p_zustand:'ausgeloggt',p_an:true}});
 const vorher=c.calls.length;r=await c.window.dashboardFetch('/unbekannt');assert.equal(r.status,404);assert.equal(c.calls.length,vorher);
 const keinAdmin=verbindung(false);r=await keinAdmin.window.dashboardFetch('/bestand.json');assert(!r.ok);assert.deepEqual(keinAdmin.calls.map(x=>x.name),['dashboard_ich']);assert(keinAdmin.redirects.includes('index.html'));
 const keineSitzung=verbindung(true,false);r=await keineSitzung.window.dashboardFetch('/bestand.json');assert(!r.ok);assert.equal(keineSitzung.calls.length,0);
 console.log('OK: echte Sitzungsbrücke, Admin-/Sitzungsprüfung, explizite RPC-Parameter, Cursor, Wachstum/Bestand und unbekannte Endpunkte.');
})().catch(e=>{console.error(e);process.exitCode=1});

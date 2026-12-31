const AO=new Set(["https://lin122491.github.io","http://localhost:8000",
"http://127.0.0.1:8000",]);const UA="Mozilla/5.0 (compatible; GeGeYouWei/1.0; +https://lin12"+
"2491.github.io/gegeyouwei/)";const CT=60;function CH(
origin){if(!origin||!AO.has(origin))return{};return{
"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":
"GET, OPTIONS","Access-Control-Allow-Headers":"Content-Type",
"Vary":"Origin",};};async function FU(url,headers,
opts){const r=await fetch(url,{headers:{"User-Agent":
UA,...(headers||{})},signal:AbortSignal.timeout((opts&&
opts.timeout)||15000),cf:opts&&opts.noCache?{cacheEverything:
false}:{cacheTtl:CT,cacheEverything:true},});if(!r.ok){
const body=await r.text().catch(()=>"");throw new Error(
"HTTP "+r.status+" "+url.slice(0,60)+" "+body.slice(
0,80).replace(/\s+/g," "));};return r;};function RSC(
headers){try{if(typeof headers.getAll==="function"){
const all=headers.getAll("Set-Cookie");if(all&&all.length)return all;
}}catch(e){};if(typeof headers.getSetCookie==="function"){
const all=headers.getSetCookie();if(all&&all.length)return all;
};const one=headers.get("set-cookie");return one?[
one]:[];};const SF=(s)=>String(s||"").split(/[；;，,]/).map(
(x)=>x.trim()).filter((x)=>x&&!/機車|重機/.test(x)).join(
"；").replace(/(?<!元)(\d+)\s*\/\s*時/g,"$1元/小時").replace(
/(?<!元)(\d+)\s*\/\s*月/g,"$1元/月");const MO=(s)=>{s=
String(s||"");return /機車/.test(s)&&!/小車|小型車|汽車/.test(
s);};const DM=(a,b,c,d)=>{const R=6371000,p=Math.PI/
180;const x=(c-a)*p,y=(d-b)*p;const h=Math.sin(x/2)**2+
Math.cos(a*p)*Math.cos(c*p)*Math.sin(y/2)**2;return 2*
R*Math.asin(Math.sqrt(h));};const round=(v,n)=>Math.round(
v*10**n)/10**n;function twd97(x,y){if(!x||!y)return null;
const a=6378137,f=1/298.257222101,k0=0.9999;const e=
Math.sqrt(2*f-f*f),e2=e*e,ep2=e2/(1-e2);const M=y/
k0;const mu=M/(a*(1-e2/4-(3*e2**2)/64-(5*e2**3)/256));
const e1=(1-Math.sqrt(1-e2))/(1+Math.sqrt(1-e2));const fp=
mu+((3*e1)/2-(27*e1**3)/32)*Math.sin(2*mu)+((21*e1**2)/
16-(55*e1**4)/32)*Math.sin(4*mu)+((151*e1**3)/96)*
Math.sin(6*mu);const s=Math.sin(fp),c=Math.cos(fp),
t=Math.tan(fp);const C=ep2*c*c,T=t*t;const N=a/Math.sqrt(
1-e2*s*s);const R=(a*(1-e2))/(1-e2*s*s)**1.5;const D=
(x-250000)/(N*k0);const lat=fp-((N*t)/R)*(D*D/2-((
5+3*T+10*C-4*C*C-9*ep2)*D**4)/24);const lng=((D-((
1+2*T+C)*D**3)/6)/c)*(180/Math.PI)+121;return[lat*
180/Math.PI,lng];};async function TS(){const home=
await FU("https://itaipeiparking.pma.gov.taipei/",
{Accept:"text/html","Accept-Language":"zh-TW,zh;q=0.9"}
,{noCache:true,timeout:25000});const html=await home.text(
);const tok=(html.match(/__RequestVerificationToken[^>]*value="([^"]+)"/)||
[])[1];const setCookies=RSC(home.headers);const cookie=
setCookies.map((c)=>c.split(";")[0]).join("; ");return{
tok,cookie,diag:"home="+home.status+" htmlLen="+html.length+
" tok="+(tok?"y":"n")+" cookies=["+setCookies.map(
(c)=>c.split("=")[0]).join(",")+"]",};};async function TC(
center,rM){let lastErr=null;for(let attempt=1;attempt<=
3;attempt++){try{return await TCO(center,rM);}catch(
e){lastErr=e;if(attempt<3)await new Promise((res)=>
setTimeout(res,400*attempt));}};throw new Error("taipei cells empty after 3 attempts: "+
String(lastErr&&lastErr.message||lastErr).slice(0,
220));};async function TCO(center,rM){const{tok,cookie,
diag}=await TS();if(!tok)throw new Error("taipei token not found "+
diag);if(!cookie)throw new Error("taipei cookie missing "+
diag);let stepLat=rM<=1300?1:0.018,stepLng=rM<=1300?
1:0.021,pts=[];for(let iter=0;iter<8;iter++){pts=[
];const nLat=Math.ceil(rM/110540/stepLat)+1;const nLng=
Math.ceil(rM/(111320*Math.cos((center.lat*Math.PI)/
180))/stepLng)+1;for(let i=-nLat;i<=nLat;i++)for(let j=
-nLng;j<=nLng;j++){const lat=center.lat+i*stepLat,
lng=center.lng+j*stepLng;if(DM(center.lat,center.lng,
lat,lng)<=rM+1000)pts.push([lat,lng]);};if(pts.length<=
16)break;stepLat*=1.15;stepLng*=1.15;};const cells=
[],seen=new Set();const getErrors=[];const get=async(
[lat,lng])=>{try{const r=await FU(`https://itaipeiparking.pma.gov.taipei/w1/GetParks/${round(lng, 4)}/${round(lat, 4)}/car/5`,
{"X-CSRF-TOKEN":tok,Referer:"https://itaipeiparking.pma.gov.taipei/",
Cookie:cookie,"X-Requested-With":"XMLHttpRequest",
Accept:"application/json, text/javascript, */*; q=0.01",
"Accept-Language":"zh-TW,zh;q=0.9"},{noCache:true,
timeout:25000});const j=await r.json();if(!Array.isArray(
j))throw new Error("taipei GetParks non-array: "+JSON.stringify(
j).slice(0,120));return j;}catch(e){getErrors.push(
String(e&&e.message||e).slice(0,120));return[];}};
for(let i=0;i<pts.length;i+=8){const lists=await Promise.all(
pts.slice(i,i+8).map(get));for(const rows of lists)for(
const p of rows){if(!Number.isFinite(p.lat)||!Number.isFinite(
p.lon)||MO(p.payex))continue;const name=p.parkName||
"";if(/[（(]機車[）)]/.test(name)&&!(p.payex||"").includes(
"小車一般"))continue;if(DM(center.lat,center.lng,p.lat,
p.lon)>rM+200)continue;const key=name+"|"+(p.parkId||
"")+"|"+p.lat+"|"+p.lon;if(seen.has(key))continue;
seen.add(key);cells.push([round(p.lat,6),round(p.lon,
6),p.remark==="目前空格"?2:p.remark==="目前有車停放"?1:0,(p.payex||
"").includes("小車身障")&&!(p.payex||"").includes("小車一般")?
1:0,name.replace(/[（(]含機車[）)]|含機車/g,""),String(p.parkId||
""),SF(p.payex),p.servicetime||"",p.deviceUpdateTime||
"","臺北市",]);}};if(!cells.length&&getErrors.length)throw new Error("taipei cells empty pts="+
pts.length+" "+diag+" errors="+getErrors[0]);
return cells;};async function DT(){const out={time:
TN()};try{const{tok,cookie,diag}=await TS();out.session=
diag;const r=await fetch("https://itaipeiparking.pma.gov.taipei/w1/GetParks/121.55/25.04/car/5",
{headers:{"User-Agent":UA,"X-CSRF-TOKEN":tok||"",Referer:
"https://itaipeiparking.pma.gov.taipei/",Cookie:cookie,
"X-Requested-With":"XMLHttpRequest",Accept:"application/json"}
,signal:AbortSignal.timeout(25000),cf:{cacheEverything:
false},});const t=await r.text();out.getParks={status:
r.status,len:t.length,head:t.slice(0,120).replace(
/\s+/g," ")};try{const j=JSON.parse(t);out.getParks.rows=
Array.isArray(j)?j.length:typeof j;}catch(e){}}catch(
e){out.error=String(e&&e.message||e).slice(0,220);
};return out;};async function TL(center,rM){const[
descR,availR]=await Promise.all([FU("https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_alldesc.json"),
FU("https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_"+
"allavailable.json"),]);const desc=(await descR.json(
)).data.park;const avail=new Map(((await availR.json(
)).data.park||[]).map((p)=>[p.id,p.availablecar]));
const lots=[];for(const p of desc){const total=p.totalcar||
0;if(!total||MO(p.payex))continue;const pos=twd97(
parseFloat(p.tw97x),parseFloat(p.tw97y));if(!pos||
DM(center.lat,center.lng,pos[0],pos[1])>rM+200)continue;
const av=avail.get(p.id);lots.push([round(pos[0],6),
round(pos[1],6),p.name||"",Number.isInteger(av)&&av>=
0?av:null,total,SF(p.payex),p.address||"","臺北市"]);
};return lots;};function PCR(text){const rows=[];let cur=
[""],q=false;for(let i=0;i<text.length;i++){const c=
text[i];if(q){if(c==='"'){if(text[i+1]==='"'){cur[
cur.length-1]+='"';i++;}else q=false;}else cur[cur.length-
1]+=c;}else if(c==='"')q=true;else if(c===",")cur.push(
"");else if(c==="\n"){rows.push(cur);cur=[""];}else if(
c!=="\r")cur[cur.length-1]+=c;};if(cur.length>1)rows.push(
cur);return rows;};async function NC(center,rM){const r=
await FU("https://data.ntpc.gov.tw/api/datasets/54A507C4-C038-41B"+
"5-BF60-BBECB9D052C6/csv/file");const text=await r.text(
);if(text.trimStart().startsWith("<"))throw new Error(
"ntpc csv rejected");const rows=PCR(text);const head=
rows.shift().map((x)=>x.trim().replace(/^\uFEFF/,""));
const ix=Object.fromEntries(head.map((h,i)=>[h,i]));
const cells=[];for(const row of rows){const name=row[
ix.name]||"";if(!name.startsWith("汽車"))continue;const lat=
parseFloat(row[ix.latitude]),lng=parseFloat(row[ix.longitude]);
if(!Number.isFinite(lat)||!Number.isFinite(lng))continue;
if(DM(center.lat,center.lng,lat,lng)>rM+200)continue;
cells.push([round(lat,6),round(lng,6),row[ix.parkingstatus]===
"2"?2:row[ix.parkingstatus]==="1"?1:0,name.includes(
"身心障礙")?1:0,row[ix.roadname]||"",row[ix.cellid]||"",
[row[ix.pay],row[ix.paycash]].filter(Boolean).join(
" "),((row[ix.day]||"")+" "+(row[ix.hour]||"")).trim(
),"","新北市",]);};
return cells;};async function NL(center,rM){const[
infoR,avR]=await Promise.all([FU("https://data.ntpc.gov.tw/api/datasets/B1464EF0-9C7C-4A6"+
"F-ABF7-6BDF32847E68/json?page=0&size=3000"),FU("https://data.ntpc.gov.tw/api/datasets/E09B35A5-A738-48C"+
"C-B0F5-570B67AD9C78/json?page=0&size=3000"),]);const info=
await infoR.json();const av=new Map((await avR.json(
)).map((r)=>[r.ID,r.AVAILABLECAR]));const lots=[];
for(const r of info){const total=parseInt(r.TOTALCAR,
10)||0;if(total<=0||(r.NAME||"").includes("機車")||MO(
r.PAYEX))continue;const pos=twd97(parseFloat(r.TW97X),
parseFloat(r.TW97Y));if(!pos||DM(center.lat,center.lng,
pos[0],pos[1])>rM+200)continue;const a=av.get(r.ID);
const avNum=a===null||a===undefined||a===""?null:parseInt(
a,10);lots.push([round(pos[0],6),round(pos[1],6),r.NAME||
"",avNum!==null&&avNum>=0?avNum:null,total,SF(r.PAYEX),
r.ADDRESS||"","新北市"]);};return lots;};const XT=(block,
tag)=>{const m=block.match(new RegExp("<"+tag+">([\\s\\S]*?)</"+
tag+">"));if(!m)return "";return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,
"$1").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(
/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,
"&").trim();};const XB=(xml,tag)=>[...xml.matchAll(
new RegExp("<"+tag+">([\\s\\S]*?)</"+tag+">","g"))].map(
(m)=>m[1]);async function YL(center,rM){const r=await FU(
"https://opendata.tycg.gov.tw/api/dataset/f4cc0b12-86ac-"+
"40f9-8745-885bddc18f79/resource/0daad6e6-0632-44f5-bd25"+
"-5e1de1e9146f/download");const xml=await r.text();
const lots=[];for(const n of XB(xml,"parkingLot")){
const name=XT(n,"parkName");if(!name||name.includes(
"機車")||MO(XT(n,"payGuide")))continue;const lat=parseFloat(
XT(n,"wgsX")),lng=parseFloat(XT(n,"wgsY"));if(!Number.isFinite(
lat)||!Number.isFinite(lng))continue;if(DM(center.lat,
center.lng,lat,lng)>rM+200)continue;const num=(t)=>
{const v=parseFloat(XT(n,t));return Number.isFinite(
v)?Math.trunc(v):null;};lots.push([round(lat,6),round(
lng,6),name,num("surplusSpace"),num("totalSpace"),
SF(XT(n,"payGuide")),XT(n,"address"),"桃園市"]);};return lots;
};async function YS(){const r=await FU("https://opendata.tycg.gov.tw/api/dataset/ffd3180e-75b0-"+
"419d-b680-2286bade7958/resource/99a8b764-8407-4c00-9e6c"+
"-57dc8452ecce/download");const xml=await r.text();
const segs=[];for(const n of XB(xml,"ParkingSegment")){
const d=XT(n,"Description"),f=XT(n,"FareDescription");
if(f.includes("一般小型車格")&&!d.includes("機車"))segs.push(
[d,SF(f)]);};return segs;};function TN(){const d=new Date(
Date.now()+8*3600*1000);const p=(n)=>String(n).padStart(
2,"0");return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
};async function BD(center,rM){const nearTaipei=center.lat>=
24.9&&center.lat<=25.3&&center.lng>=121.35&&center.lng<=
121.75;const nearNtpc=center.lat>=24.75&&center.lat<=
25.35&&center.lng>=121.2&&center.lng<=121.8;const nearTaoyuan=
center.lat>=24.7&&center.lat<=25.15&&center.lng>=121.0&&
center.lng<=121.45;const jobs=[];if(nearTaipei){jobs.push(
["taipei_cells","cells",()=>TC(center,rM)]);jobs.push(
["taipei_lots","lots",()=>TL(center,rM)]);};if(nearNtpc){
jobs.push(["ntpc_cells","cells",()=>NC(center,rM)]);
jobs.push(["ntpc_lots","lots",()=>NL(center,rM)]);
};if(nearTaoyuan)jobs.push(["taoyuan_lots","lots",
()=>YL(center,rM)]);if(nearTaoyuan)jobs.push(["taoyuan_segments",
"segments",()=>YS()]);const results=new Array(jobs.length);
const tpIdx=jobs.findIndex(([name])=>name==="taipei_cells");
if(tpIdx>=0){try{results[tpIdx]={status:"fulfilled",
value:await jobs[tpIdx][2]()};}catch(e){results[tpIdx]=
{status:"rejected",reason:e};}};const rest=jobs.map(
(job,i)=>[job,i]).filter(([,i])=>i!==tpIdx);const restResults=
await Promise.allSettled(rest.map(([[,,fn]])=>fn()));
rest.forEach(([,i],k)=>{results[i]=restResults[k];
});const cells=[],lots=[],status={};let segments=[
],okCount=0;results.forEach((res,i)=>{const[name,kind]=
jobs[i];if(res.status==="fulfilled"){okCount++;status[
name]=res.value.length;if(kind==="cells")cells.push(
...res.value);else if(kind==="lots")lots.push(...res.value);
else segments=res.value;}else{status[name]="error: "+
String(res.reason&&res.reason.message||res.reason).slice(
0,120);}});if(!okCount)throw new Error("all sources failed: "+
JSON.stringify(status));const roads=[],fares=[],hours=
[],cities=[];const caches=new Map();const idx=(table,
v)=>{let cache=caches.get(table);if(!cache){cache=
new Map();caches.set(table,cache);};if(!cache.has(
v)){cache.set(v,table.length);table.push(v);};return cache.get(
v);};const shortUpd=(s)=>{s=String(s||"");return s.length>=
16?s.slice(5,10).replace("-","/")+s.slice(10,16):s;
};return{updated:TN(),status,roads,fares,hours,cities,
cells:cells.map((c)=>[round(c[0],5),round(c[1],5),
c[2],c[3],idx(roads,c[4]),c[5],idx(fares,c[6]),idx(
hours,c[7]),shortUpd(c[8]),idx(cities,c[9])]),lots:
lots.map((l)=>[round(l[0],5),round(l[1],5),l[2],l[
3],l[4],idx(fares,l[5]),l[6],idx(cities,l[7])]),segments,
};};export default{async fetch(request,env,ctx){const url=
new URL(request.url);const origin=request.headers.get(
"Origin");const cors=CH(origin);if(request.method===
"OPTIONS")return new Response(null,{status:204,headers:
cors});if(origin&&!AO.has(origin))return new Response(
JSON.stringify({error:"origin not allowed"}),{status:
403,headers:{"Content-Type":"application/json"}});
if(url.pathname==="/health")return new Response(JSON.stringify(
{ok:true,service:"gegeyouwei-data",time:TN()}),{headers:
{"Content-Type":"application/json",...cors}});if(url.pathname===
"/debug-taipei"&&origin&&AO.has(origin))return new Response(JSON.stringify(
await DT()),{headers:{"Content-Type":"application/json",
...cors}});if(url.pathname!=="/data")return new Response(
JSON.stringify({error:"not found",endpoints:["/health",
"/data?lat=&lng=&radius="]}),{status:404,headers:{
"Content-Type":"application/json",...cors}});const lat=
parseFloat(url.searchParams.get("lat"));const lng=
parseFloat(url.searchParams.get("lng"));const rM=Math.min(
5000,Math.max(300,parseInt(url.searchParams.get("radius"),
10)||1000));if(!Number.isFinite(lat)||!Number.isFinite(
lng)||lat<21||lat>26.5||lng<119||lng>122.5)return new Response(
JSON.stringify({error:"lat/lng required (Taiwan area)"}
),{status:400,headers:{"Content-Type":"application/json",
...cors}});const cache=caches.default;const cacheKey=
new Request(`${url.origin}/data?lat=${round(lat, 3)}&lng=${round(lng, 3)}&radius=${rM}`,
{method:"GET"});const hit=await cache.match(cacheKey);
if(hit){const h=new Headers(hit.headers);for(const[
k,v]of Object.entries(cors))h.set(k,v);h.set("X-Cache",
"HIT");return new Response(hit.body,{status:hit.status,
headers:h});};try{const data=await BD({lat,lng},rM);
const body=JSON.stringify(data);const headers={"Content-Type":
"application/json; charset=utf-8","Cache-Control":
`public, max-age=${CT}, s-maxage=${CT}`,"X-Cache":
"MISS",...cors,};if(!Object.values(data.status).some(v=>String(v).startsWith("error")))ctx.waitUntil(cache.put(cacheKey,
new Response(body,{headers})));return new Response(
body,{headers});}catch(e){return new Response(JSON.stringify(
{error:String(e&&e.message||e)}),{status:502,headers:
{"Content-Type":"application/json",...cors}});}},}
;

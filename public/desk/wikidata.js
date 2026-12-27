// Public Wikidata film lookup, shared by the worker and the browser fallback.
export const imdbId=/^tt\d{7,10}$/;
export const movieId=/^[1-9]\d{0,9}$/;
export const entityId=/^Q[1-9]\d{0,12}$/;
export const fail=(message,status=422)=>Object.assign(new Error(message),{status});
const wikiBase="https://www.wikidata.org/w/api.php";
export function classify(value){
 const text=String(value||"").trim();
 if(!text||text.length>250)throw fail("작품명 또는 IMDb·TMDB 영화 링크를 입력하세요.");
 if(imdbId.test(text))return {type:"imdb",id:text};
 if(movieId.test(text))return {type:"tmdb",id:text};
 if(/^https?:|^[\w.-]+\.(?:org|com)\//i.test(text)){
   let u;try{u=new URL(text.includes("://")?text:"https://"+text);}catch{}
   if(u&&!u.username&&!u.password&&!u.port){
     const host=u.hostname.toLowerCase(),bits=u.pathname.split("/").filter(Boolean);
     if(["imdb.com","www.imdb.com","m.imdb.com"].includes(host)&&bits[0]==="title"&&imdbId.test(bits[1]))return {type:"imdb",id:bits[1]};
     const id=bits[1]?.split("-")[0];
     if(["themoviedb.org","www.themoviedb.org"].includes(host)&&bits[0]==="movie"&&movieId.test(id))return {type:"tmdb",id};
   }
   throw fail("IMDb 작품 링크 또는 TMDB의 /movie/ 링크를 입력하세요.");
 }
 return {type:"title",id:text};
}
export async function read(url,send,headers={}){
 // The Worker accepts only manual/follow. A manual redirect is rejected below by !ok.
 const response=await send(url,{headers:{Accept:"application/json",...(typeof window==="undefined"?{"User-Agent":"EFMDesk/2.1 (movie catalog lookup; Jaye)"}:{}),...headers},credentials:"omit",referrerPolicy:"no-referrer",redirect:"manual",signal:AbortSignal.timeout(8500)});
 if(!response.ok)throw fail(response.status===429?"조회 요청이 많습니다. 잠시 후 다시 시도하세요.":"작품 정보 제공처에 연결할 수 없습니다.",response.status===429?429:502);
 return response.json();
}
const claim=(e,p)=> (e?.claims?.[p]||[]).filter(c=>c.rank!=="deprecated").map(c=>c.mainsnak?.datavalue?.value).filter(x=>x!=null);
const label=e=>e?.labels?.ko?.value||e?.labels?.en?.value||Object.values(e?.labels||{})[0]?.value||"";
const yearOf=e=>claim(e,"P577").flatMap(v=>/^\+(\d{4})-/.exec(v.time||"")?.[1]||[]).sort()[0]||"";
const isFilm=e=>claim(e,"P4947").some(id=>movieId.test(id))||claim(e,"P31").some(v=>["Q11424","Q202866","Q24869","Q93204","Q506240","Q130232","Q18011172","Q24862"].includes(v.id));
export function wikiReader(send){
 const call=async params=>{
   const url=new URL(wikiBase);url.search=new URLSearchParams({format:"json",formatversion:"2",origin:"*",maxlag:"5",...params});
   const data=await read(url,send);if(data.error)throw fail("Wikidata 조회가 지연되고 있습니다. 잠시 후 다시 시도하세요.",503);return data;
 };
 const entities=async(ids,props="claims|labels|descriptions")=>ids.length?(await call({action:"wbgetentities",ids:[...new Set(ids)].join("|"),props,languages:"ko|en",languagefallback:"1"})).entities||{}:{};
 async function detail(e){
   const links={director:"P57",country:"P495",genre:"P136"};
   const refs=Object.values(links).flatMap(p=>claim(e,p).slice(0,8).map(v=>v.id)).filter(v=>entityId.test(v));
   const joined=await entities(refs,"labels").catch(()=>({}));
   const fields={};
   for(const [key,property] of Object.entries(links))fields[key]=[...new Set(claim(e,property).map(v=>label(joined[v.id])).filter(Boolean))].join(", ").slice(0,key==="director"?160:120);
   const runtime=claim(e,"P2047").find(v=>v.unit?.endsWith("/Q7727")||v.unit?.endsWith("/Q11574")||v.unit?.endsWith("/Q25235"));
   const minutes=runtime?Math.round(Number(runtime.amount)*(runtime.unit.endsWith("/Q25235")?60:runtime.unit.endsWith("/Q11574")?1/60:1)):0;
   const imdb=claim(e,"P345").find(id=>imdbId.test(id)),tmdb=claim(e,"P4947").find(id=>movieId.test(id));
   return {source:"Wikidata",sourceUrl:"https://www.wikidata.org/wiki/"+e.id,fields:{...fields,title:(claim(e,"P1476")[0]?.text||label(e)).slice(0,250),year:yearOf(e),runtime:minutes>0&&minutes<=1500?minutes:"",imdb:imdb?"https://www.imdb.com/title/"+imdb+"/":"",tmdb:tmdb?"https://www.themoviedb.org/movie/"+tmdb:""}};
 }
 async function primary({type,id}){
   if(type==="wiki"){
     const e=(await entities([id]))[id];
     if(!isFilm(e))return {choices:[],source:"Wikidata"};
     return detail(e);
   }
   let ids;
   if(type==="title"){
     const search=async language=>(await call({action:"wbsearchentities",search:id,language,uselang:"ko",type:"item",limit:"10"})).search||[];
     const langs=/[ㄱ-힣]/.test(id)?["ko","en"]:["en","ko"];
     let found=await search(langs[0]);if(!found.length)found=await search(langs[1]);ids=found.map(i=>i.id);
   }else{
     const property=type==="imdb"?"P345":"P4947";
     const result=await call({action:"query",list:"search",srnamespace:"0",srprop:"",srlimit:"5",srsearch:"haswbstatement:"+property+"="+id});
     ids=(result.query?.search||[]).map(r=>r.title);
   }
   const found=await entities(ids.filter(v=>entityId.test(v)));
   const movies=ids.map(id=>found[id]).filter(isFilm).filter(e=>type==="title"||claim(e,type==="imdb"?"P345":"P4947").includes(id));
   if(type!=="title"&&movies.length===1)return detail(movies[0]);
   return {source:"Wikidata",choices:movies.map(e=>({ref:"wiki:"+e.id,title:label(e)||claim(e,"P1476")[0]?.text,year:yearOf(e),description:e.descriptions?.ko?.value||e.descriptions?.en?.value||""}))};
 }
 async function exportedEntity(id){
   const url=new URL("https://www.wikidata.org/wiki/Special:EntityData/"+id+".json");
   const data=await read(url,send);
   const item=data.entities?.[id];
   return isFilm(item)?detail(item):{source:"Wikidata",choices:[]};
 }
 async function recover({type,id}){
   if(type==="wiki")return exportedEntity(id);
   if(type==="title"){
     const lang=/[ㄱ-힣]/.test(id)?"ko":"en";
     const base="https://"+lang+".wikipedia.org";
     const url=new URL("/w/rest.php/v1/search/page",base);
     url.search=new URLSearchParams({q:id,limit:"6"});
     const {pages=[]}=await read(url,send);
     const candidates=pages.filter(p=>p.key && /\b(?:film|movie)s?\b|영화(?!감독|인)/i.test(p.description||""));
     const settled=await Promise.allSettled(candidates.map(async p=>{
       const summary=await read(new URL("/api/rest_v1/page/summary/"+encodeURIComponent(p.key),base),send);
       if(entityId.test(summary.wikibase_item))return {ref:"wiki:"+summary.wikibase_item,title:p.title,description:p.description};
     }));
     const choices=settled.filter(r=>r.status==="fulfilled"&&r.value).map(r=>r.value);
     if(!choices.length&&settled.some(r=>r.status==="rejected"))throw fail("작품 후보 정보를 불러오지 못했습니다.",502);
     return {source:"Wikipedia",choices};
   }
   const property=type==="imdb"?"P345":"P4947";
   const url=new URL("https://query.wikidata.org/sparql");
   url.search=new URLSearchParams({format:"json",query:'SELECT ?item WHERE { ?item wdt:'+property+' "'+id+'" . } LIMIT 1'});
   const result=await read(url,send);
   const key=result.results?.bindings?.[0]?.item?.value?.split("/").pop();
   return entityId.test(key)?exportedEntity(key):{source:"Wikidata",choices:[]};
 }
 return async input=>{
   try{return await primary(input);}
   catch(error){
     if(error.status===429)throw error;
     return recover(input);
   }
 };
}

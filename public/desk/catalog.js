import {wikiReader,classify,entityId,movieId,imdbId} from "./wikidata.js";
import {esc} from "./views.js";
const credits='<details><summary>TMDB 제공 정보</summary><img src="/desk/tmdb-attribution.svg" width="105" alt="TMDB"><p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p></details>';
let latest=0;
export async function catalogLookup(button){
 const editor=document.querySelector("#editor[data-kind=film]"),out=document.querySelector("#lookup-results");
 if(!editor||!out)return;
 const input=document.querySelector("#catalog-query");
 const query=input.value.trim()||editor.elements.imdb.value.trim()||editor.elements.tmdb.value.trim()||editor.elements.title.value.trim();
 const ref=button.dataset.ref;
 if(!query&&!ref){out.textContent="조회할 작품명이나 링크를 입력하세요.";input.focus();return;}
 const run=++latest;
 out.textContent="작품 정보 조회 중…";out.setAttribute("aria-busy","true");
 try{
   const params=new URLSearchParams(ref?{ref}:{q:query});
   let data;
   const response=await fetch("/api/desk?"+new URLSearchParams({lookup:"film",...Object.fromEntries(params)}),{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(45000)});
   data=await response.json().catch(()=>({}));
   if(run!==latest||!out.isConnected)return;
   if([502,503,504].includes(response.status)){
     const [type,id]=ref?.split(":")||[];
     if(ref&&!(type==="wiki"&&entityId.test(id)||type==="tmdb"&&movieId.test(id)||type==="imdb"&&imdbId.test(id)))throw Error("작품을 다시 선택하세요.");
     try{data=await wikiReader(fetch)(ref?{type,id}:classify(query));}
     catch{throw Error("작품 정보 제공처가 응답하지 않습니다. 연결 상태를 확인한 뒤 다시 조회하세요.");}
     if(run!==latest||!out.isConnected)return;
   }else if(!response.ok)throw Error(data.error||"조회하지 못했습니다.");
   const credit=data.source==="TMDB"?credits:"";
   if(data.fields){
     let filled=0;for(const [key,value] of Object.entries(data.fields)){
       const field=editor.elements.namedItem(key);
       if(field&&!field.value.trim()&&value){field.value=String(value);filled++;}
     }
     out.innerHTML='<p><a class="source-link" href="'+esc(data.sourceUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(data.source)+'</a> · '+(filled?'빈 항목 '+filled+'개에 반영했습니다. 확인 후 저장하세요.':'새로 채울 빈 항목이 없습니다.')+'</p>'+credit;
   }else if(data.choices?.length){
     out.innerHTML='<p>'+esc(data.source)+' 검색 결과 · 가져올 작품을 선택하세요.</p><div class="catalog-options">'+data.choices.map(c=>'<button type="button" data-action="lookup-choice" data-ref="'+esc(c.ref)+'">'+esc([c.title,c.year,c.description].filter(Boolean).join(" · "))+'</button>').join("")+'</div>'+credit;
   }else out.innerHTML='<p>'+esc(data.source)+'에서 일치하는 영화를 찾지 못했습니다. 다른 제목이나 작품 링크로 조회하세요.</p>'+credit;
 }catch(err){if(run===latest&&out.isConnected)out.textContent=err.name==="TimeoutError"?"작품 조회 시간이 초과되었습니다. 다시 시도하세요.":err.message;}
 finally{if(run===latest)out.removeAttribute("aria-busy");}
}

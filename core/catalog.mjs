import {wikiReader,classify,read,entityId,movieId,imdbId,fail} from "../public/desk/wikidata.js";
const tmdbBase="https://api.themoviedb.org/3/";
async function tmdbLookup(input,token,send){
 const call=(path,params={})=>{const u=new URL(path,tmdbBase);u.search=new URLSearchParams({language:"ko-KR",...params});return read(u,send,{Authorization:"Bearer "+token});};
 const {type,id}=input;
 if(type==="title"){
   const data=await call("search/movie",{query:id});
   return {source:"TMDB",choices:(data.results||[]).slice(0,10).map(f=>({ref:"tmdb:"+f.id,title:f.title,year:f.release_date?.slice(0,4),description:f.original_title}))};
 }
 let key=id;
 if(type==="imdb"){const result=await call("find/"+id,{external_source:"imdb_id"});key=result.movie_results?.[0]?.id;if(!key)return {source:"TMDB",choices:[]};}
 const f=await call("movie/"+key,{append_to_response:"credits,external_ids"});
 return {source:"TMDB",sourceUrl:"https://www.themoviedb.org/movie/"+key,fields:{title:f.original_title||f.title,year:f.release_date?.slice(0,4),director:f.credits?.crew?.filter(c=>c.job==="Director").map(c=>c.name).join(", ").slice(0,160),genre:f.genres?.map(g=>g.name).join(", ").slice(0,120),country:f.production_countries?.map(c=>c.name).join(", ").slice(0,120),runtime:f.runtime||"",synopsis:f.overview,imdb:imdbId.test(f.external_ids?.imdb_id)?"https://www.imdb.com/title/"+f.external_ids.imdb_id+"/":"",tmdb:"https://www.themoviedb.org/movie/"+key,posterUrl:/^\/[\w.-]+$/.test(f.poster_path||"")?"https://image.tmdb.org/t/p/w500"+f.poster_path:""}};
}
// IMDb's public suggestions identify movie titles independently of Wikidata.
async function imdbLookup({type,id},send){
 const u=new URL("https://v3.sg.media-imdb.com/suggestion/x/"+encodeURIComponent(id)+".json");
 const {d=[]}=await read(u,send);
 const films=d.filter(item=>imdbId.test(item.id)&&(item.qid==="movie"||item.qid==="tvMovie"||item.q==="feature"||item.q==="TV movie"));
 if(type==="title")return {source:"IMDb",choices:films.map(f=>({ref:"imdb:"+f.id,title:f.l,year:f.y}))};
 const movie=films.find(f=>f.id===id);
 if(!movie)return {source:"IMDb",choices:[]};
 const sourceUrl="https://www.imdb.com/title/"+id+"/";
 return {source:"IMDb",sourceUrl,fields:{title:movie.l,year:movie.y,imdb:sourceUrl}};
}
export async function lookupFilm(params,{token="",send=fetch}={}){
 const ref=params.get("ref");
 let input;
 if(ref){
   const [type,id,...extra]=ref.split(":");
   if(extra.length||!(type==="wiki"&&entityId.test(id)||type==="tmdb"&&movieId.test(id)||type==="imdb"&&imdbId.test(id)))throw fail("조회할 작품을 다시 선택하세요.");
   input={type,id};
 }else input=classify(params.get("q"));
 try{
   if(ref&&input.type==="imdb")return await imdbLookup(input,send);
   if(token&&input.type!=="wiki"){
     try{const result=await tmdbLookup(input,token,send);if(result.fields||result.choices.length)return result;}catch{}
   }
   try{return await wikiReader(send)(input);}
   catch(err){
     if(input.type==="title"||input.type==="imdb")return await imdbLookup(input,send);
     throw err;
   }
 }catch(err){if(err.status)throw err;throw fail("외부 작품 정보를 불러오지 못했습니다. 다시 조회하거나 직접 입력하세요.",502);}
}

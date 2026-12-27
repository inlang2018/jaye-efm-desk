import fs from "node:fs";
import crypto from "node:crypto";
const base=new URL("../public/",import.meta.url),dir=new URL("desk/map11-data/",base);
function entry(url){
 const bytes=fs.readFileSync(new URL(url==="/desk"?"desk.html":url.slice(1),base));
 return {path:url,bytes:bytes.length,sha256:crypto.createHash("sha256").update(bytes).digest("hex")};
}
const files=["geometry.json","graph.json","entrances.json","provenance.json"].map(n=>entry("/desk/map11-data/"+n));
const sw=fs.readFileSync(new URL("sw.js",base),"utf8");
const shell=sw.match(/const CACHE="([^"]+)"/)[1];
fs.writeFileSync(new URL("desk/release.json",base),JSON.stringify({shell})+"\n");
const shellFiles=JSON.parse(sw.match(/const files=(\[[^;]+\]);/)[1]).map(entry);
const read=name=>JSON.parse(fs.readFileSync(new URL(name,dir),"utf8"));
const geometry=read("geometry.json"),graph=read("graph.json"),entrances=read("entrances.json");
const coverage=geometry.bbox;
if(!Array.isArray(coverage)||coverage.length!==4||JSON.stringify(coverage)!==JSON.stringify(graph.bbox))throw Error("Map package coverage mismatch");
const geoSource=read("provenance.json");
if(JSON.stringify(geoSource.bbox)!==JSON.stringify(coverage))throw Error("Source extent mismatch");
const bytes=list=>list.reduce((sum,file)=>sum+file.bytes,0);
const records=Object.values(entrances.byVenue);
const graphStatus={nodes:graph.nodes.length,edges:graph.edges.length,verifiedFacilityEntrances:records.filter(e=>e?.status==="VERIFIED"&&e.nodeId!=null).length};
const sizes={shell:bytes(shellFiles),data:bytes(files),total:bytes(shellFiles)+bytes(files)};
const version=crypto.createHash("sha256").update(JSON.stringify([files,shellFiles,coverage])).digest("hex").slice(0,16);
fs.writeFileSync(new URL("manifest.json",dir),JSON.stringify({schema:1,version,coverage,geoSource,graphStatus,sizes,files,shellFiles},null,2)+"\n");
console.log("Map package",version,files.reduce((sum,file)=>sum+file.bytes,0),"bytes");

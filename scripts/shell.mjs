// Derive cache identity and public artifact inventory from tracked inputs.
import {readFileSync,writeFileSync,cpSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import {join,dirname} from "node:path";
const root=join(dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>readFileSync(join(root,p));
const sw=read("sw.js").toString();
const source=read("edition-v34.html").toString();
const assets=[...source.matchAll(/(?:href|src)="((?:css|js|icons)\/[^"]+)"/g)].map(x=>x[1]);
const names=[...new Set(["edition-v34.html",...assets,"js/banks.js","data/words.json","data/crosswords.json","data/connections.json",
  "manifest.webmanifest",...JSON.parse(read("manifest.webmanifest")).icons.map(x=>x.src)])];
const pathOf=x=>x.split("?")[0];
const stamp=createHash("sha256");
for(const name of names)stamp.update(name).update(read(pathOf(name)));
const draft=sw.replace(/const CACHE = .*?;\s*const SHELL = \[[\s\S]*?\];/,
  'const CACHE = "morning-brief-v_DIGEST_";\nconst SHELL = '+JSON.stringify(names.map(p=>"./"+p),null,2)+';');
const version=String(parseInt(stamp.update(draft).digest("hex").slice(0,12),16));
const next=draft.replace("_DIGEST_",version);
if(process.argv.includes("--write"))writeFileSync(join(root,"sw.js"),next);
else if(next!==sw)throw Error("Stale offline shell. Run node scripts/shell.mjs --write");
if(process.argv.includes("--pages")){
  const out=join(root,"_site");
  mkdirSync(out,{recursive:true});
  for(const name of ["index.html","sw.js","data/data.json",...names.map(pathOf)])cpSync(join(root,name),join(out,name));
}
console.log("Offline shell",version,names.length);

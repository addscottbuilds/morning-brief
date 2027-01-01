import {readFile} from "node:fs/promises";
import {setTimeout as sleep} from "node:timers/promises";
import {pathToFileURL} from "node:url";
import "../js/edition-health.js";

export async function verifySite(pageURL,{request=fetch,pause=sleep,read=readFile}={}) {
  const base=new URL(pageURL.replace(/\/?$/,"/"));
  const files=["sw.js","edition-v34.html","index.html","data/data.json"];
  const expected=await Promise.all(files.map(path=>read(new URL("../"+path,import.meta.url),"utf8")));
  const edition=JSON.parse(expected.at(-1));
  for (const delay of [0,5000,15000,30000,45000]) {
    if(delay)await pause(delay);
    try {
      await Promise.all(files.map(async(path,i)=>{
        const url=new URL(path,base);
        url.searchParams.set("release",Date.now());
        const response=await request(url,{cache:"no-store",signal:AbortSignal.timeout(12000)});
        if(!response.ok)throw Error(path+" HTTP "+response.status);
        const content=await response.text();
        if(path==="data/data.json"){
          const data=JSON.parse(content);
          if(MorningBriefEdition.inspect(data).state==="invalid" || Date.parse(data.generatedAt)<Date.parse(edition.generatedAt))
            throw Error("Waiting for verified data");
        }else if(content!==expected[i])throw Error("Waiting for "+path);
      }));
      console.log("Public shell and edition verified");
      return;
    }catch(error){console.warn("Pages check",error.message.slice(0,90));}
  }
  throw Error("Published application did not match the prepared release");
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)await verifySite(process.argv[2]);


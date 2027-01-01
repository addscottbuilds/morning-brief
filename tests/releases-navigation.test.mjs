import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("Recent releases are reachable from Today and More, independently of News",()=>{
 const html=read("edition-v34.html"),js=read("js/edition-app.js"),news=read("js/news-redesign.js");
 assert.ok(html.includes('id="today-releases"'));
 assert.equal((html.match(/data-more-section="releases-section"/g)||[]).length,2);
 assert.ok(html.includes('id="release-board"'));
 assert.ok(js.includes('["releases", () => renderReleases(d.releases)]'));
 assert.ok(!js.includes('releases: key === "entertainment"'));
 assert.ok(news.includes("renderReleaseBoard"));
 assert.ok(js.includes('sectionOrder.push("releases-section")'));
});
test("all new script and stylesheet version paths are covered by offline shell",()=>{
 const html=read("edition-v34.html"),sw=read("sw.js");
 for(const path of ["css/edition.css","css/news-redesign.css","js/story-tools.js","js/edition-app.js","js/news-redesign.js"]){
  const version=html.match(new RegExp(path.replace(".","\\.")+"\\?v=\\d+"))?.[0];
  assert.ok(version&&sw.includes(version),path);
 }
});

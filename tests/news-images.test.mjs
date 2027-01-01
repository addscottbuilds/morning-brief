import test from "node:test";
import assert from "node:assert/strict";
import {newsParser, feedPhotos, attachPhotos} from "../scripts/news-images.mjs";

const host = "https://i.guim.co.uk/";
const link = "https://example.org/article";
const story = (url=link, outlet="Publisher") => ({leadUrl:url, img:null, sources:[{link:url,outlet}]});

test("parse nested Media RSS, preserve credits, signed links and story order", async () => {
  const signed = host + "large.jpg?width=460&signature=" + "z".repeat(520);
  const xml = '<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>News</title><item>' +
    '<media:group><media:content url="'+host+'small.jpg" width="140"/>' +
    '<media:content url="'+signed.replace("&","&amp;")+'" width="460" medium="image">' +
    '<media:credit scheme="urn:ebu">Photograph: A &amp; B</media:credit></media:content></media:group>' +
    '<media:content medium="video" url="'+host+'clip.jpg"/></item></channel></rss>';
  const item = (await newsParser().parseString(xml)).items[0];
  const photos = feedPhotos(item, "Guardian Australia");
  assert.equal(photos.length, 2);
  const a = story(), b = story("https://example.org/another");
  await attachPhotos([a,b], new Map([[link,photos],[b.leadUrl,photos]]));
  assert.equal(a.img,signed);
  assert.equal(a.imgCredit,"Photograph: A & B");
  assert.equal(b.img,null);
});

test("keep an exclusive, prefer useful media listed on the same story and identify its outlet", async () => {
  const a=story(), b=story("https://example.org/unillustrated");
  const small=feedPhotos({thumb:[{$:{url:host+"thumb.jpg",width:90,height:90}}]},"Tech Xplore");
  const source={link:"https://news.mit.edu/related",outlet:"MIT News Research"};
  a.sources.push(source);
  const image="https://news.mit.edu/photo.jpg";
  const large=feedPhotos({enclosure:{url:image,type:"image/jpeg"}},source.outlet);
  await attachPhotos([a,b],new Map([[link,small],[source.link,large]]));
  assert.equal(a.leadUrl,link);
  assert.equal(a.img,image);
  assert.equal(a.imgVia,source.outlet);
  assert.equal(b.img,null);
  assert.equal(b.sources.length,1);
});

test("discard non-images, trackers, unexpected hosts, credentials and oversized URLs", () => {
  for (const bad of ["http://i.guim.co.uk/image.jpg",host+"logo.png",host+"track.gif",
       "https://i.guim.co.uk.evil.example.com/file.png","https://user@i.guim.co.uk/file.jpg",
       "https://i.guim.co.uk:3000/file.jpg","data:,image",host+"x".repeat(2100)]) assert.equal(MBStory.safeImage(bad),"");
  assert.deepEqual(feedPhotos({media:[{$:{url:host+"a",type:"audio/mp3"}},{$:{url:host+"b",width:"1",height:"1"}}]}),[]);
  assert.equal(MBStory.photoSize(host+"file.jpg?s=1",false),host+"file.jpg?s=1");
  const base="https://images.7news.com.au/publication/C-123/pic.png";
  assert.match(MBStory.photoSize(base,false),/imwidth=320/);
  assert.match(MBStory.photoSize(base,true),/imwidth=640/);
  assert.equal(MBStory.photoSize(base+"?s=x",true),base+"?s=x");
  const fox="https://a57.foxnews.com/static.foxnews.com/foxnews.com/content/uploads/2026/10/1200/675/a.jpg?ve=1&tl=1";
  assert.equal(MBStory.photoSize(fox,false),fox.replace("1200/675","343/192"));
});

test("legitimate photo subjects survive without allowing tracking pixels", () => {
  const cdn = "https://cms.interestingengineering.com/wp-content/uploads/2027/01/";
  for (const name of ["employee-tracking-badge.jpg?w=650", "google-pixel-11.webp"]) {
    const url = cdn + name;
    const media = [{$:{url,medium:"image"}}];
    assert.equal(feedPhotos({media},"Interesting Engineering Robotics")[0].url,url);
    assert.equal(MBStory.safeImage(url),url);
    assert.deepEqual(feedPhotos({media:[{$:{url,width:"1",height:"1"}}]}),[]);
  }
  for (const bad of ["tracking/picture.jpg", "pixel.png", "beacon.jpg", "campaign-tracking-pixel.jpg", "news-pixel.png", "tracking-1.png"])
    assert.equal(MBStory.safeImage(cdn + bad),"");
});

test("use the leading Atom figure only, respecting the Verge syndication flag", () => {
  const figure='<figure><img src="https://platform.theverge.com/photo.png?a=1&#038;b=2" data-has-syndication-rights="1" /></figure>';
  assert.equal(feedPhotos({content:figure},"The Verge")[0].url,"https://platform.theverge.com/photo.png?a=1&b=2&w=720");
  assert.deepEqual(feedPhotos({content:figure.replace('="1"','="0"')},"The Verge"),[]);
  assert.deepEqual(feedPhotos({content:"<p>More</p>"+figure},"The Verge"),[]);
  assert.deepEqual(feedPhotos({content:figure},"Other"),[]);
});

test("Good News Network preview lookup is bounded, optional and restricted to the publisher", async () => {
  const origin="https://www.goodnewsnetwork.org/";
  const stories=["wildlife","unavailable","other","fourth","fifth","sixth","seventh","../foo"].map(slug=>story(origin+slug+"/","Good News Network"));
  stories.unshift(story("https://example.org/wildlife/","Good News Network"));
  const image=origin+"wp-content/uploads/2026/12/wildlife.jpg";
  const calls=[];
  await attachPhotos(stories,new Map(),async(url,opts)=>{
    calls.push([url,opts]);
    if(url.includes("unavailable"))throw Error("timeout");
    const photo=url.includes("other")?host+"foreign.jpg":image;
    return new Response('<head><meta content="'+photo+'" property="og:image"></head>',{headers:{"content-type":"text/html"}});
  });
  assert.equal(calls.length,6);
  assert.ok(!calls.some(([url])=>url.includes("seventh")));
  assert.ok(calls.every(([url,opts])=>url.startsWith(origin) && opts.redirect==="error" && opts.signal));
  assert.deepEqual(stories.map(s=>s.img),[null,image,null,null,null,null,null,null,null]);
});

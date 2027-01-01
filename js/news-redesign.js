/* News edition rendering. The core app still owns digest loading and topic selection. */
(function () {
  "use strict";

  const clock = new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
  const relative = new Intl.RelativeTimeFormat("en-AU", { numeric: "always" });
  const releaseGroups = [
    ["movies", "Movies"],
    ["shows", "TV"],
    ["anime", "Anime"],
  ];
  const outletLabels = new Map([
    ["specialist", "Specialist outlet"],
    ["institutional", "Research institution"],
  ]);

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  const safeURL=MBStory.safeURL;
  // A native lazy image on an adjacent swipe page is still "nearby" on
  // mobile. Defer the request itself until its page and card are in view.
  const pending = ".page:not([hidden]):not([inert]) .news-article-image[data-src]";
  function loadImage(image) {
    if (!image.isConnected || !image.matches(pending)) return;
    image.src = image.dataset.src;
    delete image.dataset.src;
  }
  const observer = "IntersectionObserver" in window ? new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      observer.unobserve(entry.target);
      loadImage(entry.target);
    }
  }, {rootMargin: "100px 0px"}) : null;

  function watchImages() {
    observer?.disconnect();
    document.querySelectorAll(pending).forEach(image => observer ? observer.observe(image) : loadImage(image));
  }

  function renderImage(container, story, lead = false) {
    if (!container) return;
    const url = MBStory.safeImage(story?.img);
    const previous = container.querySelector(".news-article-image");
    if (previous && previous.dataset.original === url) return;
    previous?.remove();
    container.classList.toggle("has-image", Boolean(url));
    container.classList.toggle("has-feature", Boolean(url && lead && (!story.imgWidth || story.imgWidth >= 400)));
    if (!url) return;

    const image = make("img", "news-article-image");
    image.alt = "";
    image.width = 480;
    image.height = 270;
    image.loading = "lazy";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    image.dataset.original = url;
    image.dataset.src = MBStory.photoSize(url, container.classList.contains("has-feature"));
    const remove = () => {
      if (image.parentNode !== container) return;
      image.remove();
      container.classList.remove("has-image", "has-feature");
    };
    image.addEventListener("error", () => {
      if (image.src !== url && image.isConnected && navigator.onLine !== false) image.src = url;
      else remove();
    });
    image.addEventListener("load", () => {
      if (image.naturalWidth < 80 || image.naturalHeight < 48) return remove();
      if (image.naturalWidth < 400 || image.naturalHeight > image.naturalWidth) container.classList.remove("has-feature");
      image.classList.add("is-loaded");
      const note = container.closest("article")?.querySelector(".news-image-credit");
      if (note) note.hidden = false;
    }, { once: true });
    image.addEventListener("click", () => container.querySelector("#today-story-link, .news-headline-button")?.click());
    container.append(image);
  }

  function publishedTime(timestamp) {
    const date = new Date(timestamp);
    const time = date.getTime();
    if (!timestamp || !Number.isFinite(time)) return null;

    const minutes = Math.floor((Date.now() - time) / 60000);
    const absolute = clock.format(date);
    let label = absolute;
    if (minutes >= 0 && minutes < 1) label = "Just now";
    else if (minutes >= 1 && minutes < 60) label = relative.format(-minutes, "minute");
    else if (minutes >= 60 && minutes < 1440) label = relative.format(-Math.floor(minutes / 60), "hour");
    else if (minutes >= 1440 && minutes < 10080) label = relative.format(-Math.floor(minutes / 1440), "day");

    const stamp = make("time", "news-story-time", label);
    stamp.dateTime = date.toISOString();
    stamp.title = absolute;
    return stamp;
  }

  function summaryAttribution(story, mode) {
    // Unenriched stories keep a null comparison flag even in a partly generated edition.
    return story.generated ? "Generated summary" : "Publisher excerpt";
  }

  function summaryBlock(story, mode) {
    const block = make("div", "news-summary");
    block.append(
      make("p", "news-attribution", summaryAttribution(story, mode)),
      make("p", "news-summary-copy", story.summary),
    );
    return block;
  }

  function sourceItem(source, key) {
    const item = make("li", "news-source-item");
    const url = safeURL(source.link);
    const row = make(url ? "a" : "div", "news-source-row");
    if (url) {
      row.href = url;
      row.target = "_blank";
      row.rel = "noopener noreferrer";
      row.dataset.newsFocus = key + ":source:" + url;
    }

    const metadata = make("span", "news-source-meta");
    metadata.append(make("span", "news-source-name", source.outlet || "Source"));
    const lean = outletLabels.get(source.lean);
    if (lean) {
      const side = make("span", "news-outlet-label", lean);
      side.dataset.lean = source.lean;
      metadata.append(side);
    }
    if(source.kind && source.kind!==lean)metadata.append(make("span","",source.kind));
    const time=publishedTime(source.ts);if(time)metadata.append(time);
    row.append(metadata);
    if (source.title) row.append(make("span", "news-source-title", source.title));
    item.append(row);
    return item;
  }

  function coverageBlock(story, sources, mode, key, includeSummary) {
    if (!includeSummary && !sources.length) return null;

    const details = make("details", "news-coverage");
    details.dataset.newsDetail = key;
    let label = "Read the summary";
    if (sources.length > 1) label = "Compare " + sources.length + " sources";
    else if (sources.length) label = includeSummary ? "Read summary and source" : "View source";
    const trigger = make("summary", "", label);
    trigger.dataset.newsFocus = key;
    details.append(trigger);

    const body = make("div", "news-coverage-body");
    if (includeSummary) body.append(summaryBlock(story, mode));

    if (sources.length>1) {
      const same=sources.every(x=>x.title===sources[0].title);
      body.append(make("p","news-coverage-note",same?"These outlets use the same headline.":"Compare the original headlines and reporting dates below."));
    }

    if (sources.length) {
      const list = make("ul", "news-sources");
      list.setAttribute("aria-label", "Coverage and original links");
      sources.forEach(source => list.append(sourceItem(source, key)));
      body.append(list);
    }

    if (story.imgVia && MBStory.safeImage(story.img)) {
      const via = "Image via " + story.imgVia;
      const note = make("p", "news-coverage-note news-image-credit", story.imgCredit ? via + " · " + story.imgCredit : via);
      note.hidden = true;
      body.append(note);
    }
    details.append(body);
    return details;
  }

  function storyCard(story, { index, topic, mode, newIds, openDetails }) {
    const card = make("article", "news-article");
    if (story.id != null) card.dataset.newsStoryId = String(story.id);
    const lead = index === 0;
    if (lead) card.classList.add("is-lead");
    const sources = Array.isArray(story.sources) ? story.sources.filter(source => source && typeof source === "object") : [];
    const key = topic+":"+MBStory.key(story);
    card.dataset.readKey=MBStory.key(story);

    const metadata = make("div", "news-story-meta");
    if(story.catchUp)metadata.append(make("span","news-story-time","Earlier this week"));
    else if (newIds?.has(story.id)) metadata.append(make("span", "news-story-new", "New"));
    const main=MBStory.primary(story);
    const label=[main?.outlet,story.kind||main?.kind].filter(Boolean).join(" · ");
    if(label)metadata.append(make("span","story-origin",label));
    const time = publishedTime(story.leadTs||story.ts);
    if (time) metadata.append(time);
    if (metadata.hasChildNodes()) card.append(metadata);

    const body = make("div", "news-article-body");
    const copy = make("div", "news-article-copy");
    const headline = make("h2", "news-headline");
    headline.id = "news-headline-" + index;
    headline.tabIndex = -1;
    headline.dataset.newsFocus = key + ":headline";
    card.setAttribute("aria-labelledby", headline.id);
    const coverage = coverageBlock(story, sources, mode, key, !lead && Boolean(story.summary));
    if (coverage) {
      coverage.id = "news-coverage-" + index;
      coverage.open = openDetails.has(key);
      coverage.firstElementChild.setAttribute("aria-describedby", headline.id);
      const button = make("button", "news-headline-button", story.headline);
      button.type = "button";
      button.dataset.newsFocus = key + ":headline-button";
      button.setAttribute("aria-controls", coverage.id);
      const syncExpanded = () => button.setAttribute("aria-expanded", String(coverage.open));
      syncExpanded();
      button.addEventListener("click", () => {
        coverage.open = !coverage.open;
        syncExpanded();
      });
      coverage.addEventListener("toggle", syncExpanded);
      headline.append(button);
    } else {
      headline.textContent = story.headline;
    }

    copy.append(headline);
    if (lead && story.summary) copy.append(summaryBlock(story, mode));
    renderImage(body, story, lead);
    body.append(copy);
    card.append(body);
    if (story.directive || MBStory.directive(story.headline)){
      const note=make("p","news-coverage-note","Dated report · Check current local advice. ");
      const link=make("a","","VicEmergency ↗");
      link.href="https://emergency.vic.gov.au/respond/";link.target="_blank";link.rel="noopener noreferrer";
      note.append(link);card.append(note);
    }
    if (coverage) card.append(coverage);
    return card;
  }

  function releaseRatings(item,key) {
    if (Array.isArray(item.ratings)) return item.ratings.filter(r=>r && typeof r.source==="string" && typeof r.type==="string" &&
      typeof r.score==="number" && Number.isFinite(r.score) && r.score>=0 &&
      [10,100,"percent"].includes(r.scale) && r.score<=(r.scale==="percent"?100:r.scale));
    // Cached editions predate the multi-source schema.
    return typeof item.rating==="number"&&Number.isFinite(item.rating)?
      [{source:key==="anime"?"AniList":"IMDb",type:key==="anime"?"Anime community":"Audience",score:item.rating,scale:10}]:[];
  }
  function releaseScore(r) {
    return r.scale==="percent"?r.score+"%":(r.scale===10?r.score.toFixed(1):String(r.score))+"/"+r.scale;
  }
  function releasePanel(releases, openDetails) {
    if (!releases || typeof releases !== "object") return null;
    // Old cached editions must not reintroduce the previous popular/old
    // backfill. Apply the same 30-day window on the Melbourne calendar.
    const dateParts=new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Melbourne",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const part=key=>dateParts.find(p=>p.type===key).value;
    const today=part("year")+"-"+part("month")+"-"+part("day");
    const cutoff=new Date(Date.parse(today)-29*86400000).toISOString().slice(0,10);
    const dateLabel=new Intl.DateTimeFormat("en-AU",{month:"short",day:"numeric",timeZone:"UTC"});
    const groups=releaseGroups.map(([key,label])=>[key,label,(Array.isArray(releases[key])?releases[key]:[])
      .filter(item=>item?.title && /^\d{4}-\d{2}-\d{2}$/.test(item.released||"") && item.released>=cutoff && item.released<=today && Number.isFinite(Date.parse(item.released)))
      .sort((a,b)=>b.released.localeCompare(a.released)).slice(0,5)]);
    const panel = make("section", "news-releases");
    const title = make("h2", "news-release-heading", "Recently Released");
    title.id = "news-releases-title";
    panel.setAttribute("aria-labelledby", title.id);
    panel.append(title,make("p","news-release-intro","Premiered in the past 30 days · newest first"));

    panel.append(make("p","news-release-source","Catalogue premieres · Australian availability unconfirmed"));
    const jumps=make("nav","brief-jumps");jumps.setAttribute("aria-label","Skip to a release group");
    panel.append(jumps);
    const board = make("div", "news-release-groups");
    for (const [key, label, items] of groups) {
      const group = make("div", "news-release-group");
      group.dataset.releaseKind=key;
      const heading=make("h3","",label);heading.tabIndex=-1;
      group.append(heading);
      const jump=make("button","",label+" · "+items.length);jump.type="button";
      jump.onclick=()=>{heading.focus({preventScroll:true});heading.scrollIntoView({block:"start"});};
      jumps.append(jump);
      if(releases.sourcesFailed?.includes(key)&&items.length)group.append(make("p","news-release-empty","Last available catalogue · Source unavailable"));
      if(!items.length)group.append(make("p","news-release-empty",releases.sourcesFailed?.includes(key)?"Release provider unavailable.":"No verified recent premieres."));
      items.forEach((item, index) => {
        if (!item?.title) return;
        const details = make("details", "news-release-item");
        const detailKey = "release:" + key + ":" + (item.imdbId||item.anilistId||item.title);
        details.dataset.newsDetail = detailKey;
        details.open = openDetails.has(detailKey);
        const trigger = make("summary");
        trigger.dataset.newsFocus = detailKey;
        const name = make("span", "news-release-name", item.title);
        name.append(make("span","news-release-date",dateLabel.format(new Date(item.released))));
        const ratings=releaseRatings(item,key);
        const summaryRatings=make("span","news-release-ratings");
        if(!ratings.length)summaryRatings.append(make("span","news-release-unrated","No rating available"));
        for(const r of ratings){
          const badge=make("span","news-release-score");
          badge.append(make("span","news-release-rating",releaseScore(r)),make("span","news-release-rating-label",r.source+" · "+r.type));
          summaryRatings.append(badge);
        }
        name.append(summaryRatings);
        trigger.append(name);
        const description = make("div", "news-release-description");
        if (Array.isArray(item.genres) && item.genres.length) {
          description.append(make("p", "news-release-genres", item.genres.join(", ")));
        }
        if(item.overview)description.append(make("p","",item.overview));
        const href=/^tt\d+$/.test(item.imdbId)?"https://www.imdb.com/title/"+item.imdbId+"/":
          Number.isInteger(item.anilistId)?"https://anilist.co/anime/"+item.anilistId:null;
        if(href){
          const link=make("a","",item.imdbId?"View on IMDb ↗":"View on AniList ↗");
          link.href=href;link.target="_blank";link.rel="noopener noreferrer";description.append(link);
        }
        if(ratings.length){
          const evidence=make("ul","news-release-rating-sources");
          for(const r of ratings){
            const row=make("li");const url=safeURL(r.url);
            const label=r.source+" · "+(r.metric||r.type);
            if(url && !["Metacritic","Rotten Tomatoes"].includes(r.source)){const link=make("a","",label);link.href=url;link.target="_blank";link.rel="noopener noreferrer";row.append(link);}
            else row.append(make("span","",label));
            if(Number.isInteger(r.count)&&r.count>0)row.append(make("span",""," · "+r.count.toLocaleString("en-AU")+" ratings"));
            if(r.via)row.append(make("span",""," · via "+r.via));
            evidence.append(row);
          }
          description.append(evidence);
        }
        details.append(trigger, description);
        group.append(details);
      });
      board.append(group);
    }
    panel.append(board, make("p", "news-release-source", "Audience and anime community ratings are user scores. Rotten Tomatoes shows the share of positive reviews. Metacritic uses a weighted critic score."));
    const credit=make("p","news-release-source");
    if(groups.some(([key,,items])=>items.some(item=>releaseRatings(item,key).some(r=>r.source==="TVmaze")))){
      const tv=make("a","","TVmaze");tv.href="https://www.tvmaze.com/api";tv.target="_blank";tv.rel="noopener noreferrer";
      const license=make("a","","CC BY-SA 4.0");license.href="https://creativecommons.org/licenses/by-sa/4.0/";license.target="_blank";license.rel="noopener noreferrer";
      credit.append(tv,document.createTextNode(" rating data (selected and reformatted) is licensed under "),license,document.createTextNode(". "));
    }
    if(groups.some(([key,,items])=>items.some(item=>releaseRatings(item,key).some(r=>r.via==="OMDb")))){
      const od=make("a","","OMDb");od.href="https://www.omdbapi.com/";od.target="_blank";od.rel="noopener noreferrer";
      const license=make("a","","CC BY-NC 4.0");license.href="https://creativecommons.org/licenses/by-nc/4.0/";license.target="_blank";license.rel="noopener noreferrer";
      credit.append(od,document.createTextNode(" rating data via "),license,document.createTextNode("."));
    }
    if(credit.childNodes.length)panel.append(credit);
    if(releases.ratingProviders?.omdb==="not configured")panel.append(make("p","news-release-source","Critic-rating feed not connected yet."));
    return panel;
  }

  function renderReleaseBoard({list,releases}) {
    const openDetails=new Set(Array.from(list.querySelectorAll("details[open][data-news-detail]"),d=>d.dataset.newsDetail));
    const focused=list.contains(document.activeElement)?document.activeElement.dataset.newsFocus:"";
    const panel=releasePanel(releases,openDetails);
    if(panel)list.replaceChildren(panel);
    else list.replaceChildren(make("h2","","Recently Released"),make("p","muted-cell","No recent releases are available in this edition."));
    if(focused)Array.from(list.querySelectorAll("[data-news-focus]")).find(el=>el.dataset.newsFocus===focused)?.focus({preventScroll:true});
    return Object.fromEntries([...list.querySelectorAll("[data-release-kind]")].map(el=>[el.dataset.releaseKind,el.querySelectorAll(".news-release-item").length]));
  }

  const topicState=new Map();
  function render({ list, status, category, mode, newIds, releases }) {
    const topic = category?.key || "";
    const stories = Array.isArray(category?.stories)
      ? category.stories.filter(story => typeof story?.headline === "string" && story.headline.trim())
      : [];

    // Preserve disclosures and focus when a background check refreshes the same topic.
    const unchangedTopic = list.dataset.newsTopic === topic;
    if(list.dataset.newsTopic)topicState.set(list.dataset.newsTopic,new Set(Array.from(
      list.querySelectorAll("details[open][data-news-detail]"),x=>x.dataset.newsDetail)));
    const openDetails=topicState.get(topic)||new Set();
    const focused = unchangedTopic && list.contains(document.activeElement)
      ? document.activeElement.dataset.newsFocus
      : "";

    list.dataset.newsTopic = topic;
    list.dataset.newsState = stories.length ? "ready" : "empty";
    const content = document.createDocumentFragment();
    if (!stories.length) {
      content.append(make("p", "news-empty-state", category
        ? "No stories in this topic for this edition."
        : "This edition has no stories yet."));
    }
    stories.forEach((story, index) => content.append(storyCard(story, { index, topic, mode, newIds, openDetails })));
    const releaseSection = releasePanel(releases, openDetails);
    if (releaseSection) content.append(releaseSection);
    list.replaceChildren(content);
    watchImages();

    if (focused) {
      const match = Array.from(list.querySelectorAll("[data-news-focus]")).find(item => item.dataset.newsFocus === focused);
      match?.focus({ preventScroll: true });
    }
    if (status) {
      const noun = stories.length === 1 ? "story" : "stories";
      const label = category?.key === "top" ? "top " + noun
        : noun + (category?.label ? " in " + category.label : "");
      status.textContent = stories.length ? stories.length + " " + label : "No stories";
    }
  }

  function showUnavailable({ list, status }) {
    list.dataset.newsState = "unavailable";
    list.replaceChildren(make("p", "news-empty-state", "The news digest couldn’t load. Try again above."));
    watchImages();
    if (status) status.textContent = "News unavailable";
  }

  function openStory(storyId) {
    if (storyId == null) return false;
    const list = document.getElementById("news-list");
    if (!list) return false;
    const card = Array.from(list.querySelectorAll("[data-news-story-id]"))
      .find(article => article.dataset.newsStoryId === String(storyId));
    const headline = card?.querySelector(".news-headline");
    if (!headline) return false;
    headline.focus({ preventScroll: true });
    card.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
    return true;
  }

  window.MorningBriefNews = { render, renderReleaseBoard, showUnavailable, openStory, summaryAttribution, renderImage, watchImages };
})();

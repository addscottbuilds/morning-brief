# Edition operations

## Publishing

The Pages build copies the generated shell inventory, the starter, the worker and the current edition into a clean checkout's _site directory. A preparation step records the commit and digest hash. A moving main invalidates the candidate before each promotion attempt. Retry a transient outage with the same artifact. A superseded build must yield to the newer revision. For a rollback, restore a coherent reader, its worker imports and compatible banks, regenerate the shell and keep the newest compatible data.

A refresh job has nine minutes for data collection and publication. Its lock is released before Pages deployment or the notification wait. The Pages and notification jobs each have a separate lock. The manual notification check uses a fake sender. A real send still needs the verified public issue, a morning window and the daily guard. Never publish a subscription. The acceptance marker cannot make delivery exactly once if GitHub fails after push acceptance.

Cloudflare deploys separately from Pages. Its entry point imports the same edition contract as the reader, so bundle it with the repository checkout. Check the timer and GitHub job summaries for 14 mornings before revising the schedule. Record the 06:25 target, 07:00 health result, ready time, source failures and push acceptance separately. Review a missed target before considering another dispatch.

## Editorial checks on 2 January 2027

The reader labels a card New only when it was absent from the device's previous brief and the reader has not already seen or opened it. The build uses a separate daily comparison for ranking. It takes the last available edition when the Melbourne date changes, or the existing edition on the first upgrade. Holding the same comparison throughout the day prevents the hourly refreshes from swapping yesterday’s headlines back to the front. A repeat can still qualify. Recent leads with changed numbers or outcome words can move up. These are heuristics, and a reworded article may still need editorial review.

In a local replay of the same 537 feed items against the 1 January afternoon edition, the old rules selected 43 stories with 24 repeated events. The revised selection had 48 stories with 21 repeated events. The single-publisher count went from 37 to 42. Good News went from one new selection plus two dated catch-ups to seven selections without catch-ups. It now uses the earlier-week list only when no unseen qualifying outcome is available. The replay used a new feed capture, so the counts differ from the published 6.16 am issue.

The existing feeds supplied the additional conservation, school and community stories. No new publisher was needed. The Optimist Daily feed still had the same two qualifying December stories in the 2 January sample. For the next review compare distinct outcomes over several days, rebroadcasts, source availability and photo failures.

## Source decisions on 1 January 2027

This is an operating inventory. Availability and permission are separate questions. Current public history can outlive the in-app retention periods. Existing access to unofficial sources remains a dependency that needs review before broader distribution.

| Provider | Current use and fallback | Further review |
| --- | --- | --- |
| News feeds in scripts/build-data.mjs | Date, headline, publisher, type and direct link. Descriptions inform selection in memory. Digests omit excerpts and include an optional publisher image URL, outlet and supplied credit. Good News remembers up to 160 hashed links for seven days. Other desks compare up to 160 hashed reports against a daily snapshot for at most 48 hours. | Check each publisher's public display and archival terms. Clear model use separately before enabling an outlet. Preserve reporting and institution labels. |
| News photography in scripts/news-images.mjs | Use media from a listed report after selection. For up to six selected Good News Network stories (three requests at a time) without feed images, read only the first 64 KiB of the article head with a five-second timeout and no redirects. The reader requests photos directly from known hosts as cards approach the viewport, without a referrer. Unavailable photos collapse to text. | GitHub Pages is public. Review image rights and credits before broader use. The publisher may see the reader’s IP. No image files are committed or added to the offline shell. |
| [Open-Meteo](https://open-meteo.com/en/terms) and [BigDataCloud](https://api.bigdatacloud.net/data/reverse-geocode-client) | Named weather credit, last forecast locally, town search or rounded position. Reverse lookup follows an explicit device request. | Retain the non-commercial scope. Recheck consent and attribution before expanding use. |
| [Yahoo](https://legal.yahoo.com/au/en/yahoo/terms/otos/index.html) and ESPN | Dated market snapshot in the edition, on-device sports lookups, last successful league results in memory. | Unofficial interfaces. No guaranteed quota or redistribution grant assumed. Avoid expanding polling or storing sports archives. |
| Cinemeta and [IMDb](https://origin-help.imdb.com/article/imdb/general-information/can-i-use-imdb-data-in-my-software/G5JTRESSHJBBHTGX) | Premiere dates, genres, identifiers and audience scores. No synopsis or artwork in new data. Carry successful groups for less than seven days during a failure, inside the 30-day window. | Review catalogue reuse and score display rights. Confirm Australian release dates independently. |
| [TVmaze](https://www.tvmaze.com/api), [AniList](https://docs.anilist.co/guide/terms-of-use), [OMDb](https://www.omdbapi.com/) | Linked source identity and separate metrics when available. Unrated titles stay visible. OMDb is optional. | Maintain source credit, review share-alike and caching conditions, and check third-party score permissions. A configured key alone is insufficient evidence of publication rights. |
| [OzBargain](https://www.ozbargain.com.au/feed) | Link and community scores. Expired items disappear on both build and read. On failure retain the earlier check for less than 48 hours. | No expanded scraping or inferred expiry. |
| Lessons and games | Local authored lessons, optional pronunciation and existing game dictionaries. New crossword grids use the repository's word bank and rewritten clues. | Review original dictionary provenance before redistributing the standalone lists. Review the schedule at least 30 days before it ends. |

## Feed trials

Run `node scripts/build-data.mjs --compare-feeds` locally to compare each trial with the same control pool. This does not write an edition, send a notification or make model requests. It reports links added and displaced, corroborating reports, latency and failures. Keep trial output private.

On 1 January the 43-card control gained two new Good News selections in place of catch-up stories with [Optimist Daily](https://www.optimistdaily.com/feed/). [TechCrunch AI](https://techcrunch.com/category/artificial-intelligence/feed/) replaced one AI story with a retrospective. Neither is enabled for publication. Over 14 working days look for at least three worthwhile unique additions or repeated missing context on major stories. Reject feeds that routinely displace stronger reporting or lack a suitable grant. Recheck [TechCrunch terms](https://techcrunch.com/rss-terms-of-use/) and [Optimist terms](https://www.optimistdaily.com/terms-and-conditions-2/) before adoption.

## Verification

Run the README checks on a fresh checkout. The browser suite uses only loopback app assets, simulated provider responses and test reminders. Inspect the installed iPhone separately for safe areas, VoiceOver, speech, background wake and notification permission. Compare warm, offline and cold first useful render on the same hardware and investigate repeatable increases over 15%. No one-run timing is a performance guarantee.


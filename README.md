# Morning Brief

A personal daily-brief PWA for the iPhone home screen. Fully standalone — no
paid services required once deployed to GitHub Pages.

**Sections:** GPS-local weather with rain chart (Open-Meteo) · ASX/FX watchlist
+ big-mover board (Yahoo Finance) · cross-spectrum news digest with genre tabs
and narrative-split detection · sport scores, fixtures and ladders (AFL,
Premier League, cricket, BBL and F1 — ESPN) · word of the day with a definition, example and pronunciation audio ·
OzBargain deals sheet (pull down) · time-sensitive countdowns · focus
checklist · daily Wordle, 5×5 mini crossword and Connections.

## How it works

- The **app** is static (HTML/CSS/JS + service worker). Weather is fetched
  live on-device using the phone's location.
- A **GitHub Actions workflow** (`.github/workflows/refresh.yml`) pulls market
  prices and RSS news, clusters matching stories, and publishes
  `data/data.json`. It accepts manual dispatch and has a GitHub cron fallback.
- With an optional `ANTHROPIC_API_KEY` repo secret, Claude writes neutral
  summaries and flags stories where left/right coverage genuinely diverges
  (who believes what + common ground). Without it, the digest still works with
  clustered headlines grouped by outlet lean. The news builder considers all recent
  editorial stories, groups articles only when event details agree across every
  member, then curates a readable shortlist by freshness, topic relevance,
  impact and independent coverage. The reading budget expands on busy news days
  rather than filling a fixed quota on quiet days.
- Puzzles are fully offline: answers rotate daily through a pre-shuffled
  Wordle list, a validated bank of 5×5 word squares (`data/crosswords.json` —
  every row *and* column is a real word), and a Connections bank
  (`data/connections.json`) assembled from a curated category set with a
  uniqueness proof per puzzle.

## Deploy (once)

1. Create a GitHub repo and push this directory:
   ```
   gh repo create morning-brief --public --source . --push
   ```
2. Enable Pages with GitHub Actions as the source (the deploy workflows upload
   a Pages artifact — no branch build): repo → Settings → Pages → Source:
   "GitHub Actions". Or:
   ```
   gh api repos/{owner}/morning-brief/pages -X POST -f build_type=workflow
   ```
3. (Optional) Add the `ANTHROPIC_API_KEY` secret for AI news summaries:
   repo → Settings → Secrets and variables → Actions.
4. On the iPhone: open `https://<user>.github.io/morning-brief/` in Safari →
   Share → **Add to Home Screen**. Allow location when asked.

## Daily publication checks

The daily refresh validates the candidate before overwriting `data/data.json`.
It requires a current Sydney preparation time, a market list and at least one
readable news headline. Before writing to main, the refresh checks for a newer
valid edition and retries a concurrent write without merging generated JSON.
A superseded run skips its own deployment. After Pages deploys, the same workflow reads the public
digest up to four times. Only a readable current edition at least as new as
the build lets the workflow continue to an eligible notification.

Run the offline checks with `node --test tests/publication.test.mjs`.

## Cloudflare timer trial

The scheduled-only Worker under `.github/morning-brief-timer/` checks
at 6:15, 6:40, 7:05 and 7:30 am Sydney, logs a publication/notification
health check at 7:00 am, and refreshes hourly at 8–11 am. It only
dispatches if data needs updating or today's notification remains pending;
it skips if another refresh is running or queued. Sydney daylight saving
is handled by checking the local time of each UTC cron tick.

Both Pages workflows retry a failed deployment twice (30 and 90 second
delays), reusing the prepared artifact. The daily workflow checks the
published edition, and the push script verifies it again before delivery.
The 6:00–11:30 am notification window allows recovery until late morning.
`.github/last-push` records only a push service acceptance, while
`.github/last-push-error` records a daily terminal configuration/subscription
failure. Temporary failures remain eligible for another run. Re-enable
notifications and update the subscription secret if it expires; to retry
immediately on that same day, remove the error marker after repair.
A push acceptance is not proof of iPhone delivery, and a crash between
acceptance and committing the marker can still cause a duplicate.

Store a fine-grained GitHub token scoped to this repository with **Actions
read and write** as the encrypted Worker secret `GITHUB_ACTIONS_TOKEN`.
Deploy to the selected personal Cloudflare account with:

```sh
node --test tests/publication.test.mjs tests/push.test.mjs .github/morning-brief-timer/worker.test.mjs
npx wrangler@4.159.0 deploy --config .github/morning-brief-timer/wrangler.jsonc
```

Use Worker logs to check the 7:00 am result, notification status, token-expiry warnings (if GitHub returns the expiry header), and match dispatch run IDs to
GitHub's refresh, Pages deploy, and notification jobs. To pause the trial,
remove the Worker's Cron Triggers. GitHub's scheduled refreshes remain
available during the trial.

## Local development

```
npm install
node scripts/build-data.mjs     # rebuild data/data.json
node scripts/validate-puzzles.mjs
npx serve .                     # then open http://localhost:3000
```

The local app uses the checked-in digest. On a phone, swipe between **News**,
**Today**, and **Games**, or tap their labels. **More** holds Markets, Deals,
Data status, and Settings. Use Settings to change appearance or the Today
section order. A saved edition includes its original preparation time.

The Games lobby shows progress from the same daily games. The extra
Connections challenge is a separate practice board that resets on reload.

The redesigned interface lives in `edition-v34.html`. The root document keeps
the previous interface available until the new service worker has cached the
entire new shell. The worker then serves the redesigned edition at the same
root URL. Test the installed iPhone app and an interrupted upgrade before
changing this fallback or retiring its assets.

## Customising

Everything personal lives in `js/config.js`: fallback city, countdown
deadlines/targets, and the puzzle epoch. News feeds and market symbols are at
the top of `scripts/build-data.mjs`.

### Market and sports dashboards

Markets shows a compact pulse (ASX 200, S&P 500, Nasdaq, AUD/USD) and
individual ETF cards with price changes, 30-calendar-day charts, and a 52-week
range. Week/month/YTD figures compare the last reported quote with the prior
available exchange session at the relevant calendar cutoff; they are price
changes, not dividend-adjusted total returns. Quote times and optional regular
session hours are source-provided, not a live-status guarantee. Big movers
remain below the watchlist.

Sports defaults to a compact overview of each league's latest result, live
match or next fixture, plus today's local-time agenda. Direct league buttons
switch into full scorecards without scrolling past other leagues. A local-only follow-team selector uses the currently available team names; Sydney Swans is the initial AFL favourite. A league
with no matches remains available as an explicitly empty selection. Existing
BBL last-two/next-two results remain, with live games separately shown when
the dedicated source reports them. Match details remain available on tap.

### Word of the day

The original word rotation in `data/wotd-words.json` now has one concise,
authored lesson per word in `data/wotd-lessons.json`. The Melbourne date
selects the same word throughout the day. Meaning, part of speech and an
example are available without any dictionary request; related words and
selected word origins appear in the detail view. Online dictionary lookup
only adds optional pronunciation metadata; the existing device voice is
the fallback. Test the full rotation with `node --test tests/word-of-day.test.mjs`.

### News curation

The six news tabs are Top, Politics, AI, Tech, Business and Good News. AI covers models and the industry; Tech covers engineering, physical sciences and other technology. Eleven specialist and institutional feeds broaden engineering coverage. Recently Released is a separate Today/More shortcut with films, TV and anime, independent of the news feed. Titles must have a verified premiere date within the last 30 Melbourne calendar days; newest first, up to five per group, without popular backfill. IMDb and AniList user scores are shown independently of TVmaze audience scores (exact IMDb-ID match), with vote counts where provided. Optional repository secret `OMDB_API_KEY` enables additional IMDb, Rotten Tomatoes critic-positive percentage and Metacritic critic Metascore via the OMDb API; no credentials are sent to browsers or data files. Missing ratings never exclude a recent title. TVmaze rating data is selected and reformatted under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) with [TVmaze attribution](https://www.tvmaze.com/api); OMDb data is [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) for this non-commercial project. See the [AI and engineering coverage audit](docs/science-ai-coverage-2026-12-31.md).

News stories are clustered across all feeds before curation. Top takes priority, then Good News and the best-fit specialist tabs. Each event is shown once, with additional publisher coverage retained within the card. Good News focuses on genuinely uplifting concrete developments and remarkable achievements from regular reporting and three dedicated feeds. Distressing incidents, crime, disaster rescues and celebrity/cast reunions cannot qualify merely because a headline or excerpt contains positive words. A distressing report anywhere in the matched story cluster vetoes Good News without blocking other eligible tabs. Current positive stories are preferred, with a seven-day fallback on quiet days and no negative filler. The main-page sports scores and fixtures are unchanged. The [multi-day curation audit](docs/news-curation-audit-2026-12-30.md) documents the category-specific editorial criteria and replay results; the [December 31 follow-up](docs/news-refinement-2026-12-31.md) records later editorial regression cases and identical-input replay. For a reproducible local comparison, set `NEWS_REPLAY_FILE=/tmp/news-capture.json` for a build and run `node scripts/replay-news.mjs /tmp/news-capture.json` with the same input under each policy.

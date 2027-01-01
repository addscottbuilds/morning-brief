# Morning Brief

A personal daily-brief PWA for the iPhone home screen. Fully standalone — no
paid services required once deployed to GitHub Pages.

Start on Today for Melbourne weather, your priorities, a lead story and the word of the day. Swipe or tap for News and Games. More opens your planner, markets, sport, recent releases, deals, settings and data status.

## How it works

- The reader uses static HTML, CSS and JavaScript. Today's edition and the three daily games work offline after a successful install. Open-Meteo receives a rounded location. A device location request and reverse geocoding require an explicit action. Melbourne is the fallback and Settings supports an Australian suburb search.
- GitHub Actions builds and validates the daily digest. The Pages workflows publish the files selected by `scripts/shell.mjs`. They guard against superseded releases and check the public shell and digest after promotion.
- News uses source headlines, timestamps and links. Single-source reports can lead. Open a story to compare the actual reports. Optional summaries require all of `ANTHROPIC_API_KEY`, `COMPARISON_MODEL` and a comma-separated `COMPARISON_OUTLETS` allowlist with permission for processing. A rejected or missing summary leaves the original links intact.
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
3. On iPhone open the site in Safari and choose Share → Add to Home Screen. Notification subscription is opt-in. For private enrolment copy the subscription only to its intended secret store. Never put it in a ticket, message or source file.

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
npm ci --ignore-scripts
node --test tests/*.test.mjs .github/morning-brief-timer/worker.test.mjs
node scripts/validate-puzzles.mjs
node scripts/shell.mjs --write
node scripts/shell.mjs --pages
CHROME_PATH="$(command -v google-chrome)" node tests/reader-browser.mjs
python3 -m http.server --directory _site 3000
```

Run `node scripts/build-data.mjs` separately to rebuild the digest. Regenerate and commit `sw.js` whenever shell assets or puzzle banks change. The check without `--write` fails on a stale revision. The browser tests use a loopback server, test weather and intercepted external requests.

The local app uses the checked-in digest. On a phone, swipe between **News**,
**Today**, and **Games**, or tap their labels. **More** holds Markets, Deals,
Data status, and Settings. Use Settings to change appearance or the Today
section order. A saved edition includes its original preparation time.

The Games lobby shows progress from the same daily games. The extra
Connections challenge is a separate practice board that resets on reload.

The root presents a lightweight starter until the offline shell is ready. A direct route remains available if registration stalls. The installed app keeps the newest readable edition across updates. Check the timestamp in More → Data status.

## Personal settings

Use More → Coming up to add, change or complete a reminder. A device with a previous v57 cache may offer a one-time import or discard option. Saved plans, reading history, progress and settings belong to that browser profile. Clearing website data can remove them. The new default configuration is empty. Existing historical Git commits and previously cached copies remain unchanged.

### Release checklist

See [Release and source checks](docs/edition-operations.md) for deployment boundaries, provider decisions and trial criteria.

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
switch into full scorecards without scrolling past other leagues. The team selector includes the AFL roster between rounds. Favourites stay on the device. A league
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

Stories are clustered before curation. Reports of customer data exposure can share one card when the headlines identify the same single victim and the reports are within 36 hours. Overlapping multi-company roundups compete for one slot without sharing source attribution. Each build logs possible duplicates across tabs and unusually concentrated Top topics (at least four stories and 40% of Top). These warnings are for review and never block publication.

A bounded record of hashed source links keeps recurring Good News items out of the fresh list for up to seven days. Earlier highlights can appear with a dated label. “Since your last brief” uses only local history. Clear it in Settings.

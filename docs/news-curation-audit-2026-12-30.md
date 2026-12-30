# Multi-day editorial replay — 30 December 2026

Compared the deployed PR #9 policy with the proposed category-specific policy on **ten identical candidate pools spanning nine Melbourne dates**. These contain 3,495 article observations (articles can recur across overlapping windows), not 3,495 independently distinct events. The 24 December archive includes the 603-card uncapped edition. Other historical pools reconstruct the available articles from archived editions up to the chosen edition timestamp, using the outlet's feed section and the existing 48-hour window (seven days only for the dedicated positive feeds). They are **partial** historical inputs: previous filtering removed articles before they were archived, cluster timestamps are approximations for individual linked reports, and pre-28 December archives did not yet include the dedicated Good News feeds. No later-day articles are used in an earlier replay. The December 30 raw-feed capture is a full set of eligible RSS articles from available feeds, frozen once and evaluated under both policies. This is a comparative editorial audit, not a measure of the truth of each article or a statistically independent accuracy test. Three earlier snapshots (20, 22 and 27 December) were separately checked and exposed further coverage gaps before the final replay.

## Results

Counts in order Top / Politics / Tech / Business / Good News / Entertainment. No forced padding.

| AEDT edition | Candidate articles | Old filter | Revised filter |
|---|---:|---|---|
| 20 Dec 10:00 (cbcaa60) | 280 | 12/7/8/7/1/6 | 12/4/8/7/1/6 |
| 22 Dec 10:00 (6c24faa) | 280 | 12/7/8/7/0/6 | 13/7/8/4/0/6 |
| 24 Dec 07:12 (8d19e24) | 847 | 13/7/8/7/1/6 | 13/7/8/7/1/6 |
| 25 Dec 10:00 (e36c6ba) | 589 | 13/7/8/7/1/6 | 12/7/8/7/1/6 |
| 26 Dec 10:00 (91fdfa4) | 161 | 13/7/8/7/0/6 | 13/5/8/6/0/6 |
| 27 Dec 10:00 (0b9c291) | 167 | 12/7/8/7/1/6 | 12/5/8/3/0/6 |
| 28 Dec 10:00 (e2912d4) | 169 | 12/7/8/7/6/6 | 12/5/8/5/6/6 |
| 29 Dec 10:00 (d1ee95c) | 177 | 12/7/8/7/7/6 | 13/4/8/7/7/6 |
| 30 Dec 11:09 (be53874) | 214 | 13/7/8/7/7/6 | 12/6/8/7/7/6 |
| 30 Dec raw capture 11:20 | 611 | 12/7/8/7/7/6 | 12/7/8/7/7/6 |

435 → 411 total cards across the replays; 226 selected headlines/category placements were new or rerouted. Both versions had 47 on the identical current full input; 30 of the revised placements were new or rerouted. These are selection changes, not an asserted 52% accuracy improvement. Shorter historical specialist tabs often reflect partial archives and the deliberately higher quality threshold.

## Editorial findings

- **Top:** Recent isolated accidents, celebrity tributes, consumer promotion and routine sports reports previously displaced material public developments. The new scoring gives more weight to concrete policy, safety warnings, household economics, significant science and international events; local relevance and scale are bonuses rather than a free pass. Actual fresh replacements include changes to 2027 rules, Victorian public transport savings, and restoration of ISS cooling. A serious region-wide public safety event remains eligible.
- **Politics:** Separate legislation, government decisions, polling and diplomatic responses from scandal framing, individual court disputes and unrelated business/entertainment reporting. Keep Australia prominent without filtering out major overseas decisions.
- **Tech:** Remove sales/promotions and celebrity anecdotes that happen to mention AI. Include engineering/science outcomes beyond AI, privacy and cyber breaches: reported discoveries involving fish-cell lasers, impact-resistant hydrogel, and earlier detection of heart inflammation. Single-publisher advances still qualify.
- **Business:** Prioritise economic decisions, household costs, industry developments, company earnings and consumer implications; suppress celebrity personal bankruptcy and competing views of the same daily ASX session. Real business impact matters more than a dollar sign or a company name.
- **Good News:** Retain the full negative-context veto from PR #9. Recover concrete progress missed by the earlier positive vocabulary: new low-cost newborn incubators, reduced radiation exposure from a CT design, record volunteering and community accessibility/charity outcomes. Prefer recent measured achievements over filling the tab with older stories. Some early historical dates are empty because the dedicated feeds did not yet exist in the archive.
- **Entertainment:** Prioritise actual release/renewal dates, substantial viewing and box-office milestones, and industry developments. Keep significant anime announcements but use soft theme diversity to avoid a wall of minor cast, theme-song or episode updates.
- **Cross-tab:** Preserve Top-first and existing source links. Suppress narrowly evidenced same-event duplicate cards, including named storm updates and specific breaches; do not conflate all storms, all cyber incidents or distinct policy responses with a similar subject.

## Reproduce future comparisons

Capture a full input in a local development run, without extra writes in normal scheduled builds:

```sh
NEWS_REPLAY_FILE=/tmp/news-capture.json npm run build-data
node scripts/replay-news.mjs /tmp/news-capture.json
```

Use the same capture under the previous version and a proposed version for a fair comparison. The replay script makes no network requests, does not modify the digest or publish anything, and verifies canonical article links do not appear on multiple displayed cards. An opt-in capture contains RSS titles and excerpts; retain it locally only as needed for the test.

The final policy is still rule-based: topical ambiguity, imperfect feed excerpts, topic-desk overlap and missing feeds can affect results. It cannot guarantee editorial judgment or read every article in full. Continue to prefer fewer genuinely worthwhile cards over filling the reading budget.

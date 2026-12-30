# December 31 editorial follow-up

The December 30 manual edition passed its checks, but subsequent ordinary
refreshes exposed classification and event-matching errors. We corrected
the recurring cases rather than increasing the reading budget.

## Corrections

- Ranked fictional book/TV recommendations and year-end listicles are not
  actual geopolitical or technological developments. Personal anecdotes,
  routine sports highlights and private pundit reactions do not qualify for
  Top merely because they mention major public issues.
- Retail promotion headlines cannot enter Tech or link two unrelated products
  solely because they share the same shop and holiday sale. Routine
  market wraps and labour-market reporting mentioning AI do not become
  technology articles; editorially meaningful business coverage remains
  eligible. Personal scandals and nontechnical recruitment ads are not
  technology developments.
- Explicit championship/world-record achievements and substantive engineering,
  research, privacy and public-impact reporting remain eligible even from one
  source. Forecast-only technology stories have lower priority.
- National New Year rule roundups are suppressed as repeat cards (state-specific
  policy remains independent). Two reports on Anthropic's withdrawn
  fraud-prevention tracking test can be grouped on specific evidence of the
  same test, retaining both source links. No generic company or topic merging.

## Verification

The exact same complete captured candidate input (597 feed articles, 27/30
feeds available) was replayed before/after at the same timestamp. There were
541 initial clusters, 540 after the new specific event match. Selection
changed from 46 cards to 45: Top 12→12, Politics 6→5, Tech 8→8, Business 7→7,
Good News 7→7, Entertainment 6→6. All seven Good News selections stayed the
same. Top removed the expatriate anecdote, routine cricket recap and retailer
taunt; Tech removed the TV recommendation, celebrity gossip, retrospective
lists and nontechnical job ad. More substantive engineering and privacy
reports took the available places; Anthropic's two reports now appear once
with two publisher links. Politics was allowed to be shorter.

Three partial reconstructions of the already selected source articles from
December 30 12:31, December 31 08:00 and 08:26 AEDT (52, 54 and 52 source
articles) verified that the known false positives stop qualifying for the
wrong desks. These are **not historical full feed replays**: missing
candidate articles cannot backfill the reconstructed pools. A fresh full
build with the improved selection produced 45 cards across all six categories
and passed the edition verifier. Each replay also checks canonical source
links for repeats.

This is targeted regression testing, not a guarantee of perfect editorial
judgment or source availability. Source snippets remain incomplete.

# AI and engineering coverage, 31 December 2026

The six news tabs are now Top, Politics, AI, Tech, Business and Good News.
AI covers model releases, computing hardware for AI, AI research, application
updates, the industry and its policy/security issues. Tech covers other
technology including engineering, materials, energy, physics, robotics,
space, electronics and digital security. Applied AI used to solve a physical
engineering problem can remain Tech; models/algorithms themselves are AI.
Top retains priority; a story is not repeated between tabs. Quiet desks are
not padded merely to meet a target.

Eleven public specialist and institutional RSS feeds were added: Interesting
Engineering Energy and AI/Robotics, IEEE Spectrum, Phys.org Physics and Space
Exploration, Tech Xplore Spotlight/Energy/Materials/Robotics, MIT News Research,
and NASA JPL. Feed availability was checked with the actual RSS parser. The
Science X sister outlets and multiple topical feeds from the same publisher
do not count as independent publishers. Specialist and institutional source
labels describe source types rather than political lean. New feed excerpts and
links are used without republishing images.

Selection prioritizes observed advances, demonstrations and measurements
over aspirational claims and sponsored content. The catalogues from Cinemeta
and AniList are preserved separately in Today and More, including ratings
when available and expandable synopses. Prior Today ordering is preserved.

## Verification

At 09:00 Melbourne time, the build successfully fetched 33 of 36 feeds (three
Age feeds returned HTTP 403). All 11 new feeds loaded. In the captured pool,
568 article observations included 52 from the added sources. Replaying the
final policy produced 44 cards: Top 12, Politics 5, AI 5, Tech 8, Business 7,
Good News 7. This includes the SWORD fusion-materials plasma test, 25 MW
offshore wind turbine, 4D nanoplastic holography, NASA heat shield, humanoid
robot, stretchable gold electrodes, space mission and AI-assisted flight
turbulence forecasting. Model/industry stories now have separate space.

For comparison, the prior policy on the same input restricted to previously
available sources (516 articles, not a complete historic archive) yielded
eight Tech cards including four AI-centred reports and no SWORD report.
The new sources and split enable different coverage while keeping the size
of the brief bounded. This is a single-date field check, not proof of future
source availability or selection quality. A repeated Anthropic privacy story
from the initial build was identified, clustered with the same-event news
reports, and replayed successfully into Top with three source links.

All 123 unit tests passed, the edition verifier passed, and the browser
preview at 390px verified the new tabs, all headlines, three release groups
(five titles each), synopsis disclosure, ratings when present, both routes,
existing preference migration, and no uncaught JavaScript errors. No changes
to the published data are included in this pull request.

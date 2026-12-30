# Recently Released: distinct rating sources

The release date remains the selection criterion. New titles are eligible even
with no ratings and are never replaced by old rated content. Ratings are not
averaged. The card lists source, score, scale and rating population; details
link to source information and show the number of ratings when provided.
IMDb and TVmaze are audience scores; AniList represents its anime community.
A Rotten Tomatoes Tomatometer percentage is positive critic reviews, not an
average score. Metacritic's critic Metascore remains on its original /100
scale. The source label never suggests these measures are interchangeable.

## Live provider check (31 December, Melbourne)

- The three new TV titles had empty IMDb values in both Cinemeta catalogue
  and individual metadata. Exact IMDb-ID lookup at TVmaze returned ratings
  for Harry Potter (7.5/10) and Pride and Prejudice (6.7/10). Timberlake
  remained genuinely unrated there.
- AniList returned scores and rating counts (Spirit Circle 76/100, 413
  ratings; Disney Twisted-Wonderland 69/100, 150; DemVAMPS 66/100, 134).
  The newest elf-series premiere still had no rating.
- Kitsu returned no rating for the matched anime; the Jikan API returned
  HTTP 503 for all four requests. Neither was added.
- OMDb supports title IDs and requires a private API key. Optional
  `OMDB_API_KEY` in GitHub Actions secrets enables its IMDb, Rotten Tomatoes
  and Metacritic results. No key was available or used during this check;
  the exact typed score parser and frontend were verified with synthetic
  fixtures only. Never publish the fixture ratings as real.
- TMDB is another promising community score source with vote counts, but
  requires its own developer key and attribution. It was not integrated.

The fresh build retains 12 titles and shows real ratings for 8, up from 6.
TVmaze rating data is selected and reformatted under CC BY-SA 4.0; links and
license are visible. OMDb derived data (if enabled) is marked with its
CC BY-NC 4.0 license. The original scores are retained independently.

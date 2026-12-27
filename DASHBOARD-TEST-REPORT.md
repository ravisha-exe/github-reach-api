# GitHub Reach API dashboard verification

Updated December 27, 2026.

- Live profile lookup: https://githubapi.devhubx.workers.dev/?user=ravisha-exe
- Browser visually verified: 21 public repositories and clickable profile/repository links, 365 contribution cells, 94 contributions, 20 active days, 2-day current streak, and 3-day longest streak at time of test.
- Changing year to 2025 returned 365 cells, 1 contribution, 1 active day. A separate leap-year profile check returned 366 cells.
- Selected actual calendar day exposed exact count and a source GitHub link; clicked a repository to verify its dashboard, README, languages and detail tabs.
- 16 automated tests passed, including calendar completeness, authoritative total verification, credential isolation, browser redirect and raw JSON compatibility.
- GitHub data changes over time; observed values are a snapshot, not hardcoded.
- Cloudflare production retains both OAuth app secret bindings. Calendar scraping uses only public profile HTML and does not transmit credentials.

- Final live collection: 19/19 HTTP requests returned 200; 38/38 assertions passed, zero failures. Average 721 ms in this run.
- Published HTML, CSS and JavaScript matched local source byte-for-byte.

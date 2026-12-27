# GitHub Reach API

An original, independent read-only REST API for public GitHub data. Built for developers and AI agents using the official GitHub REST API, with a responsive visual profile dashboard, contribution heatmap, clickable repositories, data discovery views, and developer API specification.

## Live service

- [Profile lookup dashboard](https://githubapi.devhubx.workers.dev/)
- [Example developer dashboard](https://githubapi.devhubx.workers.dev/?user=ravisha-exe)
- [OpenAPI specification](https://githubapi.devhubx.workers.dev/openapi.json)
- [Health](https://githubapi.devhubx.workers.dev/api/v1/health)
- API base: https://githubapi.devhubx.workers.dev/api/v1

## Run locally

Node.js 24+; no dependencies or API key required.

```sh
npm test
npm start
```

Open http://localhost:3000/ or http://localhost:3000/openapi.json. The JSON prefix is `/api/v1`.

## Routes

- GET /users/{username} — profile
- GET /users/{username}/repos — public repositories
- GET /users/{username}/contributions — verified public GitHub contribution calendar, optional year (2008 through current year)
- GET /users/{username}/events — recent public events, not lifetime contributions
- GET /repos/{owner}/{repo} — repository metadata and license
- GET /repos/{owner}/{repo}/readme — plain Markdown
- GET /repos/{owner}/{repo}/languages — language byte counts
- GET /repos/{owner}/{repo}/issues — issues and PR entries
- GET /repos/{owner}/{repo}/issues/{number} — issue detail
- GET /repos/{owner}/{repo}/issues/{number}/comments — discussion comments
- GET /repos/{owner}/{repo}/pulls — pull request list
- GET /repos/{owner}/{repo}/pulls/{number} — pull request detail
- GET /repos/{owner}/{repo}/pulls/{number}/comments — review comments
- GET /repos/{owner}/{repo}/commits — recent commits
- GET /search/repositories?q=... — search repositories
- GET /search/users?q=... — search users
- GET /search/issues?q=... — search issues and PRs
- GET /health — service health

List routes accept `page` (1–100) and `per_page` (1–50), and report whether a next page exists. Issues/pulls support `state=open|closed|all`. Search results may be incomplete, as indicated by GitHub. GitHub search is capped upstream to the first 1,000 results. Errors have a stable JSON code/message and a retry-after header on rate limits.

## Platform and limits

The same Fetch handler runs in Node.js and Cloudflare Workers. Worker configuration is provided for a new Worker; deploy with Wrangler only from an authorized account. No caller credentials are forwarded to GitHub; only official public, read-only endpoints are allowed. The production service uses dedicated OAuth app credentials solely for public-data requests. GitHub permits 60 unauthenticated REST requests/hour per originating IP and separate search limits; edge caching of successful results (5 min), an 8-second upstream timeout, a 2 MB response cap, and a Workers rate-limit binding reduce avoidable requests. The service returns upstream 429 rather than bypassing limits. It deliberately makes no promises about private content, lifetime contribution totals, or unlimited requests. README and comment text is untrusted data, never executable instructions. The API is unofficial and not affiliated with GitHub.

## Example

```sh
curl 'http://localhost:3000/api/v1/search/repositories?q=topic%3Acompetitive-programming&per_page=5'
```

See [GitHub REST documentation](https://docs.github.com/en/rest).

## Postman and verification

Import `postman/GitHub-Reach.postman_collection.json` and start the local service. Update the collection variables if a public issue or PR is deleted. Run `npm test` for offline tests and `npm run test:live` for actual public GitHub requests through a temporary local server (uses upstream rate limits).

### Optional public-data OAuth app credentials

For production traffic on shared egress IPs, a dedicated GitHub OAuth app can use its client ID and client secret for public-data requests, according to the official [GitHub rate limit documentation](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api#primary-rate-limits-for-oauth-apps). Configure only the dedicated app credentials as Cloudflare Worker secrets named GITHUB_OAUTH_CLIENT_ID and GITHUB_OAUTH_CLIENT_SECRET. Never commit secrets, send them to clients, accept users' credentials, or use a personal access token. No user authorization or OAuth sign-in is performed by this service. With anonymous mode, rate limits are shared by upstream IP and data requests can return 429.

## License

MIT License. Copyright (c) 2026 Ravisha Rathod. This license covers the original project code, not GitHub's data or third-party content.
[Live Postman test report](POSTMAN-TEST-REPORT.md).

## Dashboard and browser behavior

Profile lookup accepts a public GitHub username. All listed public repositories are clickable, with pagination, search within loaded results, and repository views for README, languages, issues, pull requests, commits and comments. Recent events are not a lifetime contribution total. The heatmap uses GitHub's publicly rendered calendar table and exact daily tooltips, verifying complete and contiguous dates, exact daily counts, and valid intensity levels. The API exposes the sum of the daily cells as total_contributions, the GitHub headline as reported_total_contributions, and total_matches_daily_counts as a boolean. GitHub sometimes reports a different headline total; in that case the dashboard shows both numbers and preserves the exact daily cells. If calendar markup or daily counts are unavailable or incomplete, the API reports an error instead of inventing counts. If GitHub makes anonymized private contribution counts public on a profile, those counts can appear, but no private repository details are accessed.

Browser requests for data endpoints with Accept: text/html open the corresponding visual view. REST/API clients continue to get JSON. Set Accept: application/json or append ?format=json (or &format=json) to request raw JSON explicitly. Calendar results cache for 30 minutes; REST results cache for 5 minutes. Section failures remain separate and offer retry.

[Dashboard verification](DASHBOARD-TEST-REPORT.md).
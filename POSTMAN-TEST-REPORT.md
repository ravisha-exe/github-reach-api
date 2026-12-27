# GitHub Reach API verification

Verified December 27, 2026.

- Live API: https://githubapi.devhubx.workers.dev/api/v1
- 17 live HTTP requests; all HTTP 200.
- 34 Postman/Newman assertions; 34 passed, 0 failed.
- Mean response time: 754 ms (one run from the test computer, including network).
- 13 offline automated tests passed, covering request validation, public-only routing, cache, upstream 429, timeouts, response bounds, and optional dedicated app authentication.
- Cloudflare production settings confirmed two secret_text bindings for the dedicated OAuth app. Neither value is in the repository.
- Before enabling app authentication, anonymous shared-IP requests received GitHub HTTP 429. The deployed public-data app credentials resolved that observed issue. GitHub and Cloudflare limits continue to apply.

The test collection is in postman/GitHub-Reach.postman_collection.json.
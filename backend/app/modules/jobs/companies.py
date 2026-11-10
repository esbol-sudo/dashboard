"""Company job boards polled via public ATS APIs (no auth, no scraping).

Board tokens verified 2026-11-10. A dead token only logs a warning, so the list can
grow freely. Add companies you care about - the board token is the last part of
the careers URL (boards.greenhouse.io/<token>, jobs.lever.co/<token>,
jobs.ashbyhq.com/<token>).
"""

GREENHOUSE = [
    # infra / devtools / cloud
    "cloudflare", "datadog", "gitlab", "mongodb", "elastic", "grafanalabs", "fastly",
    "okta", "tailscale", "launchdarkly", "pagerduty", "newrelic", "circleci", "chainguard",
    "cockroachlabs", "planetscale", "vercel", "netlify", "coreweave", "databricks",
    "abnormalsecurity", "twilio",
    # product / fintech / consumer
    "stripe", "airbnb", "dropbox", "discord", "figma", "coinbase", "robinhood", "reddit",
    "pinterest", "instacart", "lyft", "affirm", "brex", "samsara", "gusto", "asana",
    "squarespace", "roblox", "carta", "chime", "duolingo", "sofi", "flexport", "mercury",
    "upstart", "verkada", "scaleai", "anthropic",
    # aerospace / defense / hardware (big infra teams, TX presence)
    "spacex", "andurilindustries", "apptronik",
    # Austin-based
    "arrivelogistics", "homeward", "zenbusiness",
]  # fmt: skip

LEVER = ["palantir", "zoox", "spotify", "outreach"]

ASHBY = [
    "clickhouse", "supabase", "openai", "ramp", "replit", "railway", "posthog", "modal",
    "render", "linear", "notion", "vanta", "zapier", "sentry", "cursor",
]  # fmt: skip

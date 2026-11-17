"""Company job boards polled via public ATS APIs (no auth, no scraping).

Board tokens verified 2026-11-10 and 2026-11-17. A dead token only logs a warning, so
the list can grow freely. Add companies you care about - the board token is the last
part of the careers URL (boards.greenhouse.io/<token>, jobs.lever.co/<token>,
jobs.ashbyhq.com/<token>).
"""

GREENHOUSE = [
    # infra / devtools / cloud
    "cloudflare", "datadog", "gitlab", "mongodb", "elastic", "grafanalabs", "fastly",
    "okta", "tailscale", "launchdarkly", "pagerduty", "newrelic", "circleci", "chainguard",
    "cockroachlabs", "planetscale", "vercel", "netlify", "coreweave", "databricks",
    "abnormalsecurity", "twilio",
    "cribl", "honeycomb", "jfrog", "sumologic", "buildkite", "backblaze", "wasabi",
    "purestorage", "rubrik", "zscaler", "pingidentity", "bitwarden", "fivetran",
    "starburst", "dremio", "singlestore", "yugabyte", "neo4j", "togetherai", "workato",
    "celonis", "dataiku", "sigmacomputing", "mixpanel", "braze", "klaviyo", "intercom",
    "smartsheet", "boxinc", "airtable", "attentive", "salesloft", "everlaw", "relativity",
    # product / fintech / consumer
    "stripe", "airbnb", "dropbox", "discord", "figma", "coinbase", "robinhood", "reddit",
    "pinterest", "instacart", "lyft", "affirm", "brex", "samsara", "gusto", "asana",
    "squarespace", "roblox", "carta", "chime", "duolingo", "sofi", "flexport", "mercury",
    "upstart", "verkada", "scaleai", "anthropic",
    "block", "toast", "doordashusa", "billcom", "tripactions", "justworks", "betterment",
    "bitgo", "gemini", "fireblocks", "ripple", "consensys", "oscar", "peloton", "nextdoor",
    "faire", "ziprecruiter", "coursera", "twitch", "roku", "epicgames", "riotgames",
    "mozilla", "wikimedia",
    # aerospace / defense / autonomy / hardware (big infra teams, TX presence)
    "spacex", "andurilindustries", "apptronik", "waymo", "nuro", "lucidmotors", "epirus",
    "axon",
    # Austin-based
    "arrivelogistics", "homeward", "zenbusiness", "alertmedia",
]  # fmt: skip

LEVER = [
    "palantir", "zoox", "spotify", "outreach", "coupa", "jumpcloud", "matchgroup", "hive",
    "ro",
]  # fmt: skip

ASHBY = [
    "clickhouse", "supabase", "openai", "ramp", "replit", "railway", "posthog", "modal",
    "render", "linear", "notion", "vanta", "zapier", "sentry", "cursor",
    "temporal", "airbyte", "infisical", "warp", "resend", "1password", "snyk", "plaid",
    "benchling", "watershed", "zip", "multiverse", "ashby", "harvey", "decagon", "sierra",
    "writer", "perplexity", "cohere", "elevenlabs", "character", "pika",
    # GPU clouds / inference: infra-heavy
    "crusoe", "lambda", "baseten", "fireworks",
]  # fmt: skip

# ruff: noqa: E501  (template prose; line breaks are part of the text)
"""Talk tracks for each interview stage after the recruiter screen.

Written for Senior DevOps / SRE / Platform roles. [Brackets] are notes to replace with
your own stories and numbers; {{placeholders}} are filled in the UI.
"""

HIRING_MANAGER = "hiring_manager"
TECHNICAL = "technical"
BEHAVIORAL = "behavioral"
FINAL = "final"
OFFER = "offer"

STAGE_SCRIPTS: list[tuple[str, str, str]] = [
    # ------------------------------------------------------------ hiring manager
    (
        HIRING_MANAGER,
        "What the hiring manager is checking",
        """The HM call (30–60 min) answers one question: "Will this person solve my team's problems without much hand-holding?"

They listen for:
- Scope: have you owned platforms/systems end to end, not just tickets?
- Judgment: trade-offs, prioritization, saying no.
- Impact in numbers: reliability, speed, cost.
- How you work with developers, on-call, incidents.
- Motivation: why this team, why now.

Prepare before the call:
1. Re-read the job post: write down their 3 biggest problems (stack, scale, pain).
2. Map one story from your experience to each problem.
3. Look up the HM on LinkedIn: background, team size, recent posts or talks.
4. Have 3–4 questions ready (see "Questions to ask the hiring manager").""",
    ),
    (
        HIRING_MANAGER,
        "Tell me about yourself (HM version, 2 minutes)",
        """\"I'm a {{headline}} with [N] years building and running cloud infrastructure. Most recently at [company] I owned [the Kubernetes platform / CI/CD / observability stack] for [N] engineering teams and [scale: services, clusters, requests].

Three things I'm proud of there:
- [Platform win: e.g. moved [N] services to EKS with Terraform + Argo CD; deploys went from [X] to [Y].]
- [Reliability win: e.g. introduced SLOs and alert hygiene; pages down [X]%, MTTR from [X] to [Y].]
- [Cost/efficiency win: e.g. right-sizing and spot; [X]% lower AWS bill.]

I'm looking for a team where the platform is treated as a product, and from what I've read, {{company}} is [their challenge from the job post], which is exactly the kind of work I want to do next."

Rule: present → past highlights → why this role. Tie the last sentence to THEIR problem.""",
    ),
    (
        HIRING_MANAGER,
        "Walk me through a platform you built or own",
        """Structure (5–7 min, draw it if video):
1. Context: company, teams served, scale, what was broken before.
2. Architecture: cloud accounts/regions, clusters, networking, IaC layout, CI/CD flow, secrets, observability.
3. Your role: what YOU decided and built vs. the team.
4. Key trade-off: [e.g. one cluster per env vs. per team; Argo CD vs. Flux; Terraform modules vs. Crossplane] and why.
5. Results in numbers: [deploy frequency, lead time, incidents, cost, onboarding time].
6. What you'd do differently now.

Be ready for follow-ups: "How did developers onboard?", "How did you handle upgrades?", "What broke in production?".""",
    ),
    (
        HIRING_MANAGER,
        "How do you prioritize platform work?",
        """\"I treat the platform as a product with internal customers. I keep a backlog fed by three sources: incidents and on-call pain, developer feedback (surveys, office hours, support tickets), and company goals like cost or compliance.

I rank by impact on reliability and developer time saved versus effort, and reserve roughly [20–30]% for toil reduction and upgrades so the platform doesn't rot. For example, [story: you chose X over Y because data showed Z, result].

When stakeholders disagree, I make the trade-off visible: what we gain, what slips, and let the owner of the goal decide.\"""",
    ),
    (
        HIRING_MANAGER,
        "How do you work with developers who resist the platform?",
        """\"Mandates don't work well for platforms; making the right way the easy way does. I start by understanding why they resist: missing features, slower workflow, or no trust yet.

At [company], [team] didn't want to move to [the new CI/CD / Kubernetes]. I [paired with them on the first migration / built a golden-path template / added the feature they needed], and measured the result: [their deploy time / incidents]. After that, they [became advocates / helped onboard other teams].

I also keep escape hatches documented, so teams with special needs aren't blocked.\"""",
    ),
    (
        HIRING_MANAGER,
        "Thank-you note after the HM call",
        """Hi {{interviewer_name}},

Thanks for the conversation today about the {{role}} role. I especially enjoyed hearing about [specific challenge they mentioned]. It's close to what I did at [company], where [one-line relevant result].

I'm excited about the chance to help the team with [their priority]. Looking forward to the next steps.

Best,
{{full_name}}""",
    ),
    # ------------------------------------------------------------ technical / system design
    (
        TECHNICAL,
        "System design: framework for any infra question",
        """Use the same 6 steps every time (45–60 min):

1. Clarify (5 min): users, traffic (RPS, peak), data size, latency/availability targets, regions, compliance, budget. Write the numbers down.
2. High-level design (10 min): draw the request path: DNS → CDN/WAF → LB → compute → cache → DB/queues. Say what each box is for.
3. Deep dive (15–20 min): pick the parts they care about: scaling, data, deployments, multi-region, security.
4. Reliability (5–10 min): SLOs, failure modes (AZ/region loss, dependency down, bad deploy), how you detect and recover.
5. Operations: IaC, CI/CD and rollout strategy (canary/blue-green), observability (metrics, logs, traces, alerts on SLOs), on-call.
6. Trade-offs and next steps: cost vs. availability, what you'd do with more time.

Say your thinking out loud. Ask "Does this match what you had in mind, or should I go deeper on X?" every 10 minutes.""",
    ),
    (
        TECHNICAL,
        "Live troubleshooting: how to think out loud",
        """\"Let me scope it first": who is affected (all users / one region / one service), since when, what changed (deploys, config, infra, traffic).

Then go layer by layer and say each step:
1. Golden signals on dashboards: latency, traffic, errors, saturation.
2. Recent changes: deploy history, feature flags, Terraform applies.
3. Dependencies: DB connections, cache, DNS, third-party status.
4. The host/pod: `kubectl get pods`, `describe`, events, logs, OOMKilled, restarts, node pressure.
5. Network: DNS resolution, security groups/NetworkPolicy, LB health checks, TLS.

Mitigate first (rollback, scale out, fail over), root-cause second. End with: "After it's stable I'd write a blameless postmortem and add an alert/test so we catch it earlier."

If you don't know a command: say what you'd look for and where.""",
    ),
    (
        TECHNICAL,
        "Deep dive on your own project",
        """They'll pick something from your resume and go 3–4 levels deep. For each project, prepare:

- The diagram you can draw in 2 minutes.
- Why each tool was chosen and what the alternatives were.
- Numbers: scale, cost, SLOs, before/after.
- The hardest bug or incident and how you found it.
- What you'd change today.
- Security: IAM boundaries, secrets, network isolation.

Phrase for gaps: "I didn't own that part directly; [name/team] did. What I know is [X], and here's how I'd approach it: [Y]." Never bluff.""",
    ),
    (
        TECHNICAL,
        "Coding/scripting round tips (Python, Bash, Go)",
        """Typical tasks: parse logs and count/aggregate, call an API with retries, rotate/clean files, simple concurrency, write a small CLI.

1. Repeat the task and ask about input size, format and edge cases.
2. Write the simplest working version first, then improve.
3. Use standard library: Python `collections.Counter`, `re`, `json`, `subprocess`, `argparse`; Bash `set -euo pipefail`, `awk`, `sort | uniq -c`.
4. Mention production concerns: error handling, retries with backoff, timeouts, logging, idempotency, tests.
5. Talk while typing. Silence is the most common reason for a weak score.""",
    ),
    (
        TECHNICAL,
        "Questions to ask the technical interviewer",
        """- What does a typical change look like from commit to production here?
- How many clusters/accounts do you run, and how are they managed (Terraform, Crossplane, CDK)?
- What's the most painful part of the current setup?
- How do you handle secrets, and how is access to production granted?
- What does your observability stack look like, and do you alert on SLOs?
- How much time goes to toil vs. project work?""",
    ),
    # ------------------------------------------------------------ behavioral
    (
        BEHAVIORAL,
        "STAR answer template",
        """Situation (15 sec): company, team, what was at stake.
Task (15 sec): what YOU were responsible for.
Action (60–90 sec): 3–4 concrete steps, "I" not "we". Include one decision and why.
Result (15–30 sec): numbers + what you learned or changed afterwards.

Keep 6–8 stories ready; each can answer several questions:
1. Big production incident you led
2. Platform/migration you drove
3. Conflict or disagreement with a peer or manager
4. A mistake you made
5. Influencing without authority
6. Tight deadline / prioritization
7. Mentoring or raising the bar for the team
8. Cost or efficiency win""",
    ),
    (
        BEHAVIORAL,
        "Tell me about a major incident you handled",
        """S: "[Company], [time]. [Service] went down / degraded for [N] users during [peak/event]."
T: "I was [on-call / incident commander]."
A: "I [declared the incident and set up a channel], [checked dashboards and saw X], [correlated with a deploy/config change], [mitigated by rollback/failover/scale-out] in [N] minutes. I kept stakeholders updated every [15] minutes."
R: "Service restored in [N] minutes. In the blameless postmortem we found [root cause]; I [added a canary/alert/test/runbook], and we haven't had a repeat since."

Interviewers want: calm, structured mitigation first, communication, and a systemic fix.""",
    ),
    (
        BEHAVIORAL,
        "Tell me about a conflict / disagreement",
        """S: "[Peer/manager/dev team] wanted [X]; I believed [Y] because [risk/data]."
T: "We needed a decision before [deadline]."
A: "I [asked to understand their constraints first], [gathered data: benchmark / cost estimate / incident history], [proposed a small experiment or a compromise], and [agreed on who decides]."
R: "[Outcome]. Even when it went their way, [what you learned]. Our working relationship [improved / stayed strong]."

Never make the other person the villain. Show you can disagree and commit.""",
    ),
    (
        BEHAVIORAL,
        "Tell me about a mistake / failure",
        """S: "At [company], I [made a change: e.g. applied a Terraform plan / rotated a cert / changed a config] that caused [impact]."
T: "It was my change, so I owned the fix and the follow-up."
A: "I [noticed/was alerted], [rolled back in N minutes], [told the team right away]. Then I [added a guardrail: plan review, policy check, staged rollout, automated test]."
R: "[No repeat since / the guardrail caught N similar issues]. I learned [lesson: e.g. to treat infra changes like code deploys, with canaries]."

Pick a real mistake with a real fix. "I work too hard" answers lose points.""",
    ),
    (
        BEHAVIORAL,
        "Influence without authority / driving a migration",
        """S: "We needed [N] teams to move from [old system] to [new platform], and none of them reported to me."
T: "I owned the migration plan and the deadline."
A: "I [wrote a one-page RFC with the why and the cost of not moving], [migrated a friendly pilot team first and published the results], [built tooling/docs so each migration took hours, not weeks], [tracked progress on a shared dashboard]."
R: "[N/N] teams migrated by [date]; [old system] was shut down, saving [$X / hours]."
""",
    ),
    # ------------------------------------------------------------ final round
    (
        FINAL,
        "Final round: what's different",
        """Final rounds (director/VP, skip-level, bar raiser, team-fit panel) check:
- Senior judgment: you see the business impact of infra decisions (cost, risk, speed).
- Ownership and leadership without a title: mentoring, raising standards, driving cross-team work.
- Culture and values fit: read the company values page and map one story to each value.
- Consistency: they may re-ask earlier questions. Same stories, same numbers.

Prepare:
1. A 1-minute "why {{company}}" that mentions their product and their infra challenge.
2. 2 stories about business impact (money saved, revenue protected, faster delivery).
3. Questions about strategy and the team's future (see the questions script).""",
    ),
    (
        FINAL,
        "Why {{company}}? (final-round version)",
        """\"Three reasons. First, the product: [what they do and why it matters to you]. Second, the engineering challenge: [scale / reliability bar / platform maturity from the job post or eng blog], which is where my experience with [your strength] is most useful. Third, the team: from my conversations with [names/roles], I liked [specific thing: on-call culture, ownership, how they talk about the platform].

In the first 6 months I'd want to [learn the systems, take on-call, ship one visible improvement like X].\"""",
    ),
    (
        FINAL,
        "Where do you see yourself in 3–5 years?",
        """\"Growing deeper as a senior/staff-level infrastructure engineer: owning bigger parts of the platform, setting technical direction for reliability and developer experience, and mentoring other engineers. I want to stay hands-on. This role fits because [scope/ownership/growth path you heard about]."

Avoid: "in your seat", "starting my own company", anything that sounds like you'll leave soon.""",
    ),
    (
        FINAL,
        "Questions for leadership / skip-level",
        """- What are the company's top priorities for the next year, and how does infrastructure support them?
- What would you want this team to be known for a year from now?
- How do you balance new platform features against reliability and cost work?
- How do engineers grow here, and what does the path to staff look like?
- What's the biggest risk you see for the platform or the business right now?
- Is there anything in my background that gives you pause? (Lets you address doubts in the room.)""",
    ),
    (
        FINAL,
        "Closing the final round",
        """\"Thank you all for the time today. After these conversations I'm even more interested: [one specific thing you learned today]. I'm confident I can help with [their top problem] from day one. What's the timeline for a decision, and is there anything else I can share?"

Same day: thank-you emails to each interviewer (vary one sentence per person). Tell the recruiter if you have other offers or deadlines.""",
    ),
    # ------------------------------------------------------------ offer & negotiation
    (
        OFFER,
        "Offer call: first reaction",
        """\"Thank you, I'm really excited about this offer and the team. Could you send the full details in writing: base, bonus, equity (number of shares or value, vesting, cliff), sign-on, benefits, start date? I'd like to review everything carefully and get back to you by [day, 2–3 business days]."

Rules:
- Never accept or negotiate on the spot.
- Don't share your current salary; you can share your target range.
- Ask when they need an answer.""",
    ),
    (
        OFFER,
        "Negotiation call script",
        """\"Thanks again for the offer. I'm excited about {{company}} and want to make this work. Based on the scope of the role, my experience with [key strength], and the market for senior platform/SRE roles [and another offer / process I'm in], I was hoping for a base closer to {{target_salary}}. If we can get there, I'm ready to sign [this week]."

Then stop talking and wait.

If base is fixed: "I understand. Is there flexibility on the sign-on bonus, equity, or the level?"
If they ask for a number: give one specific number slightly above your target.
Always: "Thank you, could you send the updated offer in writing?"

Floor (don't say it): {{min_salary}}.""",
    ),
    (
        OFFER,
        "Offer checklist before signing",
        """- Base, bonus (target %, how it's paid), sign-on (clawback terms?)
- Equity: type (RSU/options), count and current value, vesting schedule, cliff, refreshers
- Level/title and who you report to
- Remote/hybrid policy in writing, relocation package if moving
- Benefits: health insurance, 401(k) match, PTO, on-call compensation
- Start date and background check timing
- Non-compete / IP agreement: read it
- Work authorization: {{work_authorization}}, no sponsorship needed""",
    ),
    (
        OFFER,
        "Accept the offer (email)",
        """Hi {{recruiter_name}},

Thank you, I'm happy to accept the offer for the {{role}} position at {{company}}. I've signed and returned the documents. My start date will be [date].

Please let me know what you need from me before then. I'm looking forward to joining the team!

Best,
{{full_name}}""",
    ),
]

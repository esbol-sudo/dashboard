# ruff: noqa: E501  (template prose; line breaks are part of the text)
"""Starter scripts, seeded once per user. Users edit them freely afterwards.

Placeholders ({{name}}) are filled in the UI; it asks for each value once and remembers
it. [Brackets] are notes for you to replace. No personal data lives here.
"""

from app.modules.scripts.stages import HIRING_MANAGER, STAGE_SCRIPTS

RECRUITER = "recruiter"
APPLICATION = "application"
SCREENING = "screening"

DEFAULT_SCRIPTS: list[tuple[str, str, str]] = [
    # ------------------------------------------------------------ recruiter messages
    (
        RECRUITER,
        "Reply to recruiter outreach (interested)",
        """Hi {{recruiter_name}},

Thanks for reaching out about the {{role}} role at {{company}}. It sounds like a strong match: I'm a {{headline}} focused on Kubernetes platforms, infrastructure as code and reliability, and I'd be glad to learn more.

A few quick facts so we can move fast:
- Work authorization: {{work_authorization}}
- Location: {{location}} (open to remote, hybrid or relocation)
- Target base salary: around {{target_salary}}, flexible for the right scope

I'm available for a call {{availability}}. Would any of those times work for you?

Best,
{{full_name}}
{{phone}} · {{linkedin}}""",
    ),
    (
        RECRUITER,
        "Share availability for a call",
        """Hi {{recruiter_name}},

Thanks, happy to set up a call. I'm available {{availability}}. If none of those work, send me a few slots that suit you and I'll make one of them work.

Best regards,
{{first_name}}""",
    ),
    (
        RECRUITER,
        "Follow up one week after applying",
        """Hi {{recruiter_name}},

I applied for the {{role}} position at {{company}} last week and wanted to follow up briefly. My background in running production Kubernetes platforms, Terraform-based infrastructure and SRE practices lines up closely with what the role describes.

I'd welcome the chance to talk. Is there anything else I can share to help with the review?

Thank you,
{{full_name}}
{{linkedin}}""",
    ),
    (
        RECRUITER,
        "Thank you after an interview (same day)",
        """Hi {{interviewer_name}},

Thank you for your time today. I enjoyed our conversation about [topic you discussed, e.g. the migration to EKS / on-call load / the platform roadmap], and it made me even more excited about the {{role}} role at {{company}}.

[One sentence linking your experience to a problem they mentioned.]

Please let me know if I can provide anything else. I look forward to the next steps.

Best,
{{first_name}}""",
    ),
    (
        RECRUITER,
        "Follow up when there's no news after an interview",
        """Hi {{recruiter_name}},

I hope your week is going well. I wanted to check in on the {{role}} position at {{company}} after my interview on [date]. I'm still very interested and would appreciate any update on the timeline.

Thanks again,
{{first_name}}""",
    ),
    (
        RECRUITER,
        "Ask for feedback after a rejection",
        """Hi {{recruiter_name}},

Thank you for letting me know, and for the time the team spent with me. I appreciate the opportunity to learn about {{company}}.

If you're able to share any feedback on where I could have been a stronger fit, I'd find it genuinely useful. I'd also be glad to be considered for future openings on the platform or SRE teams.

All the best,
{{first_name}}""",
    ),
    (
        RECRUITER,
        "Respond to an offer and negotiate",
        """Hi {{recruiter_name}},

Thank you so much for the offer for the {{role}} role. I'm excited about the team and the work.

Having reviewed the package, I'd like to discuss the base salary. Based on the scope of the role and the market for senior platform and SRE engineers, I was targeting {{target_salary}}. If we can get closer to that number, I'm ready to move forward quickly.

[Optional: mention a competing process or a specific component such as sign-on bonus, equity or start date.]

Looking forward to your thoughts,
{{first_name}}""",
    ),
    (
        RECRUITER,
        "Withdraw from a process / decline an offer",
        """Hi {{recruiter_name}},

Thank you for your time and for everything throughout the process with {{company}}. After careful thought, I've decided to [withdraw my application / decline the offer], as I've accepted a role that's a closer fit for my current goals.

I really appreciated getting to know the team and hope our paths cross again.

Best regards,
{{first_name}}""",
    ),
    (
        RECRUITER,
        "LinkedIn note to a hiring manager (≤300 chars)",
        """Hi {{interviewer_name}}, I just applied for the {{role}} role at {{company}}. I run production Kubernetes platforms (EKS, Terraform, GitOps) with a focus on reliability and cost. I'd love to connect and learn what your team is solving. Thanks! {{first_name}}""",
    ),
    # ------------------------------------------------------------ application form answers
    (
        APPLICATION,
        "Why do you want to work at {{company}}?",
        """I want to work at {{company}} because [specific reason: product you use / scale of the platform / engineering culture / something from their engineering blog]. The {{role}} role is where I can have the most impact: [problem from the job description] is exactly the kind of work I've been doing, building reliable, automated infrastructure on Kubernetes and AWS. I'm also drawn to [team practice, e.g. strong SRE culture, ownership, platform-as-a-product], and I'd like to grow with a team that takes reliability seriously.""",
    ),
    (
        APPLICATION,
        "Why are you a good fit for this role?",
        """[Pick 2–3 points from the job's must-haves and back each with a fact from your resume.]

- Platform at scale: [fact, e.g. multi-region EKS supporting N services with 99.9% uptime].
- Automation and delivery: [fact, e.g. self-service CI/CD cut deploys from hours to minutes].
- Reliability and cost: [fact, e.g. SLOs and alerting reduced downtime; rightsizing saved $X/year].

Beyond the tools, I bring an ownership mindset: I measure outcomes, document what I build and make the platform easy for developers to use.""",
    ),
    (
        APPLICATION,
        "Salary expectations",
        """My target base salary for this role is {{target_salary}}, depending on the overall package (equity, bonus, benefits) and the scope of the position. I'm open to discussing a range that reflects the level and responsibilities.""",
    ),
    (
        APPLICATION,
        "Work authorization / sponsorship",
        """{{work_authorization}}. I'm authorized to work in the United States for any employer and will not require visa sponsorship now or in the future.""",
    ),
    (
        APPLICATION,
        "Notice period / earliest start date",
        """I can start {{notice_period}} after accepting an offer. I'm flexible and can coordinate the exact start date with the team.""",
    ),
    (
        APPLICATION,
        "Open to relocation or on-site work?",
        """Yes. I'm based in {{location}} and open to relocating for the right role. I'm comfortable with remote, hybrid or on-site arrangements.""",
    ),
    (
        APPLICATION,
        "Short cover letter",
        """Dear Hiring Team,

I'm applying for the {{role}} position at {{company}}. As a {{headline}}, I build and run production platforms on Kubernetes and AWS with Terraform, GitOps and SRE practices.

{{summary}}

What draws me to {{company}} is [specific reason]. I'd bring a focus on reliability, automation and developer experience, and I'd welcome the chance to discuss how I can help the team.

Thank you for your consideration,
{{full_name}}
{{email}} · {{phone}} · {{linkedin}}""",
    ),
    (
        APPLICATION,
        "Describe a project you're proud of",
        """Situation: [context, e.g. deployments took two hours and needed manual steps].
Task: [your goal, e.g. make releases self-service and safe].
Action: [what you built, e.g. GitLab CI/CD + Terraform + Helm + Argo CD pipeline with automated checks].
Result: [measurable outcome from your resume, e.g. deploys down to 15 minutes, 70% less manual release work].

Keep it to 4–6 sentences and use one concrete number.""",
    ),
    # ------------------------------------------------------------ screening call
    (
        SCREENING,
        "Tell me about yourself (60–90 seconds)",
        """Present: I'm a {{headline}}. [Current role in one sentence: what you run and for whom.]

Highlights: [2 achievements with numbers, e.g. cost reduction, deployment speed, uptime.]

Past: Before that, [previous role in one sentence, showing progression].

Future: Now I'm looking for a {{role}} role where I can [what you want to do], which is why {{company}} caught my attention: [reason].

Tip: end on the company, not on yourself.""",
    ),
    (
        SCREENING,
        "Why are you looking for a new role?",
        """I've had a great run at my current company. [What you built and learned there.] I'm now looking for a larger scope: [bigger scale / stronger platform engineering culture / a US-based team], and a role where reliability and platform work are treated as a product. {{company}} fits that well.

Rule: stay positive about your current employer and point toward what you want next.""",
    ),
    (
        SCREENING,
        "What are you looking for in your next role?",
        """Three things: a platform with real scale and reliability challenges, a team that values automation and good engineering practices, and room to own a meaningful area end to end, for example [Kubernetes platform / CI/CD / observability]. From what I've read about the {{role}} role, it checks those boxes.""",
    ),
    (
        SCREENING,
        "Strengths and an honest weakness",
        """Strength: I turn manual, fragile processes into reliable automation, and I measure the result. [Example with a number.]

Weakness (with what you do about it): I used to [e.g. take on too much myself instead of delegating / over-engineer early versions]. Now I [concrete habit: write a one-page design first, timebox spikes, pair with teammates].""",
    ),
    (
        SCREENING,
        "Salary question on the call",
        """"Based on the scope and the market for senior platform and SRE roles, I'm targeting a base of around {{target_salary}}. I'm flexible depending on the full package. What range do you have budgeted for this position?"

Floor to keep in mind (don't say it): {{min_salary}}.""",
    ),
    (
        SCREENING,
        "Work authorization on the call",
        """"{{work_authorization}}. I won't need sponsorship now or in the future."

Say it early and plainly: it removes a common screening blocker.""",
    ),
    (
        SCREENING,
        "Questions to ask the recruiter",
        """- What does the interview process look like, and how long does it usually take?
- What's the budgeted range for this role?
- Is the role remote, hybrid or on-site, and where is the team located?
- Why is the position open: new headcount or a backfill?
- What would success look like in the first 90 days?
- Who would I be reporting to?""",
    ),
    (
        HIRING_MANAGER,
        "Questions to ask the hiring manager",
        """- What are the biggest reliability or platform challenges the team is facing right now?
- How is on-call organized, and what does a typical week of pages look like?
- How do you decide what the platform team builds next: roadmap, tickets, developer feedback?
- What does the current stack look like (cloud, Kubernetes setup, IaC, CI/CD, observability)?
- How do you measure the platform's success (SLOs, DORA metrics, cost)?
- What would make someone very successful in this role a year from now?""",
    ),
    (
        SCREENING,
        "Closing the call",
        """"Thanks for walking me through the role. Based on what we discussed, I'm very interested and I think my experience with [their key need] fits well. What are the next steps, and is there anything else you need from me?"

After the call: send a short thank-you within 24 hours (see Recruiter messages) and put the next step in your calendar.""",
    ),
    *STAGE_SCRIPTS,
]

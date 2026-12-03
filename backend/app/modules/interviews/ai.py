"""Claude writes the company brief and per-round interview prep, researching the web.

Output is markdown (structured JSON output cannot be combined with web-search citations).
"""

from dataclasses import dataclass, field
from datetime import date
from typing import Any

import anthropic

from app.config import settings

STAGE_LABELS = {
    "screening": "Recruiter screen",
    "hiring_manager": "Hiring manager interview",
    "technical": "Technical interview (deep dive / system design / live troubleshooting)",
    "behavioral": "Behavioral interview",
    "final": "Final round (leadership, skip-level, bar raiser, team fit)",
    "offer": "Offer call and negotiation",
}

MAX_CONTINUATIONS = 4  # pause_turn round trips while the server-side search loop runs

BRIEF_SYSTEM = """You research companies for a job candidate preparing for interviews.
The candidate is a senior DevOps / platform / SRE engineer. Use web search to find current,
factual information; prefer the company's own site, engineering blog, careers pages, and
reputable news. Never invent numbers, names or events: if something is unknown, say so.

Write a concise brief in GitHub-flavored markdown with exactly these sections (## headings):
## What they do  (2-3 sentences a candidate could repeat in an interview)
## Business & scale  (founded, HQ, size, funding/public status, revenue or users if known)
## Products & customers
## Engineering & tech stack  (cloud, Kubernetes, IaC, CI/CD, observability, languages; what
   DevOps/SRE likely owns there; cite the engineering blog or job posts when possible)
## Recent news  (last 12 months, dated bullets)
## Culture & values  (stated values, how they work; employee-review themes if notable)
## What this means for the interview  (how to position the candidate's experience)
## Smart questions to ask  (5-7, specific to this company, not generic)

Keep it skimmable: short bullets, no preamble, no closing remarks."""

PREP_SYSTEM = """You are an interview coach preparing a senior DevOps / platform / SRE candidate
for one specific interview round. Use web search sparingly for this company's interview
process for this kind of role (e.g. reported question themes) when it adds value.
Build answers from the candidate's own background; never invent their experience - where a
detail is missing, write [fill in: what is needed].

Write GitHub-flavored markdown with these sections (## headings):
## Format & what they evaluate  (what this round is for, who is usually in it, signals)
## Likely questions  (8-12; for each: the question in bold, then a 2-4 bullet answer outline
   drawn from the candidate's background, STAR for behavioral ones)
## Topics to review  (concrete technical or business topics, prioritized)
## Your pitch for this round  (a 60-second tailored intro)
## Questions to ask  (4-6, suited to this interviewer)
## Day-of checklist
## Watch-outs  (red flags, things not to say, how to handle salary/visa/notice questions
   if they are likely in this round)

No preamble, no closing remarks."""


class AIError(Exception):
    pass


@dataclass
class AIResult:
    markdown: str
    sources: list[dict[str, Any]] = field(default_factory=list)


def _sources(content: list[Any], seen: dict[str, dict[str, Any]]) -> None:
    for block in content:
        if getattr(block, "type", None) != "web_search_tool_result":
            continue
        results = getattr(block, "content", None)
        if not isinstance(results, list):  # an error object
            continue
        for r in results:
            url = getattr(r, "url", None)
            if url and url not in seen:
                seen[url] = {"url": url, "title": getattr(r, "title", None) or url}


async def _generate(system: str, prompt: str, max_searches: int) -> AIResult:
    if not settings.anthropic_api_key:
        raise AIError("ANTHROPIC_API_KEY is not set in .env")
    client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)
    messages: list[dict[str, Any]] = [{"role": "user", "content": prompt}]
    seen: dict[str, dict[str, Any]] = {}
    text_parts: list[str] = []
    so_far: list[Any] = []  # assistant content across pause_turn continuations
    for _ in range(MAX_CONTINUATIONS + 1):
        try:
            response = await client.beta.messages.create(  # type: ignore[call-overload]
                model=settings.llm_model_interview,
                max_tokens=16000,
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
                output_config={"effort": "medium"},
                system=system,
                tools=[
                    {"type": "web_search_20260209", "name": "web_search", "max_uses": max_searches}
                ],
                messages=messages,
            )
        except anthropic.RateLimitError as e:
            raise AIError("Anthropic API rate limit, try again in a minute") from e
        except anthropic.APIStatusError as e:
            raise AIError(f"Anthropic API {e.status_code}: {e.message}") from e
        except anthropic.APIConnectionError as e:
            raise AIError("cannot reach the Anthropic API") from e
        _sources(response.content, seen)
        text_parts += [b.text for b in response.content if b.type == "text"]
        if response.stop_reason == "pause_turn":  # long search loop: let it continue
            so_far += response.content
            messages = [messages[0], {"role": "assistant", "content": so_far}]
            continue
        if response.stop_reason == "refusal":
            raise AIError("the model declined this request")
        if response.stop_reason == "max_tokens":
            raise AIError("the answer was cut off (too long)")
        break
    else:
        raise AIError("research took too long, try again")
    markdown = "".join(text_parts).strip()
    # Drop any chatter before the first heading ("I'll research...")
    if (i := markdown.find("## ")) > 0:
        markdown = markdown[i:]
    if not markdown:
        raise AIError("the model returned nothing")
    return AIResult(markdown=markdown, sources=list(seen.values()))


def _clip(text: str | None, limit: int) -> str:
    text = (text or "").strip()
    return text if len(text) <= limit else text[:limit] + "\n[...truncated]"


async def company_brief(
    company: str, role: str, job_url: str | None, job_description: str | None, notes: str | None
) -> AIResult:
    prompt = f"TODAY: {date.today().isoformat()}\nCOMPANY: {company}\nROLE: {role}\n"
    if job_url:
        prompt += f"JOB POSTING: {job_url}\n"
    if job_description:
        prompt += f"\nJOB DESCRIPTION:\n{_clip(job_description, 12_000)}\n"
    if notes:
        prompt += f"\nCANDIDATE'S NOTES ON THIS COMPANY:\n{_clip(notes, 4_000)}\n"
    return await _generate(BRIEF_SYSTEM, prompt, max_searches=5)


@dataclass
class PrepContext:
    company: str
    role: str
    stage: str
    round_title: str
    scheduled: str | None
    duration_min: int | None
    interviewers: str | None
    format: str | None
    round_notes: str | None
    job_description: str | None
    process_notes: str | None
    brief: str | None
    background: str | None
    previous: list[str]  # "Technical (passed): debrief..."


async def stage_prep(c: PrepContext) -> AIResult:
    p = [
        f"TODAY: {date.today().isoformat()}",
        f"COMPANY: {c.company}",
        f"ROLE: {c.role}",
        f"ROUND: {c.round_title} - {STAGE_LABELS.get(c.stage, c.stage)}",
    ]
    if c.scheduled:
        p.append(f"WHEN: {c.scheduled}" + (f", {c.duration_min} min" if c.duration_min else ""))
    if c.interviewers:
        p.append(f"INTERVIEWERS: {c.interviewers}")
    if c.format:
        p.append(f"FORMAT: {c.format}")
    if c.round_notes:
        p.append(f"\nWHAT I KNOW ABOUT THIS ROUND:\n{_clip(c.round_notes, 4_000)}")
    if c.previous:
        p.append("\nPREVIOUS ROUNDS:\n" + "\n".join(_clip(x, 2_000) for x in c.previous))
    if c.job_description:
        p.append(f"\nJOB DESCRIPTION:\n{_clip(c.job_description, 10_000)}")
    if c.process_notes:
        p.append(f"\nMY NOTES ON THIS COMPANY:\n{_clip(c.process_notes, 4_000)}")
    if c.brief:
        p.append(f"\nCOMPANY BRIEF:\n{_clip(c.brief, 8_000)}")
    p.append(
        f"\nMY BACKGROUND:\n{_clip(c.background, 12_000)}"
        if c.background
        else "\nMY BACKGROUND: not provided - use [fill in] placeholders in answers."
    )
    return await _generate(PREP_SYSTEM, "\n".join(p), max_searches=3)

"""Ask Claude to tailor the master resume to one job. Returns raw Tailored + usage.

Design:
- The master resume and the rules live in the system prompt, which is identical for
  every job, so prompt caching makes repeated calls cheap; only the job varies.
- Structured outputs (json_schema) guarantee parseable JSON; validate.py then enforces
  truthfulness (source ids, numbers, skills) - the model is never trusted blindly.
- Server-side fallback is on: if Opus declines, the API retries on its fallback model.
"""

import json
import logging
from dataclasses import dataclass
from typing import Any

import anthropic

from app.config import settings
from app.modules.resumes.schemas import TAILORED_SCHEMA, MasterResume, Tailored

log = logging.getLogger("app.resumes.tailor")

# USD per 1M tokens: input, output, cache read, cache write (5-min TTL = 1.25x input)
PRICES = {
    "claude-opus-5-5": (4.0, 20.0, 0.20, 5.0),
    "claude-sonnet-5-5": (2.0, 10.0, 0.10, 2.5),
    "claude-haiku-5-5": (0.10, 0.50, 0.01, 0.125),
}

SYSTEM_RULES = """\
You tailor a candidate's resume to a specific job posting so it passes ATS screening \
and reads well to a hiring manager. You write in US English.

HARD RULES (truthfulness - never break these):
1. Use ONLY facts from the MASTER RESUME below. Never invent employers, titles, dates, \
tools, certifications, metrics, team sizes or scope.
2. Every bullet you write must list in `source_ids` the master fact ids it is based on \
(e.g. "exp1.b3"). You may merge two facts from the same job into one bullet.
3. Numbers (percentages, money, counts, durations) must appear exactly as in the cited \
facts. Do not round, inflate or combine them into new figures.
4. Skills you list must come from the master SKILLS section (you may reorder, regroup \
and drop items, and rename a category).
5. If the job asks for something the candidate does not have, do NOT add it. Put it in \
`missing_keywords` instead.

WHAT TO OPTIMISE:
- Mirror the posting's terminology where it is truthful (e.g. "Site Reliability" vs \
"DevOps", "Kubernetes" vs "K8s", "CI/CD pipelines").
- Lead each job with the bullets most relevant to this posting. Keep 4-6 bullets for the \
current role, 3-5 for the previous one, 2-3 for older roles. Drop irrelevant bullets.
- Strong action verbs, impact first, one line or two at most per bullet, no first person.
- `headline`: the candidate's target title phrased like the posting's title, but only a \
title the experience truthfully supports (e.g. "Senior Site Reliability Engineer").
- `summary`: 2-3 sentences, specific to this role, built only from master facts.
- `experience`: every master job, in the same order, identified by `experience_id`.
- `job_keywords`: 10-25 hard skills / tools / practices the posting asks for, as short \
phrases exactly as the posting writes them.
- `missing_keywords`: the subset of job_keywords the master resume does not support.
"""


@dataclass
class TailorResult:
    tailored: Tailored
    usage: dict[str, Any]
    cost_usd: float
    model: str


class TailorError(Exception):
    pass


def _system(master: MasterResume) -> str:
    return (
        SYSTEM_RULES
        + "\n\nMASTER RESUME (JSON):\n"
        + json.dumps(master.model_dump(), ensure_ascii=False, indent=1)
    )


def _user(job_title: str, company: str, location: str | None, description: str) -> str:
    return (
        f"JOB POSTING\nTitle: {job_title}\nCompany: {company}\n"
        f"Location: {location or 'n/a'}\n\n{description}"
    )


def _cost(model: str, usage: dict[str, Any]) -> float:
    p_in, p_out, p_read, p_write = PRICES.get(model, PRICES["claude-opus-5-5"])
    return round(
        (
            usage.get("input_tokens", 0) * p_in
            + usage.get("output_tokens", 0) * p_out
            + usage.get("cache_read_input_tokens", 0) * p_read
            + usage.get("cache_creation_input_tokens", 0) * p_write
        )
        / 1_000_000,
        4,
    )


async def tailor(
    master: MasterResume,
    job_title: str,
    company: str,
    location: str | None,
    description: str,
    client: anthropic.AsyncAnthropic | None = None,
) -> TailorResult:
    if client is None:
        if not settings.anthropic_api_key:
            raise TailorError("ANTHROPIC_API_KEY is not set in .env")
        client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)
    model = settings.llm_model_resume

    try:
        response = await client.beta.messages.create(
            model=model,
            max_tokens=16000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            cache_control={"type": "ephemeral"},
            output_config={
                "effort": "medium",
                "format": {"type": "json_schema", "schema": TAILORED_SCHEMA},
            },
            system=_system(master),
            messages=[
                {"role": "user", "content": _user(job_title, company, location, description)}
            ],
        )
    except anthropic.AuthenticationError as e:
        raise TailorError("invalid ANTHROPIC_API_KEY") from e
    except anthropic.RateLimitError as e:
        raise TailorError("Anthropic rate limit hit, try again later") from e
    except anthropic.APIStatusError as e:
        raise TailorError(f"Anthropic API {e.status_code}: {e.message}") from e
    except anthropic.APIConnectionError as e:
        raise TailorError("cannot reach the Anthropic API") from e

    if response.stop_reason == "refusal":
        raise TailorError("the model declined to process this job")
    if response.stop_reason == "max_tokens":
        raise TailorError("response was cut off at max_tokens")

    text = next((b.text for b in response.content if b.type == "text"), None)
    if not text:
        raise TailorError("empty model response")
    try:
        tailored = Tailored.model_validate_json(text)
    except ValueError as e:
        raise TailorError(f"response does not match the schema: {e}") from e

    u = response.usage
    usage = {
        "input_tokens": u.input_tokens,
        "output_tokens": u.output_tokens,
        "cache_read_input_tokens": getattr(u, "cache_read_input_tokens", 0) or 0,
        "cache_creation_input_tokens": getattr(u, "cache_creation_input_tokens", 0) or 0,
        "request_id": getattr(response, "_request_id", None),
    }
    served_by = response.model or model
    log.info("tailored resume with %s: %s", served_by, usage)
    return TailorResult(tailored, usage, _cost(served_by, usage), served_by)

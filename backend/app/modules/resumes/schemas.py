"""Master resume (the single source of truth) and the tailored output the LLM returns.

Every bullet in the master has a stable id ("exp1.b3"). A tailored bullet must cite the
ids it was written from; the validator uses them to catch invented facts.
"""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Fact(BaseModel):
    id: str = Field(min_length=1, max_length=40)
    text: str = Field(min_length=1, max_length=1000)


class Experience(BaseModel):
    id: str = Field(min_length=1, max_length=20)
    title: str
    company: str
    location: str | None = None
    start: str  # free form: "Oct 2024"
    end: str  # "Present"
    bullets: list[Fact] = Field(default_factory=list)


class Education(BaseModel):
    degree: str
    school: str
    location: str | None = None
    start: str | None = None
    end: str | None = None


class SkillGroup(BaseModel):
    category: str
    items: list[str]


class Basics(BaseModel):
    name: str
    headline: str
    email: str | None = None
    phone: str | None = None
    location: str | None = None
    linkedin: str | None = None
    github: str | None = None
    work_authorization: str | None = None  # "U.S. Permanent Resident — No Sponsorship Required"


class MasterResume(BaseModel):
    basics: Basics
    summary: str
    experience: list[Experience]
    education: list[Education] = Field(default_factory=list)
    skills: list[SkillGroup] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    # true achievements that didn't fit the base resume; usable as sources too
    extra_facts: list[Fact] = Field(default_factory=list)

    @model_validator(mode="after")
    def _unique_ids(self) -> "MasterResume":
        ids = [e.id for e in self.experience]
        ids += [b.id for e in self.experience for b in e.bullets]
        ids += [f.id for f in self.extra_facts]
        dupes = {i for i in ids if ids.count(i) > 1}
        if dupes:
            raise ValueError(f"duplicate ids: {sorted(dupes)}")
        return self

    def facts(self) -> dict[str, str]:
        """id -> text for every citable fact (bullets, extra facts, the summary)."""
        out = {"summary": self.summary}
        for e in self.experience:
            for b in e.bullets:
                out[b.id] = b.text
        for f in self.extra_facts:
            out[f.id] = f.text
        return out

    def all_skills(self) -> list[str]:
        return [s for g in self.skills for s in g.items]


# ---------------------------------------------------------------- tailored output


class TailoredBullet(BaseModel):
    text: str
    source_ids: list[str]


class TailoredExperience(BaseModel):
    experience_id: str
    bullets: list[TailoredBullet]


class TailoredSkills(BaseModel):
    category: str
    items: list[str]


class Tailored(BaseModel):
    headline: str
    summary: str
    experience: list[TailoredExperience]
    skills: list[TailoredSkills]
    job_keywords: list[str]  # hard requirements the posting asks for
    missing_keywords: list[str]  # of those, what the candidate genuinely lacks


TAILORED_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": [
        "headline",
        "summary",
        "experience",
        "skills",
        "job_keywords",
        "missing_keywords",
    ],
    "properties": {
        "headline": {"type": "string"},
        "summary": {"type": "string"},
        "experience": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["experience_id", "bullets"],
                "properties": {
                    "experience_id": {"type": "string"},
                    "bullets": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "additionalProperties": False,
                            "required": ["text", "source_ids"],
                            "properties": {
                                "text": {"type": "string"},
                                "source_ids": {"type": "array", "items": {"type": "string"}},
                            },
                        },
                    },
                },
            },
        },
        "skills": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["category", "items"],
                "properties": {
                    "category": {"type": "string"},
                    "items": {"type": "array", "items": {"type": "string"}},
                },
            },
        },
        "job_keywords": {"type": "array", "items": {"type": "string"}},
        "missing_keywords": {"type": "array", "items": {"type": "string"}},
    },
}


# ---------------------------------------------------------------- API


class Report(BaseModel):
    coverage: float  # 0..1 share of job keywords present in the final text
    present: list[str]
    absent: list[str]
    missing_from_experience: list[str]  # LLM: the candidate lacks these (not added!)
    warnings: list[str]
    words: int


class GenerateIn(BaseModel):
    job_id: int


class ResumeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    job_id: int | None
    job_title: str | None = None
    job_company: str | None = None
    status: str
    error: str | None
    model: str | None
    report: Report | None
    doc_url: str | None
    pdf_url: str | None
    cost_usd: float | None
    created_at: datetime
    updated_at: datetime


class ResumeDetail(ResumeOut):
    html: str | None


class ResumeConfig(BaseModel):
    llm_configured: bool
    model: str


class GoogleStatus(BaseModel):
    configured: bool  # OAuth client set up on the server
    connected: bool
    email: str | None
    folder_url: str | None
    calendar: bool = False  # calendar scopes granted


# ---------------------------------------------------------------- look & feel

ResumeFont = Literal["Arial", "Calibri", "Helvetica", "Georgia", "Garamond", "Times New Roman"]


class ResumeStyle(BaseModel):
    """Visual style for rendered resumes. All variants stay single-column and ATS-safe."""

    template: Literal["classic", "modern", "compact", "executive", "professional"] = "classic"
    font: ResumeFont = "Arial"
    font_size: float = Field(default=10.5, ge=9, le=12)
    header_align: Literal["left", "center", "right"] = "left"
    text_align: Literal["left", "justify"] = "left"
    accent: str = Field(default="#000000", pattern=r"^#[0-9a-fA-F]{6}$")
    icons: bool = True  # contact / date icons in the Professional template


class PreviewIn(BaseModel):
    master: MasterResume
    style: ResumeStyle = Field(default_factory=ResumeStyle)


class PreviewOut(BaseModel):
    html: str

"""DevOps/SRE interview question bank, stored as markdown files in ./qa.

File format: `# Category` title, then `## Question` sections; everything until the next
`##` is the answer (markdown). Question ids are `<file stem>/<slug>`, stable as long
as the question text doesn't change.
"""

import re
from dataclasses import dataclass
from functools import cache
from pathlib import Path

QA_DIR = Path(__file__).parent / "qa"


@dataclass(frozen=True)
class Question:
    id: str
    question: str
    answer: str


@dataclass(frozen=True)
class Category:
    id: str
    title: str
    questions: tuple[Question, ...]


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:120]


def parse(stem: str, text: str) -> Category:
    title_m = re.search(r"^# (.+)$", text, re.M)
    if not title_m:
        raise ValueError(f"{stem}: missing '# Title'")
    cat_id = re.sub(r"^\d+-", "", stem)
    parts = re.split(r"^## (.+)$", text, flags=re.M)
    # parts = [preamble, q1, a1, q2, a2, ...]
    questions = tuple(
        Question(id=f"{cat_id}/{slugify(q)}", question=q.strip(), answer=a.strip())
        for q, a in zip(parts[1::2], parts[2::2], strict=True)
    )
    return Category(id=cat_id, title=title_m.group(1).strip(), questions=questions)


@cache
def load_bank() -> tuple[Category, ...]:
    return tuple(parse(p.stem, p.read_text()) for p in sorted(QA_DIR.glob("*.md")))

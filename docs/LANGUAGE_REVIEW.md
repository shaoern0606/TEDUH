# Human Language Review Checklist — model-generated rider text

Unit tests and the guard prove a line is *grounded and safe*, not that it is *natural* to a
native speaker. Before claiming rider-ready quality, a native speaker of each language must
review the current ILMU-generated outputs and the fixed templates against this checklist.

**How to run:** open each page below in the target language, trigger the outputs, and score
each line 1–5 per criterion. Any line scoring ≤ 2 on any criterion becomes a finding: either
tighten the prompt, or (preferred) make that line a fixed template.

## Languages and reviewers

| Language | Reviewer (native speaker, not a team member) | Date | Lines reviewed |
|---|---|---|---|
| Bahasa Melayu | ____________ | ____ | ____ |
| English | ____________ | ____ | ____ |
| 简体中文 | ____________ | ____ | ____ |
| தமிழ் | ____________ | ____ | ____ |

## Outputs to review (per language)

1. **Alert line** — all four levels (Low / Caution / Danger / Extreme Danger), with and without
   a rest plan and RM loss (`/` with simulation on; change shift time to vary).
2. **Kenapa? explanation** — tap Why on each level.
3. **Voice replies** — ask in Mod Tunggu: "panas tak?", "bila boleh rehat?", "tempat teduh mana?",
   "dah minum", symptom phrase.
4. **Unwell overlay copy** — title, 999 guidance, checklist items.
5. **Demo page copy** — banner, linked-plan note, curve title.

## Criteria (score 1–5 each)

- **Naturalness** — a rider would actually say it this way; no textbook or robotic phrasing.
- **Brevity** — one or two short spoken sentences; no walls of text.
- **One language only** — no mixed English/Malay; brand/units (TEDUH, RM, °C) excepted.
- **Action clarity** — the rider knows what to do after one hearing.
- **Register** — respectful, friendly, never scolding or clinical.
- **Number style** — amounts qualified ("about / lebih kurang / 约 / சுமார்"); no false precision.

## Findings template

| Line | Language | Criterion scored ≤2 | Suggested fixed wording | Action (prompt fix / make template) |
|---|---|---|---|---|

## Decision rule

- A language is **rider-ready** only when every reviewed line scores ≥ 3 on all criteria and
  nothing scored ≤ 2 remains unaddressed.
- Until then, describe that language as "machine-guarded, human review pending" in the README
  evidence status — never as reviewed or fluent.

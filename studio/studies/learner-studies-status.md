# Learner-study issues — status and blocker record

See the [facilitator guide and aggregate scoring commands](field-guide.md) before scheduling.

This repository contains deterministic software, fixtures and protocols for the following research issues, but **no consented human observations**. Per the issue acceptance criteria and product-manager rules, these remain open until real participants are observed and reviewed. Do not substitute synthetic replays for learner evidence.

| Issue | Research question | Ready artifacts / software | Blocker before close |
|---|---|---|---|
| #27 | Can six learners submit an unaided prediction? | Prediction activity, keyboard/localization tests, `prediction-cases.json`, `screen-reader-prediction.md` | Recruit/observe six consented volunteers (two per language); record aggregate time-to-submit, help requests, cue leaks; 5/6 threshold |
| #28 | Do correct predictions reflect reasoning? | Separate reasoning check paths and local scoring fixtures | Same E1 volunteers; different pair, locked answers, rubric review, aggregate counts; 4/6 threshold |
| #29 | Does interactive manipulation improve next-day unaided predictions vs static? | Matched still frames/script `matched-worked-example.md`, matching rehearsal #25, offline scoring #26 | Complete E1–E3, sign-off of matched scripts/frames, recruit 40 new volunteers, 20–28 h follow-up; report aggregate counts only |
| #44 | Does the flight result warrant a larger controlled comparison? | #29 protocol and decision fields | Review #29 aggregate effect/uncertainty/missingness; predeclare minimum effect and power; qualified review before any expansion |
| #64 | Does a worksheet question survive import/resumption without private data? | `import-review.mjs`, `pdf-select.mjs`, opt-in worksheet rehearsal with checkpoint restore | Six consented synthetic-worksheet volunteers with local tutor stub; lock first attempt; require 5/6; no identifier leaks |
| #74 | Do guided capacitor hints lead to an independent explanation? | Capacitor hint ladder, fresh-case reasoning check, module/UI tests | Six consented volunteers who initially confuse filled/remaining fractions; pre-agreed rubric; 4/6 unaided correct with valid reason and zero leaks |
| #75 | Delayed calculus review feature and unaided recall | `review.mjs` 48–72 h test-clock boundaries, outcome categories, feasibility decision helper, tests | Practice scheduling and return flow implemented. #29 review and 8/12 assigned learners succeeding unaided within window before planning any controlled comparison |
| #76 | Can students tell which part of an answer was verified? | Checked-calculation panel exposing inputs/formula/substitutions/units/limits and verification labels | Six consented volunteers with worked/unverified interpretation; rubric dry-run; 5/6 threshold |
| #77 | Can learners explain a change at a matched time? | Selection, pinned comparison, relative edit and marker modules + browser checks | Six consented volunteers with gain-5 then gain-1 comparison; 5/6 within two minutes, desktop/keyboard/phone |
| #78 | Spoken vs typed multilingual edits | Opt-in speech rehearsal, editable transcript, utterance interruption, provider adapter and multilingual synthetic suite | After synthetic checks, 12 consented volunteers (4 per language preference), counterbalanced tasks, planted wrong number; report 10/12 and median time/cost |
| #79 | Does the linked mechanism help predict an unseen limit? | Four-bar limit/rate model, composed views, linkage planner and tests | Six engineering volunteers with new crank length, matched stills comparison, rubric dry-run; 5/6 threshold |
| #80 | Replicate prediction experiment in a second STEM subject? | Prediction engine and math-correctness modules reusable | Requires a reviewed positive larger comparison from #44/#75 first; otherwise record declined/retired decision |

## Aggregate-status rule

Record only aggregate counts, thresholds and a proceed/revise/stop decision. Never put names, study codes, chat, raw responses, recordings or participant-level records in GitHub. The matching rehearsal uses dummy codes only (`VAAAAAA`–`VFFFFFF`); real study codes stay on paper/local device.

No human-subject observation has been conducted by the automated coding session that prepared this record.

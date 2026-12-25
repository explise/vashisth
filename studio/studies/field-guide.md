# Facilitator guide for Vashisth

**Draft for human review. No participants enrolled and no outcomes recorded here.** Keep this answer key away from participants. Read the [issue checklist](learner-studies-status.md) for dependencies.

## Rehearse offline

Use an isolated browser profile on loopback. Saving a worksheet replaces that profile's checkpoint. From the repository root, start a separate server.

```sh
env -u SARVAM_API_KEY -u OPENCODE_API_KEY VASHISTH_STUDY_SPEECH=0 VASHISTH_STUDY_FIXTURES=1 PORT=18325 node studio/server.mjs
```

In a second terminal with Python Playwright and Chromium installed, run the synthetic flows.

```sh
export VASHISTH_URL=http://127.0.0.1:18325/
python3 studio/tests/worksheet.py
python3 studio/tests/delayed-review.py
python3 studio/tests/speech-study.py
node --test studio/tests/rubrics.test.mjs
```

The speech test intercepts transcription and uses a fake microphone. Study pages are disabled by default. Clear the isolated profile between volunteers, retaining it through any scheduled return.

## Before enrollment

1. Record the build, protocol revision, language review, access checks, scoring agreement and facilitator approval privately. Resolve dependencies first. Rehearse one passing and one failing case per task. Freeze variants and order before seeing responses.
2. Explain purpose, follow-up, retention, access and withdrawal in the preferred language. Obtain voluntary consent before observation. Offer an accessible alternative or a stop at any time. Use synthetic materials only. Never collect names, recordings or raw answers in this repo.
3. Say “We are testing the activity. You can stop or skip. Please try it on your own and tell me how you decided.” Lock the first choice and reason on paper before revealing feedback. Log help and technical interruptions separately. Stop on unexpected disclosure or unconfirmed changes.
4. Preserve assigned denominators. Report completion, reasoning, time, access barriers, missingness and incidents separately. Suppress small identifying breakdowns. Review each threshold with a human before deciding to proceed, revise or stop. These small pilots cannot establish population effects.

## Flight sequence

**#27** Recruit six mechanics learners, two per English, Hindi and Hinglish preference. Include phone and desktop keyboard use. Ask “In your own words, what is this asking you to predict? Enter your prediction.” Start timing when the task appears. Count unaided submissions within 45 seconds regardless of correctness. Five of six and zero premature cues are required. Review every misunderstood translation. A coached correct answer fails independence.

**#28** Use the same six with fresh pairs, held on paper to delay feedback. Ask “Which travels farther, or are they equal? Why?” At equal speed, equal launch and landing height and no drag, 20° and 70° tie, while 40° beats 20°. Alternate pair order. Require both choices and reasoning about complementary angles under equal conditions in any equivalent wording. A tie attributed to identical heights fails. Require four of six. Keep these six out of #29.

**#29** Wait for #26, #27 and #28. Obtain learning design, native speaker and facilitator review of the [matched script and frames](matched-worked-example.md). Repeat the [dummy matching rehearsal](matching-rehearsal.md). Randomize 40 new volunteers equally within a balanced schedule by language and prior exposure. Give each arm six minutes with identical wording and no chat, hints or extra instruction. Only the interactive arm manipulates the graph. Counterbalance item order and immediate A versus B. Use the unused set at 20–28 hours. Use paper cards if reopening would reset the set. Score both delayed comparisons correct without help as one success. Keep matching codes offline.

Run the scorer with only `interactiveReturns interactiveBoth staticReturns staticBoth`. It divides successes by 20 per arm, shows returner-only rates, a Newcombe 95% interval and extremes for missing outcomes. Require 16 returns per arm and a lead of at least three successes (15 percentage points). Check differential attrition and item difficulty. A scheduled return measures scheduled recall.

**#44** Review #29 before expansion. Record the observed difference, interval, missingness and failed criteria or reason to expand. Predeclare baseline, meaningful effect, attrition, allocation, stopping rule and analysis with a qualified reviewer. The exported `planningSize(baseline,delta,attrition)` in score.mjs approximates independent equal arms at two-sided 5% significance and 80% power. Recheck assumptions before enrollment. If approved, run the larger comparison and report an effect with a 95% interval. Otherwise document the reviewed reason to revise or stop.

## Other facilitator cards

**#64** Split six learners evenly across [/studies/worksheet.html?set=A](http://127.0.0.1:18325/studies/worksheet.html?set=A) and set B. Ask “Select Q2, check the draft against the sheet, submit only that question, save and close the tab. Return to the RC lesson and restore it.” The local stub accepts only the exact corrected question. Confirm the negative exponent and paused state at 0.2 s (A) or 0.3 s (B), about 3.16 V. A blocked mistake corrected independently is recoverable. Sending an ID or silently changing the expression stops the study. Require five unaided restorations. Score explanations separately.

**#74** After #28, screen six who confuse filled and remaining fractions and have never seen the fresh case. Use at most two hints during instruction. Ask unaided “18% remains unfilled. How much is filled, and why?” Require four answers of 82% with a whole-minus-remaining explanation and zero leaks. Rehearse correct with reason, correct guess, incorrect and skipped cases. Record skips and solution requests separately.

**#75** After #29 review, assign 12 calculus learners. After assisted success in derivatives Practice, offer Schedule review. Explain the same browser and device requirement. No reminders. Allow dismissal. At 48–72 hours use the held-out item, with help only after locking the first answer. Eight assigned learners must succeed unaided. Classify a successful retry after help as assisted, an unsuccessful attempt as missed and no attempt as unattempted, including nonreturns. Keep all 12 in the denominator. This tests feasibility.

**#76** Give six learners a worked example with 200 cases, 40 positives, 30 true positives and 10 false positives. Ask “What did the calculation check? Does it support ‘works for everyone’? Is 17% accuracy consistent?” Accuracy is 90%. Then give 100 cases, 20 positives, 14 true positives and 6 false positives. Require 88% and both prior checks without help from five learners. Investigate any extension of arithmetic verification to an unsupported interpretation.

**#77** Include phone and desktop keyboard among six. Pause Control at gain 5 and two seconds. Ask “Select gain, compare with gain 1 and explain the change in tracking error.” Require five independent successes in 120 seconds and zero accidental time edits. At fixed time the output moves from above to below the unit target, so target minus output changes from negative to positive. A comparison at a different time fails.

**#78** Rehearse [typing A](http://127.0.0.1:18325/studies/voice.html?mode=typed&set=A) and [simulated speech B](http://127.0.0.1:18325/studies/voice.html?mode=spoken&set=B&lang=hinglish&demo=1). Within each language group of four, cross starting mode with starting set, then switch both. Review the English UI and translated prompts with speakers first. Ask for the displayed angle, then “What changed and what stayed the same?” A and B are 35° and 55°. The steeper launch goes higher with the same level-ground range at fixed speed. Plant 45° once in the spoken draft. Require independent correction, both confirmations and correct reasoning from 10 of 12, with zero unintended edits. Count recognition failures separately. Report median confirmation time per mode and actual billed cost including retries divided by successful turns. Leave unavailable cost unknown.

Live testing needs separate consent for external processing, verified provider retention settings consistent with no recordings, an approved microphone check and a successful live preflight. Only then enable `VASHISTH_STUDY_SPEECH=1` alongside fixtures and a server-side `SARVAM_API_KEY`, and omit `demo=1`. Use `lang=hinglish` for code mixing. Stop or the ten-second timeout sends audio to [Sarvam transcription](https://docs.sarvam.ai/api-reference-docs/speech-to-text/transcribe). Cancel before stop discards capture. The adapter requires a numeral, caps requests at 24 per process and retains no audio files. Never use demo results in the live cohort.

**#79** Give six engineering volunteers a four-bar with ground 80, crank 10, coupler 55 and rocker 45. Compare motion with matched training stills at 0°, 90° and 180°. Balance order and swap fresh crank lengths across conditions. Ask “Will the crank turn all the way? What limits it?” A length of 15 keeps pivot distance within 65–95, inside the reachable 10–100. At 60 it exceeds 100 just past 90°. Require five correct unaided motion predictions with reach reasoning. Report still performance separately. A guess based on visual speed fails.

**#80** Wait for a reviewed positive larger #44 comparison and #75 feasibility. If expansion is declined, document that reviewed decision and retire the follow-up. Otherwise freeze a powered 1:1 randomized calculus protocol with matched static instruction, 48–72 hour delayed test and a proposed 15-point minimum effect. Reserve fresh slopes such as 3x² at x=2 and 2x² at x=4 (12 and 16). Score both correct unaided among all assigned, show missing-outcome bounds and a 95% interval. Restrict conclusions to the tested task and population.

## Offline scoring

Run `node studio/studies/score.mjs 27 < /path/outside-repo/counts.json` with the relevant issue number. Except #29, supply integer counts for `observed` (accounted participants including known nonreturns), `completed` (attempted through submission), `qualified` (full rubric) and exactly the extra fields below. Enter zero for verified zero counts. Never impute unknown counts. No automatic decision is available for #44 or #80.

| Issue | Additional counts |
|---|---|
| 27 | english hindi hinglish phone keyboard help leaks |
| 28 | bothCorrect (including correct guesses) |
| 64 | disclosures altered |
| 74 | skips solutions leaks |
| 75 | assisted missed unattempted |
| 76 | wholeAnswerTrustErrors |
| 77 | timeEdits phone keyboard |
| 78 | english hindi hinglish unintendedEdits plantedErrors |
| 79 | stillTrials |

Count people affected per field, including help requested before submission. For #75 count any locked first answer as completed. For #79 use motion for the primary counts. Retain the separate stills comparison in the aggregate report. The CLI cannot verify consent, timing, rubric fidelity or reviewer approval.

Publish only reviewed aggregates with build and protocol versions, assigned and returned counts, completions, qualifying explanations, timing, access barriers, incidents, uncertainty where relevant, decision, rationale and outstanding limits.

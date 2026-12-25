# Vashisth Studio

Run `zsh start.zsh` in this directory, then open [the studio](http://127.0.0.1:8321/). Node 24 was used for development. There are no runtime packages to install. The launcher reads `OPENCODE_API_KEY` (or `SARVAM_API_KEY` when `TUTOR_PROVIDER=sarvam`) from your interactive zsh environment. Use `node studio/server.mjs` directly to inherit the current environment. Without a key, all scenes and practice still work, and chat is offline. `TUTOR_PROVIDER` selects `deepseek` (default) or `sarvam`; provider credentials stay server-side and are never forwarded between providers.

The active product lives in studio/. The earlier single-graph Python prototype, where present in the working directory, is retained for historical comparisons and is outside the Studio package. Its HTTP protocol differs. Studio does not invoke Python at runtime.

## Try a lesson

1. [Projectile motion](http://127.0.0.1:8321/#flight) compares complementary angles. Drag the gold marker horizontally. Ask “Pause at the apex. Which component is zero?”
2. Ask “Switch to the unit circle and stop at 150 degrees.” Ask a follow-up in Hindi. Start typing while it plays to pause.
3. [The derivative](http://127.0.0.1:8321/#derivative) includes a corner at |x|. Select abs and set x to zero. Change the sign of the initial gap. Compare the two one-sided slopes.
4. [Charging a capacitor](http://127.0.0.1:8321/#rc) starts with 2 kΩ, 100 µF and 5 V. One time constant is 0.2 seconds. Compare two capacitances.
5. [Binary search](http://127.0.0.1:8321/#search) uses the odd numbers 1 through 15. Pick an even target and step through a miss.

Open Lessons to browse all 21. Drag the diagram or use the sliders. With the canvas focused, Space plays or pauses and arrows step through the lesson. Practice gives one conceptual question per scene, a hint and an explanation. The first question in each lesson is a fixed exercise and may specify its own values. Switching manually starts a fresh conversation. Reset clears this lesson's chat. The scene and chat reset on reload.

- **Prediction before you play:** a fresh flight tab opens with a short prediction activity before paths/readouts are shown. Choose one explicit answer (keyboard arrows/Space/Enter supported), submit, and see both 30°/60° landings at 35.31 m. Language can switch between English, Hindi, Hinglish; Reset does not clear a locked first choice. Exit without scoring remains available. The separate range-comparison check (Set A/B, local deterministic scoring) records only anonymous assignment/outcomes and never touches regular practice storage.
- **Four-bar linkage:** the extra Engineering lesson shows the planar linkage, reach limit at 90° for an 80/60/55/45 mm chain, and a synchronized signed rocker-rate plot (physical crank rate 2 rad/s, separate from playback speed).
- **Selection, comparison and markers:** in feedback control and derivatives, select diagram components by tap or keyboard to inspect/describe them or bind conversational edits to the selected object. Pin one baseline in control/vibration to compare curves and readouts on shared physical inputs; markers keep a model-coordinate moment through resize/seek and require explicit restoration if parameters changed.
- **Saved files and print:** save/restore/delete one local checkpoint, export/import a data-only scene file with preview, and preview/print a private study sheet of the current frame.
- **Local imports:** the underlying review/picker modules support selected-question review, local text-PDF passage selection, and a handwriting-transcription trial (the gate currently fails without a real local model, so manual entry remains the default).
- **Studies:** [matched worked example](studio/studies/matched-worked-example.md) and [anonymous matching rehearsal](studio/studies/matching-rehearsal.md) document the pilot preparation. [Screen-reader prediction transcript](studio/tests/screen-reader-prediction.md) records the keyboard/live-region path.

After the conceptual check, projectile motion, derivatives and binary search each offer two more problems. Try each one independently, then retry after a hint if needed. The score separates first attempts from retries. Only outcome categories persist in sessionStorage for this tab. Practice saves no answers, identity or chat.

The [Orca walkthrough](studio/tests/screen-reader.md) records keyboard navigation and spoken summaries with reduced motion enabled.

## Live editing and playback

- Choose Undo on the latest tutor receipt to restore the previous lesson, controls, position and speed while paused. The conversation stays in place. Manual graph changes invalidate Undo.
- Recognized claims about playback, projectile phase and complementary ranges use computed observations. Unfamiliar wording and other free-form answers can still contain errors. An ambiguous branch rotation with a three-leaf tree prompts a clarification before the tutor interprets graph labels.

- Try “Set my launch angle to 55 degrees and pause at the apex.” Then ask “What just changed?” or “Switch to sine with point A at 1, gap 0.5 and play it at half speed.”
- The short commands `pause`, `resume`, `replay`, `next step`, `previous step`, `go to 50%`, `slower` and `play at 0.5x` run locally. Dragging or typing pauses playback. Moving a parameter slider during playback keeps the scene moving.
- During a live edit, the browser applies a validated plan before the explanation is ready. A receipt records the scene at that instant. The current speed and status appear above chat. Explanations can still be wrong, particularly where the same number describes both a fraction and a rate.
- The browser sends controls and periodic progress to the loopback harness at /frame. The server retains at most eight recent actions and the latest frame per session in memory, with a 15-minute idle expiry and a 64-session cap. Tick events do not call the model. The browser acknowledges the planned frame using a single-use identifier. Out-of-order events are ignored except for a matching single-use edit confirmation overtaken by playback ticks or completion. It confirms the edit without rewinding the live frame. New edits cancel pending narration. Reloading creates a fresh session.
- The live HTTP interface uses POST /ask with Accept application/x-ndjson for early edits and POST /frame for acknowledgement. The original JSON request mode remains available for tests and returns a complete plan without modifying any connected browser.

## Engineering notes

- catalog.mjs registers 21 simulations (20 original plus the four-bar linkage). Each lesson supplies controls, progress mapping, a deterministic readout, drawing and pointer mapping. See studio/CONTRACT.md for new lessons.
- core.mjs validates the complete command including unknown keys, finite bounds, step increments and choices. The browser also rejects stale revisions. The model can request registered changes only. No generated code is evaluated.
- Local verification (`verification.mjs`, `units.mjs`, `polynomial.mjs`) computes counts, RC units, Euler iterates and polynomial derivatives before model copy is shown; conflicting claims are suppressed and inputs/formulas/limits are inspectable from the checked-calculation panel. `sceneplan.mjs` validates versioned data-only composed plans in both browser and server with node/sample budgets; `composed.mjs`, `adapters.mjs`, `primitives.mjs`, `fourbar.mjs` and `synced.mjs` share one modeling/view interface.
- Tutor features include clarification of ambiguous quantities, selected-object edits, hint-stage answer filtering, explicit Undo receipts, active practice-attempt carry-over for chat handoffs, and local relative/pinned comparisons. Free-form explanations can still contain errors not covered by a local check.
- server.mjs restricts HTTP access to loopback. `providers.mjs` maps DeepSeek and Sarvam chat completions to the validated completion interface, reports configured/unavailable/failed states at `/status`, bounds timeout/input/session budget, and records aggregate telemetry without prompt content. Live Sarvam connections were not verified in this environment. `voice-input.mjs`, `narration-speech.mjs` and `utterance.mjs` implement review, captions and immediate interruption semantics; live Bulbul/Saaras audio was not exercised.
- All code in studio/ is ES modules plus HTML/CSS. The only shared model import outside studio/ is lab/models/search.mjs. No Blood runtime or third-party animation library is required.

## Verification

Run from the Vashisth directory. The offline tests need no API calls.

```sh
node --test --test-isolation=none studio/tests/*.test.mjs lab/tests/*.test.mjs
node studio/tests/evaluate.mjs
python3 studio/tests/browser.py
python3 studio/tests/interactions.py
python3 studio/tests/learner.py
python3 studio/tests/adaptive.py
python3 studio/tests/composable.py
python3 studio/tests/live-interaction.py
python3 studio/tests/files.py
python3 studio/tests/prediction.py
```

The browser checks need a running Studio server, Python Playwright and Chromium. The generated evaluation.json contains 315 parameterized tasks, including hints, metric reading, control changes and missing inputs. The offline checks verify reference states, not the correctness of 315 tutor responses.

The optional runs below send requests to the configured account and replace local test outputs. Run with the Studio server active.

```sh
node studio/tests/live.mjs --live
node studio/tests/audit.mjs --live
python3 studio/tests/browser.py --live
python3 studio/tests/live-controls.py --live
python3 studio/tests/live-narration.py --live
```

live.mjs checks expected scene selection and curve where specified. audit.mjs records answers to 30 STEM questions from lab/undergraduate/cases.tsv for review. The original cases include advanced material beyond the visual catalog. A correct route does not guarantee a correct answer.

## Verification snapshot

- 497 named offline tests passed on Node 24, including 1,000 state transactions in one property-style check, 48 academic fixtures, 36-turn multilingual replay per provider, all nine response combinations per assessment set, and provider/voice/import/storage cases. The 315-entry exercise bank is separate.
- The browser sweep passed on 21 scenes at 1360 and 360 CSS pixels. Additional browser checks passed for adaptive hints/fresh-case reasoning, selection/pinned comparison/markers, composed plans/four-bar/synced flight views, checkpoint/print/scene-file flows, prediction/assessment languages and widths, and delayed reply cancellation. Requests to the tutor provider were blocked or mocked where required.
- 12/12 routes matched in the last saved multilingual run; the new synthetic multilingual suite passes 12/12 turns per language for both provider adapters. This checks routing and synthetic explanations, not the academic correctness of live responses.
- The audit and optional live runs remain manual/optional because the audit answers are not automatically graded. The classifier helper tests now require locally verified counts and reject contradictory claims.
- Human-subject protocol items (E1/E3/E4 and related learner-study issues #27–#29, #44, #64, #74–#80) have no participant observations in this repository; they remain open/blocked pending consented human sessions.
- The rendered Hallmark check retained the advisory findings and the mandatory stamp check. The existing Vashisth design does not include Hallmark's optional CSS branding stamp. Desktop and phone diagrams were also reviewed visually.

### Learner studies

The [facilitator guide](studio/studies/field-guide.md) covers all 12 pending questions, the opt-in local worksheet and speech rehearsals, and offline aggregate scoring. Practice also supports an optional 48–72 hour calculus review. No participant outcomes are included.

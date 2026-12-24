# Vashisth Studio

Run `zsh start.zsh` in this directory, then open [the studio](http://127.0.0.1:8321/). Node 24 was used for development. There are no runtime packages to install. The launcher reads OPENCODE_API_KEY from your interactive zsh environment. Use `node studio/server.mjs` directly to inherit the current environment. Without a key, all scenes and practice still work, and chat is offline.

The active product lives in studio/. The earlier single-graph Python prototype, where present in the working directory, is retained for historical comparisons and is outside the Studio package. Its HTTP protocol differs. Studio does not invoke Python at runtime.

## Try a lesson

1. [Projectile motion](http://127.0.0.1:8321/#flight) compares complementary angles. Drag the gold marker horizontally. Ask “Pause at the apex. Which component is zero?”
2. Ask “Switch to the unit circle and stop at 150 degrees.” Ask a follow-up in Hindi. Start typing while it plays to pause.
3. [The derivative](http://127.0.0.1:8321/#derivative) includes a corner at |x|. Select abs and set x to zero. Change the sign of the initial gap. Compare the two one-sided slopes.
4. [Charging a capacitor](http://127.0.0.1:8321/#rc) starts with 2 kΩ, 100 µF and 5 V. One time constant is 0.2 seconds. Compare two capacitances.
5. [Binary search](http://127.0.0.1:8321/#search) uses the odd numbers 1 through 15. Pick an even target and step through a miss.

Open Lessons to browse all 20. Drag the diagram or use the sliders. With the canvas focused, Space plays or pauses and arrows step through the lesson. Practice gives one conceptual question per scene, a hint and an explanation. The first question in each lesson is a fixed exercise and may specify its own values. Switching manually starts a fresh conversation. Reset clears this lesson's chat. The scene and chat reset on reload.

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

- catalog.mjs registers 20 simulations. Each lesson supplies controls, progress mapping, a deterministic readout, drawing and pointer mapping. See studio/CONTRACT.md for new lessons.
- core.mjs validates the complete command including unknown keys, finite bounds, step increments and choices. The browser also rejects stale revisions. The model can request registered changes only. No generated code is evaluated.
- tutor.mjs routes requests. Visual explanations use observations.mjs to include local values and units. General questions skip scene observations and get a second reasoning pass from the same provider. This check can still miss errors. The question, limited chat history and recent playback context are sent to OpenCode Go when you ask the model. No uploads, microphone or voice generation. Keep private records out of chat.
- server.mjs contains the DeepSeek provider adapter and restricts HTTP access to loopback. A future Sarvam adapter must match the completion interface and pass the same tests. No Sarvam connection has been verified.
- All code in studio/ is ES modules plus HTML/CSS. The only shared model import outside studio/ is lab/models/search.mjs. No Blood runtime or third-party animation library is required.

## Verification

Run from the Vashisth directory. The offline tests need no API calls.

```sh
node --test --test-isolation=none studio/tests/*.test.mjs lab/tests/*.test.mjs
node studio/tests/evaluate.mjs
python3 studio/tests/browser.py
python3 studio/tests/interactions.py
python3 studio/tests/learner.py
```

The browser checks need a running Studio server, Python Playwright and Chromium. The generated evaluation.json contains 300 parameterized tasks, including hints, metric reading, control changes and missing inputs. The offline checks verify reference states, not the correctness of 300 tutor responses.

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

- 358 named offline tests passed on Node 24, including 1,000 state transactions in one property-style check. The 300-entry exercise bank is separate.
- The browser sweep passed on 20 scenes at 1360 and 360 CSS pixels. A mock delayed reply was excluded from later conversation history. Live English and Hindi scene switches worked.
- 12/12 routes matched in the last saved multilingual run. Earlier trials varied as the prompts were refined. This checks scene selection, not the academic correctness of every response.
- All 30 sampled STEM questions returned without a graph command. Responses still contain mistakes. In particular, a tree question was read geometrically and a classification result was miscalculated. The audit generates local results excluded from Git. The subsequent binary classifier helper supplies checked counts for recognized cases. Run node studio/tests/verify-counts.mjs --live for two examples. Both passed in the last run. Language interpretation and extracted counts can still be wrong.
- The rendered Hallmark check retained the advisory findings and the mandatory stamp check. The existing Vashisth design does not include Hallmark's optional CSS branding stamp. Desktop and phone diagrams were also reviewed visually.

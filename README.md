# Vashisth

**An AI tutor built for Indian students, with real-time STEM animations.**

Your textbook says *vertical velocity is zero at the highest point*. Your question might sound more like this.

> “Agar vertical velocity zero hai, toh ball aage kaise ja rahi hai?”

Ask in **Hindi, Hinglish or English**. Vashisth can pause the animation at the top of the arc, explain what the arrows mean and change the launch angle as you experiment.

![Vashisth paused halfway through a 55° launch, with the velocity arrow pointing right, a second trajectory for comparison and the tutor explaining the motion](docs/projectile-motion.png)

Look at the arrow pointing right. At the top of this 55° launch, the ball is still moving horizontally at **11.47 m/s**. Only its upward motion has stopped.

## From an English textbook to a Hinglish conversation

Vashisth is designed for students in India studying undergraduate science, maths and engineering. You can keep the technical terms from your textbook and ask the rest of the question in the language you use with classmates.

| What you’re studying | Try asking Vashisth |
| --- | --- |
| Calculus | “Graph pe x ko zero ke paas le jao. Left aur right se slope alag kyun hai?” |
| Circuits | “कैपेसिटेंस दोगुनी कर दो। अब कैपेसिटर को चार्ज होने में ज़्यादा समय क्यों लगता है?” |
| Algorithms | “Pause binary search here. How do we know the answer can’t be in the left half?” |

With [Sarvam voice enabled](#sarvam-tutoring-and-voice), you can speak a question, check the transcript and hear the answer in Hindi or English. If the question starts on a printed page, [bring the exercise into the lesson](#ask-from-a-book) and check the equations before sending it. All 21 simulations and their practice questions also work offline.

[Run locally](#run-locally) · [Explore 21 lessons](#lesson-library) · [Enable voice and textbook questions](#connect-an-ai-tutor) · [Build a lesson](studio/CONTRACT.md)

## Try a one-minute lesson

1. Open **Projectile motion** and choose English, हिंदी or Hinglish for the opening activity. Predict which launch will travel farther, 30° or 60°. Submit your choice to reveal both paths, or choose **Exit to lesson**.
2. With a tutor connected, try “Launch angle 55 degrees kar do aur highest point pe rok do.” You can also set the angle slider to 55° and choose **Jump to apex**.
3. Ask “यहाँ गेंद की कौन सी velocity zero है?” The tutor receives the current frame, including the angle and playback position. Compare its answer with the arrow on the graph.
4. Change the launch angle from 55° to 35°. Compare the landing points and peak heights. Which quantity stayed the same?

The browser animates a library of interactive simulations. The AI can switch lessons, change supported parameters and control playback. Each scene has its own mathematical model, so a student can keep experimenting while an explanation loads. The current library limits which concepts Vashisth can animate.

Choose **3D view** in projectile motion, the simple pendulum or the moving load on a beam. Turn the view with the camera slider or its arrow keys. The same equations drive the rotating projection and the readouts. Drag across the canvas to scrub through time or load position.

![A moving point load on a beam with its two reactions in a rotated 3D view](docs/beam.png)

## What students can do

| Goal | In the studio |
| --- | --- |
| Examine a moment | Pause, replay, change speed or step through a lesson. With the diagram focused, press Space to play or pause and the arrow keys to step. Typing pauses the animation. |
| Edit a running simulation | Move a slider during playback or ask the tutor to change a value. **Undo** restores the previous scene and speed, paused. A manual graph edit invalidates that undo. |
| Compare two cases | Pin a baseline in feedback control or forced vibration. Inspect a selected component in feedback control or a point on the derivative graph. Mark a position to revisit it. |
| Practice independently | Try a conceptual question in every lesson. Get a hint, retry and read the explanation. Projectile motion, derivatives and binary search have additional problems. |
| Keep a result | Save one local checkpoint, export or import a scene file with a preview, or print a study sheet of the current frame. A reload starts a fresh conversation. |

Most interface labels are in English. The studio supports reduced motion, keyboard navigation and spoken summaries through a screen reader. See the [keyboard walkthrough](studio/tests/screen-reader.md) and [prediction transcript](studio/tests/screen-reader-prediction.md).

## Lesson library

Open **Lessons** to switch subjects. The [catalog](studio/catalog.mjs) contains 21 simulations.

| Subject | Lessons |
| --- | --- |
| Physics | Projectile motion, simple pendulum, Kepler’s second law, wave interference |
| Mathematics | The derivative, unit circle, signed area, Euler’s method |
| Engineering | Charging a capacitor, moving load on a beam, forced vibration, feedback step response, four-bar linkage |
| Computer science | Binary search, stable insertion sort, breadth-first search, factorial call stack |
| Chemistry and ecology | Melting ice, logistic growth |
| Probability and statistics | Bayes and base rates, sampling distribution |

Try setting the derivative graph to `abs` at zero and approaching from both sides. In binary search, choose an even target in the list of odd numbers and step through the unsuccessful search. In the four-bar lesson, watch the rocker-rate plot as the linkage approaches its reach limit.

## Run locally

Use **Node.js 24** and a modern browser. The app uses JavaScript modules, HTML and CSS. No package installation or build step is required.

From the repository root, run one of these commands.

```sh
# Use credentials exported by your interactive zsh configuration
zsh start.zsh

# Or use the environment of your current shell
node studio/server.mjs
```

Open the local address printed in the terminal. The server listens on `127.0.0.1` and defaults to port `8321`. Set `PORT` to change it. With no keys, the animations, controls, prediction and practice work locally. AI chat requires a provider key.

## Connect an AI tutor

### Sarvam tutoring and voice

Use **Sarvam 105B** to plan animation edits and explain the confirmed frame. The browser computes and draws the motion. Sarvam also handles speech, textbook images and language tools.

Export only `SARVAM_API_KEY` outside the repository and run `zsh start.zsh`. To set it explicitly in your current shell, run

```sh
ANIMATION_PROVIDER=sarvam TUTOR_PROVIDER=sarvam \
BOOK_PROVIDER=sarvam VASHISTH_LANGUAGES=1 VASHISTH_VOICE=1 \
node studio/server.mjs
```

When you split the roles, a question can reach **both providers**, including up to three recent exchanges, scene values and relevant selection or practice context. The planner also classifies requests that require no visual change. A validated edit appears before the explanation. A failed planner call never switches providers. A failed explanation after a successful edit leaves the new frame visible with an Undo option. Each external request can incur charges.

| Capability | How to try it |
| --- | --- |
| Saaras v4 | Choose **Talk** in a browser supporting WebM recording. Finish or the 15-second limit sends the clip to Sarvam. Cancel before then to discard. Review the transcript and correct numbers before sending. |
| Bulbul v4 Flash | Send a voice question while paused. Sarvam receives the reply text for speech. Start typing or move a control to stop the audio. |
| Sarvam Vision | Select **Book page**, choose a cropped image and press **Read image**. Check the draft, especially degree symbols and exponents. |
| Sarvam Translate | Select an Indian language, open **Language tools** and translate the lesson introduction. |
| Sarvam Transliterate | Type a Roman-script draft, choose **Convert typing** and inspect it before choosing **Use this draft**. Sending remains a separate step. |

The tutor language menu supports Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia and English. Auto follows the question for tutoring and uses a Hindi or English speech heuristic. The menu changes the requested reply language, voice language and key input labels. Some computed messages and controls remain in English. Translation quality varies. Confirm any formula against the original.

**Low data** skips routine frame updates during playback and dragging, reduces the size of newly selected images and keeps replies in text. Voice questions still upload a clip when you choose Talk. The next tutor turn includes the latest frame.

### Other configurations

Use an **OpenAI-compatible Chat Completions** endpoint for either role by selecting `compatible`. Set `COMPATIBLE_BASE_URL` (including any API version, e.g. `https://example.org/v1`), `COMPATIBLE_MODEL` and `COMPATIBLE_API_KEY` on the server. The adapter appends `/chat/completions` and uses bearer authentication. HTTP is allowed only on loopback. Models must return a JSON object in message content and follow the lesson command schema. For an external planner with Sarvam tutoring, run `ANIMATION_PROVIDER=compatible TUTOR_PROVIDER=sarvam zsh start.zsh`.

With both `OPENCODE_API_KEY` and `SARVAM_API_KEY` available and no overrides, DeepSeek V4.1 Flash through OpenCode Go plans edits and Sarvam explains them. For a single-provider test use `TUTOR_PROVIDER=deepseek node studio/server.mjs` or `TUTOR_PROVIDER=sarvam node studio/server.mjs` with ANIMATION_PROVIDER unset. Direct Node startup needs explicit flags for voice, language tools and Sarvam Vision. Set `VASHISTH_VOICE=0` or `VASHISTH_LANGUAGES=0` to disable the corresponding tools in the launcher.

For a password-protected review environment, see [private preview setup](deploy/README.md).

### Ask from a book

1. Choose **Book page**. Select a cropped exercise image, pick a passage from a simple text PDF or type a question. For a scanned PDF, take a screenshot of the exercise.
2. PDF text extraction runs locally. For images, **Read image** sends a converted JPEG to the displayed vision provider. Remove personal details before this step.
3. Review the editable draft, especially signs, units, exponents and degree symbols. Keep the relevant question within 1,500 characters. **Send to tutor** starts a fresh exchange using the reviewed text and current scene. The text providers receive the edited draft and current lesson context, with earlier chat excluded. They do not receive the original image.

The Sarvam path uploads the image to Document AI, polls for completion and returns ordered text blocks. It flags a narrow correction for misread degree symbols. No automatic submission follows. The optional OpenAI-compatible image adapter remains available with `BOOK_PROVIDER=compatible`, `BOOK_VLM_BASE_URL`, `BOOK_VLM_MODEL` and an explicit `BOOK_VLM_API_KEY`. It appends `/chat/completions` to the base URL. Remote endpoints require HTTPS. Loopback endpoints also support HTTP without a key.

## How real-time editing works

1. **Capture the frame.** The [browser](studio/app.mjs) keeps the diagram, readouts and playback controls in sync. It sends progress and control events to the local [session handler](studio/harness.mjs) at `/frame`. Animation ticks never call a model.
2. **Interpret the request.** Short commands such as `pause`, `replay`, `next step` and `go to 50%` run locally. For a tutor turn, `/ask` receives the question, recent conversation and scene state. The [tutor](studio/tutor.mjs) can ask for clarification or request an edit.
3. **Validate and animate.** The [command validator](studio/core.mjs) checks the scene, fields, bounds, increments and choices. The browser can apply a streamed edit before the explanation arrives. It rejects stale revisions so a delayed response cannot overwrite a newer edit. The app never executes model-generated code.
4. **Explain the result.** The browser acknowledges the applied frame and displays an edit receipt. [Local checks](studio/verification.mjs) cover selected calculations, including RC units, Euler steps and polynomial derivatives. Free-form answers and interpretations of longer exercises can still be wrong. Check the receipt and readouts against the requested change.

The server keeps provider keys on the server side. The local frame history holds the latest frame and up to eight recent actions per session, expires after 15 idle minutes and supports up to 64 sessions. Practice stores outcome categories in the browser tab. The prediction activity and optional assessments can also retain choices, item order, responses and scores in session storage. Longer revision storage requires opt-in. Exported files and saved checkpoints are separate from chat history.

Inspect `/status` for configured providers and availability. The default tutor request limit is 40 per provider client per server process with a 35-second timeout. Override these with `TUTOR_SESSION_BUDGET` and `TUTOR_TIMEOUT_MS`. Image and speech requests have separate limits.

## Development and verification

Start with the [lesson contract](studio/CONTRACT.md). Add a scene under [studio/scenes](studio/scenes), register it through the catalog and test a subject-specific invariant. Keep the drawing, numerical readout, pointer mapping and keyboard controls tied to the same state.

Run the offline Node tests from the repository root.

```sh
node --test --test-isolation=none studio/tests/*.test.mjs lab/tests/*.test.mjs
```

For browser checks, install Python Playwright and Chromium. Start a test server with a dummy credential and a disabled upstream so the UI can exercise tutor controls without contacting a provider.

```sh
TUTOR_PROVIDER=deepseek OPENCODE_API_KEY=offline-fixture \
OPENCODE_API_URL=http://127.0.0.1:1/disabled PORT=8321 node studio/server.mjs
```

In another terminal, run

```sh
export VASHISTH_URL=http://127.0.0.1:8321/
for test in browser interactions learner adaptive composable live-interaction files prediction workspace book talk
do
  python3 "studio/tests/$test.py" || exit 1
done
```

Run `python3 studio/tests/india.py` separately for the authenticated local preview, language controls, rotated views and reset behavior. It starts its own servers.

The browser checks use fixtures for provider interactions. The book and voice tests use a synthetic page and microphone. The offline suite verifies behavior and reference calculations. It cannot establish the accuracy of live explanations or student learning outcomes.

<details>
<summary>Evaluation tools and learner studies</summary>

Run `node studio/tests/evaluate.mjs` to regenerate the exercise bank and check reference states. The optional commands below require a running server with real credentials. They send live requests and can replace local test outputs.

```sh
node studio/tests/live.mjs --live
node studio/tests/audit.mjs --live
python3 studio/tests/browser.py --live
python3 studio/tests/live-controls.py --live
python3 studio/tests/live-narration.py --live
```

Review the answers separately from scene routing. The academic audit includes topics beyond the animation catalog.

The [facilitator guide](studio/studies/field-guide.md), [worked example](studio/studies/matched-worked-example.md) and [matching rehearsal](studio/studies/matching-rehearsal.md) describe the planned learner studies. Participant observations and reviewer sign-off are still pending.

</details>

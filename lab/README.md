# Vashisth lesson research and DeepSeek work queue

> Historical planning notes. See [the current Studio guide](../README.md) for implemented lessons and playback behavior.

## Start with one question across two subjects

**Which goes farther at 20 m/s, a ball launched at 30° or 60°?** Let the learner pick. Rotate one arrow on the unit circle. Project it onto the axes, then carry those two components into the flight view. Leave the first trajectory visible while launching the second. Both hit 35.31 m on level ground without drag at g = 9.81 m/s². Their peak heights differ by a factor of three.

Pause at the top. A learner asks “ऊपर पहुँचकर गेंद रुक क्यों नहीं जाती?” Highlight the horizontal arrow, zero vertical velocity and downward acceleration. Offer a fresh 25°/65° prediction without hints. Then return to the existing derivative lesson and distinguish slope dy/dx from vertical velocity dy/dt. This is the proposed live demo. Run `node lab/demo.mjs` from Vashisth to see the actual numerical observations and a binary search trace.

**Status** — Derivatives is the existing live UI. Circle, flight and search have reviewed DeepSeek Flash calculation modules and tests. Thirteen more tasks are briefs. New renderers, lesson selection, audio and multi-scene tutor routing remain to be built. No new lesson is served by server.py yet.

## Evidence behind the interaction

- [Rey et al., segmenting meta-analysis](https://eric.ed.gov/?id=EJ1217373) found small to medium benefits for retention and transfer. Choose conceptual stops such as the apex, a phase boundary or a comparison. A speed slider alone does not demonstrate learning.
- [Agarwal et al., classroom retrieval review](https://eric.ed.gov/?id=EJ1319572) supports asking learners to recall and predict. Use a second case with a different answer. Test Hindi and English separately with local learners.
- [Bastani et al., high-school math tutoring experiment](https://pmc.ncbi.nlm.nih.gov/articles/PMC12232635/) found risks to unassisted performance from unrestricted AI support. First invite a prediction, then point to evidence, give a hint and allow another attempt. This study did not test Vashisth or DeepSeek.

Measure unaided accuracy on a fresh problem immediately and a day later against a static worked example. Record wrong answers, time to first correct prediction and whether the student needed the final hint. These are proposed checks. No learner trial has been run.

## Scene catalogue

Each ID opens its implementation brief. Sources describe the underlying material. The interactions, bounds and illustrative examples are design choices.

| Brief | What the learner changes and sees | Where the tutor stops and what must hold | Reference |
|---|---|---|---|
| [circle](briefs/circle.md) | Rotate a radius. Its height draws sine on linked axes. | At 150° sine is positive and cosine negative. Switching units must keep the point still. | [OpenStax](https://openstax.org/books/precalculus-2e/pages/5-2-unit-circle-sine-and-cosine-functions) |
| [flight](briefs/flight.md) | Aim a velocity arrow, scrub time, compare two paths. | At the apex vertical speed vanishes while gravity continues. State the no-drag assumptions. | [NASA](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/ballistic-flight-equations/) |
| [search](briefs/search.md) | Select a target and tap which tiles to discard. Reveal a comparison only after the choice. | Every miss shrinks the interval. Include an absent target. Reject unsorted data. | [Princeton](https://algs4.cs.princeton.edu/11model/BinarySearch.java.html) |
| [integral](briefs/integral.md) | Double rectangles under a curve and switch the sample point. | Compare against exact signed area. Regions below zero subtract. | [OpenStax](https://openstax.org/books/calculus-volume-1/pages/5-1-approximating-areas) |
| [dice](briefs/dice.md) | Drop each sample mean into a histogram. Change dice per sample and repeat. | Distinguish more trials from more dice per trial. Check count conservation. | [OpenStax](https://openstax.org/books/introductory-statistics/pages/7-1-the-central-limit-theorem-for-sample-means-averages) |
| [pendulum](briefs/pendulum.md) | Release two bobs together, vary mass or length. | In the small-angle approximation quadrupling length doubles period. Mass cancels. | [OpenStax](https://openstax.org/books/university-physics-volume-1/pages/15-4-pendulums) |
| [orbit](briefs/orbit.md) | Stretch an ellipse and shade sectors over equal times. | Put the star at a focus. Equal time sweeps equal area even when speed varies. | [NASA](https://science.nasa.gov/solar-system/orbits-and-keplers-laws/) |
| [sort](briefs/sort.md) | Insert a card into the ordered prefix. Keep IDs visible on ties. | Ask which equal card stays first. Preserve the original order of ties. | [Princeton](https://algs4.cs.princeton.edu/21elementary/) |
| [bfs](briefs/bfs.md) | Paint walls and predict the next wave on a grid beside its queue. | Reveal shortest unit-cost distances. Mark unreachable cells explicitly. | [Princeton](https://algs4.cs.princeton.edu/41graph/) |
| [melt](briefs/melt.md) | Scrub energy across an ice-water diagram and temperature graph. | Half melted is still 0°C in the ideal pure-water model at 1 atm. Energy differs from time. | [OpenStax](https://openstax.org/books/chemistry-2e/pages/10-3-phase-transitions) |
| [heart](briefs/heart.md) | Tap a chamber, predict the next destination and trace flow with arrows. | Ask which vessel carries blood to the lungs. Show route order without implying one heartbeat per circuit. | [NHLBI](https://www.nhlbi.nih.gov/health/heart/blood-flow) |
| [breath](briefs/breath.md) | Scrub one idealized breath beside a volume graph and moving diaphragm. | At maximum volume flow is zero. Keep the lungs partly inflated at minimum. | [NHLBI](https://www.nhlbi.nih.gov/health/lungs/breathing-benefits) |
| [market](briefs/market.md) | Drag the mango price and see a shortage or surplus. Separately shift demand. | Price alone leaves equilibrium unchanged. The invented demand shift of 15 raises equilibrium price from ₹30 to ₹35. | [St. Louis Fed](https://www.stlouisfed.org/on-the-economy/2025/apr/supply-demand-post-lockdown-inflation-surge) |
| [voice](briefs/voice.md) | Move the object of an English sentence to the front. Rebuild verb agreement. | Ask who cleaned the windows. Actor and tense persist in the curated passive form. | [British Council](https://learnenglish.britishcouncil.org/free-resources/grammar/english-grammar-reference/active-passive-voice) |
| [maps](briefs/maps.md) | Move a tiny patch north on linked projections. | At 60° spherical Mercator multiplies local area by four. Actual area stays fixed. | [USGS](https://www.usgs.gov/faqs/how-are-different-map-projections-used) |
| [timeline](briefs/timeline.md) | Scrub a timeline and match India's constitutional milestones to excerpts. | Separate adoption from general commencement and surface Article 394 exceptions. | [Gazette](https://egazette.gov.in/WriteReadData/1949/E-2358-1949-0000-109779.pdf), [Art. 394](https://www.legislative.gov.in/static/uploads/2025/07/ca7ce5c746fa7480804bbdeb6cb704f0.pdf#page=283) |

## Engineering sequence

1. Keep the shared shell in coordinator hands. app.js currently assumes x, h and a single graph. server.py accepts four curve names. Extract generic play, pause, step, seek, reset and revision handling before adding scenes. Keep the derivative adapter as a regression fixture.
2. Give each scene an ID, bounded input schema, initial state, meaningful stops, a deterministic model, a drawing function and a prediction checker. Continuous scenes sample a time or angle. Discrete scenes index snapshots. Store learner choices separately from computed answers.
3. A learner gesture or tutor command uses the same reducer. Send the tutor only the active ID, revision, allowed actions, visible values, question and short history. Example request from the tutor is `{"scene":"flight","revision":7,"action":"seek","stop":"apex"}`. Allowlist actions per scene server-side. Reject unknown fields and stale revisions. Resolve apexTime locally. Never execute generated code in the lesson. Answer using the resulting observations. Keep controls usable if the tutor times out.
4. Hand off one renderer at a time after defining that interface. For circle use linked circle and wave views. For flight use equal horizontal and vertical scales. For search use keyboard-selectable HTML tiles and a visible interval. Keep labels, touch, keyboard, reduced motion, Hindi text, stop-on-typing and reset in the acceptance tests. Follow Vashisth/AGENTS.md and frontend-design on every visual pass.
5. Build search next to test discrete interaction. Then try voice to test a non-numeric lesson. Require subject review before publishing anatomy or historical material. Keep medical examples educational and free of personal records.

## Run a bounded worker

From the Vashisth directory in zsh with the existing OpenCode key exported, run these commands individually. The first two are local. The last one sends a brief to OpenCode Go and consumes account usage.

```sh
node lab/demo.mjs
node --test lab/tests/*.test.mjs
zsh lab/propose.zsh integral
```

The launcher accepts one brief ID. Review the brief before sending. It uses the plan agent, temporary worker data, a four-minute timeout and a unique proposal file. It does not apply a diff. Run independent IDs in separate sessions only as needed. Start with one and scale to three after review. The three-model pilot used the same plan model and separate temporary directories. It did not measure cost per token. No need to attach the repo, past conversations, credentials or media to briefs.

Check the proposed paths, imports, boundary handling and test assertions. Apply only reviewed changes in the coordinator session. Run the named Node test, then the whole suite. Add an independent counterexample. Reject proposals that change shell code, reach the network or equate a model-generated explanation with a correct answer. Store no secrets in briefs or proposals. Working models are in models/ and the cross-topic checks are in tests/transfer.test.mjs.

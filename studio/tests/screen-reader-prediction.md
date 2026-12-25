# Screen-reader and keyboard transcript — Prediction before you play

Date: 25 December 2026. Environment: local Chromium headless, 375 and 1360 CSS px, renderer accessibility enabled. Transcript below is the captured accessibility tree and live-region text from the browser verification in `studio/tests/prediction.py`; it verifies announcement text and keyboard operation, not audio quality or physical key interception. The same keyboard path should be spot-checked with Orca before external learner sessions.

## Keyboard path before reveal

- Fresh `#flight`: heading “Predict before you play”; conditions “Level ground · launch speed 20 m/s · no air drag · g = 9.81 m/s²”.
- Tab order inside the panel: Study language select → 30° radio → 60° radio → Equal horizontal distance radio → Submit prediction (disabled) → Exit to lesson.
- No radio is checked initially. Assistant/offscreen text contains no 35.31 m, no “longer”, and no reveal sentence.
- Focus 30° radio, press Space: status “Selected choice: 30°”.
- Press Right arrow: 60° radio checked; status “Selected choice: 60°”.
- Focus Submit and press Enter: heading “Reveal”.
- Locked choice text: “Your choice: 60°”.
- Reveal paragraph: “Both 30° and 60° travel 35.31 m. The 60° launch stays in the air longer, but its horizontal speed is lower, so the two ranges match.”
- Live status (once): “Prediction locked. Both 30° and 60° travel 35.31 m. The 60° launch stays in the air longer, but its horizontal speed is lower, so the two ranges match.”
- Activate Reset: the same locked choice and Reveal heading remain; no early state change.
- Switch Study language to हिंदी: heading “उत्तर दिखाएँ”; locked choice “आपका विकल्प: 60°”; reveal “30° और 60° दोनों 35.31 m तय करते हैं। 60° अधिक देर हवा में रहता है, पर उसकी क्षैतिज गति कम है, इसलिए दूरी बराबर है।”
- Switch to Hinglish: reveal “30° aur 60° dono 35.31 m travel karte hain. 60° zyada der hawa mein rehta hai, par uski horizontal speed kam hai, isliye range barabar hai.”
- Activate Continue to lesson: stage canvas, stats region and chat aside become visible; timeline End reaches 100%; no `/ask` request was made.

## Range comparison check (separate scoring)

- From flight lesson tools, activate “Equal vs unequal ranges”.
- Choose Study language and Set A/Set B; activate Start check.
- Both item options are radio groups. Choosing one locks that item (“Item 1 locked”/“Item 2 locked”) and disables its options; no range value or correctness is announced before both are locked and “Reveal both answers” is activated.
- After activation, each item gives the correct comparison and ranges, score text states “1 of 2 correct” or “2 of 2 correct” and that study scoring stays separate from regular practice.

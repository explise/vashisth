# Screen reader walkthrough — Vashisth #4

25 December 2026 · Local Chromium, Orca 46.1, AT-SPI 2.52, reduced motion enabled.

This is a text transcript from Orca’s speech output log. Chromium ran headlessly with renderer accessibility forced on. Orca ran under a private GTK Broadway display and D-Bus session. Its speech server and X11 keyboard grabs were disabled. Playwright sent keyboard events directly to the browser. This verifies live region announcements, without testing physical key interception, audio quality or other screen readers.

In each lesson, Tab through Lessons, Reset and Toggle focused view to the canvas. Press Space to play, wait roughly 650 ms, press Space to pause, then use Right and Left. Tab through enabled playback buttons to the timeline, then press Home and End. No repeated scene summaries were generated during playback. In binary search, Left already reached zero so Home caused no change and no additional announcement.

| Lesson | Key | Orca output |
|---|---|---|
| Flight | Space to pause | Projectile motion. Paused at 39 percent. Rising. Height increased to 4.87 meters. Time increased to 0.8 seconds. Range 35.31 meters. |
| Flight | Right arrow | Projectile motion. Stepped forward at 40 percent. Rising. Height increased to 4.89 meters. Time increased to 0.82 seconds. Range 35.31 meters. |
| Flight | Left arrow | Projectile motion. Stepped back at 38 percent. Rising. Height decreased to 4.78 meters. Time decreased to 0.76 seconds. Range 35.31 meters. |
| Flight | Timeline Home | Projectile motion. Seek complete at 0 percent. Launch. Height decreased to 0 meters. Time decreased to 0 seconds. Range 35.31 meters. |
| Flight | Timeline End | Projectile motion. Seek complete at 100 percent. Landed. Height 0 meters. Time increased to 2.04 seconds. Range 35.31 meters. |
| Search | Space to pause | Binary search. Paused at 10 percent. Target 13. Comparisons 0. Result Ready. |
| Search | Right arrow | Binary search. Stepped forward at 33 percent. Target 13. Comparisons increased to 1. Result Go right. |
| Search | Left arrow | Binary search. Stepped back at 0 percent. Target 13. Comparisons decreased to 0. Result Ready. |
| Search | Timeline End | Binary search. Seek complete at 100 percent. Target 13. Comparisons increased to 3. Result Index 6. |

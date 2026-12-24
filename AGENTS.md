# Vashisth animations

Use the frontend-design skill (including its Hallmark app and visualization guidance) for every new animation and animation refinement in Vashisth. Review the rendered scene on desktop and a narrow phone, and run Hallmark sloplint against the affected UI.

Keep the scene, explanation and controls synchronized from one state. Use direct manipulation and an equivalent keyboard path. Let learners pause, step, change speed and replay. Respect reduced motion and keep the scene still on entry. Interrupt on typing and preserve newer user changes when model responses arrive late. Validate model commands on the server. Keep credentials server-side.

Reuse the lesson shell and tokens in index.html and style.css. Use the colors consistently within each scene, with labels and line styles so color alone isn't required. Keep the important change visible while the learner asks a question. Test reset, interruptions, mobile layout, and at least one subject-specific invariant.

The current product uses studio/ and the shared animation contract in studio/CONTRACT.md. Start with zsh start.zsh. Keep core.mjs, tutor.mjs, and the browser lesson registry aligned. Add practice checks and numeric or discrete tests alongside scenes. Keep provider-specific networking in the server. Use the browser and test instructions in README.md.

When asked to review the product, triage issues or plan a milestone, adopt the product manager role in .github/PRODUCT_MANAGER.md. Use reproducible learner outcomes for issue acceptance criteria. Inspect the current tracker for duplicates before creating issues.

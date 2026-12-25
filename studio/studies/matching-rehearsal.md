# Anonymous next-day matching rehearsal

Purpose: a learner who closes the lesson tab can still return for the follow-up using a paper card, without creating an account and without placing identities, chat, recordings or participant-level records in the repository.

## Facilitator card (single use)

- Study code: `V` + six characters from a random alphabet (example dummy `VAAAAAA`).
- Group arm: `interactive` or `static`.
- Assigned follow-up set: `A` or `B` (the set not used for the immediate assessment).
- Follow-up window: **20–28 hours** after the first session.
- Note: “Keep this card. Return with it inside the window. Do not write your name on it.”

Consent and scheduling are recorded separately from outcomes. The matching ledger stores only: code, arm, assigned set, window hours, and whether a return was matched within the window. No identities, chat, recordings, raw responses or participant-level outcomes are stored in GitHub.

## Paper procedure

1. Reserve two sessions before enrollment (immediate session + follow-up slot).
2. Write one dummy code on each card; maintain a local matching sheet mapping codes to arm/set only. Keep cards and sheet separate from consent forms.
3. At follow-up, accept the card inside 20–28 hours. Match the code to its unused set. Do not guess a missing/ambiguous code.
4. Record only coded arm/set/window and aggregate counts. After pairing, remove temporary matching links; destroy paper mapping when the study closes.

## Rule table

| Case | Action |
|---|---|
| Valid code inside window, first return | Match to its assigned unused set, mark used. |
| Duplicate return for same code | Reject duplicate; record aggregate duplicate count only. |
| Unknown code | Reject without guessing; offer a new card only if protocol allows; record aggregate unknown count. |
| Code outside 20–28 h | Mark expired; do not match or guess. |
| Lost card | Treat as unmatched; note aggregate lost count. |
| Ambiguous hand-written code | Do not guess; ask facilitator/operator to verify against local sheet privately, else reject. |

## Dry-run rehearsal

Run:

```sh
node --test --test-isolation=none studio/tests/studies.test.mjs
```

The rehearsal creates six dummy codes, closes the first-session tabs, shuffles six returns across the 20–28 hour window with different sets, and verifies 6/6 correct matches to the unused problem set. Duplicate, unknown, expired and missing codes are rejected without guessing. Aggregate output from the last rehearsal: `reserved=7, returned=6` (the extra code tests expiry); arm counts interactive=3, static=3; set counts A=3, B=3. Record a new aggregate run before enrollment; do not enroll if any valid code fails to match.

# Production-readiness notes

## Matching (C) — how a donation is scored
Hard rules first (an organisation is either eligible or not; score never overrides this): verified NGO, accepts the category,
diet and cold-storage rules met, free capacity > 0, and travel time (25 km/h + 15 min handling) fits the collection deadline.

Score = 0.30 urgency + 0.25 distance + 0.20 quantity fit + 0.15 category + 0.10 capacity (all 0–100).
Urgency: critical 100, high 75, medium 50, low 25, no open requirement 20. Distance = max(0, 100 − 7·km).
The suggested split is greedy by score: each NGO gets min(quantity left, open need after in-flight allocations, free capacity).

Assessment: urgency already has the largest weight. Raising it would mostly reorder close scores; it does not change who is eligible.
A more targeted improvement is to split by need, not by rank alone, so a critical-need NGO is not starved when a closer NGO absorbs the whole donation.
The weights are design choices, not validated values and were NOT changed. Migration 0011 changes only the suggested split: it is now filled
in order of open-need urgency (critical, high, medium, low, none), then score. Ranking order, scores, eligibility and caps are unchanged.
Existing rows in `matches` store their own score snapshot, and `create_matches` re-checks eligibility and the per-NGO cap itself, so the donor can still adjust every quantity.

## Deleted NGO requirements (E)
Deleting a requirement removes its row; delivering food also reduces it to 0. Before migration 0010 nothing recorded it.
Since migration 0010, posting or removing a requirement writes a `status_events` row ("Requirement posted/removed: N portions of X (urgency)"),
shown in the NGO's own history and the admin user profile. Earlier deletions cannot be recovered and nothing was back-filled.

## Expired collections (D)
`sweep_expired()` moves MATCHED/ACCEPTED/PICKUP ASSIGNED allocations past their deadline to EXPIRED, fails open deliveries, logs an event,
notifies the donor and refreshes the donation. pg_cron job 1 runs it every 5 minutes; it is also called by the app on load and by create/update functions.

## AI text reading (B)
Edge Function `extract-donation` (JWT required, signed-in users only) returns whitelisted suggested fields. The app falls back to the built-in rules
if it is unavailable. Set `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`) under Project Settings > Edge Functions > Secrets. Never put it in the frontend.

## Known limits
- `0009` (pg_cron) cannot be replayed outside Supabase; everything else replays on a blank Postgres.
- Any signed-in user can call `sweep_expired()`. It is idempotent and only applies deadlines that have already passed.
- Verified organisations' name, address and phone are readable by every signed-in user (needed for matching and handover).

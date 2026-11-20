# Model center and mobile chat

Implemented on the `ai` branch. Existing Tarot changes are retained.

## Interaction

- `/models`: named model connections, explicit save vs apply, a test of the draft without switching the effective connection, and a separate memory-retrieval tab.
- The empty configuration list offers one creation button. Once a profile exists, the button moves to the list header.
- Provider presets supply protocol and service root. Model IDs remain editable to support account-specific availability and newly released models.
- Secrets are encrypted by the backend. List responses contain availability flags only. Blank keys on edit retain the saved key.
- Applying a profile updates the existing effective settings used by AI requests. Editing an applied profile is pending until explicitly applied again.
- Mobile `/chat` removes application navigation and decorative framing, retains history/today/memory actions, and uses the visible viewport for keyboard space. Desktop presentation remains independent.
- Auto layout follows the 900px viewport boundary without remounting the active page. A manual layout choice overrides the boundary. Drafts and the current chat transcript survive the switch.
- Session preparation and streaming share one send lock. The latest history selection owns the transcript, including when the previous request returns late. Opening a session is keyboard accessible, and deleting it requires confirmation.
- The stream reader accepts LF, CRLF and CR, including UTF-8 and newline sequences split between chunks. An invalid or missing completion frame leaves the turn eligible for same-request retry. After a turn reaches the stream request, the question stays in the transcript and recovery does not refill or overwrite the composer.
- Long replies streamed in the current view stay open after completion. Previously loaded long replies use the full-reply reader. Inline and fenced code display citation-shaped text literally.
- Records contains a mobile chat entry. Explore also opens chat. Calendar replaces chat in the bottom navigation.
- The default home is records; explicit user preference for chat remains honored.
- Logging out or changing the account/credential synchronously clears chat messages, unsent draft, active session, session list, daily summaries and retry/recovery state. Re-entering chat restores the current account's server-owned daily session without selecting history manually. Revisiting chat within the same login preserves local messages and draft. Last-session markers are scoped by user ID.
- Responses from an earlier login (history, session list, daily-session resolution, run refresh and SSE frames) cannot populate the next login. Logout aborts the active stream; an old view awaiting a failed send cannot restore its draft into the new login. The legacy action-card history fallback receives the same validity guard.
- Desktop and mobile model center both open the `/ai-usage` report. Only the real desktop viewport/pointer gate exposes pet restoration and mounts the pet. The pet's 300px quick view has no modal shade; complete filters and request details use the report route. All navigation respects existing draft guards. Detailed behavior is maintained in [AI usage and pet UI](ai-usage-pet-ui.md).

## Release requirements

Apply backend `src/main/resources/db/migration-v15-model-profiles.sql` after v14 before running the updated backend. This task does not apply migrations to a real user database or deploy services.

## Verification boundaries

Account-switch regression (2026-11-14): `npm test` passes 128 tests including nine chat-account cases; production build passes. `tests/browser/chat-account-isolation.mjs` uses existing synthetic debug accounts, real login/logout/history APIs and one held daily-session fixture to simulate a late send completion. It verifies same-SPA A→logout→B→logout→A without reload/history selection, cleared drafts, restored own history and backend rejection of B reading A's history. No model calls or new records are needed. Supply the synthetic password via `MIRROR_ACCOUNT_TEST_PASSWORD`, Playwright location via `PLAYWRIGHT_MODULE`; evidence is in `.verify/chat-account-isolation/`.

The browser preview uses synthetic data and simulated model responses. Provider presets are configuration conveniences, not evidence of a successful live invocation for every provider or every model. No paid provider credentials are required or used in this change.

Mobile browser viewport tests cover compact layouts and reduced available height. A physical mobile keyboard and device-specific browser behavior remain separate acceptance checks.

AI compatibility regression: 90 tests passed (`test_runtime_clients`, `test_graph_planning_protocol`, `test_thinking`, `test_json_task`).

## Final verification, 2026-11-05

- Frontend unit suite: 60 passed. Production and preview builds passed.
- Backend focused run: 16 passed, zero skipped (11 profile service, 2 PostgreSQL lifecycle/concurrency, 1 draft gRPC transport, 2 existing settings).
- PostgreSQL v15 migration was applied twice in an isolated test schema. The test runner sends the complete SQL to PostgreSQL so dollar-quoted blocks are preserved.
- Model browser workflow passed against the final built preview at port 5190: draft test, result invalidation, save/apply distinction, pending active edits, retained secret, backup switch/delete, retrieval test, compact mobile details and home preference.
- Chat presentation fixtures passed six viewport/layout combinations against the dev preview. Final built navigation passed four viewport/layout combinations; Tarot preview regression also passed.
- Preview: http://127.0.0.1:5190/models and http://127.0.0.1:5190/chat . Refresh existing tabs after rebuilding.

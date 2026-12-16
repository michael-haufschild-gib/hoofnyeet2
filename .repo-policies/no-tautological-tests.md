# Policy: No Tautological or Mock-Theater Tests

Reject tests that only assert existence or truthiness, mirror implementation internals, mock the module under test, use arbitrary sleeps or `waitForTimeout()`, or weaken, skip or delete an existing assertion. The `hoof/*` test rules in docs/lint-rules.md catch the mechanical forms.

Every test names the concrete production bug it would catch in its description. Prefer the real simulation (`stepFury` in lib/fury/sim.ts, driven by the bots in tests/support/fury-bot.ts) and real browser flows through tests/browser/fury-fixtures.ts over stubs.

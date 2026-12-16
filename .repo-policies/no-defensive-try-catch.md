# Policy: No Defensive Try/Catch or Silent Fallbacks

Reject `catch` blocks that swallow errors, return `null`/`[]`/`{}`/`false` on real I/O or parse failures, or hide a failure the player or a test should see. `.ast-grep/rules/no-silent-catch.yml` catches the mechanical forms.

Errors propagate, or are handled visibly: a problem the player reads (`writeFurySave` in lib/fury/save.ts returns it for the title), a typed failure the caller must branch on, or an explicit, named fallback such as `readFurySave` returning `defaultFurySave()` for a corrupt save, covered by a test.

Reject non-null assertions and `as` casts used to silence "possibly undefined"; handle the absent case.

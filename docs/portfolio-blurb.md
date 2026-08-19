# Splitsheet — portfolio copy

A full-stack expense splitter for group trips, centered on a spreadsheet-style ledger
with running balances per person and a greedy settle-up plan that clears everyone in
near-minimal transfers. Includes a custom backend for
authentication, shared trips, and invite links, plus trip budgets with pace tracking,
receipt photos, and CSV statement import with category guessing. A live event stream
keeps two people editing the same trip in sync.

Built twice, on purpose: [splitsheet-angular](https://github.com/Ethan-Haque/splitsheet-angular)
is an independent Angular 22 frontend for the same backend, running side by side with this
one on one API and one database. The money math is the shared piece — 21 files and 1,149
lines of tests are byte-for-byte identical in both repos, pinned by a digest check in CI —
so the two apps can be opened on the same trip and compared row for row. Everything above
that line is a genuine rewrite, and the Angular repo's README documents what the change of
framework cost and saved in each direction.

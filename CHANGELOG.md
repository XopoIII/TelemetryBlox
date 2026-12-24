# Changelog

Every release is listed here, newest first. The format follows Keep a Changelog, and versions follow
semantic versioning. One version names both halves: the pesde package and the Worker a game installs
by the same tag.

## 0.9.13 - 2026-12-24

The Worker and the pipe are those of 0.9.12 byte for byte (`worker/dist` and `src/` do not change),
the wire is as it was (`schemaVersion` 1) and no migration is added. This release exists so the tag's
Release workflow can run green: the 0.9.12 tag's run failed at `pesde publish` with "package version
already exists" because the release notes still told a releaser to publish by hand before CI did.

### Changed

- **A release is published by the tag's Release workflow, not by hand before it.** Pushing the tag
  runs every gate, publishes the pesde package and creates the GitHub release; running
  `pesde publish` by hand first makes that run fail with "package version already exists".

### Not done

- Nothing on the Worker or the pipe changed from 0.9.12; its evidence stands.

## 0.9.12 - 2026-12-24

The pipe's `src/` does not change and the wire is as it was (`schemaVersion` 1); no migration is
added. `digest_day` lives in the existing `retention_state` table. A game need not publish its
game; it deploys its Worker.

### Fixed

- **A missed digest is caught up instead of lost.** The nightly job ran the roll-up, prune and
  digest in one promise chain, so a D1 refusal or error in a heavy step dropped the digest and the
  cool-down cleanup with it: on a game's D1, where the nightly prune took 5 to 11 seconds and the
  hourly size count 5 to 6, the 03:23 run reached the prune but not the digest for days in a row.
  Every scheduled run now rolls the finished day up first, then sends the digest, then runs the
  cleanup and the night's pruning, each with its own catch and log line so one failure cannot take
  the next step. `retention_state.digest_day` marks the next day owed: a day is due once the
  nightly hour after it has passed, a day whose roll-up passed with no live row is marked and
  skipped, a day whose Telegram send failed is left owed for the next hourly run, and missed days
  are sent in order. Reads and writes the digest and `pruneAlertState` make are retried a few
  times when D1 refuses them.
- **The digest names the day it covers and lists one event a line.** `DigestDay` carries `day`
  (`YYYY-MM-DD`); the header says the date instead of "yesterday", which a late digest could not
  honestly say, and the default body puts each event on its own line. A game's own `digest.text`
  still replaces the body.

### Not done

- No deployed Worker or Cloudflare D1 was exercised from this repository; the rules are proven by
  the Worker's 124 tests and the workerd smoke gate. A game's next night is the check that the
  deployed Worker catches up and the old `alert_state` rows are pruned.

## 0.9.11 - 2026-12-17

The Worker is that of 0.9.10: `worker/dist` does not change, the wire is as it was (`schemaVersion` 1)
and no migration is added. `src/RobloxServices.luau` changes: a game that moves to this release
publishes its game and need not redeploy its Worker.

### Fixed

- **`onClose` type-checks under the new type solver.** `services.onClose` registered the caller's
  `() -> ()` callback with `game:BindToClose` directly; Studio's new API types declare that
  callback as `(Enum.CloseReason) -> ()`, which is a warning under the new solver. It now registers
  a wrapper that takes the reason and calls the callback, and the public `onClose` type is
  unchanged.

### Not done

- The engine adapter is still checked against the Roblox API by the type gate only; no Roblox
  server was run here for this entry.

## 0.9.10 - 2026-12-14

The pipe and the Worker are those of 0.9.9: `src/` and `worker/dist` do not change, the wire is as
it was (`schemaVersion` 1) and no migration is added. A game that moves to it changes a version
number and a tag, and need not deploy for it.

### Changed

- **Every tool is at its latest stable release.** The rokit pins move to LuneBlox 0.15.1,
  luau-lsp 1.71.0, Selene 0.33.0, StyLua 2.7.0, lefthook 2.3.2 and pesde 0.7.6+registry.0.2.4; the
  Worker's tools to Biome 2.6.11, `@cloudflare/workers-types` 5.20261210.1 and miniflare
  5.20261208.1, with sharp and undici lifted to 0.35.6 and 8.14.1; and CI to `actions/setup-node`
  v7.2.0 on Node 26.15.0. `actions/checkout`, `CompeyDev/setup-rokit`, gitleaks and TypeScript were
  already at their latest. The `.luaurc` alias follows LuneBlox's typedefs, and no source file
  changes.

### Fixed

- **The smoke runs on miniflare 5.** Its constructor now takes a worker as a build output: the
  module manifest and typed bindings, so the smoke builds the manifest from `worker/dist` itself
  and declares each `.js` an ES module, as the old module rule did. `biome.json` names the 2.6.11
  schema.

## 0.9.9 - 2026-11-20

The pipe of 0.9.7, with one rule changed (`src/Pipe.luau`): a post that no answer ever came back for
now waits like a 429 or a 5xx instead of costing the batch one of its tries, so a game that moves to
it moves `src/` too. The wire is as it was (`schemaVersion` 1), and `worker/` is 0.9.7's byte for
byte, so a game that moves to it publishes its game and does not redeploy its Worker; no migration
is needed.

0.9.8 is taken in the registry: it was published on 2026-11-07 by a version bump the repository never
released — no tag, no entry here — and a published version cannot be replaced. This release takes the
next number.

### Fixed

- **A post the network never delivered cost a whole batch in three minutes.** On 2026-11-20 a game's
  servers answered `HttpError: Timedout` to their own posts: the request never reached the ingest,
  which was healthy and answered every post it saw in about a second. The pipe spent a try on each
  unanswered post, three of them at 60 seconds each, and a ten-minute batch of 179 to 367 rows was
  counted lost — nine batches, 2,456 rows, from three servers in nine hours, each one an alert. A
  post that got no answer at all (a timeout, a name that would not resolve, a connection reset) now
  says nothing about the batch, exactly as a 429 or a 5xx says nothing: the batch is held and tried
  again on the next wake without spending a try, for up to `MAX_WAITS` posts of one batch, and past
  that it costs a try like any other refusal. An answer that refused the batch (a 4xx) still costs
  its try at once, and the wait's bound still ends a batch an ingest never answers. Every one of the
  nine batches that morning would have been kept by this rule.

### Not done

- The fault itself is not reproducible here: what the game saw was a Roblox server that could not
  reach the ingest for some minutes, and this release makes the pipe survive it rather than mend it.
  Nothing was run in a game or against a deployed Worker for this entry; the rule is proven over the
  fake ingest, by its spec and by its mutant.

## 0.9.7 - 2026-11-06

The pipe does not change (`src/` is 0.8.8's), the schema is as 0.9.0 left it, and no migration is
needed; a game that moves to it deploys its Worker.

### Fixed

- **Every statement the roll-up and the first-seen step make answers or is reported.** Six were
  still bare: the run's opening read of `retention_state`, the day's `DELETE FROM events_slice`,
  the cursor move after it, the first-seen step's three opening reads and its `alert_cursor`
  write. On 2026-11-06, in the middle of a backlog catch-up, a ten-second window saturated by the
  run before it made the opening read throw, and `/retention` answered `{"error":"internal"}` four
  times in a row. Each is now `firstOf`/`attempt`: a run that cannot read where it stands says so,
  a day whose rows will not drop stays open (its aggregate is safe to repeat), and a cursor that will
  not move leaves its range to be kept again.

## 0.9.6 - 2026-11-06

The pipe does not change (`src/` is 0.8.8's), the schema is as 0.9.0 left it, and no migration is
needed; a game that moves to it deploys its Worker.

### Fixed

- **The size wall's warning rests six hours before it is said again.** It was said on every
  `/retention` run that ended over budget, and while a backlog is being rolled up that is every
  run: on 2026-11-06 a catch-up calling the job every twenty seconds put four identical warnings in
  the chat within an hour. The reason and the time it was last said are kept in `retention_state`
  as `wall_warn`; a run inside the six hours stays quiet, and a warning whose reason has changed
  is sent at once. The hourly run sends none, as before.

## 0.9.5 - 2026-11-06

The pipe does not change (`src/` is 0.8.8's), the schema is as 0.9.0 left it, and no migration is
needed; a game that moves to it deploys its Worker.

### Fixed

- **The narrower slice width is written before the statement that may be refused, not after it.**
  0.9.4 stopped a run on a refused slice and kept the next width for the next run — but it kept it
  after the refusal, and a write in a spent ten-second window is refused too, so the width never
  reached the database and every run tried the same six hours again. The next width is now written
  before the slice statement, while the window has room, and the width that fitted is written back
  after a successful slice. A run cut off mid-statement still leaves the next run a step down.

## 0.9.4 - 2026-11-06

The pipe does not change (`src/` is 0.8.8's), the schema is as 0.9.0 left it, and no migration is
needed; a game that moves to it deploys its Worker.

### Fixed

- **A refused slice is not retried inside the same spent ten-second window.** The roll-up walked
  four slice widths (six hours, three, one, fifteen minutes) whenever D1 refused the first: but the
  refusal means the database's ten-second window is spent by that very statement, so the narrower
  ones were refused too, 2.5 million rows were read for nothing, and the cursor never moved. A
  backlog stalled on one slice of 2026-11-02 while a six-hour statement run on its own went in in
  6.8 seconds. A run now makes one attempt at a slice and stops on a refusal; the width the last run
  proved is kept in `retention_state` (`rollup_width`) and the next run starts a step narrower, in
  a window that has drained. The first run of a fresh day starts at six hours again, so a backlog
  drains over runs instead of never.
- **A slice that fits is no longer re-measured four times a run.** The widths are a ladder across
  runs, not a retry inside one.

## 0.9.3 - 2026-11-06

The pipe does not change (`src/` is 0.8.8's), the schema is as 0.9.0 left it, and no migration is
needed; a game that moves to it deploys its Worker.

### Fixed

- **The nightly job no longer answers 500 when D1 is too busy for its last two steps.** The age prune
  and the size wall read their statements bare; on a database saturated by the roll-up's own work
  (2026-11-06, ten days of backlog) D1 answered the prune's `DELETE` with "D1 DB is overloaded. Too
  many resources consumed within a 10 second window" and the whole run — roll-up included, and the
  days it had just written — came back as `{"error":"internal"}`. The prune, the wall's counts and
  its deletes now go through the same attempt-or-report rule as every other statement: a refusal
  becomes `pruneFailed` or `wallFailed` in the report and the next run tries again. A wall whose
  count cannot be read is said, never read as a database under budget.

## 0.9.2 - 2026-11-06

The pipe does not change (`src/` is 0.8.8's), the schema is as 0.9.0 left it, and no migration is
needed; a game that moves to it deploys its Worker.

### Fixed

- **The first-seen step is measured in batches, and runs before the roll-up.** 0.9.1 counted its range
  in events and asked D1 to expand every batch of it in one statement; on a backlog of 10.7 million
  events D1 answered `D1 DB is overloaded. Too many resources consumed within a 10 second window` to
  the range's own boundary read, the refusal escaped the retry, and the route answered 500 before a
  single day was rolled up. The step now takes at most `ACTOR_BATCH_CHUNK` (200) batches a read,
  finds the range's end with an index read (`ORDER BY id LIMIT`), and runs before the roll-up with
  its queries reserved from the same budget, so a backlog drains over runs while the night still
  keeps its own share. A read D1 refuses retries at a fifth of the width (200, 40, 8, 1 batches), and
  a run that cannot fit even one reports `firstsFailed` instead of dying.
- **The end of a range is a read that can be retried.** It goes through `firstOf()`, which returns
  D1's refusal as a value; before, the refusal was thrown past the chunk ladder and became the
  route's 500.

## 0.9.1 - 2026-11-06

The pipe does not change (`src/` is 0.8.8's) and the schema is as 0.9.0 left it, so a game that
moves to it deploys its Worker and applies no migration.

### Fixed

- **A backlog of days kills the night before it rolls anything up.** 0.9.0 kept who was first seen
  by expanding every batch after its cursor in one statement, ahead of the roll-up and outside the
  retry its slices have. On a database that had finished no night for days (2026-11-06: 10.7
  million raw events and no day since 2026-11-01) D1 answered an internal error, the route
  answered 500, and no day was ever rolled up: the job could not catch up, only fail again. The
  step now goes in ranges of batches whose own event counts fit `ACTOR_EVENT_CHUNK` (250,000), one
  committed range at a time, the cursor moving past a range only once that range is in; a range D1
  will not expand retries at a fifth of the width, down to a thousand events, and a run that cannot
  fit even that reports `firstsFailed` instead of dying. It runs **after** the roll-up now, with
  its queries reserved from the roll-up's budget, so a step that will not fit can no longer take
  the night's roll-up with it.
- **The hourly run drains the first-seen step too.** `rollUp()` keeps the players of the batches
  it rolls up, so neither a busy day nor a backlog is left for the night alone.

## 0.9.0 - 2026-11-06

The pipe of 0.8.8, with one rule added (`src/Pipe.luau`): a 500-599 answer now waits like a rate
limit, and a dropped batch says in `reason` what the ingest answered, so a game that moves to it
moves `src/` too. The wire is as it was (`schemaVersion` 1). The Worker and the schema change, so
a game that moves to it deploys its Worker and applies the migrations.

### Fixed

- **The nightly roll-up stopped on a viral day, and the database filled behind it.** On 2026-11-02
  a game's roll-up found its work by expanding every batch kept, and after a day of 3.5 million
  events it left nothing behind: no `events_daily` row, no report, no cursor. The next night had
  the backlog plus a night, died the same way, and by 2026-11-06 the database held 10.7 million raw
  events and no day since 1 November. The roll-up now keeps its place in `retention_state`
  (migration `0004_roll_up_progress.sql`): days walk forward from the cursor to yesterday UTC, a
  day too big for one statement is collected into `events_slice` six hours at a time with
  `INSERT OR REPLACE`, and the cursor moves only past a committed slice, so a run D1 cuts off
  resumes where it stopped and no batch is read or counted twice. A slice that fails retries at
  half its width (six hours, three, one, fifteen minutes); when even fifteen minutes fails the run
  stops, says which slice, and leaves the cursor there. A day at or under `EXACT_MAX_EVENTS`
  (500,000) still goes in one exact statement, players and all; a bigger day's events are exact and
  its '*' players are counted once at its end, best effort.
- **The hour that finds the backlog rolls it up too.** The hourly job now rolls up before it
  applies the size wall, so a backlog drains through the day and not only at night.
- **A batch is never pruned before the roll-up has read the day it can hold.** The size wall counts
  its horizon from the roll-up's cursor, not from the newest day rolled up: it takes a batch only
  once the cursor is past every day the batch could belong to (an hour of clock slack either way).
- **A database overloaded for ten seconds is told from one at its size wall.** The ingest answers
  `503 {"error":"overloaded"}` with `Retry-After: 10` for D1's "overloaded", "too many resources
  consumed" and "CPU time limit" errors. A storage wall is still 507 `storage_full`, and any other
  fault is 500 — the pipe used to see one kind of failure for all three.

### Changed

- **The pipe waits on a server that asks for time, not only on 429.** A 500-599 answer is a wait
  (up to `MAX_WAITS`, then it costs the try and the batch is dropped), because a database
  overloaded for ten seconds is not a batch to give up on.
- **A dropped batch carries the reason it was dropped.** `reportDrops` now adds `reason`, the
  last failed post's status ("http 503") or nothing when the post itself failed to leave, so a
  `telemetry_drop` alert can say what happened instead of only that something did.

## 0.8.8 - 2026-10-31

The pipe of 0.8.7: `src/` does not change, the wire and the schema are as they were, so a game that
moves to it deploys its Worker and applies no migration.

### Fixed

- **The watchdog is muted when every read is refused.** On 2026-10-31 a game's free plan spent its
  day of D1 row reads by the small hours, and every read was refused until midnight UTC: the scan
  could not read, and the `silent` watchdog could not ask its one question — its own read is what
  refused, and its cool-down gate is another read — so the chat stayed quiet a whole day. The
  watchdog now tells a table that cannot be read from one that has nothing to say: the message goes
  straight to the chat, once an hourly run while it lasts, the rate a wall that is not lifted has
  always been allowed (`telemetry_drop`'s cool-down is an hour for that reason).

## 0.8.7 - 2026-10-31

The pipe of 0.8.6: `src/` does not change, the wire is as it was (`schemaVersion` 1). The Worker and
the schema change, so a game that moves to it deploys its Worker and applies the migrations.

### Fixed

- **A night's roll-up dies on a day too big for one statement.** On 2026-10-31 a game's database
  answered `out of memory: SQLITE_NOMEM` to the nightly roll-up over a day of 1.9 million events:
  the one statement grouped every event since the last rolled-up day, and the free plan's statement
  memory is not that large. The job now rolls up **one day at a time**, from the list of days the
  batches actually hold, so a small day costs a small statement and nothing walks a day with no
  rows. A day that still will not go in one statement is rolled up **in slices of six hours**, its
  events counted exactly, and its '*' row summed from the per-event rows it wrote.

### Changed

- **A player count nobody has is left empty, not written as zero.** The slices cannot give a day's
  distinct players per event (that is the set that did not fit), so `events_daily.actors` is
  nullable now (migration `0003_unknown_players.sql`), and the sliced day's rows carry nothing
  there. A read shows nothing rather than a number it would be lying with.
- **The nightly report names the days rolled up in slices** (`sliced`), so a night that fell back
  says so on its own line.

## 0.8.6 - 2026-10-30

The pipe is that of 0.8.5: `src/` does not change, the wire is as it was (`schemaVersion` 1) and no
migration is added. The Worker changes: a game that moves to it deploys its Worker.

### Added

- **A watchdog for a silent pipe (`silent`).** The pipe's one failure it cannot report itself: a
  server that cannot post leaves no row behind, so a refused ingest, a wrong key or a place with
  HTTP off is invisible — the chat is quiet, and so is the game. On 2026-10-28 from 18:35 to 23:50
  UTC and again from 2026-10-29 20:00 on, D1 sat at its size limit and refused every batch, and the
  only rows that would have said so were the game's own `telemetry_drop` rows, which could not
  arrive either. `silent: { hours?, every? }` now has each hourly run ask the table for the newest
  live batch: none for `hours` (2 by default) is one critical message, and no more than one every
  `every` seconds (21,600, six hours, by default) while the silence lasts. A table that never took
  a live batch is a configuration fault and says so in its own words. A game that does not set it is
  never told: nothing changes for a deployment that does not ask.

## 0.8.5 - 2026-10-29

The pipe is that of 0.8.4: `src/` does not change, the wire is as it was (`schemaVersion` 1) and no
migration is added. The Worker changes: a game that moves to it deploys its Worker.

### Fixed

- **The size wall runs every hour, so a day's rows no longer fill D1 before the night.** It ran only
  in the nightly job, so D1 held `maxRawEvents` plus a whole day of batches; on a growing game that
  passed the free plan's 500 MB by the afternoon, and D1 refused every insert until space was made
  by hand. Now each hourly run also takes the batches past the budget, oldest first.
- **The size wall takes only batches every job is done with.** Before, it took the oldest batches
  whatever they held, so a low budget could take rows of the day still to roll up, or rows who was
  first seen had not read. Now it takes a batch only at or before the `actors` cursor and received
  before the first day still to roll up (less the servers' clock slack). When what is left is over
  the budget by itself, the report's `warn` says so and the night sends it as a warning.

### Changed

- **A database at its size limit answers 507 `storage_full`** to the ingest, not 500 `insert_failed`,
  so the server's `send_failed` warning names it (`http 507`). The pipe holds and resends both alike.
- The sizing note: an event takes some 150 to 160 bytes of D1's pages, and what must fit the plan is
  `maxRawEvents` plus a day of events, not the option alone.

## 0.8.4 - 2026-10-28

The pipe is that of 0.8.3: `src/` does not change, the wire is as it was (`schemaVersion` 1) and no
migration is added. The Worker changes: a game that moves to it deploys its Worker.

### Fixed

- **The nightly job reads each event about twice, not some eight times.** Its three statements each
  expanded every event (one row read an event) of the batches received since the day before the
  last day rolled up, so about three days of events three times a night; on a growing game that
  spent D1's free plan's five million rows a day by itself, and past it D1 refused the ingest's
  inserts, so the servers' batches were dropped until midnight UTC. Now who was first seen
  (`actors`) reads the batches after a cursor (`alert_cursor` row `actors`), moved once its insert
  has gone through, and the roll-up reads the days after the last one rolled up, per event and as a
  whole from one expansion (`WITH ... AS MATERIALIZED`). On workerd's D1, 20,000 events a day: the
  roll-up 46,100 rows read against 200,600. A batch of a settled day that arrives after its night
  is no longer counted into it. With no cursor yet, `actors` reads the old window once.

### Added

- **`nightlyReadWarn`** (2,000,000 by default): the nightly report gives `rowsRead`, the rows its big
  statements read as D1 reports them, and a night past the option sends a warning.

## 0.8.3 - 2026-10-27

The pipe and the Worker are those of 0.8.2: `src/` and `worker/dist` do not change, the wire is as it
was (`schemaVersion` 1) and no migration is added. A game that moves to it changes a version number
and a tag, and need not deploy for it.

### Changed

- **The specs run on LuneBlox 0.11.3**, from 0.11.2. The update brings compression security fixes,
  reverse Roblox property migrations and optional OCALE conformance tooling. The `@lune` alias follows
  it.

## 0.8.2 - 2026-10-25

The pipe and the Worker are those of 0.8.1: `src/` and `worker/dist` do not change, the wire is as it
was (`schemaVersion` 1) and no migration is added. A game that moves to it changes a version number
and a tag, and need not deploy for it.

### Changed

- **The specs run on LuneBlox 0.11.2**, from 0.11.1. It sets the fast flags of the Roblox client
  0.744, which turned `DebugCodegenOptSize` off, and its macOS binaries are built with Clang 21.
  Every other tool, CI action and npm package was already at its latest release.

## 0.8.1 - 2026-10-25

The pipe and the Worker are those of 0.8.0: `src/` and `worker/dist` do not change, the wire is as it
was (`schemaVersion` 1) and no migration is added. A game that moves to it changes a version number
and a tag, and need not deploy for it.

### Changed

- **The toolchain is at its latest releases**: LuneBlox 0.11.1, StyLua 2.6.0 and lefthook 2.2.2
  for the pipe; Biome 2.6.3 and `@cloudflare/workers-types` 5.20261025.1 for the Worker. StyLua and
  Biome change no file; `biome.json` names the 2.6.3 schema.

### Fixed

- **miniflare's undici is held at 7.30.1**, past three advisories `npm audit` found in 7.0.0 to
  7.30.0: an unbounded EventSource parser (GHSA-4qv8-2p9j-2685), a Subresource Integrity bypass
  (GHSA-f72v-6w45-q472) and an unhandled error on excessive content-encodings (GHSA-xjj6-f33q-929c).
  miniflare is a tool of this repository's tests; it is not part of the Worker a game deploys.

## 0.8.0 - 2026-10-20

The wire is as it was: `schemaVersion` is 1 on both sides and no migration is added. A game that
moves to it changes a version number and a tag.

### Added

- `AlertRule.burst: { count, seconds }`: an alert that goes only when `count` rows of its kind came
  within `seconds`, from every server together, and once a window: the batch that reaches the count
  sends, saying `(N within S s)`, and the cool-down then applies as to any alert. For a fault that
  is expected now and then and retried by itself, a storage write refused for a moment, which is
  noise alone and an outage in a crowd. The window is a row of `alert_state` under `burst:<key>`,
  pruned with the cool-downs. A count or seconds that is not a whole number above zero throws as
  the Worker loads. The type `Burst` is exported.

## 0.7.0 - 2026-10-18

The wire is as it was: `schemaVersion` is 1 on both sides, the pipe is that of 0.6.0 and no
migration is added. A game that moves to it changes a version number and a tag, and sets the
`ANNOUNCE_WEBHOOK` secret if it wants its releases posted to Discord.

### Added

- `POST /announce`: a release told to the players, posted by the game's own tools with the key as
  one embed to a Discord channel's webhook (`{ title, text, url? }`). The webhook's URL is a secret
  named by `bindings.announceWebhook` (`ANNOUNCE_WEBHOOK` by default) and is never logged. Nobody
  is pinged, whatever the lines say; the title and the lines are cut to Discord's 256 and 4,096.
  A Worker without the secret answers 503, and Discord's refusal comes back as a 502 with its
  status, so a tool can say the post did not go.

- `telemetryblox-mirror <database> <file>` and `telemetryblox/mirror` (`openMirror`, `pull`,
  `wranglerRemote`, `parseWrangler`): a local SQLite copy of a game's database with the kit's
  schema, brought up to D1 by primary key. A pull reads one row a batch the copy lacks and the
  small tables `events_daily` and `actors` whole, and says what D1 counted. A live game spent its
  5,000,000 free reads two days running on questions asked of D1 itself; past the limit D1 also
  refuses the ingest's inserts. Asked of the copy, a question costs nothing.
- The copy keeps the batches D1's retention has pruned.

### Not done

- `/announce` has not posted to a real Discord webhook here: its tests answer for Discord. The
  body is Discord's documented webhook payload (`embeds`, `allowed_mentions`).
- No pull has run against a deployed D1 here: the day it was written the account's reads were
  already spent. `wranglerRemote` is proven over a stand-in for wrangler that prints what
  `wrangler d1 execute --json` prints (its source, wrangler 4.149.0), and the refusal's words are
  D1's own, as wrangler printed them that day.

## 0.6.0 - 2026-10-15

The wire is as it was: `schemaVersion` is 1 on both sides, `worker/dist` is unchanged and no
migration is added. A game that moves to it changes a version number and a tag, and calls
`telemetry.analytics` if it wants Roblox's own dashboards told.

### Added

- `Telemetry.analytics(options, sink?)`: Roblox's own analytics (`AnalyticsService`), told what
  every row about a player means. The game hands in one pure `map` from a row to calls, the three
  custom `fields` of a player, its `onboarding` steps, a `leaveEvent` and a `dropEvent`. Two
  games of the owner each wrote this machinery for themselves; it is the same in every game.
- `TelemetryBlox.Calls`: the six kinds of call (custom, progression start, complete or fail,
  funnel step, onboarding step, economy, journey), a builder for each, and the check that refuses
  one Roblox could not take, with its reason.
- `TelemetryBlox.Budget`: calls in any sixty seconds, in constant time a call. The analytics holds
  to 60 and 10 a player by default, half of Roblox's 120 and 20, and refuses a budget above them.
- Roblox's caps held here: a 101st custom event name, an 11th funnel (onboarding counts) and an
  11th currency are refused, and a name used before is told as ever.
- An onboarding step is told once a visit, and one the budget refused is told the next time it
  comes. A recurring funnel's run opens at its first step, with an id of the server's.
- What analytics lost is a row of `dropEvent`, `dropped` and `invalid`, at most once a minute
  and in the shutdown drain.
- `Services.analytics`, optional: the engine's sink, which `RobloxServices` builds. Each call runs
  on its own thread under pcall. A bundle without it tells nobody, and neither does Studio.

### Not done

- No `AnalyticsService` call was made from a Roblox server here: `RobloxServices.analytics` is
  checked against the Roblox API by the type gate only. Roblox shows its dashboards a day after a
  live server sends.

## 0.5.0 - 2026-10-15

The wire is as it was: `schemaVersion` is 1 on both sides. The pipe is that of 0.4.1. A game that
moves to it applies one migration (`0002_bounded_reads.sql`) and deploys its Worker.

### Added

- `events_day` and `events_week`: the rows of `events`, of the batches received in the last 26
  hours and the last 8 days. D1 counts every expanded event as a row read and `events` expands
  every batch kept, so on the free plan a live game ran out of its 5,000,000 reads a day after a
  few dozen questions with 150,000 events kept. A window's view costs the window.
- An index on `batches.received_at`, by which those views (and the retention's pruning) reach
  their batches before an event is expanded. One more row written a batch.

### Changed

- `first_seen` takes the players the nightly job has not kept in `actors` from the last week's
  batches instead of all of them. A database whose nightly job has not run for a week sees the
  older players again once it runs.
- The example `pipe-health.sql` reads `events_week`.

### Not done

- The read a deployed D1 counts was not measured here: the tests prove the plan uses the index
  (Node's SQLite), not Cloudflare's count.

## 0.4.1 - 2026-10-10

A maintenance release. The pipe and the Worker are those of 0.4.0: `worker/dist` is unchanged,
the wire and the tables are as they were, and no migration is added. A game that moves to it
changes a version number and a tag.

### Fixed

- The release workflow no longer reports a release when the registry refused the package.
  `pesde publish` exits 0 on a refusal, so the first tagged run (0.4.0) printed a 401, made
  the GitHub release and went green with nothing on the registry; 0.4.0 was then published by
  hand. The step now fails unless pesde says it published that version, and fails at once
  when the secret `PESDE_TOKEN` is empty.

### Changed

- The lockfile gate runs as its own step before the install in both workflows, so a lock that
  names a private mirror says so instead of failing `npm ci` with a network error.
- The tools the repository checks itself with are the newest releases: LuneBlox 0.10.16, which runs
  the specs and the mutants, and lefthook 2.2.1.
  `actions/setup-node` is 7.1.0 and `@cloudflare/workers-types` 5.20261010.1.

## 0.4.0 - 2026-10-09

The wire is as it was: `schemaVersion` is 1 on both sides, the envelope and the tables are
unchanged, and no migration is added. A 0.3.0 pipe posts to a 0.4.0 Worker and a 0.4.0 pipe to a
0.3.0 Worker, so the two halves can be updated in either order.

### Added

The Worker:
- The ingest refuses a batch whose `schemaVersion` is newer than it reads, with a 400 that says so,
  instead of storing it half-understood. An older pipe keeps working against an updated Worker.
  `SCHEMA_VERSION` is exported.
- `maxBatchesPerMinute` (1,200) and `maxServerBatchesPerMinute` (60): a bound on how fast batches
  may arrive, over every server and from one, by job id. The surplus is refused with a 429. The
  counts live in the Worker's memory, so the bound costs no written rows and is per isolate,
  best-effort.
- `alertStateDays` (7): how many days an alert's cool-down state is kept after it last went. A key
  quiet for longer starts over, and its row is dropped with the night. What was a fixed week is now
  the game's to set.

The repository:
- A smoke gate (`worker/smoke/`): the committed `worker/dist` served by workerd itself, the
  runtime Cloudflare runs, with its D1 binding over real SQLite and the kit's migrations applied.
  A batch goes in through the front door, a duplicate is held off, and the health door answers from
  the data. It is part of `check-worker.sh`, so hooks and CI both run it. `miniflare` joins the dev
  dependencies for it; a game installs none of them.
- A release workflow: a pushed tag runs every gate, checks that the tag names the version,
  publishes the pesde package and makes the GitHub release from this file. It needs the repository
  secret `PESDE_TOKEN`.
- Secret scanning (gitleaks) in CI, and Dependabot for the Node tools and the CI actions.
- `scripts/check-lockfile.sh`: every package in `package-lock.json` is fetched from the public npm
  registry. It runs in pre-commit and at the head of `check-worker.sh`.

### Changed

The pipe:
- A batch the ingest answers with a 429 is held without spending one of its tries, for at most ten
  posts of one batch; past that a 429 costs a try like any other answer. Any other refusal costs a
  try as before, and a batch is still counted lost after `maxTries` of them. No request is added: a
  held batch is posted once a wake, as it was, and the drain still ends at its budget. The retry is
  logged under the same id, `telemetry.send_retry`, whose `try` is the tries spent: 0 for a batch
  that has only waited.
- The flusher's first wake is staggered within one tick by the hash of the server's job id. A
  publish or a surge starts many servers in the same second, and a fleet whose flushers wake
  together would post together for its whole life; now it spreads its posts across the tick and
  keeps them spread. The first wake comes sooner than a tick, never later, so an urgent row waits
  no longer than it did. A server's first regular post is that much later: up to
  `flushSeconds + tickSeconds - 1` seconds after the start in place of `flushSeconds`.
- The ring no longer shifts its array when a full tier drops its oldest row: a tier is an array and
  a head, eviction is a step of the head, and the spent rows are moved over once they outnumber the
  waiting ones. An emit into a full ring under a flood now costs what an emit into an empty one
  costs. What a tier holds, what it drops and what it counts are unchanged; a full tier keeps up to
  as many spent rows again until the move.
- A context table with an array part keeps its string keys too, in the row's copy: `recent()` and
  a listener now read both halves, where they read the array alone. **This is not a change on the
  wire.** JSON has no value that is both, and the encoder decides: on LuneBlox, where the specs
  run, a mixed table still leaves as its array alone, and Roblox's `HttpService:JSONEncode` is
  documented to do the same. A named field that must be stored goes in a table of its own.
- Option checks at boot are stricter. Each of these was accepted by 0.3.0 and is an error at boot
  now:
  - an `endpoint` that is not empty and does not start with `https://` (every post carries the
    ingest key in a header);
  - a `maxBatch`, `ringSize`, `protectedSize`, `maxTries`, `maxStringBytes` or `maxDepth` that is
    not a whole number;
  - a `tickSeconds` greater than `flushSeconds`.

  A game that sets none of these, or sets them to whole numbers, an https endpoint and a tick no
  longer than its flush, starts as it did. Any other game must correct its options before it
  updates.

### Fixed

The pipe:
- A Studio server no longer has an empty job id. The ingest names a batch by (job id, server
  start, first row), and two Studio servers started in the same second would share that identity.
  The engine adapter now gives a Studio server a made-up id of its own (`studio-<guid>`), one per
  server. Studio still never sends; the id is what a batch would carry, and what the stagger reads.

The Worker:
- The limiter's words said that a 429 costs a delay and that nothing in the pipe posts faster than
  the drain's retry. Neither was true of the pipe as it was: a 429 cost a try, and a drain posts
  its backlog back to back. The pipe now does the first (above), and the comments and the README
  say what the second really is.

The repository:
- CI on `main` was red from the smoke gate's merge: its lockfile resolved 56 of 87 packages from
  a private mirror, so `npm ci` failed and the Worker's gate never ran. The lock names the public
  registry only; `overrides` lift sharp and undici, which miniflare pins, past three high
  advisories (`npm audit` reports none); `allowScripts` names workerd's postinstall.

### Not done

- **Roblox's encoder has not been run on a mixed table.** `HttpService:JSONEncode({ ctx = { 1, 2,
  a = 3 } })` in Studio is the probe. The documentation says the array part alone is written, which
  is what 0.3.0 kept; if the engine does otherwise, that is what a game with such a context will
  see.
- The limiter has not run on Cloudflare: its tests run in Node and the smoke in local workerd,
  with one isolate. How many isolates share a game's traffic, and so how loose the bound is, is
  not measured.
- The stagger, the Studio job id and the 429 rule have not run in a Roblox server: the engine
  adapter is type-checked, not run.
- The release workflow has not run: this is the first tag since it was added.

## 0.3.0 - 2026-10-08

### Added

The Worker:
- `channels`: more chats than the one, each named by the two secrets of its own bot and chat. An
  alert rule's `channel` sends its alert there, and `robloxChannel(kind)` a Roblox webhook of that
  kind. A game can keep its purchases and refunds apart from its faults. A channel either of whose
  secrets is not set sends to the chat and logs `alert_channel_unconfigured` with its name; a rule
  that names a channel the config does not hold fails as the Worker is made.
- `Kit.send` takes the channel as its third argument, and `Kit.robloxWebhookChannel(body)` says where
  a webhook's body goes. `robloxKind(body)` is exported: the kind a webhook's words and its channel
  both go by. `Alert` carries `channel`, and the `ChannelNames` type is exported.

Nothing changes for a game that names no channel.

## 0.2.0 - 2026-10-07

### Added

The pipe:
- `maxStringBytes` and `maxDepth` options: the limits a row's context is copied under, 1000 bytes and
  four levels as before unless the game says otherwise. A game whose rows carry a whole error message
  raises the first. `Clean.context` takes the limits as a second argument, and `Clean.DEFAULTS` holds
  the ones used without it.
- A captured server error is also said to `log`, under the event's name, with its `script`, `message`
  and `count`: the row answers whether it happens across servers, the log line what happened in this
  one. The game the pipe came from always logged it; the package had dropped the line.

The Worker:
- `robloxPrefix(kind)`: what starts a Roblox webhook's message, by its kind (`erasure`, `test`,
  `refund`, `event`, `alert`), in place of `marks.roblox` and the game's name. A game can mark an
  obligation apart from a notice.
- `marks.cut`: what ends a value that was cut short, three dots by default. `short` and
  `robloxAlertText` take it as their last argument.

### Changed

- No file names a game any more: the tests' example game is called `example`, and the notes say
  where the code came from without naming it.

## 0.1.0 - 2026-10-05

A live game's telemetry as a package: the same pipe and the same Worker, with every seam to the
game cut. Nothing in this repository names a game's event, endpoint, secret or threshold.

### Added

The pipe (`xopoiii/telemetryblox`, target `roblox_server`):

- `TelemetryBlox.new(options, services?)`: a game's telemetry. `emit(name, player?, context?)`
  writes one row, returns at once, never yields and cannot raise.
- The event name is a type: `Options<EventName>` and `Telemetry<EventName>` over a game's union of
  string literals. A name outside it does not compile, under either type solver.
- The ring (`Ring`): 2000 bulk rows, oldest dropped first, and 500 protected rows the bulk stream
  cannot evict. Each event's priority (`bulk`, `protected`, `urgent`) is the game's to say.
- The pipe (`Pipe`): a post every three minutes, sooner for an urgent row, a held batch or half a
  batch waiting; a refused batch held and sent again as the same rows, three posts in all; the
  losses written into the stream as a row of the game's `dropEvent`, by cause; a shutdown drain
  that waits for the leaving players' rows inside its budget.
- The pseudonym (`Anon`, `Hash`): a salted token made before the row exists, so no user id enters a
  row. The salt is the game's own.
- `captureErrors(event)`: server errors as rows, deduplicated by message (`ErrorReporter`).
- `onEmit`, `actorOf`, `recent`, `drops`, `backlog`, `flush`, `drain`, `destination`.
- `Services` and `RobloxServices`: everything of Roblox the pipe touches, behind one table a spec
  can replace.

The Worker (`worker/`, installed by git tag):

- `createWorker(config)`: a game's whole Worker. `POST /ingest` checks the key in constant time,
  bounds the body, and stores a batch once however often it arrives.
- Alerts to Telegram from the game's own table of events and weights, with a cool-down for each
  kind, held repeats counted into the next message, a cap on alerts a batch, and only live batches
  alerting.
- The hourly scan over the game's own thresholds (`rows`, `sum` or `max` for each player), the
  nightly roll-up, first-seen keeping and pruning, and the nightly digest.
- `/health` (and `?deep=1`), `/retention`, `/anomalies`, `/notify`, `/roblox-alert`.
- The schema as wrangler migrations (`worker/migrations`), two example queries
  (`worker/queries`), and `telemetryblox/testing` with `telemetryblox-check-queries`: a D1 over
  Node's SQLite for a game's tests, and a check that every saved query runs against the schema.

### Changed from the game's own copy

The pipe:

- The endpoint, the secret's name, the game's tag, the salt, the vocabulary and its priorities, the
  drop event's name, the intervals, the ring sizes and the place version are options. The modules
  held them as constants.
- State lives in the object `TelemetryBlox.new` returns, not in the modules: two telemetries, or a
  spec's, do not share a ring.
- A row keeps a clean copy of its context: no NaN, no infinity, nothing that is not JSON, strings
  cut at 1000 bytes. The game's own table was changed in place, and an Instance in it could cost a
  whole batch.
- A call `emit` can make nothing of is counted as `refused` and said in the drop row. It raised, or
  wrote a row no query could read.
- An urgent event is always protected; the two lists were kept apart and could disagree.
- Every Roblox service is behind `Services`. The modules called the engine directly, so nothing
  ran off Roblox.
- A batch says its `game`, and its `env` may be `"test"` as well as `"live"` and `"studio"`.
- The front door no longer writes `join` and `leave`, knows no locale, and has no `leaving`,
  `onLeave` and `leaveRow`: those rows are a game's own.

The Worker:

- The game's name, alert table, cool-downs, cap, scan thresholds, digest, retention, nightly hour,
  environments, body bounds, marks, and the names of its D1 binding and secrets are config. The
  alert rules were a `switch` over that game's events and the scan a fixed query over five of them.
- A repeat of an alert in the very second the first was sent is held. It was sent twice: the gate
  told the two apart by the row's time, which is the same for both.
- A batch that arrives twice raises its alerts once. A purchase, which is never held, was said
  twice.
- A body is bounded by its real size in bytes, not only by the length it declares.
- A batch tagged for another game is refused.
- A failed send logs the error's name, not its text: the text may quote the URL, which holds the
  bot's token.
- The key is compared by hash, in constant time, without `crypto.subtle.timingSafeEqual`, which
  only the Workers runtime has.
- Messages start with plain marks (`[critical]`) in place of emoji; a game may set its own.
- The schema is a wrangler migration in place of a file applied by hand, and a game's Worker is
  bundled from the built JavaScript in `worker/dist`.

### Not done

- **Nothing here has run on Roblox.** `src/RobloxServices.luau`, the only module that touches the
  engine, is checked by the type gate against the Roblox API and is not run by any spec:
  `GetSecret`, `RequestAsync`, `BindToClose` and `ScriptContext.Error` are reached for the first
  time in the first game that pins this package.
- **Nothing here has run on Cloudflare.** The Worker's tests run against Node's SQLite, and it was
  run once in local `workerd` with a local D1 (a batch stored once, the doors, the cron). No Worker
  was deployed, no D1 database created, no secret set, and no message sent to a chat.
- The Worker has no mutation runner of its own. 53 slips in `worker/src` were tried by hand once;
  52 failed the tests and the last is an equivalent.
- `emit` cannot know what a game writes into a context: an id or a name put there by hand leaves
  the server. The library keeps its own promise only (the actor, the envelope).
- A listener given to `onEmit` that yields makes `emit` yield. It is documented, not prevented.
- The game's event vocabulary, its coverage check (every event emitted and documented), its
  Roblox-analytics sink, its query files and its right-to-erasure script are a game's own and are
  not here. Neither is the script that sets an experience's secret through Open Cloud.
- No Wally package, no `.rbxm`, no roblox-ts typings, and no npm registry package: the Worker is
  installed from this repository by tag.

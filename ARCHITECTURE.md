# Skybot architecture

This file records how Skybot is structured and why. Read it before adding a command, task or action. Change it by pull request, like code.

## Context and constraints

- **Own server only.** Skybot runs on our own server or LAN. We do not build anti-detection, human-like delays or server-rule workarounds.
- **One bot for now.** The design must not block running more bots later.
- **Scripted first.** Behaviour is deterministic and started from chat. An AI planner may be added later (see "Room for AI").
- **Attended runs for now.** Longer unattended runs come later. Simple long loops such as cobble mining must already work.
- **On trouble: stop safely and report in chat.** Never keep going on a guess.
- **Protocol version.** The bot speaks Minecraft 26.1 (Mineflayer's latest supported version). We move to 26.3 as soon as Mineflayer supports it.

## Layers

```
src/
  commands/   one file per chat command; parses input, starts/stops tasks
  tasks/      long-running behaviours (mine cobble, store items), built from actions
  actions/    small steps (go to, mine block, deposit, equip best pickaxe)
  adapter/    the ONLY place that imports mineflayer: connect, version, raw calls
  layout/     loads and validates base.json
  events/     event types and the event logger
  config.ts   settings from .env
  context.ts  the BotContext type
  index.ts    wires it all together
test/         tests against a fake BotAdapter (test/fakeBot.ts)
```

**Dependency rule:** `commands → tasks → actions → adapter`. A layer may only import from layers to its right (plus `layout/` and `events/`, which anyone may use). Never the other way round, and nothing outside `adapter/` imports `mineflayer`. `npm run lint:deps` checks this with dependency-cruiser (rules in `.dependency-cruiser.cjs`). Running it in CI is still to do.

Why: the 26.3 move and fake bots in tests should only touch `adapter/`.

## Context object

All code receives one explicit context instead of reaching for globals:

```ts
interface BotContext {
  bot: BotAdapter;      // our wrapper, not the raw mineflayer bot
  layout: BaseLayout;   // parsed base.json
  log: EventLogger;
  config: Config;
}
```

No module-level singletons. A second bot is a second `BotContext`.

## Commands

- One file per command in `commands/`, loaded by a small registry.
- Each command exports `{ name, usage, description, args, execute(cc, args) }`, where `args` is a zod schema that turns the chat words into typed arguments. `cc` holds the context, the task runner and a `reply` function.
- Quick read-only replies like `status` call a plain function in `tasks/` instead of starting a task.
- Commands are thin: validate input, call the task runner, reply. They never call actions or the adapter.

## Tasks and the task runner

- A single **task runner** owns the one active task. Starting a new task while one runs is refused (or queued later, if we add a queue).
- Each task exports `{ name, description, args, run(ctx, args, signal) }`. The same metadata later becomes the menu an AI planner picks from.
- Tasks run as a loop of small steps: **check guards → do one step → emit an event**. Steps are short so a cancel takes effect quickly.
- Every task accepts an `AbortSignal`. The `stop` command always works, even mid-loop.
- A task can also accept **requests** (`accepts: ['store']`): small asks that a command passes through `runner.request()` and the task picks up between steps, without stopping. Tasks that don't accept a request get it refused.
- Multi-step tasks are written as a plain state machine (an enum plus a switch), e.g. `walkToSpot → mine → checkInventory → deposit → …`. No class per state.
- Task state lives in local variables of `run()`. Resuming after a reconnect is out of scope for now; when it comes, a task can rebuild its state from the world (what's in the chest, what's at the generator).

## Actions

- Small, single-purpose functions over the adapter.
- Return a result value for expected failures instead of throwing:
  ```ts
  type Result<T> = { ok: true; value: T } | { ok: false; reason: FailureReason };
  ```
- Exceptions are for real bugs only.

## Safety: one halt path

- All stops go through one `halt(ctx, reason)` function (`actions/halt.ts`): stop movement and digging, clear controls, emit a `halted` event with the reason, and say it in chat.
- **Guards** (`tasks/guards.ts`) run between steps of every task and are a simple list of checks, for example:
  - tool durability below a threshold and no spare tool
  - target chest full
  - low health or hunger
  - bot not where the layout says it should be (fell, got pushed)
- A failed guard or an action returning `ok: false` that the task can't handle leads to `halt`. Tasks don't write their own emergency code.

## Layout: base.json

- Tasks get every coordinate (generator, stand spot, chests) from `base.json`. No hardcoded coordinates in tasks.
  - One exception for now: on a map not made by the island builder, `base.json` may have no generator yet, so `mineCobble` looks for one next to the bot. It never writes what it finds back.
- The island builder writes `base.json`, and so do places the owner names in chat (`mine x y z`, `tree x y z`, `tree-stand x y z`). Tasks otherwise only read it.
- The file has a `version` field and is validated with a schema on load. An invalid layout fails at startup, not mid-run.

## Events

- Bot events are written as JSON lines in a fixed format:
  ```json
  {"t":"2026-11-25T10:45:06Z","type":"block_mined","task":"mineCobble","data":{"block":"cobblestone"}}
  ```
- All event types are defined in one file in `events/` as a TypeScript union.
- Chat replies, tests and a future AI all consume the same events.
- The event log is for observing. It is not the source of truth: `base.json` and the game world are.

## Room for AI (later)

- An AI planner would call the same task runner entry point that commands use, choosing from the registered tasks by name, description and argument schema.
- The AI never calls actions or the adapter directly, so guards and `halt` apply to it automatically.
- Behaviour trees or goal planning (GOAP) can be evaluated when the AI layer arrives. They're not used now.

## Design patterns

**Use**

| Pattern | Where |
|---|---|
| Command | Chat commands and tasks: named, schema-described requests that can be started, cancelled and logged. No undo (a mined block can't be un-mined). |
| Adapter / Facade | `adapter/` hides Mineflayer behind our own interface. |
| State machine | Multi-step task loops, as enum plus switch. |
| Observer | Events: tasks emit, while chat, log file and tests listen. |
| Strategy | Only when a second real variant exists (e.g. pickaxe choice, chest choice). Start with plain functions. |
| Manual dependency injection | The `BotContext` passed explicitly. |
| Result values | Expected failures returned, not thrown. |

**Avoid**

- **Singletons**, because they block running more than one bot.
- **DI containers, abstract factories, deep class hierarchies.** Prefer functions and plain objects.
- **Behaviour trees, GOAP, mineflayer-statemachine (for now).** Too much for one loop.
- **Message bus or event sourcing.** Events are for observing, not for storing state.

Rule of thumb: add a pattern when the second real case appears, not before.

## Ownership

- **Bot brain** (`commands/`, `tasks/`, `actions/`): Cristian.
- **Platform** (`adapter/` connection and config, `scripts/`, CI, tests, access control, networking, future AI planner and its guardrails): teammate.
- Shared contracts (`base.json` schema, event types, this file) need review from both.

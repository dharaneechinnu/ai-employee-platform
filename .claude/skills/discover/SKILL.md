---
name: discover
description: Map the part of Baton a change will touch before writing any code, and hand back a short brief. Traces a feature from the React page through `lib/api.ts`, the FastAPI route, service, repository and model, to the worker, agent loop and tools, and lists the tests, docs, settings and migrations involved. Use when asked to explore, investigate, find where something lives, understand how a feature works, scope a bug, or plan a change, and as the first step of dev-workflow.
---

# Discover

Find out how the thing works today, from the code, before changing it. The output is a
brief someone can act on, not a tour of the repository. Read code; do not guess from file
names. Change nothing while discovering.

## 1. Pin down the question

Write one line: what the person wants to know or change, in their words. If it names a
screen, a button or a message, that is the entry point. If it names a behaviour ("the
agent stopped", "I can't sign in"), the entry point is the error text: search for it.

## 2. Read the map first

- `docs/HLD.md` part 1.6 (what is built, what is off by default) and part 2.5 (what lives
  where). `docs/LLD.md` part 1 (folders and layering) and the part for the area: 3 API,
  4 agent loop, 5 tools and providers, 6 permissions, 7 events and SSE, 8 worker, 9 encryption.
- `backend/app/config.py` for any setting that switches the behaviour (`agent_checkpointer`,
  `agent_supervisor`, `slow_mode`, `run_stall_seconds`, `allow_private_urls`).
- The docs can lag the code. Where they disagree, the code wins; say so in the brief.

## 3. Trace the path

Follow one request end to end and note `file:line` at each hop. Baton's layers, in order:

| Layer | Where | What to note |
|---|---|---|
| Page | `frontend/src/pages/`, `components/` | which component, what it sends |
| API client | `frontend/src/lib/api.ts` (and the `lib/*.ts` beside it) | method, path, body, the fields read back |
| Route | `backend/app/api/v1/routes/<area>.py` | path, auth dependency (`ContextDep`, `AdminDep`, or public), schema |
| Schema | `backend/app/schemas/` | request and response fields |
| Service | `backend/app/services/<area>_service.py` | the rules, errors raised, commits |
| Repository | `backend/app/db/repositories/` | the query, its `owner_id` filter |
| Model | `backend/app/db/models/`, latest migration in `backend/alembic/versions/` | columns, defaults, constraints |
| Queue | `backend/app/workers/queue.py` | what gets enqueued |
| Worker | `backend/app/workers/jobs/agent_run.py`, `run_steps.py`, `scheduler.py`, `maintenance.py` | how the run starts, ends, and records its stop cause |
| Agent | `backend/app/agent/loop.py` (default), `graph_loop.py`, `team.py`, `supervisor.py`, `routing.py`, `providers/` | budget, policy check, fallback |
| Tools | `backend/app/agent/tools/packs/<pack>.py`, `registry.py`, `services/policy_service.py` | side effect, policy, grants |
| Events | `services/task_service.EventWriter`, `services/live_feed.py` | what the person sees live |

Useful searches (run from the repo root):

```bash
grep -rn "<error text or label>" frontend/src backend/app
grep -rn "\"/<path>\"\|'/<path>'" frontend/src/lib backend/app/api
grep -rn "class <Name>\|def <name>" backend/app
grep -rln "<name>" backend/tests            # who tests it today
git log --oneline -15 -- <file>             # why it looks like this
```

Stop tracing at the first layer the change does not touch, but always check the layer
below and above it for a contract (a field the frontend reads, a status the worker expects).

## 4. Find what protects it

- **Tests:** the unit and integration tests that cover this path (`backend/tests/unit`,
  `integration`, `isolation`). Note any behaviour with no test.
- **Rules:** which rules in `.claude/skills/backend-principles/SKILL.md` apply here
  (owner scope, shared session, stop causes, SSRF, rate limits).
- **Flags:** whether the path behaves differently with a setting on or off.

## 5. Brief

Reply in this shape, short. Paths are clickable `file:line`.

```
Question      <one line>
How it works  <3-8 lines: the path, layer by layer, with file:line>
Touches       <files a change would edit, and why each>
Contracts     <fields, statuses, routes or events other code relies on>
Tests today   <tests that cover it; gaps>
Risks         <principles at stake, flags, migrations, frontend impact>
Open questions <only what the code cannot answer>
```

If the discovery turned up a bug, say so plainly with `file:line` and how you know (a test,
a repro, or reading). Do not fix it here; that is dev-workflow.

---
name: dev-workflow
description: How to build a change in Baton from request to pushed branch: discover, plan, branch, write the code layer by layer (migration, model, repository, service, route, worker or agent, frontend), add tests, run the gates locally with or without Docker, self-review, then commit and push. Use when asked to build a feature, fix a bug, refactor, add an endpoint, tool, migration or setting, or "implement" anything in this repository.
---

# Develop a change

The order is: discover, plan, build, test, self-review, ship. Skipping discover is how
changes land in the wrong layer; skipping self-review is how they break someone.

## 1. Discover and plan

Run the **discover** skill and keep its brief. Then write a plan of a few lines: the files
you will change, in layer order, the tests you will add, and anything that needs a decision
from the person (a new setting, a changed default, a removed field). Ask only about real
decisions; pick sensible defaults for the rest and say which you picked.

For a bug: first write a failing test or a short repro that shows it. Fix it after.

## 2. Branch

Work on the branch the session or the person names. Otherwise branch from fresh `main`:

```bash
git fetch origin main && git checkout -b <type>/<short-name> origin/main
```

`<type>` is `feat`, `fix`, `chore`, `refactor`, `docs` or `test`, matching the commit style.

## 3. Build, layer by layer

Bottom up, so each layer compiles against the one below. Keep to
`.claude/skills/backend-principles/SKILL.md` throughout.

1. **Migration** (`backend/alembic/versions/NNNN_<name>.py`, next number after the latest).
   `make revision m="..."` with Docker, or write it by hand. It must have a working
   `downgrade`, and new columns need a default or `nullable=True` so old rows survive.
2. **Model** (`db/models/`). Person-owned tables carry `owner_id`.
3. **Repository** (`db/repositories/`). Extend `OwnerScopedRepository`; all queries here.
4. **Service** (`services/`). Rules and errors (`core/errors.py`, plain sentences). No FastAPI imports.
5. **Schema and route** (`schemas/`, `api/v1/routes/`). Thin route, `ContextDep`, register a
   new router in `app/main.py`. Public or expensive routes get a `RateLimiter`.
6. **Worker or agent** (`workers/jobs/`, `agent/`). A new cron job goes in `workers/main.py`;
   a new tool in a pack under `agent/tools/packs/` with the right `side_effect`; a new stop
   cause gets a message in `_STOP_MESSAGES`.
7. **Setting** (`config.py`). Safe default; prod-only checks in `_reject_dev_secret_in_prod`;
   add it to `.env.example` with a comment.
8. **Frontend** (`frontend/src/lib/api.ts`, then `pages/` or `components/`). Types match the
   schema. Copy the person reads is plain and says what to do next.

Keep the change to what was asked. Note unrelated problems you find for the end report
instead of fixing them in passing.

## 4. Test

- Unit tests in `backend/tests/unit/` for logic, with scripted providers (see
  `tests/unit/test_agent_loop.py`), never real AI calls.
- Integration tests in `backend/tests/integration/` for routes and database behaviour, using
  the `client` fixture. Isolation tests in `tests/isolation/` for anything owner-scoped.
- Each new branch, error and stop cause gets a test. A bug fix gets the test that failed before.

## 5. Run the gates

With Docker (`make up` running): `make check`, or `bash .claude/skills/self-review-pr/checks.sh`.

Without Docker (cloud sessions):

```bash
cd backend && pip install -q -e ".[dev]"
ruff check app tests && ruff format --check app tests && mypy app
ENVIRONMENT=test GOOGLE_CLIENT_ID= MICROSOFT_CLIENT_ID= python -m pytest tests/unit -q
cd ../frontend && npm ci && npm run build        # only if frontend/ changed
```

Integration tests need Postgres and Redis. If a local Postgres is available, start it and
point `DATABASE_URL` at a throwaway database; otherwise say they were not run and rely on CI.
`make fix` (or `ruff check --fix . && ruff format .`) fixes formatting.

For a change you can see, use the run skill or start the app (`make up`, then
http://localhost:5173) and try the real flow once.

## 6. Self-review, then ship

1. Run **self-review-pr** on the branch and fix every blocker it finds.
2. Commit in the repo's style: `<type>: <what changed, plainly>`, a body that says why, and
   the attribution lines the session asks for. No secrets, no `.env`, no model names.
3. `git push -u origin <branch>`. Open a pull request only when the person asks for one.
4. Report: what changed (by file), tests added, gates with results, what was not verified,
   and anything you noticed but left alone.

---
name: backend-principles
description: The rules Baton's backend code must follow (FastAPI routes, services, repositories, the agent loop, tools, workers and cron jobs), and how to audit the backend against them. Use when writing or changing backend code, when asked to check that backend principles are followed, or to audit the backend for security, agent-run or user-blocking problems. self-review-pr links here for the full rule set.
---

# Backend principles

Each rule is here because the code already depends on it, or because breaking it caused a
real bug. A rule has a **why**, a **check** (what to grep or read) and, where it helps, the
file that already does it right. When you add or change backend code, keep to every rule
your change touches. When you audit, go through them all and report each one that is broken
with file:line, what goes wrong, and for whom.

Use the report shape from `self-review-pr` step 6. Never print secrets or `.env` contents.

---

## A. Layers and data access

**A1. Routes are thin.** A route parses input, gets `ContextDep`, calls one service, returns a
schema. No `select()`, no business rules, no `session.commit()` outside the service's flow.
*Check:* `grep -n "select(" backend/app/api`.

**A2. Every person-owned query is scoped by `owner_id`.** Go through `OwnerScopedRepository`
(`db/repositories/base.py`) or a `where(Model.owner_id == self.owner_id)`. A bare
`session.get(Model, id)` is allowed only for an id that came from a row already scoped to
this owner in the same flow (for example `run.task_id` of a scoped run).
*Check:* `grep -rn "session.get(" backend/app` and trace where each id came from.

**A3. Someone else's resource is a 404, never a 403.** A 403 confirms it exists.

**A4. The scope comes from the token, never the request body or path.** (`api/v1/deps.py`.)

**A5. No database connection held across a model call or a slow HTTP call.** The worker opens
a short session to claim a run and a separate one for the run (`workers/jobs/agent_run.py`).

**A6. One `AsyncSession` is never used by two coroutines at once.** SQLAlchemy refuses it
("concurrent operations are not permitted"), and the failure looks like a random tool error.
Anything started with `asyncio.gather` or a `TaskGroup` (parallel tool calls, parallel
specialists) must either not touch the shared session, open its own short session from the
sessionmaker, or hold one lock that *every* user of that session takes, including the event
sink. *Check:* tools reading `ctx.config["_session"]`, and every `gather(` in `agent/`.

## B. Secrets and personal data

**B1. Secrets are encrypted per person** with `core/crypto.encrypt(..., scope=owner_id)`,
write-only, never in a response, a log line, a run event, an exception message or the model's
context. New payload keys that hold one must match `task_service._SENSITIVE`.

**B2. Logs carry ids and names only.** No message text, tool arguments, email addresses or
provider error bodies beyond a short, cut string.

**B3. Nothing a person controls can read the process environment.** The API and the worker
hold `JWT_SECRET`, `ENCRYPTION_KEY` and `DATABASE_URL`. Any code path that runs
person- or model-supplied code or file paths (`python_run`, file readers, template engines)
must run where those are not reachable: not in the worker's process tree, not as the same
OS user, no `/proc/<parent>/environ`, no app directory. An import blocklist is not a sandbox.
*Check:* `create_subprocess_exec`, `subprocess`, `open(` on a path from arguments.

## C. Auth and abuse limits

**C1. Every route has an auth dependency** (`ContextDep`, or the staff `AdminDep`), or is on
the known public list: `/auth/{login,register,setup,refresh,logout,username-available}`,
`/platform/auth/{login,logout}`, `/approval-links/*`, `/oauth/*/callback`, `/healthz`,
`/readyz`. A new public route needs a reason in its docstring.

**C2. Every route that checks a password or a guessable secret is rate limited** with
`core/rate_limit.RateLimiter`, keyed on client address plus account. That includes the staff
console login.

**C3. The client address is the real visitor's.** Rate limits key on `request.client.host`,
which is only right if exactly one trusted proxy sets `X-Forwarded-For` and uvicorn trusts
only that proxy. Behind a second proxy (TLS load balancer) every visitor shares one address,
so one person's typos lock everyone out. Changing the proxy chain means re-checking this.

**C4. Token types are never interchangeable.** Each JWT carries `typ` and each decoder
demands one (`core/security.py`, `core/signed.py`).

## D. Outbound calls (SSRF)

**D1. A URL or host a person or the model supplies is checked before every call**, not only
when it is saved: `core/urls.check_service_url` for services, `is_private_address` (run in
`asyncio.to_thread`, it blocks) for hosts. A name checked at save time can point somewhere
private later (DNS rebinding). Database, IMAP and SMTP hosts count.

**D2. Redirects are followed by hand, each hop checked** (`tools/packs/web.py`). Never
`follow_redirects=True` on a client that calls a person- or model-supplied address.

**D3. Connection strings are built with `sqlalchemy.URL.create`**, not an f-string: a
password with `@`, `/` or `:` breaks it, and the string can leak into an error message.

## E. Agent runs

**E1. Every run ends, is recorded, and says why.** From `claim_run` to `_finish` in
`workers/jobs/agent_run.py`, an exception must not leave a run `running`. Wrap the run phase:
on an unexpected exception, `_finish` it as failed with a plain message and log the
exception. The stalled-run sweep is a safety net for a dead worker, not the error handler.

**E2. Every stop cause** has a plain sentence in `_STOP_MESSAGES` (or an explicit `error=`),
maps to the right `RunStatus`/`TaskStatus`, writes `run_stopped` or `run_finished`, sets
`agent.last_status` for agent runs, and has a test.

**E3. A model message with N tool calls gets N tool results before the next model call.**
OpenAI, Anthropic and Gemini all reject the request otherwise. When one call needs approval,
the others in the same message must be answered too (run the safe ones, or answer each with
"not run yet, waiting for approval"), and the resumed run must not add a second answer for
any of them. `GraphLoop` gets this right; `AgentLoop` must as well.

**E4. Budgets survive a pause.** Steps, tokens and elapsed time used before an approval pause
are saved with the checkpoint and counted after resume, so a run that pauses many times
cannot get a fresh budget each time.

**E5. Unattended runs never wait for a person.** "Ask first" becomes a refusal
(`run_steps.policy_check(unattended=True)`).

**E6. Every way to run a tool goes through the policy check**, including specialists,
supervisor helpers, the approved-call replay and any new tool path.

**E7. Tool output is data, never instructions.** Tool descriptions and the system prompt say
so, and nothing in a tool result can change policy, scope or the tool list.

**E8. Provider failures map as `providers/fallback.py` documents**: rate limit retries then
switches, refused key switches at once, malformed request does not switch. Retries are bounded.

**E9. Unattended time budget < worker `job_timeout`** (`UNATTENDED_SECONDS` vs
`workers/main.py`), and so is the chat budget, or arq cancels the job mid-run.

## F. Workers and cron jobs

**F1. Registered in `workers/main.py`, safe to run twice, bounded with a `LIMIT`.**

**F2. One bad row does not stop the batch.** Process each row in its own transaction or a
`try/except` that logs and moves on (`maintenance.reap_stalled_runs` does it right). A batch
ordered by due time that fails on its first row fails on it every minute, for ever.

**F3. A sweep that ends runs does what `_finish` does**: run event, chat reply, agent status,
notification. Updating `status` alone leaves the person with no explanation.

## G. Errors and contract

**G1. Errors a person sees are plain sentences that say what to do next**
(`core/errors.py`). Unexpected exceptions return the generic 500 body; detail goes to logs.

**G2. No removed or renamed response fields or routes** the frontend uses. New fields optional.

**G3. Settings have safe defaults; prod-only checks live in `Settings._reject_dev_secret_in_prod`.**

---

## How to audit the whole backend

1. Gates: `bash .claude/skills/self-review-pr/checks.sh` (or, without Docker, in `backend/`:
   `ruff check app tests`, `ruff format --check app tests`, `mypy app`,
   `ENVIRONMENT=test pytest tests/unit`). Integration tests need Postgres and Redis.
2. Public routes: list every route without an auth dependency and compare with C1.
   FastAPI 0.120+ wraps included routers, so walk each `app.api.v1.routes.<module>.router`
   rather than `app.routes`.
3. Read, in this order: `api/v1/deps.py`, `core/`, `db/repositories/base.py`,
   `workers/jobs/agent_run.py`, `agent/loop.py`, `agent/graph_loop.py`, `workers/jobs/*`,
   every tool in `agent/tools/packs/` that runs code, opens a connection or fetches a URL.
4. For each rule above, say **followed**, **broken (file:line)**, or **not checked (why)**.
5. Prove the serious ones. A short script in the scratchpad that shows the failure beats an
   argument. Examples that worked: replaying an `AgentLoop` pause with two tool calls and
   counting tool results; running `python_run`'s prelude and reading the parent's environ;
   `asyncio.gather` on one `AsyncSession` against a local Postgres.

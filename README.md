# NoPM

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

**Project governance your AI agent can operate, with a second person's approval built in.**

NoPM keeps a project's plan, risks, decisions and change requests. Your own agent (Claude Code, Cursor, Copilot or any MCP client) does the data entry through a documented API. Destructive actions wait for a second person to approve them, and every change goes into an append-only audit log.

It is for PMOs and delivery leads who want agents to take on the admin without skipping approval. It sits beside Jira, Slack and Teams as the governed record.

[**Try the live demo**](https://stillnotbald.com/login) (no sign-up) · [Case study](https://stillnotbald.com/case-study) · [OpenAPI](https://stillnotbald.com/api/openapi.json) · [llms.txt](https://stillnotbald.com/llms.txt)

The demo is a shared, seeded workspace. You join as a manager, who can approve other people's requests and never your own.

![NoPM portfolio roadmap: program rollup with budget variance, capacity and open high risks above a Gantt of projects with baseline slip](docs/images/console-portfolio.png)

## Worth a look

- **The database protects the audit log.** A trigger in the [governance migration](web/supabase/migrations/20260608000006_governance.sql) rejects updates and deletes.
- **One API for people and agents.** REST, a command-line tool and an MCP server share the same permission scopes.
- **Traceable requirements.** Each one maps to code and tests in the [traceability matrix](requirements/TRACEABILITY.md), checked in CI.

## Three agent surfaces, one governed API

| Surface | Where | What it gives an agent |
|---|---|---|
| **REST API** | 121 documented endpoints, [OpenAPI 3.1](https://stillnotbald.com/api/openapi.json) + [llms.txt](https://stillnotbald.com/llms.txt) (both spec-coverage drift-tested) | Everything — every mutation audited, scopes enforced per request |
| **`nopm` CLI** | [`cli/`](cli/) — zero dependencies, contract-tested | 27 command groups, `--json` machine output, `--curl` dry-run |
| **MCP server** | [`web/mcp/`](web/mcp/) + root [`.mcp.json`](.mcp.json) | 56 tools over both stdio and Streamable HTTP: the 47 the in-app assistant also uses, plus 9 governance tools only agents get (change requests and their evidence, rebaseline propose / sign-off / apply, decisions, documents, sprint close). Schemas are lock-tested against the API's Zod validators |

The in-app **BYOK assistant** uses the same registry as the MCP server: your own OpenAI/Anthropic/Google/OpenRouter key (AES-256-GCM at rest) drives NoPM through an ephemeral scoped token — audited as a token actor, structurally unable to hold an approve/admin scope.

## Start here

| You want to… | Go to |
|---|---|
| New here? Plain-language guides (demo, self-host, governance, help) | [`docs/guide/README.md`](docs/guide/README.md) |
| Understand what this is and why | [Case study](https://stillnotbald.com/case-study) — or `web/src/app/case-study/page.tsx` |
| See the requirements + status | [`requirements/REQUIREMENTS.md`](requirements/REQUIREMENTS.md) (canonical R-IDs) |
| Trace a requirement to code + tests | [`requirements/TRACEABILITY.md`](requirements/TRACEABILITY.md) (RTM, CI-verified) |
| Read an architectural decision | [`docs/adr/`](docs/adr/) |
| See how each wave was built | [`sprint-log/`](sprint-log/) — dated receipts, per wave |
| Learn the console UI (operator / admin / agent surfaces) | [`user-manual/README.md`](user-manual/README.md) |
| Drive it from a terminal | [`cli/README.md`](cli/README.md) |
| Connect an MCP client | [`web/mcp/README.md`](web/mcp/README.md) |
| Connect Lark or Feishu, or subscribe a calendar to milestones | [`docs/guide/07-lark-integration.md`](docs/guide/07-lark-integration.md) for Lark/Feishu setup; the calendar feed is a revocable secret URL |
| Check project health | `npm run health` (RAG dashboard, no network) |

## Layout
```
NoPM/
├─ web/            Next.js 16 app — API routes, console UI, MCP server, migrations
├─ cli/            nopm CLI (zero deps; talks only to the public REST API)
├─ requirements/   REQUIREMENTS.md (canonical) + TRACEABILITY.md (RTM)
├─ sprint-log/     dated build receipts
├─ docs/adr/       architectural decision records
├─ scripts/        governance gates: rtm-verify, commit-gate, health, setup-hooks
└─ .githooks/      pre-commit (leak gate) + pre-push (full verify) — installed by npm install
```

## Develop
```bash
npm install --prefix web      # deps (also installs the git hooks)
npm run dev                   # web app on :3000
npm run migrate               # apply SQL migrations (set DB_URL first)
npm run test                  # vitest — unit + governance-invariant suites
npm run health                # one-command RAG read on requirements/RTM/tests/gates
```
Secrets live in `web/.env.local` (gitignored). See `web/.env.example`.

## Deploy in one command

Run your own copy of NoPM against your own Supabase project:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/StillNotBald/NoPM&root-directory=web&project-name=nopm&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY,NOPM_ENCRYPTION_KEY&envDescription=Supabase+project+values+plus+a+generated+BYOK+encryption+key&envLink=https://github.com/StillNotBald/NoPM/blob/main/docs/SELF_HOSTING.md)

then, once, against that Supabase project:
```bash
npm run setup                 # applies migrations, bootstraps admin + tokens (--dry-run to preview, --seed for demo data)
```
Or run it in Docker instead of on Vercel: `docker build -t nopm-web ./web && docker run -p 3000:3000 --env-file web/.env.local nopm-web`, or `docker compose up --build` from the repo root. Full walkthrough, required env vars, and the Docker/manual paths: [`docs/SELF_HOSTING.md`](docs/SELF_HOSTING.md).

## Quality gates and operations

The pre-commit leak gate, pre-push verify and CI checks travel with every clone; the cutover, rollback, architecture and test-evidence docs sit beside them. Both are listed in [`docs/ENGINEERING.md`](docs/ENGINEERING.md).

## Stack
Next.js 16 · TypeScript · Tailwind v4 · Supabase (Postgres + Auth + RLS) · Cloudflare Workers (OpenNext) + Cloudflare DNS; Vercel and Docker also work for self-hosting.

## License
Apache License, Version 2.0 — see [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE). Everything in this repository is open source; paid offerings are services only (implementation guide, change requests, setup help) — see [`docs/guide/05-getting-help-and-paid-services.md`](docs/guide/05-getting-help-and-paid-services.md).

## Trademarks
"NoPM" and "stillnotbald" are the names of this project and its live deployment. The Apache-2.0 license grants rights to the source code; it does not grant any right to use the NoPM or stillnotbald names or logos to describe a fork, derivative, or unrelated product in a way that implies endorsement or affiliation. Accurate reference ("based on NoPM") is fine. Jira, Slack, Microsoft Teams, OpenAI, Anthropic, and Google are trademarks of their respective owners, mentioned only descriptively.

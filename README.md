# Ergo Eval

A local-first evaluation and benchmarking dashboard for comparing **Amazon Ergo 1.0**, **GPT**, and **Claude** on quality, latency, token usage, and cost.

![Agent benchmark dashboard showing 50 of 81 attempts passed, run configuration, and a model comparison across saved runs](docs/images/agent-benchmark-dashboard.jpg)

## Published paper

Each of three models attempted the same nine repository tasks three times. Across those 81 attempts, the 95% confidence intervals for success rates overlapped, while Ergo took the longest on average and cost about three times as much per solved task as either GPT or Claude.

Read [Three Coding Agents, 81 Attempts: What I Learned](https://docs.google.com/document/d/132fpcBbNWp_2VzcpQaurhIdUcazsj1M1NN_BYFJOavg/edit?usp=sharing) or explore the [per-task results](RESULTS.md).

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Demo mode works without API keys and produces clearly labeled illustrative results.

## Live evaluations

Copy `.env.example` to `.env.local` and configure any providers you want to test:

```bash
cp .env.example .env.local
```

### Amazon Ergo 1.0 via Bedrock

Set `AWS_BEARER_TOKEN_BEDROCK` to a Bedrock API key, or use standard AWS SDK credentials (`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`, an AWS profile, or an IAM role). Set `AWS_REGION`; `us-west-2` is a good default for Ergo's Global inference profile.

The default model is `global.amazon.ergo-1.0`. You can also use `us.amazon.ergo-1.0` for US-only routing by setting `ERGO_MODEL_ID`.

Ergo requires an output limit of at least 8,192 tokens because it always reasons. The Bedrock adapter enforces that minimum.

### OpenAI

Set `OPENAI_API_KEY`. Override the model with `OPENAI_MODEL` if needed.

### Anthropic

Set `ANTHROPIC_API_KEY`. Override the model with `ANTHROPIC_MODEL` if needed.

Restart `npm run dev` after changing `.env.local`. Credentials are only used by server-side route handlers and are never sent to the browser.

## What is evaluated

The starter suite contains deterministic coding, reasoning, extraction, instruction-following, and long-context retrieval tasks. Scoring uses:

- Exact matching for answers with a single correct result
- Structural JSON equality for extraction tasks
- Transparent regex checks for code requirements
- Word-count and required-term checks for constrained summarization

This avoids LLM-as-judge variability, but also means the starter suite is **not** a comprehensive or statistically significant benchmark. Add your own representative tasks before drawing conclusions.

## Metrics

- **Quality:** average deterministic rubric score (0–100)
- **Pass rate:** tasks passing every rubric check
- **Latency:** wall-clock provider request time
- **Tokens:** provider-reported input and output tokens
- **Cost:** estimated from the prices in `src/lib/models.ts`

Prices are editable and can also be overridden with `OPENAI_INPUT_PRICE`, `OPENAI_OUTPUT_PRICE`, `ANTHROPIC_INPUT_PRICE`, and `ANTHROPIC_OUTPUT_PRICE` (USD per million tokens). Cached-token discounts, taxes, batch pricing, and other provider-specific charges are not modeled.

Latency is measured on the machine running this app and includes network and provider variability. Run each suite multiple times before comparing models.

## Storage

Runs are saved to `data/runs.json`. This file is ignored by Git. Deleting a run from the UI removes it from the local history.

## Project structure

```text
src/
  app/api/          Model, task, and run endpoints
  components/       Dashboard, charts, configuration, and result inspector
  lib/
    models.ts       Model IDs and pricing
    tasks.ts        Evaluation task definitions
    scoring.ts      Deterministic rubric implementation
    providers.ts    Bedrock, OpenAI, and Anthropic adapters
    demo.ts         Illustrative data generator
    store.ts        Local JSON persistence
```

## Adding a task

Add an `EvalTask` to `src/lib/tasks.ts`. Keep prompts self-contained and choose a deterministic grader (`exact`, `json`, `checks`, or `word-count`). The task will automatically appear in the run configuration UI.

## Production build

```bash
npm run build
npm start
```

For a multi-user deployment, replace the local JSON store with a database and add authentication before exposing provider credentials to a shared environment.

## Agent benchmark suite

The agent benchmark at `/agent` evaluates repository-level coding rather than one-shot answers. Each attempt gets a fresh copy of a task workspace and can use four tools: list files, read a file, write a file, and run a shell command. Model-generated commands run in a disposable Docker container with networking disabled, a 1 CPU / 1 GB limit, and no access to host files. If Docker is unavailable, agent execution is disabled rather than falling back to the host.

### Suite

The current suite contains 9 deterministic Node.js tasks:

| Task | Difficulty | Focus |
|---|---|---|
| `retry-abort` | Medium | Async retries, cancellation, callback failure semantics |
| `lru-cache` | Medium | TTL expiration, recency, capacity edge cases |
| `debounce` | Medium | Leading/trailing calls, maxWait, flush, cancel |
| `csv-parser` | Medium | Quoting, multiline fields, CRLF, object serialization |
| `event-emitter` | Medium | Listener mutation, async emit, waitFor cancellation |
| `json-patch` | Hard | JSON Pointer, array operations, copy/move, deep merge |
| `expression-parser` | Hard | Tokenization, Pratt parsing, safe evaluation |
| `semver-range` | Hard | Version parsing, range expansion, prerelease rules |
| `token-bucket` | Hard | Fair async scheduling, cancellation, refunds |

Every task includes a buggy starting implementation, public tests, hidden tests, and a reference solution. The **Calibrate suite** button verifies that:

1. The reference solution passes all public and hidden tests.
2. The buggy baseline fails at least one test.

That two-sided check catches tasks that are either broken or too easy.

### Scoring and statistics

- A task is solved only when all public and hidden tests pass.
- Hidden tests are copied into the workspace only after the agent stops.
- Public tests are restored before grading so edits to tests cannot inflate scores.
- Missing test files, zero discovered tests, or nonzero test failures fail closed.
- The dashboard reports success rate, Wilson 95% confidence interval, cost per successful attempt, latency, latency standard deviation, and per-task reliability.
- Provider connection failures and harness failures are classified separately and excluded from consolidated baselines.

### Repetitions

Use the repeat control in run history to add two more attempts per model/task to an existing run. Consolidate the source runs into a single baseline to avoid double-counting attempts in dashboard aggregates. Source runs are archived rather than deleted, preserving the raw data.

Current baseline: **Baseline · 9-task agent suite · 3 repetitions** (`consolidated-mxdh5nxj-1d94b004`) — 81 valid attempts, 27 per model.

### Adding an agent task

Create `evals/tasks/<task-id>/` with:

```text
task.json
workspace/          # starting repository, including public tests
  package.json
  src/
  test/
hidden/            # hidden tests, injected only at grading time
solution/           # reference implementation, used only for calibration
```

Then run **Calibrate suite**. A task is ready only when its reference passes and its buggy baseline fails.


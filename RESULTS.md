# Agent Benchmark Results

## Overview

**Run:** Baseline · 9-task agent suite · 3 repetitions  
**Run ID:** `consolidated-mxdh5nxj-1d94b004`  
**Attempts:** 81 total (27 per model; 9 tasks × 3 repetitions)  
**Harness:** Docker-isolated file and shell tools, hidden tests injected only after completion

We compared Amazon Ergo 1.0, OpenAI GPT-6.2 Sol, and Anthropic Claude Sonnet 5.5 on deterministic repository-level coding tasks. Each model received the same starting repository, tools, step limit, wall-clock limit, and tests.

| Model | Solved | Success rate | Wilson 95% CI | Cost / success | Avg. latency | Total cost |
|---|---:|---:|---:|---:|---:|---:|
| **Claude Sonnet 5.5** | 18/27 | **66.7%** | 47.8–81.4% | $0.102 | **26.9s** | $1.84 |
| **GPT-6.2 Sol** | 17/27 | 63.0% | 44.2–78.5% | **$0.087** | 59.8s | **$1.48** |
| **Ergo 1.0** | 15/27 | 55.6% | 37.3–72.4% | $0.293 | 183.2s | $4.39 |

Total measured inference spend: **$7.71**.

## Reliability by task

| Task | Focus | Ergo | GPT-6.2 Sol | Claude Sonnet 5.5 |
|---|---|---:|---:|---:|
| retry-abort | Async cancellation | 3/3 | 3/3 | 3/3 |
| lru-cache | TTL and recency | 3/3 | 3/3 | 3/3 |
| debounce | Timing and lifecycle | 3/3 | 3/3 | 3/3 |
| csv-parser | Parsing and serialization | 3/3 | 3/3 | 3/3 |
| semver-range | Version/range logic | 3/3 | 3/3 | 3/3 |
| token-bucket | Fair async scheduling | 0/3 | 2/3 | **3/3** |
| event-emitter | Listener semantics | 0/3 | 0/3 | 0/3 |
| json-patch | JSON Pointer and deep merge | 0/3 | 0/3 | 0/3 |
| expression-parser | Tokenizer, parser, evaluator | 0/3 | 0/3 | 0/3 |

## Interpretation

- **Claude Sonnet 5.5** had the highest success rate and lowest average latency. It was the only model to solve the async token-bucket task in all three attempts.
- **GPT-6.2 Sol** had the lowest total spend and nearly matched Claude’s success rate, at a slightly lower cost per success but higher latency.
- **Ergo 1.0** solved the same easy/medium tasks consistently, but failed token-bucket, event-emitter, json-patch, and expression-parser in all three attempts. Its higher output-token usage increased latency and cost in this harness.
- **event-emitter, json-patch, and expression-parser were 0/3 for every model.** They are useful hard cases but should be reviewed for ambiguity before being treated as definitive model comparisons.

## Configuration

- Ergo model: `global.amazon.ergo-1.0`
- GPT model: `gpt-6.2-sol`
- Claude model: `claude-sonnet-5-5`
- Ergo reasoning effort: `low`
- Max output tokens per turn: `32,768`
- Agent concurrency: 2
- Test command per task: `node --test --test-timeout=15000 --test-reporter=tap test/*.test.js hidden-tests/*.test.js`

## Methodology

Each task has a buggy starting implementation, public tests, hidden tests, and a reference solution. Before live evaluation, every task was calibrated: the reference implementation passed all tests and the buggy baseline failed at least one. Hidden tests are staged only after the agent stops, and public tests are restored before grading.

Commands run in a disposable Docker container with networking disabled, 1 CPU, 1 GB memory, and a 256-process limit. File tools are path-confined to the attempt workspace. A task counts as solved only when all public and hidden tests pass; missing tests, zero discovered tests, or any failure fail closed.

Provider connection failures and harness errors are excluded from consolidated results. The two repetition batches (54 attempts) completed without harness errors.

## Cost model

Costs are estimates from list prices and provider-reported token usage:

- Ergo: $1 / million input tokens, $3 / million output tokens
- GPT-6.2 Sol: $2 / million input tokens, $10 / million output tokens
- Claude Sonnet 5.5: $2 / million input tokens, $10 / million output tokens

Cached-token discounts, taxes, batch pricing, and other provider-specific charges are not modeled. Latency is measured wall-clock from the host running the app and includes provider/network variability.

## Reproducibility caveats

- Three attempts per model per task is a useful baseline but still a small sample; Wilson confidence intervals overlap.
- The suite consists of small, deterministic Node.js repositories, not large production codebases.
- The three tasks that no model solved may reflect task difficulty, ambiguity, or test strictness. Review them before drawing strong conclusions.
- Raw attempts, prompts, traces, and test outputs are preserved locally in `data/agent-runs.json`; that file and per-attempt workspaces are intentionally excluded from Git because they can be large and may contain model-generated content.

The canonical machine-readable summary is in [`results/benchmark-summary.json`](results/benchmark-summary.json).

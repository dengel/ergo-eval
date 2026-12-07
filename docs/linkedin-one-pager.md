# Ergo 1.0 vs GPT-6.2 Sol vs Claude Sonnet 5.5: What 81 Coding-Agent Attempts Revealed

I built a local evaluation harness to compare Amazon Ergo 1.0, OpenAI GPT-6.2 Sol, and Anthropic Claude Sonnet 5.5 on repository-level coding tasks—not one-shot prompts.

Each model worked in an isolated Docker workspace with the same file and shell tools, task instructions, time budget, and token budget. Hidden tests were injected only after the model finished. I ran 9 tasks × 3 models × 3 repetitions = **81 attempts**.

## Results

| Model | Solved | Success rate | Cost / success | Avg. latency |
|---|---:|---:|---:|---:|
| **Claude Sonnet 5.5** | 18/27 | **66.7%** | $0.102 | **26.9s** |
| **GPT-6.2 Sol** | 17/27 | 63.0% | **$0.087** | 59.8s |
| **Ergo 1.0** | 15/27 | 55.6% | $0.293 | 183.2s |

### What separated the models

All three models solved retry handling, LRU caching, debounce, CSV parsing, and semantic-version ranges in every attempt.

The differences showed up on harder stateful and parsing work:

- **Token bucket / async scheduling:** Claude 3/3, GPT 2/3, Ergo 0/3.
- **Event emitter:** 0/3 for all three.
- **JSON Patch / deep merge:** 0/3 for all three.
- **Expression parser / evaluator:** 0/3 for all three.

## My takeaways

1. **Basic coding is table stakes.** Frontier models are increasingly hard to separate with short, deterministic tasks.
2. **Agent efficiency matters.** Ergo’s higher output-token usage increased latency and cost in this harness; a fair comparison has to measure success, time, and spend together.
3. **Reliability beats a single demo.** Three repetitions exposed consistent task-level patterns that one run would have missed.
4. **Hard tasks need scrutiny.** A universal 0/3 may indicate genuine difficulty—or ambiguity in the task. The harness makes that inspectable through raw traces and test output.

This is a small, deterministic Node.js benchmark rather than a comprehensive production-code evaluation. The sample size is modest, so overlapping confidence intervals matter more than small rank differences.

I’ve open-sourced the harness, task fixtures, and results. The dashboard includes tool traces, hidden-test output, token/latency/cost metrics, calibration tooling, and per-task reliability.

**Repository:** https://github.com/dengel/ergo-eval  
**Detailed results:** `RESULTS.md` and `results/benchmark-summary.json`

#AI #LLM #CodingAgents #Benchmarking #Ergo #GPT #Claude #SoftwareEngineering

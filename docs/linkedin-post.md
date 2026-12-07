What happens when you stop comparing models on prompts and start comparing them on real coding-agent work?

I built a Docker-isolated benchmark and ran Amazon Ergo 1.0, GPT-6.2 Sol, and Claude Sonnet 5.5 through 9 repository tasks, 3 repetitions each—81 attempts total. Every model had the same tools, budgets, and hidden tests.

The results:

• Claude Sonnet 5.5: 66.7% solved, 26.9s average latency
• GPT-6.2 Sol: 63.0% solved, lowest total spend
• Ergo 1.0: 55.6% solved, with higher latency and cost in this harness

The most interesting finding wasn’t the leaderboard. It was that all three models struggled on the same hard stateful/parsing tasks, while routine utilities were solved consistently by everyone.

Reliability, cost per success, and traces mattered more than a single impressive demo.

I’ve published the harness, task calibration, and full results here:
https://github.com/dengel/ergo-eval

If you evaluate coding agents, I’d love to hear which workloads you use to separate them.

#AI #LLM #CodingAgents #Benchmarking #SoftwareEngineering

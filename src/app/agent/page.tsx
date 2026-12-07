import { AgentDashboard } from "@/components/agent-dashboard";
import { getAgentTasks } from "@/lib/agent/tasks";
import { getAgentRuns } from "@/lib/agent/store";
import { dockerAvailable } from "@/lib/agent/workspace";
import { getPublicModels } from "@/lib/models";

export const dynamic = "force-dynamic";

export default async function AgentPage() {
  const [tasks, runs, models, hasDocker] = await Promise.all([
    getAgentTasks(),
    getAgentRuns(),
    Promise.resolve(getPublicModels()),
    dockerAvailable(),
  ]);
  return (
    <AgentDashboard
      initialTasks={tasks.map(({ prompt: _prompt, testCommand: _testCommand, ...task }) => task)}
      initialRuns={runs}
      models={models}
      dockerAvailable={hasDocker}
    />
  );
}

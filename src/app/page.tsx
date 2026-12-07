import { Dashboard } from "@/components/dashboard";
import { getPublicModels } from "@/lib/models";
import { getRuns } from "@/lib/store";
import { getTaskSummaries } from "@/lib/tasks";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [runs, models, tasks] = await Promise.all([
    getRuns(),
    Promise.resolve(getPublicModels()),
    Promise.resolve(getTaskSummaries()),
  ]);
  return <Dashboard initialRuns={runs} models={models} tasks={tasks} />;
}
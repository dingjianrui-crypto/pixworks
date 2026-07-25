import { PrototypeTasks } from "@/components/tasks/prototype-tasks";
import { requireCurrentUser } from "@/lib/auth/session";

export default async function TasksPage() {
  await requireCurrentUser("/tasks");

  return <PrototypeTasks />;
}

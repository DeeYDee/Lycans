import { requireUser } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai/client";
import { ACTIONS } from "@/lib/workflows/actions";
import { AiOffNotice, PageHeader } from "@/components/ui";
import { NewWorkflowForm } from "@/components/WorkflowForms";

export const metadata = { title: "New workflow" };

export default async function NewWorkflowPage() {
  await requireUser(["agent", "admin"]);
  return (
    <main className="page" style={{ maxWidth: 960 }}>
      <PageHeader title="New workflow" subtitle="Plain English in, inspectable steps and TypeScript out." />
      {!aiEnabled() && <AiOffNotice />}
      <NewWorkflowForm aiOn={aiEnabled()} />
      <section className="card">
        <div className="card-header">
          <h3>Actions the builder can use</h3>
          <span className="xs faint">Anything else becomes a note for a human</span>
        </div>
        <div className="grid-3">
          {ACTIONS.map((a) => (
            <div key={a.name} className="stack" style={{ gap: 2 }}>
              <span className="small">{a.label}</span>
              <span className="xs faint">{a.description}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

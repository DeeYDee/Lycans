// The catalogue of deterministic actions a workflow step may use.
// The Workflow Builder agent can only compile to these actions, and the
// runtime refuses anything else. This is the "write only through published
// workflows" guardrail from the PRD.

export type ActionSpec = {
  name: string;
  label: string;
  description: string;
  params: { name: string; description: string; required: boolean }[];
  writes: boolean;
};

export const ACTIONS: ActionSpec[] = [
  {
    name: "create_ticket",
    label: "Create ticket",
    description: "Create a ticket for the requester. Becomes the run's working ticket if none exists.",
    params: [
      { name: "type", description: "incident | request | problem | change", required: true },
      { name: "title", description: "Ticket title", required: true },
      { name: "priority", description: "p1 | p2 | p3 | p4", required: false },
      { name: "assignment_group", description: "Group that should work the ticket", required: false },
    ],
    writes: true,
  },
  {
    name: "add_comment",
    label: "Add comment",
    description: "Add a comment to the working ticket.",
    params: [
      { name: "text", description: "Comment text", required: true },
      { name: "internal", description: "true for an internal note", required: false },
    ],
    writes: true,
  },
  {
    name: "assign_group",
    label: "Assign to group",
    description: "Route the working ticket to an assignment group.",
    params: [{ name: "group", description: "Assignment group name", required: true }],
    writes: true,
  },
  {
    name: "set_priority",
    label: "Set priority",
    description: "Change the working ticket's priority.",
    params: [{ name: "priority", description: "p1 | p2 | p3 | p4", required: true }],
    writes: true,
  },
  {
    name: "set_status",
    label: "Set status",
    description: "Change the working ticket's status.",
    params: [{ name: "status", description: "e.g. in_progress, resolved", required: true }],
    writes: true,
  },
  {
    name: "request_approval",
    label: "Request approval",
    description: "Pause the request until someone with the approver role approves it.",
    params: [{ name: "approver_role", description: "agent | admin", required: true }],
    writes: true,
  },
  {
    name: "grant_app_access",
    label: "Grant app access",
    description: "Record access to an application for the requester in the Context Graph.",
    params: [{ name: "app", description: "Application name", required: true }],
    writes: true,
  },
  {
    name: "revoke_app_access",
    label: "Revoke app access",
    description: "Remove the requester's access to an application in the Context Graph.",
    params: [{ name: "app", description: "Application name", required: true }],
    writes: true,
  },
  {
    name: "notify_requester",
    label: "Notify requester",
    description: "Send the requester a message on the working ticket.",
    params: [{ name: "message", description: "Message text", required: true }],
    writes: true,
  },
];

export const ACTION_NAMES = ACTIONS.map((a) => a.name);

export function actionSpec(name: string): ActionSpec | undefined {
  return ACTIONS.find((a) => a.name === name);
}

export function actionCatalogText(): string {
  return ACTIONS.map(
    (a) =>
      `- ${a.name}: ${a.description} Params: ${a.params
        .map((p) => `${p.name}${p.required ? "" : "?"} (${p.description})`)
        .join(", ")}`,
  ).join("\n");
}

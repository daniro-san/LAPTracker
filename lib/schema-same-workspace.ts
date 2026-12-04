// Composite workspace foreign keys (issue 496, D71): a child row's (workspace_id, parent) must name a parent
// row of the same workspace, so the database itself refuses a child that carries another workspace's id.
// Each parent has a unique (workspace_id, id) for these keys to point at.
import { foreignKey, type AnyPgColumn } from "drizzle-orm/pg-core";

/**
 * (workspaceId, column) → parent(workspace_id, id). A null `column` is not checked (MATCH SIMPLE).
 * "set null" clears only `column`: the migrations write `ON DELETE SET NULL ("column")`, which drizzle-kit
 * cannot express, so that workspace_id (not null) is never cleared with it. lib/schema-same-workspace.test.ts
 * checks the database for it.
 */
export function sameWorkspace(
  name: string,
  workspaceId: AnyPgColumn,
  column: AnyPgColumn,
  parent: { workspaceId: AnyPgColumn; id: AnyPgColumn },
  onDelete: "cascade" | "set null",
) {
  return foreignKey({
    name,
    columns: [workspaceId, column],
    foreignColumns: [parent.workspaceId, parent.id],
  }).onDelete(onDelete);
}

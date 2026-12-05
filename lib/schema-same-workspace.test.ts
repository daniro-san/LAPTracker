// Issue 496: the database itself refuses a child row whose parent belongs to another workspace. Read from the
// migrated database's catalogue, so a key added later with one column, or a SET NULL that would clear
// workspace_id, fails here.
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { seedEverything, seedRoster, seedWorkspace } from "./workspace-data.test-helpers";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
});

interface Key {
  name: string;
  child: string;
  parent: string;
  columns: string[];
  onDelete: string;
  setNull: string[] | null;
}

/** Every foreign key from a table with a workspace_id to another table with one, except workspaces. */
async function workspaceKeys(): Promise<Key[]> {
  const result = await db.execute(sql`
    select c.conname as name, c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent,
      array(select a.attname::text from unnest(c.conkey) with ordinality k(n, i)
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n order by k.i) as columns,
      c.confdeltype::text as "onDelete",
      array(select a.attname::text from unnest(c.confdelsetcols) k(n)
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n) as "setNull"
    from pg_constraint c
    where c.contype = 'f' and c.confrelid <> 'workspaces'::regclass
      and exists (select 1 from pg_attribute where attrelid = c.conrelid and attname = 'workspace_id')
      and exists (select 1 from pg_attribute where attrelid = c.confrelid and attname = 'workspace_id')
    order by 1`);
  return result.rows as unknown as Key[];
}

const PARENTS = [
  "workspace_users",
  "notices",
  "calendar_entries",
  "notice_reviews",
  "screenshot_drafts",
];

describe("composite workspace foreign keys (issue 496)", () => {
  it("leads every key between two workspace tables with workspace_id, and SET NULL clears only the parent column", async () => {
    const keys = await workspaceKeys();
    // feedback_pictures → feedback keeps one column: a send's workspace_id can be null (a public page).
    const own = keys.filter((k) => k.parent !== "feedback");
    expect(own.length).toBe(68);
    for (const k of own) {
      expect(k.columns, k.name).toHaveLength(2);
      expect(k.columns[0], k.name).toBe("workspace_id");
      expect(PARENTS, k.name).toContain(k.parent);
      if (k.onDelete === "n") expect(k.setNull, k.name).toEqual([k.columns[1]]);
    }
  });

  it.each(PARENTS)("refuses a child row that names another workspace's %s", async (parent) => {
    const alpha = await seedWorkspace(db, "alpha", 900001);
    const bravo = await seedWorkspace(db, "bravo", 900002);
    await seedRoster(db, alpha.unionId);
    await seedEverything(db, alpha);
    await seedEverything(db, bravo);
    const keys = (await workspaceKeys()).filter((k) => k.parent === parent);
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys) {
      const child = sql.identifier(k.child);
      const column = sql.identifier(k.columns.at(-1) ?? "");
      const other = sql`(select id from ${sql.identifier(parent)} where workspace_id = ${bravo.workspaceId} limit 1)`;
      // Bravo's own child rows go first, so a unique key on the column cannot answer before the foreign key;
      // not for a key to its own table (workspace_users.player_link_by), whose bravo rows are the parents.
      if (k.child !== parent)
        await db.execute(sql`delete from ${child} where workspace_id = ${bravo.workspaceId}`);
      const one = sql`(select ctid from ${child} where workspace_id = ${alpha.workspaceId} limit 1)`;
      const point = db.execute(sql`update ${child} set ${column} = ${other} where ctid = ${one}`);
      // An alpha row must exist for the check to run: an update of no rows would pass.
      await expect(point, k.name).rejects.toMatchObject({ code: "23503" });
    }
  });
});

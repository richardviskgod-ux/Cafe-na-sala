import { pgTable, varchar } from "drizzle-orm/pg-core";
import { usersTable } from "./auth";

// Provider subjects can change while the canonical business account ID stays.
export const authIdentitiesTable = pgTable("auth_identities", {
  subjectId: varchar("subject_id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => usersTable.id),
});

import { pgTable, serial, varchar, boolean, timestamp } from "drizzle-orm/pg-core";

export const EMPLOYEE_ROLES = ["dono", "gerente", "vendedor", "caixa", "estoque", "entregador"] as const;
export type EmployeeRole = typeof EMPLOYEE_ROLES[number];

export const employeesTable = pgTable("employees", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 30 }),
  role: varchar("role", { length: 30 }).notNull().default("vendedor"),
  pin: varchar("pin", { length: 10 }),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Employee = typeof employeesTable.$inferSelect;

import { pgTable, serial, varchar, text, timestamp, jsonb } from "drizzle-orm/pg-core";

export const settingsTable = pgTable("settings", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull().unique(),
  businessProfile: varchar("business_profile", { length: 30 }).notNull().default("geral"),
  assistantConfig: jsonb("assistant_config"),
  storeName: varchar("store_name", { length: 255 }),
  cnpj: varchar("cnpj", { length: 20 }),
  address: text("address"),
  phone: varchar("phone", { length: 30 }),
  whatsapp: varchar("whatsapp", { length: 30 }),
  email: varchar("email", { length: 255 }),
  openTime: varchar("open_time", { length: 10 }),
  closeTime: varchar("close_time", { length: 10 }),
  workDays: varchar("work_days", { length: 100 }),
  currency: varchar("currency", { length: 10 }).default("BRL"),
  timezone: varchar("timezone", { length: 50 }).default("America/Sao_Paulo"),
  logoUrl: text("logo_url"),
  welcomeMessage: text("welcome_message"),
  pixKey: varchar("pix_key", { length: 255 }),
  efiClientId: varchar("efi_client_id", { length: 255 }),
  efiClientSecret: varchar("efi_client_secret", { length: 255 }),
  efiCertificateBase64: text("efi_certificate_base64"),
  efiSandbox: text("efi_sandbox").default("true"),
  cardProvider: varchar("card_provider", { length: 30 }).default("manual"),
  mercadopagoAccessToken: varchar("mercadopago_access_token", { length: 255 }),
  mercadopagoDeviceId: varchar("mercadopago_device_id", { length: 255 }),
  ownerPin: varchar("owner_pin", { length: 255 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type Settings = typeof settingsTable.$inferSelect;

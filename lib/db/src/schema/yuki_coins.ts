import { pgTable, serial, text, integer, numeric, boolean, timestamp, jsonb, uniqueIndex, index } from "drizzle-orm/pg-core";

export interface YukiCoinPackage {
  id: string;
  name: string;
  coins: number;
  price: number;
  bonusCoins?: number;
}

export const DEFAULT_YUKI_COIN_PACKAGES: YukiCoinPackage[] = [
  { id: "starter", name: "Pacote Inicial", coins: 100, price: 10, bonusCoins: 0 },
  { id: "plus", name: "Pacote Plus", coins: 500, price: 45, bonusCoins: 50 },
  { id: "vip", name: "Pacote VIP", coins: 1200, price: 99, bonusCoins: 200 },
];

export const yukiCoinSettingsTable = pgTable("yuki_coin_settings", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  coinsPerReal: numeric("coins_per_real", { precision: 8, scale: 2 }).notNull().default("1.00"),
  minSaleValue: numeric("min_sale_value", { precision: 10, scale: 2 }).notNull().default("10.00"),
  packages: jsonb("packages").$type<YukiCoinPackage[]>().notNull().default(DEFAULT_YUKI_COIN_PACKAGES),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("yuki_coin_settings_user_unique").on(t.userId),
]);

export const yukiCoinWalletsTable = pgTable("yuki_coin_wallets", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  clientId: integer("client_id").notNull(),
  balance: integer("balance").notNull().default(0),
  totalEarned: integer("total_earned").notNull().default(0),
  totalSpent: integer("total_spent").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("yuki_coin_wallet_user_client_unique").on(t.userId, t.clientId),
]);

export const yukiCoinTransactionsTable = pgTable("yuki_coin_transactions", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  clientId: integer("client_id").notNull(),
  type: text("type").notNull(), // "cashback" | "purchase" | "redeem" | "bonus" | "adjustment" | "reversal"
  amount: integer("amount").notNull(), // positive = credit, negative = debit
  balanceAfter: integer("balance_after").notNull(),
  description: text("description").notNull(),
  saleId: integer("sale_id"),
  storeItemId: integer("store_item_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("yuki_coin_tx_user_client_idx").on(t.userId, t.clientId),
  index("yuki_coin_tx_user_sale_idx").on(t.userId, t.saleId),
]);

export const yukiCoinStoreItemsTable = pgTable("yuki_coin_store_items", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  coinCost: integer("coin_cost").notNull(),
  productId: integer("product_id"),
  imageUrl: text("image_url"),
  stockLimit: integer("stock_limit"),
  redeemedCount: integer("redeemed_count").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("yuki_coin_store_user_idx").on(t.userId),
]);

// ── Carteira pessoal de Yuki Coin do usuário do sistema (barra superior, missões e resgates na loja) ──
export const yukiCoinUserWalletsTable = pgTable("yuki_coin_user_wallets", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  balance: integer("balance").notNull().default(0),
  totalEarned: integer("total_earned").notNull().default(0),
  totalSpent: integer("total_spent").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("yuki_coin_user_wallet_user_unique").on(t.userId),
]);

export const yukiCoinUserMissionsTable = pgTable("yuki_coin_user_missions", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  missionKey: text("mission_key").notNull(),
  rewardCoins: integer("reward_coins").notNull(),
  claimedAt: timestamp("claimed_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("yuki_coin_user_mission_unique").on(t.userId, t.missionKey),
]);

export const yukiCoinUserTransactionsTable = pgTable("yuki_coin_user_transactions", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  type: text("type").notNull(), // "mission" | "redeem" | "bonus" | "adjustment"
  amount: integer("amount").notNull(),
  balanceAfter: integer("balance_after").notNull(),
  description: text("description").notNull(),
  storeItemId: integer("store_item_id"),
  missionKey: text("mission_key"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("yuki_coin_user_tx_user_idx").on(t.userId),
]);

export type YukiCoinSettings = typeof yukiCoinSettingsTable.$inferSelect;
export type YukiCoinWallet = typeof yukiCoinWalletsTable.$inferSelect;
export type YukiCoinTransaction = typeof yukiCoinTransactionsTable.$inferSelect;
export type YukiCoinStoreItem = typeof yukiCoinStoreItemsTable.$inferSelect;
export type YukiCoinUserWallet = typeof yukiCoinUserWalletsTable.$inferSelect;
export type YukiCoinUserMission = typeof yukiCoinUserMissionsTable.$inferSelect;
export type YukiCoinUserTransaction = typeof yukiCoinUserTransactionsTable.$inferSelect;

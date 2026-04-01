import { defineRelations, sql } from "drizzle-orm";
import { sqliteTable, text, integer, real, index, uniqueIndex } from "drizzle-orm/sqlite-core";

// ============================================
// 每日預算追蹤器 - Drizzle + Cloudflare D1 Schema
// ============================================

// 用戶表 - 支持匿名用戶（設備ID）和可選的帳號系統
export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(), // UUID v4
    deviceId: text("device_id"), // 設備唯一標識
    email: text("email").unique(), // 可選：電子郵件
    emailVerified: integer("email_verified", { mode: "boolean" }).default(false).notNull(),
    nickname: text("nickname"), // 用戶暱稱
    avatar: text("avatar"), // 頭像URL
    timezone: text("timezone").default("Asia/Taipei"), // 時區
    currency: text("currency").default("TWD"), // 貨幣代碼
    language: text("language").default("zh-TW"), // 語言
    isAnonymous: integer("is_anonymous", { mode: "boolean" }).default(true),
    lastSyncAt: integer("last_sync_at", { mode: "timestamp" }), // 最後同步時間
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    deletedAt: integer("deleted_at", { mode: "timestamp" }), // 軟刪除
  },
  (table) => [
    uniqueIndex("users_device_id_idx").on(table.deviceId),
    uniqueIndex("users_email_idx").on(table.email),
  ],
);

// 月度預算設定表
export const monthlyBudgets = sqliteTable(
  "monthly_budgets",
  {
    id: text("id").primaryKey(), // UUID v4
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    // 預算基本設定
    yearMonth: text("year_month").notNull(), // YYYY-MM 格式
    totalBudget: real("total_budget").notNull().default(30000),
    bufferPercent: real("buffer_percent").notNull().default(10), // 緩衝百分比
    weekendWeight: real("weekend_weight").notNull().default(1.0), // 週末權重

    // 狀態
    isActive: integer("is_active", { mode: "boolean" }).default(true),
    isClosed: integer("is_closed", { mode: "boolean" }).default(false), // 月度是否已結算

    // 統計數據（冗余存儲，避免頻繁計算）
    totalSpent: real("total_spent").default(0),
    fixedExpensesTotal: real("fixed_expenses_total").default(0),
    dailyAverage: real("daily_average").default(0),

    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("budgets_user_month_idx").on(table.userId, table.yearMonth),
    index("budgets_user_id_idx").on(table.userId),
    index("budgets_year_month_idx").on(table.yearMonth),
  ],
);

// 支出分類表 - 支持預設和自定義分類
export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey(), // UUID v4 或預設ID (food, transport等)

    // 分類資訊
    name: text("name").notNull(),
    nameEn: text("name_en"), // 英文名稱
    icon: text("icon").notNull().default("📦"), // Emoji圖標
    color: text("color").notNull().default("#8B5CF6"), // 顏色代碼

    // 分類類型
    type: text("type").notNull().default("expense"), // expense, income, transfer
    isFixed: integer("is_fixed", { mode: "boolean" }).default(false), // 是否為固定支出分類

    // 用戶關聯 (null = 系統預設分類)
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),

    // 排序和狀態
    sortOrder: integer("sort_order").default(0),
    isActive: integer("is_active", { mode: "boolean" }).default(true),
    isDefault: integer("is_default", { mode: "boolean" }).default(false), // 是否為預設分類

    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    index("categories_user_id_idx").on(table.userId),
    index("categories_type_idx").on(table.type),
    index("categories_sort_idx").on(table.sortOrder),
  ],
);

// 月度分類預算表 - 記錄每個月度每個分類的預算
export const categoryBudgets = sqliteTable(
  "category_budgets",
  {
    id: text("id").primaryKey(),
    monthlyBudgetId: text("monthly_budget_id")
      .notNull()
      .references(() => monthlyBudgets.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    budgetAmount: real("budget_amount").notNull().default(0),
    spentAmount: real("spent_amount").default(0), // 已花費金額（冗余）
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("cat_budgets_monthly_category_idx").on(table.monthlyBudgetId, table.categoryId),
    index("cat_budgets_monthly_idx").on(table.monthlyBudgetId),
    index("cat_budgets_category_idx").on(table.categoryId),
  ],
);

// 支出記錄表
export const expenses = sqliteTable(
  "expenses",
  {
    id: text("id").primaryKey(), // UUID v4
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    // 金額和分類
    amount: real("amount").notNull(),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id),

    // 時間資訊
    expenseDate: text("expense_date").notNull(), // YYYY-MM-DD
    expenseTime: text("expense_time"), // HH:MM (可選)

    // 詳細資訊
    merchant: text("merchant"), // 商家名稱
    note: text("note"), // 備註
    location: text("location"), // 位置（可選）

    // 標記
    isFixed: integer("is_fixed", { mode: "boolean" }).default(false), // 固定支出
    isRecurring: integer("is_recurring", { mode: "boolean" }).default(false), // 週期性支出
    recurringId: text("recurring_id"), // 關聯的週期支出ID

    // 收據和圖片
    receiptUrl: text("receipt_url"), // 收據圖片URL

    // 標籤（JSON陣列）
    tags: text("tags"), // JSON: ["tag1", "tag2"]

    // 同步狀態
    syncStatus: text("sync_status").default("synced"), // synced, pending, conflict
    localId: text("local_id"), // 本地ID（離線時生成）

    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    deletedAt: integer("deleted_at", { mode: "timestamp" }), // 軟刪除
  },
  (table) => [
    index("expenses_user_date_idx").on(table.userId, table.expenseDate),
    index("expenses_user_category_idx").on(table.userId, table.categoryId),
    index("expenses_date_idx").on(table.expenseDate),
    index("expenses_sync_status_idx").on(table.syncStatus),
    index("expenses_local_id_idx").on(table.localId),
  ],
);

// 週期性支出設定表
export const recurringExpenses = sqliteTable(
  "recurring_expenses",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    // 週期設定
    name: text("name").notNull(),
    amount: real("amount").notNull(),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id),

    // 週期類型
    frequency: text("frequency").notNull(), // daily, weekly, monthly, yearly
    interval: integer("interval").default(1), // 每N個週期

    // 時間設定
    startDate: text("start_date").notNull(), // YYYY-MM-DD
    endDate: text("end_date"), // 可選的結束日期
    nextOccurrence: text("next_occurrence").notNull(), // 下次發生日期

    // 詳細資訊
    merchant: text("merchant"),
    note: text("note"),
    isFixed: integer("is_fixed", { mode: "boolean" }).default(true),

    // 狀態
    isActive: integer("is_active", { mode: "boolean" }).default(true),
    lastGeneratedAt: text("last_generated_at"), // 上次生成支出的日期

    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    index("recurring_user_idx").on(table.userId),
    index("recurring_next_idx").on(table.nextOccurrence),
    index("recurring_active_idx").on(table.isActive),
  ],
);

// 每日預算快照表 - 用於快速查詢和歷史追蹤
export const dailyBudgetSnapshots = sqliteTable(
  "daily_budget_snapshots",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    // 日期
    snapshotDate: text("snapshot_date").notNull(), // YYYY-MM-DD

    // 當日狀態
    todayAvailable: real("today_available").notNull(),
    todaySpent: real("today_spent").default(0),

    // 月度累計
    monthTotalBudget: real("month_total_budget").notNull(),
    monthUsedAmount: real("month_used_amount").default(0),
    monthFixedExpenses: real("month_fixed_expenses").default(0),
    monthBufferAmount: real("month_buffer_amount").default(0),

    // 剩餘資訊
    remainingDays: integer("remaining_days").notNull(),
    remainingBudget: real("remaining_budget").notNull(),

    // 趨勢分析
    trend: text("trend").default("good"), // good, warning, danger
    projectedOverspend: real("projected_overspend").default(0),
    dailyAverage: real("daily_average").default(0),

    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("snapshots_user_date_idx").on(table.userId, table.snapshotDate),
    index("snapshots_user_idx").on(table.userId),
    index("snapshots_date_idx").on(table.snapshotDate),
  ],
);

// 同步日誌表 - 用於離線同步追蹤
export const syncLogs = sqliteTable(
  "sync_logs",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    // 同步資訊
    deviceId: text("device_id").notNull(),
    syncType: text("sync_type").notNull(), // full, incremental, push, pull
    status: text("status").notNull(), // success, failed, partial

    // 同步詳情
    recordsPushed: integer("records_pushed").default(0),
    recordsPulled: integer("records_pulled").default(0),
    conflictsResolved: integer("conflicts_resolved").default(0),

    // 時間戳
    clientTimestamp: integer("client_timestamp", { mode: "timestamp" }),
    serverTimestamp: integer("server_timestamp", { mode: "timestamp" }).default(
      sql`CURRENT_TIMESTAMP`,
    ),

    // 錯誤資訊
    errorMessage: text("error_message"),

    // 同步令牌（用於增量同步）
    syncToken: text("sync_token"),
  },
  (table) => [
    index("sync_logs_user_idx").on(table.userId),
    index("sync_logs_device_idx").on(table.deviceId),
    index("sync_logs_timestamp_idx").on(table.serverTimestamp),
  ],
);

// 用戶設定表
export const userSettings = sqliteTable(
  "user_settings",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" })
      .unique(),

    // 預算提醒設定
    dailyReminderEnabled: integer("daily_reminder_enabled", { mode: "boolean" }).default(true),
    dailyReminderTime: text("daily_reminder_time").default("09:00"), // HH:MM

    // 預警設定
    warningThreshold: real("warning_threshold").default(80), // 預算使用達80%警告
    dangerThreshold: real("danger_threshold").default(100), // 預算使用達100%危險

    // 通知設定
    pushNotificationsEnabled: integer("push_notifications_enabled", { mode: "boolean" }).default(
      true,
    ),
    emailNotificationsEnabled: integer("email_notifications_enabled", { mode: "boolean" }).default(
      false,
    ),

    // 介面設定
    defaultView: text("default_view").default("dashboard"), // dashboard, calendar, list
    theme: text("theme").default("system"), // light, dark, system

    // 進階功能
    simulatorEnabled: integer("simulator_enabled", { mode: "boolean" }).default(true),
    weekendWeightEnabled: integer("weekend_weight_enabled", { mode: "boolean" }).default(false),

    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [uniqueIndex("settings_user_idx").on(table.userId)],
);

export const domainSchema = {
  users,
  monthlyBudgets,
  categories,
  categoryBudgets,
  expenses,
  recurringExpenses,
  dailyBudgetSnapshots,
  syncLogs,
  userSettings,
} as const;

// ============================================
// Drizzle Relations
// ============================================

export const relations = defineRelations(domainSchema, (r) => ({
  users: {
    monthlyBudgets: r.many.monthlyBudgets(),
    categories: r.many.categories(),
    expenses: r.many.expenses(),
    recurringExpenses: r.many.recurringExpenses(),
    dailyBudgetSnapshots: r.many.dailyBudgetSnapshots(),
    syncLogs: r.many.syncLogs(),
    settings: r.one.userSettings({
      from: r.users.id,
      to: r.userSettings.userId,
    }),
  },
  monthlyBudgets: {
    user: r.one.users({
      from: r.monthlyBudgets.userId,
      to: r.users.id,
    }),
    categoryBudgets: r.many.categoryBudgets(),
  },
  categories: {
    user: r.one.users({
      from: r.categories.userId,
      to: r.users.id,
    }),
    categoryBudgets: r.many.categoryBudgets(),
    expenses: r.many.expenses(),
    recurringExpenses: r.many.recurringExpenses(),
  },
  categoryBudgets: {
    monthlyBudget: r.one.monthlyBudgets({
      from: r.categoryBudgets.monthlyBudgetId,
      to: r.monthlyBudgets.id,
    }),
    category: r.one.categories({
      from: r.categoryBudgets.categoryId,
      to: r.categories.id,
    }),
  },
  expenses: {
    user: r.one.users({
      from: r.expenses.userId,
      to: r.users.id,
    }),
    category: r.one.categories({
      from: r.expenses.categoryId,
      to: r.categories.id,
    }),
  },
  recurringExpenses: {
    user: r.one.users({
      from: r.recurringExpenses.userId,
      to: r.users.id,
    }),
    category: r.one.categories({
      from: r.recurringExpenses.categoryId,
      to: r.categories.id,
    }),
  },
  dailyBudgetSnapshots: {
    user: r.one.users({
      from: r.dailyBudgetSnapshots.userId,
      to: r.users.id,
    }),
  },
  syncLogs: {
    user: r.one.users({
      from: r.syncLogs.userId,
      to: r.users.id,
    }),
  },
  userSettings: {
    user: r.one.users({
      from: r.userSettings.userId,
      to: r.users.id,
    }),
  },
}));

// ============================================
// TypeScript 類型導出
// ============================================

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type MonthlyBudget = typeof monthlyBudgets.$inferSelect;
export type NewMonthlyBudget = typeof monthlyBudgets.$inferInsert;

export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;

export type CategoryBudget = typeof categoryBudgets.$inferSelect;
export type NewCategoryBudget = typeof categoryBudgets.$inferInsert;

export type Expense = typeof expenses.$inferSelect;
export type NewExpense = typeof expenses.$inferInsert;

export type RecurringExpense = typeof recurringExpenses.$inferSelect;
export type NewRecurringExpense = typeof recurringExpenses.$inferInsert;

export type DailyBudgetSnapshot = typeof dailyBudgetSnapshots.$inferSelect;
export type NewDailyBudgetSnapshot = typeof dailyBudgetSnapshots.$inferInsert;

export type SyncLog = typeof syncLogs.$inferSelect;
export type NewSyncLog = typeof syncLogs.$inferInsert;

export type UserSetting = typeof userSettings.$inferSelect;
export type NewUserSetting = typeof userSettings.$inferInsert;

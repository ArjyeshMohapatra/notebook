import { pgTable, uuid, varchar, text, boolean, timestamp, jsonb, customType, AnyPgColumn, integer } from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  username: varchar("username", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  isEmailVerified: boolean("is_email_verified").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userEncryptionKeys = pgTable("user_encryption_keys", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kdfSalt: bytea("kdf_salt").notNull(),
  kdfParameters: jsonb("kdf_parameters").notNull(),
  wrappedMasterKey: bytea("wrapped_master_key").notNull(),
  wrapNonce: bytea("wrap_nonce").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userSessions = pgTable("user_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade"}),
  sessionTokenHash: bytea("session_token_hash").notNull().unique(),
  deviceName: text("device_name"),
  lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  ipAddress: varchar("ip_address", { length: 45 }),
});

export const notebooks = pgTable("notebooks", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  parentId: uuid("parent_id").references((): AnyPgColumn => notebooks.id, {
    onDelete: "restrict",
  }),
  nameCiphertext: bytea("name_ciphertext").notNull(),
  nameNonce: bytea("name_nonce").notNull(),
  descriptionCiphertext: bytea("description_ciphertext"),
  descriptionNonce: bytea("description_nonce"),
  color: varchar("color", { length: 50 }),
  icon: varchar("icon", { length: 100 }),
  isPinned: boolean("is_pinned").notNull().default(false),
  position: integer("position").notNull().default(0),
  encryptionVersion: integer("encryption_version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const notes = pgTable("notes", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  notebookId: uuid("notebook_id").references(() => notebooks.id, {
    onDelete: "restrict",
  }),
  titleCiphertext: bytea("title_ciphertext").notNull(),
  titleNonce: bytea("title_nonce").notNull(),
  isFavorite: boolean("is_favorite").notNull().default(false),
  isPinned: boolean("is_pinned").notNull().default(false),
  isArchived: boolean("is_archived").notNull().default(false),
  position: integer("position").notNull().default(0),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  encryptionVersion: integer("encryption_version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
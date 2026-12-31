import { uniqueIndex, index, int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  membership: mysqlEnum("membership", ["member","worker"]).default("member").notNull(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin", "overseer"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const churches = mysqlTable("churches", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  currency: varchar("currency", { length: 3 }).default("ZAR").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const churchBranches = mysqlTable("church_branches", {
  id: int("id").autoincrement().primaryKey(),
  churchId: int("churchId").notNull(),
  name: varchar("name", { length: 180 }).notNull(),
  code: varchar("code", { length: 32 }).notNull(),
  city: varchar("city", { length: 120 }),
  pastorName: varchar("pastorName", { length: 160 }),
  active: int("active").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const userBranchAccess = mysqlTable("user_branch_access", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  branchId: int("branchId").notNull(),
  accessLevel: mysqlEnum("accessLevel", ["pastor", "manager", "overseer"]).default("manager").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const departments = mysqlTable("departments", {
  id: int("id").autoincrement().primaryKey(),
  branchId: int("branchId").notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  leadName: varchar("leadName", { length: 160 }),
  description: text("description"),
  memberCount: int("memberCount").default(0).notNull(),
  color: varchar("color", { length: 16 }).default("#6958d9").notNull(),
  active: int("active").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const departmentFeatureRequests = mysqlTable("department_feature_requests", {
  id: int("id").autoincrement().primaryKey(),
  departmentId: int("departmentId").notNull().references(() => departments.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 120 }).notNull(),
  description: text("description").notNull(),
  priority: mysqlEnum("priority", ["low", "medium", "high"]).default("medium").notNull(),
  status: mysqlEnum("status", ["submitted", "in_review", "planned", "in_progress", "delivered"]).default("submitted").notNull(),
  teamNotes: text("teamNotes"),
  requestedBy: int("requestedBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const churchMembers = mysqlTable("church_members", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  branchId: int("branchId"),
  phone: varchar("phone", { length: 32 }),
  whatsappOptIn: int("whatsappOptIn").default(1).notNull(),
  emailOptIn: int("emailOptIn").default(1).notNull(),
  status: mysqlEnum("status", ["visitor", "member", "leader", "inactive"]).default("visitor").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const churchProjects = mysqlTable("church_projects", {
  id: int("id").autoincrement().primaryKey(),
  branchId: int("branchId"),
  title: varchar("title", { length: 160 }).notNull(),
  description: text("description"),
  targetAmount: int("targetAmount").notNull(),
  raisedAmount: int("raisedAmount").default(0).notNull(),
  paymentLink: varchar("paymentLink", { length: 500 }),
  leaderId: int("leaderId").notNull(),
  status: mysqlEnum("status", ["draft", "active", "completed", "archived"]).default("active").notNull(),
  deadline: timestamp("deadline"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const projectContributions = mysqlTable("project_contributions", {
  id: int("id").autoincrement().primaryKey(),
  branchId: int("branchId"),
  projectId: int("projectId").notNull(),
  memberId: int("memberId"),
  contributorName: varchar("contributorName", { length: 160 }),
  amount: int("amount").notNull(),
  reference: varchar("reference", { length: 120 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const attendanceDeclarations = mysqlTable("attendance_declarations", {
  id: int("id").autoincrement().primaryKey(),
  branchId: int("branchId"),
  memberId: int("memberId").notNull(),
  serviceDate: timestamp("serviceDate").notNull(),
  response: mysqlEnum("response", ["attending", "online", "not_attending", "undecided"]).default("undecided").notNull(),
  source: mysqlEnum("source", ["app", "email", "whatsapp", "leader"]).default("app").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const communicationCampaigns = mysqlTable("communication_campaigns", {
  id: int("id").autoincrement().primaryKey(),
  branchId: int("branchId"),
  title: varchar("title", { length: 160 }).notNull(),
  body: text("body").notNull(),
  channel: mysqlEnum("channel", ["email", "whatsapp", "both"]).default("both").notNull(),
  audience: varchar("audience", { length: 120 }).default("active_members").notNull(),
  paymentLink: varchar("paymentLink", { length: 500 }),
  scheduledFor: timestamp("scheduledFor"),
  sentAt: timestamp("sentAt"),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const memberNotifications = mysqlTable("member_notifications", {
  id: int("id").autoincrement().primaryKey(),
  branchId: int("branchId"),
  memberId: int("memberId").notNull(),
  title: varchar("title", { length: 160 }).notNull(),
  body: text("body").notNull(),
  type: mysqlEnum("type", ["message", "event", "giving", "care", "system"]).default("message").notNull(),
  readAt: timestamp("readAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const prayerRequests = mysqlTable("prayer_requests", {
  id: int("id").autoincrement().primaryKey(),
  branchId: int("branchId"),
  memberId: int("memberId").notNull(),
  title: varchar("title", { length: 160 }).notNull(),
  request: text("request").notNull(),
  isPrivate: int("isPrivate").default(1).notNull(),
  isAnonymous: int("isAnonymous").default(0).notNull(),
  status: mysqlEnum("status", ["new", "praying", "answered", "archived"]).default("new").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const prayerReplies = mysqlTable("prayer_replies", {
  id: int("id").autoincrement().primaryKey(),
  prayerRequestId: int("prayerRequestId").notNull(),
  leaderId: int("leaderId").notNull(),
  leaderName: varchar("leaderName", { length: 160 }),
  message: text("message").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const testimonies = mysqlTable("testimonies", {
  id: int("id").autoincrement().primaryKey(),
  branchId: int("branchId"),
  memberId: int("memberId").notNull(),
  title: varchar("title", { length: 160 }).notNull(),
  story: text("story").notNull(),
  permissionToShare: int("permissionToShare").default(0).notNull(),
  status: mysqlEnum("status", ["submitted", "reviewing", "published", "declined"]).default("submitted").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const sermons = mysqlTable("sermons", {
  id: int("id").autoincrement().primaryKey(),
  branchId: int("branchId"),
  title: varchar("title", { length: 180 }).notNull(),
  preacher: varchar("preacher", { length: 160 }).notNull(),
  serviceDate: timestamp("serviceDate").notNull(),
  audioUrl: varchar("audioUrl", { length: 500 }),
  videoUrl: varchar("videoUrl", { length: 500 }),
  transcript: text("transcript"),
  highlights: text("highlights"),
  status: mysqlEnum("status", ["recorded", "transcribing", "ready", "distributed"]).default("recorded").notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Church = typeof churches.$inferSelect;
export type ChurchBranch = typeof churchBranches.$inferSelect;
export type UserBranchAccess = typeof userBranchAccess.$inferSelect;
export type Department = typeof departments.$inferSelect;
export type InsertDepartment = typeof departments.$inferInsert;
export type ChurchProject = typeof churchProjects.$inferSelect;
export type InsertChurchProject = typeof churchProjects.$inferInsert;
export type ProjectContribution = typeof projectContributions.$inferSelect;
export type AttendanceDeclaration = typeof attendanceDeclarations.$inferSelect;
export type MemberNotification = typeof memberNotifications.$inferSelect;
export type PrayerRequest = typeof prayerRequests.$inferSelect;
export type PrayerReply = typeof prayerReplies.$inferSelect;
export type Testimony = typeof testimonies.$inferSelect;
export type Sermon = typeof sermons.$inferSelect;

export const ministryReports = mysqlTable("ministry_reports", {
  status:mysqlEnum("report_status",["draft","submitted"]).default("submitted").notNull(),
  key: varchar("report_key", {length:36}).primaryKey(),
  team: varchar("team",{length:40}).notNull(), day: varchar("report_day",{length:10}).notNull(),
  author: int("author").notNull(), activity: varchar("activity",{length:200}).notNull(),
  details: text("details").notNull(), needs: text("needs").notNull(), next: text("next_action").notNull(),
  received: int("received_cents").notNull(), spent: int("spent_cents").notNull(),
}, table => [index("idx_ministry_reports_month").on(table.day, table.team)]);

export const ministryAccess=mysqlTable("ministry_access",{
  id:varchar("id",{length:36}).primaryKey(),scope:varchar("scope",{length:40}).notNull(),
  email:varchar("email",{length:254}).notNull(),role:varchar("role",{length:20}).notNull(),
  openId:varchar("open_id",{length:64}), invitation:varchar("invitation_hash",{length:64}),
},t=>[uniqueIndex("ministry_scope_email").on(t.scope,t.email),index("ministry_identity").on(t.openId)]);

export const memberProfiles = mysqlTable("member_profiles", {
  userId: int("user_id").primaryKey().references(() => users.id),
  fullName: varchar("full_name", { length: 160 }).notNull(),
  suburb: varchar("suburb", { length: 100 }).notNull().default(""),
  city: varchar("city", { length: 100 }).notNull().default(""),
  province: varchar("province", { length: 100 }).notNull().default(""),
  postalCode: varchar("postal_code", { length: 16 }).notNull().default(""),
  country: varchar("country", { length: 80 }).notNull().default(""),
  anniversary: varchar("anniversary", { length: 10 }).notNull().default(""),
  employment: varchar("employment", { length: 40 }).notNull().default(""),
  occupation: varchar("occupation", { length: 120 }).notNull().default(""),
  businessOwner: varchar("business_owner", { length: 20 }).notNull().default(""),
  businessName: varchar("business_name", { length: 140 }).notNull().default(""),
  phone: varchar("phone", { length: 32 }).notNull(),
  birthDate: varchar("birth_date", { length: 10 }).notNull(),
  address: varchar("address", { length: 350 }).notNull(),
  household: varchar("household", { length: 32 }).notNull(),
  householdSize: int("household_size"),
});

export const reportShares = mysqlTable("report_shares", {
  id: varchar("id", { length: 36 }).primaryKey(),
  source: varchar("source", { length: 40 }).notNull(),
  kind: mysqlEnum("kind", ["department", "email"]).notNull(),
  recipient: varchar("recipient", { length: 254 }).notNull(),
}, t => [uniqueIndex("report_share_recipient").on(t.source, t.kind, t.recipient)]);

export const registrationMail = mysqlTable("registration_mail", {
  userId: int("user_id").primaryKey(),
  fullName: varchar("full_name", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 32 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  nextAttempt: int("next_attempt").notNull().default(0),
}, t => [index("registration_due").on(t.nextAttempt)]);

export const highlights = mysqlTable("member_highlights", {
  id: int("id").autoincrement().primaryKey(),
  memberId: int("member_id").notNull(),
  kind: varchar("kind",{length:32}).notNull(),
  team: varchar("team",{length:40}).notNull(),
  serviceDay: varchar("service_day",{length:10}).notNull(),
  note: varchar("note",{length:800}).notNull(),
  shareAllowed: int("share_allowed").notNull().default(0),
  status: varchar("status",{length:24}).notNull().default("New"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, t => [index("highlights_member").on(t.memberId),index("highlights_inbox").on(t.team,t.status,t.serviceDay)]);

export const roster = mysqlTable("ghop_roster",{
 id:int("id").autoincrement().primaryKey(),
 team:varchar("team",{length:40}).notNull(),
 memberId:int("member_id").notNull(),
 active:int("active").notNull().default(1),
},t=>[uniqueIndex("roster_person").on(t.team,t.memberId), index("roster_member").on(t.memberId)]);
const serviceFields = () => ({
 id:int("id").autoincrement().primaryKey(),
 rosterId:int("roster_id").notNull(),
 day:varchar("service_day",{length:10}).notNull(),
 service:varchar("service",{length:120}).notNull(),
});
export const roll=mysqlTable("ghop_roll",{
 ...serviceFields(),
 availability:varchar("availability",{length:24}).notNull().default("Unknown"),
 attendance:varchar("attendance",{length:24}).notNull().default("Unmarked"),
},t=>[uniqueIndex("session_person").on(t.rosterId,t.day,t.service),index("roll_day").on(t.day)]);
export const duties=mysqlTable("ghop_duties",{
 ...serviceFields(), time:varchar("start_time",{length:5}).notNull(),
 task:varchar("task",{length:150}).notNull(),
 status:varchar("status",{length:24}).notNull().default("Assigned"),
 mail:varchar("mail",{length:24}).notNull().default("Queued"),
 retryAt:int("retry_at").notNull().default(0),
},t=>[index("duty_day").on(t.day,t.rosterId),index("scheduled_mail").on(t.mail,t.retryAt)]);

export const departmentRequests = mysqlTable("ghop_department_requests", {
  id: varchar("id",{length:36}).primaryKey(),
  memberId: int("member_id").notNull(),
  team: varchar("team",{length:40}).notNull(),
  status: mysqlEnum("status",["pending","approved","declined"]).notNull().default("pending"),
  requestedAt: timestamp("requested_at").notNull().defaultNow(),
  reviewedBy: int("reviewed_by"),
  reviewedAt: timestamp("reviewed_at"),
  assignedRole: varchar("assigned_role",{length:20}),
}, t=>[uniqueIndex("request_person").on(t.memberId,t.team),index("review_queue").on(t.status,t.requestedAt)]);

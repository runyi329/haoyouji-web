export { d07AuthVersions, d07AuthDevices } from "../server/miban-architecture-d07-schema";
import { mysqlTable, mysqlSchema, AnyMySqlColumn, int, varchar, text, mysqlEnum, timestamp, index, uniqueIndex, json, longtext, date, decimal, tinyint, datetime, bigint, smallint, boolean } from "drizzle-orm/mysql-core"
import { sql } from "drizzle-orm"
export { mibanProductBasics, mibanProductBasicsRequests, mibanProductBasicsAudits } from "./miban-product-basics-schema";
export * from "../server/miban-merchant-schema";
export * from "../server/miban-architecture-d13-schema";
export * from "../server/miban-aftersale-schema";
export * from "../server/miban-settlement-schema";
export * from "../server/miban-operations-schema";
export * from "../server/miban-architecture-d04-receipt-schema";

export const addition20Challenges = mysqlTable("addition20_challenges", {
	id: int().autoincrement().notNull(),
	kidId: int().notNull(),
	parentId: int().notNull(),
	targetCorrectCount: int().notNull(),
	penaltyPerWrong: int().default(0).notNull(),
	rewardTitle: varchar({ length: 100 }).notNull(),
	rewardImageUrl: text(),
	rewardFileKey: varchar({ length: 255 }),
	currentCorrectCount: int().default(0).notNull(),
	totalAttempted: int().default(0).notNull(),
	totalCorrect: int().default(0).notNull(),
	totalWrong: int().default(0).notNull(),
	status: mysqlEnum(['active','paused','completed','cancelled']).default('active').notNull(),
	startedAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	lastPlayedAt: timestamp({ mode: 'string' }),
	completedAt: timestamp({ mode: 'string' }),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const addition20Config = mysqlTable("addition20_config", {
	id: int().autoincrement().notNull(),
	kidId: int().notNull(),
	difficulty: mysqlEnum(['easy','medium','hard']).default('easy').notNull(),
	questionCount: int().default(10).notNull(),
	answerMode: mysqlEnum(['choice','input']).default('choice').notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("addition20_config_kidId_unique").on(table.kidId),
]);

export const addition20Records = mysqlTable("addition20_records", {
	id: int().autoincrement().notNull(),
	kidId: int().notNull(),
	difficulty: mysqlEnum(['easy','medium','hard']).notNull(),
	questionCount: int().notNull(),
	correctCount: int().notNull(),
	duration: int().notNull(),
	answerMode: mysqlEnum(['choice','input']).notNull(),
	starsEarned: int().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const albums = mysqlTable("albums", {
	id: int().autoincrement().notNull(),
	userId: int().notNull(),
	childId: int(),
	name: varchar({ length: 100 }).notNull(),
	description: text(),
	coverImage: text(),
	isPublic: tinyint().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const antonyms = mysqlTable("antonyms", {
	id: int().autoincrement().notNull(),
	word: varchar({ length: 50 }).notNull(),
	antonym: varchar({ length: 50 }).notNull(),
	category: varchar({ length: 50 }).default('general').notNull(),
	difficulty: mysqlEnum(['easy','medium','hard']).default('easy').notNull(),
	isActive: tinyint().default(1).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const badges = mysqlTable("badges", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 100 }).notNull(),
	description: text(),
	icon: varchar({ length: 50 }),
	color: varchar({ length: 20 }),
	requirement: text(),
	pointsRequired: int().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const brushingSessions = mysqlTable("brushing_sessions", {
	id: int().autoincrement().notNull(),
	kidId: int().notNull(),
	duration: int().notNull(),
	completed: tinyint().default(1).notNull(),
	starsEarned: int().default(1).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const characterGameSettings = mysqlTable("character_game_settings", {
	id: int().autoincrement().notNull(),
	kidId: int().notNull(),
	autoPlayCount: int().default(1).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("character_game_settings_kidId_unique").on(table.kidId),
]);

export const characterLearningRecords = mysqlTable("character_learning_records", {
	id: int().autoincrement().notNull(),
	kidId: int().notNull(),
	characterId: int().notNull(),
	isCorrect: tinyint().notNull(),
	selectedAnswer: varchar({ length: 10 }),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const characters = mysqlTable("characters", {
	id: int().autoincrement().notNull(),
	character: varchar({ length: 10 }).notNull(),
	pinyin: varchar({ length: 50 }).notNull(),
	imageUrl: text().notNull(),
	fileKey: varchar({ length: 255 }).notNull(),
	category: varchar({ length: 50 }).notNull(),
	difficulty: int().default(1).notNull(),
	strokeCount: int().default(0).notNull(),
	commonWords: json(),
	isActive: tinyint().default(1).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const childProfiles = mysqlTable("child_profiles", {
	id: int().autoincrement().notNull(),
	parentId: int().notNull(),
	name: varchar({ length: 100 }).notNull(),
	avatar: longtext(),
	birthday: timestamp({ mode: 'string' }),
	points: int().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const companyReports = mysqlTable("company_reports", {
	id: int().autoincrement().notNull(),
	companyName: varchar("company_name", { length: 255 }).notNull(),
	reportFileUrl: text("report_file_url"),
	rawText: longtext("raw_text"),
	formattedContent: text("formatted_content").notNull(),
	uploadedBy: int("uploaded_by"),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("company_reports_company_name_unique").on(table.companyName),
]);

export const contactCustomFields = mysqlTable("contact_custom_fields", {
	id: int().autoincrement().notNull(),
	contactId: int().notNull(),
	fieldName: varchar({ length: 100 }).notNull(),
	fieldValue: text(),
	sortOrder: int().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const contactFieldCategories = mysqlTable("contact_field_categories", {
	id: int().autoincrement().notNull(),
	parentUserId: int().notNull(),
	name: varchar({ length: 100 }).notNull(),
	fieldType: varchar({ length: 20 }).default('text').notNull(),
	options: json(),
	sortOrder: int().default(0).notNull(),
	isRequired: tinyint().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
	parentCategoryId: int().default(0),
	icon: varchar({ length: 50 }),
});

export const contactFieldValues = mysqlTable("contact_field_values", {
	id: int().autoincrement().notNull(),
	contactId: int().notNull(),
	categoryId: int().notNull(),
	categoryName: varchar({ length: 50 }).default(''),
	value: text(),
	sortOrder: int().default(0),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const contactInteractions = mysqlTable("contact_interactions", {
	id: int().autoincrement().notNull(),
	contactId: int().notNull(),
	interactionDate: timestamp({ mode: 'string' }).notNull(),
	note: text(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const contactSharingConnections = mysqlTable("contact_sharing_connections", {
	id: int().autoincrement().notNull(),
	sharerId: int().notNull(),
	receiverId: int().notNull(),
	status: mysqlEnum(['pending','active','rejected']).default('pending').notNull(),
	note: text(),
	introducerId: int('introducer_id'), // 介绍人ID（如果是通过他人介绍建立的连接）
	introducerName: varchar('introducer_name', { length: 100 }), // 介绍人名字
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

// 共享授权表：A授权我可以代为介绍A给别人
export const sharingAuthorizations = mysqlTable("sharing_authorizations", {
	id: int().autoincrement().notNull(),
	connectionId: int('connection_id').notNull(), // A共享给我的连接ID
	authorizedBy: int('authorized_by').notNull(), // 授权人（A）
	authorizedTo: int('authorized_to').notNull(), // 被授权人（我）
	isActive: tinyint('is_active').default(1).notNull(),
	createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const sharingNotifications = mysqlTable("sharing_notifications", {
	id: int().autoincrement().notNull(),
	receiverId: int('receiver_id').notNull(),
	actorId: int('actor_id').notNull(),
	actorName: varchar('actor_name', { length: 100 }),
	type: mysqlEnum(['added', 'removed']).notNull(),
	isRead: tinyint('is_read').default(0).notNull(),
	createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const contactSharingPermissions = mysqlTable("contact_sharing_permissions", {
	id: int().autoincrement().notNull(),
	connectionId: int().notNull(),
	fieldName: varchar({ length: 100 }).notNull(),
	isShared: tinyint().default(1).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export type ContactSharingConnection = typeof contactSharingConnections.$inferSelect;
export type InsertContactSharingConnection = typeof contactSharingConnections.$inferInsert;
export type ContactSharingPermission = typeof contactSharingPermissions.$inferSelect;
export type InsertContactSharingPermission = typeof contactSharingPermissions.$inferInsert;

export const contactTagRelations = mysqlTable("contact_tag_relations", {
	id: int().autoincrement().notNull(),
	contactId: int().notNull(),
	tagId: int().notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const contactTags = mysqlTable("contact_tags", {
	id: int().autoincrement().notNull(),
	parentUserId: int().notNull(),
	name: varchar({ length: 50 }).notNull(),
	color: varchar({ length: 20 }).default('#3b82f6').notNull(),
	sortOrder: int().default(0).notNull(),
	isPreset: tinyint().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const contacts = mysqlTable("contacts", {
	id: int().autoincrement().notNull(),
	parentUserId: int().notNull(),
	name: varchar({ length: 100 }).notNull(),
	title: varchar({ length: 50 }),
	gender: varchar({ length: 10 }),
	birthDate: varchar({ length: 20 }),
	occupation: varchar({ length: 100 }),
	address: text(),
	region: varchar({ length: 50 }),
	wechat: varchar({ length: 100 }),
	phone: varchar({ length: 20 }),
	tags: json(),
	referrerId: int(),
	linkedUserId: int(),
	avatar: longtext(),
	isBlacklisted: tinyint().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const exerciseRecords = mysqlTable("exercise_records", {
	id: int().autoincrement().notNull(),
	userId: int().notNull(),
	exerciseTypeId: int().notNull(),
	count: int().notNull(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	recordDate: date({ mode: 'string' }).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const exerciseTypes = mysqlTable("exercise_types", {
	id: int().autoincrement().notNull(),
	userId: int().notNull(),
	name: varchar({ length: 50 }).notNull(),
	icon: varchar({ length: 50 }).default('💪'),
	isActive: tinyint().default(1).notNull(),
	sortOrder: int().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const families = mysqlTable("families", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 100 }).notNull(),
	description: text(),
	avatar: longtext(),
	createdBy: int().notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const familyFeatures = mysqlTable("familyFeatures", {
	id: int().autoincrement().notNull(),
	familyId: int().notNull(),
	featureName: varchar({ length: 50 }).notNull(),
	subFeatureName: varchar({ length: 100 }).notNull(),
	parentFeature: varchar({ length: 100 }),
	level: int().default(1).notNull(),
	path: varchar({ length: 500 }),
	displayOrder: int().default(0).notNull(),
	enabled: tinyint().default(0).notNull(),
	settings: json(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const familyCharacters = mysqlTable("family_characters", {
	id: int().autoincrement().notNull(),
	familyId: int().notNull(),
	character: varchar({ length: 10 }).notNull(),
	pinyin: varchar({ length: 50 }).notNull(),
	imageUrl: text(),
	fileKey: varchar({ length: 255 }),
	category: varchar({ length: 50 }).default('自定义').notNull(),
	difficulty: int().default(1).notNull(),
	commonWords: json(),
	notes: text(),
	isActive: tinyint().default(1).notNull(),
	createdBy: int().notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const familyViConfig = mysqlTable("family_vi_config", {
	id: int().autoincrement().notNull(),
	parentUserId: int().notNull(),
	viThemeId: varchar({ length: 50 }),
	customConfig: json(),
	isActive: tinyint().default(1).notNull(),
	createdBy: int().notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("family_vi_config_parentUserId_unique").on(table.parentUserId),
]);

export const familyVocabulary = mysqlTable("family_vocabulary", {
	id: int().autoincrement().notNull(),
	parentUserId: int().notNull(),
	vocabularyId: int().notNull(),
	kidId: int(),
	addedBy: int().notNull(),
	customNote: text(),
	masteryLevel: mysqlEnum(['not_started','learning','mastered']).default('not_started').notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const featureDefinitions = mysqlTable("feature_definitions", {
	id: int().autoincrement().notNull(),
	featureId: int().notNull(),
	title: varchar({ length: 100 }).notNull(),
	description: text(),
	isActive: tinyint().default(1).notNull(),
	defaultPosition: int().notNull(),
	createdBy: int().notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("feature_definitions_featureId_unique").on(table.featureId),
]);

export const flashcardRecords = mysqlTable("flashcard_records", {
	id: int().autoincrement().notNull(),
	kidId: int().notNull(),
	characterId: int().notNull(),
	knownCount: int().default(0).notNull(),
	forgottenCount: int().default(0).notNull(),
	lastInteraction: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const gameOrderPreferences = mysqlTable("game_order_preferences", {
	id: int().autoincrement().notNull(),
	kidId: int().notNull(),
	gameOrders: text().notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("game_order_preferences_kidId_unique").on(table.kidId),
]);

export const gameRecords = mysqlTable("game_records", {
	id: int().autoincrement().notNull(),
	userId: int().notNull(),
	childId: int(),
	gameType: mysqlEnum(['memory','puzzle','math']).notNull(),
	score: int().default(0).notNull(),
	level: int().default(1).notNull(),
	duration: int().default(0).notNull(),
	completedAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const gameRewardConfig = mysqlTable("game_reward_config", {
	id: int().autoincrement().notNull(),
	familyId: int(),
	gameType: varchar({ length: 50 }).notNull(),
	activityType: varchar({ length: 50 }).notNull(),
	starsReward: int().default(1).notNull(),
	description: text(),
	isActive: tinyint().default(1).notNull(),
	createdBy: int().notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const homeBanner = mysqlTable("homeBanner", {
	id: int().autoincrement().notNull(),
	title: varchar({ length: 200 }),
	description: text(),
	imageUrl: text(),
	isActive: tinyint().default(1).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const invitationUsages = mysqlTable("invitation_usages", {
	id: int().autoincrement().notNull(),
	invitationId: int().notNull(),
	userId: int().notNull(),
	familyId: int().notNull(),
	usedAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const invitations = mysqlTable("invitations", {
	id: int().autoincrement().notNull(),
	code: varchar({ length: 32 }).notNull(),
	familyName: varchar({ length: 100 }),
	maxUses: int().default(1).notNull(),
	usedCount: int().default(0).notNull(),
	expiresAt: timestamp({ mode: 'string' }),
	isActive: tinyint().default(1).notNull(),
	createdBy: int().notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("invitations_code_unique").on(table.code),
]);

export const knowledgeCategories = mysqlTable("knowledge_categories", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 100 }).notNull(),
	icon: varchar({ length: 50 }),
	color: varchar({ length: 20 }),
	description: text(),
	sortOrder: int().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const knowledgeItems = mysqlTable("knowledge_items", {
	id: int().autoincrement().notNull(),
	categoryId: int().notNull(),
	title: varchar({ length: 200 }).notNull(),
	content: text().notNull(),
	coverImage: text(),
	images: json(),
	viewCount: int().default(0).notNull(),
	isPublished: tinyint().default(1).notNull(),
	createdBy: int().notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const ledgerCategories = mysqlTable("ledger_categories", {
	id: int().autoincrement().notNull(),
	ledgerId: int().notNull(),
	name: varchar({ length: 50 }).notNull(),
	type: mysqlEnum(['income','expense','branch']).notNull(),
	parentId: int(),
	// 37号账本顶级标签在创建时确定；旧标签默认手工余额模式。
	accountingMode: mysqlEnum('accounting_mode', ['manual_balance', 'stock_portfolio']).default('manual_balance').notNull(),
	icon: text(),
	color: varchar({ length: 20 }),
	sortOrder: int().default(0).notNull(),
	isDefault: tinyint().default(0).notNull(),
	createdBy: int().notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const ledgerMembers = mysqlTable("ledger_members", {
	id: int().autoincrement().notNull(),
	ledgerId: int().notNull(),
	userId: int().notNull(),
	role: mysqlEnum(['owner','admin','member','funder','client','employee']).default('member').notNull(),
	nickname: varchar({ length: 50 }),
	memberType: mysqlEnum("member_type", ['real','ai']).default('real').notNull(),
	avatarType: varchar("avatar_type", { length: 50 }),
	permissionView: mysqlEnum("permission_view", ['all','own','none']).default('all').notNull(),
	permissionAdd: mysqlEnum("permission_add", ['all','own','none']).default('all').notNull(),
	permissionEdit: mysqlEnum("permission_edit", ['all','own','none']).default('own').notNull(),
	permissionDelete: mysqlEnum("permission_delete", ['all','own','none']).default('own').notNull(),
	permissionBackup: mysqlEnum("permission_backup", ['allow','none']).default('allow').notNull(),
	canEdit: tinyint().default(1).notNull(),
	canDelete: tinyint().default(0).notNull(),
	canInvite: tinyint().default(0).notNull(),
	invitedBy: int(),
	initialBalances: text("initial_balances"),
	shortcutButtons: json("shortcut_buttons"),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const ledgerRecords = mysqlTable("ledger_records", {
	id: int().autoincrement().notNull(),
	ledgerId: int().notNull(),
	type: mysqlEnum(['income','expense','transfer']).notNull(),
	amount: decimal({ precision: 10, scale: 2 }).notNull(),
	categoryId: int(),
	description: text(),
	imageUrl: text(),
	recordDate: date({ mode: 'string' }).notNull(),
	createdBy: int().notNull(),
	reimbursementStatus: mysqlEnum('reimbursement_status', ['none','pending','completed']).default('none').notNull(),
	reimbursementAmount: decimal('reimbursement_amount', { precision: 10, scale: 2 }),
	reimbursedAt: timestamp('reimbursed_at', { mode: 'string' }),
	reimbursedBy: int('reimbursed_by'),
	reimbursementNotes: text('reimbursement_notes'),
	reimbursementVoucherUrl: text('reimbursement_voucher_url'),
	pendingType: mysqlEnum('pending_type', ['receivable','payable']),
	pendingIncludeStats: tinyint('pending_include_stats').default(1),
	// AB型意见本专用字段（顾客扫码提意见时使用，普通账本为null）
	rating: tinyint('rating'),                                    // 评分 1-5
	guestName: varchar('guest_name', { length: 50 }),             // 访客昵称
	guestWechat: varchar('guest_wechat', { length: 100 }),        // 访客微信号
	guestIp: varchar('guest_ip', { length: 45 }),                 // 访客IP（防刷）
	isRead: tinyint('is_read').default(0),                        // 是否已读
	images: json(),                                                // 多图JSON数组
	stockCodes: json('stock_codes'),                               // 股票代码JSON数组 [{code, name}]
	// AJ账本专用字段（其他账本类型为null）
	ajStatus: mysqlEnum('aj_status', ['pending', 'approved', 'rejected', 'support_needed']),  // 发票申请状态（申请中/通过/拒绝/补充材料）
	ajCompanyId: int('aj_company_id'),                             // 开票企业ID
	ajCompanyName: varchar('aj_company_name', { length: 100 }),   // 开票企业名称（冗余存储，防止企业被删除后丢失）
	ajApprovedBy: int('aj_approved_by'),                          // 审批人ID
	ajApprovedAt: timestamp('aj_approved_at', { mode: 'string' }), // 审批时间
	ajApproveComment: text('aj_approve_comment'),                 // 审批备注
	ajTaxCategory: varchar('aj_tax_category', { length: 200 }),   // 资方选定的税务分类（如：现代服务-广告服务）
	ajAccountingCode: varchar('aj_accounting_code', { length: 100 }), // 资方选定的会计科目（如：销售费用-广告费）
	ajExpenseReason: varchar('aj_expense_reason', { length: 200 }), // 资方确认的报销事由（如：出差-客户拜访）
	ajEmployeeNo: varchar('aj_employee_no', { length: 50 }),         // 员工编号（每用户每企业账本唯一，自动生成）
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
	deletedAt: timestamp('deleted_at', { mode: 'string' }),
	deletedBy: int('deleted_by'),
});

export const ledgerRecordHistory = mysqlTable("ledger_record_history", {
	id: int().autoincrement().notNull(),
	recordId: int().notNull(),
	ledgerId: int().notNull(),
	userId: int().notNull(),
	field: varchar({ length: 50 }).notNull(),
	oldValue: text(),
	newValue: text(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const ledgers = mysqlTable("ledgers", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 100 }).notNull(),
	description: text(),
	type: varchar({ length: 50 }).default('personal').notNull(),
	currency: varchar({ length: 10 }).default('CNY').notNull(),
	icon: text(),
	createdBy: int().default(0).notNull(),
	ownerId: int().notNull(),
	// groupId: int("group_id"), // 所属工作群ID，为null表示普通账本 - 临时注释等待数据库迁移
	isVip: tinyint().default(0).notNull(),
	isArchived: tinyint().default(0).notNull(),
	enableReimbursement: tinyint("enable_reimbursement").default(1).notNull(),
	enablePending: tinyint("enable_pending").default(0).notNull(),
	pendingDefaultIncludeStats: tinyint("pending_default_include_stats").default(1).notNull(),
	requireImage: tinyint("require_image").default(0).notNull(),
	// 门店账本：卡片图、详情页头图、副标题（商家上传的封面）
	venueCardUrl: varchar("venue_card_url", { length: 1000 }),
	venueHeaderUrl: varchar("venue_header_url", { length: 1000 }),
	venueSubtitle: varchar("venue_subtitle", { length: 160 }),
	defaultPermissionView: mysqlEnum("default_permission_view", ['all','own','none']).default('own').notNull(),
	defaultPermissionAdd: mysqlEnum("default_permission_add", ['all','own','none']).default('own').notNull(),
	defaultPermissionEdit: mysqlEnum("default_permission_edit", ['all','own','none']).default('own').notNull(),
	defaultPermissionDelete: mysqlEnum("default_permission_delete", ['all','own','none']).default('own').notNull(),
	defaultPermissionBackup: mysqlEnum("default_permission_backup", ['allow','none']).default('allow').notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	// index("idx_group_id").on(table.groupId), // 临时注释等待数据库迁移
]);

export const loginAttempts = mysqlTable("login_attempts", {
	id: int().autoincrement().notNull(),
	ipAddress: varchar({ length: 45 }).notNull(),
	username: varchar({ length: 50 }),
	success: tinyint().default(0).notNull(),
	attemptedAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const parentPasswords = mysqlTable("parent_passwords", {
	id: int().autoincrement().notNull(),
	userId: int().notNull(),
	passwordHash: varchar({ length: 255 }).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("parent_passwords_userId_unique").on(table.userId),
]);

export const personalContactTags = mysqlTable("personal_contact_tags", {
	id: int().autoincrement().notNull(),
	contactId: int().notNull(),
	parentUserId: int().notNull(),
	name: varchar({ length: 50 }).notNull(),
	color: varchar({ length: 20 }).default('#A80000').notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const photoComments = mysqlTable("photo_comments", {
	id: int().autoincrement().notNull(),
	photoId: int().notNull(),
	userId: int().notNull(),
	content: text().notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const photos = mysqlTable("photos", {
	id: int().autoincrement().notNull(),
	albumId: int().notNull(),
	userId: int().notNull(),
	url: text().notNull(),
	fileKey: varchar({ length: 255 }).notNull(),
	thumbnail: text(),
	description: text(),
	takenAt: timestamp({ mode: 'string' }),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const pointLogs = mysqlTable("point_logs", {
	id: int().autoincrement().notNull(),
	userId: int().notNull(),
	actionType: varchar({ length: 50 }),
	points: int().notNull(),
	description: text().notNull(),
	operatorId: int(),
	relatedId: int(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
},
(table) => [
	index("idx_userId").on(table.userId),
	index("idx_createdAt").on(table.createdAt),
]);

export const pointRules = mysqlTable("point_rules", {
	id: int().autoincrement().notNull(),
	actionType: varchar({ length: 50 }).notNull(),
	actionName: varchar({ length: 100 }).notNull(),
	points: int().default(0).notNull(),
	isActive: tinyint().default(1).notNull(),
	description: text(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("actionType").on(table.actionType),
]);

export const pointTransactions = mysqlTable("point_transactions", {
	id: int().autoincrement().notNull(),
	userId: int().notNull(),
	childId: int(),
	amount: int().notNull(),
	type: mysqlEnum(['game','task','reward','admin']).notNull(),
	referenceId: int(),
	description: text(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const readingRecords = mysqlTable("reading_records", {
	id: int().autoincrement().notNull(),
	kidId: int().notNull(),
	storyId: int().notNull(),
	clickCount: int().default(0).notNull(),
	readDuration: int().default(0).notNull(),
	completedAt: timestamp({ mode: 'string' }),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const readingStories = mysqlTable("reading_stories", {
	id: int().autoincrement().notNull(),
	title: varchar({ length: 200 }).notNull(),
	content: text().notNull(),
	type: mysqlEnum(['template','custom','ai_generated']).default('template').notNull(),
	coverImageUrl: text(),
	createdBy: int(),
	kidId: int(),
	wordCount: int().notNull(),
	isActive: tinyint().default(1).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const reminderTypes = mysqlTable("reminder_types", {
	id: int().autoincrement().notNull(),
	userId: int().notNull(),
	name: varchar({ length: 50 }).notNull(),
	icon: varchar({ length: 50 }).default('🔔'),
	color: varchar({ length: 20 }).default('#6366f1'),
	isDefault: tinyint().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const reminders = mysqlTable("reminders", {
	id: int().autoincrement().notNull(),
	contactId: int().notNull(),
	userId: int().notNull(),
	reminderTypeId: int(),
	title: varchar({ length: 200 }).notNull(),
	description: text(),
	reminderTime: timestamp({ mode: 'string' }).notNull(),
	reminderType: mysqlEnum(['normal','birthday']).default('normal').notNull(),
	isRecurring: tinyint().default(0).notNull(),
	birthMonth: int(),
	birthDay: int(),
	notificationMethod: mysqlEnum(['in_app','in_app_sound']).default('in_app').notNull(),
	isCompleted: tinyint().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const rewardRedemptions = mysqlTable("reward_redemptions", {
	id: int().autoincrement().notNull(),
	rewardId: int().notNull(),
	userId: int().notNull(),
	childId: int(),
	pointsSpent: int().notNull(),
	status: mysqlEnum(['pending','approved','rejected','completed']).default('pending').notNull(),
	redeemedAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	processedAt: timestamp({ mode: 'string' }),
});

export const rewards = mysqlTable("rewards", {
	id: int().autoincrement().notNull(),
	createdBy: int().notNull(),
	familyId: int(),
	name: varchar({ length: 100 }).notNull(),
	description: text(),
	icon: text(),
	pointsCost: int().default(100).notNull(),
	stock: int().default(-1).notNull(),
	isActive: tinyint().default(1).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const specialKids = mysqlTable("special_kids", {
	id: int().autoincrement().notNull(),
	userId: int(),
	parentUserId: int(),
	name: varchar({ length: 50 }).notNull(),
	avatar: longtext(),
	stars: int().default(0).notNull(),
	position: mysqlEnum(['left','right']).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const starRedemptions = mysqlTable("star_redemptions", {
	id: int().autoincrement().notNull(),
	kidId: int().notNull(),
	itemId: int().notNull(),
	starsSpent: int().notNull(),
	status: mysqlEnum(['pending','approved','rejected','completed']).default('pending').notNull(),
	redeemedAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	processedAt: timestamp({ mode: 'string' }),
});

export const starRewardRules = mysqlTable("star_reward_rules", {
	id: int().autoincrement().notNull(),
	activityType: varchar({ length: 50 }).notNull(),
	activityName: varchar({ length: 100 }).notNull(),
	starsReward: int().default(1).notNull(),
	description: text(),
	isActive: tinyint().default(1).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("star_reward_rules_activityType_unique").on(table.activityType),
]);

export const starRewards = mysqlTable("star_rewards", {
	id: int().autoincrement().notNull(),
	kidId: int().notNull(),
	activityType: varchar({ length: 50 }).notNull(),
	starsEarned: int().notNull(),
	description: text(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const starShopItems = mysqlTable("star_shop_items", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 100 }).notNull(),
	description: text(),
	image: text(),
	starsCost: int().default(10).notNull(),
	stock: int().default(-1).notNull(),
	isActive: tinyint().default(1).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const taskCompletions = mysqlTable("task_completions", {
	id: int().autoincrement().notNull(),
	taskId: int().notNull(),
	userId: int().notNull(),
	childId: int(),
	completedAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	pointsEarned: int().default(0).notNull(),
});

export const tasks = mysqlTable("tasks", {
	id: int().autoincrement().notNull(),
	createdBy: int().notNull(),
	title: varchar({ length: 200 }).notNull(),
	description: text(),
	taskType: mysqlEnum(['daily','weekly','custom']).default('custom').notNull(),
	points: int().default(10).notNull(),
	isActive: tinyint().default(1).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const todos = mysqlTable("todos", {
	id: int().autoincrement().notNull(),
	userId: int().notNull(),
	creatorId: int().notNull(),
	title: varchar({ length: 200 }).notNull(),
	description: text(),
	dueDate: timestamp({ mode: 'string' }),
	priority: mysqlEnum(['low','medium','high']).default('medium').notNull(),
	status: mysqlEnum(['pending','in_progress','completed','cancelled']).default('pending').notNull(),
	completedAt: timestamp({ mode: 'string' }),
	relatedContactId: int(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const transactions = mysqlTable("transactions", {
	id: int().autoincrement().notNull(),
	ledgerId: int().notNull(),
	userId: int().notNull(),
	type: mysqlEnum(['income','expense']).notNull(),
	amount: decimal({ precision: 10, scale: 2 }).notNull(),
	category: varchar({ length: 50 }).notNull(),
	subcategory: varchar({ length: 50 }),
	description: text(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	transactionDate: date({ mode: 'string' }).notNull(),
	images: json(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const userBadges = mysqlTable("user_badges", {
	id: int().autoincrement().notNull(),
	userId: int().notNull(),
	childId: int(),
	badgeId: int().notNull(),
	earnedAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const userFeatureOrder = mysqlTable("user_feature_order", {
	id: int().autoincrement().notNull(),
	userId: int().notNull(),
	featureId: int().notNull(),
	position: int().notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const userFeaturePermissions = mysqlTable("user_feature_permissions", {
	id: int().autoincrement().notNull(),
	userId: int().notNull(),
	featureKey: varchar({ length: 50 }).notNull(),
	isEnabled: tinyint().default(1).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const userPreferences = mysqlTable("user_preferences", {
	id: int().autoincrement().notNull(),
	userId: int().notNull(),
	homeCardOrder: json(),
	favoriteFeatures: json(),
	colorThemeId: varchar({ length: 50 }),
	customColors: json(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("user_preferences_userId_unique").on(table.userId),
]);

export const users = mysqlTable("users", {
	id: int().autoincrement().notNull(),
	openId: varchar({ length: 64 }),
	username: varchar({ length: 50 }),
	passwordHash: varchar({ length: 255 }),
	name: text(),
	email: varchar({ length: 320 }),
	loginMethod: varchar({ length: 64 }),
	role: mysqlEnum(['super_admin','parent','baby']).default('parent').notNull(),
	familyId: int(),
	avatar: longtext(),
	points: int().default(0).notNull(),
	balance: decimal({ precision: 20, scale: 8 }).default('0').notNull(),
	sharingEnabled: tinyint().default(0).notNull(),
	isLocked: tinyint().default(0).notNull(),
	failedLoginAttempts: int().default(0).notNull(),
	lastFailedLogin: timestamp({ mode: 'string' }),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
	lastSignedIn: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	inviteCode: varchar('invite_code', { length: 6 }),
	inviteLink: varchar('invite_link', { length: 255 }),
	invitedByUserId: int('invited_by_user_id'),
	invitedAt: timestamp('invited_at', { mode: 'string' }),
	inviteCount: int('invite_count').default(0).notNull(),
	inviteEnabled: tinyint('invite_enabled').default(0).notNull(),
	walletEnabled: tinyint('wallet_enabled').default(0).notNull(),
	highestLevelAchieved: varchar('highest_level_achieved', { length: 50 }).default('partner'),
	lastViewedSharingAt: timestamp('last_viewed_sharing_at', { mode: 'string' }),
	realName: varchar('real_name', { length: 50 }),
	phone: varchar('phone', { length: 20 }),
	company: varchar('company', { length: 100 }),
	business: varchar('business', { length: 200 }),
	versionKey: varchar('version_key', { length: 50 }),
	versionSwitchEnabled: tinyint('version_switch_enabled').default(0).notNull(),
	versionSwitchScope: varchar('version_switch_scope', { length: 255 }),
	mibanRole: mysqlEnum('miban_role', ['parent', 'baby']).default('baby').notNull(),
	mibanRankIndex: tinyint('miban_rank_index').default(1).notNull(),
},
(table) => [
	index("users_openId_unique").on(table.openId),
	index("users_username_unique").on(table.username),
]);

export const verificationCodes = mysqlTable("verification_codes", {
	id: int().autoincrement().notNull(),
	email: varchar({ length: 320 }).notNull(),
	code: varchar({ length: 4 }).notNull(),
	type: mysqlEnum(['register','reset_password']).notNull(),
	expiresAt: timestamp({ mode: 'string' }).notNull(),
	used: tinyint().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

export const vocabularyMaster = mysqlTable("vocabulary_master", {
	id: int().autoincrement().notNull(),
	word: varchar({ length: 100 }).notNull(),
	language: mysqlEnum(['chinese','english']).notNull(),
	wordType: mysqlEnum(['character','word']).default('word').notNull(),
	translation: varchar({ length: 200 }),
	pinyin: varchar({ length: 100 }),
	pronunciation: varchar({ length: 100 }),
	category: varchar({ length: 50 }).default('general').notNull(),
	difficulty: mysqlEnum(['easy','medium','hard']).default('easy').notNull(),
	example: text(),
	imageUrl: text(),
	audioUrl: text(),
	isActive: tinyint().default(1).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const wrongQuestions = mysqlTable("wrong_questions", {
	id: int().autoincrement().notNull(),
	kidId: int().notNull(),
	gameType: mysqlEnum(['math','antonym','character']).notNull(),
	questionData: text().notNull(),
	userAnswer: varchar({ length: 100 }).notNull(),
	correctAnswer: varchar({ length: 100 }).notNull(),
	reviewed: tinyint().default(0).notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

// 账目审批规则表
export const ledgerApprovalRules = mysqlTable("ledger_approval_rules", {
	id: int().autoincrement().notNull(),
	ledgerId: int().notNull(),
	// 记账人 ID，如果为 null 表示默认规则（全部&新加入成员）
	recorderId: int(),
	// 审批人类型：all=需全部成员审批，specific=指定成员审批
	approverType: mysqlEnum(['all','specific']).default('all').notNull(),
	// 审批人 ID列表（JSON格式），当 approverType='specific' 时使用
	approverIds: json(),
	// 是否启用
	isEnabled: tinyint().default(1).notNull(),
	createdBy: int().notNull(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

// 账目审批记录表
export const ledgerApprovalRecords = mysqlTable("ledger_approval_records", {
	id: int().autoincrement().notNull(),
	ledgerId: int().notNull(),
	transactionId: int().notNull(),
	approverId: int().notNull(),
	// 审批状态：pending=待审批，approved=已通过，rejected=已拒绝
	status: mysqlEnum(['pending','approved','rejected']).default('pending').notNull(),
	comment: text(),
	createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

// 修改 transactions 表，添加审批状态字段（注：这里只是记录，实际需要通过数据库迁移添加）

// 报销修改历史表
export const reimbursementHistory = mysqlTable("reimbursement_history", {
	id: int().autoincrement().notNull(),
	recordId: int('record_id').notNull(),
	ledgerId: int('ledger_id').notNull(),
	operatedBy: int('operated_by').notNull(),
	action: varchar({ length: 50 }).notNull(),
	oldStatus: mysqlEnum('old_status', ['none','pending','completed']),
	newStatus: mysqlEnum('new_status', ['none','pending','completed']),
	notes: text(),
	voucherUrl: text('voucher_url'),
	createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
},
(table) => [
	index("idx_record_id").on(table.recordId),
	index("idx_ledger_id").on(table.ledgerId),
	index("idx_operated_by").on(table.operatedBy),
]);

// 数据加密配置表
export const encryptionConfig = mysqlTable("encryption_config", {
	id: int().autoincrement().notNull(),
	tableName: varchar('table_name', { length: 100 }).notNull(),
	fieldName: varchar('field_name', { length: 100 }).notNull(),
	fieldLabel: varchar('field_label', { length: 100 }).notNull(),
	fieldGroup: varchar('field_group', { length: 50 }).notNull(),
	isEnabled: tinyint('is_enabled').default(0).notNull(),
	encryptedAt: timestamp('encrypted_at', { mode: 'string' }),
	createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("idx_table_field").on(table.tableName, table.fieldName),
]);

// ==================== 股权激励系统表 ====================

export const equityInvestments = mysqlTable("equity_investments", {
	id: int().autoincrement().notNull().primaryKey(),
	userId: int("user_id").notNull(),
	investorName: varchar("investor_name", { length: 100 }),
	investorIdCard: varchar("investor_id_card", { length: 18 }),
	investmentAmount: decimal("investment_amount", { precision: 15, scale: 2 }).default('0.00').notNull(),
	investmentDate: timestamp("investment_date", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	notes: text(),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("idx_user_id").on(table.userId),
	index("idx_investment_date").on(table.investmentDate),
]);

export const equityRules = mysqlTable("equity_rules", {
	id: int().autoincrement().notNull().primaryKey(),
	ruleKey: varchar("rule_key", { length: 100 }).notNull().unique(),
	ruleValue: decimal("rule_value", { precision: 10, scale: 4 }).notNull(),
	ruleDescription: text("rule_description"),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("idx_rule_key").on(table.ruleKey),
]);

export const equityContributions = mysqlTable("equity_contributions", {
	id: int().autoincrement().notNull().primaryKey(),
	userId: int("user_id").notNull(),
	contributionType: varchar("contribution_type", { length: 50 }).notNull(),
	contributionValue: decimal("contribution_value", { precision: 10, scale: 4 }).notNull(),
	relatedUserId: int("related_user_id"),
	description: text(),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
},
(table) => [
	index("idx_user_id").on(table.userId),
	index("idx_contribution_type").on(table.contributionType),
	index("idx_created_at").on(table.createdAt),
]);

// ==================== 用户扩展资料系统 ====================

export const userProfiles = mysqlTable("user_profiles", {
	id: int().autoincrement().notNull().primaryKey(),
	userId: int("user_id").notNull().unique(),
	
	// 基本信息
	nickname: varchar({ length: 100 }),
	phone: varchar({ length: 20 }),
	
	// 实名认证
	realName: varchar("real_name", { length: 100 }),
	idCardNumber: varchar("id_card_number", { length: 18 }),
	idCardFrontUrl: text("id_card_front_url"),
	idCardBackUrl: text("id_card_back_url"),
	verificationStatus: mysqlEnum("verification_status", ['pending', 'verified', 'rejected']).default('pending'),
	verifiedAt: timestamp("verified_at", { mode: 'string' }),
	
	// 支付账号
	paymentMethod: mysqlEnum("payment_method", ["bank_card", "digital_wallet", "alipay", "wechat"]),
	
	// 银行卡
	bankName: varchar("bank_name", { length: 100 }),
	bankAccountNumber: varchar("bank_account_number", { length: 50 }),
	bankAccountName: varchar("bank_account_name", { length: 100 }),
	
	// 数字钱包
	walletNetwork: varchar("wallet_network", { length: 50 }), // TRC20, ERC20等
	digitalWalletAddress: varchar("digital_wallet_address", { length: 255 }),
	walletQrCodeUrl: text("wallet_qr_code_url"), // 钱包收款码
	
	// 支付宝
	alipayAccount: varchar("alipay_account", { length: 100 }),
	alipayAccountName: varchar("alipay_account_name", { length: 100 }), // 收款人姓名
	alipayQrCodeUrl: text("alipay_qr_code_url"), // 支付宝收款码
	
	// 微信
	wechatQrCodeUrl: text("wechat_qr_code_url"), // 微信收款码
	wechatAccountName: varchar("wechat_account_name", { length: 100 }), // 收款人姓名
	
	// 时间戳
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("idx_user_id").on(table.userId),
	index("idx_verification_status").on(table.verificationStatus),
]);

export const shippingAddresses = mysqlTable("shipping_addresses", {
	id: int().autoincrement().notNull().primaryKey(),
	userId: int("user_id").notNull(),
	
	// 地址信息
	recipientName: varchar("recipient_name", { length: 100 }).notNull(),
	recipientPhone: varchar("recipient_phone", { length: 20 }).notNull(),
	province: varchar({ length: 50 }),
	city: varchar({ length: 50 }),
	district: varchar({ length: 50 }),
	detailedAddress: text("detailed_address").notNull(),
	postalCode: varchar("postal_code", { length: 10 }),
	
	// 标记
	isDefault: tinyint("is_default").default(0).notNull(),
	label: varchar({ length: 20 }), // 家、公司、学校等
	
	// 时间戳
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("idx_user_id").on(table.userId),
	index("idx_is_default").on(table.isDefault),
]);

// 工作群表（脉动节点合作平台）
// 有限合伙企业表
export const partnerships = mysqlTable("partnerships", {
	id: int().autoincrement().primaryKey(),
	name: varchar({ length: 255 }).notNull(),
	description: text(),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

// 工作群表（关联到企业）
export const partnershipWorkGroups = mysqlTable("partnership_work_groups", {
	id: int().autoincrement().primaryKey(),
	partnershipId: int("partnership_id").notNull(),
	name: varchar({ length: 100 }).notNull(),
	description: text(),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

// 成员-企业关联表
export const partnershipMembers = mysqlTable("partnership_members", {
	id: int().autoincrement().primaryKey(),
	partnershipId: int("partnership_id").notNull(),
	userId: int("user_id").notNull(),
	role: mysqlEnum(['member', 'admin']).default('member').notNull(),
	joinedAt: timestamp("joined_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

// 成员-工作群关联表
export const partnershipWorkGroupMembers = mysqlTable("partnership_work_group_members", {
	id: int().autoincrement().primaryKey(),
	workGroupId: int("work_group_id").notNull(),
	userId: int("user_id").notNull(),
	joinedAt: timestamp("joined_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
});

// 合伙人平台看板 - 最新动态表
export const partnershipDashboardActivities = mysqlTable("partnership_dashboard_activities", {
	id: int().autoincrement().primaryKey(),
	partnershipId: int("partnership_id").notNull().default(1),
	userName: varchar("user_name", { length: 100 }).notNull(),
	action: varchar({ length: 100 }).notNull(),
	timeText: varchar("time_text", { length: 100 }).notNull(),
	sortOrder: int("sort_order").notNull().default(0),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

// 合伙人平台看板 - 预警雷达表
export const partnershipDashboardAlerts = mysqlTable("partnership_dashboard_alerts", {
	id: int().autoincrement().primaryKey(),
	partnershipId: int("partnership_id").notNull().default(1),
	type: varchar({ length: 20 }).notNull().default('warning'),
	message: text().notNull(),
	actionText: varchar("action_text", { length: 255 }).notNull().default(''),
	sortOrder: int("sort_order").notNull().default(0),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

export const workGroups = mysqlTable("work_groups", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 100 }).notNull(),
	description: text(),
	icon: text(),
	createdBy: int("created_by").notNull(),
	ownerId: int("owner_id").notNull(),
	isArchived: tinyint("is_archived").default(0).notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("idx_owner_id").on(table.ownerId),
	index("idx_created_by").on(table.createdBy),
]);

// TypeScript类型定义
export type UserProfile = typeof userProfiles.$inferSelect;
export type InsertUserProfile = typeof userProfiles.$inferInsert;
export type ShippingAddress = typeof shippingAddresses.$inferSelect;
export type InsertShippingAddress = typeof shippingAddresses.$inferInsert;
export type WorkGroup = typeof workGroups.$inferSelect;
export type InsertWorkGroup = typeof workGroups.$inferInsert;

export const ledgerBackupSettings = mysqlTable("ledger_backup_settings", {
	id: int().autoincrement().notNull(),
	ledgerId: int("ledger_id").notNull(),
	userId: int("user_id").notNull(),
	frequency: mysqlEnum(['weekly','monthly','quarterly']).notNull(),
	enabled: tinyint().default(1).notNull(),
	backupCount: int("backup_count").default(0).notNull(),
	lastBackupAt: timestamp("last_backup_at", { mode: 'string' }),
	nextBackupAt: timestamp("next_backup_at", { mode: 'string' }),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("ledger_backup_settings_ledger_id_user_id_unique").on(table.ledgerId, table.userId),
]);


// ==================== 卡券系统表 ====================

// 卡券表
export const coupons = mysqlTable("coupons", {
	id: varchar({ length: 36 }).primaryKey().notNull(),
	creatorId: varchar("creator_id", { length: 36 }).notNull(),
	title: varchar({ length: 200 }).notNull(),
	description: text(),
	templateType: varchar("template_type", { length: 50 }).default('default').notNull(),
	templateData: json("template_data"),
	validFrom: timestamp("valid_from", { mode: 'string' }).notNull(),
	validUntil: timestamp("valid_until", { mode: 'string' }).notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("coupons_creator_id_idx").on(table.creatorId),
]);

// 卡券接收记录表
export const couponRecipients = mysqlTable("coupon_recipients", {
	id: varchar({ length: 36 }).primaryKey().notNull(),
	couponId: varchar("coupon_id", { length: 36 }).notNull(),
	recipientId: varchar("recipient_id", { length: 36 }).notNull(),
	status: mysqlEnum(['unused', 'used']).default('unused').notNull(),
	receivedAt: timestamp("received_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
},
(table) => [
	index("coupon_recipients_coupon_id_idx").on(table.couponId),
	index("coupon_recipients_recipient_id_idx").on(table.recipientId),
	index("coupon_recipients_status_idx").on(table.status),
]);

// 卡券使用/核销记录表
export const couponUsage = mysqlTable("coupon_usage", {
	id: varchar({ length: 36 }).primaryKey().notNull(),
	recipientRecordId: varchar("recipient_record_id", { length: 36 }).notNull(),
	couponId: varchar("coupon_id", { length: 36 }).notNull(),
	userId: varchar("user_id", { length: 36 }).notNull(),
	usedAt: timestamp("used_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	notes: text(),
},
(table) => [
	index("coupon_usage_coupon_id_idx").on(table.couponId),
	index("coupon_usage_user_id_idx").on(table.userId),
]);

// ==================== 银行卡和数字钱包系统表 ====================

// 银行卡表
export const bankCards = mysqlTable("bank_cards", {
	id: varchar({ length: 36 }).primaryKey().notNull(),
	userId: varchar("user_id", { length: 36 }).notNull(),
	cardNumber: text("card_number").notNull(), // 加密存储
	cardHolder: text("card_holder").notNull(), // 加密存储
	bankName: varchar("bank_name", { length: 100 }).notNull(),
	cardType: mysqlEnum("card_type", ['debit', 'credit']).default('debit').notNull(),
	isDefault: tinyint("is_default").default(0).notNull(),
	notes: text(),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("bank_cards_user_id_idx").on(table.userId),
	index("bank_cards_is_default_idx").on(table.isDefault),
]);

// 数字钱包表
export const digitalWallets = mysqlTable("digital_wallets", {
	id: varchar({ length: 36 }).primaryKey().notNull(),
	userId: varchar("user_id", { length: 36 }).notNull(),
	walletType: mysqlEnum("wallet_type", ['blockchain', 'binance', 'okx', 'alipay', 'wechat', 'other']).notNull(),
	// 区块链钱包字段
	network: varchar({ length: 50 }), // TRC20, ERC20, BEP20等
	walletAddress: text("wallet_address"), // 钱包地址（加密存储）
	currency: varchar({ length: 20 }), // USDT, USDC, ETH, BTC等
	// 支付宝/微信字段
	account: text(), // 账号/手机号（加密存储）
	accountName: text("account_name"), // 账户名（加密存储）
	isDefault: tinyint("is_default").default(0).notNull(),
	notes: text(),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("digital_wallets_user_id_idx").on(table.userId),
	index("digital_wallets_is_default_idx").on(table.isDefault),
]);

// TypeScript类型定义
export type BankCard = typeof bankCards.$inferSelect;
export type InsertBankCard = typeof bankCards.$inferInsert;
export type DigitalWallet = typeof digitalWallets.$inferSelect;
export type InsertDigitalWallet = typeof digitalWallets.$inferInsert;

// ==================== 充值系统表 ====================

// 充值订单表
export const rechargeOrders = mysqlTable("recharge_orders", {
	id: int().autoincrement().notNull().primaryKey(),
	userId: int("user_id").notNull(),
	orderNo: varchar("order_no", { length: 50 }).notNull(),
	amount: decimal("amount", { precision: 20, scale: 8 }).notNull(), // 带小数的唯一金额
	currency: varchar({ length: 10 }).default('USDT').notNull(),
	network: varchar({ length: 20 }).default('TRC20').notNull(),
	walletAddress: varchar("wallet_address", { length: 255 }), // 收款钱包地址
	status: mysqlEnum(['pending', 'submitted', 'completed', 'expired', 'cancelled', 'revoked']).default('pending').notNull(),
	txnHash: varchar("txn_hash", { length: 100 }), // 交易哈希
	userTxnHash: varchar("user_txn_hash", { length: 100 }), // 用户提交的交易哈希或交易版本号，待链上验证
	paymentProofUrl: varchar("payment_proof_url", { length: 500 }), // 用户提交的付款截图，仅供异常核验
	ledgerId: int("ledger_id"), // 关联账本 ID，为空表示通用充値
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	completedAt: timestamp("completed_at", { mode: 'string' }),
	expiresAt: timestamp("expires_at", { mode: 'string' }).notNull(),
},
(table) => [
	index("recharge_orders_user_id_idx").on(table.userId),
	index("recharge_orders_order_no_idx").on(table.orderNo),
	index("recharge_orders_amount_status_idx").on(table.amount, table.status),
	index("recharge_orders_status_idx").on(table.status),
	index("recharge_orders_ledger_id_idx").on(table.ledgerId),
	index("recharge_orders_user_txn_hash_idx").on(table.userTxnHash),
]);

// 扫描器发现的链上USDT到账事件。先持久化链上证据，再决定自动匹配或管理员核对，
// 避免扫描失败、并行订单或服务重启后出现“只剩日志、无法回溯”的资金风险。
export const rechargeChainEvents = mysqlTable("recharge_chain_events", {
	id: bigint({ mode: "number" }).autoincrement().notNull().primaryKey(),
	network: varchar({ length: 20 }).notNull(),
	transactionId: varchar("transaction_id", { length: 128 }).notNull(),
	eventId: varchar("event_id", { length: 128 }).default("").notNull(),
	walletAddress: varchar("wallet_address", { length: 255 }).notNull(),
	fromAddress: varchar("from_address", { length: 255 }),
	tokenContract: varchar("token_contract", { length: 255 }),
	assetType: varchar("asset_type", { length: 255 }),
	amount: decimal({ precision: 20, scale: 8 }).notNull(),
	blockHeight: varchar("block_height", { length: 80 }),
	blockTimestamp: timestamp("block_timestamp", { mode: "string" }),
	status: mysqlEnum(["pending", "matched", "ignored"]).default("pending").notNull(),
	matchReason: varchar("match_reason", { length: 120 }),
	resolvedOrderId: int("resolved_order_id"),
	resolvedByAdminId: int("resolved_by_admin_id"),
	resolvedAt: timestamp("resolved_at", { mode: "string" }),
	firstSeenAt: timestamp("first_seen_at", { mode: "string" }).default("CURRENT_TIMESTAMP").notNull(),
	lastSeenAt: timestamp("last_seen_at", { mode: "string" }).default("CURRENT_TIMESTAMP").notNull(),
	createdAt: timestamp("created_at", { mode: "string" }).default("CURRENT_TIMESTAMP").notNull(),
	updatedAt: timestamp("updated_at", { mode: "string" }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	uniqueIndex("recharge_chain_events_network_tx_event_unique").on(table.network, table.transactionId, table.eventId),
	index("recharge_chain_events_status_seen_idx").on(table.status, table.lastSeenAt),
	index("recharge_chain_events_wallet_network_idx").on(table.walletAddress, table.network),
	index("recharge_chain_events_order_idx").on(table.resolvedOrderId),
]);

export type RechargeChainEvent = typeof rechargeChainEvents.$inferSelect;
export type InsertRechargeChainEvent = typeof rechargeChainEvents.$inferInsert;

// 余额变动记录表
export const balanceHistory = mysqlTable("balance_history", {
	id: int().autoincrement().notNull().primaryKey(),
	userId: int("user_id").notNull(),
	amount: decimal({ precision: 20, scale: 8 }).notNull(), // 变动金额（正数为增加，负数为减少）
	type: mysqlEnum(['recharge', 'consume', 'refund', 'reward', 'withdraw']).notNull(),
	relatedId: int("related_id"), // 关联订单ID
	balance: decimal({ precision: 20, scale: 8 }).notNull(), // 变动后的余额
	description: text(),
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
},
(table) => [
	index("balance_history_user_id_idx").on(table.userId),
	index("balance_history_type_idx").on(table.type),
]);

// 在users表添加balance字段（需要迁移）
// ALTER TABLE users ADD COLUMN balance DECIMAL(20, 8) DEFAULT 0 NOT NULL;

// TypeScript类型定义
export type RechargeOrder = typeof rechargeOrders.$inferSelect;
export type InsertRechargeOrder = typeof rechargeOrders.$inferInsert;
export type BalanceHistory = typeof balanceHistory.$inferSelect;
export type InsertBalanceHistory = typeof balanceHistory.$inferInsert;

// 收款地址管理表（管理员后台配置，替代环境变量）
export const walletAddresses = mysqlTable("wallet_addresses", {
	id: int().autoincrement().notNull().primaryKey(),
	address: varchar({ length: 100 }).notNull(), // 钱包地址
	network: varchar({ length: 20 }).notNull(), // 网络类型：TRC20, ERC20, BEP20
	label: varchar({ length: 50 }), // 备注名称，如"主钱包"、"备用钱包"
	enabled: tinyint().default(1).notNull(), // 是否启用：1启用 0禁用
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("wallet_addresses_network_idx").on(table.network),
	index("wallet_addresses_enabled_idx").on(table.enabled),
]);

export type WalletAddress = typeof walletAddresses.$inferSelect;
export type InsertWalletAddress = typeof walletAddresses.$inferInsert;

// 扫描器心跳记录表
export const scannerHeartbeat = mysqlTable("scanner_heartbeat", {
	id: int().autoincrement().notNull().primaryKey(),
	scannerType: varchar("scanner_type", { length: 50 }).notNull(), // 扫描器类型
	lastScanAt: timestamp("last_scan_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(), // 最后扫描时间
	scanCount: int("scan_count").default(0), // 扫描次数
	successCount: int("success_count").default(0), // 成功次数
	errorCount: int("error_count").default(0), // 错误次数
	lastError: text("last_error"), // 最后错误信息
	scannedAddresses: int("scanned_addresses").default(0), // 扫描的地址数
	foundTransactions: int("found_transactions").default(0), // 发现的交易数
	matchedOrders: int("matched_orders").default(0), // 匹配的订单数
	unmatchedTransactions: int("unmatched_transactions").default(0), // 未匹配的交易数
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("scanner_heartbeat_type_unique").on(table.scannerType),
]);

export type ScannerHeartbeat = typeof scannerHeartbeat.$inferSelect;
export type InsertScannerHeartbeat = typeof scannerHeartbeat.$inferInsert;

// ── SNT 提现功能 ──────────────────────────────────────────────────────────────

// 用户 BSC 钱包绑定表（每个用户只允许绑定一个 BEP20 地址）
export const userBscWallets = mysqlTable("user_bsc_wallets", {
	id: int().autoincrement().notNull().primaryKey(),
	userId: int("user_id").notNull().unique(),
	bscAddress: varchar("bsc_address", { length: 100 }).notNull(), // BNB Smart Chain BEP20 地址
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("user_bsc_wallets_user_id_idx").on(table.userId),
]);
export type UserBscWallet = typeof userBscWallets.$inferSelect;
export type InsertUserBscWallet = typeof userBscWallets.$inferInsert;

// SNT 提现申请表
export const sntWithdrawals = mysqlTable("snt_withdrawals", {
	id: int().autoincrement().notNull().primaryKey(),
	userId: int("user_id").notNull(),
	sntAmount: decimal("snt_amount", { precision: 20, scale: 4 }).notNull(), // 申请提现的 SNT 数量
	bscAddress: varchar("bsc_address", { length: 100 }).notNull(), // 目标 BEP20 地址
	status: mysqlEnum(['pending', 'processing', 'completed', 'rejected']).default('pending').notNull(),
	adminNote: text("admin_note"), // 管理员备注（拒绝原因等）
	txnHash: varchar("txn_hash", { length: 100 }), // 链上交易哈希
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
	updatedAt: timestamp("updated_at", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	index("snt_withdrawals_user_id_idx").on(table.userId),
	index("snt_withdrawals_status_idx").on(table.status),
]);
export type SntWithdrawal = typeof sntWithdrawals.$inferSelect;
export type InsertSntWithdrawal = typeof sntWithdrawals.$inferInsert;

// SNT 会员间划转记录表
export const sntTransfers = mysqlTable("snt_transfers", {
	id: int().autoincrement().notNull().primaryKey(),
	fromUserId: int("from_user_id").notNull(),   // 转出方
	toUserId: int("to_user_id").notNull(),         // 转入方
	sntAmount: decimal("snt_amount", { precision: 20, scale: 4 }).notNull(), // 划转 SNT 数量
	remark: varchar({ length: 200 }),              // 备注
	createdAt: timestamp("created_at", { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
},
(table) => [
	index("snt_transfers_from_user_idx").on(table.fromUserId),
	index("snt_transfers_to_user_idx").on(table.toUserId),
]);
export type SntTransfer = typeof sntTransfers.$inferSelect;
export type InsertSntTransfer = typeof sntTransfers.$inferInsert;


// ===== 奢贝美容院模块（独立文件，便于迁移）=====
export * from "./beauty-schema";

// ===== 脉动共享商盟 - 商品库模块 =====
export * from "./merchant-schema";

// ===== AB 定制账本 - 共享意见本模块 =====
export * from "./opinion-schema";

// ===== A1 定制账本 - 共享抽奖模块 =====
export * from "./lottery-schema";

// ===== 用户类型导出 =====
export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ===== AF型竞猜账本 - Polymarket数据表 =====
export const predictionEvents = mysqlTable("prediction_events", {
  id: int().autoincrement().notNull(),
  polymarketEventId: varchar({ length: 100 }).notNull(),
  polymarketMarketId: varchar({ length: 100 }).notNull(),
  coin: mysqlEnum(['BTC', 'ETH']).notNull(),
  question: text().notNull(),
  description: text(),
  outcomes: json().$type<string[]>().notNull(),
  outcomePrices: json().$type<string[]>().notNull(),
  volume: varchar({ length: 50 }),
  endDate: timestamp({ mode: 'string' }),
  imageUrl: text(),
  active: tinyint().default(1).notNull(),
  closed: tinyint().default(0).notNull(),
  syncedAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("prediction_events_coin_idx").on(table.coin),
  index("prediction_events_market_idx").on(table.polymarketMarketId),
]);

export const userPredictions = mysqlTable("user_predictions", {
  id: int().autoincrement().notNull(),
  ledgerId: int().notNull(),
  userId: int().notNull(),
  eventId: int().notNull(),
  selectedOutcome: varchar({ length: 50 }).notNull(),
  selectedIndex: int().notNull(),
  note: text(),
  createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("user_predictions_ledger_idx").on(table.ledgerId),
  index("user_predictions_user_idx").on(table.userId),
  index("user_predictions_event_idx").on(table.eventId),
]);

// AF 委托订单表
export const afOrders = mysqlTable("af_orders", {
  id: int().autoincrement().notNull(),
  ledgerId: int().notNull(),
  userId: int().notNull(),
  coin: varchar({ length: 10 }).notNull(),
  side: varchar({ length: 10 }).notNull(),
  limitPrice: varchar({ length: 50 }).notNull(),
  amount: varchar({ length: 50 }).notNull(),
  quantity: varchar({ length: 50 }).notNull(),
  status: varchar({ length: 20 }).default('pending').notNull(),
  // 原始委托价格（用户提交时的价格，管理员确认时可能修改 limit_price 为实际成交价）
  originalLimitPrice: varchar('original_limit_price', { length: 50 }),
  // 赠送订单相关字段
  isGift: tinyint('is_gift').default(0).notNull(),           // 0=普通订单, 1=赠送订单
  giftMultiplier: varchar('gift_multiplier', { length: 10 }), // 赠送倍数，如 "1.5"
  sourceOrderId: int('source_order_id'),                      // 来源订单ID（触发赠送的原始订单）
  sourceUserId: int('source_user_id'),                        // 下单人用户ID（触发赠送的人）
  sourceAmount: varchar('source_amount', { length: 50 }),     // 委托人实际投入金额（赠送订单用，显示“实际投入”）
  // 卖出相关字段（订单合并模型：不创建新卖单，在原买单上记录卖出信息）
  sellPrice: varchar('sell_price', { length: 50 }),              // 委托卖出价格
  sellQuantity: varchar('sell_quantity', { length: 50 }),        // 卖出数量
  sellAt: datetime('sell_at', { mode: 'string' }),               // 委托卖出时间
  sellConfirmedAt: datetime('sell_confirmed_at', { mode: 'string' }), // 卖出成交确认时间
  sellStatus: varchar('sell_status', { length: 20 }),            // selling=委托卖中, sold=已卖出, sell_cancelled=卖出已撤
  // 学习用模拟订单：只用于订单展示、费用演示和扫描次数演示，不参与真实钱包及账本统计
  isSimulated: tinyint('is_simulated').default(0).notNull(),
  // 模拟订单的真实历史行情展示数据（与真实扫描表隔离）
  simulationLowAt: datetime('simulation_low_at', { mode: 'string' }),
  simulationLastScanPrice: varchar('simulation_last_scan_price', { length: 50 }),
  simulationLastScanAt: datetime('simulation_last_scan_at', { mode: 'string' }),
  // 模拟订单展示编号：仅覆盖界面编号，不改动数据库主键
  simulationOrderNo: varchar('simulation_order_no', { length: 32 }),
  createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp({ mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("af_orders_ledger_idx").on(table.ledgerId),
  index("af_orders_user_idx").on(table.userId),
  index("af_orders_coin_idx").on(table.coin),
  index("af_orders_source_idx").on(table.sourceOrderId),
]);

// AF 高级委托：独立记录提交现货价、撤单保护区与管理员手动成交状态。
export const afAdvancedOrders = mysqlTable("af_advanced_orders", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),
  userId: int('user_id').notNull(),
  orderId: int('order_id').notNull(),
  coin: varchar({ length: 10 }).notNull(),
  limitPrice: decimal('limit_price', { precision: 20, scale: 8 }).notNull(),
  submittedSpotPrice: decimal('submitted_spot_price', { precision: 20, scale: 8 }).notNull(),
  amount: decimal({ precision: 20, scale: 8 }).notNull(),
  quantity: decimal({ precision: 28, scale: 8 }).notNull(),
  weeklyYieldRate: decimal('weekly_yield_rate', { precision: 10, scale: 8 }).notNull(),
  status: varchar({ length: 20 }).default('active').notNull(),
  reachedAt: datetime('reached_at', { mode: 'string' }),
  fulfilledAt: datetime('fulfilled_at', { mode: 'string' }),
  fulfilledByUserId: int('fulfilled_by_user_id'),
  fulfilledPrice: decimal('fulfilled_price', { precision: 20, scale: 8 }),
  fulfilledQuantity: decimal('fulfilled_quantity', { precision: 28, scale: 8 }),
  cancelledAt: datetime('cancelled_at', { mode: 'string' }),
  cancelledSpotPrice: decimal('cancelled_spot_price', { precision: 20, scale: 8 }),
  cancelledByUserId: int('cancelled_by_user_id'),
  cancelReason: varchar('cancel_reason', { length: 300 }),
  refundBalanceId: int('refund_balance_id'),
  freezeBalanceId: int('freeze_balance_id'),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex('af_advanced_order_unique').on(table.orderId),
  index('af_advanced_user_status_idx').on(table.ledgerId, table.userId, table.status),
  index('af_advanced_status_limit_idx').on(table.ledgerId, table.status, table.coin, table.limitPrice),
]);

// AF 无损合约收益权档位触发记录表
export const afOrderTierTriggers = mysqlTable("af_order_tier_triggers", {
  id: int().autoincrement().notNull(),
  orderId: int().notNull(),           // 关联 af_orders.id
  ledgerId: int().notNull(),
  coin: varchar({ length: 10 }).notNull(),
  buyPrice: varchar({ length: 50 }).notNull(),   // 买入委托价格（基准价）
  tier: int().notNull(),              // 档位编号 1~9（1=跌10%，2=跌20%...）
  triggerPrice: varchar({ length: 50 }).notNull(), // 触发时的价格
  triggeredAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(), // 触发时间
  createdAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
}, (table) => [
  index("af_tier_order_idx").on(table.orderId),
  index("af_tier_ledger_idx").on(table.ledgerId),
]);

// AF 无损合约价格扫描记录（记录每次4小时扫描的最低价）
export const afPriceScanLogs = mysqlTable("af_price_scan_logs", {
  id: int().autoincrement().notNull(),
  coin: varchar({ length: 10 }).notNull(),
  symbol: varchar({ length: 20 }).notNull(),       // 如 ETHUSDT
  scanFrom: timestamp({ mode: 'string' }).notNull(), // 扫描区间开始
  scanTo: timestamp({ mode: 'string' }).notNull(),   // 扫描区间结束
  lowPrice: varchar({ length: 50 }).notNull(),       // 区间最低价
  scannedAt: timestamp({ mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
}, (table) => [
  index("af_scan_coin_idx").on(table.coin),
]);

// AG 型定制账本：图片提示词库
// 每条记录 = 一张图片 + 对应的提示词文字
export const agPromptImages = mysqlTable("ag_prompt_images", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),              // 所属AG账本ID
  imageUrl: varchar('image_url', { length: 500 }).notNull(), // 图片URL（COS存储）
  imageKey: varchar('image_key', { length: 500 }).notNull(), // COS key（用于删除）
  promptText: text('prompt_text'),                   // 提示词文字（可为空）
  title: varchar('title', { length: 200 }),          // 可选标题
  tags: text('tags'),                                // 标签（JSON数组字符串）
  author: varchar('author', { length: 100 }),        // 来源作者
  uploadedBy: int('uploaded_by').default(1).notNull(), // 上传者用户ID
  sortOrder: int('sort_order').default(0).notNull(), // 排序权重（越大越靠前）
  deletedAt: timestamp('deleted_at', { mode: 'string' }),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("ag_prompt_ledger_idx").on(table.ledgerId),
  index("ag_prompt_uploader_idx").on(table.uploadedBy),
  index("ag_prompt_deleted_idx").on(table.deletedAt),
]);

// AG 型数据源配置表（管理同步来源）
export const agSyncSources = mysqlTable("ag_sync_sources", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),
  name: varchar('name', { length: 100 }).notNull(),
  apiUrl: varchar('api_url', { length: 500 }).notNull(),
  modelName: varchar('model_name', { length: 100 }),
  syncRule: text('sync_rule'),
  status: varchar('status', { length: 20 }).default('active').notNull(),
  lastMaxId: int('last_max_id').default(0).notNull(),
  totalSynced: int('total_synced').default(0).notNull(),
  lastSyncedAt: timestamp('last_synced_at', { mode: 'string' }),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("ag_sync_sources_ledger_idx").on(table.ledgerId),
]);

// AG 型同步日志表（记录每次同步结果）
export const agSyncLogs = mysqlTable("ag_sync_logs", {
  id: int().autoincrement().notNull(),
  sourceId: int('source_id').notNull(),
  ledgerId: int('ledger_id').notNull(),
  status: varchar('status', { length: 20 }).notNull(),
  newCount: int('new_count').default(0).notNull(),
  skipCount: int('skip_count').default(0).notNull(),
  maxIdBefore: int('max_id_before').default(0).notNull(),
  maxIdAfter: int('max_id_after').default(0).notNull(),
  durationMs: int('duration_ms').default(0).notNull(),
  errorMsg: text('error_msg'),
  triggeredBy: int('triggered_by'),
  triggeredByName: varchar('triggered_by_name', { length: 100 }),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
}, (table) => [
  index("ag_sync_logs_source_idx").on(table.sourceId),
  index("ag_sync_logs_ledger_idx").on(table.ledgerId),
]);


// 资方资产订单表（管理员为资金方用户手动配置的资产记录）
export const funderAssetOrders = mysqlTable("funder_asset_orders", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),                    // 所属账本ID
  userId: int('user_id').notNull(),                        // 资金方用户ID
  coin: varchar({ length: 10 }).notNull(),                 // 币种：BTC / ETH / USDT 等
  amount: varchar({ length: 50 }).notNull(),               // 投入金额（USDT计价）
  quantity: varchar({ length: 50 }),                       // 币种数量（如 0.5 BTC）
  startAt: datetime('start_at', { mode: 'string' }),       // 开始时间
  endAt: datetime('end_at', { mode: 'string' }),           // 结束时间（可选）
  // 利息协议
  interestType: varchar('interest_type', { length: 20 }),  // 利息类型：fixed=固定利率, floating=浮动利率, none=无利息
  interestRate: varchar('interest_rate', { length: 20 }),  // 年化利率（如 "12" 表示12%）
  interestNote: text('interest_note'),                     // 利息协议备注
  // 分成协议
  profitShareType: varchar('profit_share_type', { length: 20 }), // 分成类型：fixed_ratio=固定比例, tiered=阶梯, none=无分成
  profitShareRate: varchar('profit_share_rate', { length: 20 }), // 分成比例（如 "30" 表示30%）
  profitShareNote: text('profit_share_note'),              // 分成协议备注
  // 状态
  status: varchar({ length: 20 }).default('active').notNull(), // active=进行中, settled=已结算, cancelled=已取消
  adminNote: text('admin_note'),                           // 管理员备注
  createdBy: int('created_by').notNull(),                  // 创建人（管理员）
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("funder_asset_ledger_idx").on(table.ledgerId),
  index("funder_asset_user_idx").on(table.userId),
  index("funder_asset_coin_idx").on(table.coin),
  index("funder_asset_status_idx").on(table.status),
]);


// ========== AH 账本：公司（企业客户）表 ==========
export const ahCompanies = mysqlTable("ah_companies", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),           // 关联的AH账本ID
  name: varchar({ length: 200 }).notNull(),        // 公司名称
  contactName: varchar('contact_name', { length: 100 }), // 联系人姓名
  contactPhone: varchar('contact_phone', { length: 50 }), // 联系人电话
  taxId: varchar('tax_id', { length: 100 }),       // 税号
  address: text(),                                  // 公司地址
  note: text(),                                     // 备注
  clientUserId: int('client_user_id'),             // 关联的客户用户ID（ledger_members中role=client的用户）
  status: varchar({ length: 20 }).default('active').notNull(), // active=活跃, inactive=停用
  createdBy: int('created_by').notNull(),           // 创建人（管理员）
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("ah_company_ledger_idx").on(table.ledgerId),
  index("ah_company_client_idx").on(table.clientUserId),
]);

// ========== AH 账本：报税授权记录表 ==========
export const ahTaxAuthorizations = mysqlTable("ah_tax_authorizations", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),            // 关联的AH账本ID
  companyId: int('company_id').notNull(),           // 关联的公司ID
  // 报税周期：每月15号报上个月的税
  taxPeriod: varchar('tax_period', { length: 20 }).notNull(), // 报税期间，格式 "2026-03" 表示报2026年3月的税
  dueDate: varchar('due_date', { length: 20 }).notNull(),     // 截止日期，格式 "2026-04-15"
  // 授权状态
  status: varchar({ length: 20 }).default('pending').notNull(), // pending=待授权, authorized=已授权, filed=已申报, expired=已过期
  authorizedBy: int('authorized_by'),              // 授权人（客户用户ID）
  authorizedAt: timestamp('authorized_at', { mode: 'string' }), // 授权时间
  // 申报信息
  filedBy: int('filed_by'),                        // 申报人（管理员用户ID）
  filedAt: timestamp('filed_at', { mode: 'string' }), // 申报时间
  filedNote: text('filed_note'),                   // 申报备注
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("ah_tax_auth_ledger_idx").on(table.ledgerId),
  index("ah_tax_auth_company_idx").on(table.companyId),
  index("ah_tax_auth_period_idx").on(table.taxPeriod),
  index("ah_tax_auth_status_idx").on(table.status),
]);

// ========== AH 账本：公司-用户绑定关系表 ==========
// 一个用户可以绑定到多家公司（一人任职多家公司）
// 一家公司可以绑定多个用户
export const ahCompanyMembers = mysqlTable("ah_company_members", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),              // 关联的AH账本ID
  companyId: int('company_id').notNull(),             // 关联的公司ID
  userId: int('user_id').notNull(),                   // 绑定的用户ID
  role: varchar({ length: 20 }).default('client').notNull(), // 在公司中的角色：client=客户, employee=企业员工
  status: varchar({ length: 20 }).default('active').notNull(), // active=活跃, inactive=停用
  addedBy: int('added_by').notNull(),                 // 添加人（管理员用户ID）
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("ah_cm_ledger_idx").on(table.ledgerId),
  index("ah_cm_company_idx").on(table.companyId),
  index("ah_cm_user_idx").on(table.userId),
  index("ah_cm_company_user_idx").on(table.companyId, table.userId),
]);

// ========== QQ 在线人数记录表 ==========
export const qqOnlineRecords = mysqlTable("qq_online_records", {
  id: int().autoincrement().notNull(),
  issueNo: bigint('issue_no', { mode: 'number' }).notNull(),           // 期号，格式 YYYYMMDDHHII
  onlineTime: varchar('online_time', { length: 20 }).notNull(),        // 统计时间，如 2026-03-23 01:23:01
  onlineNum: bigint('online_num', { mode: 'number' }).notNull(),       // 在线人数
  onlineChange: int('online_change').default(0).notNull(),             // 与上期波动值
  last1: tinyint('last1').notNull(),                                   // 末1位
  last2: tinyint('last2').notNull(),                                   // 末2位
  last3: smallint('last3').notNull(),                                  // 末3位
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
}, (table) => [
  index("qq_online_created_idx").on(table.createdAt),
]);

// ========== cTrader OAuth Token 存储表 ==========
export const ctraderTokens = mysqlTable("ctrader_tokens", {
  id: int().autoincrement().notNull(),
  userId: int('user_id').notNull(),
  accessToken: text('access_token').notNull(),
  refreshToken: text('refresh_token').notNull(),
  expiresAt: timestamp('expires_at', { mode: 'date' }),
  ctidAccountId: bigint('ctid_account_id', { mode: 'number' }),
  createdAt: timestamp('created_at', { mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
  index("ct_user_idx").on(table.userId),
]);

// ========== 黄金历史日K线数据表（XAUUSD，来源：美联储FRED / 新浪财经）==========
export const goldDailyKline = mysqlTable("gold_daily_kline", {
  id: int().autoincrement().notNull(),
  tradeDate: varchar('trade_date', { length: 10 }).notNull(),
  open: decimal('open', { precision: 10, scale: 4 }),
  high: decimal('high', { precision: 10, scale: 4 }),
  low: decimal('low', { precision: 10, scale: 4 }),
  close: decimal('close', { precision: 10, scale: 4 }).notNull(),
  volume: bigint('volume', { mode: 'number' }).default(0),
  source: varchar('source', { length: 20 }).default('FRED'),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
}, (table) => [
  uniqueIndex("gold_date_uniq").on(table.tradeDate),
  index("gold_date_idx").on(table.tradeDate),
]);

// ========== 加密货币竞猜下单表（行情评估Tab）==========
// 用户对明日涨跌方向及幅度区间下注，1U = 1优
export const cryptoBets = mysqlTable("crypto_bets", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),           // 所属账本ID
  userId: int('user_id').notNull(),               // 下注用户ID
  coin: varchar({ length: 10 }).notNull(),        // BTC / ETH / SOL
  direction: varchar({ length: 10 }).notNull(),   // 'up' | 'down'
  rangeIndex: int('range_index').notNull(),       // 区间档位 0~11（≥0%<1% ~ ≥11%<12%）
  rangeLabel: varchar('range_label', { length: 20 }).notNull(), // 如 "≥0%<1%"
  betAmount: decimal('bet_amount', { precision: 20, scale: 8 }).notNull(), // 下注U数
  odds: decimal('odds', { precision: 10, scale: 4 }).notNull(),            // 赔率（含本金）
  expectedReturn: decimal('expected_return', { precision: 20, scale: 8 }).notNull(), // 预期获得U数
  houseEdge: decimal('house_edge', { precision: 5, scale: 4 }).notNull(), // 庄家优势（如0.20）
  probability: decimal('probability', { precision: 10, scale: 6 }).notNull(), // 历史概率
  // 结算相关
  status: varchar({ length: 20 }).default('pending').notNull(), // pending=待结算, won=中奖, lost=未中, cancelled=已取消
  settledAt: timestamp('settled_at', { mode: 'string' }),       // 结算时间
  actualChangePct: decimal('actual_change_pct', { precision: 10, scale: 4 }), // 实际涨跌幅（结算时填入）
  settleNote: text('settle_note'),                              // 结算备注
  // 元数据
  targetDate: varchar('target_date', { length: 10 }).notNull(), // 预测的目标日期 YYYY-MM-DD（通常是明天）
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("crypto_bets_ledger_idx").on(table.ledgerId),
  index("crypto_bets_user_idx").on(table.userId),
  index("crypto_bets_coin_idx").on(table.coin),
  index("crypto_bets_status_idx").on(table.status),
  index("crypto_bets_target_date_idx").on(table.targetDate),
]);

// ========== 52号账本：订单参与方（多视角订单）==========
// 同一订单可以有多个参与方，每个参与方只看到自己角色对应的利率/佣金
export const funderOrderParticipants = mysqlTable("funder_order_participants", {
  id: int().autoincrement().notNull(),
  orderId: int('order_id').notNull(),              // 关联的 funder_asset_orders.id
  ledgerId: int('ledger_id').notNull(),            // 冗余字段，方便权限校验
  role: varchar({ length: 20 }).notNull(),         // 角色：funder=资金方, borrower=借款人, broker=中间人
  contactName: varchar('contact_name', { length: 100 }).notNull(), // 参与方姓名
  contactPhone: varchar('contact_phone', { length: 50 }),          // 联系电话（可选）
  rate: varchar({ length: 20 }),                   // 该角色看到的利率/佣金率（如 "9" 表示9%）
  rateLabel: varchar('rate_label', { length: 50 }), // 利率标签（如 "年化利率"、"综合利率"、"介绍费"）
  amount: varchar({ length: 50 }),                 // 该角色对应的金额（可选，如本金）
  note: text(),                                    // 该角色可见的备注
  sortOrder: int('sort_order').default(0),         // 排序权重
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("fop_order_idx").on(table.orderId),
  index("fop_ledger_idx").on(table.ledgerId),
  index("fop_role_idx").on(table.role),
]);

// ========== ETH 持仓计算档位表 ==========
// 每个账本的 ETH 持仓计划和实际买入量，按价格档位存储
export const ethPositionLevels = mysqlTable("eth_position_levels", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),
  userId: int('user_id').notNull().default(0),
  price: int('price').notNull(),
  plannedQty: decimal('planned_qty', { precision: 18, scale: 8 }).default('0').notNull(),
  actualQty: decimal('actual_qty', { precision: 18, scale: 8 }).default('0').notNull(),
  baseQty: decimal('base_qty', { precision: 18, scale: 8 }).default('0').notNull(),     // 底仓数量
  tacticalQty: decimal('tactical_qty', { precision: 18, scale: 8 }).default('0').notNull(), // 机动仓数量
  baseNotes: text('base_notes'),       // 底仓备注（JSON字符串，格式：[{text,time}]）
  tacticalNotes: text('tactical_notes'), // 机动仓备注（JSON字符串，格式：[{text,time}]）
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
}, (table) => [
  uniqueIndex("eth_pos_ledger_user_price_uniq").on(table.ledgerId, table.userId, table.price),
  index("eth_pos_ledger_idx").on(table.ledgerId),
  index("eth_pos_user_idx").on(table.userId),
]);

// ========== ETH 持仓计算全局设置表 ==========
// 每个账本一行，存储目标止盈利润（人民币）和自定义汇率
export const ethPositionSettings = mysqlTable("eth_position_settings", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),
  userId: int('user_id').notNull().default(0),
  targetProfitCny: decimal('target_profit_cny', { precision: 18, scale: 2 }).default('0').notNull(),
  cnyRate: decimal('cny_rate', { precision: 10, scale: 4 }).default('7.2800').notNull(),
  targetEthQty: decimal('target_eth_qty', { precision: 18, scale: 8 }).default('0').notNull(),
  strategyRatio: int('strategy_ratio').default(50).notNull(), // 策略持仓占比 0-100，战略持仓 = 100 - strategyRatio
  priceStep: int('price_step').default(50).notNull(), // 档位粒度：20/50/100/200
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
}, (table) => [
  uniqueIndex("eth_settings_ledger_user_uniq").on(table.ledgerId, table.userId),
  index("eth_settings_user_idx").on(table.userId),
]);

// ========== ETH 持仓修改日志表 ==========
// 记录每次修改已买量或计划量的详细日志，支持用户编辑备注和删除
export const ethPositionChangeLogs = mysqlTable("eth_position_change_logs", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),
  userId: int('user_id').notNull().default(0),
  price: int('price').notNull(),                                          // 档位价格
  changeType: mysqlEnum('change_type', ['actual', 'planned', 'notes']).notNull(),   // 修改类型：已买/计划/备注
  oldValue: decimal('old_value', { precision: 18, scale: 8 }).notNull(), // 修改前的值
  newValue: decimal('new_value', { precision: 18, scale: 8 }).notNull(), // 修改后的值
  note: text('note').notNull(),           // 用户可编辑的备注（notes类型时存储完整JSON）
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("eth_log_ledger_idx").on(table.ledgerId),
  index("eth_log_user_idx").on(table.userId),
  index("eth_log_ledger_user_price_idx").on(table.ledgerId, table.userId, table.price),
]);

export type EthPositionChangeLog = typeof ethPositionChangeLogs.$inferSelect;
export type InsertEthPositionChangeLog = typeof ethPositionChangeLogs.$inferInsert;

// ========== AF 资金费率设置表 ==========
// 每个用户在每个账本的「自动转资金费率」开关状态
export const afFundingRateSettings = mysqlTable("af_funding_rate_settings", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),
  userId: int('user_id').notNull(),
  enabled: tinyint('enabled').default(0).notNull(),  // 0=关闭, 1=开启
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("af_fr_settings_ledger_user_uniq").on(table.ledgerId, table.userId),
  index("af_fr_settings_ledger_idx").on(table.ledgerId),
  index("af_fr_settings_user_idx").on(table.userId),
]);
export type AfFundingRateSetting = typeof afFundingRateSettings.$inferSelect;

// ========== AF 资金费率日志表 ==========
// 每小时结算一次，记录每次产生的资金费率金额
export const afFundingRateLogs = mysqlTable("af_funding_rate_logs", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),
  userId: int('user_id').notNull(),
  balanceSnapshot: decimal('balance_snapshot', { precision: 20, scale: 8 }).notNull(),
  amount: decimal('amount', { precision: 20, scale: 8 }).notNull(),
  totalAccumulated: decimal('total_accumulated', { precision: 20, scale: 8 }).notNull(),
  annualRate: decimal('annual_rate', { precision: 8, scale: 4 }).default('0.1200').notNull(),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
}, (table) => [
  index("af_fr_logs_ledger_user_idx").on(table.ledgerId, table.userId),
  index("af_fr_logs_created_idx").on(table.createdAt),
]);
export type AfFundingRateLog = typeof afFundingRateLogs.$inferSelect;


// ========== 宠物氢氧健康舱平台 ==========

// 用户宠物平台角色表（管理员分配）
export const petUserRoles = mysqlTable("pet_user_roles", {
  id: int().autoincrement().notNull(),
  userId: int('user_id').notNull(),
  role: mysqlEnum('role', ['manufacturer', 'investor', 'promoter', 'petshop']).notNull(),
  // 角色说明：manufacturer=厂家, investor=投资人, promoter=地推, petshop=宠物店
  remark: varchar('remark', { length: 200 }),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("pet_user_roles_user_uniq").on(table.userId),
  index("pet_user_roles_role_idx").on(table.role),
]);
export type PetUserRole = typeof petUserRoles.$inferSelect;

// 宠物氢氧健康舱机器表
export const petMachines = mysqlTable("pet_machines", {
  id: int().autoincrement().notNull(),
  machineNo: varchar('machine_no', { length: 50 }).notNull(),  // 机器编号
  name: varchar('name', { length: 100 }),                       // 机器名称/备注
  petshopUserId: int('petshop_user_id'),                        // 所在宠物店用户ID
  petshopName: varchar('petshop_name', { length: 100 }),        // 宠物店名称（冗余）
  investorUserId: int('investor_user_id'),                      // 关联投资人用户ID
  promoterUserId: int('promoter_user_id'),                      // 关联地推用户ID
  manufacturerUserId: int('manufacturer_user_id'),              // 关联厂家用户ID
  // 分润比例（百分比，如 40 表示 40%）
  petshopRatio: decimal('petshop_ratio', { precision: 5, scale: 2 }).default('40.00'),
  investorRatio: decimal('investor_ratio', { precision: 5, scale: 2 }).default('35.00'),
  promoterRatio: decimal('promoter_ratio', { precision: 5, scale: 2 }).default('10.00'),
  manufacturerRatio: decimal('manufacturer_ratio', { precision: 5, scale: 2 }).default('15.00'),
  status: mysqlEnum('status', ['active', 'inactive', 'maintenance']).default('active').notNull(),
  installDate: varchar('install_date', { length: 20 }),         // 安装日期
  address: varchar('address', { length: 200 }),                 // 地址
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("pet_machines_no_uniq").on(table.machineNo),
  index("pet_machines_petshop_idx").on(table.petshopUserId),
  index("pet_machines_investor_idx").on(table.investorUserId),
  index("pet_machines_promoter_idx").on(table.promoterUserId),
]);
export type PetMachine = typeof petMachines.$inferSelect;

// 宠物机器每日营业记录表
export const petDailyRecords = mysqlTable("pet_daily_records", {
  id: int().autoincrement().notNull(),
  machineId: int('machine_id').notNull(),
  recordDate: varchar('record_date', { length: 10 }).notNull(),  // 日期 YYYY-MM-DD
  revenue: decimal('revenue', { precision: 12, scale: 2 }).default('0.00').notNull(),  // 当日营业额
  // 各方分润（根据比例自动计算，也可手动覆盖）
  petshopProfit: decimal('petshop_profit', { precision: 12, scale: 2 }).default('0.00'),
  investorProfit: decimal('investor_profit', { precision: 12, scale: 2 }).default('0.00'),
  promoterProfit: decimal('promoter_profit', { precision: 12, scale: 2 }).default('0.00'),
  manufacturerProfit: decimal('manufacturer_profit', { precision: 12, scale: 2 }).default('0.00'),
  remark: varchar('remark', { length: 200 }),
  createdBy: int('created_by'),  // 录入人用户ID
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("pet_daily_records_machine_date_uniq").on(table.machineId, table.recordDate),
  index("pet_daily_records_machine_idx").on(table.machineId),
  index("pet_daily_records_date_idx").on(table.recordDate),
]);
export type PetDailyRecord = typeof petDailyRecords.$inferSelect;

// ========== AJ型定制账本：企业信息表 ==========
export const ajCompanies = mysqlTable("aj_companies", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),
  name: varchar('name', { length: 100 }).notNull(),
  taxNo: varchar('tax_no', { length: 50 }),
  address: varchar('address', { length: 200 }),
  phone: varchar('phone', { length: 50 }),
  bankName: varchar('bank_name', { length: 100 }),
  bankAccount: varchar('bank_account', { length: 100 }),
  remark: varchar('remark', { length: 300 }),
  createdBy: int('created_by').notNull(),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  index("aj_companies_ledger_idx").on(table.ledgerId),
]);
export type AjCompany = typeof ajCompanies.$inferSelect;

// ========== AJ型定制账本：业务员-企业访问权限表 ==========
export const ajCompanyAccess = mysqlTable("aj_company_access", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),
  companyId: int('company_id').notNull(),
  userId: int('user_id').notNull(),
  // accessType: 'funder'=资方（可查看企业报销汇总），'worker'=劳方（可提交报销）
  // 同一人可同时拥有两种权限（两条记录）
  accessType: varchar('access_type', { length: 20 }).default('worker').notNull(),
  isEnabled: tinyint('is_enabled').default(0).notNull(),
  enabledBy: int('enabled_by'),
  enabledAt: timestamp('enabled_at', { mode: 'string' }),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
  // 唯一索引包含 accessType，同一人可同时有资方和劳方两条记录
  uniqueIndex("aj_company_access_uniq").on(table.companyId, table.userId, table.accessType),
  index("aj_company_access_ledger_idx").on(table.ledgerId),
  index("aj_company_access_user_idx").on(table.userId),
]);
export type AjCompanyAccess = typeof ajCompanyAccess.$inferSelect;

// ========== AJ型定制账本：劳方签约记录表 ==========
export const ajContracts = mysqlTable("aj_contracts", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),
  userId: int('user_id').notNull(),
  realName: varchar('real_name', { length: 50 }).notNull(),
  idCard: varchar('id_card', { length: 30 }).notNull(),
  bankName: varchar('bank_name', { length: 100 }),
  bankAccount: varchar('bank_account', { length: 100 }).notNull(),
  signatureUrl: varchar('signature_url', { length: 500 }),
  signedAt: timestamp('signed_at', { mode: 'date' }).defaultNow().notNull(),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
}, (table) => [
  uniqueIndex("aj_contracts_ledger_user_uniq").on(table.ledgerId, table.userId),
  index("aj_contracts_ledger_idx").on(table.ledgerId),
]);
export type AjContract = typeof ajContracts.$inferSelect;

// ========== AJ型定制账本：备份额外邮箱表 ==========
export const ajBackupEmails = mysqlTable("aj_backup_emails", {
  id: int().autoincrement().notNull(),
  ledgerId: int('ledger_id').notNull(),
  userId: int('user_id').notNull(),
  email: varchar('email', { length: 200 }).notNull(),
  label: varchar('label', { length: 50 }),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
}, (table) => [
  index("aj_backup_emails_ledger_user_idx").on(table.ledgerId, table.userId),
]);
export type AjBackupEmail = typeof ajBackupEmails.$inferSelect;

// ========== 世界杯赔率追踪 ==========
// 每次抓取记录一条快照，存储48支球队的赔率
export const wcOddsSnapshots = mysqlTable("wc_odds_snapshots", {
  id: int().autoincrement().notNull(),
  fetchedAt: timestamp('fetched_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  source: varchar('source', { length: 100 }).default('wc-2026.com').notNull(),
  teamCount: int('team_count').default(0).notNull(),
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
}, (table) => [
  index("wc_odds_snapshots_fetched_at_idx").on(table.fetchedAt),
]);
export type WcOddsSnapshot = typeof wcOddsSnapshots.$inferSelect;

// 每次快照中每支球队的赔率明细
export const wcOddsRecords = mysqlTable("wc_odds_records", {
  id: int().autoincrement().notNull(),
  snapshotId: int('snapshot_id').notNull(),
  rank: int('rank').notNull(),                          // 排名
  teamName: varchar('team_name', { length: 50 }).notNull(), // 球队名（中文）
  teamCode: varchar('team_code', { length: 10 }),       // 国家代码（如 ES, FR）
  pinnacleOdds: decimal('pinnacle_odds', { precision: 10, scale: 2 }), // Pinnacle赔率
  williamHillOdds: decimal('william_hill_odds', { precision: 10, scale: 2 }), // WH赔率
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
}, (table) => [
  index("wc_odds_records_snapshot_idx").on(table.snapshotId),
  index("wc_odds_records_team_idx").on(table.teamName),
]);
export type WcOddsRecord = typeof wcOddsRecords.$inferSelect;

// ========== 世界杯投注订单 ==========
export const wcOrders = mysqlTable("wc_orders", {
  id: int().autoincrement().notNull(),
  userId: int('user_id').notNull(),                         // 下单人 ID
  teamName: varchar('team_name', { length: 50 }).notNull(), // 球队名（中文）
  teamCode: varchar('team_code', { length: 10 }),           // 国家代码
  snapshotId: int('snapshot_id').notNull(),                 // 对应赔率快照 ID
  pinnacleOdds: decimal('pinnacle_odds', { precision: 10, scale: 2 }).notNull(), // 下单时 Pinnacle 赔率
  amount: decimal('amount', { precision: 15, scale: 2 }).notNull(),              // 投注金额
  potentialReturn: decimal('potential_return', { precision: 15, scale: 2 }).notNull(), // 潜在回报 = 金额 × 赔率
  // status: pending=进行中, won=中奖, lost=未中, revoked=已撤销, deleted=已删除
  status: mysqlEnum('status', ['pending', 'won', 'lost', 'revoked', 'deleted']).default('pending').notNull(),
  currency: mysqlEnum('currency', ['CNY', 'USDT']).default('USDT').notNull(), // 投注货币
  bonusAmount: decimal('bonus_amount', { precision: 15, scale: 2 }), // 实际奖金（won 时填入）
  note: text('note'),                                       // 备注
  createdAt: timestamp('created_at', { mode: 'string' }).default('CURRENT_TIMESTAMP').notNull(),
  settledAt: timestamp('settled_at', { mode: 'string' }),
  deletedAt: timestamp('deleted_at', { mode: 'string' }), // 软删除时间戳
}, (table) => [
  index("wc_orders_user_id_idx").on(table.userId),
  index("wc_orders_team_name_idx").on(table.teamName),
  index("wc_orders_snapshot_id_idx").on(table.snapshotId),
  index("wc_orders_status_idx").on(table.status),
  index("wc_orders_created_at_idx").on(table.createdAt),
]);
export type WcOrder = typeof wcOrders.$inferSelect;

// ─── 米伴子项目：购物车表 ─────────────────────────────────────────────────────
export const mibanCartItems = mysqlTable("miban_cart_items", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  sessionId: varchar("sessionId", { length: 64 }),
  riceId: varchar("riceId", { length: 32 }).notNull(),
  riceName: varchar("riceName", { length: 64 }).notNull(),
  weightJin: decimal("weightJin", { precision: 8, scale: 2 }).notNull(),
  pricePerJin: decimal("pricePerJin", { precision: 8, scale: 2 }).notNull(),
  ratio: int("ratio").notNull(),
  recipeId: varchar("recipeId", { length: 64 }),
  recipeName: varchar("recipeName", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type CartItem = typeof mibanCartItems.$inferSelect;
export type InsertCartItem = typeof mibanCartItems.$inferInsert;

// ─── 米伴子项目：收藏配方表 ───────────────────────────────────────────────────
export const mibanSavedRecipes = mysqlTable("miban_saved_recipes", {
  id: int("id").primaryKey().autoincrement(),
  userId: varchar("userId", { length: 128 }).notNull(),
  recipeName: varchar("recipeName", { length: 100 }).notNull(),
  purpose: varchar("purpose", { length: 20 }).notNull().default("rice"),
  preferences: text("preferences").notNull().default("[]"),
  aiReason: text("aiReason"),
  items: text("items").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type SavedRecipe = typeof mibanSavedRecipes.$inferSelect;
export type InsertSavedRecipe = typeof mibanSavedRecipes.$inferInsert;

// ===== 米伴子项目表定义（补充） =====

// ─── 米种百科表 ─────────────────────────────────────────────────────────────
export const mibanRiceVarieties = mysqlTable("miban_rice_varieties", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 64 }).notNull(),
  category: varchar("category", { length: 32 }).notNull(),
  subCategory: varchar("subCategory", { length: 32 }),
  origin: varchar("origin", { length: 64 }),
  pricePerJin: decimal("pricePerJin", { precision: 8, scale: 2 }).notNull(),
  giValue: int("giValue"),
  sugarLevel: varchar("sugarLevel", { length: 16 }),
  fiberLevel: varchar("fiberLevel", { length: 16 }),
  proteinLevel: varchar("proteinLevel", { length: 16 }),
  taste: varchar("taste", { length: 64 }),
  suitableFor: text("suitableFor"),
  healthTags: text("healthTags"),
  description: text("description"),
  colorHex: varchar("colorHex", { length: 8 }),
  colorName: varchar("colorName", { length: 32 }),
  img: varchar("img", { length: 255 }),
  stock: int("stock").default(9999),
  isActive: boolean("isActive").default(true).notNull(),
  sortOrder: int("sortOrder").default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// ─── 预设配方表 ─────────────────────────────────────────────────────────────
export const mibanPresetRecipes = mysqlTable("miban_preset_recipes", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 64 }).notNull(),
  description: text("description"),
  purpose: varchar("purpose", { length: 32 }),
  ingredients: text("ingredients").notNull(),
  healthTags: text("healthTags"),
  isActive: boolean("isActive").default(true).notNull(),
  sortOrder: int("sortOrder").default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// ─── 用户健康档案表 ──────────────────────────────────────────────────────────
export const mibanHealthProfiles = mysqlTable("miban_health_profiles", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  age: int("age"),
  gender: mysqlEnum("gender", ["male", "female", "other"]),
  weight: decimal("weight", { precision: 5, scale: 1 }),
  height: decimal("height", { precision: 5, scale: 1 }),
  bloodSugar: mysqlEnum("bloodSugar", ["normal", "prediabetes", "diabetes"]),
  bloodPressure: mysqlEnum("bloodPressure", ["normal", "high", "low"]),
  dietGoal: mysqlEnum("dietGoal", ["lose_weight", "gain_muscle", "maintain", "health"]),
  allergies: text("allergies"),
  healthConditions: text("healthConditions"),
  aiProfile: text("aiProfile"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// ─── 用户自定义配方表 ────────────────────────────────────────────────────────
export const mibanUserRecipes = mysqlTable("miban_user_recipes", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 64 }).notNull(),
  ingredients: json("ingredients").$type<Array<{
    riceId: number;
    name: string;
    percentage: number;
    colorHex: string;
  }>>().notNull(),
  totalPricePerJin: decimal("totalPricePerJin", { precision: 8, scale: 2 }),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// ─── 订单表 ──────────────────────────────────────────────────────────────────
export { mibanD28LogisticsWork } from "./miban-architecture-d28-schema";
export const mibanOrders = mysqlTable("miban_orders", {
  id: int("id").autoincrement().primaryKey(),
  orderNo: varchar("orderNo", { length: 32 }).notNull().unique(),
  userId: int("userId").notNull(),
  recipeName: varchar("recipeName", { length: 64 }),
  ingredients: json("ingredients").$type<Array<{
    riceId: number;
    name: string;
    percentage: number;
    colorHex: string;
    weightJin: number;
  }>>().notNull(),
  totalWeightJin: decimal("totalWeightJin", { precision: 8, scale: 1 }).notNull(),
  totalPrice: decimal("totalPrice", { precision: 10, scale: 2 }).notNull(),
  status: mysqlEnum("status", ["pending", "confirmed", "packing", "shipped", "delivered", "cancelled"]).default("pending").notNull(),
  receiverName: varchar("receiverName", { length: 64 }),
  receiverPhone: varchar("receiverPhone", { length: 20 }),
  receiverAddress: text("receiverAddress"),
  trackingNo: varchar("trackingNo", { length: 64 }),
  trackingCompany: varchar("trackingCompany", { length: 32 }),
  userNote: text("userNote"),
  adminNote: text("adminNote"),
  productImg: varchar("productImg", { length: 512 }),
  // 钱包扣款记录（用于退款原路返还）
  walletDeductCny: decimal("walletDeductCny", { precision: 10, scale: 2 }).default("0"),
  walletDeductUsdt: decimal("walletDeductUsdt", { precision: 18, scale: 8 }).default("0"),
  usdtCnyRateAtOrder: decimal("usdtCnyRateAtOrder", { precision: 10, scale: 4 }).default("0"),
  shippedAt: timestamp("shippedAt", { mode: 'string' }),                          // 发货时间
  autoConfirmAt: timestamp("autoConfirmAt", { mode: 'string' }),                    // 自动确认收货时间（发货后30天）
  confirmedAt: timestamp("confirmedAt", { mode: 'string' }),                        // 站内确认时间，非承运商签收
  receiptSource: varchar("receiptSource", { length: 16 }), // 新确认buyer/expiry；历史NULL不猜
  receiptConfirmedAtMs: bigint("receiptConfirmedAtMs", { mode: "number", unsigned: true }),
  commissionTrigger: varchar("commission_trigger", { length: 32 }),  // 佣金触发时机快照：order_placed/order_confirmed
  // 订阅计划字段
  subscriptionGroupId: varchar("subscriptionGroupId", { length: 32 }),   // 订阅组ID（同组多期订单共享）
  subscriptionMonths: int("subscriptionMonths"),                          // 订阅总期数（3/6/12）
  subscriptionIndex: int("subscriptionIndex"),                            // 当前是第几期（1-based）
  scheduledShipDate: date("scheduledShipDate", { mode: 'string' }),        // 计划发货日期（YYYY-MM-DD 字符串）
  createdAt: timestamp("createdAt", { mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { mode: 'string' }).defaultNow().onUpdateNow().notNull(),
});

// ─── 佣金配置表 ──────────────────────────────────────────────────────────────
export const mibanCommissionConfig = mysqlTable("miban_commission_config", {
  id: int("id").autoincrement().primaryKey(),
  agentId: int("agent_id"),
  commissionRate: decimal("commission_rate", { precision: 5, scale: 4 }).notNull(),
  planId: int("plan_id"),
  payoutRateMultiplier: decimal("payout_rate_multiplier", { precision: 5, scale: 4 }).default('1.0000').notNull(),
  note: text("note"),
  updatedBy: int("updated_by"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// ─── 佣金明细表 ────────────────────────────────────────────────────────────────────────
export const mibanCommissions = mysqlTable("miban_commissions", {
  id: int("id").autoincrement().primaryKey(),
  agentId: int("agent_id").notNull(),
  orderId: int("order_id").notNull(),
  orderNo: varchar("order_no", { length: 32 }).notNull(),
  buyerUserId: int("buyer_user_id").notNull(),
  orderAmount: decimal("order_amount", { precision: 10, scale: 2 }).notNull(),
  commissionRate: decimal("commission_rate", { precision: 5, scale: 4 }).notNull(),
  commissionAmount: decimal("commission_amount", { precision: 10, scale: 2 }).notNull(),
  status: mysqlEnum("miban_commission_status", ["pending", "settled", "cancelled"]).default("pending").notNull(),
  settledAt: timestamp("settled_at"),
  note: text("note"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// ─── 米伴评价表 ────────────────────────────────────────────────────────────────
export const mibanReviews = mysqlTable("miban_reviews", {
  id: int("id").autoincrement().primaryKey(),
  orderId: int("order_id").notNull(),             // 关联订单ID
  orderNo: varchar("order_no", { length: 32 }).notNull(),
  userId: int("user_id").notNull(),               // 评价用户ID
  productKey: varchar("product_key", { length: 80 }).notNull(), // D33: only verified frozen line identity
  lineKey: varchar("line_key", { length: 192 }),
  skuId: varchar("sku_id", { length: 80 }),
  supplierId: int("supplier_id"),
  sourceHash: varchar("source_hash", { length: 64 }),
  targetJson: json("target_json"),
  createdAtMs: bigint("created_at_ms", { mode: "number" }),
  rating: tinyint("rating").notNull(),            // 星级 1-5
  content: text("content"),                       // 评价文字
  images: json("images").$type<string[]>().default([]), // 评价图片URL数组
  isAnonymous: tinyint("is_anonymous").default(0).notNull(), // 是否匿名
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  orderLineUnique: uniqueIndex("uq_d33_order_line").on(table.orderId, table.lineKey),
  orderIdx: index("miban_reviews_order_idx").on(table.orderId),
  userIdx: index("miban_reviews_user_idx").on(table.userId),
  productIdx: index("miban_reviews_product_idx").on(table.productKey),
}));


// ─── 米伴商品收藏表 ────────────────────────────────────────────────────────────
export const mibanFavorites = mysqlTable("miban_favorites", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("user_id").notNull(),               // 收藏用户ID
  productKey: varchar("product_key", { length: 64 }).notNull(), // 商品标识，如 "tiangui-pear"
  productName: varchar("product_name", { length: 128 }).notNull(), // 商品名称
  productImg: varchar("product_img", { length: 512 }),            // 商品图片URL
  productUrl: varchar("product_url", { length: 256 }),            // 商品详情页路径
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  userProductIdx: index("miban_favorites_user_product_idx").on(table.userId, table.productKey),
  userIdx: index("miban_favorites_user_idx").on(table.userId),
}));

// ─── 米伴销售制度表 ────────────────────────────────────────────────────────────
export const mibanCommissionPlans = mysqlTable("miban_commission_plans", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 64 }).notNull(),
  triggerEvent: mysqlEnum("trigger_event", ["order_placed", "order_confirmed"]).notNull().default("order_confirmed"),
  level1Rate: decimal("level1_rate", { precision: 5, scale: 4 }).notNull().default("0.0500"),
  level2Rate: decimal("level2_rate", { precision: 5, scale: 4 }).notNull().default("0.0200"),
  level3Rate: decimal("level3_rate", { precision: 5, scale: 4 }).notNull().default("0.0100"),
  settlement: mysqlEnum("settlement", ["auto", "manual"]).notNull().default("manual"),
  note: text("note"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// ─── 米伴团队表 ────────────────────────────────────────────────────────────────
export const mibanTeams = mysqlTable("miban_teams", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 64 }).notNull(),
  rootUserId: int("root_user_id").notNull(),
  commissionPlanId: int("commission_plan_id"),
  description: text("description"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  rootUserIdx: index("miban_teams_root_user_idx").on(table.rootUserId),
}));

// ─── 企伴：企业档案表 ──────────────────────────────────────────────────────────
export const qibanCompanies = mysqlTable("qiban_companies", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  shortName: varchar("short_name", { length: 64 }),
  unifiedCode: varchar("unified_code", { length: 32 }),
  industry: varchar("industry", { length: 64 }),
  province: varchar("province", { length: 32 }),
  city: varchar("city", { length: 32 }),
  address: text("address"),
  contactName: varchar("contact_name", { length: 64 }),
  contactPhone: varchar("contact_phone", { length: 20 }),
  contactEmail: varchar("contact_email", { length: 128 }),
  website: varchar("website", { length: 255 }),
  logoUrl: text("logo_url"),
  description: text("description"),
  tags: json("tags"),
  status: mysqlEnum("status", ["active", "inactive", "pending"]).default("active").notNull(),
  createdBy: int("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  nameIdx: index("qiban_companies_name_idx").on(table.name),
  createdByIdx: index("qiban_companies_created_by_idx").on(table.createdBy),
}));

// ─── 企伴：合作项目表 ──────────────────────────────────────────────────────────
export const qibanPartnerships = mysqlTable("qiban_partnerships", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  companyAId: int("company_a_id").notNull(),
  companyBId: int("company_b_id"),
  type: mysqlEnum("type", ["supply", "distribution", "investment", "tech", "other"]).default("other").notNull(),
  status: mysqlEnum("status", ["draft", "negotiating", "signed", "completed", "cancelled"]).default("draft").notNull(),
  description: text("description"),
  expectedAmount: decimal("expected_amount", { precision: 18, scale: 2 }),
  startDate: varchar("start_date", { length: 20 }),
  endDate: varchar("end_date", { length: 20 }),
  createdBy: int("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  companyAIdx: index("qiban_partnerships_company_a_idx").on(table.companyAId),
  statusIdx: index("qiban_partnerships_status_idx").on(table.status),
}));

// ─── 企伴：合同表 ──────────────────────────────────────────────────────────────
export const qibanContracts = mysqlTable("qiban_contracts", {
  id: int("id").autoincrement().primaryKey(),
  partnershipId: int("partnership_id"),
  title: varchar("title", { length: 255 }).notNull(),
  partyA: varchar("party_a", { length: 255 }).notNull(),
  partyB: varchar("party_b", { length: 255 }).notNull(),
  amount: decimal("amount", { precision: 18, scale: 2 }),
  signDate: varchar("sign_date", { length: 20 }),
  expiryDate: varchar("expiry_date", { length: 20 }),
  fileUrl: text("file_url"),
  status: mysqlEnum("status", ["draft", "signed", "expired", "terminated"]).default("draft").notNull(),
  note: text("note"),
  createdBy: int("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  createdByIdx: index("qiban_contracts_created_by_idx").on(table.createdBy),
  statusIdx: index("qiban_contracts_status_idx").on(table.status),
}));

// ─── 企伴：人脉联系人表 ────────────────────────────────────────────────────────
export const qibanContacts = mysqlTable("qiban_contacts", {
  id: int("id").autoincrement().primaryKey(),
  companyId: int("company_id"),
  name: varchar("name", { length: 64 }).notNull(),
  title: varchar("title", { length: 64 }),
  phone: varchar("phone", { length: 20 }),
  email: varchar("email", { length: 128 }),
  wechat: varchar("wechat", { length: 64 }),
  avatarUrl: text("avatar_url"),
  tags: json("tags"),
  note: text("note"),
  createdBy: int("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  companyIdx: index("qiban_contacts_company_idx").on(table.companyId),
  createdByIdx: index("qiban_contacts_created_by_idx").on(table.createdBy),
}));

// ─── 企伴代理记账：客户端企业表（与 qiban-web 同库同表） ──────────────────────
// 注意：此表与企伴客户端（qiban-web）的 companies 表是同一张表
// 脉动后台通过此表审核企业申请，企伴客户端通过此表展示企业状态
export const qibanClientCompanies = mysqlTable("companies", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  creditCode: varchar("creditCode", { length: 50 }).notNull(),
  legalPerson: varchar("legalPerson", { length: 100 }),
  licenseImageKey: varchar("licenseImageKey", { length: 500 }),
  status: mysqlEnum("status", ["pending", "active", "rejected"]).default("pending").notNull(),
  rejectReason: text("rejectReason"),
  healthScore: int("healthScore"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// ─── 企伴代理记账：申报表记录（与 qiban-web 同库同表） ──────────────────────────
// 注意：此表与企伴客户端（qiban-web）的 declarations 表是同一张表
export const qibanDeclarations = mysqlTable("declarations", {
  id: int("id").autoincrement().primaryKey(),
  companyId: int("companyId").notNull(),
  period: varchar("period", { length: 10 }).notNull(),
  declarationType: varchar("declarationType", { length: 50 }),
  fileKey: varchar("fileKey", { length: 500 }),
  revenue: decimal("revenue", { precision: 18, scale: 2 }),
  cost: decimal("cost", { precision: 18, scale: 2 }),
  profit: decimal("profit", { precision: 18, scale: 2 }),
  taxAmount: decimal("taxAmount", { precision: 18, scale: 2 }),
  taxPaid: decimal("taxPaid", { precision: 18, scale: 2 }),
  status: mysqlEnum("status", ["draft", "submitted", "accepted", "rejected"]).default("submitted").notNull(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// ─── 企伴代理记账：成本票建议（与 qiban-web 同库同表） ──────────────────────────
export const qibanInvoiceSuggestions = mysqlTable("invoice_suggestions", {
  id: int("id").autoincrement().primaryKey(),
  companyId: int("companyId").notNull(),
  period: varchar("period", { length: 10 }).notNull(),
  category: varchar("category", { length: 100 }),
  suggestedAmount: decimal("suggestedAmount", { precision: 18, scale: 2 }),
  reason: text("reason"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// ─── 米伴独立供货商：不复用用户角色/团队；部署仅由 db-init 显式初始化 ───
export const mibanSuppliers = mysqlTable("miban_suppliers", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "string" }).defaultNow().onUpdateNow().notNull(),
}, table => ({ activeIdx: index("miban_suppliers_active_idx").on(table.active) }));
export const mibanSupplierMembers = mysqlTable("miban_supplier_members", {
  id: int("id").autoincrement().primaryKey(),
  supplierId: int("supplier_id").notNull(),
  userId: int("user_id").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "string" }).defaultNow().onUpdateNow().notNull(),
}, table => ({ supplierUserIdx: uniqueIndex("miban_supplier_member_unique").on(table.supplierId, table.userId),
  userActiveIdx: index("miban_supplier_member_user_idx").on(table.userId, table.active) }));
export const mibanSupplierSeries = mysqlTable("miban_supplier_series", {
  seriesKey: varchar("series_key", { length: 64 }).primaryKey(),
  supplierId: int("supplier_id"),
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "string" }).defaultNow().onUpdateNow().notNull(),
}, table => ({ supplierIdx: index("miban_supplier_series_supplier_idx").on(table.supplierId) }));
export const mibanSupplierOrderScope = mysqlTable("miban_supplier_order_scope", {
  orderId: int("order_id").primaryKey(),
  seriesKey: varchar("series_key", { length: 64 }).notNull(),
  supplierId: int("supplier_id"),
  source: varchar("source", { length: 32 }).notNull(),
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "string" }).defaultNow().onUpdateNow().notNull(),
}, table => ({ supplierOrderIdx: index("miban_supplier_scope_supplier_idx").on(table.supplierId, table.orderId),
  seriesSupplierIdx: index("miban_supplier_scope_series_idx").on(table.seriesKey, table.supplierId) }));
export const mibanSupplierAudit = mysqlTable("miban_supplier_audit", {
  id: int("id").autoincrement().primaryKey(),
  actorId: int("actor_id").notNull(),
  supplierId: int("supplier_id"),
  orderId: int("order_id"),
  action: varchar("action", { length: 64 }).notNull(),
  beforeJson: json("before_json").$type<unknown>(),
  afterJson: json("after_json").$type<unknown>(),
  createdAt: timestamp("created_at", { mode: "string" }).defaultNow().notNull(),
}, table => ({ supplierTimeIdx: index("miban_supplier_audit_supplier_idx").on(table.supplierId, table.createdAt),
  orderIdx: index("miban_supplier_audit_order_idx").on(table.orderId),
  actorTimeIdx: index("miban_supplier_audit_actor_idx").on(table.actorId, table.createdAt) }));

export { mibanSupplierProductPermissions } from "./miban-supplier-product-permissions-schema";
export { mibanProductListingRequests, mibanProductListingAudits } from "./miban-product-management-schema";
// Pure sidecar schemas only: no service imports or automatic migration.
export { mibanAftersaleItemCases, mibanAftersaleItemEvents } from "../server/miban-aftersale-items-schema";
export { mibanD05Problems, mibanD05ProblemEvents } from "./miban-architecture-d05-problems-schema";
export { mibanOrderFinancialEvidence, mibanAftersaleItemRefundExecutions } from "../server/miban-order-financial-evidence-schema";
export { mibanSettlementStatements, mibanSettlementStatementRevisions, mibanSettlementStatementOrders, mibanSettlementStatementEvents } from "../server/miban-settlement-statements-schema";
export { mibanLegacyReconciliationCases, mibanLegacyReconciliationEvidence, mibanLegacyReconciliationAudits, mibanLegacyReconciliationClaims } from "../server/miban-legacy-reconciliation-schema";
export { mibanInventoryPermissions, mibanInventoryVersions, mibanInventoryRules, mibanInventoryRequests, mibanInventoryAudits, mibanInventoryAftersaleMovements } from "../server/miban-inventory-schema";

// D41: existing miban_cart_items stays the only cart item source.
export { mibanD41CartSessions, mibanD41PublicBudgets } from "../server/miban-architecture-d41-schema";
export { mibanD32Communications } from "./miban-architecture-d32-communication-schema";

export { mibanD25Tasks, mibanD25Events } from "../server/miban-architecture-d25-schema";

// D24 independent external evidence; no migration or production execution implied.
export { mibanArchitectureD24Proofs, mibanArchitectureD24Events } from "../server/miban-architecture-d24-schema";

export { mibanD22Observations, mibanD22Cases, mibanD22Events } from "../server/miban-architecture-d22-schema";
export { mibanD18Responsibility, mibanD18Watch, mibanD18Events } from "../server/miban-architecture-d18-schema";
export { mibanD16StockReadiness } from "../server/miban-architecture-d16-schema";

export { mibanD15Proposals, mibanD15Requests, mibanD15SkuChecks } from "../server/miban-architecture-d15-schema";

export { mibanD10ExitPlans, mibanD10ExitEvents } from "../server/miban-architecture-d10-schema";

export { mibanD03PaymentRequests, mibanD03PaymentOrders, mibanD03PaymentAttempts } from "../server/miban-architecture-d03-schema";
export { mibanD06Invitations, mibanD06Changes, mibanD06RuleHeads, mibanD06Rules, mibanD06Acceptances, mibanD06OfflineAgreements, mibanD06Opinions, mibanD06Requests, mibanD06Events } from "../server/miban-architecture-d06-schema";
export * from "../server/miban-architecture-d08-schema";
export { mibanD11MemberCapabilities, mibanD11CapabilityRequests, mibanD11CapabilityAudits } from "./miban-architecture-d11-schema";
export * from "../server/miban-architecture-d21-schema";
export { mibanD27LogisticsEvidenceEvents } from "./miban-architecture-d27-logistics-schema";
export * from "./miban-architecture-d30-schema";
export * from "../server/miban-architecture-d33-schema";
export * from "./miban-architecture-d34-schema";
export { mibanD38Subscriptions, mibanD38Requests } from "../server/miban-architecture-d38-schema";
export { mibanD40Policies, mibanD40Tickets, mibanD40Requests, mibanD40TicketEvents, mibanD40AccessLogs } from "./miban-architecture-d40-schema";

// Unified integration: pure schema definitions only, no service/DDL execution.

// DApp 账号级钱包地址簿：一行保存一个用户的钱包列表与已绑定代币合约列表。
export const dappWalletBooks = mysqlTable("dapp_wallet_books", {
	userId: int("user_id").primaryKey().notNull(),
	walletsJson: longtext("wallets_json").notNull(),
	tokensJson: longtext("tokens_json").notNull(),
	createdAt: timestamp("created_at", { mode: "string" }).default("CURRENT_TIMESTAMP").notNull(),
	updatedAt: timestamp("updated_at", { mode: "string" }).defaultNow().onUpdateNow().notNull(),
});

// ETH 时间认领（52 号账本）：纯 schema 定义，建表由 server/eth-claim.ts 运行时幂等完成。
export * from "../server/eth-claim-schema";

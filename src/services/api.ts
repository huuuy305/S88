import { TColor } from '../type/color-type';
import { TIcons } from '../type/icons-type';
import { downloadXlsxWorkbook, IXlsxColumnSpec } from '../utils/xlsxExporter';

export interface ISmmUser {
	id: number;
	username: string;
	email: string;
	full_name: string;
	role: 'user' | 'support' | 'admin';
	tier: 'member' | 'ctv' | 'agency' | 'npp';
	tier_label: string;
	tier_discount: number;
	tier_color: TColor;
	balance: number;
	affiliate_balance?: number;
	total_deposited: number;
	total_spent: number;
	api_key: string;
	phone: string;
	avatar_url?: string;
	is_active: boolean;
	tier_locked?: boolean;
	totp_enabled?: boolean;
	twofa_method?: 'none' | 'totp' | 'email';
	login_alert_email?: boolean;
	created_at: string;
	order_count?: number;
	deposit_count?: number;
	last_login_at?: string;
	last_login_ip?: string;
	failed_login_attempts?: number;
	locked_until?: string;
	referred_by?: number | null;
	affiliate_earned?: number;
}

export interface IAdminUsersSummary {
	total_users: number;
	active_users: number;
	locked_users: number;
	new_today: number;
	new_7d: number;
	total_wallet_balance: number;
	total_deposited: number;
	total_spent: number;
}

export interface IPaginationMeta {
	page: number;
	limit: number;
	total: number;
	total_pages: number;
}

export interface IAdminAuditLog {
	id: number;
	actor_id: number | null;
	actor_username: string;
	action: string;
	target_type: string;
	target_id: string;
	summary: string;
	detail_json: string;
	ip: string;
	created_at: string;
}

export interface ISystemHealth {
	db: {
		engine: string;
		journal_mode: string;
		file_size_bytes: number;
		wal_size_bytes: number;
		custom_indexes: number;
		encryption_at_rest: string;
		users_count: number;
		orders_count: number;
		transactions_count: number;
		audit_logs_count: number;
	};
	runtime: {
		node_version: string;
		uptime_sec: number;
		rss_mb: number;
		heap_used_mb: number;
	};
}

export interface IServiceHealth {
	status: 'fast' | 'slow' | 'issue';
	label: string;
	success_rate: number;
	avg_minutes: number | null;
	sample_size: number;
}

export interface ISmmService {
	id: number;
	provider_id?: number;
	provider_name?: string;
	remote_service_id?: string;
	provider_service_id: string;
	platform: string;
	category: string;
	name: string;
	description: string;
	type: string;
	provider_rate?: number;
	sell_rate: number;
	base_rate?: number;
	effective_rate: number;
	discount_percent?: number;
	markup_percent?: number;
	min_qty: number;
	max_qty: number;
	refill: boolean;
	cancel: boolean;
	dripfeed?: boolean;
	is_favorite?: boolean;
	service_status?: 'active' | 'slow' | 'maintenance' | string;
	status_note?: string;
	auto_status_locked?: boolean | number;
	consecutive_order_errors?: number;
	health?: IServiceHealth;
	backup_provider_id?: number | null;
	backup_provider_name?: string;
	backup_remote_service_id?: string;
	backup_provider_rate?: number;
	average_time: string;
	is_active?: boolean | number;
}

export interface IApiProvider {
	id: number;
	name: string;
	api_url: string;
	api_key_masked: string;
	has_key: boolean;
	mode: 'demo' | 'live';
	currency: 'VND' | 'USD';
	exchange_rate: number;
	default_markup: number;
	last_balance: number;
	last_balance_currency: string;
	last_synced_at: string;
	note: string;
	is_active: boolean;
	health_status?: 'healthy' | 'slow' | 'down' | 'unknown' | string;
	last_latency_ms?: number;
	consecutive_failures?: number;
	last_health_check_at?: string;
	last_health_error?: string;
	service_count: number;
	order_count: number;
	created_at?: string;
}

export interface IFetchedRemoteService {
	provider_id?: number;
	provider_name?: string;
	provider_mode?: string;
	remote_service_id: string;
	platform: string;
	category: string;
	name: string;
	type: string;
	description: string;
	raw_rate: number;
	cost_vnd: number;
	suggested_sell_vnd: number;
	min_qty: number;
	max_qty: number;
	refill: boolean;
	cancel: boolean;
	already_imported: boolean;
	current_sell_rate: number | null;
	rank_in_platform?: number;
	is_best_price?: boolean;
	saving_vs_avg_percent?: number;
}

export interface IAutomationStatus {
	enabled: boolean;
	interval_sec: number;
	is_running: boolean;
	last_run_at: string | null;
	last_synced_count: number;
	last_error: string;
	run_count: number;
	live_active_orders: number;
	all_active_orders: number;
	awaiting_funding_orders?: number;
}

export interface IWatchdogStatus {
	enabled: boolean;
	interval_sec: number;
	fail_threshold: number;
	slow_ms: number;
	auto_recover: boolean;
	funding_queue_enabled?: boolean;
	margin_guard_enabled?: boolean;
	margin_guard_min_profit_percent?: number;
	margin_guard_action?: 'reprice' | 'pause' | string;
	order_breaker_threshold: number;
	min_balance_vnd: number;
	is_running: boolean;
	last_run_at: string | null;
	last_checked_providers: number;
	last_auto_maintained: number;
	last_auto_recovered: number;
	last_margin_adjusted?: number;
	last_error: string;
	run_count: number;
	live_provider_count: number;
	healthy_providers: number;
	slow_providers: number;
	down_providers: number;
	auto_maintenance_services: number;
	auto_slow_services: number;
}

export interface ISmmOrder {
	id: number;
	user_id: number;
	username?: string;
	full_name?: string;
	service_id: number;
	provider_id?: number;
	provider_name?: string;
	provider_service_id: string;
	provider_order_id: string;
	platform: string;
	service_name: string;
	link: string;
	quantity: number;
	comments: string;
	note: string;
	unit_rate: number;
	provider_cost: number;
	charge: number;
	start_count: number;
	remains: number;
	status: string;
	refill_available: number | boolean;
	cancel_available?: number | boolean;
	cancel_requested?: number | boolean;
	refill_id: string;
	refill_status: string;
	voucher_code?: string;
	discount_amount?: number;
	drip_runs?: number;
	drip_interval?: number;
	failover_used?: number;
	awaiting_funding?: number | boolean;
	funding_error?: string;
	dispatch_attempts?: number;
	mode: 'demo' | 'live';
	created_at: string;
	updated_at: string;
}

export interface IAwaitingFundingGroup {
	provider_id: number;
	provider_name: string;
	api_url: string;
	site_url: string;
	currency: string;
	exchange_rate: number;
	last_balance: number;
	last_balance_currency: string;
	mode: string;
	order_count: number;
	total_charge: number;
	total_cost: number;
	oldest_created_at: string;
}

export interface IDeposit {
	id: number;
	user_id: number;
	username?: string;
	full_name?: string;
	amount: number;
	bonus: number;
	method: string;
	bank_name: string;
	transfer_code: string;
	status: 'pending' | 'approved' | 'rejected';
	note: string;
	created_at: string;
	updated_at: string;
}

export interface ITransaction {
	id: number;
	user_id: number;
	type:
		| 'deposit'
		| 'order'
		| 'resource'
		| 'refund'
		| 'adjust'
		| 'affiliate'
		| 'giftcode'
		| 'checkin';
	amount: number;
	balance_before: number;
	balance_after: number;
	description: string;
	ref_id: string;
	created_at: string;
}

export interface IVoucher {
	id: number;
	code: string;
	type: 'order_percent' | 'order_fixed' | 'wallet_gift';
	value: number;
	min_order: number;
	max_discount: number;
	max_uses: number;
	used_count: number;
	expires_at: string;
	is_active: number | boolean;
	note: string;
	assigned_user_id?: number | null;
	assigned_username?: string | null;
	created_at: string;
}

export interface IIntegrationsConfig {
	webhook_provider: 'sepay' | 'casso' | 'generic' | string;
	webhook_secret: string;
	webhook_enabled: boolean;
	deposit_prefix: string;
	telegram_bot_token_masked: string;
	has_telegram_token: boolean;
	telegram_chat_id: string;
	telegram_promo_chat_id?: string;
	telegram_promo_cta_url?: string;
	telegram_notify_deposit: boolean;
	telegram_notify_order: boolean;
	telegram_notify_ticket: boolean;
	telegram_notify_error: boolean;
	affiliate_enabled: boolean;
	affiliate_percent: number;
	affiliate_levels?: IAffiliateLevel[];
	usdt_enabled?: boolean;
	usdt_wallet_trc20?: string;
	usdt_wallet_bep20?: string;
	usdt_rate_vnd?: number;
	usdt_rate_mode?: 'auto_spread' | 'highest_plus' | 'auto_mid' | 'manual';
	usdt_rate_spread_vnd?: number;
	usdt_bonus_percent?: number;
	usdt_min_amount?: number;
	checkin_enabled?: boolean;
	checkin_rewards?: string;
	vip_discount_percent?: number;
	child_panel_price_monthly?: number;
	child_panel_nameservers?: string;
}

export interface IDepositBonusPromo {
	configured_percent: number;
	effective_percent: number;
	status: 'off' | 'scheduled' | 'active' | 'expired';
	start_at: string;
	end_at: string;
	label: string;
}

export interface IPaymentChannel {
	id: string;
	type: 'bank' | 'momo';
	bank_id: string;
	bank_name: string;
	account_no: string;
	account_name: string;
	note?: string;
	qr_image_url?: string;
	is_active: boolean;
}

export interface ICryptoConfig {
	enabled: boolean;
	wallet_trc20: string;
	wallet_bep20: string;
	rate_vnd: number;
	rate_raw_vnd?: number;
	rate_spread_vnd?: number;
	rate_mode?: string;
	rate_buy_vnd?: number;
	rate_sell_vnd?: number;
	rate_source?: string;
	rate_is_live?: boolean;
	rate_updated_at?: string | null;
	bonus_percent: number;
	min_amount: number;
}

export interface IServiceUpdate {
	id: number;
	service_id: number | null;
	provider_service_id: string;
	service_name: string;
	platform: string;
	change_type: 'price_down' | 'price_up' | 'new' | 'enabled' | 'disabled' | 'info' | string;
	old_value: string;
	new_value: string;
	note: string;
	created_at: string;
}

export interface IVipSubscription {
	id: number;
	user_id: number;
	username?: string;
	full_name?: string;
	service_id: number;
	platform: string;
	service_name: string;
	target_link: string;
	target_label: string;
	posts_per_day: number;
	qty_per_post: number;
	duration_days: number;
	reactions: string;
	unit_rate: number;
	total_charge: number;
	provider_cost: number;
	posts_delivered: number;
	status: 'active' | 'paused' | 'expired' | 'canceled' | string;
	expires_at: string;
	note: string;
	created_at: string;
	updated_at: string;
}

export interface IResourceWarrantyClaim {
	id: number;
	order_id: number;
	order_code: string;
	user_id: number;
	username?: string;
	full_name?: string;
	product_id: number;
	product_name: string;
	stock_item_id: number;
	faulty_content: string;
	reason: string;
	status: 'pending' | 'replaced' | 'refunded' | 'rejected' | string;
	replacement_stock_id?: number | null;
	replacement_content: string;
	refund_amount: number;
	admin_note: string;
	available_stock?: number;
	item_source_type?: 'local' | 'api' | string;
	item_provider_name?: string;
	item_remote_order_id?: string;
	created_at: string;
	updated_at: string;
}

export interface ISavedTarget {
	id: number;
	user_id: number;
	platform: string;
	label: string;
	link: string;
	note: string;
	created_at: string;
}

export interface ICheckinWeekDay {
	day_number: number;
	label: string;
	full_label: string;
	date: string;
	short_date: string;
	reward: number;
	checked: boolean;
	is_today: boolean;
	is_past: boolean;
	is_future: boolean;
}

export interface ICheckinStatus {
	enabled: boolean;
	today: string;
	checked_today: boolean;
	current_streak: number;
	week_number?: number;
	total_checkins?: number;
	next_day: number;
	next_reward: number;
	rewards: number[];
	week_days?: ICheckinWeekDay[];
}

export interface IChildPanelRequest {
	id: number;
	user_id: number;
	username?: string;
	full_name?: string;
	domain: string;
	brand_name: string;
	admin_username: string;
	currency: string;
	monthly_price: number;
	status: 'pending' | 'active' | 'suspended' | 'rejected' | string;
	nameservers: string;
	admin_note: string;
	expires_at: string;
	created_at: string;
	updated_at: string;
}

export interface IProfitAnalytics {
	days: number;
	summary: {
		revenue: number;
		cost: number;
		profit: number;
		margin_percent: number;
	};
	chart: {
		categories: string[];
		revenue: number[];
		cost: number[];
		profit: number[];
	};
	top_services: {
		service_id: number;
		service_name: string;
		platform: string;
		order_count: number;
		revenue: number;
		cost: number;
		profit: number;
		margin_percent: number;
	}[];
	provider_scorecard: {
		id: number;
		name: string;
		mode: string;
		total_orders: number;
		canceled_orders: number;
		partial_orders: number;
		cancel_rate: number;
		revenue: number;
		profit: number;
		health: 'healthy' | 'warning';
	}[];
}

export type TBrandSeason = 'default' | 'noel' | 'tet' | 'trungthu';

export interface IFaqItem {
	q: string;
	a: string;
}

export interface ISharedFreeTool {
	id: number;
	title: string;
	category: string;
	version: string;
	platform: string;
	description: string;
	download_url: string;
	guide_note: string;
	badge: string;
	icon: string;
	downloads_count: number;
	is_featured: number | boolean;
	is_active: number | boolean;
	sort_order: number;
	created_at?: string;
}

export interface IPublicOverview {
	site: {
		name: string;
		domain?: string;
		tagline: string;
		login_slogan?: string;
		hero_badge: string;
		hero_title: string;
		hero_highlight: string;
		hero_description: string;
		hero_slide2_badge?: string;
		hero_slide2_title?: string;
		hero_slide2_desc?: string;
		hero_slide3_badge?: string;
		hero_slide3_title?: string;
		hero_slide3_desc?: string;
		hero_image?: string;
		brand_season?: TBrandSeason;
		landing_years_exp?: string;
		promo_section_title?: string;
		promo_section_desc?: string;
		terms_content?: string;
		faqs?: IFaqItem[];
		footer_text: string;
		legal_disclaimer?: string;
		order_notice?: string;
		deposit_notice?: string;
		provider_mode: string;
		support_zalo: string;
		support_telegram: string;
		support_facebook: string;
		support_hotline: string;
		support_hours: string;
	};
	stats: {
		services: number;
		resource_products?: number;
		ai_products?: number;
		resource_stock?: number;
		orders: number;
		users: number;
		uptime: string;
	};
	tiers: ITierInfo[];
	tier_retention_percent?: number;
	checkin_daily_reward?: number;
	affiliate_levels?: IAffiliateLevel[];
	affiliate_f1_bonus_percent?: number;
	affiliate_wallet_bonus_percent?: number;
	child_panel_price_monthly?: number;
	reward_gifts?: {
		id: number;
		slug: string;
		name: string;
		description: string;
		points_cost: number;
		stock_remaining: number;
		badge_text: string;
		image_url: string;
		wallet_credit_amount: number;
	}[];
	platforms: { platform: string; service_count: number; min_rate: number }[];
	promo_bonus?: IDepositBonusPromo;
	announcements?: IAnnouncement[];
}

export interface IComboItemDetail {
	service_id: number;
	provider_service_id: string;
	platform: string;
	service_name: string;
	quantity: number;
	retail_price: number;
	cost_price: number;
	service_status: string;
	status_note?: string;
	is_active: boolean;
}

export interface IServiceCombo {
	id: number;
	platform: string;
	name: string;
	badge: string;
	description: string;
	items: IComboItemDetail[];
	original_price: number;
	combo_price: number;
	effective_price: number;
	estimated_cost: number;
	estimated_profit: number;
	saving_amount: number;
	saving_percent: number;
	has_maintenance_item: boolean;
	is_active: boolean;
	sold_count: number;
	sort_order: number;
	created_at: string;
}

export interface IComboOrder {
	id: number;
	combo_id: number;
	combo_name: string;
	user_id: number;
	username?: string;
	link: string;
	total_charge: number;
	discount_percent: number;
	child_order_ids: number[];
	status: string;
	note: string;
	created_at: string;
}

export interface IFreeTrialClaim {
	id: number;
	user_id: number;
	username?: string;
	full_name?: string;
	order_id: number;
	service_id: number;
	service_name: string;
	link: string;
	quantity: number;
	client_ip: string;
	created_at: string;
}

export interface IFreeTrialStatus {
	enabled: boolean;
	title: string;
	note: string;
	quantity: number;
	service: {
		id: number;
		provider_service_id: string;
		platform: string;
		name: string;
		min_qty: number;
		max_qty: number;
		average_time: string;
		service_status: string;
		status_note?: string;
	} | null;
	already_claimed: boolean;
	claim: IFreeTrialClaim | null;
}

export interface IFreeTrialAdminConfig {
	enabled: boolean;
	service_id: number;
	quantity: number;
	max_per_ip: number;
	title: string;
	note: string;
}

export interface ISiteModules {
	resources: boolean;
	combos: boolean;
	vip: boolean;
	tools: boolean;
	updates: boolean;
	checkin: boolean;
	leaderboard: boolean;
	usdt: boolean;
	show_demo_login: boolean;
	affiliate_withdraw?: boolean;
	affiliate_rewards?: boolean;
}

export const DEFAULT_SITE_MODULES: ISiteModules = {
	resources: true,
	combos: true,
	vip: true,
	tools: true,
	updates: true,
	checkin: true,
	leaderboard: true,
	usdt: true,
	show_demo_login: true,
	affiliate_withdraw: true,
	affiliate_rewards: true,
};

export const SEEDING_PRESETS: Record<string, { label: string; comments: string[] }> = {
	livestream: {
		label: 'Livestream chốt đơn',
		comments: [
			'Chốt cho mình mẫu đang cầm trên tay nha shop!',
			'Mình đã đặt ở giỏ hàng rồi, shop kiểm tra giúp mình nhé',
			'Shop ơi mẫu này còn size M không ạ?',
			'Giá trên live hôm nay hời quá trời luôn',
			'Lần trước mua của shop rồi, đóng gói cẩn thận lắm mọi người ạ',
			'Cho mình xem cận chất vải thêm chút được không shop?',
			'Chốt đơn mã 01 nha, gửi sớm giúp mình với',
			'Miễn phí ship đúng không shop ơi?',
			'Chị chủ tư vấn nhiệt tình ghê, ủng hộ shop 2 món luôn',
			'Màu be ngoài đời có giống trên live không ạ?',
			'Đã áp mã giảm giá đặt thành công, hóng hàng quá!',
			'Shop live khung giờ này tiện thật, dễ săn deal',
			'Mẫu này nhìn sang thật sự, mọi người nên chốt sớm kẻo hết',
			'Ship về Hà Nội mấy hôm nhận được vậy shop?',
			'Đặt thêm cho em gái 1 cái nữa nhé shop ơi!',
		],
	},
	cosmetics: {
		label: 'Mỹ phẩm / Skincare',
		comments: [
			'Mình dùng lọ thứ 2 rồi, thấm nhanh không bị bết dính luôn',
			'Da nhạy cảm dùng dòng này có ổn không ạ shop?',
			'Mùi thơm nhẹ nhàng dễ chịu lắm, 10 điểm!',
			'Shop tư vấn đúng loại da nên dùng 2 tuần thấy dịu hẳn',
			'Hàng chuẩn chính hãng check mã vạch đầy đủ, rất yên tâm',
			'Cho mình xin giá combo dưỡng ẩm với ạ',
			'Đặt hôm qua hôm nay đã nhận được rồi, gói chống sốc siêu kỹ',
			'Dùng trước khi makeup giữ nền cực mượt mọi người ơi',
			'Inbox tư vấn giúp mình chu trình chăm da dầu mụn nhé shop',
			'Mua làm quà tặng mẹ mà mẹ khen nức nở luôn',
			'Chất kem mỏng nhẹ, bôi xong da căng bóng tự nhiên',
			'Đang có ưu đãi tặng kèm mini size hả shop?',
		],
	},
	fashion: {
		label: 'Thời trang / Quần áo',
		comments: [
			'Form đứng dáng đẹp quá, cao 1m60 nặng 50kg mặc size gì vừa ạ?',
			'Chất vải dày dặn mát tay, không bị xù lông sau khi giặt',
			'Màu này tôn da cực kỳ, cho mình xin giá với shop ơi',
			'Đường may chắc chắn, nhận hàng đẹp y như hình mẫu mặc',
			'Mẫu này đi làm hay đi chơi đều hợp, dễ phối đồ quá',
			'Shop còn màu đen size L không inbox mình nhé!',
			'Lần nào ghé shop cũng ưng từ kiểu dáng tới thái độ tư vấn',
			'Giá hợp lý so với chất lượng vải như này, đáng mua lắm',
			'Cho mình hỏi shop có hỗ trợ đổi size nếu không vừa không ạ?',
			'Đẹp xuất sắc luôn, vừa rủ bạn thân đặt chung 2 bộ',
			'Ship hỏa tốc nội thành trong ngày có không shop?',
			'Mặc lên che khuyết điểm tốt ghê, rất ưng!',
		],
	},
	fnb: {
		label: 'F&B / Quán ăn & Đồ uống',
		comments: [
			'Nhìn hấp dẫn quá, cuối tuần phải rủ hội bạn qua thử ngay!',
			'Món này ở quán vừa miệng lắm, không bị ngọt gắt',
			'Không gian quán chụp ảnh góc nào cũng đẹp mê ly',
			'Quán mở cửa tới mấy giờ tối vậy ạ?',
			'Order giao về vẫn nóng hổi nguyên vẹn, đóng hộp sạch sẽ',
			'Nhân viên phục vụ nhanh nhẹn dễ thương, sẽ quay lại dài dài',
			'Cho mình xin địa chỉ chi nhánh gần nhất với ạ',
			'Giá cả quá hợp lý cho chất lượng đồ ăn tươi ngon như vậy',
			'Thích nhất món best-seller này, tuần nào cũng ghé',
			'Có đặt bàn trước cho nhóm 8 người tối nay được không quán?',
			'Topping đầy ắp luôn, nhìn là thấy uy tín rồi!',
			'Đồ uống pha chuẩn vị, đậm đà cực kỳ',
		],
	},
	general: {
		label: 'Tương tác tự nhiên / Khen chung',
		comments: [
			'Nội dung quá hữu ích, cảm ơn bạn đã chia sẻ nhé!',
			'Chất lượng thật sự, theo dõi kênh từ lâu rồi',
			'Bài viết rất chỉn chu và dễ hiểu, lưu lại áp dụng ngay',
			'Đỉnh quá luôn, mong ra thêm nhiều nội dung hay như này nữa',
			'Đúng thứ mình đang tìm hiểu bấy lâu nay!',
			'Xem cuốn quá không rời mắt được luôn ấy',
			'Ủng hộ nhiệt tình nha, chúc bạn ngày càng phát triển!',
			'Cách truyền đạt rất tự nhiên và gần gũi',
			'Hay quá ạ, cho mình xin thêm thông tin chi tiết với nhé',
			'Thả tim ngay lập tức, làm rất có tâm!',
			'Thông tin rõ ràng, thực tế và áp dụng được ngay',
			'Quá tuyệt vời, chia sẻ cho bạn bè cùng xem mới được',
		],
	},
};

export function generateSeedingComments(nicheKey: string, count = 10): string {
	const preset = SEEDING_PRESETS[nicheKey] || SEEDING_PRESETS.general;
	const pool = [...preset.comments];
	// Fisher-Yates shuffle
	for (let i = pool.length - 1; i > 0; i -= 1) {
		const j = Math.floor(Math.random() * (i + 1));
		[pool[i], pool[j]] = [pool[j], pool[i]];
	}
	const result: string[] = [];
	for (let i = 0; i < count; i += 1) {
		result.push(pool[i % pool.length]);
	}
	return result.join('\n');
}

export interface IAffiliateLevel {
	level: number;
	key: string;
	name: string;
	percent: number;
	min_active_refs: number;
	min_f1_deposited: number;
	badge_color: string;
}

export interface IAffiliateWithdrawConfig {
	enabled: boolean;
	min_amount: number;
	fee_percent: number;
	min_f1: number;
	wallet_transfer_min: number;
	wallet_bonus_percent: number;
	min_f1_deposit?: number;
	max_combined_percent?: number;
	block_same_ip?: boolean;
	f1_min_spend_ratio_percent?: number;
}

export interface ITierRetentionStatus {
	enabled: boolean;
	keep_ratio_percent: number;
	cycle_key: string;
	cycle_label: string;
	end_date_label: string;
	next_reset_label?: string;
	days_remaining: number;
	is_locked: boolean;
	required_amount: number;
	cycle_deposits?: number;
	cycle_spend?: number;
	cycle_activity: number;
	remaining_amount: number;
	progress_percent: number;
	qualified: boolean;
	next_lower_tier_label: string;
}

export interface IF1WelcomeBonusStatus {
	eligible: boolean;
	percent: number;
	max_amount: number;
	referrer_username?: string;
}

export interface IAffiliateWithdrawal {
	id: number;
	code: string;
	user_id?: number;
	username?: string;
	full_name?: string;
	type: 'bank_withdraw' | 'wallet_transfer' | string;
	gross_amount: number;
	fee_percent: number;
	fee_amount: number;
	bonus_amount: number;
	net_amount: number;
	bank_name: string;
	bank_account_no: string;
	bank_account_name: string;
	note: string;
	fraud_flags?: string;
	status: 'pending' | 'approved' | 'rejected' | string;
	admin_note: string;
	processed_at: string;
	created_at: string;
	active_f1?: number;
	total_f1_deposited?: number;
	total_f1_spent?: number;
}

export interface IRewardMission {
	key: string;
	label: string;
	target: number;
	points: number;
	completed: boolean;
}

export interface IRewardGift {
	id: number;
	slug: string;
	name: string;
	description: string;
	badge_text: string;
	points_cost: number;
	stock_remaining: number;
	image_url: string;
	sort_order: number;
	is_active: boolean;
	gift_type?: 'physical' | 'wallet_credit';
	wallet_credit_amount?: number;
}

export interface IRewardRedemption {
	id: number;
	code: string;
	user_id?: number;
	username?: string;
	full_name?: string;
	gift_id: number;
	gift_name: string;
	points_cost: number;
	receiver_name: string;
	receiver_phone: string;
	shipping_address: string;
	customer_note: string;
	status: 'pending' | 'shipping' | 'delivered' | 'rejected' | string;
	tracking_code: string;
	admin_note: string;
	total_f1_spent?: number;
	created_at: string;
	updated_at: string;
}

export interface IAffiliateRewardsSummary {
	enabled: boolean;
	is_ended?: boolean;
	title: string;
	subtitle: string;
	banner_url?: string;
	end_date: string;
	vnd_per_point: number;
	points_total: number;
	points_spent: number;
	points_available: number;
	points_from_f1: number;
	points_from_spend_milestones: number;
	points_from_spend_continuous: number;
	f1_missions: IRewardMission[];
	spend_missions: IRewardMission[];
	gifts: IRewardGift[];
	redemptions: IRewardRedemption[];
}

export interface IAffiliateSummary {
	enabled: boolean;
	commission_percent: number;
	max_commission_percent?: number;
	referral_code: string;
	referred_count: number;
	active_referred_count?: number;
	active_spent_refs?: number;
	total_f1_deposited?: number;
	total_f1_spent?: number;
	current_level?: IAffiliateLevel;
	next_level?: IAffiliateLevel | null;
	levels?: IAffiliateLevel[];
	affiliate_balance?: number;
	total_earned: number;
	withdraw_config?: IAffiliateWithdrawConfig;
	f1_welcome_bonus?: { percent: number; max_amount: number };
	has_pending_withdraw?: boolean;
	saved_bank?: {
		bank_name: string;
		bank_account_no: string;
		bank_account_name: string;
	};
	withdrawals?: IAffiliateWithdrawal[];
	rewards?: IAffiliateRewardsSummary;
	referred_users: {
		id: number;
		username: string;
		full_name: string;
		total_deposited: number;
		total_spent?: number;
		created_at: string;
	}[];
	commissions: {
		id: number;
		referrer_id: number;
		referred_user_id: number;
		referred_username: string;
		deposit_id: number;
		deposit_amount: number;
		commission_percent: number;
		commission_amount: number;
		created_at: string;
	}[];
}

export interface ITicketAttachment {
	url: string;
	name: string;
	mime: string;
	size: number;
	is_image: boolean;
}

export interface ITicket {
	id: number;
	user_id: number;
	username?: string;
	full_name?: string;
	order_id: number | null;
	category: string;
	subject: string;
	status: 'open' | 'answered' | 'closed';
	mode?: 'ai' | 'waiting_staff' | 'staff';
	message_count?: number;
	created_at: string;
	updated_at: string;
}

export interface ITicketMessage {
	id: number;
	ticket_id: number;
	sender_id: number;
	sender_role: 'user' | 'admin';
	username: string;
	full_name: string;
	message: string;
	attachments?: ITicketAttachment[];
	created_at: string;
}

export interface IAnnouncement {
	id: number;
	title: string;
	content: string;
	level: TColor;
	category?: 'promo' | 'service' | 'system' | 'general' | string;
	badge_text?: string;
	promo_code?: string;
	cta_label?: string;
	cta_url?: string;
	is_pinned: number;
	show_popup?: number;
	show_on_home?: number;
	is_active?: number;
	expires_at?: string;
	created_at: string;
	updated_at?: string;
}

export interface ITierInfo {
	key: string;
	label: string;
	discountPercent: number;
	minDeposit: number;
	color: TColor;
}

export type TLeaderboardCategory = 'smm' | 'resource' | 'ai';

export interface ILeaderboardTier {
	rank_from: number;
	rank_to: number;
	reward: number;
	gift_item?: string;
	min_spend: number;
	badge: string;
	bonus_note: string;
}

export interface ILeaderboardCategoryConfig {
	key: TLeaderboardCategory;
	label: string;
	short_label: string;
	unit: 'đ' | 'đơn' | string;
	min_order_value?: number;
	description: string;
	tiers: ILeaderboardTier[];
}

export interface ILeaderboardConfig {
	enabled: boolean;
	title: string;
	subtitle: string;
	exclude_demo: boolean;
	categories?: Record<TLeaderboardCategory, ILeaderboardCategoryConfig>;
	tiers: ILeaderboardTier[];
}

export interface ILeaderboardEntry {
	rank: number;
	user_id?: number;
	display_name: string;
	username?: string;
	full_name?: string;
	is_demo_sample?: boolean;
	tier: string;
	is_me: boolean;
	metric_value: number;
	net_spend: number;
	net_cost?: number;
	gross_profit?: number;
	smm_spend: number;
	resource_spend: number;
	vip_spend: number;
	completed_orders: number;
	qualifying_orders?: number;
	f1_count?: number;
	f1_deposit_total?: number;
	prize_badge: string;
	projected_reward: number;
	gift_item?: string;
	min_spend: number;
	qualified: boolean;
	shortfall_to_qualify: number;
	gap_to_above: number;
	reward_ratio_percent?: number;
	net_profit_after_reward?: number;
	awarded: boolean;
	awarded_amount: number;
	awarded_at: string | null;
}

export interface ILeaderboardProfitGuard {
	prize_zone_revenue: number;
	prize_zone_cost: number;
	prize_zone_gross_profit: number;
	qualified_count: number;
	pending_award_count: number;
	qualified_reward_budget: number;
	already_awarded_total: number;
	net_profit_after_rewards: number;
	reward_to_revenue_percent: number;
	is_safe_margin: boolean;
}

export interface ILeaderboardResponse {
	config: ILeaderboardConfig;
	category: TLeaderboardCategory;
	category_meta: ILeaderboardCategoryConfig;
	categories_list: {
		key: TLeaderboardCategory;
		label: string;
		short_label: string;
		unit: string;
		description: string;
		top_reward: number;
		top_gift: string;
	}[];
	month_key: string;
	is_current_month: boolean;
	available_months: string[];
	end_at_iso: string;
	remaining_seconds: number;
	total_participants: number;
	rankings: ILeaderboardEntry[];
	my_status: {
		rank: number | null;
		is_me: boolean;
		metric_value: number;
		net_spend: number;
		completed_orders: number;
		qualifying_orders?: number;
		f1_count?: number;
		f1_deposit_total?: number;
		qualified: boolean;
		projected_reward: number;
		gift_item?: string;
		min_spend: number;
		shortfall_to_qualify: number;
		gap_to_above?: number;
		gap_to_top_prize_zone?: number;
		prize_badge?: string;
	} | null;
	hall_of_fame: {
		month_key: string;
		category?: string;
		rank_pos: number;
		display_name: string;
		username?: string;
		metric_value?: number;
		net_spend: number;
		reward_amount: number;
		gift_item?: string;
		reward_note: string;
		awarded_at: string;
	}[];
	profit_guard?: ILeaderboardProfitGuard;
	excluded_users?: {
		user_id: number;
		username: string;
		full_name: string;
		tier: string;
		metric_value?: number;
		net_spend: number;
		net_cost: number;
		completed_orders: number;
	}[];
	demo_sample_count?: number;
}

export interface ICatalogGroup {
	id: number;
	scope: 'smm' | 'resource';
	slug: string;
	name: string;
	icon: string;
	color: string;
	accent_hex: string;
	description?: string;
	sort_order: number;
	is_active: boolean;
	product_count?: number;
}

export type TResourceSourceMode = 'local_only' | 'hybrid' | 'api_only';
export type TResourceApiAdapter = 'cmsnt_shopclone' | 'taphoammo' | 'generic_json' | 'mock_sandbox';

export interface IResourceApiProvider {
	id: number;
	name: string;
	adapter_type: TResourceApiAdapter;
	api_url: string;
	username?: string;
	has_key: boolean;
	api_key_preview?: string;
	currency: string;
	exchange_rate: number;
	balance: number;
	is_active: boolean;
	config?: Record<string, any>;
	linked_products?: number;
	last_synced_at?: string;
	last_error?: string;
	created_at?: string;
	updated_at?: string;
}

export interface IResourceProduct {
	id: number;
	group_slug?: string;
	category: string;
	name: string;
	description: string;
	country: string;
	warranty: string;
	format_hint: string;
	delivery_type?: 'instant_stock' | 'manual_fulfill';
	source_mode?: TResourceSourceMode;
	api_provider_id?: number | null;
	provider_name?: string;
	provider_is_active?: boolean;
	remote_product_id?: string;
	remote_stock?: number;
	remote_cost_price?: number;
	auto_sync_price?: boolean;
	api_markup_percent?: number;
	remote_synced_at?: string;
	is_demo_seed?: boolean;
	customer_input_label?: string;
	customer_input_placeholder?: string;
	cost_price?: number;
	duration_days?: number;
	price: number;
	original_price: number;
	effective_price?: number;
	discount_percent?: number;
	badge: string;
	is_active: boolean | number;
	service_status?: 'active' | 'slow' | 'maintenance' | string;
	status_note?: string;
	sold_count: number;
	stock_count?: number;
	available_stock?: number;
	local_stock?: number;
	api_stock?: number;
	effective_stock?: number;
	sold_stock?: number;
	total_revenue?: number;
	total_cost?: number;
	created_at?: string;
}

export interface IResourceOrder {
	id: number;
	order_code: string;
	user_id: number;
	username?: string;
	full_name?: string;
	product_id: number;
	product_name: string;
	category: string;
	group_slug?: string;
	delivery_type?: 'instant_stock' | 'manual_fulfill';
	customer_input?: string;
	fulfillment_data?: string;
	quantity: number;
	local_qty?: number;
	api_qty?: number;
	api_provider_id?: number | null;
	api_provider_name?: string;
	api_order_ref?: string;
	source_summary?: 'local' | 'api' | 'hybrid' | 'manual' | string;
	unit_price: number;
	total_price: number;
	cost_price?: number;
	total_cost?: number;
	duration_days?: number;
	expires_at?: string;
	admin_note?: string;
	discount_percent: number;
	status: string;
	created_at: string;
	updated_at?: string;
}

export interface IResourceStockItem {
	id: number;
	content: string;
	status?: 'available' | 'sold';
	order_id?: number | null;
	created_at?: string;
	sold_at?: string | null;
}

export interface IPlatformMeta {
	key: string;
	label: string;
	icon: TIcons;
	color: TColor;
	accentHex: string;
}

export const PLATFORM_LIST: IPlatformMeta[] = [
	{
		key: 'facebook',
		label: 'Facebook',
		icon: 'CustomFacebook',
		color: 'info',
		accentHex: '#1877f2',
	},
	{ key: 'tiktok', label: 'TikTok', icon: 'MusicNote', color: 'dark', accentHex: '#fe2c55' },
	{
		key: 'instagram',
		label: 'Instagram',
		icon: 'PhotoCamera',
		color: 'secondary',
		accentHex: '#e1306c',
	},
	{
		key: 'youtube',
		label: 'YouTube',
		icon: 'SmartDisplay',
		color: 'danger',
		accentHex: '#ff0000',
	},
	{ key: 'telegram', label: 'Telegram', icon: 'Send', color: 'info', accentHex: '#229ed9' },
	{ key: 'shopee', label: 'Shopee', icon: 'Storefront', color: 'warning', accentHex: '#ee4d2d' },
	{
		key: 'threads',
		label: 'Threads',
		icon: 'AlternateEmail',
		color: 'dark',
		accentHex: '#1e293b',
	},
	{ key: 'twitter', label: 'X (Twitter)', icon: 'Tag', color: 'primary', accentHex: '#1da1f2' },
	{
		key: 'spotify',
		label: 'Spotify',
		icon: 'Headphones',
		color: 'success',
		accentHex: '#1db954',
	},
	{
		key: 'discord',
		label: 'Discord / Twitch',
		icon: 'Forum',
		color: 'primary',
		accentHex: '#5865f2',
	},
	{ key: 'all', label: 'Tất cả', icon: 'Public', color: 'dark', accentHex: '#0f172a' },
];

export function buildPlatformListFromGroups(smmGroups?: ICatalogGroup[]): IPlatformMeta[] {
	if (!Array.isArray(smmGroups) || smmGroups.length === 0) {
		return PLATFORM_LIST;
	}
	const mapped: IPlatformMeta[] = smmGroups.map((g) => ({
		key: g.slug,
		label: g.name,
		icon: (g.icon || 'Public') as TIcons,
		color: (g.color || 'primary') as TColor,
		accentHex: g.accent_hex || '#0e7490',
	}));
	return [
		...mapped,
		{ key: 'all', label: 'Tất cả', icon: 'Public', color: 'dark', accentHex: '#0f172a' },
	];
}

export const getPlatformMeta = (
	platform: string,
	customGroups?: ICatalogGroup[],
): IPlatformMeta => {
	const key = (platform || '').toLowerCase();
	if (Array.isArray(customGroups) && customGroups.length > 0) {
		const hit = customGroups.find((g) => g.slug.toLowerCase() === key);
		if (hit) {
			return {
				key: hit.slug,
				label: hit.name,
				icon: (hit.icon || 'Public') as TIcons,
				color: (hit.color || 'primary') as TColor,
				accentHex: hit.accent_hex || '#0e7490',
			};
		}
	}
	const found = PLATFORM_LIST.find((p) => p.key === key);
	return (
		found || {
			key: key || 'other',
			label: key ? key.toUpperCase() : 'Dịch vụ khác',
			icon: 'Bolt',
			color: 'info',
			accentHex: '#0e7490',
		}
	);
};

export interface IOrderStatusMeta {
	label: string;
	color: TColor;
	icon: TIcons;
}

export interface IServiceOpStatusMeta {
	key: 'active' | 'slow' | 'maintenance';
	label: string;
	shortLabel: string;
	dot: string;
	color: TColor;
}

export const getServiceOpStatusMeta = (status?: string | null): IServiceOpStatusMeta => {
	const s = String(status || 'active').toLowerCase();
	if (s === 'maintenance') {
		return {
			key: 'maintenance',
			label: 'Đang bảo trì',
			shortLabel: 'Bảo trì',
			dot: '🔴',
			color: 'danger',
		};
	}
	if (s === 'slow') {
		return {
			key: 'slow',
			label: 'Đang chậm / Quá tải',
			shortLabel: 'Đang chậm',
			dot: '🟡',
			color: 'warning',
		};
	}
	return {
		key: 'active',
		label: 'Hoạt động tốt',
		shortLabel: 'Tốt',
		dot: '🟢',
		color: 'success',
	};
};

export const getOrderStatusMeta = (status: string): IOrderStatusMeta => {
	const s = (status || '').toLowerCase();
	if (s === 'completed') return { label: 'Hoàn thành', color: 'success', icon: 'CheckCircle' };
	if (s === 'in progress') return { label: 'Đang chạy', color: 'info', icon: 'Autorenew' };
	if (s === 'processing') return { label: 'Đang xử lý', color: 'primary', icon: 'Sync' };
	if (s === 'pending') return { label: 'Chờ xử lý', color: 'warning', icon: 'HourglassEmpty' };
	if (s === 'partial') return { label: 'Hoàn 1 phần', color: 'secondary', icon: 'Warning' };
	if (s === 'canceled' || s === 'cancelled')
		return { label: 'Đã hủy', color: 'danger', icon: 'Cancel' };
	return { label: status || 'Không rõ', color: 'light', icon: 'Info' };
};

export const TICKET_CATEGORIES: { value: string; label: string }[] = [
	{ value: 'warranty', label: 'Bảo hành đơn hàng (Refill)' },
	{ value: 'deposit', label: 'Lỗi nạp tiền / Chưa cộng tiền' },
	{ value: 'speed', label: 'Kiểm tra tiến độ / Tăng tốc đơn' },
	{ value: 'cancel', label: 'Yêu cầu hủy đơn hàng' },
	{ value: 'other', label: 'Vấn đề khác / Hợp tác đại lý' },
];

export const BANK_OPTIONS = [
	{ id: 'VCB', name: 'Vietcombank' },
	{ id: 'OCB', name: 'OCB (Miễn phí Auto Casso)' },
	{ id: 'KLB', name: 'KienlongBank (Miễn phí Auto Casso)' },
	{ id: 'MB', name: 'MB Bank (Quân Đội)' },
	{ id: 'TCB', name: 'Techcombank' },
	{ id: 'ACB', name: 'ACB (Á Châu)' },
	{ id: 'BIDV', name: 'BIDV' },
	{ id: 'VPB', name: 'VPBank' },
	{ id: 'TPB', name: 'TPBank' },
	{ id: 'ICB', name: 'VietinBank' },
	{ id: 'STB', name: 'Sacombank' },
];

export function formatVnd(value: number | string | undefined | null): string {
	const num = Math.round(Number(value || 0));
	return `${num.toLocaleString('vi-VN')} đ`;
}

export function formatPerUnitVnd(ratePer1000: number | string | undefined | null): string {
	const unit = Number(ratePer1000 || 0) / 1000;
	if (unit <= 0) return '0 đ';
	if (unit < 10) return `${unit.toFixed(1).replace('.', ',')} đ`;
	return `${Math.round(unit).toLocaleString('vi-VN')} đ`;
}

export function formatNumber(value: number | string | undefined | null): string {
	const num = Number(value || 0);
	return num.toLocaleString('vi-VN');
}

/**
 * Tidies up raw/imported SMM service names for customer-facing display:
 * - Strips broken Windows flag emojis & decorative spam icons
 * - Removes noisy prefixes like "SV1 - " and stale hardcoded price snippets
 * - Converts cluttered [Bracket] blocks into clean uniform Vietnamese phrasing
 */
export function formatServiceDisplayName(raw?: string | null): string {
	let s = String(raw || '').trim();
	if (!s) return '';
	// Strip Regional Indicator flag emojis + common decorative emojis/symbols
	s = s
		.replace(/[\uD83C][\uDDE6-\uDDFF][\uD83C][\uDDE6-\uDDFF]/g, '')
		.replace(/[👍🔥❤️⚡🚀⭐💎👑✨🎁✅❌🔴🟡🟢♾∞]/gu, '')
		.replace(/\uFE0F|\u200D/g, '');
	// Remove noisy leading "SV1 - " / "Server 2 -" prefixes
	s = s.replace(/^(?:SV|Server)\s*\d+\s*[-:|–—]\s*/i, '');
	// Remove stale hardcoded price strings like "Chỉ 550đ/1k -"
	s = s.replace(/chỉ\s*[\d.,]+\s*đ\s*\/\s*1k\s*[-–—|•]?\s*/gi, '');
	// Convert [tag1 - tag2] into clean " - tag1, tag2"
	s = s.replace(/\s*\[([^\]]+)\]/g, (_, inner: string) => {
		const cleaned = inner
			.replace(/\s*[-–—|]+\s*/g, ', ')
			.replace(/^,\s*|,\s*$/g, '')
			.trim();
		return cleaned ? ` - ${cleaned}` : '';
	});
	// Normalize spacing & stray punctuation
	s = s
		.replace(/\s*\(\s*\)\s*/g, ' ')
		.replace(/\s+[—–]\s+/g, ' - ')
		.replace(/\s+-\s+-\s+/g, ' - ')
		.replace(/\s{2,}/g, ' ')
		.replace(/^[-–—•,\s]+|[-–—•,\s]+$/g, '')
		.trim();
	return s;
}

export function formatCategoryDisplayName(raw?: string | null): string {
	return String(raw || '')
		.replace(/[\uD83C][\uDDE6-\uDDFF][\uD83C][\uDDE6-\uDDFF]/g, '')
		.replace(/\s+[—–]\s+/g, ' - ')
		.replace(/\s{2,}/g, ' ')
		.trim();
}

export function formatDateTime(iso: string | undefined | null): string {
	if (!iso) return '-';
	const normalized = iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`;
	const d = new Date(normalized);
	if (Number.isNaN(d.getTime())) return iso;
	return d.toLocaleString('vi-VN', {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
	});
}

export function buildVietQrUrl(
	bankId: string,
	accountNo: string,
	accountName: string,
	amount: number,
	transferCode: string,
	qrOnly = false,
): string {
	const params = new URLSearchParams();
	if (amount > 0) params.set('amount', String(Math.round(amount)));
	if (transferCode) params.set('addInfo', transferCode);
	if (accountName) params.set('accountName', accountName);
	const tpl = qrOnly ? 'qr_only' : 'compact2';
	return `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(
		accountNo,
	)}-${tpl}.png?${params.toString()}`;
}

export function buildPaymentChannelQrUrl(
	channel: IPaymentChannel,
	amount: number,
	transferCode: string,
	qrOnly = false,
): string {
	const customUrl = String(channel.qr_image_url || '').trim();
	if (/^https?:\/\//i.test(customUrl)) {
		return customUrl;
	}
	if (channel.type === 'momo') {
		const cleanPhone = String(channel.account_no || '').replace(/\s+/g, '');
		if (!cleanPhone) return '';
		const momoData = `2|99|${cleanPhone}|${channel.account_name || 'S88'}||0|0|${Math.max(
			0,
			Math.round(amount || 0),
		)}|${transferCode || ''}|transfer_myqr`;
		return `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=4&ecc=H&data=${encodeURIComponent(
			momoData,
		)}`;
	}
	if (!channel.account_no) return '';
	return buildVietQrUrl(
		channel.bank_id,
		channel.account_no,
		channel.account_name,
		amount,
		transferCode,
		qrOnly,
	);
}

export const TOKEN_STORAGE_KEY = 's88_auth_token';

export async function apiRequest<T = any>(
	path: string,
	options: {
		method?: string;
		body?: unknown;
		token?: string | null;
	} = {},
): Promise<T> {
	const authToken =
		options.token !== undefined ? options.token : localStorage.getItem(TOKEN_STORAGE_KEY);
	const headers: Record<string, string> = {
		Accept: 'application/json',
	};
	if (options.body !== undefined) {
		headers['Content-Type'] = 'application/json';
	}
	if (authToken) {
		headers.Authorization = `Bearer ${authToken}`;
	}

	const response = await fetch(path, {
		method: options.method || 'GET',
		headers,
		body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
	});

	const text = await response.text();
	let data: any = {};
	try {
		data = text ? JSON.parse(text) : {};
	} catch (err) {
		data = { error: text || `Lỗi kết nối máy chủ (HTTP ${response.status})` };
	}

	if (!response.ok) {
		throw new Error(data.error || `Yêu cầu thất bại (HTTP ${response.status})`);
	}
	return data as T;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
	try {
		if (navigator.clipboard && navigator.clipboard.writeText) {
			await navigator.clipboard.writeText(text);
			return true;
		}
		const textarea = document.createElement('textarea');
		textarea.value = text;
		document.body.appendChild(textarea);
		textarea.select();
		document.execCommand('copy');
		document.body.removeChild(textarea);
		return true;
	} catch (err) {
		return false;
	}
}

export function downloadTextFile(filename: string, content: string): void {
	const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	URL.revokeObjectURL(url);
}

export type { IXlsxColumnSpec };

/**
 * Exports tabular data to a genuine native Microsoft Excel (.xlsx) workbook
 * with title banner, styled crimson table headers, auto-fitted column widths,
 * frozen panes, auto-filter, numeric currency formatting, and optional SUM row.
 */
export function exportTableToExcel(
	filename: string,
	sheetTitle: string,
	headers: (string | IXlsxColumnSpec)[],
	rows: (string | number | null | undefined)[][],
	reportTitle?: string,
): void {
	const columns: IXlsxColumnSpec[] = headers.map((h) => {
		if (typeof h !== 'string') return h;
		const lower = h.toLowerCase();
		if (lower.includes('vnđ') || lower.includes('thành tiền') || lower.includes('số tiền') || lower.includes('thực nhận')) {
			return { header: h, type: 'currency', sum: true };
		}
		if (lower.includes('trạng thái')) {
			return { header: h, type: 'status' };
		}
		if (lower.includes('số lượng') || lower === 'gốc' || lower === 'còn lại') {
			return { header: h, type: 'number' };
		}
		return { header: h, type: 'text' };
	});

	downloadXlsxWorkbook({
		filename,
		sheetTitle,
		reportTitle,
		columns,
		rows,
	});
}

export async function downloadAdminCsv(
	type: 'users' | 'orders' | 'deposits' | 'resource_orders' | 'audit_logs',
): Promise<void> {
	const authToken = localStorage.getItem(TOKEN_STORAGE_KEY);
	const res = await fetch(`/api/admin/export/csv?type=${encodeURIComponent(type)}`, {
		headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
	});
	if (!res.ok) {
		const txt = await res.text();
		throw new Error(txt || `Không thể xuất báo cáo CSV (HTTP ${res.status})`);
	}
	const blob = await res.blob();
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = `s88-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	URL.revokeObjectURL(url);
}

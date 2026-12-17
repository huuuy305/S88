import { TColor } from '../type/color-type';
import { TIcons } from '../type/icons-type';

export interface ISmmUser {
	id: number;
	username: string;
	email: string;
	full_name: string;
	role: 'user' | 'admin';
	tier: 'member' | 'ctv' | 'agency' | 'npp';
	tier_label: string;
	tier_discount: number;
	tier_color: TColor;
	balance: number;
	total_deposited: number;
	total_spent: number;
	api_key: string;
	phone: string;
	is_active: boolean;
	created_at: string;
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
	refill_available: number;
	refill_id: string;
	refill_status: string;
	voucher_code?: string;
	discount_amount?: number;
	drip_runs?: number;
	drip_interval?: number;
	failover_used?: number;
	mode: 'demo' | 'live';
	created_at: string;
	updated_at: string;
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
	type: 'deposit' | 'order' | 'resource' | 'refund' | 'adjust' | 'affiliate' | 'giftcode';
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
	telegram_notify_deposit: boolean;
	telegram_notify_order: boolean;
	telegram_notify_ticket: boolean;
	telegram_notify_error: boolean;
	affiliate_enabled: boolean;
	affiliate_percent: number;
}

export interface IAffiliateSummary {
	enabled: boolean;
	commission_percent: number;
	referral_code: string;
	referred_count: number;
	total_earned: number;
	referred_users: {
		id: number;
		username: string;
		full_name: string;
		total_deposited: number;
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

export interface ITicket {
	id: number;
	user_id: number;
	username?: string;
	full_name?: string;
	order_id: number | null;
	category: string;
	subject: string;
	status: 'open' | 'answered' | 'closed';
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
	created_at: string;
}

export interface IAnnouncement {
	id: number;
	title: string;
	content: string;
	level: TColor;
	is_pinned: number;
	created_at: string;
}

export interface ITierInfo {
	key: string;
	label: string;
	discountPercent: number;
	minDeposit: number;
	color: TColor;
}

export interface IResourceProduct {
	id: number;
	category: string;
	name: string;
	description: string;
	country: string;
	warranty: string;
	format_hint: string;
	price: number;
	original_price: number;
	effective_price?: number;
	discount_percent?: number;
	badge: string;
	is_active: boolean | number;
	sold_count: number;
	stock_count?: number;
	available_stock?: number;
	sold_stock?: number;
	total_revenue?: number;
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
	quantity: number;
	unit_price: number;
	total_price: number;
	discount_percent: number;
	status: string;
	created_at: string;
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
	{ key: 'all', label: 'Tất cả', icon: 'Public', color: 'primary', accentHex: '#6c5dd3' },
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
		accentHex: '#6c5dd3',
	},
	{ key: 'twitter', label: 'X (Twitter)', icon: 'Tag', color: 'primary', accentHex: '#1da1f2' },
];

export const getPlatformMeta = (platform: string): IPlatformMeta => {
	const found = PLATFORM_LIST.find((p) => p.key === (platform || '').toLowerCase());
	return (
		found || {
			key: 'other',
			label: 'Dịch vụ khác',
			icon: 'Bolt',
			color: 'primary',
			accentHex: '#6c5dd3',
		}
	);
};

export interface IOrderStatusMeta {
	label: string;
	color: TColor;
	icon: TIcons;
}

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
	{ id: 'MB', name: 'MB Bank (Quân Đội)' },
	{ id: 'VCB', name: 'Vietcombank' },
	{ id: 'TCB', name: 'Techcombank' },
	{ id: 'ACB', name: 'ACB (Á Châu)' },
	{ id: 'BIDV', name: 'BIDV' },
	{ id: 'VPB', name: 'VPBank' },
	{ id: 'TPB', name: 'TPBank' },
	{ id: 'ICB', name: 'VietinBank' },
	{ id: 'STB', name: 'Sacombank' },
	{ id: 'OCB', name: 'OCB' },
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

export function formatDateTime(iso: string | undefined | null): string {
	if (!iso) return '—';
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
): string {
	const params = new URLSearchParams();
	if (amount > 0) params.set('amount', String(Math.round(amount)));
	if (transferCode) params.set('addInfo', transferCode);
	if (accountName) params.set('accountName', accountName);
	return `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(
		accountNo,
	)}-compact2.png?${params.toString()}`;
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

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PageWrapper from '../../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../../layout/SubHeader/SubHeader';
import Page from '../../../layout/Page/Page';
import Card, {
	CardBody,
	CardHeader,
	CardLabel,
	CardSubTitle,
	CardTitle,
} from '../../../components/bootstrap/Card';
import Button from '../../../components/bootstrap/Button';
import Icon from '../../../components/icon/Icon';
import Input from '../../../components/bootstrap/forms/Input';
import Spinner from '../../../components/bootstrap/Spinner';
import Modal, {
	ModalBody,
	ModalFooter,
	ModalHeader,
	ModalTitle,
} from '../../../components/bootstrap/Modal';
import showNotification from '../../../components/extras/showNotification';
import { AdminSecurityAndBackupCards } from '../../../components/s88/AdminSecurityAndBackupCards';
import {
	apiRequest,
	BANK_OPTIONS,
	buildPaymentChannelQrUrl,
	copyTextToClipboard,
	formatDateTime,
	formatNumber,
	formatVnd,
	getPlatformMeta,
	IApiProvider,
	IAutomationStatus,
	IDepositBonusPromo,
	IFetchedRemoteService,
	IIntegrationsConfig,
	IPaymentChannel,
	IWatchdogStatus,
	PLATFORM_LIST,
} from '../../../services/api';

interface IBankSettings {
	bank_id: string;
	bank_name: string;
	bank_account_no: string;
	bank_account_name: string;
	payment_channels?: IPaymentChannel[];
	deposit_prefix: string;
	deposit_bonus_percent: number;
	deposit_bonus_start?: string;
	deposit_bonus_end?: string;
	deposit_bonus_label?: string;
	deposit_bonus_promo?: IDepositBonusPromo;
	deposit_min_amount: number;
}

function toLocalDatetimeInput(date: Date): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
		date.getHours(),
	)}:${pad(date.getMinutes())}`;
}

interface IProviderForm {
	id?: number;
	name: string;
	api_url: string;
	api_key: string;
	mode: 'demo' | 'live';
	currency: 'VND' | 'USD';
	exchange_rate: number;
	default_markup: number;
	note: string;
	is_active: boolean;
}

const EMPTY_PROVIDER: IProviderForm = {
	name: '',
	api_url: 'https://smm.vn/api/v2',
	api_key: '',
	mode: 'demo',
	currency: 'USD',
	exchange_rate: 25800,
	default_markup: 25,
	note: '',
	is_active: true,
};

interface IVerifiedProviderPreset {
	key: string;
	group: 'vn' | 'global';
	name: string;
	api_url: string;
	currency: 'VND' | 'USD';
	exchange_rate: number;
	default_markup: number;
	note: string;
}

const VERIFIED_PROVIDER_PRESETS: IVerifiedProviderPreset[] = [
	// Nhóm Việt Nam & Hybrid (Mạnh Via Việt, nạp Bank VN / USDT)
	{
		key: 'smm_vn',
		group: 'vn',
		name: 'SMM.vn (Giá gốc siêu rẻ VN + Global)',
		api_url: 'https://smm.vn/api/v2',
		currency: 'USD',
		exchange_rate: 25800,
		default_markup: 25,
		note: 'Đã kiểm chứng sống (788ms). TikTok View ~$0.0143 (~369đ/1k), Tim VN ~$0.20, Follow TT ~$0.73, FB Like ~$0.084.',
	},
	{
		key: '1mm_me',
		group: 'vn',
		name: '1MM.me (tên mới của 1DG.me)',
		api_url: 'https://1mm.me/api/v2',
		currency: 'USD',
		exchange_rate: 25800,
		default_markup: 25,
		note: 'Đã kiểm chứng sống (437ms - nhanh nhất). Nguồn sỉ đa nền tảng VN + Quốc tế, hỗ trợ Bank & USDT.',
	},
	{
		key: 'baostar',
		group: 'vn',
		name: 'BaoStar SMM (Việt Nam)',
		api_url: 'https://smm.baostar.net/api/v2',
		currency: 'VND',
		exchange_rate: 1,
		default_markup: 25,
		note: 'Mạnh dịch vụ Facebook/TikTok/Shopee nick Việt, nạp VietQR tự động.',
	},
	{
		key: 'subgiare',
		group: 'vn',
		name: 'SubGiaRe (Việt Nam)',
		api_url: 'https://subgiare.org/api/v2',
		currency: 'VND',
		exchange_rate: 1,
		default_markup: 25,
		note: 'Đã kiểm chứng sống (853ms). Nguồn Việt phổ biến, nhiều server Facebook/TikTok Việt.',
	},
	{
		key: 'smmpanelvi',
		group: 'vn',
		name: 'SmmPanelVi (Việt Nam)',
		api_url: 'https://smmpanelvi.com/api/v2',
		currency: 'VND',
		exchange_rate: 1,
		default_markup: 25,
		note: 'Đã kiểm chứng sống (938ms). Chuẩn API V2 tốc độ cao.',
	},
	{
		key: 'like_vn',
		group: 'vn',
		name: 'Like.vn (Việt Nam)',
		api_url: 'https://like.vn/api/v2',
		currency: 'VND',
		exchange_rate: 1,
		default_markup: 25,
		note: 'Đã kiểm chứng sống (1.3s). Hoạt động lâu năm tại Việt Nam.',
	},
	{
		key: 'smmviet',
		group: 'vn',
		name: 'SMMViet (Việt Nam)',
		api_url: 'https://smmviet.vn/api/v2',
		currency: 'VND',
		exchange_rate: 1,
		default_markup: 25,
		note: 'Đã kiểm chứng sống. Chuẩn API V2 PerfectPanel, hỗ trợ VietQR.',
	},
	{
		key: 'trumsmm',
		group: 'vn',
		name: 'TrumSMM (Việt Nam)',
		api_url: 'https://trumsmm.vn/api/v2',
		currency: 'VND',
		exchange_rate: 1,
		default_markup: 25,
		note: 'Đã kiểm chứng sống. Đa dạng gói tương tác Facebook/TikTok Việt.',
	},
	{
		key: 'dichvulight',
		group: 'vn',
		name: 'DichVuLight (Việt Nam)',
		api_url: 'https://smm.dichvulight.vn/api/v2',
		currency: 'VND',
		exchange_rate: 1,
		default_markup: 25,
		note: 'Đã kiểm chứng sống. Chuẩn API V2.',
	},
	// Nhóm Quốc tế (USD - Giá tận gốc, kho 3.000–6.000+ dịch vụ, nạp USDT)
	{
		key: 'smmflare',
		group: 'global',
		name: 'SMMFlare (Quốc tế - 5.900+ gói siêu rẻ)',
		api_url: 'https://smmflare.com/api/v2',
		currency: 'USD',
		exchange_rate: 25800,
		default_markup: 30,
		note: 'Đã kiểm chứng sống (1.4s). TikTok View $0.02 (~516đ/1k), Tele Mem $0.06 (~1.548đ/1k), IG Like $0.08, YT View $0.36.',
	},
	{
		key: 'smmglobe',
		group: 'global',
		name: 'SMMGlobe (Quốc tế - YouTube Ads & FB rẻ)',
		api_url: 'https://smmglobe.com/api/v2',
		currency: 'USD',
		exchange_rate: 25800,
		default_markup: 30,
		note: 'Đã kiểm chứng sống (1.6s, 2.600+ gói). YouTube Views Google Ads Non-Drop chỉ $0.192 (~4.954đ/1k), FB Follow $0.193.',
	},
	{
		key: 'smmkings',
		group: 'global',
		name: 'SMMKings (Quốc tế - IG rẻ, nạp USDT từ $1)',
		api_url: 'https://smmkings.com/api/v2',
		currency: 'USD',
		exchange_rate: 25800,
		default_markup: 30,
		note: 'Đã kiểm chứng sống (3.400+ gói). IG Follower HQ $0.375 (~9.675đ/1k), Tele $0.084. Nạp USDT tối thiểu $1 (+5% thưởng).',
	},
	{
		key: 'peakerr',
		group: 'global',
		name: 'Peakerr (Quốc tế - API cực nhanh)',
		api_url: 'https://peakerr.com/api/v2',
		currency: 'USD',
		exchange_rate: 25800,
		default_markup: 30,
		note: 'Đã kiểm chứng sống (1.17s - nhanh nhất nhóm Global). Nguồn sỉ gốc cho Reseller, giá sàn từ $0.01/1k.',
	},
	{
		key: 'jap',
		group: 'global',
		name: 'JustAnotherPanel / JAP (Nguồn sỉ gốc Top 1)',
		api_url: 'https://justanotherpanel.com/api/v2',
		currency: 'USD',
		exchange_rate: 25800,
		default_markup: 30,
		note: 'Đã kiểm chứng sống (1.59s). Nguồn sỉ gốc lâu đời nhất thế giới, giá sàn cực thấp, nạp USDT/Crypto.',
	},
	{
		key: 'morethanpanel',
		group: 'global',
		name: 'MoreThanPanel / MTP (5.000+ gói phân hạng)',
		api_url: 'https://morethanpanel.com/api/v2',
		currency: 'USD',
		exchange_rate: 25800,
		default_markup: 30,
		note: 'Đã kiểm chứng sống (1.9s). Phân hạng chất lượng rõ ràng (Basic/Medium/Elite), rất mạnh TikTok/IG/YT/Spotify.',
	},
	{
		key: 'smmraja',
		group: 'global',
		name: 'SMMRaja (Quốc tế - từ 2014, USDT $1 +5%)',
		api_url: 'https://www.smmraja.com/api/v2',
		currency: 'USD',
		exchange_rate: 25800,
		default_markup: 30,
		note: 'Đã kiểm chứng sống (1.9s). Hỗ trợ Binance Pay / Cryptomus USDT từ $1 (+5% thưởng).',
	},
	{
		key: 'smmheaven',
		group: 'global',
		name: 'SMMHeaven (Quốc tế - Ổn định, ít tụt R30)',
		api_url: 'https://smm-heaven.net/api/v2',
		currency: 'USD',
		exchange_rate: 25800,
		default_markup: 30,
		note: 'Đã kiểm chứng sống (1.065 gói). Thiên về dịch vụ bảo hành Refill 30 ngày ít tụt (FB Follow R30 $0.39, Tele 30D $0.43).',
	},
	{
		key: 'smmfollows',
		group: 'global',
		name: 'SMMFollows (Quốc tế - Giá sàn từ $0.01)',
		api_url: 'https://smmfollows.com/api/v2',
		currency: 'USD',
		exchange_rate: 25800,
		default_markup: 30,
		note: 'Đã kiểm chứng sống (1.7s). Nguồn sỉ đại lý quốc tế, đa dạng dịch vụ số lượng lớn.',
	},
	{
		key: 'yoyomedia',
		group: 'global',
		name: 'YoYoMedia (Ấn Độ / Quốc tế - Giá cực rẻ)',
		api_url: 'https://yoyomedia.in/api/v2',
		currency: 'USD',
		exchange_rate: 25800,
		default_markup: 30,
		note: 'Đã kiểm chứng sống (1.11s). Nguồn gốc Ấn Độ chuyên IG/YouTube/Telegram giá rất thấp.',
	},
];

const AdminProviderPage = () => {
	const [activeTab, setActiveTab] = useState<'providers' | 'import' | 'vietqr' | 'integrations'>(
		'providers',
	);

	// Providers & Automation Worker state
	const [providers, setProviders] = useState<IApiProvider[]>([]);
	const [bankSettings, setBankSettings] = useState<IBankSettings | null>(null);
	const [automation, setAutomation] = useState<IAutomationStatus | null>(null);
	const [watchdog, setWatchdog] = useState<IWatchdogStatus | null>(null);
	const [busyWatchdog, setBusyWatchdog] = useState<boolean>(false);
	const [integrations, setIntegrations] = useState<IIntegrationsConfig | null>(null);
	const [envStatus, setEnvStatus] = useState<{
		env_file_exists: boolean;
		override_db: boolean;
		configured_count: number;
		total_count: number;
		keys: { key: string; label: string; configured: boolean }[];
	} | null>(null);
	const [telegramTokenInput, setTelegramTokenInput] = useState<string>('');
	const [savingIntegrations, setSavingIntegrations] = useState<boolean>(false);
	const [testingTelegram, setTestingTelegram] = useState<boolean>(false);
	const [simUsername, setSimUsername] = useState<string>('demo');
	const [simAmount, setSimAmount] = useState<number>(50000);
	const [simulatingWebhook, setSimulatingWebhook] = useState<boolean>(false);
	const [busyAutomation, setBusyAutomation] = useState<boolean>(false);
	const [loading, setLoading] = useState<boolean>(true);
	const [busyProviderId, setBusyProviderId] = useState<number | null>(null);

	// Provider modal state
	const [provModalOpen, setProvModalOpen] = useState<boolean>(false);
	const [provForm, setProvForm] = useState<IProviderForm>(EMPTY_PROVIDER);
	const [savingProv, setSavingProv] = useState<boolean>(false);

	// Service Browser / Cross-Provider Price-Compare Importer state (0 = Compare ALL active providers)
	const [selectedImportProviderId, setSelectedImportProviderId] = useState<number>(0);
	const [importMarkup, setImportMarkup] = useState<number>(25);
	const [fetchingRemote, setFetchingRemote] = useState<boolean>(false);
	const [remoteServices, setRemoteServices] = useState<IFetchedRemoteService[]>([]);
	const [remoteMode, setRemoteMode] = useState<string>('');
	const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
	const [importing, setImporting] = useState<boolean>(false);
	const [impPlatform, setImpPlatform] = useState<string>('all');
	const [impSearch, setImpSearch] = useState<string>('');
	const [impSort, setImpSort] = useState<'cheapest' | 'expensive' | 'default'>('cheapest');
	const [impOnlyNew, setImpOnlyNew] = useState<boolean>(false);
	const [impRefillOnly, setImpRefillOnly] = useState<boolean>(false);

	// VietQR Save state
	const [savingBank, setSavingBank] = useState<boolean>(false);
	const [previewChannelId, setPreviewChannelId] = useState<string>('');

	const loadAll = useCallback(async () => {
		setLoading(true);
		try {
			const [pRes, bRes, aRes, wRes, iRes, eRes] = await Promise.all([
				apiRequest<{ providers: IApiProvider[] }>('/api/admin/providers'),
				apiRequest<{ settings: IBankSettings }>('/api/admin/provider'),
				apiRequest<{ automation: IAutomationStatus }>('/api/admin/automation'),
				apiRequest<{ watchdog: IWatchdogStatus }>('/api/admin/watchdog'),
				apiRequest<{ integrations: IIntegrationsConfig }>('/api/admin/integrations'),
				apiRequest<{
					env: {
						env_file_exists: boolean;
						override_db: boolean;
						configured_count: number;
						total_count: number;
						keys: { key: string; label: string; configured: boolean }[];
					};
				}>('/api/admin/env-status').catch(() => ({ env: null })),
			]);
			const pList = pRes.providers || [];
			setProviders(pList);
			setBankSettings(bRes.settings);
			setAutomation(aRes.automation || null);
			setWatchdog(wRes.watchdog || null);
			setIntegrations(iRes.integrations || null);
			setEnvStatus(eRes.env || null);
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu nguồn API', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	const handleUpdateAutomation = async (patch: { enabled?: boolean; interval_sec?: number }) => {
		setBusyAutomation(true);
		try {
			const res = await apiRequest<{ automation: IAutomationStatus; message: string }>(
				'/api/admin/automation',
				{ method: 'PUT', body: patch },
			);
			setAutomation(res.automation);
			showNotification('Tự động đồng bộ đơn', res.message, 'success');
		} catch (err: any) {
			showNotification('Lỗi cập nhật tự động hóa', err.message, 'danger');
		} finally {
			setBusyAutomation(false);
		}
	};

	const handleRunAutomationNow = async () => {
		setBusyAutomation(true);
		try {
			const res = await apiRequest<{ automation: IAutomationStatus; message: string }>(
				'/api/admin/automation/run-now',
				{ method: 'POST', body: { include_demo: true } },
			);
			setAutomation(res.automation);
			showNotification('Đồng bộ hoàn tất', res.message, 'info');
		} catch (err: any) {
			showNotification('Lỗi chạy đồng bộ', err.message, 'danger');
		} finally {
			setBusyAutomation(false);
		}
	};

	const handleUpdateWatchdog = async (patch: Partial<IWatchdogStatus>) => {
		setBusyWatchdog(true);
		try {
			const res = await apiRequest<{ watchdog: IWatchdogStatus; message: string }>(
				'/api/admin/watchdog',
				{ method: 'PUT', body: patch },
			);
			setWatchdog(res.watchdog);
			showNotification('Cập nhật Auto-Guard thành công', res.message, 'success');
		} catch (err: any) {
			showNotification('Lỗi cập nhật Auto-Guard', err.message, 'danger');
		} finally {
			setBusyWatchdog(false);
		}
	};

	const handleRunWatchdogNow = async (providerId?: number) => {
		setBusyWatchdog(true);
		if (providerId) setBusyProviderId(providerId);
		try {
			const res = await apiRequest<{ watchdog: IWatchdogStatus; message: string }>(
				'/api/admin/watchdog/run-now',
				{ method: 'POST', body: providerId ? { provider_id: providerId } : {} },
			);
			setWatchdog(res.watchdog);
			showNotification('Kiểm tra sức khỏe API hoàn tất', res.message, 'info');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi quét sức khỏe API', err.message, 'danger');
		} finally {
			setBusyWatchdog(false);
			setBusyProviderId(null);
		}
	};

	const handleSimulateIncident = async (
		p: IApiProvider,
		targetState: 'down' | 'slow' | 'recover',
	) => {
		setBusyProviderId(p.id);
		try {
			const res = await apiRequest<{ watchdog: IWatchdogStatus; message: string }>(
				'/api/admin/watchdog/simulate',
				{ method: 'POST', body: { provider_id: p.id, state: targetState } },
			);
			setWatchdog(res.watchdog);
			showNotification(
				targetState === 'recover'
					? 'Auto-Guard: Đã tự phục hồi'
					: 'Auto-Guard đã kích hoạt',
				res.message,
				targetState === 'recover' ? 'success' : 'warning',
			);
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi mô phỏng sự cố', err.message, 'danger');
		} finally {
			setBusyProviderId(null);
		}
	};

	useEffect(() => {
		loadAll();
	}, [loadAll]);

	// --- Provider CRUD ---
	const openAddProvider = () => {
		setProvForm(EMPTY_PROVIDER);
		setProvModalOpen(true);
	};

	const openEditProvider = (p: IApiProvider) => {
		setProvForm({
			id: p.id,
			name: p.name,
			api_url: p.api_url,
			api_key: '',
			mode: p.mode,
			currency: p.currency,
			exchange_rate: p.exchange_rate,
			default_markup: p.default_markup,
			note: p.note,
			is_active: p.is_active,
		});
		setProvModalOpen(true);
	};

	const handleSaveProvider = async (e: React.FormEvent) => {
		e.preventDefault();
		setSavingProv(true);
		try {
			if (provForm.id) {
				const res = await apiRequest<{ message: string }>(
					`/api/admin/providers/${provForm.id}`,
					{
						method: 'PUT',
						body: {
							...provForm,
							api_key: provForm.api_key.trim() || undefined,
						},
					},
				);
				showNotification('Đã cập nhật nguồn API', res.message, 'success');
			} else {
				const res = await apiRequest<{ message: string }>('/api/admin/providers', {
					method: 'POST',
					body: provForm,
				});
				showNotification('Thêm nguồn API mới thành công', res.message, 'success');
			}
			setProvModalOpen(false);
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi lưu nguồn API', err.message, 'danger');
		} finally {
			setSavingProv(false);
		}
	};

	const handleDeleteProvider = async (p: IApiProvider) => {
		try {
			const res = await apiRequest<{ message: string }>(`/api/admin/providers/${p.id}`, {
				method: 'DELETE',
			});
			showNotification('Xóa / Tắt nguồn API', res.message, 'info');
			await loadAll();
		} catch (err: any) {
			showNotification('Không thể xóa nguồn', err.message, 'danger');
		}
	};

	const handleTestBalance = async (p: IApiProvider) => {
		setBusyProviderId(p.id);
		try {
			const res = await apiRequest<{
				balance: string;
				currency: string;
				mode: string;
				message: string;
			}>(`/api/admin/providers/${p.id}/test`, { method: 'POST' });
			showNotification(
				`Số dư ${p.name}`,
				`${Number(res.balance).toLocaleString('vi-VN')} ${
					res.currency
				} (${res.mode.toUpperCase()}) - ${res.message}`,
				'success',
			);
			await loadAll();
		} catch (err: any) {
			showNotification(`Lỗi kết nối ${p.name}`, err.message, 'danger');
		} finally {
			setBusyProviderId(null);
		}
	};

	const handleSyncPrices = async (p: IApiProvider) => {
		setBusyProviderId(p.id);
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/providers/${p.id}/sync-prices`,
				{
					method: 'POST',
				},
			);
			showNotification('Đồng bộ giá hoàn tất', res.message, 'success');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi đồng bộ giá', err.message, 'danger');
		} finally {
			setBusyProviderId(null);
		}
	};

	const getRemoteKey = useCallback(
		(s: IFetchedRemoteService) =>
			`${s.provider_id || selectedImportProviderId}:${s.remote_service_id}`,
		[selectedImportProviderId],
	);

	// --- Price-Compare Selective Service Browser / Cross-Provider Importer ---
	const fetchRemoteServices = async (providerId: number, markupVal: number) => {
		setFetchingRemote(true);
		setSelectedIds({});
		try {
			if (providerId === 0) {
				const res = await apiRequest<{
					providers_checked: { id: number; name: string; ok: boolean; count: number }[];
					total_matched: number;
					items: IFetchedRemoteService[];
				}>('/api/admin/providers/compare-prices', {
					method: 'POST',
					body: { markup_percent: markupVal, limit: 300 },
				});
				setRemoteServices(res.items || []);
				setRemoteMode('compare');
				const okCount = (res.providers_checked || []).filter((p) => p.ok).length;
				showNotification(
					'Đã so sánh giá tất cả nguồn',
					`Quét xong ${okCount}/${res.providers_checked?.length || 0} nguồn (${
						res.total_matched
					} gói) và gắn nhãn gói Rẻ nhất theo từng nền tảng!`,
					'success',
				);
			} else {
				const res = await apiRequest<{
					mode: string;
					total: number;
					services: IFetchedRemoteService[];
				}>(`/api/admin/providers/${providerId}/fetch-services`, {
					method: 'POST',
					body: { markup_percent: markupVal },
				});
				setRemoteServices(res.services || []);
				setRemoteMode(res.mode);
				showNotification(
					'Đã tải bảng giá nguồn',
					`Tìm thấy ${res.total} dịch vụ (${
						res.mode === 'live' ? 'Dữ liệu thật từ API' : 'Bảng giá mẫu Demo'
					}). Sắp xếp sẵn từ rẻ đến đắt!`,
					'info',
				);
			}
		} catch (err: any) {
			showNotification('Không tải được dịch vụ từ nguồn', err.message, 'danger');
		} finally {
			setFetchingRemote(false);
		}
	};

	const openImporterForProvider = (p: IApiProvider) => {
		setSelectedImportProviderId(p.id);
		setImportMarkup(p.default_markup || 25);
		setActiveTab('import');
		fetchRemoteServices(p.id, p.default_markup || 25);
	};

	const filteredRemote = useMemo(() => {
		const q = impSearch.trim().toLowerCase();
		const list = remoteServices.filter((s) => {
			if (impPlatform !== 'all' && s.platform !== impPlatform) return false;
			if (impOnlyNew && s.already_imported) return false;
			if (impRefillOnly && !s.refill) return false;
			if (
				q &&
				!s.name.toLowerCase().includes(q) &&
				!s.category.toLowerCase().includes(q) &&
				!s.remote_service_id.toLowerCase().includes(q)
			) {
				return false;
			}
			return true;
		});
		if (impSort === 'cheapest') {
			return [...list].sort((a, b) => a.cost_vnd - b.cost_vnd);
		}
		if (impSort === 'expensive') {
			return [...list].sort((a, b) => b.cost_vnd - a.cost_vnd);
		}
		return list;
	}, [remoteServices, impPlatform, impSearch, impSort, impOnlyNew, impRefillOnly]);

	const selectedCount = useMemo(
		() => Object.values(selectedIds).filter(Boolean).length,
		[selectedIds],
	);

	const toggleSelectAllVisible = () => {
		const allSelected =
			filteredRemote.length > 0 && filteredRemote.every((s) => selectedIds[getRemoteKey(s)]);
		const next = { ...selectedIds };
		filteredRemote.forEach((s) => {
			next[getRemoteKey(s)] = !allSelected;
		});
		setSelectedIds(next);
	};

	const handleImportSelected = async () => {
		const chosen = remoteServices.filter((s) => selectedIds[getRemoteKey(s)]);
		if (chosen.length === 0) {
			showNotification(
				'Chưa chọn dịch vụ',
				'Hãy tích chọn ít nhất 1 dịch vụ rẻ muốn nhập.',
				'warning',
			);
			return;
		}
		setImporting(true);
		try {
			// Group selected services by provider_id so cross-provider picks import cleanly in 1 click
			const byProvider: Record<number, IFetchedRemoteService[]> = {};
			chosen.forEach((s) => {
				const pid = Number(s.provider_id || selectedImportProviderId || 1);
				if (!byProvider[pid]) byProvider[pid] = [];
				byProvider[pid].push(s);
			});

			let totalCreated = 0;
			let totalUpdated = 0;
			const pids = Object.keys(byProvider).map(Number);
			await Promise.all(
				pids.map(async (pid) => {
					const res = await apiRequest<{ created: number; updated: number }>(
						`/api/admin/providers/${pid}/import-services`,
						{
							method: 'POST',
							body: {
								markup_percent: importMarkup,
								services: byProvider[pid],
							},
						},
					);
					totalCreated += Number(res.created || 0);
					totalUpdated += Number(res.updated || 0);
				}),
			);

			showNotification(
				'Nhập dịch vụ thành công',
				`Đã nhập từ ${pids.length} nguồn (Thêm mới: ${totalCreated}, Cập nhật: ${totalUpdated})!`,
				'success',
			);
			setSelectedIds({});
			await loadAll();
			await fetchRemoteServices(selectedImportProviderId, importMarkup);
		} catch (err: any) {
			showNotification('Lỗi nhập dịch vụ', err.message, 'danger');
		} finally {
			setImporting(false);
		}
	};

	// --- VietQR Bank Save ---
	const handleSaveBank = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!bankSettings) return;
		setSavingBank(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/provider', {
				method: 'PUT',
				body: bankSettings,
			});
			showNotification('Đã lưu ngân hàng VietQR', res.message, 'success');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi lưu ngân hàng', err.message, 'danger');
		} finally {
			setSavingBank(false);
		}
	};

	const applyQuickDepositPromo = (percent: number, durationHours: number, label: string) => {
		if (percent <= 0) {
			setBankSettings((prev) =>
				prev
					? {
							...prev,
							deposit_bonus_percent: 0,
							deposit_bonus_start: '',
							deposit_bonus_end: '',
							deposit_bonus_label: '',
					  }
					: prev,
			);
			return;
		}
		const now = new Date();
		const end = new Date(now.getTime() + durationHours * 3600 * 1000);
		setBankSettings((prev) =>
			prev
				? {
						...prev,
						deposit_bonus_percent: percent,
						deposit_bonus_start: toLocalDatetimeInput(now),
						deposit_bonus_end: toLocalDatetimeInput(end),
						deposit_bonus_label: label,
				  }
				: prev,
		);
	};

	// --- Multi-Bank & MoMo Channels Editor Helpers ---
	const paymentChannels: IPaymentChannel[] = useMemo(() => {
		if (!bankSettings) return [];
		if (
			Array.isArray(bankSettings.payment_channels) &&
			bankSettings.payment_channels.length > 0
		) {
			return bankSettings.payment_channels;
		}
		return [
			{
				id: 'ch_primary',
				type: 'bank',
				bank_id: bankSettings.bank_id || 'VCB',
				bank_name: bankSettings.bank_name || 'Vietcombank',
				account_no: bankSettings.bank_account_no || '',
				account_name: bankSettings.bank_account_name || '',
				note: '',
				qr_image_url: '',
				is_active: true,
			},
		];
	}, [bankSettings]);

	const updatePaymentChannels = (updater: (list: IPaymentChannel[]) => IPaymentChannel[]) => {
		setBankSettings((prev) => {
			if (!prev) return prev;
			const currentList: IPaymentChannel[] =
				Array.isArray(prev.payment_channels) && prev.payment_channels.length > 0
					? prev.payment_channels
					: [
							{
								id: 'ch_primary',
								type: 'bank',
								bank_id: prev.bank_id || 'VCB',
								bank_name: prev.bank_name || 'Vietcombank',
								account_no: prev.bank_account_no || '',
								account_name: prev.bank_account_name || '',
								note: '',
								qr_image_url: '',
								is_active: true,
							},
					  ];
			const nextList = updater(currentList);
			const primary =
				nextList.find((c) => c.type === 'bank' && c.is_active && c.account_no) ||
				nextList[0];
			return {
				...prev,
				payment_channels: nextList,
				bank_id: primary ? primary.bank_id : prev.bank_id,
				bank_name: primary ? primary.bank_name : prev.bank_name,
				bank_account_no: primary ? primary.account_no : prev.bank_account_no,
				bank_account_name: primary ? primary.account_name : prev.bank_account_name,
			};
		});
	};

	const handleAddPaymentChannel = (type: 'bank' | 'momo') => {
		const newId = `ch_${type}_${Date.now()}`;
		const usedIds = new Set(paymentChannels.map((c) => c.bank_id));
		const nextBank = BANK_OPTIONS.find((b) => !usedIds.has(b.id)) || BANK_OPTIONS[1];
		const defaultOwner = paymentChannels[0]?.account_name || '';
		updatePaymentChannels((list) => [
			...list,
			type === 'momo'
				? {
						id: newId,
						type: 'momo',
						bank_id: 'MOMO',
						bank_name: 'Ví MoMo',
						account_no: '',
						account_name: defaultOwner,
						note: 'Dự phòng khi ngân hàng bảo trì',
						qr_image_url: '',
						is_active: true,
				  }
				: {
						id: newId,
						type: 'bank',
						bank_id: nextBank.id,
						bank_name: nextBank.name,
						account_no: '',
						account_name: defaultOwner,
						note: 'Ngân hàng dự phòng',
						qr_image_url: '',
						is_active: true,
				  },
		]);
		setPreviewChannelId(newId);
	};

	const activePreviewChannel = useMemo(() => {
		if (paymentChannels.length === 0) return null;
		return (
			paymentChannels.find((c) => c.id === previewChannelId) ||
			paymentChannels.find((c) => c.is_active && c.account_no) ||
			paymentChannels[0]
		);
	}, [paymentChannels, previewChannelId]);

	// --- Integrations (Webhook SePay/Casso, Telegram Bot & Affiliate) ---
	const handleSaveIntegrations = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!integrations) return;
		setSavingIntegrations(true);
		try {
			const res = await apiRequest<{ webhook_secret: string; message: string }>(
				'/api/admin/integrations',
				{
					method: 'PUT',
					body: {
						...integrations,
						telegram_bot_token: telegramTokenInput.trim() || undefined,
					},
				},
			);
			setTelegramTokenInput('');
			showNotification('Đã lưu cấu hình Tích hợp', res.message, 'success');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi lưu tích hợp', err.message, 'danger');
		} finally {
			setSavingIntegrations(false);
		}
	};

	const handleRegenerateSecret = async () => {
		setSavingIntegrations(true);
		try {
			const res = await apiRequest<{ webhook_secret: string; message: string }>(
				'/api/admin/integrations',
				{
					method: 'PUT',
					body: { regenerate_webhook_secret: true },
				},
			);
			setIntegrations((prev) =>
				prev ? { ...prev, webhook_secret: res.webhook_secret } : prev,
			);
			showNotification(
				'Đã tạo mã Webhook Secret mới',
				'Hãy cập nhật mã mới vào SePay / Casso để tiếp tục nhận giao dịch.',
				'info',
			);
		} catch (err: any) {
			showNotification('Lỗi đổi mã bí mật', err.message, 'danger');
		} finally {
			setSavingIntegrations(false);
		}
	};

	const handleTestTelegram = async () => {
		if (!integrations) return;
		setTestingTelegram(true);
		try {
			const res = await apiRequest<{ message: string }>(
				'/api/admin/integrations/test-telegram',
				{
					method: 'POST',
					body: {
						telegram_bot_token: telegramTokenInput.trim() || undefined,
						telegram_chat_id: integrations.telegram_chat_id,
					},
				},
			);
			showNotification('Gửi thử Telegram thành công', res.message, 'success');
		} catch (err: any) {
			showNotification('Lỗi gửi Telegram', err.message, 'danger');
		} finally {
			setTestingTelegram(false);
		}
	};

	const handleTestWebhook = async () => {
		setSimulatingWebhook(true);
		try {
			const res = await apiRequest<{ message: string }>(
				'/api/admin/integrations/test-webhook',
				{
					method: 'POST',
					body: {
						username: simUsername.trim() || 'demo',
						amount: Math.max(20000, Number(simAmount) || 50000),
					},
				},
			);
			showNotification('Mô phỏng Auto-Bank thành công', res.message, 'success');
		} catch (err: any) {
			showNotification('Mô phỏng Webhook thất bại', err.message, 'danger');
		} finally {
			setSimulatingWebhook(false);
		}
	};

	return (
		<PageWrapper requireAdmin title='Quản lý Đa Nguồn API ngoài & VietQR'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='SyncAlt' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>
							Trung tâm Kết nối Đa Nguồn API SMM & Ngân hàng VietQR
						</div>
						<div className='small text-muted'>
							Gắn không giới hạn nhà cung cấp chuẩn API V2 - so sánh giá gốc, chọn gói
							rẻ nhất nhập về bán tự động
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button color='primary' icon='Add' onClick={openAddProvider}>
						Thêm Nguồn API mới
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{/* Main 4 Tabs */}
				<div className='mb-4'>
					<div className='s88-hub-bar'>
						<button
							type='button'
							className={`s88-hub-tab ${
								activeTab === 'providers' ? 'is-active' : ''
							}`}
							onClick={() => setActiveTab('providers')}>
							<Icon icon='SyncAlt' size='sm' />
							<span>1. Nguồn API ({providers.length})</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'import' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('import')}>
							<Icon icon='Search' size='sm' />
							<span>2. Nhập dịch vụ giá rẻ</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'vietqr' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('vietqr')}>
							<Icon icon='QrCode2' size='sm' />
							<span>3. Ngân hàng VietQR</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${
								activeTab === 'integrations' ? 'is-active' : ''
							}`}
							onClick={() => setActiveTab('integrations')}>
							<Icon icon='Security' size='sm' />
							<span>4. Tích hợp, Bảo mật &amp; Backup</span>
						</button>
					</div>
				</div>

				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : (
					<>
						{/* TAB 1: MULTI-PROVIDER MANAGER + BACKGROUND AUTOMATION WORKER */}
						{activeTab === 'providers' && (
							<>
								{automation && (
									<Card className='border-0 shadow-sm mb-4'>
										<CardBody className='py-3'>
											<div className='d-flex flex-wrap justify-content-between align-items-center gap-3'>
												<div className='d-flex align-items-center gap-3'>
													<div
														className={`p-3 rounded-3 ${
															automation.enabled
																? 'bg-l10-success'
																: 'bg-l10-light'
														}`}>
														<Icon
															icon='Autorenew'
															size='2x'
															color={
																automation.enabled
																	? 'success'
																	: 'dark'
															}
														/>
													</div>
													<div>
														<div className='fw-bold d-flex align-items-center gap-2 flex-wrap'>
															<span>
																Worker Tự động đồng bộ tiến độ &
																Hoàn tiền ngầm
															</span>
															<span
																className={`badge ${
																	automation.enabled
																		? 'bg-l10-success text-success'
																		: 'bg-l10-warning text-warning'
																}`}>
																{automation.enabled
																	? `Đang chạy mỗi ${automation.interval_sec}s`
																	: 'Đang tạm dừng'}
															</span>
														</div>
														<div className='small text-muted'>
															Đơn đang chạy:{' '}
															<strong>
																{automation.all_active_orders}
															</strong>{' '}
															(Live:{' '}
															<strong>
																{automation.live_active_orders}
															</strong>
															) • Lần quét gần nhất:{' '}
															<strong>
																{automation.last_run_at
																	? formatDateTime(
																			automation.last_run_at,
																	  )
																	: 'Chưa chạy'}
															</strong>{' '}
															({automation.last_synced_count} đơn cập
															nhật)
														</div>
													</div>
												</div>
												<div className='d-flex align-items-center gap-2 flex-wrap'>
													<select
														aria-label='Chu kỳ tự động đồng bộ'
														className='form-select form-select-sm'
														style={{ width: 135 }}
														disabled={busyAutomation}
														value={automation.interval_sec}
														onChange={(e) =>
															handleUpdateAutomation({
																interval_sec: Number(
																	e.target.value,
																),
															})
														}>
														<option value={30}>Mỗi 30 giây</option>
														<option value={60}>Mỗi 1 phút</option>
														<option value={120}>Mỗi 2 phút</option>
														<option value={300}>Mỗi 5 phút</option>
													</select>
													<Button
														size='sm'
														color={
															automation.enabled
																? 'warning'
																: 'success'
														}
														isLight
														isDisable={busyAutomation}
														onClick={() =>
															handleUpdateAutomation({
																enabled: !automation.enabled,
															})
														}>
														{automation.enabled
															? 'Tạm dừng'
															: 'Bật tự động'}
													</Button>
													<Button
														size='sm'
														color='primary'
														icon='Sync'
														isDisable={busyAutomation}
														onClick={handleRunAutomationNow}>
														{busyAutomation && (
															<Spinner isSmall inButton isGrow />
														)}
														Quét ngay
													</Button>
												</div>
											</div>
										</CardBody>
									</Card>
								)}
								{watchdog && (
									<Card className='border-0 shadow-sm mb-4'>
										<CardBody className='py-3'>
											<div className='d-flex flex-wrap justify-content-between align-items-center gap-3'>
												<div className='d-flex align-items-center gap-3'>
													<div
														className={`p-3 rounded-3 ${
															watchdog.enabled
																? 'bg-l10-info'
																: 'bg-l10-light'
														}`}>
														<Icon
															icon='Security'
															size='2x'
															color={
																watchdog.enabled ? 'info' : 'dark'
															}
														/>
													</div>
													<div>
														<div className='fw-bold d-flex align-items-center gap-2 flex-wrap'>
															<span>
																Auto-Guard: Tự động giám sát API →
																Đóng Bảo Trì &amp; Tự Phục Hồi
															</span>
															<span
																className={`badge ${
																	watchdog.enabled
																		? 'bg-l10-success text-success'
																		: 'bg-l10-warning text-warning'
																}`}>
																{watchdog.enabled
																	? `Đang canh mỗi ${Math.round(
																			watchdog.interval_sec /
																				60,
																	  )} phút`
																	: 'Đang tắt'}
															</span>
															{watchdog.auto_maintenance_services >
																0 && (
																<span className='badge bg-l10-danger text-danger'>
																	🔴 Đang tự bảo trì:{' '}
																	{
																		watchdog.auto_maintenance_services
																	}{' '}
																	gói
																</span>
															)}
														</div>
														<div className='small text-muted'>
															Nguồn LIVE:{' '}
															<strong>
																{watchdog.live_provider_count}
															</strong>{' '}
															(🟢 {watchdog.healthy_providers} khỏe •
															🟡 {watchdog.slow_providers} chậm • 🔴{' '}
															{watchdog.down_providers} ngắt) • Ngắt
															tức thì sau{' '}
															<strong>
																{watchdog.order_breaker_threshold}
															</strong>{' '}
															đơn lỗi • Lần quét cuối:{' '}
															<strong>
																{watchdog.last_run_at
																	? formatDateTime(
																			watchdog.last_run_at,
																	  )
																	: 'Chưa quét'}
															</strong>
														</div>
													</div>
												</div>
												<div className='d-flex align-items-center gap-2 flex-wrap'>
													<select
														aria-label='Chu kỳ quét Auto-Guard'
														className='form-select form-select-sm'
														style={{ width: 120 }}
														disabled={busyWatchdog}
														value={watchdog.interval_sec}
														onChange={(e) =>
															handleUpdateWatchdog({
																interval_sec: Number(
																	e.target.value,
																),
															})
														}>
														<option value={120}>Mỗi 2 phút</option>
														<option value={300}>Mỗi 5 phút</option>
														<option value={600}>Mỗi 10 phút</option>
														<option value={900}>Mỗi 15 phút</option>
														<option value={1800}>Mỗi 30 phút</option>
													</select>
													<select
														aria-label='Ngưỡng lỗi liên tiếp'
														className='form-select form-select-sm'
														style={{ width: 145 }}
														disabled={busyWatchdog}
														value={watchdog.fail_threshold}
														onChange={(e) =>
															handleUpdateWatchdog({
																fail_threshold: Number(
																	e.target.value,
																),
															})
														}>
														<option value={1}>1 lỗi → Bảo trì</option>
														<option value={2}>2 lỗi → Bảo trì</option>
														<option value={3}>3 lỗi → Bảo trì</option>
													</select>
													<Button
														size='sm'
														color={
															watchdog.funding_queue_enabled !== false
																? 'success'
																: 'secondary'
														}
														isLight
														isDisable={busyWatchdog}
														onClick={() =>
															handleUpdateWatchdog({
																funding_queue_enabled:
																	watchdog.funding_queue_enabled ===
																	false,
															})
														}>
														{watchdog.funding_queue_enabled !== false
															? '💰 Giữ đơn chờ vốn: BẬT'
															: '💰 Giữ đơn chờ vốn: TẮT'}
													</Button>
													<Button
														size='sm'
														color={
															watchdog.auto_recover
																? 'info'
																: 'secondary'
														}
														isLight
														isDisable={busyWatchdog}
														onClick={() =>
															handleUpdateWatchdog({
																auto_recover:
																	!watchdog.auto_recover,
															})
														}>
														{watchdog.auto_recover
															? '♻️ Tự mở lại: BẬT'
															: '♻️ Tự mở lại: TẮT'}
													</Button>
													<Button
														size='sm'
														color={
															watchdog.enabled ? 'warning' : 'success'
														}
														isLight
														isDisable={busyWatchdog}
														onClick={() =>
															handleUpdateWatchdog({
																enabled: !watchdog.enabled,
															})
														}>
														{watchdog.enabled
															? 'Tắt Guard'
															: 'Bật Guard'}
													</Button>
													<Button
														size='sm'
														color='info'
														icon='HealthAndSafety'
														isDisable={busyWatchdog}
														onClick={() => handleRunWatchdogNow()}>
														{busyWatchdog && (
															<Spinner isSmall inButton isGrow />
														)}
														Quét sức khỏe ngay
													</Button>
												</div>
											</div>
											{/* Auto-Margin Guard (Anti-Loss Protection Strip) */}
											<div className='mt-3 pt-3 border-top d-flex flex-wrap justify-content-between align-items-center gap-2'>
												<div className='small d-flex align-items-center gap-2 flex-wrap'>
													<span className='fw-bold text-primary'>
														🛡️ Chống bán lỗ tự động (Auto-Margin Guard):
													</span>
													<span className='text-muted'>
														Tự kiểm tra giá gốc nguồn mỗi lần quét - bảo
														vệ biên lãi ngay cả sau chiết khấu NPP
														(-10%).
													</span>
													{Number(watchdog.last_margin_adjusted || 0) >
														0 && (
														<span className='badge bg-l10-warning text-warning'>
															Đã tự nâng giá{' '}
															{watchdog.last_margin_adjusted} gói gần
															nhất
														</span>
													)}
												</div>
												<div className='d-flex align-items-center gap-2 flex-wrap'>
													<Button
														size='sm'
														color={
															watchdog.margin_guard_enabled !== false
																? 'success'
																: 'secondary'
														}
														isLight
														isDisable={busyWatchdog}
														onClick={() =>
															handleUpdateWatchdog({
																margin_guard_enabled:
																	watchdog.margin_guard_enabled ===
																	false,
															})
														}>
														{watchdog.margin_guard_enabled !== false
															? 'Chống lỗ: BẬT'
															: 'Chống lỗ: TẮT'}
													</Button>
													<select
														aria-label='Lãi ròng tối thiểu sau CK NPP'
														className='form-select form-select-sm'
														style={{ width: 145 }}
														disabled={busyWatchdog}
														value={
															watchdog.margin_guard_min_profit_percent ??
															20
														}
														onChange={(e) =>
															handleUpdateWatchdog({
																margin_guard_min_profit_percent:
																	Number(e.target.value),
															})
														}>
														<option value={10}>
															Lãi tối thiểu 10%
														</option>
														<option value={15}>
															Lãi tối thiểu 15%
														</option>
														<option value={20}>
															Lãi tối thiểu 20%
														</option>
														<option value={30}>
															Lãi tối thiểu 30%
														</option>
														<option value={50}>
															Lãi tối thiểu 50%
														</option>
													</select>
													<select
														aria-label='Hành động khi nguồn tăng giá'
														className='form-select form-select-sm'
														style={{ width: 175 }}
														disabled={busyWatchdog}
														value={
															watchdog.margin_guard_action ||
															'reprice'
														}
														onChange={(e) =>
															handleUpdateWatchdog({
																margin_guard_action: e.target.value,
															})
														}>
														<option value='reprice'>
															Tự nâng giá bán giữ lãi
														</option>
														<option value='pause'>
															Tự khóa Bảo trì + Báo TG
														</option>
													</select>
												</div>
											</div>
										</CardBody>
									</Card>
								)}
								<div className='row g-4'>
									{providers.map((p) => (
										<div className='col-lg-6' key={p.id}>
											<Card stretch className='border-0 shadow-sm mb-0'>
												<CardHeader borderSize={1}>
													<CardLabel
														icon='SyncAlt'
														iconColor={
															p.mode === 'live' && p.has_key
																? 'success'
																: 'warning'
														}>
														<CardTitle className='fs-5'>
															#{p.id} - {p.name}
														</CardTitle>
														<CardSubTitle>
															<code>{p.api_url}</code>
														</CardSubTitle>
													</CardLabel>
													<div className='d-flex gap-1 flex-wrap justify-content-end'>
														{p.health_status === 'down' && (
															<span className='badge bg-l10-danger text-danger'>
																🔴 Mất kết nối (
																{p.consecutive_failures || 1} lỗi)
															</span>
														)}
														{p.health_status === 'slow' && (
															<span className='badge bg-l10-warning text-warning'>
																🟡 Chậm ({p.last_latency_ms || 0}ms)
															</span>
														)}
														{p.health_status === 'healthy' && (
															<span className='badge bg-l10-success text-success'>
																🟢 Khỏe ({p.last_latency_ms || 0}ms)
															</span>
														)}
														<span
															className={`badge ${
																p.mode === 'live' && p.has_key
																	? 'bg-l10-success text-success'
																	: 'bg-l10-warning text-warning'
															}`}>
															{p.mode === 'live' && p.has_key
																? 'LIVE API'
																: 'DEMO'}
														</span>
														<span
															className={`badge ${
																p.is_active
																	? 'bg-l10-primary text-primary'
																	: 'bg-l10-danger text-danger'
															}`}>
															{p.is_active ? 'Hoạt động' : 'Đang tắt'}
														</span>
													</div>
												</CardHeader>
												<CardBody className='d-flex flex-column justify-content-between'>
													<div>
														<div className='row g-2 mb-3'>
															<div className='col-4'>
																<div className='p-2 px-3 rounded-3 border'>
																	<div className='small text-muted'>
																		Số dư nguồn
																	</div>
																	<div className='fw-bold text-success'>
																		{formatNumber(
																			p.last_balance,
																		)}{' '}
																		{p.last_balance_currency}
																	</div>
																</div>
															</div>
															<div className='col-4'>
																<div className='p-2 px-3 rounded-3 border'>
																	<div className='small text-muted'>
																		Dịch vụ đã nhập
																	</div>
																	<div className='fw-bold text-primary'>
																		{formatNumber(
																			p.service_count,
																		)}{' '}
																		gói
																	</div>
																</div>
															</div>
															<div className='col-4'>
																<div className='p-2 px-3 rounded-3 border'>
																	<div className='small text-muted'>
																		Lãi mặc định
																	</div>
																	<div className='fw-bold'>
																		+{p.default_markup}% (
																		{p.currency})
																	</div>
																</div>
															</div>
														</div>

														<div className='small text-muted mb-3'>
															API Key:{' '}
															<strong>
																{p.has_key
																	? p.api_key_masked
																	: 'Chưa nhập (đang chạy Demo)'}
															</strong>
															{p.currency === 'USD' && (
																<>
																	{' '}
																	• Tỉ giá: 1 USD ={' '}
																	{formatVnd(p.exchange_rate)}
																</>
															)}
															{p.note && (
																<div className='mt-1 fst-italic'>
																	{p.note}
																</div>
															)}
															{p.last_health_error && (
																<div className='mt-1 text-danger fw-semibold'>
																	⚠️ Lỗi Auto-Guard gần nhất:{' '}
																	{p.last_health_error}
																</div>
															)}
														</div>
													</div>

													<div className='d-flex flex-wrap gap-2 pt-3 border-top'>
														<Button
															size='sm'
															color='success'
															icon='Search'
															onClick={() =>
																openImporterForProvider(p)
															}>
															Duyệt & Nhập gói rẻ
														</Button>
														<Button
															size='sm'
															color='info'
															isLight
															icon='Bolt'
															isDisable={busyProviderId === p.id}
															onClick={() => handleTestBalance(p)}>
															{busyProviderId === p.id && (
																<Spinner isSmall inButton isGrow />
															)}
															Check số dư
														</Button>
														{p.mode === 'live' && p.has_key ? (
															<Button
																size='sm'
																color='info'
																isLight
																icon='HealthAndSafety'
																isDisable={busyProviderId === p.id}
																onClick={() =>
																	handleRunWatchdogNow(p.id)
																}>
																Quét sức khỏe
															</Button>
														) : p.health_status === 'down' ||
														  p.health_status === 'slow' ? (
															<Button
																size='sm'
																color='success'
																isLight
																icon='Replay'
																isDisable={busyProviderId === p.id}
																onClick={() =>
																	handleSimulateIncident(
																		p,
																		'recover',
																	)
																}>
																Test Tự phục hồi
															</Button>
														) : (
															<Button
																size='sm'
																color='danger'
																isLight
																icon='WifiOff'
																isDisable={busyProviderId === p.id}
																onClick={() =>
																	handleSimulateIncident(
																		p,
																		'down',
																	)
																}>
																Test API die
															</Button>
														)}
														<Button
															size='sm'
															color='warning'
															isLight
															icon='Sync'
															isDisable={
																busyProviderId === p.id ||
																p.service_count === 0
															}
															onClick={() => handleSyncPrices(p)}>
															Cập nhật giá
														</Button>
														<Button
															size='sm'
															color='primary'
															isLight
															icon='Edit'
															onClick={() => openEditProvider(p)}>
															Sửa
														</Button>
														{p.id !== 1 && (
															<Button
																size='sm'
																color='danger'
																isLight
																icon='Delete'
																onClick={() =>
																	handleDeleteProvider(p)
																}
															/>
														)}
													</div>
												</CardBody>
											</Card>
										</div>
									))}
								</div>
							</>
						)}

						{/* TAB 2: SERVICE BROWSER & PRICE-COMPARE SELECTIVE IMPORTER */}
						{activeTab === 'import' && (
							<Card className='border-0 shadow-sm'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Search' iconColor='success'>
										<CardTitle>
											Duyệt & So sánh giá dịch vụ từ Nguồn API ngoài
										</CardTitle>
										<CardSubTitle>
											Kéo bảng giá về → Sắp xếp từ rẻ nhất → Tích chọn đúng
											gói ngon để thêm vào S88
										</CardSubTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									{/* Fetch Bar */}
									<div className='row g-3 align-items-end p-3 rounded-3 border mb-4'>
										<div className='col-md-4'>
											<label
												htmlFor='imp-prov'
												className='form-label small fw-bold'>
												Chọn Nguồn API muốn lấy dịch vụ
											</label>
											<select
												id='imp-prov'
												className='form-select'
												value={selectedImportProviderId}
												onChange={(e) => {
													const pid = Number(e.target.value);
													setSelectedImportProviderId(pid);
													const found = providers.find(
														(x) => x.id === pid,
													);
													if (found)
														setImportMarkup(found.default_markup || 25);
												}}>
												<option value={0}>
													⚡ TẤT CẢ NGUỒN - So sánh chéo tìm gói rẻ nhất
												</option>
												{providers.map((p) => (
													<option key={p.id} value={p.id}>
														#{p.id} - {p.name} (
														{p.mode === 'live' && p.has_key
															? 'LIVE'
															: 'DEMO'}
														)
													</option>
												))}
											</select>
										</div>
										<div className='col-md-2'>
											<label
												htmlFor='imp-markup'
												className='form-label small fw-bold'>
												% Lãi cộng thêm
											</label>
											<Input
												id='imp-markup'
												type='number'
												min={0}
												max={500}
												value={importMarkup}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setImportMarkup(Number(e.target.value))}
											/>
										</div>
										<div className='col-md-3'>
											<Button
												color='primary'
												icon='Sync'
												className='w-100 fw-bold'
												isDisable={fetchingRemote}
												onClick={() =>
													fetchRemoteServices(
														selectedImportProviderId,
														importMarkup,
													)
												}>
												{fetchingRemote && (
													<Spinner isSmall inButton isGrow />
												)}
												{selectedImportProviderId === 0
													? 'So sánh giá mọi nguồn'
													: 'Tải bảng giá từ nguồn'}
											</Button>
										</div>
										<div className='col-md-3'>
											<Button
												color='success'
												icon='PlaylistAdd'
												className='w-100 fw-bold'
												isDisable={importing || selectedCount === 0}
												onClick={handleImportSelected}>
												{importing && <Spinner isSmall inButton isGrow />}
												Nhập {selectedCount} gói đã chọn
											</Button>
										</div>
									</div>

									{/* Filter & Sort Controls */}
									{remoteServices.length > 0 && (
										<>
											<div className='row g-2 align-items-center mb-3'>
												<div className='col-md-4'>
													<Input
														placeholder='Tìm tên dịch vụ (VD: Follow TikTok, View, Like...)'
														value={impSearch}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setImpSearch(e.target.value)}
													/>
												</div>
												<div className='col-md-3'>
													<select
														className='form-select'
														value={impSort}
														onChange={(e) =>
															setImpSort(
																e.target.value as
																	| 'cheapest'
																	| 'expensive'
																	| 'default',
															)
														}>
														<option value='cheapest'>
															Sắp xếp: Giá vốn Rẻ → Đắt
														</option>
														<option value='expensive'>
															Sắp xếp: Giá vốn Đắt → Rẻ
														</option>
														<option value='default'>
															Sắp xếp: Theo thứ tự nguồn
														</option>
													</select>
												</div>
												<div className='col-md-5 d-flex gap-2 flex-wrap justify-content-md-end'>
													<Button
														size='sm'
														color='info'
														isLight={!impOnlyNew}
														onClick={() => setImpOnlyNew(!impOnlyNew)}>
														Chỉ hiện gói chưa nhập
													</Button>
													<Button
														size='sm'
														color='success'
														isLight={!impRefillOnly}
														onClick={() =>
															setImpRefillOnly(!impRefillOnly)
														}>
														Chỉ gói có Bảo hành
													</Button>
													<span className='badge bg-l10-warning text-warning align-self-center px-2 py-2'>
														{remoteMode === 'compare'
															? 'So sánh chéo ĐA NGUỒN'
															: remoteMode === 'live'
															? 'Dữ liệu LIVE'
															: 'Dữ liệu mẫu DEMO'}
													</span>
												</div>
											</div>

											<div className='s88-scroll-x mb-3'>
												{PLATFORM_LIST.map((p) => (
													<Button
														key={p.key}
														size='sm'
														color={
															impPlatform === p.key
																? 'primary'
																: 'light'
														}
														isLight={impPlatform !== p.key}
														icon={p.icon}
														onClick={() => setImpPlatform(p.key)}>
														{p.label}
													</Button>
												))}
											</div>

											<div className='table-responsive'>
												<table className='table table-modern table-hover align-middle mb-0'>
													<thead>
														<tr>
															<th style={{ width: 42 }}>
																<input
																	type='checkbox'
																	className='form-check-input'
																	checked={
																		filteredRemote.length > 0 &&
																		filteredRemote.every(
																			(s) =>
																				selectedIds[
																					getRemoteKey(s)
																				],
																		)
																	}
																	onChange={
																		toggleSelectAllVisible
																	}
																/>
															</th>
															<th>ID nguồn</th>
															<th>Dịch vụ & Danh mục</th>
															<th>Giá vốn (/1k)</th>
															<th>Giá bán +{importMarkup}%</th>
															<th>Min – Max</th>
															<th>Trạng thái</th>
														</tr>
													</thead>
													<tbody>
														{filteredRemote.map((s) => {
															const pm = getPlatformMeta(s.platform);
															const previewSell = Math.max(
																100,
																Math.ceil(
																	s.cost_vnd *
																		(1 + importMarkup / 100),
																),
															);
															const rowKey = getRemoteKey(s);
															const isChecked = Boolean(
																selectedIds[rowKey],
															);
															return (
																<tr
																	key={rowKey}
																	className={
																		isChecked
																			? 'table-active'
																			: ''
																	}>
																	<td>
																		<input
																			type='checkbox'
																			className='form-check-input'
																			checked={isChecked}
																			onChange={(e) =>
																				setSelectedIds(
																					(prev) => ({
																						...prev,
																						[rowKey]:
																							e.target
																								.checked,
																					}),
																				)
																			}
																		/>
																	</td>
																	<td>
																		<code>
																			#{s.remote_service_id}
																		</code>
																		{s.provider_name && (
																			<div className='small text-info fw-semibold mt-1'>
																				{s.provider_name}
																			</div>
																		)}
																	</td>
																	<td>
																		<div className='d-flex align-items-center gap-2'>
																			<Icon
																				icon={pm.icon}
																				color={pm.color}
																			/>
																			<div>
																				<div className='fw-semibold small'>
																					{s.name}
																					{s.is_best_price && (
																						<span className='badge bg-success text-white ms-2'>
																							🏆 Rẻ
																							nhất
																							{s.saving_vs_avg_percent &&
																							s.saving_vs_avg_percent >
																								0
																								? ` (-${s.saving_vs_avg_percent}%)`
																								: ''}
																						</span>
																					)}
																				</div>
																				<div className='small text-muted'>
																					{s.category}
																					{s.refill && (
																						<span className='badge bg-l10-success text-success ms-2'>
																							Bảo hành
																						</span>
																					)}
																				</div>
																			</div>
																		</div>
																	</td>
																	<td className='fw-bold text-success'>
																		{formatVnd(s.cost_vnd)}
																	</td>
																	<td className='fw-bold text-primary'>
																		{formatVnd(previewSell)}
																	</td>
																	<td className='small text-muted'>
																		{formatNumber(s.min_qty)} –{' '}
																		{formatNumber(s.max_qty)}
																	</td>
																	<td>
																		{s.already_imported ? (
																			<span className='badge bg-l10-info text-info'>
																				Đã nhập (
																				{formatVnd(
																					s.current_sell_rate,
																				)}
																				)
																			</span>
																		) : (
																			<span className='badge bg-l10-light text-muted'>
																				Chưa nhập
																			</span>
																		)}
																	</td>
																</tr>
															);
														})}
													</tbody>
												</table>
											</div>
										</>
									)}

									{remoteServices.length === 0 && !fetchingRemote && (
										<div className='text-center py-5 text-muted'>
											Chọn một Nguồn API bên trên rồi bấm{' '}
											<strong>“Tải bảng giá từ nguồn”</strong> để xem, sắp xếp
											từ rẻ nhất và chọn lọc các dịch vụ muốn bán trên S88.
										</div>
									)}
								</CardBody>
							</Card>
						)}

						{/* TAB 3: VIETQR BANK CONFIG */}
						{activeTab === 'vietqr' && bankSettings && (
							<form onSubmit={handleSaveBank}>
								<div className='row g-4'>
									<div className='col-lg-7'>
										<Card stretch className='border-0 shadow-sm mb-0'>
											<CardHeader borderSize={1}>
												<CardLabel
													icon='AccountBalance'
													iconColor='success'>
													<CardTitle>
														Kênh nhận tiền (Nhiều Ngân hàng &amp; Ví
														MoMo)
													</CardTitle>
													<CardSubTitle>
														Kênh chưa điền STK hoặc đang tắt sẽ tự ẩn
														với khách - thêm nhiều bank dự phòng khi 1
														bank bảo trì
													</CardSubTitle>
												</CardLabel>
												<div className='d-flex flex-wrap gap-2'>
													<Button
														size='sm'
														color='success'
														isLight
														icon='Add'
														onClick={() =>
															handleAddPaymentChannel('bank')
														}>
														+ Thêm Ngân hàng
													</Button>
													<Button
														size='sm'
														color='danger'
														isLight
														icon='PhoneIphone'
														onClick={() =>
															handleAddPaymentChannel('momo')
														}>
														+ Thêm Ví MoMo
													</Button>
												</div>
											</CardHeader>
											<CardBody className='row g-3'>
												<div className='col-12 d-flex flex-column gap-3'>
													{paymentChannels.map((ch, idx) => {
														const willShowToCustomer =
															ch.is_active &&
															ch.account_no.trim() !== '';
														return (
															<div
																key={ch.id}
																className={`p-3 rounded-3 border ${
																	ch.type === 'momo'
																		? 'border-danger border-opacity-25 bg-l10-danger'
																		: 'bg-light'
																}`}>
																<div className='d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2'>
																	<div className='d-flex align-items-center gap-2 flex-wrap'>
																		<span
																			className={`badge ${
																				ch.type === 'momo'
																					? 'bg-danger'
																					: idx === 0
																					? 'bg-success'
																					: 'bg-info'
																			}`}>
																			{ch.type === 'momo'
																				? 'Ví MoMo'
																				: idx === 0
																				? 'Ngân hàng chính'
																				: `Ngân hàng dự phòng #${idx}`}
																		</span>
																		<span
																			className={`badge ${
																				willShowToCustomer
																					? 'bg-l10-success text-success'
																					: 'bg-secondary text-white'
																			}`}>
																			{willShowToCustomer
																				? 'Đang hiện với khách'
																				: 'Đang ẩn với khách'}
																		</span>
																	</div>
																	<div className='d-flex align-items-center gap-2'>
																		<div className='form-check form-switch mb-0'>
																			<input
																				id={`ch-on-${ch.id}`}
																				type='checkbox'
																				className='form-check-input'
																				checked={
																					ch.is_active
																				}
																				onChange={(e) =>
																					updatePaymentChannels(
																						(list) =>
																							list.map(
																								(
																									item,
																								) =>
																									item.id ===
																									ch.id
																										? {
																												...item,
																												is_active:
																													e
																														.target
																														.checked,
																										  }
																										: item,
																							),
																					)
																				}
																			/>
																			<label
																				htmlFor={`ch-on-${ch.id}`}
																				className='form-check-label small fw-semibold'>
																				{ch.is_active
																					? 'Bật'
																					: 'Ẩn'}
																			</label>
																		</div>
																		<Button
																			size='sm'
																			color='primary'
																			isLight
																			icon='QrCode2'
																			onClick={() =>
																				setPreviewChannelId(
																					ch.id,
																				)
																			}>
																			Xem QR
																		</Button>
																		{paymentChannels.length >
																			1 && (
																			<Button
																				size='sm'
																				color='danger'
																				isLight
																				icon='Delete'
																				onClick={() =>
																					updatePaymentChannels(
																						(list) =>
																							list.filter(
																								(
																									item,
																								) =>
																									item.id !==
																									ch.id,
																							),
																					)
																				}
																			/>
																		)}
																	</div>
																</div>

																<div className='row g-2'>
																	{ch.type === 'bank' ? (
																		<div className='col-sm-4'>
																			<label
																				htmlFor={`ch-bank-${ch.id}`}
																				className='form-label small fw-bold mb-1'>
																				Ngân hàng
																			</label>
																			<select
																				id={`ch-bank-${ch.id}`}
																				className='form-select form-select-sm'
																				value={ch.bank_id}
																				onChange={(e) => {
																					const b =
																						BANK_OPTIONS.find(
																							(x) =>
																								x.id ===
																								e
																									.target
																									.value,
																						);
																					updatePaymentChannels(
																						(list) =>
																							list.map(
																								(
																									item,
																								) =>
																									item.id ===
																									ch.id
																										? {
																												...item,
																												bank_id:
																													e
																														.target
																														.value,
																												bank_name:
																													b
																														? b.name
																														: e
																																.target
																																.value,
																										  }
																										: item,
																							),
																					);
																				}}>
																				{BANK_OPTIONS.map(
																					(b) => (
																						<option
																							key={
																								b.id
																							}
																							value={
																								b.id
																							}>
																							{b.id} -{' '}
																							{b.name}
																						</option>
																					),
																				)}
																			</select>
																		</div>
																	) : (
																		<div className='col-sm-4'>
																			<label
																				htmlFor={`ch-momo-name-${ch.id}`}
																				className='form-label small fw-bold mb-1'>
																				Tên kênh ví
																			</label>
																			<Input
																				id={`ch-momo-name-${ch.id}`}
																				size='sm'
																				value={ch.bank_name}
																				onChange={(
																					e: React.ChangeEvent<HTMLInputElement>,
																				) =>
																					updatePaymentChannels(
																						(list) =>
																							list.map(
																								(
																									item,
																								) =>
																									item.id ===
																									ch.id
																										? {
																												...item,
																												bank_name:
																													e
																														.target
																														.value,
																										  }
																										: item,
																							),
																					)
																				}
																			/>
																		</div>
																	)}
																	<div className='col-sm-4'>
																		<label
																			htmlFor={`ch-no-${ch.id}`}
																			className='form-label small fw-bold mb-1'>
																			{ch.type === 'momo'
																				? 'Số điện thoại MoMo'
																				: 'Số tài khoản'}
																		</label>
																		<Input
																			id={`ch-no-${ch.id}`}
																			size='sm'
																			placeholder={
																				ch.type === 'momo'
																					? 'VD: 0988123456'
																					: 'Nhập số tài khoản...'
																			}
																			value={ch.account_no}
																			onChange={(
																				e: React.ChangeEvent<HTMLInputElement>,
																			) =>
																				updatePaymentChannels(
																					(list) =>
																						list.map(
																							(
																								item,
																							) =>
																								item.id ===
																								ch.id
																									? {
																											...item,
																											account_no:
																												e
																													.target
																													.value,
																									  }
																									: item,
																						),
																				)
																			}
																		/>
																	</div>
																	<div className='col-sm-4'>
																		<label
																			htmlFor={`ch-owner-${ch.id}`}
																			className='form-label small fw-bold mb-1'>
																			{ch.type === 'momo'
																				? 'Tên chủ ví MoMo'
																				: 'Tên chủ tài khoản'}
																		</label>
																		<Input
																			id={`ch-owner-${ch.id}`}
																			size='sm'
																			placeholder='VIET HOA KHONG DAU'
																			value={ch.account_name}
																			onChange={(
																				e: React.ChangeEvent<HTMLInputElement>,
																			) =>
																				updatePaymentChannels(
																					(list) =>
																						list.map(
																							(
																								item,
																							) =>
																								item.id ===
																								ch.id
																									? {
																											...item,
																											account_name:
																												e
																													.target
																													.value,
																									  }
																									: item,
																						),
																				)
																			}
																		/>
																	</div>
																	<div
																		className={
																			ch.type === 'momo'
																				? 'col-sm-6'
																				: 'col-12'
																		}>
																		<label
																			htmlFor={`ch-note-${ch.id}`}
																			className='form-label small fw-bold mb-1'>
																			Nhãn nhỏ hiện trên nút
																			chọn (tùy chọn)
																		</label>
																		<Input
																			id={`ch-note-${ch.id}`}
																			size='sm'
																			placeholder='VD: Dự phòng khi bảo trì, Auto 5 giây...'
																			value={ch.note || ''}
																			onChange={(
																				e: React.ChangeEvent<HTMLInputElement>,
																			) =>
																				updatePaymentChannels(
																					(list) =>
																						list.map(
																							(
																								item,
																							) =>
																								item.id ===
																								ch.id
																									? {
																											...item,
																											note: e
																												.target
																												.value,
																									  }
																									: item,
																						),
																				)
																			}
																		/>
																	</div>
																	{ch.type === 'momo' && (
																		<div className='col-sm-6'>
																			<label
																				htmlFor={`ch-qr-${ch.id}`}
																				className='form-label small fw-bold mb-1'>
																				Link ảnh QR MoMo
																				riêng (để trống = tự
																				tạo QR)
																			</label>
																			<Input
																				id={`ch-qr-${ch.id}`}
																				size='sm'
																				placeholder='https://... (tùy chọn)'
																				value={
																					ch.qr_image_url ||
																					''
																				}
																				onChange={(
																					e: React.ChangeEvent<HTMLInputElement>,
																				) =>
																					updatePaymentChannels(
																						(list) =>
																							list.map(
																								(
																									item,
																								) =>
																									item.id ===
																									ch.id
																										? {
																												...item,
																												qr_image_url:
																													e
																														.target
																														.value,
																										  }
																										: item,
																							),
																					)
																				}
																			/>
																		</div>
																	)}
																</div>
															</div>
														);
													})}
												</div>
												<div className='col-sm-6'>
													<label
														htmlFor='dep-prefix'
														className='form-label small fw-bold'>
														Tiền tố nội dung CK (gắn trước Username
														khách)
													</label>
													<Input
														id='dep-prefix'
														placeholder='VD: S88 (để trống = chỉ ghi Username)'
														value={bankSettings.deposit_prefix}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															setBankSettings((prev) =>
																prev
																	? {
																			...prev,
																			deposit_prefix:
																				e.target.value,
																	  }
																	: prev,
															)
														}
													/>
													<div className='form-text'>
														Nội dung CK hiển thị cho khách:{' '}
														<code>
															{bankSettings.deposit_prefix.trim()
																? `${bankSettings.deposit_prefix
																		.trim()
																		.toUpperCase()} USERNAME`
																: 'USERNAME'}
														</code>
													</div>
												</div>
												<div className='col-sm-6'>
													<label
														htmlFor='dep-min'
														className='form-label small fw-bold'>
														Nạp tối thiểu (VNĐ)
													</label>
													<Input
														id='dep-min'
														type='number'
														step={1000}
														min={1000}
														value={bankSettings.deposit_min_amount}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															setBankSettings((prev) =>
																prev
																	? {
																			...prev,
																			deposit_min_amount:
																				Number(
																					e.target.value,
																				),
																	  }
																	: prev,
															)
														}
													/>
												</div>

												{/* Scheduled Deposit Bonus Promo Box */}
												<div className='col-12'>
													<div className='p-3 rounded-3 border bg-l10-warning'>
														<div className='d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2'>
															<div className='fw-bold small d-flex align-items-center gap-1'>
																<Icon
																	icon='LocalOffer'
																	size='sm'
																	color='warning'
																/>
																Khuyến mãi % thưởng nạp theo thời
																gian (tự tắt khi hết hạn)
															</div>
															{bankSettings.deposit_bonus_promo && (
																<span
																	className={`badge ${
																		bankSettings
																			.deposit_bonus_promo
																			.status === 'active'
																			? 'bg-success'
																			: bankSettings
																					.deposit_bonus_promo
																					.status ===
																			  'scheduled'
																			? 'bg-info'
																			: bankSettings
																					.deposit_bonus_promo
																					.status ===
																			  'expired'
																			? 'bg-secondary'
																			: 'bg-light text-dark border'
																	}`}>
																	{bankSettings
																		.deposit_bonus_promo
																		.status === 'active'
																		? `Đang chạy +${bankSettings.deposit_bonus_promo.effective_percent}%`
																		: bankSettings
																				.deposit_bonus_promo
																				.status ===
																		  'scheduled'
																		? `Hẹn giờ +${bankSettings.deposit_bonus_promo.configured_percent}%`
																		: bankSettings
																				.deposit_bonus_promo
																				.status ===
																		  'expired'
																		? 'Đã hết hạn → tự về 0%'
																		: 'Đang tắt (0%)'}
																</span>
															)}
														</div>

														<div className='d-flex flex-wrap gap-2 mb-3'>
															<Button
																size='sm'
																color='warning'
																isLight
																onClick={() =>
																	applyQuickDepositPromo(
																		10,
																		24,
																		'Flash Sale nạp tiền +10% (24h)',
																	)
																}>
																+10% (24 giờ)
															</Button>
															<Button
																size='sm'
																color='success'
																isLight
																onClick={() =>
																	applyQuickDepositPromo(
																		10,
																		72,
																		'Khuyến mãi cuối tuần +10%',
																	)
																}>
																+10% (3 ngày)
															</Button>
															<Button
																size='sm'
																color='primary'
																isLight
																onClick={() =>
																	applyQuickDepositPromo(
																		15,
																		168,
																		'Tuần lễ vàng nạp tiền +15%',
																	)
																}>
																+15% (7 ngày)
															</Button>
															<Button
																size='sm'
																color='danger'
																isLight
																onClick={() =>
																	applyQuickDepositPromo(0, 0, '')
																}>
																Tắt KM (0%)
															</Button>
														</div>

														<div className='row g-2'>
															<div className='col-sm-4'>
																<label
																	htmlFor='dep-bonus'
																	className='form-label small fw-bold mb-1'>
																	% Thưởng nạp (0–100)
																</label>
																<Input
																	id='dep-bonus'
																	type='number'
																	min={0}
																	max={100}
																	value={
																		bankSettings.deposit_bonus_percent
																	}
																	onChange={(
																		e: React.ChangeEvent<HTMLInputElement>,
																	) =>
																		setBankSettings((prev) =>
																			prev
																				? {
																						...prev,
																						deposit_bonus_percent:
																							Number(
																								e
																									.target
																									.value,
																							),
																				  }
																				: prev,
																		)
																	}
																/>
															</div>
															<div className='col-sm-8'>
																<label
																	htmlFor='dep-bonus-label'
																	className='form-label small fw-bold mb-1'>
																	Tên chương trình KM (hiện trên
																	trang Nạp)
																</label>
																<Input
																	id='dep-bonus-label'
																	placeholder='VD: Khuyến mãi nạp cuối tuần +10%'
																	value={
																		bankSettings.deposit_bonus_label ||
																		''
																	}
																	onChange={(
																		e: React.ChangeEvent<HTMLInputElement>,
																	) =>
																		setBankSettings((prev) =>
																			prev
																				? {
																						...prev,
																						deposit_bonus_label:
																							e.target
																								.value,
																				  }
																				: prev,
																		)
																	}
																/>
															</div>
															<div className='col-sm-6'>
																<label
																	htmlFor='dep-bonus-start'
																	className='form-label small fw-bold mb-1'>
																	Bắt đầu áp dụng (bỏ trống = ngay
																	lập tức)
																</label>
																<input
																	id='dep-bonus-start'
																	type='datetime-local'
																	className='form-control form-control-sm'
																	value={
																		bankSettings.deposit_bonus_start ||
																		''
																	}
																	onChange={(e) =>
																		setBankSettings((prev) =>
																			prev
																				? {
																						...prev,
																						deposit_bonus_start:
																							e.target
																								.value,
																				  }
																				: prev,
																		)
																	}
																/>
															</div>
															<div className='col-sm-6'>
																<label
																	htmlFor='dep-bonus-end'
																	className='form-label small fw-bold mb-1'>
																	Kết thúc KM (hết giờ tự động về
																	0%)
																</label>
																<input
																	id='dep-bonus-end'
																	type='datetime-local'
																	className='form-control form-control-sm'
																	value={
																		bankSettings.deposit_bonus_end ||
																		''
																	}
																	onChange={(e) =>
																		setBankSettings((prev) =>
																			prev
																				? {
																						...prev,
																						deposit_bonus_end:
																							e.target
																								.value,
																				  }
																				: prev,
																		)
																	}
																/>
															</div>
														</div>
													</div>
												</div>
												<div className='col-12 pt-2'>
													<Button
														type='submit'
														color='primary'
														size='lg'
														icon='CheckCircle'
														isDisable={savingBank}>
														{savingBank && (
															<Spinner isSmall inButton isGrow />
														)}
														Lưu cấu hình Ngân hàng VietQR &amp; KM nạp
													</Button>
												</div>
											</CardBody>
										</Card>
									</div>
									<div className='col-lg-5'>
										<Card stretch className='border-0 shadow-sm mb-0'>
											<CardHeader borderSize={1}>
												<CardLabel icon='QrCode2' iconColor='primary'>
													<CardTitle>Xem trước mã QR trực tiếp</CardTitle>
													<CardSubTitle>
														Đang hiển thị với khách:{' '}
														<strong>
															{
																paymentChannels.filter(
																	(c) =>
																		c.is_active &&
																		c.account_no.trim() !== '',
																).length
															}{' '}
															/ {paymentChannels.length}
														</strong>{' '}
														kênh
													</CardSubTitle>
												</CardLabel>
											</CardHeader>
											<CardBody className='text-center'>
												{paymentChannels.length > 1 && (
													<div className='d-flex flex-wrap justify-content-center gap-2 mb-3'>
														{paymentChannels.map((ch) => (
															<Button
																key={ch.id}
																size='sm'
																color={
																	activePreviewChannel?.id ===
																	ch.id
																		? ch.type === 'momo'
																			? 'danger'
																			: 'primary'
																		: 'light'
																}
																isLight={
																	activePreviewChannel?.id !==
																	ch.id
																}
																onClick={() =>
																	setPreviewChannelId(ch.id)
																}>
																{ch.type === 'momo'
																	? 'Ví MoMo'
																	: ch.bank_id}
															</Button>
														))}
													</div>
												)}
												{activePreviewChannel &&
												activePreviewChannel.account_no.trim() ? (
													<img
														src={buildPaymentChannelQrUrl(
															activePreviewChannel,
															100000,
															bankSettings.deposit_prefix.trim()
																? `${bankSettings.deposit_prefix
																		.trim()
																		.toUpperCase()} DEMO`
																: 'DEMO',
														)}
														alt='QR Preview'
														className='rounded-3 border bg-white p-2 shadow-sm'
														style={{ maxWidth: 230 }}
													/>
												) : (
													<div className='p-4 rounded-3 border bg-light text-muted small'>
														Nhập số tài khoản / SĐT để xem trước mã QR.
													</div>
												)}
												<div className='small text-muted mt-3'>
													<strong>
														{activePreviewChannel?.bank_name || 'Kênh'}
													</strong>{' '}
													- mẫu <strong>100.000 đ</strong> • nội dung{' '}
													<code>
														{bankSettings.deposit_prefix.trim()
															? `${bankSettings.deposit_prefix
																	.trim()
																	.toUpperCase()} DEMO`
															: 'DEMO'}
													</code>
												</div>
											</CardBody>
										</Card>
									</div>
								</div>
							</form>
						)}

						{/* TAB 4: AUTO-BANK WEBHOOK (SEPAY / CASSO), TELEGRAM BOT & AFFILIATE */}
						{activeTab === 'integrations' && integrations && (
							<>
								{envStatus && (
									<div className='s88-env-strip mb-4'>
										<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2'>
											<div className='d-flex align-items-center gap-2'>
												<Icon
													icon='VpnKey'
													size='sm'
													color={
														envStatus.env_file_exists
															? 'success'
															: 'warning'
													}
												/>
												<span className='fw-bold small'>
													Trạng thái kết nối qua <code>server/.env</code>
												</span>
												<span
													className={`badge rounded-pill ${
														envStatus.env_file_exists
															? 'bg-l10-success text-success'
															: 'bg-l10-warning text-warning'
													}`}>
													{envStatus.env_file_exists
														? `Đã nạp ${envStatus.configured_count}/${envStatus.total_count} khóa`
														: 'Chưa tạo file server/.env'}
												</span>
												<span className='badge bg-l10-info text-info rounded-pill'>
													{envStatus.override_db
														? 'Chế độ: .env ghi đè DB'
														: 'Chế độ: Ưu tiên Admin UI'}
												</span>
											</div>
											<span className='small text-muted'>
												Tham khảo mẫu tại <code>server/.env.example</code>
											</span>
										</div>
										<div className='d-flex flex-wrap gap-2'>
											{envStatus.keys.map((item) => (
												<span
													key={item.key}
													className={`s88-env-pill ${
														item.configured ? 'is-set' : ''
													}`}
													title={item.key}>
													<Icon
														icon={
															item.configured
																? 'CheckCircle'
																: 'RadioButtonUnchecked'
														}
														size='sm'
													/>
													<span>{item.label}</span>
												</span>
											))}
										</div>
									</div>
								)}
								<form onSubmit={handleSaveIntegrations}>
									<div className='row g-4'>
										{/* Bank Webhook Card */}
										<div className='col-lg-7'>
											<Card stretch className='border-0 shadow-sm mb-0'>
												<CardHeader borderSize={1}>
													<CardLabel icon='Bolt' iconColor='success'>
														<CardTitle>
															Auto-Bank Webhook (SePay / Casso)
														</CardTitle>
														<CardSubTitle>
															Tự động nhận thông báo biến động số dư
															và cộng tiền vào ví khách trong 10 giây
														</CardSubTitle>
													</CardLabel>
													<div className='form-check form-switch mb-0'>
														<input
															id='wh-enabled'
															type='checkbox'
															className='form-check-input'
															checked={integrations.webhook_enabled}
															onChange={(e) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				webhook_enabled:
																					e.target
																						.checked,
																		  }
																		: prev,
																)
															}
														/>
														<label
															htmlFor='wh-enabled'
															className='form-check-label small fw-bold'>
															{integrations.webhook_enabled
																? 'Đang bật'
																: 'Đang tắt'}
														</label>
													</div>
												</CardHeader>
												<CardBody className='row g-3'>
													<div className='col-sm-5'>
														<label
															htmlFor='wh-provider'
															className='form-label small fw-bold'>
															Cổng trung gian Webhook
														</label>
														<select
															id='wh-provider'
															className='form-select'
															value={integrations.webhook_provider}
															onChange={(e) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				webhook_provider:
																					e.target.value,
																		  }
																		: prev,
																)
															}>
															<option value='sepay'>
																SePay (Khuyên dùng - Miễn phí)
															</option>
															<option value='casso'>Casso.vn</option>
															<option value='generic'>
																Custom / Generic JSON
															</option>
														</select>
													</div>
													<div className='col-sm-7'>
														<label
															htmlFor='wh-url'
															className='form-label small fw-bold'>
															Webhook Endpoint URL (Dán vào SePay /
															Casso)
														</label>
														<div className='d-flex gap-2'>
															<Input
																id='wh-url'
																className='font-monospace small'
																value={`${window.location.origin}/api/webhooks/bank`}
																readOnly
															/>
															<Button
																color='primary'
																isLight
																icon='ContentCopy'
																onClick={async () => {
																	await copyTextToClipboard(
																		`${window.location.origin}/api/webhooks/bank`,
																	);
																	showNotification(
																		'Đã sao chép',
																		'Webhook URL đã được copy.',
																		'info',
																	);
																}}>
																Copy
															</Button>
														</div>
													</div>
													<div className='col-12'>
														<label
															htmlFor='wh-secret'
															className='form-label small fw-bold'>
															Webhook Secret / API Key (Header{' '}
															<code>
																Authorization: Apikey &lt;key&gt;
															</code>{' '}
															hoặc <code>secure-token</code>)
														</label>
														<div className='d-flex gap-2 flex-wrap'>
															<Input
																id='wh-secret'
																className='flex-grow-1 font-monospace'
																value={integrations.webhook_secret}
																onChange={(
																	e: React.ChangeEvent<HTMLInputElement>,
																) =>
																	setIntegrations((prev) =>
																		prev
																			? {
																					...prev,
																					webhook_secret:
																						e.target
																							.value,
																			  }
																			: prev,
																	)
																}
															/>
															<Button
																color='info'
																isLight
																icon='ContentCopy'
																onClick={async () => {
																	await copyTextToClipboard(
																		integrations.webhook_secret,
																	);
																	showNotification(
																		'Đã sao chép',
																		'Webhook Secret đã được copy.',
																		'info',
																	);
																}}>
																Copy
															</Button>
															<Button
																color='warning'
																isLight
																icon='Refresh'
																isDisable={savingIntegrations}
																onClick={handleRegenerateSecret}>
																Đổi khóa
															</Button>
														</div>
													</div>

													{/* Built-in Webhook Simulator */}
													<div className='col-12'>
														<div className='p-3 rounded-3 border bg-l10-success'>
															<div className='fw-bold small text-success mb-2 d-flex align-items-center gap-1'>
																<Icon icon='PlayArrow' size='sm' />
																Trình mô phỏng giao dịch ngân hàng
																(Test ngay không cần chuyển tiền
																thật)
															</div>
															<div className='row g-2 align-items-end'>
																<div className='col-sm-4'>
																	<label
																		htmlFor='sim-user'
																		className='form-label small fw-semibold mb-1'>
																		Username khách nhận
																	</label>
																	<Input
																		id='sim-user'
																		size='sm'
																		value={simUsername}
																		onChange={(
																			e: React.ChangeEvent<HTMLInputElement>,
																		) =>
																			setSimUsername(
																				e.target.value,
																			)
																		}
																	/>
																</div>
																<div className='col-sm-4'>
																	<label
																		htmlFor='sim-amt'
																		className='form-label small fw-semibold mb-1'>
																		Số tiền (VNĐ)
																	</label>
																	<Input
																		id='sim-amt'
																		size='sm'
																		type='number'
																		step={10000}
																		value={simAmount}
																		onChange={(
																			e: React.ChangeEvent<HTMLInputElement>,
																		) =>
																			setSimAmount(
																				Number(
																					e.target.value,
																				),
																			)
																		}
																	/>
																</div>
																<div className='col-sm-4'>
																	<Button
																		size='sm'
																		color='success'
																		icon='Bolt'
																		className='w-100 fw-bold'
																		isDisable={
																			simulatingWebhook
																		}
																		onClick={handleTestWebhook}>
																		{simulatingWebhook && (
																			<Spinner
																				isSmall
																				inButton
																				isGrow
																			/>
																		)}
																		Giả lập cộng tiền
																	</Button>
																</div>
															</div>
															<div className='small text-muted mt-2'>
																Hệ thống sẽ giả lập nội dung{' '}
																<code>
																	{integrations.deposit_prefix}{' '}
																	{(
																		simUsername || 'DEMO'
																	).toUpperCase()}
																</code>
																, tự động cộng ví, trả hoa hồng
																Affiliate (nếu có người mời) và bắn
																cảnh báo Telegram.
															</div>
														</div>
													</div>
												</CardBody>
											</Card>
										</div>

										{/* Telegram Bot + Affiliate Column */}
										<div className='col-lg-5 d-flex flex-column gap-4'>
											<Card className='border-0 shadow-sm mb-0'>
												<CardHeader borderSize={1}>
													<CardLabel icon='Send' iconColor='info'>
														<CardTitle>
															Bot Telegram Cảnh báo tức thì
														</CardTitle>
														<CardSubTitle>
															Nhận tin nhắn ngay khi có nạp tiền, đơn
															mới, ticket hoặc lỗi nguồn
														</CardSubTitle>
													</CardLabel>
												</CardHeader>
												<CardBody className='row g-3'>
													<div className='col-12'>
														<label
															htmlFor='tg-token'
															className='form-label small fw-bold'>
															Telegram Bot Token (từ @BotFather){' '}
															{integrations.has_telegram_token && (
																<span className='badge bg-l10-success text-success ms-1'>
																	Đã lưu:{' '}
																	{
																		integrations.telegram_bot_token_masked
																	}
																</span>
															)}
														</label>
														<Input
															id='tg-token'
															type='password'
															placeholder='Để trống nếu giữ nguyên Token cũ...'
															value={telegramTokenInput}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setTelegramTokenInput(
																	e.target.value,
																)
															}
														/>
													</div>
													<div className='col-12'>
														<label
															htmlFor='tg-chat'
															className='form-label small fw-bold'>
															Admin Chat ID / Group ID (VD:
															-100123456789)
														</label>
														<Input
															id='tg-chat'
															placeholder='Lấy từ @userinfobot hoặc @RawDataBot'
															value={integrations.telegram_chat_id}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				telegram_chat_id:
																					e.target.value,
																		  }
																		: prev,
																)
															}
														/>
													</div>
													<div className='col-12'>
														<div className='small fw-bold mb-2'>
															Sự kiện gửi thông báo:
														</div>
														<div className='row g-2'>
															<div className='col-6'>
																<div className='form-check'>
																	<input
																		id='tg-n-dep'
																		type='checkbox'
																		className='form-check-input'
																		checked={
																			integrations.telegram_notify_deposit
																		}
																		onChange={(e) =>
																			setIntegrations(
																				(prev) =>
																					prev
																						? {
																								...prev,
																								telegram_notify_deposit:
																									e
																										.target
																										.checked,
																						  }
																						: prev,
																			)
																		}
																	/>
																	<label
																		htmlFor='tg-n-dep'
																		className='form-check-label small'>
																		Khách nạp tiền
																	</label>
																</div>
															</div>
															<div className='col-6'>
																<div className='form-check'>
																	<input
																		id='tg-n-ord'
																		type='checkbox'
																		className='form-check-input'
																		checked={
																			integrations.telegram_notify_order
																		}
																		onChange={(e) =>
																			setIntegrations(
																				(prev) =>
																					prev
																						? {
																								...prev,
																								telegram_notify_order:
																									e
																										.target
																										.checked,
																						  }
																						: prev,
																			)
																		}
																	/>
																	<label
																		htmlFor='tg-n-ord'
																		className='form-check-label small'>
																		Có đơn hàng mới
																	</label>
																</div>
															</div>
															<div className='col-6'>
																<div className='form-check'>
																	<input
																		id='tg-n-tkt'
																		type='checkbox'
																		className='form-check-input'
																		checked={
																			integrations.telegram_notify_ticket
																		}
																		onChange={(e) =>
																			setIntegrations(
																				(prev) =>
																					prev
																						? {
																								...prev,
																								telegram_notify_ticket:
																									e
																										.target
																										.checked,
																						  }
																						: prev,
																			)
																		}
																	/>
																	<label
																		htmlFor='tg-n-tkt'
																		className='form-check-label small'>
																		Phiếu hỗ trợ mới
																	</label>
																</div>
															</div>
															<div className='col-6'>
																<div className='form-check'>
																	<input
																		id='tg-n-err'
																		type='checkbox'
																		className='form-check-input'
																		checked={
																			integrations.telegram_notify_error
																		}
																		onChange={(e) =>
																			setIntegrations(
																				(prev) =>
																					prev
																						? {
																								...prev,
																								telegram_notify_error:
																									e
																										.target
																										.checked,
																						  }
																						: prev,
																			)
																		}
																	/>
																	<label
																		htmlFor='tg-n-err'
																		className='form-check-label small'>
																		Lỗi nguồn / Failover
																	</label>
																</div>
															</div>
														</div>
													</div>
													<div className='col-12'>
														<Button
															color='info'
															isLight
															icon='Send'
															className='w-100'
															isDisable={testingTelegram}
															onClick={handleTestTelegram}>
															{testingTelegram && (
																<Spinner isSmall inButton isGrow />
															)}
															Gửi tin nhắn thử Telegram
														</Button>
													</div>
												</CardBody>
											</Card>

											{/* Affiliate 5-Level Settings Card */}
											<Card className='border-0 shadow-sm mb-0'>
												<CardHeader borderSize={1}>
													<CardLabel
														icon='CardGiftcard'
														iconColor='primary'>
														<CardTitle>
															Hoa hồng giới thiệu theo Cấp bậc (100%
															Tùy chỉnh)
														</CardTitle>
														<CardSubTitle>
															Chỉnh tên cấp, % hoa hồng, số F1 nạp
															&amp; doanh số mở khóa
														</CardSubTitle>
													</CardLabel>
													<div className='form-check form-switch mb-0'>
														<input
															id='aff-enabled'
															type='checkbox'
															className='form-check-input'
															checked={integrations.affiliate_enabled}
															onChange={(e) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				affiliate_enabled:
																					e.target
																						.checked,
																		  }
																		: prev,
																)
															}
														/>
														<label
															htmlFor='aff-enabled'
															className='form-check-label small fw-bold'>
															{integrations.affiliate_enabled
																? 'Đang bật'
																: 'Tắt'}
														</label>
													</div>
												</CardHeader>
												<CardBody>
													<div className='d-flex flex-column gap-2'>
														{(integrations.affiliate_levels || []).map(
															(lv, idx) => (
																<div
																	key={lv.key || idx}
																	className='p-2 rounded-3 border bg-light'>
																	<div className='row g-2 align-items-end'>
																		<div className='col-4'>
																			<label
																				htmlFor={`aff-lv-name-${idx}`}
																				className='form-label small mb-1'>
																				LV.{idx + 1} Tên cấp
																			</label>
																			<Input
																				id={`aff-lv-name-${idx}`}
																				size='sm'
																				value={lv.name}
																				onChange={(
																					e: React.ChangeEvent<HTMLInputElement>,
																				) =>
																					setIntegrations(
																						(prev) => {
																							if (
																								!prev?.affiliate_levels
																							)
																								return prev;
																							const next =
																								prev.affiliate_levels.map(
																									(
																										item,
																										i,
																									) =>
																										i ===
																										idx
																											? {
																													...item,
																													name: e
																														.target
																														.value,
																											  }
																											: item,
																								);
																							return {
																								...prev,
																								affiliate_levels:
																									next,
																							};
																						},
																					)
																				}
																			/>
																		</div>
																		<div className='col-2'>
																			<label
																				htmlFor={`aff-lv-pct-${idx}`}
																				className='form-label small mb-1'>
																				% HH
																			</label>
																			<Input
																				id={`aff-lv-pct-${idx}`}
																				size='sm'
																				type='number'
																				min={0}
																				max={40}
																				step={0.5}
																				value={lv.percent}
																				onChange={(
																					e: React.ChangeEvent<HTMLInputElement>,
																				) =>
																					setIntegrations(
																						(prev) => {
																							if (
																								!prev?.affiliate_levels
																							)
																								return prev;
																							const next =
																								prev.affiliate_levels.map(
																									(
																										item,
																										i,
																									) =>
																										i ===
																										idx
																											? {
																													...item,
																													percent:
																														Number(
																															e
																																.target
																																.value,
																														),
																											  }
																											: item,
																								);
																							return {
																								...prev,
																								affiliate_levels:
																									next,
																							};
																						},
																					)
																				}
																			/>
																		</div>
																		<div className='col-2'>
																			<label
																				htmlFor={`aff-lv-refs-${idx}`}
																				className='form-label small mb-1'>
																				F1 nạp
																			</label>
																			<Input
																				id={`aff-lv-refs-${idx}`}
																				size='sm'
																				type='number'
																				min={0}
																				disabled={idx === 0}
																				value={
																					lv.min_active_refs
																				}
																				onChange={(
																					e: React.ChangeEvent<HTMLInputElement>,
																				) =>
																					setIntegrations(
																						(prev) => {
																							if (
																								!prev?.affiliate_levels
																							)
																								return prev;
																							const next =
																								prev.affiliate_levels.map(
																									(
																										item,
																										i,
																									) =>
																										i ===
																										idx
																											? {
																													...item,
																													min_active_refs:
																														Number(
																															e
																																.target
																																.value,
																														),
																											  }
																											: item,
																								);
																							return {
																								...prev,
																								affiliate_levels:
																									next,
																							};
																						},
																					)
																				}
																			/>
																		</div>
																		<div className='col-4'>
																			<label
																				htmlFor={`aff-lv-vol-${idx}`}
																				className='form-label small mb-1'>
																				Hoặc Tổng nạp F1 (đ)
																			</label>
																			<Input
																				id={`aff-lv-vol-${idx}`}
																				size='sm'
																				type='number'
																				min={0}
																				step={500000}
																				disabled={idx === 0}
																				value={
																					lv.min_f1_deposited
																				}
																				onChange={(
																					e: React.ChangeEvent<HTMLInputElement>,
																				) =>
																					setIntegrations(
																						(prev) => {
																							if (
																								!prev?.affiliate_levels
																							)
																								return prev;
																							const next =
																								prev.affiliate_levels.map(
																									(
																										item,
																										i,
																									) =>
																										i ===
																										idx
																											? {
																													...item,
																													min_f1_deposited:
																														Number(
																															e
																																.target
																																.value,
																														),
																											  }
																											: item,
																								);
																							return {
																								...prev,
																								affiliate_levels:
																									next,
																							};
																						},
																					)
																				}
																			/>
																		</div>
																	</div>
																</div>
															),
														)}
													</div>
												</CardBody>
											</Card>
										</div>

										{/* USDT Crypto Payment Config Card */}
										<div className='col-lg-7'>
											<Card stretch className='border-0 shadow-sm mb-0'>
												<CardHeader borderSize={1}>
													<CardLabel
														icon='MonetizationOn'
														iconColor='info'>
														<CardTitle>
															Cổng nạp USDT Crypto (TRC20 / BEP20)
														</CardTitle>
														<CardSubTitle>
															Thu hút dân MMO &amp; khách quốc tế, tự
															quy đổi VNĐ + thưởng % nạp Crypto
														</CardSubTitle>
													</CardLabel>
													<div className='form-check form-switch mb-0'>
														<input
															id='usdt-enabled'
															type='checkbox'
															className='form-check-input'
															checked={Boolean(
																integrations.usdt_enabled,
															)}
															onChange={(e) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				usdt_enabled:
																					e.target
																						.checked,
																		  }
																		: prev,
																)
															}
														/>
														<label
															htmlFor='usdt-enabled'
															className='form-check-label small fw-bold'>
															{integrations.usdt_enabled
																? 'Đang bật'
																: 'Tắt'}
														</label>
													</div>
												</CardHeader>
												<CardBody className='row g-3'>
													<div className='col-sm-6'>
														<label
															htmlFor='usdt-trc20'
															className='form-label small fw-bold'>
															Địa chỉ ví nhận USDT (TRC20)
														</label>
														<Input
															id='usdt-trc20'
															className='font-monospace small'
															value={
																integrations.usdt_wallet_trc20 || ''
															}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				usdt_wallet_trc20:
																					e.target.value,
																		  }
																		: prev,
																)
															}
														/>
													</div>
													<div className='col-sm-6'>
														<label
															htmlFor='usdt-bep20'
															className='form-label small fw-bold'>
															Địa chỉ ví nhận USDT (BEP20)
														</label>
														<Input
															id='usdt-bep20'
															className='font-monospace small'
															placeholder='Để trống nếu chưa dùng BEP20 (hệ thống tự ẩn)'
															value={
																integrations.usdt_wallet_bep20 || ''
															}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				usdt_wallet_bep20:
																					e.target.value,
																		  }
																		: prev,
																)
															}
														/>
													</div>
													<div className='col-sm-6'>
														<label
															htmlFor='usdt-rate-mode'
															className='form-label small fw-bold'>
															Chế độ tính tỉ giá USDT
														</label>
														<select
															id='usdt-rate-mode'
															className='form-select'
															value={
																integrations.usdt_rate_mode ||
																'auto_spread'
															}
															onChange={(e) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				usdt_rate_mode: e
																					.target
																					.value as
																					| 'auto_spread'
																					| 'highest_plus'
																					| 'auto_mid'
																					| 'manual',
																		  }
																		: prev,
																)
															}>
															<option value='auto_spread'>
																Ăn chênh lệch (Thu mua sàn + biên
																độ)
															</option>
															<option value='highest_plus'>
																Giá cao nhất sàn + biên độ
															</option>
															<option value='auto_mid'>
																Trung bình sàn + biên độ
															</option>
															<option value='manual'>
																Cố định theo tỉ giá nhập tay
															</option>
														</select>
													</div>
													<div className='col-sm-6'>
														<label
															htmlFor='usdt-spread'
															className='form-label small fw-bold'>
															Biên độ chênh lệch (VNĐ / 1 USDT)
														</label>
														<Input
															id='usdt-spread'
															type='number'
															min={-5000}
															max={5000}
															step={50}
															value={
																integrations.usdt_rate_spread_vnd ??
																-300
															}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				usdt_rate_spread_vnd:
																					Number(
																						e.target
																							.value,
																					),
																		  }
																		: prev,
																)
															}
														/>
														<div className='form-text'>
															Nhập số âm (VD: <code>-300</code>) để ăn
															lãi chênh lệch khi khách nạp USDT; nhập
															số dương (VD: <code>+200</code>) để cộng
															nhỉnh hơn giá sàn.
														</div>
													</div>
													<div className='col-sm-4'>
														<label
															htmlFor='usdt-rate'
															className='form-label small fw-bold'>
															Tỉ giá dự phòng / cố định (VNĐ)
														</label>
														<Input
															id='usdt-rate'
															type='number'
															value={
																integrations.usdt_rate_vnd || 25500
															}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				usdt_rate_vnd:
																					Number(
																						e.target
																							.value,
																					),
																		  }
																		: prev,
																)
															}
														/>
													</div>
													<div className='col-sm-4'>
														<label
															htmlFor='usdt-bonus'
															className='form-label small fw-bold'>
															Thưởng nạp Crypto (%)
														</label>
														<Input
															id='usdt-bonus'
															type='number'
															min={0}
															max={50}
															value={
																integrations.usdt_bonus_percent ?? 0
															}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				usdt_bonus_percent:
																					Number(
																						e.target
																							.value,
																					),
																		  }
																		: prev,
																)
															}
														/>
													</div>
													<div className='col-sm-4'>
														<label
															htmlFor='usdt-min'
															className='form-label small fw-bold'>
															Nạp tối thiểu (USDT)
														</label>
														<Input
															id='usdt-min'
															type='number'
															min={1}
															value={
																integrations.usdt_min_amount ?? 5
															}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				usdt_min_amount:
																					Number(
																						e.target
																							.value,
																					),
																		  }
																		: prev,
																)
															}
														/>
													</div>
												</CardBody>
											</Card>
										</div>

										{/* Daily Check-in + Child Panel Pricing Card */}
										<div className='col-lg-5'>
											<Card stretch className='border-0 shadow-sm mb-0'>
												<CardHeader borderSize={1}>
													<CardLabel icon='Public' iconColor='warning'>
														<CardTitle>
															Điểm danh 7 ngày &amp; Giá Web Con
														</CardTitle>
													</CardLabel>
													<div className='form-check form-switch mb-0'>
														<input
															id='chk-enabled'
															type='checkbox'
															className='form-check-input'
															checked={Boolean(
																integrations.checkin_enabled,
															)}
															onChange={(e) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				checkin_enabled:
																					e.target
																						.checked,
																		  }
																		: prev,
																)
															}
														/>
														<label
															htmlFor='chk-enabled'
															className='form-check-label small fw-bold'>
															Điểm danh
														</label>
													</div>
												</CardHeader>
												<CardBody className='row g-3'>
													<div className='col-12'>
														<label
															htmlFor='chk-rewards'
															className='form-label small fw-bold'>
															Thưởng Điểm danh 7 ngày (VNĐ, cách nhau
															dấu phẩy)
														</label>
														<Input
															id='chk-rewards'
															className='font-monospace small'
															value={
																integrations.checkin_rewards ||
																'100,100,100,100,100,100,100'
															}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				checkin_rewards:
																					e.target.value,
																		  }
																		: prev,
																)
															}
														/>
													</div>
													<div className='col-sm-6'>
														<label
															htmlFor='vip-disc-pct'
															className='form-label small fw-bold'>
															% Giảm giá Gói VIP tháng (0 – 50%)
														</label>
														<Input
															id='vip-disc-pct'
															type='number'
															min={0}
															max={50}
															value={
																integrations.vip_discount_percent ??
																10
															}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				vip_discount_percent:
																					Number(
																						e.target
																							.value,
																					),
																		  }
																		: prev,
																)
															}
														/>
													</div>
													<div className='col-sm-6'>
														<label
															htmlFor='cp-price'
															className='form-label small fw-bold'>
															Giá thuê Web Con / tháng (VNĐ)
														</label>
														<Input
															id='cp-price'
															type='number'
															step={10000}
															value={
																integrations.child_panel_price_monthly ||
																299000
															}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				child_panel_price_monthly:
																					Number(
																						e.target
																							.value,
																					),
																		  }
																		: prev,
																)
															}
														/>
													</div>
													<div className='col-12'>
														<label
															htmlFor='cp-ns'
															className='form-label small fw-bold'>
															Nameservers trỏ DNS Web Con (mỗi dòng 1
															NS)
														</label>
														<textarea
															id='cp-ns'
															className='form-control font-monospace small'
															rows={2}
															value={
																integrations.child_panel_nameservers ||
																'ns1.s88cloud.vn\nns2.s88cloud.vn'
															}
															onChange={(e) =>
																setIntegrations((prev) =>
																	prev
																		? {
																				...prev,
																				child_panel_nameservers:
																					e.target.value,
																		  }
																		: prev,
																)
															}
														/>
													</div>
												</CardBody>
											</Card>
										</div>

										<div className='col-12'>
											<Button
												type='submit'
												color='primary'
												size='lg'
												icon='CheckCircle'
												className='fw-bold'
												isDisable={savingIntegrations}>
												{savingIntegrations && (
													<Spinner isSmall inButton isGrow />
												)}
												Lưu toàn bộ cấu hình Tích hợp, Crypto &amp; Tăng
												trưởng
											</Button>
										</div>
									</div>
								</form>
								<div className='row g-4 mt-2'>
									<AdminSecurityAndBackupCards />
								</div>
							</>
						)}
					</>
				)}
			</Page>

			{/* Add / Edit External SMM Provider Modal */}
			<Modal
				isOpen={provModalOpen}
				setIsOpen={setProvModalOpen}
				size='lg'
				isCentered
				titleId='prov-modal'>
				<ModalHeader setIsOpen={setProvModalOpen}>
					<ModalTitle id='prov-modal'>
						{provForm.id
							? `Chỉnh sửa nguồn API #${provForm.id}`
							: 'Thêm Nguồn API SMM mới'}
					</ModalTitle>
				</ModalHeader>
				<form onSubmit={handleSaveProvider}>
					<ModalBody className='row g-3'>
						{!provForm.id && (
							<div className='col-12'>
								<div className='p-3 rounded-3 bg-l10-info border border-info border-opacity-25'>
									<label
										htmlFor='pf-preset'
										className='form-label small fw-bold text-info mb-1 d-flex align-items-center gap-1'>
										<Icon icon='FlashOn' />
										Chọn nhanh từ Kho Nguồn API đã kiểm chứng sống (1 chạm điền
										sẵn)
									</label>
									<select
										id='pf-preset'
										className='form-select form-select-sm'
										defaultValue=''
										onChange={(e) => {
											const preset = VERIFIED_PROVIDER_PRESETS.find(
												(item) => item.key === e.target.value,
											);
											if (!preset) return;
											setProvForm((f) => ({
												...f,
												name: preset.name,
												api_url: preset.api_url,
												currency: preset.currency,
												exchange_rate: preset.exchange_rate,
												default_markup: preset.default_markup,
												note: preset.note,
											}));
										}}>
										<option value=''>
											- Chọn mẫu nguồn rẻ (hoặc tự nhập tay bên dưới) -
										</option>
										<optgroup label='🇻🇳 Việt Nam & Hybrid (Mạnh Via Việt / Bank VN)'>
											{VERIFIED_PROVIDER_PRESETS.filter(
												(p) => p.group === 'vn',
											).map((p) => (
												<option key={p.key} value={p.key}>
													{p.name} ({p.currency})
												</option>
											))}
										</optgroup>
										<optgroup label='🌍 Quốc Tế (USD - Giá tận gốc, nạp USDT)'>
											{VERIFIED_PROVIDER_PRESETS.filter(
												(p) => p.group === 'global',
											).map((p) => (
												<option key={p.key} value={p.key}>
													{p.name} ({p.currency})
												</option>
											))}
										</optgroup>
									</select>
									<div className='small text-muted mt-1'>
										Mẹo săn nguồn rẻ nhất theo thời gian thực trên 2.000+ panel
										toàn cầu: tra cứu thêm tại <strong>smmcompare.com</strong>,{' '}
										<strong>tracksmm.com</strong> hoặc{' '}
										<strong>smm.supply</strong> rồi dán URL <code>/api/v2</code>{' '}
										vào đây.
									</div>
								</div>
							</div>
						)}
						<div className='col-sm-6'>
							<label htmlFor='pf-name' className='form-label small fw-bold'>
								Tên nhà cung cấp (VD: Baostar, Subgiare, JAP...)
							</label>
							<Input
								id='pf-name'
								placeholder='VD: SubGiaRe SMM'
								value={provForm.name}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProvForm((f) => ({ ...f, name: e.target.value }))
								}
								required
							/>
						</div>
						<div className='col-sm-6'>
							<label htmlFor='pf-url' className='form-label small fw-bold'>
								API Endpoint URL (chuẩn /api/v2)
							</label>
							<Input
								id='pf-url'
								placeholder='https://smm.baostar.net/api/v2'
								value={provForm.api_url}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProvForm((f) => ({ ...f, api_url: e.target.value }))
								}
								required
							/>
						</div>
						<div className='col-12'>
							<label htmlFor='pf-key' className='form-label small fw-bold'>
								API Key bảo mật{' '}
								{provForm.id
									? '(để trống nếu giữ nguyên Key cũ)'
									: '(có thể để trống chạy Demo trước)'}
							</label>
							<Input
								id='pf-key'
								type='password'
								placeholder='Dán API Key từ trang nguồn vào đây...'
								value={provForm.api_key}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProvForm((f) => ({ ...f, api_key: e.target.value }))
								}
							/>
						</div>
						<div className='col-sm-4'>
							<label htmlFor='pf-mode' className='form-label small fw-bold'>
								Chế độ chạy đơn
							</label>
							<select
								id='pf-mode'
								className='form-select'
								value={provForm.mode}
								onChange={(e) =>
									setProvForm((f) => ({
										...f,
										mode: e.target.value as 'demo' | 'live',
									}))
								}>
								<option value='demo'>Demo (Mô phỏng thử nghiệm)</option>
								<option value='live'>Live (Đặt đơn thật lên nguồn)</option>
							</select>
						</div>
						<div className='col-sm-4'>
							<label htmlFor='pf-cur' className='form-label small fw-bold'>
								Tiền tệ nguồn trả về
							</label>
							<select
								id='pf-cur'
								className='form-select'
								value={provForm.currency}
								onChange={(e) =>
									setProvForm((f) => ({
										...f,
										currency: e.target.value as 'VND' | 'USD',
									}))
								}>
								<option value='VND'>VND (Việt Nam Đồng)</option>
								<option value='USD'>USD (Tự nhân tỉ giá)</option>
							</select>
						</div>
						<div className='col-sm-4'>
							<label htmlFor='pf-rate' className='form-label small fw-bold'>
								Tỉ giá USD → VNĐ
							</label>
							<Input
								id='pf-rate'
								type='number'
								value={provForm.exchange_rate}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProvForm((f) => ({
										...f,
										exchange_rate: Number(e.target.value),
									}))
								}
							/>
						</div>
						<div className='col-sm-4'>
							<label htmlFor='pf-mk' className='form-label small fw-bold'>
								% Lãi mặc định nguồn này
							</label>
							<Input
								id='pf-mk'
								type='number'
								min={0}
								max={500}
								value={provForm.default_markup}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProvForm((f) => ({
										...f,
										default_markup: Number(e.target.value),
									}))
								}
							/>
						</div>
						<div className='col-sm-8'>
							<label htmlFor='pf-note' className='form-label small fw-bold'>
								Ghi chú nguồn (VD: nguồn này mạnh TikTok rẻ)
							</label>
							<Input
								id='pf-note'
								value={provForm.note}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProvForm((f) => ({ ...f, note: e.target.value }))
								}
							/>
						</div>
						<div className='col-12'>
							<div className='form-check'>
								<input
									id='pf-active'
									type='checkbox'
									className='form-check-input'
									checked={provForm.is_active}
									onChange={(e) =>
										setProvForm((f) => ({ ...f, is_active: e.target.checked }))
									}
								/>
								<label
									htmlFor='pf-active'
									className='form-check-label small fw-semibold'>
									Kích hoạt nguồn API này
								</label>
							</div>
						</div>
					</ModalBody>
					<ModalFooter>
						<Button color='light' onClick={() => setProvModalOpen(false)}>
							Đóng
						</Button>
						<Button
							type='submit'
							color='primary'
							icon='CheckCircle'
							isDisable={savingProv}>
							{savingProv && <Spinner isSmall inButton isGrow />}
							{provForm.id ? 'Lưu thay đổi' : 'Thêm nguồn API'}
						</Button>
					</ModalFooter>
				</form>
			</Modal>
		</PageWrapper>
	);
};

export default AdminProviderPage;

import React, { useCallback, useEffect, useState } from 'react';
import PageWrapper from '../../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft } from '../../../layout/SubHeader/SubHeader';
import Page from '../../../layout/Page/Page';
import Card, {
	CardBody,
	CardHeader,
	CardLabel,
	CardTitle,
} from '../../../components/bootstrap/Card';
import Button from '../../../components/bootstrap/Button';
import Icon from '../../../components/icon/Icon';
import Input from '../../../components/bootstrap/forms/Input';
import Spinner from '../../../components/bootstrap/Spinner';
import showNotification from '../../../components/extras/showNotification';
import { AdminUser360Modal } from '../../../components/s88/AdminUser360Modal';
import { AdminLeaderboardTab } from '../../../components/s88/AdminLeaderboardTab';
import AdminAffiliateRewardsTab from '../../../components/s88/AdminAffiliateRewardsTab';
import {
	apiRequest,
	downloadAdminCsv,
	formatDateTime,
	formatNumber,
	formatVnd,
	IAdminAuditLog,
	IAdminUsersSummary,
	IAnnouncement,
	IChildPanelRequest,
	IDeposit,
	IPaginationMeta,
	ISmmUser,
	ISystemHealth,
	IVoucher,
} from '../../../services/api';

const AdminUsersPage = () => {
	const [activeTab, setActiveTab] = useState<
		| 'users'
		| 'deposits'
		| 'announcements'
		| 'vouchers'
		| 'leaderboard'
		| 'affiliate_rewards'
		| 'childpanels'
		| 'audit'
	>('users');
	const [users, setUsers] = useState<ISmmUser[]>([]);
	const [usersSummary, setUsersSummary] = useState<IAdminUsersSummary | null>(null);
	const [usersPagination, setUsersPagination] = useState<IPaginationMeta>({
		page: 1,
		limit: 25,
		total: 0,
		total_pages: 1,
	});
	const [userTierFilter, setUserTierFilter] = useState<string>('all');
	const [userStatusFilter, setUserStatusFilter] = useState<string>('all');
	const [userSort, setUserSort] = useState<string>('id_desc');
	const [userPage, setUserPage] = useState<number>(1);

	const [deposits, setDeposits] = useState<IDeposit[]>([]);
	const [announcements, setAnnouncements] = useState<IAnnouncement[]>([]);
	const [vouchers, setVouchers] = useState<IVoucher[]>([]);
	const [childPanels, setChildPanels] = useState<IChildPanelRequest[]>([]);
	const [auditLogs, setAuditLogs] = useState<IAdminAuditLog[]>([]);
	const [auditPagination, setAuditPagination] = useState<IPaginationMeta>({
		page: 1,
		limit: 25,
		total: 0,
		total_pages: 1,
	});
	const [auditPage, setAuditPage] = useState<number>(1);
	const [auditActionFilter, setAuditActionFilter] = useState<string>('all');
	const [sysHealth, setSysHealth] = useState<ISystemHealth | null>(null);
	const [loading, setLoading] = useState<boolean>(true);

	// Balance adjust form
	const [adjustUserId, setAdjustUserId] = useState<number>(0);
	const [adjustAmount, setAdjustAmount] = useState<number>(100000);
	const [adjustReason, setAdjustReason] = useState<string>('Admin cộng tiền tài khoản');
	const [userSearch, setUserSearch] = useState<string>('');

	// Customer 360° Inspector modal
	const [profileModalUserId, setProfileModalUserId] = useState<number | null>(null);
	const [profileModalTab, setProfileModalTab] = useState<
		'actions' | 'orders' | 'deposits' | 'ledger' | 'tickets'
	>('actions');

	// New / Edit announcement & Home Promo form
	const [editingAnnId, setEditingAnnId] = useState<number | null>(null);
	const [annTitle, setAnnTitle] = useState<string>('');
	const [annContent, setAnnContent] = useState<string>('');
	const [annLevel, setAnnLevel] = useState<string>('primary');
	const [annCategory, setAnnCategory] = useState<string>('promo');
	const [annBadgeText, setAnnBadgeText] = useState<string>('KHUYẾN MÃI HOT');
	const [annPromoCode, setAnnPromoCode] = useState<string>('');
	const [annCtaLabel, setAnnCtaLabel] = useState<string>('');
	const [annCtaUrl, setAnnCtaUrl] = useState<string>('');
	const [annExpiresAt, setAnnExpiresAt] = useState<string>('');
	const [annIsPinned, setAnnIsPinned] = useState<boolean>(true);
	const [annShowPopup, setAnnShowPopup] = useState<boolean>(true);
	const [annShowOnHome, setAnnShowOnHome] = useState<boolean>(true);
	const [savingAnn, setSavingAnn] = useState<boolean>(false);

	// New voucher / giftcode form
	const [vCode, setVCode] = useState<string>('');
	const [vType, setVType] = useState<'order_percent' | 'order_fixed' | 'wallet_gift'>(
		'order_percent',
	);
	const [vValue, setVValue] = useState<number>(10);
	const [vMinOrder, setVMinOrder] = useState<number>(10000);
	const [vMaxDiscount, setVMaxDiscount] = useState<number>(50000);
	const [vMaxUses, setVMaxUses] = useState<number>(100);
	const [vExpiresAt, setVExpiresAt] = useState<string>('');
	const [vNote, setVNote] = useState<string>('');
	const [savingVoucher, setSavingVoucher] = useState<boolean>(false);

	const loadUsersPage = useCallback(async () => {
		const params = new URLSearchParams({
			page: String(userPage),
			limit: '25',
			tier: userTierFilter,
			status: userStatusFilter,
			sort: userSort,
		});
		if (userSearch.trim()) params.set('q', userSearch.trim());
		const uRes = await apiRequest<{
			users: ISmmUser[];
			summary?: IAdminUsersSummary;
			pagination?: IPaginationMeta;
		}>(`/api/admin/users?${params.toString()}`);
		setUsers(uRes.users || []);
		if (uRes.summary) setUsersSummary(uRes.summary);
		if (uRes.pagination) setUsersPagination(uRes.pagination);
		if (uRes.users?.length > 0) {
			setAdjustUserId((prev) => prev || uRes.users[0].id);
		}
	}, [userPage, userTierFilter, userStatusFilter, userSort, userSearch]);

	const loadAuditPage = useCallback(async () => {
		const params = new URLSearchParams({
			page: String(auditPage),
			limit: '25',
			action: auditActionFilter,
		});
		const aRes = await apiRequest<{ logs: IAdminAuditLog[]; pagination: IPaginationMeta }>(
			`/api/admin/audit-logs?${params.toString()}`,
		);
		setAuditLogs(aRes.logs || []);
		if (aRes.pagination) setAuditPagination(aRes.pagination);
	}, [auditPage, auditActionFilter]);

	const loadAll = useCallback(async () => {
		setLoading(true);
		try {
			const [, dRes, aRes, vRes, cpRes, hRes] = await Promise.all([
				loadUsersPage(),
				apiRequest<{ deposits: IDeposit[] }>('/api/admin/deposits'),
				apiRequest<{ announcements: IAnnouncement[] }>('/api/admin/announcements'),
				apiRequest<{ vouchers: IVoucher[] }>('/api/admin/vouchers'),
				apiRequest<{ panels: IChildPanelRequest[] }>('/api/admin/child-panels'),
				apiRequest<ISystemHealth>('/api/admin/system-health').catch(() => null),
			]);
			setDeposits(dRes.deposits || []);
			setAnnouncements(aRes.announcements || []);
			setVouchers(vRes.vouchers || []);
			setChildPanels(cpRes.panels || []);
			if (hRes) setSysHealth(hRes);
			await loadAuditPage().catch(() => {});
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [loadUsersPage, loadAuditPage]);

	useEffect(() => {
		loadAll();
	}, [loadAll]);

	const handleAdjustBalance = async (sign: 1 | -1) => {
		if (!adjustUserId || !adjustAmount) return;
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/users/${adjustUserId}/adjust-balance`,
				{
					method: 'POST',
					body: { amount: Math.abs(adjustAmount) * sign, reason: adjustReason },
				},
			);
			showNotification('Điều chỉnh số dư', res.message, 'success');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi điều chỉnh số dư', err.message, 'danger');
		}
	};

	const handleChangeTier = async (userId: number, tier: string) => {
		try {
			await apiRequest(`/api/admin/users/${userId}`, {
				method: 'PATCH',
				body: { tier },
			});
			showNotification('Đã đổi cấp bậc thành viên', 'Cập nhật thành công.', 'success');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi đổi cấp bậc', err.message, 'danger');
		}
	};

	const handleChangeRole = async (userId: number, role: 'user' | 'support' | 'admin') => {
		try {
			await apiRequest(`/api/admin/users/${userId}`, {
				method: 'PATCH',
				body: { role },
			});
			showNotification(
				'Đã cập nhật phân quyền',
				`Vai trò mới: ${role.toUpperCase()}`,
				'success',
			);
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi đổi vai trò', err.message, 'danger');
		}
	};

	const handleToggleLockUser = async (u: ISmmUser) => {
		try {
			await apiRequest(`/api/admin/users/${u.id}`, {
				method: 'PATCH',
				body: { is_active: !u.is_active },
			});
			showNotification(
				u.is_active ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản',
				`@${u.username}`,
				u.is_active ? 'warning' : 'success',
			);
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi cập nhật tài khoản', err.message, 'danger');
		}
	};

	const openUser360 = (
		u: ISmmUser,
		initialTab: 'actions' | 'orders' | 'deposits' | 'ledger' | 'tickets' = 'actions',
	) => {
		setProfileModalTab(initialTab);
		setProfileModalUserId(u.id);
	};

	const handleAdminResetPassword = async (u: ISmmUser) => {
		const newPass = window.prompt(
			`Nhập mật khẩu mới cho tài khoản @${u.username} (tối thiểu 6 ký tự):`,
		);
		if (!newPass) return;
		if (newPass.trim().length < 6) {
			showNotification(
				'Mật khẩu quá ngắn',
				'Mật khẩu mới phải có ít nhất 6 ký tự.',
				'warning',
			);
			return;
		}
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/users/${u.id}/reset-password`,
				{
					method: 'POST',
					body: { new_password: newPass.trim() },
				},
			);
			showNotification('Đặt lại mật khẩu', res.message, 'success');
		} catch (err: any) {
			showNotification('Lỗi đặt lại mật khẩu', err.message, 'danger');
		}
	};

	const handleDepositAction = async (depId: number, action: 'approve' | 'reject') => {
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/deposits/${depId}/${action}`,
				{ method: 'POST', body: {} },
			);
			showNotification(
				'Xử lý phiếu nạp',
				res.message,
				action === 'approve' ? 'success' : 'warning',
			);
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi xử lý nạp', err.message, 'danger');
		}
	};

	const resetAnnForm = () => {
		setEditingAnnId(null);
		setAnnTitle('');
		setAnnContent('');
		setAnnLevel('primary');
		setAnnCategory('promo');
		setAnnBadgeText('KHUYẾN MÃI HOT');
		setAnnPromoCode('');
		setAnnCtaLabel('');
		setAnnCtaUrl('');
		setAnnExpiresAt('');
		setAnnIsPinned(true);
		setAnnShowPopup(true);
		setAnnShowOnHome(true);
	};

	const startEditAnnouncement = (a: IAnnouncement) => {
		setEditingAnnId(a.id);
		setAnnTitle(a.title || '');
		setAnnContent(a.content || '');
		setAnnLevel(a.level || 'primary');
		setAnnCategory(a.category || 'promo');
		setAnnBadgeText(a.badge_text || '');
		setAnnPromoCode(a.promo_code || '');
		setAnnCtaLabel(a.cta_label || '');
		setAnnCtaUrl(a.cta_url || '');
		setAnnExpiresAt(a.expires_at ? a.expires_at.replace(' ', 'T').slice(0, 16) : '');
		setAnnIsPinned(Boolean(a.is_pinned));
		setAnnShowPopup(Number(a.show_popup ?? 1) === 1);
		setAnnShowOnHome(Number(a.show_on_home ?? 1) === 1);
	};

	const handleSaveAnnouncement = async (e: React.FormEvent) => {
		e.preventDefault();
		setSavingAnn(true);
		try {
			const payload = {
				title: annTitle,
				content: annContent,
				level: annLevel,
				category: annCategory,
				badge_text: annBadgeText,
				promo_code: annPromoCode.trim().toUpperCase(),
				cta_label: annCtaLabel,
				cta_url: annCtaUrl,
				expires_at: annExpiresAt ? annExpiresAt.replace('T', ' ') : '',
				is_pinned: annIsPinned ? 1 : 0,
				show_popup: annShowPopup ? 1 : 0,
				show_on_home: annShowOnHome ? 1 : 0,
				is_active: 1,
			};
			if (editingAnnId) {
				await apiRequest(`/api/admin/announcements/${editingAnnId}`, {
					method: 'PUT',
					body: payload,
				});
				showNotification(
					'Đã cập nhật thông báo',
					'Mọi thay đổi đã áp dụng ngay lên Trang chủ & Popup khách hàng.',
					'success',
				);
			} else {
				await apiRequest('/api/admin/announcements', {
					method: 'POST',
					body: payload,
				});
				showNotification(
					'Đã đăng thông báo khuyến mãi',
					annShowPopup
						? 'Đã hiển thị trên Trang chủ và tự bật Popup khi khách đăng nhập!'
						: 'Thông báo đã hiển thị trên Trang chủ khách hàng.',
					'success',
				);
			}
			resetAnnForm();
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi lưu thông báo', err.message, 'danger');
		} finally {
			setSavingAnn(false);
		}
	};

	const handleToggleAnnouncementFlag = async (
		a: IAnnouncement,
		field: 'show_popup' | 'show_on_home' | 'is_active',
	) => {
		try {
			const current = Number(a[field] ?? 1) === 1;
			await apiRequest(`/api/admin/announcements/${a.id}`, {
				method: 'PUT',
				body: { [field]: current ? 0 : 1 },
			});
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi cập nhật trạng thái', err.message, 'danger');
		}
	};

	const handleBroadcastToChannel = async (payload: {
		title: string;
		content: string;
		badge?: string;
		promo_code?: string;
	}) => {
		try {
			const res = await apiRequest<{ message: string }>(
				'/api/admin/integrations/broadcast-promo',
				{ method: 'POST', body: payload },
			);
			showNotification('Đã đăng lên Kênh Telegram khách', res.message, 'success');
		} catch (err: any) {
			showNotification('Chưa bắn được lên Kênh Telegram', err.message, 'warning');
		}
	};

	const handleDeleteAnnouncement = async (id: number) => {
		try {
			await apiRequest(`/api/admin/announcements/${id}`, { method: 'DELETE' });
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi xóa thông báo', err.message, 'danger');
		}
	};

	const handleCreateVoucher = async (e: React.FormEvent) => {
		e.preventDefault();
		setSavingVoucher(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/vouchers', {
				method: 'POST',
				body: {
					code: vCode.trim().toUpperCase(),
					type: vType,
					value: vValue,
					min_order: vType === 'wallet_gift' ? 0 : vMinOrder,
					max_discount: vType === 'order_percent' ? vMaxDiscount : 0,
					max_uses: vMaxUses,
					expires_at: vExpiresAt.trim(),
					note: vNote.trim(),
				},
			});
			showNotification('Tạo mã khuyến mãi thành công', res.message, 'success');
			setVCode('');
			setVNote('');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi tạo mã', err.message, 'danger');
		} finally {
			setSavingVoucher(false);
		}
	};

	const handleToggleVoucher = async (v: IVoucher) => {
		try {
			await apiRequest(`/api/admin/vouchers/${v.id}`, {
				method: 'PATCH',
				body: { is_active: !v.is_active },
			});
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi cập nhật mã', err.message, 'danger');
		}
	};

	const handleDeleteVoucher = async (id: number) => {
		try {
			await apiRequest(`/api/admin/vouchers/${id}`, { method: 'DELETE' });
			showNotification('Đã xóa mã khuyến mãi', 'Mã đã được gỡ khỏi hệ thống.', 'info');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi xóa mã', err.message, 'danger');
		}
	};

	const handleUpdateChildPanel = async (
		id: number,
		status: 'active' | 'suspended' | 'rejected',
	) => {
		try {
			const res = await apiRequest<{ message: string }>(`/api/admin/child-panels/${id}`, {
				method: 'PATCH',
				body: { status },
			});
			showNotification(
				'Cập nhật Web Con',
				res.message,
				status === 'rejected' ? 'warning' : 'success',
			);
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi cập nhật Web Con', err.message, 'danger');
		}
	};

	const pendingCount = deposits.filter((d) => d.status === 'pending').length;

	return (
		<PageWrapper requireAdmin title='Quản lý Thành viên, Nạp tiền & Thông báo'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='People' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Thành viên, Duyệt nạp VietQR & Thông báo</div>
						<div className='small text-muted'>
							Cộng/trừ tiền, nâng cấp đại lý, duyệt giao dịch chuyển khoản và đăng tin
							mới
						</div>
					</div>
				</SubHeaderLeft>
			</SubHeader>

			<Page>
				<div className='mb-4'>
					<div className='s88-hub-bar'>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'users' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('users')}>
							<Icon icon='People' size='sm' />
							<span>
								Thành viên (
								{formatNumber(usersSummary?.total_users ?? users.length)})
							</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'deposits' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('deposits')}>
							<Icon icon='QrCode2' size='sm' />
							<span>
								Duyệt nạp VietQR {pendingCount > 0 ? `(${pendingCount} chờ)` : ''}
							</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${
								activeTab === 'announcements' ? 'is-active' : ''
							}`}
							onClick={() => setActiveTab('announcements')}>
							<Icon icon='Campaign' size='sm' />
							<span>Thông báo ({announcements.length})</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'vouchers' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('vouchers')}>
							<Icon icon='LocalOffer' size='sm' />
							<span>Voucher ({vouchers.length})</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${
								activeTab === 'leaderboard' ? 'is-active' : ''
							}`}
							onClick={() => setActiveTab('leaderboard')}>
							<Icon icon='EmojiEvents' size='sm' />
							<span>Đua Top Tháng</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${
								activeTab === 'affiliate_rewards' ? 'is-active' : ''
							}`}
							onClick={() => setActiveTab('affiliate_rewards')}>
							<Icon icon='CardGiftcard' size='sm' />
							<span>Rút HH &amp; Quà Đối tác</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${
								activeTab === 'childpanels' ? 'is-active' : ''
							}`}
							onClick={() => setActiveTab('childpanels')}>
							<Icon icon='Public' size='sm' />
							<span>Web Con Đại lý ({childPanels.length})</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'audit' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('audit')}>
							<Icon icon='Security' size='sm' />
							<span>
								Nhật ký Bảo mật &amp; Tiền ({formatNumber(auditPagination.total)})
							</span>
						</button>
					</div>
				</div>

				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' />
					</div>
				) : (
					<>
						{activeTab === 'users' && (
							<div className='row g-4'>
								{/* User KPI Overview + DB Engine Security Strip */}
								{usersSummary && (
									<div className='col-12'>
										<div className='row g-3'>
											<div className='col-sm-6 col-xl-3'>
												<div className='p-3 rounded-3 bg-white border shadow-sm h-100'>
													<div className='small text-muted'>
														Tổng thành viên đăng ký
													</div>
													<div className='fs-3 fw-bold text-primary'>
														{formatNumber(usersSummary.total_users)}
													</div>
													<div className='small text-success'>
														+{usersSummary.new_today} hôm nay • +
														{usersSummary.new_7d} trong 7 ngày
													</div>
												</div>
											</div>
											<div className='col-sm-6 col-xl-3'>
												<div className='p-3 rounded-3 bg-white border shadow-sm h-100'>
													<div className='small text-muted'>
														Trạng thái tài khoản
													</div>
													<div className='fs-3 fw-bold text-success'>
														{formatNumber(usersSummary.active_users)}
													</div>
													<div className='small text-muted'>
														Hoạt động •{' '}
														<span className='text-danger fw-semibold'>
															{usersSummary.locked_users} bị khóa
														</span>
													</div>
												</div>
											</div>
											<div className='col-sm-6 col-xl-3'>
												<div className='p-3 rounded-3 bg-white border shadow-sm h-100'>
													<div className='small text-muted'>
														Tổng số dư ví khách đang giữ
													</div>
													<div className='fs-3 fw-bold text-warning'>
														{formatVnd(
															usersSummary.total_wallet_balance,
														)}
													</div>
													<div className='small text-muted'>
														Công nợ ví toàn hệ thống
													</div>
												</div>
											</div>
											<div className='col-sm-6 col-xl-3'>
												<div className='p-3 rounded-3 bg-white border shadow-sm h-100'>
													<div className='small text-muted'>
														Tổng nạp / Tổng chi tiêu
													</div>
													<div className='fs-5 fw-bold text-success'>
														{formatVnd(usersSummary.total_deposited)}
													</div>
													<div className='small text-muted'>
														Đã tiêu:{' '}
														<strong>
															{formatVnd(usersSummary.total_spent)}
														</strong>
													</div>
												</div>
											</div>
										</div>
										{sysHealth && (
											<div className='mt-2 px-3 py-2 rounded-3 bg-l10-success border border-success border-opacity-25 small d-flex flex-wrap justify-content-between align-items-center gap-2'>
												<span className='fw-semibold text-success d-flex align-items-center gap-1'>
													<Icon icon='VerifiedUser' size='sm' />
													Hạ tầng dữ liệu &amp; Bảo mật:{' '}
													<code>
														{sysHealth.db.engine} (
														{sysHealth.db.journal_mode.toUpperCase()})
													</code>
													{' • '}
													Mã hóa khóa:{' '}
													<strong>
														{sysHealth.db.encryption_at_rest}
													</strong>
												</span>
												<span className='text-muted'>
													{sysHealth.db.custom_indexes} chỉ mục tăng tốc •
													DB{' '}
													{(
														sysHealth.db.file_size_bytes /
														1024 /
														1024
													).toFixed(2)}{' '}
													MB • RAM {sysHealth.runtime.rss_mb} MB
												</span>
											</div>
										)}
									</div>
								)}

								<div className='col-12'>
									<Card className='border-0 shadow-sm mb-0'>
										<CardHeader borderSize={1}>
											<CardLabel
												icon='AccountBalanceWallet'
												iconColor='success'>
												<CardTitle>
													Cộng / Trừ số dư nhanh cho thành viên
												</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<div className='row g-3 align-items-end'>
												<div className='col-md-3'>
													<label
														htmlFor='adj-user'
														className='form-label small fw-bold'>
														Chọn tài khoản
													</label>
													<select
														id='adj-user'
														className='form-select'
														value={adjustUserId}
														onChange={(e) =>
															setAdjustUserId(Number(e.target.value))
														}>
														{users.map((u) => (
															<option key={u.id} value={u.id}>
																@{u.username} (
																{formatVnd(u.balance)})
															</option>
														))}
													</select>
												</div>
												<div className='col-md-2'>
													<label
														htmlFor='adj-amt'
														className='form-label small fw-bold'>
														Số tiền (VNĐ)
													</label>
													<Input
														id='adj-amt'
														type='number'
														step={10000}
														value={adjustAmount}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															setAdjustAmount(Number(e.target.value))
														}
													/>
												</div>
												<div className='col-md-4'>
													<label
														htmlFor='adj-reason'
														className='form-label small fw-bold'>
														Lý do ghi sổ cái
													</label>
													<Input
														id='adj-reason'
														value={adjustReason}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setAdjustReason(e.target.value)}
													/>
												</div>
												<div className='col-md-3 d-flex gap-2'>
													<Button
														color='success'
														icon='Add'
														className='flex-grow-1'
														onClick={() => handleAdjustBalance(1)}>
														Cộng tiền
													</Button>
													<Button
														color='danger'
														isLight
														className='flex-grow-1'
														onClick={() => handleAdjustBalance(-1)}>
														Trừ tiền
													</Button>
												</div>
											</div>
										</CardBody>
									</Card>
								</div>

								<div className='col-12'>
									<Card className='border-0 shadow-sm'>
										<CardHeader borderSize={1}>
											<CardLabel icon='People' iconColor='primary'>
												<CardTitle>
													Danh sách thành viên (
													{formatNumber(usersPagination.total)} tài khoản)
												</CardTitle>
											</CardLabel>
											<div className='d-flex flex-wrap gap-2 align-items-center'>
												<Input
													placeholder='Tìm ID, username, email, SĐT...'
													value={userSearch}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => {
														setUserSearch(e.target.value);
														setUserPage(1);
													}}
													style={{ maxWidth: 220 }}
												/>
												<select
													aria-label='Lọc cấp bậc'
													className='form-select form-select-sm'
													style={{ width: 135 }}
													value={userTierFilter}
													onChange={(e) => {
														setUserTierFilter(e.target.value);
														setUserPage(1);
													}}>
													<option value='all'>Mọi cấp bậc</option>
													<option value='member'>Thành viên</option>
													<option value='ctv'>Cộng tác viên</option>
													<option value='agency'>Đại lý</option>
													<option value='npp'>Nhà phân phối</option>
												</select>
												<select
													aria-label='Lọc trạng thái'
													className='form-select form-select-sm'
													style={{ width: 125 }}
													value={userStatusFilter}
													onChange={(e) => {
														setUserStatusFilter(e.target.value);
														setUserPage(1);
													}}>
													<option value='all'>Mọi trạng thái</option>
													<option value='active'>Hoạt động</option>
													<option value='locked'>Đã khóa</option>
													<option value='admin'>Admin</option>
												</select>
												<select
													aria-label='Sắp xếp thành viên'
													className='form-select form-select-sm'
													style={{ width: 145 }}
													value={userSort}
													onChange={(e) => {
														setUserSort(e.target.value);
														setUserPage(1);
													}}>
													<option value='id_desc'>Mới đăng ký</option>
													<option value='balance_desc'>
														Số dư cao nhất
													</option>
													<option value='deposited_desc'>
														Nạp nhiều nhất
													</option>
													<option value='spent_desc'>
														Chi tiêu nhiều nhất
													</option>
												</select>
												<Button
													size='sm'
													color='success'
													isLight
													icon='Download'
													onClick={() =>
														downloadAdminCsv('users').catch((err) =>
															showNotification(
																'Lỗi xuất CSV',
																err.message,
																'danger',
															),
														)
													}>
													Xuất Excel
												</Button>
											</div>
										</CardHeader>
										<CardBody>
											<div className='table-responsive'>
												<table className='table table-modern table-hover align-middle mb-0'>
													<thead>
														<tr>
															<th>ID</th>
															<th>Thông tin tài khoản</th>
															<th>Số dư</th>
															<th>Nạp / Tiêu / Đơn</th>
															<th>Cấp bậc</th>
															<th>Trạng thái</th>
															<th className='text-end'>Thao tác</th>
														</tr>
													</thead>
													<tbody>
														{users.length === 0 ? (
															<tr>
																<td
																	colSpan={7}
																	className='text-center py-4 text-muted small'>
																	Không tìm thấy thành viên nào
																	khớp bộ lọc.
																</td>
															</tr>
														) : (
															users.map((u) => (
																<tr key={u.id}>
																	<td>#{u.id}</td>
																	<td>
																		<div className='fw-bold'>
																			@{u.username}{' '}
																			{u.role === 'admin' && (
																				<span className='badge bg-l10-warning text-warning ms-1'>
																					Admin
																				</span>
																			)}
																			{u.role ===
																				'support' && (
																				<span className='badge bg-l10-info text-info ms-1'>
																					CSKH Support
																				</span>
																			)}
																			{u.totp_enabled && (
																				<span className='badge bg-l10-success text-success ms-1'>
																					2FA
																				</span>
																			)}
																		</div>
																		<div className='small text-muted'>
																			{u.full_name} •{' '}
																			{u.email}
																			{u.phone
																				? ` • ${u.phone}`
																				: ''}
																		</div>
																		<div className='small text-muted'>
																			Tạo:{' '}
																			{formatDateTime(
																				u.created_at,
																			)}
																			{u.last_login_at
																				? ` • Online cuối: ${formatDateTime(
																						u.last_login_at,
																				  )}`
																				: ''}
																		</div>
																	</td>
																	<td className='fw-bold text-primary'>
																		{formatVnd(u.balance)}
																	</td>
																	<td className='small'>
																		<div className='text-success'>
																			Nạp:{' '}
																			{formatVnd(
																				u.total_deposited,
																			)}
																		</div>
																		<div className='text-muted'>
																			Tiêu:{' '}
																			{formatVnd(
																				u.total_spent,
																			)}{' '}
																			•{' '}
																			<strong>
																				{formatNumber(
																					u.order_count ||
																						0,
																				)}
																			</strong>{' '}
																			đơn
																		</div>
																	</td>
																	<td>
																		<div className='d-flex align-items-center gap-1'>
																			<select
																				aria-label={`Cấp bậc của ${u.username}`}
																				className='form-select form-select-sm'
																				style={{ width: 135 }}
																				value={u.tier}
																				onChange={(e) =>
																					handleChangeTier(
																						u.id,
																						e.target
																							.value,
																					)
																				}>
																				<option value='member'>
																					Thành viên (0%)
																				</option>
																				<option value='ctv'>
																					Cộng tác viên (-3%)
																				</option>
																				<option value='agency'>
																					Đại lý (-6%)
																				</option>
																				<option value='npp'>
																					Nhà phân phối (-10%)
																				</option>
																			</select>
																			<button
																				type='button'
																				title={
																					u.tier_locked
																						? 'Đang khóa giữ hạng vĩnh viễn (bấm để mở)'
																						: 'Khóa giữ hạng vĩnh viễn (không bị hạ 6 tháng)'
																				}
																				className={`btn btn-sm ${
																					u.tier_locked
																						? 'btn-success'
																						: 'btn-light border'
																				}`}
																				style={{
																					padding:
																						'0.22rem 0.42rem',
																				}}
																				onClick={async () => {
																					try {
																						await apiRequest(
																							`/api/admin/users/${u.id}`,
																							{
																								method: 'PATCH',
																								body: {
																									tier_locked:
																										!u.tier_locked,
																								},
																							},
																						);
																						showNotification(
																							u.tier_locked
																								? 'Đã mở khóa giữ hạng'
																								: 'Đã khóa giữ hạng vĩnh viễn',
																							`@${u.username}`,
																							'success',
																						);
																						await loadAll();
																					} catch (err: any) {
																						showNotification(
																							'Lỗi cập nhật',
																							err.message,
																							'danger',
																						);
																					}
																				}}>
																				<Icon
																					icon={
																						u.tier_locked
																							? 'Lock'
																							: 'LockOpen'
																					}
																					size='sm'
																				/>
																			</button>
																		</div>
																		<select
																			aria-label={`Vai trò của ${u.username}`}
																			className='form-select form-select-sm mt-1'
																			style={{ width: 145 }}
																			value={u.role}
																			onChange={(e) =>
																				handleChangeRole(
																					u.id,
																					e.target
																						.value as
																						| 'user'
																						| 'support'
																						| 'admin',
																				)
																			}>
																			<option value='user'>
																				Khách hàng
																			</option>
																			<option value='support'>
																				Nhân viên CSKH
																			</option>
																			<option value='admin'>
																				Quản trị Admin
																			</option>
																		</select>
																	</td>
																	<td>
																		<span
																			className={`badge ${
																				u.is_active
																					? 'bg-l10-success text-success'
																					: 'bg-l10-danger text-danger'
																			}`}>
																			{u.is_active
																				? 'Hoạt động'
																				: 'Đã khóa'}
																		</span>
																	</td>
																	<td className='text-end'>
																		<div className='d-flex justify-content-end gap-1 flex-wrap'>
																			<Button
																				size='sm'
																				color='primary'
																				isLight
																				icon='PersonSearch'
																				onClick={() =>
																					openUser360(
																						u,
																						'orders',
																					)
																				}>
																				Hồ sơ 360°
																			</Button>
																			<Button
																				size='sm'
																				color='success'
																				isLight
																				icon='CardGiftcard'
																				onClick={() =>
																					openUser360(
																						u,
																						'actions',
																					)
																				}>
																				+Tiền / Mã
																			</Button>
																			<Button
																				size='sm'
																				color='light'
																				className='border'
																				icon='VpnKey'
																				onClick={() =>
																					handleAdminResetPassword(
																						u,
																					)
																				}>
																				Đổi MK
																			</Button>
																			{u.role !== 'admin' && (
																				<Button
																					size='sm'
																					color={
																						u.is_active
																							? 'danger'
																							: 'success'
																					}
																					isLight
																					onClick={() =>
																						handleToggleLockUser(
																							u,
																						)
																					}>
																					{u.is_active
																						? 'Khóa'
																						: 'Mở'}
																				</Button>
																			)}
																		</div>
																	</td>
																</tr>
															))
														)}
													</tbody>
												</table>
											</div>
											{usersPagination.total_pages > 1 && (
												<div className='d-flex justify-content-between align-items-center mt-3 pt-2 border-top small'>
													<span className='text-muted'>
														Trang{' '}
														<strong>{usersPagination.page}</strong> /{' '}
														{usersPagination.total_pages} (Tổng{' '}
														{formatNumber(usersPagination.total)} thành
														viên)
													</span>
													<div className='d-flex gap-2'>
														<Button
															size='sm'
															color='light'
															isDisable={userPage <= 1}
															onClick={() =>
																setUserPage((p) =>
																	Math.max(1, p - 1),
																)
															}>
															← Trang trước
														</Button>
														<Button
															size='sm'
															color='light'
															isDisable={
																userPage >=
																usersPagination.total_pages
															}
															onClick={() =>
																setUserPage((p) => p + 1)
															}>
															Trang sau →
														</Button>
													</div>
												</div>
											)}
										</CardBody>
									</Card>
								</div>
							</div>
						)}

						{activeTab === 'deposits' && (
							<Card className='border-0 shadow-sm'>
								<CardHeader borderSize={1}>
									<CardLabel icon='QrCode2' iconColor='success'>
										<CardTitle>Danh sách phiếu nạp VietQR</CardTitle>
									</CardLabel>
									<Button
										size='sm'
										color='success'
										isLight
										icon='Download'
										onClick={() =>
											downloadAdminCsv('deposits').catch((err) =>
												showNotification(
													'Lỗi xuất CSV',
													err.message,
													'danger',
												),
											)
										}>
										Xuất Excel (.csv)
									</Button>
								</CardHeader>
								<CardBody>
									<div className='table-responsive'>
										<table className='table table-modern table-hover align-middle mb-0'>
											<thead>
												<tr>
													<th>#ID</th>
													<th>Khách hàng</th>
													<th>Số tiền</th>
													<th>Nội dung CK</th>
													<th>Trạng thái</th>
													<th>Thời gian</th>
													<th className='text-end'>Duyệt</th>
												</tr>
											</thead>
											<tbody>
												{deposits.map((d) => (
													<tr key={d.id}>
														<td className='fw-bold'>#{d.id}</td>
														<td>
															<div className='fw-semibold'>
																@{d.username}
															</div>
															<div className='small text-muted'>
																{d.note}
															</div>
														</td>
														<td className='fw-bold text-success'>
															+{formatVnd(d.amount)}
														</td>
														<td>
															<code>{d.transfer_code}</code>
														</td>
														<td>
															{d.status === 'pending' && (
																<span className='badge bg-l10-warning text-warning'>
																	Chờ duyệt
																</span>
															)}
															{d.status === 'approved' && (
																<span className='badge bg-l10-success text-success'>
																	Đã duyệt
																</span>
															)}
															{d.status === 'rejected' && (
																<span className='badge bg-l10-danger text-danger'>
																	Từ chối
																</span>
															)}
														</td>
														<td className='small text-muted'>
															{formatDateTime(d.created_at)}
														</td>
														<td className='text-end'>
															{d.status === 'pending' && (
																<div className='d-flex justify-content-end gap-1'>
																	<Button
																		size='sm'
																		color='success'
																		icon='Check'
																		onClick={() =>
																			handleDepositAction(
																				d.id,
																				'approve',
																			)
																		}>
																		Duyệt cộng tiền
																	</Button>
																	<Button
																		size='sm'
																		color='danger'
																		isLight
																		icon='Cancel'
																		onClick={() =>
																			handleDepositAction(
																				d.id,
																				'reject',
																			)
																		}>
																		Từ chối
																	</Button>
																</div>
															)}
														</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
								</CardBody>
							</Card>
						)}

						{activeTab === 'announcements' && (
							<div className='row g-4'>
								<div className='col-lg-5'>
									<Card className='border-0 shadow-sm'>
										<CardHeader borderSize={1}>
											<CardLabel icon='Campaign' iconColor='info'>
												<CardTitle>
													{editingAnnId
														? `Chỉnh sửa thông báo #${editingAnnId}`
														: 'Đăng Thông báo & Khuyến mãi mới'}
												</CardTitle>
											</CardLabel>
											{editingAnnId && (
												<Button
													size='sm'
													color='light'
													onClick={resetAnnForm}>
													Hủy sửa
												</Button>
											)}
										</CardHeader>
										<CardBody>
											<form
												onSubmit={handleSaveAnnouncement}
												className='row g-3'>
												<div className='col-12'>
													<label
														htmlFor='ann-title'
														className='form-label small fw-bold'>
														Tiêu đề thông báo / khuyến mãi
													</label>
													<Input
														id='ann-title'
														placeholder='VD: Giảm 20% dịch vụ TikTok & Tặng +10% nạp VietQR!'
														value={annTitle}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setAnnTitle(e.target.value)}
														required
													/>
												</div>
												<div className='col-sm-6'>
													<label
														htmlFor='ann-cat'
														className='form-label small fw-bold'>
														Loại thông báo
													</label>
													<select
														id='ann-cat'
														className='form-select'
														value={annCategory}
														onChange={(e) =>
															setAnnCategory(e.target.value)
														}>
														<option value='promo'>
															🎁 Khuyến mãi / Ưu đãi
														</option>
														<option value='service'>
															⚡ Dịch vụ mới / Giảm giá
														</option>
														<option value='system'>
															⚠️ Lưu ý / Bảo trì hệ thống
														</option>
														<option value='general'>
															📢 Thông báo chung
														</option>
													</select>
												</div>
												<div className='col-sm-6'>
													<label
														htmlFor='ann-level'
														className='form-label small fw-bold'>
														Màu sắc nổi bật
													</label>
													<select
														id='ann-level'
														className='form-select'
														value={annLevel}
														onChange={(e) =>
															setAnnLevel(e.target.value)
														}>
														<option value='primary'>
															Đỏ S88 / Nổi bật
														</option>
														<option value='success'>
															Xanh lá (Tin vui / Giảm giá)
														</option>
														<option value='info'>
															Xanh dương (Thông tin)
														</option>
														<option value='warning'>
															Vàng (Khuyến mãi / Lưu ý)
														</option>
														<option value='danger'>
															Đỏ cảnh báo (Bảo trì)
														</option>
													</select>
												</div>
												<div className='col-sm-6'>
													<label
														htmlFor='ann-badge'
														className='form-label small fw-bold'>
														Nhãn Badge (hiển thị góc trên)
													</label>
													<Input
														id='ann-badge'
														placeholder='VD: KHUYẾN MÃI HOT'
														value={annBadgeText}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setAnnBadgeText(e.target.value)}
													/>
												</div>
												<div className='col-sm-6'>
													<label
														htmlFor='ann-code'
														className='form-label small fw-bold'>
														Mã giảm giá đi kèm (nếu có)
													</label>
													<Input
														id='ann-code'
														placeholder='VD: S88GIFT20K'
														value={annPromoCode}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setAnnPromoCode(e.target.value)}
													/>
												</div>
												<div className='col-sm-6'>
													<label
														htmlFor='ann-cta-label'
														className='form-label small fw-bold'>
														Tên nút bấm hành động
													</label>
													<Input
														id='ann-cta-label'
														placeholder='VD: Nạp nhận ưu đãi →'
														value={annCtaLabel}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setAnnCtaLabel(e.target.value)}
													/>
												</div>
												<div className='col-sm-6'>
													<label
														htmlFor='ann-cta-url'
														className='form-label small fw-bold'>
														Đích đến khi bấm nút
													</label>
													<select
														id='ann-cta-url'
														className='form-select'
														value={annCtaUrl}
														onChange={(e) =>
															setAnnCtaUrl(e.target.value)
														}>
														<option value=''>
															-- Không gắn nút --
														</option>
														<option value='/new-order'>
															Trang Đặt đơn MXH (/new-order)
														</option>
														<option value='/deposit'>
															Trang Nạp tiền VietQR (/deposit)
														</option>
														<option value='/resources'>
															Kho Tài Nguyên &amp; Proxy (/resources)
														</option>
														<option value='/combos'>
															Combo 1 chạm &amp; 0đ (/combos)
														</option>
														<option value='/leaderboard'>
															Đua Top Chi Tiêu Tháng (/leaderboard)
														</option>
														<option value='/vip'>
															Gói VIP tháng (/vip)
														</option>
														<option value='/tickets'>
															Hỗ trợ &amp; Ticket (/tickets)
														</option>
													</select>
												</div>
												<div className='col-12'>
													<label
														htmlFor='ann-expires'
														className='form-label small fw-bold'>
														Tự động ẩn sau ngày giờ (bỏ trống = hiện
														mãi)
													</label>
													<Input
														id='ann-expires'
														type='datetime-local'
														value={annExpiresAt}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setAnnExpiresAt(e.target.value)}
													/>
												</div>
												<div className='col-12'>
													<label
														htmlFor='ann-content'
														className='form-label small fw-bold'>
														Nội dung chi tiết
													</label>
													<textarea
														id='ann-content'
														className='form-control'
														rows={4}
														placeholder='Nhập chi tiết ưu đãi, dịch vụ giảm giá, lưu ý cho khách hàng...'
														value={annContent}
														onChange={(e) =>
															setAnnContent(e.target.value)
														}
														required
													/>
												</div>
												<div className='col-12 d-flex flex-column gap-2 p-3 rounded-3 bg-light border'>
													<div className='form-check form-switch mb-0'>
														<input
															id='ann-popup'
															type='checkbox'
															className='form-check-input'
															checked={annShowPopup}
															onChange={(e) =>
																setAnnShowPopup(e.target.checked)
															}
														/>
														<label
															htmlFor='ann-popup'
															className='form-check-label small fw-bold'>
															Tự động bật Popup khi khách đăng nhập
															vào Trang chủ
														</label>
													</div>
													<div className='form-check form-switch mb-0'>
														<input
															id='ann-home'
															type='checkbox'
															className='form-check-input'
															checked={annShowOnHome}
															onChange={(e) =>
																setAnnShowOnHome(e.target.checked)
															}
														/>
														<label
															htmlFor='ann-home'
															className='form-check-label small fw-bold'>
															Hiển thị trên Màn hình Khuyến mãi Trang
															chủ
														</label>
													</div>
													<div className='form-check form-switch mb-0'>
														<input
															id='ann-pin'
															type='checkbox'
															className='form-check-input'
															checked={annIsPinned}
															onChange={(e) =>
																setAnnIsPinned(e.target.checked)
															}
														/>
														<label
															htmlFor='ann-pin'
															className='form-check-label small fw-semibold'>
															Ghim lên vị trí đầu tiên
														</label>
													</div>
												</div>
												<div className='col-12'>
													<Button
														type='submit'
														color='primary'
														icon={editingAnnId ? 'Save' : 'Send'}
														isDisable={savingAnn}
														className='w-100 fw-bold'>
														{savingAnn && (
															<Spinner isSmall inButton isGrow />
														)}
														{editingAnnId
															? 'Lưu cập nhật thông báo'
															: 'Đăng thông báo ngay'}
													</Button>
												</div>
											</form>
										</CardBody>
									</Card>
								</div>

								<div className='col-lg-7'>
									<Card className='border-0 shadow-sm'>
										<CardHeader borderSize={1}>
											<CardLabel icon='Notifications' iconColor='primary'>
												<CardTitle>
													Danh sách Thông báo &amp; Khuyến mãi (
													{announcements.length})
												</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody className='d-flex flex-column gap-3'>
											{announcements.length === 0 && (
												<div className='text-center py-4 text-muted small'>
													Chưa có thông báo nào. Tạo thông báo đầu tiên
													bên trái để hiện trên Trang chủ &amp; Popup đăng
													nhập!
												</div>
											)}
											{announcements.map((a) => {
												const isActive = Number(a.is_active ?? 1) === 1;
												const isPopup = Number(a.show_popup ?? 1) === 1;
												const isHome = Number(a.show_on_home ?? 1) === 1;
												return (
													<div
														key={a.id}
														className={`p-3 rounded-3 border ${
															isActive
																? `bg-l10-${a.level || 'info'}`
																: 'bg-light opacity-75'
														}`}>
														<div className='d-flex justify-content-between align-items-start gap-3'>
															<div className='min-w-0'>
																<div className='d-flex align-items-center gap-1 flex-wrap mb-1'>
																	{a.badge_text && (
																		<span className='badge bg-warning text-dark'>
																			{a.badge_text}
																		</span>
																	)}
																	{a.promo_code && (
																		<span className='badge bg-dark text-warning font-monospace'>
																			Mã: {a.promo_code}
																		</span>
																	)}
																	{!isActive && (
																		<span className='badge bg-secondary'>
																			Đang ẩn
																		</span>
																	)}
																</div>
																<div className='fw-bold'>
																	{a.title}
																</div>
																<div
																	className='small text-muted mt-1'
																	style={{
																		whiteSpace: 'pre-line',
																	}}>
																	{a.content}
																</div>
																<div className='small text-muted mt-1'>
																	{formatDateTime(
																		a.updated_at ||
																			a.created_at,
																	)}
																	{a.cta_url
																		? ` • Nút: "${
																				a.cta_label ||
																				'Xem ngay'
																		  }" → ${a.cta_url}`
																		: ''}
																	{a.expires_at
																		? ` • Hết hạn: ${formatDateTime(
																				a.expires_at,
																		  )}`
																		: ''}
																</div>
															</div>
															<div className='d-flex gap-1 flex-shrink-0 flex-wrap justify-content-end'>
																<Button
																	size='sm'
																	color='primary'
																	isLight
																	icon='Edit'
																	title='Chỉnh sửa'
																	onClick={() =>
																		startEditAnnouncement(a)
																	}
																/>
																<Button
																	size='sm'
																	color='info'
																	isLight
																	icon='Send'
																	title='Đăng thông báo này lên Kênh Telegram Khách hàng'
																	onClick={() =>
																		handleBroadcastToChannel({
																			badge:
																				a.badge_text ||
																				'THÔNG BÁO S88',
																			title: a.title,
																			content: a.content,
																			promo_code:
																				a.promo_code ||
																				undefined,
																		})
																	}>
																	Tele
																</Button>
																<Button
																	size='sm'
																	color='danger'
																	isLight
																	icon='Delete'
																	onClick={() =>
																		handleDeleteAnnouncement(
																			a.id,
																		)
																	}
																/>
															</div>
														</div>
														<div className='d-flex flex-wrap gap-2 mt-2 pt-2 border-top'>
															<Button
																size='sm'
																color={
																	isPopup
																		? 'warning'
																		: 'secondary'
																}
																isLight
																icon={
																	isPopup
																		? 'NotificationsActive'
																		: 'NotificationsOff'
																}
																onClick={() =>
																	handleToggleAnnouncementFlag(
																		a,
																		'show_popup',
																	)
																}>
																Popup đăng nhập:{' '}
																{isPopup ? 'BẬT' : 'TẮT'}
															</Button>
															<Button
																size='sm'
																color={
																	isHome ? 'info' : 'secondary'
																}
																isLight
																icon='Home'
																onClick={() =>
																	handleToggleAnnouncementFlag(
																		a,
																		'show_on_home',
																	)
																}>
																Trang chủ: {isHome ? 'BẬT' : 'TẮT'}
															</Button>
															<Button
																size='sm'
																color={
																	isActive
																		? 'success'
																		: 'secondary'
																}
																isLight
																icon={
																	isActive
																		? 'Visibility'
																		: 'VisibilityOff'
																}
																onClick={() =>
																	handleToggleAnnouncementFlag(
																		a,
																		'is_active',
																	)
																}>
																{isActive ? 'Đang hiện' : 'Đang ẩn'}
															</Button>
														</div>
													</div>
												);
											})}
										</CardBody>
									</Card>
								</div>
							</div>
						)}

						{activeTab === 'vouchers' && (
							<div className='row g-4'>
								<div className='col-lg-4'>
									<Card className='border-0 shadow-sm'>
										<CardHeader borderSize={1}>
											<CardLabel icon='LocalOffer' iconColor='warning'>
												<CardTitle>Tạo Voucher / Giftcode mới</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<form
												onSubmit={handleCreateVoucher}
												className='row g-3'>
												<div className='col-12'>
													<label
														htmlFor='v-code'
														className='form-label small fw-bold'>
														Mã khuyến mãi (viết liền không dấu)
													</label>
													<Input
														id='v-code'
														placeholder='VD: S88SALE15 hoặc GIFT50K'
														value={vCode}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setVCode(e.target.value.toUpperCase())}
														required
													/>
												</div>
												<div className='col-12'>
													<label
														htmlFor='v-type'
														className='form-label small fw-bold'>
														Loại ưu đãi
													</label>
													<select
														id='v-type'
														className='form-select'
														value={vType}
														onChange={(e) => {
															const next = e.target.value as
																| 'order_percent'
																| 'order_fixed'
																| 'wallet_gift';
															setVType(next);
															setVValue(
																next === 'order_percent'
																	? 10
																	: 20000,
															);
														}}>
														<option value='order_percent'>
															Giảm % giá trị đơn hàng
														</option>
														<option value='order_fixed'>
															Giảm thẳng tiền VNĐ trên đơn hàng
														</option>
														<option value='wallet_gift'>
															Giftcode cộng thẳng tiền vào ví khách
														</option>
													</select>
												</div>
												<div className='col-6'>
													<label
														htmlFor='v-val'
														className='form-label small fw-bold'>
														{vType === 'order_percent'
															? 'Phần trăm giảm (%)'
															: 'Số tiền (VNĐ)'}
													</label>
													<Input
														id='v-val'
														type='number'
														min={1}
														value={vValue}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setVValue(Number(e.target.value))}
														required
													/>
												</div>
												<div className='col-6'>
													<label
														htmlFor='v-maxuses'
														className='form-label small fw-bold'>
														Tổng lượt dùng tối đa
													</label>
													<Input
														id='v-maxuses'
														type='number'
														min={1}
														value={vMaxUses}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setVMaxUses(Number(e.target.value))}
														required
													/>
												</div>
												{vType !== 'wallet_gift' && (
													<div className='col-6'>
														<label
															htmlFor='v-min'
															className='form-label small fw-bold'>
															Đơn tối thiểu (đ)
														</label>
														<Input
															id='v-min'
															type='number'
															min={0}
															step={5000}
															value={vMinOrder}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setVMinOrder(Number(e.target.value))
															}
														/>
													</div>
												)}
												{vType === 'order_percent' && (
													<div className='col-6'>
														<label
															htmlFor='v-maxdisc'
															className='form-label small fw-bold'>
															Giảm tối đa (đ)
														</label>
														<Input
															id='v-maxdisc'
															type='number'
															min={0}
															step={10000}
															value={vMaxDiscount}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setVMaxDiscount(
																	Number(e.target.value),
																)
															}
														/>
													</div>
												)}
												<div className='col-12'>
													<label
														htmlFor='v-exp'
														className='form-label small fw-bold'>
														Hạn sử dụng (tùy chọn)
													</label>
													<Input
														id='v-exp'
														type='date'
														value={vExpiresAt}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setVExpiresAt(e.target.value)}
													/>
												</div>
												<div className='col-12'>
													<label
														htmlFor='v-note'
														className='form-label small fw-bold'>
														Mô tả ngắn
													</label>
													<Input
														id='v-note'
														placeholder='VD: Chào mừng khách mới tháng 12'
														value={vNote}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setVNote(e.target.value)}
													/>
												</div>
												<div className='col-12'>
													<Button
														type='submit'
														color='warning'
														icon='Add'
														className='w-100 fw-bold'
														isDisable={savingVoucher}>
														{savingVoucher && (
															<Spinner isSmall inButton isGrow />
														)}
														Tạo mã khuyến mãi
													</Button>
												</div>
											</form>
										</CardBody>
									</Card>
								</div>

								<div className='col-lg-8'>
									<Card className='border-0 shadow-sm'>
										<CardHeader borderSize={1}>
											<CardLabel icon='CardGiftcard' iconColor='primary'>
												<CardTitle>
													Danh sách Voucher & Giftcode ({vouchers.length})
												</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<div className='table-responsive'>
												<table className='table table-modern table-hover align-middle mb-0'>
													<thead>
														<tr>
															<th>Mã</th>
															<th>Loại & Giá trị</th>
															<th>Điều kiện</th>
															<th>Đã dùng</th>
															<th>Trạng thái</th>
															<th className='text-end'>Thao tác</th>
														</tr>
													</thead>
													<tbody>
														{vouchers.length === 0 ? (
															<tr>
																<td
																	colSpan={6}
																	className='text-center py-4 text-muted small'>
																	Chưa có mã khuyến mãi nào.
																</td>
															</tr>
														) : (
															vouchers.map((v) => (
																<tr key={v.id}>
																	<td>
																		<code className='fw-bold fs-6 text-primary'>
																			{v.code}
																		</code>
																		{v.assigned_username && (
																			<span className='badge bg-l10-warning text-warning ms-1'>
																				Riêng @
																				{
																					v.assigned_username
																				}
																			</span>
																		)}
																		{v.note && (
																			<div className='small text-muted'>
																				{v.note}
																			</div>
																		)}
																	</td>
																	<td>
																		{v.type ===
																			'wallet_gift' && (
																			<span className='badge bg-l10-success text-success me-1'>
																				Giftcode Ví
																			</span>
																		)}
																		{v.type ===
																			'order_percent' && (
																			<span className='badge bg-l10-primary text-primary me-1'>
																				Giảm % Đơn
																			</span>
																		)}
																		{v.type ===
																			'order_fixed' && (
																			<span className='badge bg-l10-info text-info me-1'>
																				Giảm tiền Đơn
																			</span>
																		)}
																		<div className='fw-bold mt-1'>
																			{v.type ===
																			'order_percent'
																				? `-${v.value}%`
																				: v.type ===
																				  'wallet_gift'
																				? `+${formatVnd(
																						v.value,
																				  )}`
																				: `-${formatVnd(
																						v.value,
																				  )}`}
																		</div>
																	</td>
																	<td className='small text-muted'>
																		{v.min_order > 0 && (
																			<div>
																				Đơn ≥{' '}
																				{formatVnd(
																					v.min_order,
																				)}
																			</div>
																		)}
																		{v.max_discount > 0 && (
																			<div>
																				Tối đa{' '}
																				{formatVnd(
																					v.max_discount,
																				)}
																			</div>
																		)}
																		{v.expires_at ? (
																			<div>
																				HSD: {v.expires_at}
																			</div>
																		) : (
																			<div>Không hết hạn</div>
																		)}
																	</td>
																	<td className='fw-semibold small'>
																		{formatNumber(v.used_count)}{' '}
																		/ {formatNumber(v.max_uses)}
																	</td>
																	<td>
																		<Button
																			size='sm'
																			color={
																				v.is_active
																					? 'success'
																					: 'danger'
																			}
																			isLight
																			onClick={() =>
																				handleToggleVoucher(
																					v,
																				)
																			}>
																			{v.is_active
																				? 'Đang bật'
																				: 'Đã tắt'}
																		</Button>
																	</td>
																	<td className='text-end'>
																		<div className='d-flex justify-content-end gap-1'>
																			<Button
																				size='sm'
																				color='info'
																				isLight
																				icon='Send'
																				title='Bắn mã ưu đãi này lên Kênh Telegram Khách hàng'
																				onClick={() => {
																					const desc =
																						v.type ===
																						'wallet_gift'
																							? `Tặng ngay +${formatVnd(
																									v.value,
																							  )} vào ví khi nhập mã Giftcode!`
																							: v.type ===
																							  'order_percent'
																							? `Giảm ngay ${
																									v.value
																							  }% giá trị đơn hàng${
																									v.max_discount >
																									0
																										? ` (tối đa ${formatVnd(
																												v.max_discount,
																										  )})`
																										: ''
																							  }!`
																							: `Giảm thẳng ${formatVnd(
																									v.value,
																							  )} khi đặt đơn dịch vụ!`;
																					handleBroadcastToChannel(
																						{
																							badge: 'MÃ GIẢM GIÁ S88',
																							title:
																								v.note ||
																								`Ưu đãi nóng: Tặng mã ${v.code}`,
																							content: `${desc}\nSố lượng giới hạn: ${formatNumber(
																								v.max_uses,
																							)} lượt${
																								v.expires_at
																									? ` • HSD: ${v.expires_at}`
																									: ''
																							}. Nhanh tay áp dụng ngay trên S88!`,
																							promo_code:
																								v.code,
																						},
																					);
																				}}>
																				Kênh Tele
																			</Button>
																			<Button
																				size='sm'
																				color='danger'
																				isLight
																				icon='Delete'
																				onClick={() =>
																					handleDeleteVoucher(
																						v.id,
																					)
																				}
																			/>
																		</div>
																	</td>
																</tr>
															))
														)}
													</tbody>
												</table>
											</div>
										</CardBody>
									</Card>
								</div>
							</div>
						)}

						{activeTab === 'childpanels' && (
							<Card className='border-0 shadow-sm'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Public' iconColor='primary'>
										<CardTitle>
											Yêu cầu thuê Web Con (Child Panel White-Label) (
											{childPanels.length})
										</CardTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='table-responsive'>
										<table className='table table-modern table-hover align-middle mb-0'>
											<thead>
												<tr>
													<th>#ID</th>
													<th>Đại lý</th>
													<th>Tên miền &amp; Thương hiệu</th>
													<th>Phí tháng</th>
													<th>Trạng thái</th>
													<th>Hạn dùng</th>
													<th className='text-end'>Duyệt</th>
												</tr>
											</thead>
											<tbody>
												{childPanels.length === 0 ? (
													<tr>
														<td
															colSpan={7}
															className='text-center py-4 text-muted small'>
															Chưa có đại lý nào gửi yêu cầu thuê Web
															Con.
														</td>
													</tr>
												) : (
													childPanels.map((p) => (
														<tr key={p.id}>
															<td className='fw-bold'>#{p.id}</td>
															<td className='fw-semibold'>
																@{p.username}
															</td>
															<td>
																<div className='fw-bold text-primary'>
																	{p.domain}
																</div>
																<div className='small text-muted'>
																	{p.brand_name} • Admin:{' '}
																	<code>{p.admin_username}</code>{' '}
																	({p.currency})
																</div>
															</td>
															<td className='fw-bold'>
																{formatVnd(p.monthly_price)}
															</td>
															<td>
																{p.status === 'pending' && (
																	<span className='badge bg-l10-warning text-warning'>
																		Chờ cài đặt
																	</span>
																)}
																{p.status === 'active' && (
																	<span className='badge bg-l10-success text-success'>
																		Đang hoạt động
																	</span>
																)}
																{p.status === 'suspended' && (
																	<span className='badge bg-l10-secondary text-secondary'>
																		Tạm ngưng
																	</span>
																)}
																{p.status === 'rejected' && (
																	<span className='badge bg-l10-danger text-danger'>
																		Từ chối
																	</span>
																)}
															</td>
															<td className='small text-muted'>
																{formatDateTime(p.expires_at)}
															</td>
															<td className='text-end'>
																<div className='d-flex justify-content-end gap-1 flex-wrap'>
																	{p.status !== 'active' && (
																		<Button
																			size='sm'
																			color='success'
																			onClick={() =>
																				handleUpdateChildPanel(
																					p.id,
																					'active',
																				)
																			}>
																			Kích hoạt
																		</Button>
																	)}
																	{p.status === 'active' && (
																		<Button
																			size='sm'
																			color='warning'
																			isLight
																			onClick={() =>
																				handleUpdateChildPanel(
																					p.id,
																					'suspended',
																				)
																			}>
																			Tạm ngưng
																		</Button>
																	)}
																	{p.status === 'pending' && (
																		<Button
																			size='sm'
																			color='danger'
																			isLight
																			onClick={() =>
																				handleUpdateChildPanel(
																					p.id,
																					'rejected',
																				)
																			}>
																			Từ chối &amp; Hoàn
																		</Button>
																	)}
																</div>
															</td>
														</tr>
													))
												)}
											</tbody>
										</table>
									</div>
								</CardBody>
							</Card>
						)}
						{activeTab === 'audit' && (
							<Card className='border-0 shadow-sm'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Security' iconColor='danger'>
										<CardTitle>
											Nhật ký Bảo mật &amp; Biến động Tiền (Bất biến)
										</CardTitle>
									</CardLabel>
									<div className='d-flex gap-2 align-items-center'>
										<select
											aria-label='Lọc loại nhật ký'
											className='form-select form-select-sm'
											style={{ width: 210 }}
											value={auditActionFilter}
											onChange={(e) => {
												setAuditActionFilter(e.target.value);
												setAuditPage(1);
											}}>
											<option value='all'>Mọi sự kiện</option>
											<option value='balance_credit'>Cộng tiền tay</option>
											<option value='balance_debit'>Trừ tiền tay</option>
											<option value='grant_exclusive_voucher'>
												Tặng mã độc quyền
											</option>
											<option value='deposit_approve'>Duyệt nạp tiền</option>
											<option value='deposit_reject'>Từ chối nạp tiền</option>
											<option value='resource_order_complete'>
												Giao đơn nâng cấp
											</option>
											<option value='resource_order_refund'>
												Hoàn tiền tài nguyên
											</option>
											<option value='export_csv'>Xuất báo cáo CSV</option>
											<option value='admin_reset_password'>
												Admin đổi mật khẩu
											</option>
											<option value='user_lock'>Khóa tài khoản</option>
											<option value='security_lockout'>
												Cảnh báo dò mật khẩu
											</option>
										</select>
										<Button
											size='sm'
											color='success'
											isLight
											icon='Download'
											onClick={() =>
												downloadAdminCsv('audit_logs').catch((err) =>
													showNotification(
														'Lỗi xuất CSV',
														err.message,
														'danger',
													),
												)
											}>
											Xuất CSV
										</Button>
									</div>
								</CardHeader>
								<CardBody>
									<div className='table-responsive'>
										<table className='table table-modern table-hover align-middle mb-0'>
											<thead>
												<tr>
													<th>#</th>
													<th>Người thực hiện</th>
													<th>Hành động</th>
													<th>Chi tiết</th>
													<th>IP</th>
													<th>Thời gian</th>
												</tr>
											</thead>
											<tbody>
												{auditLogs.length === 0 ? (
													<tr>
														<td
															colSpan={6}
															className='text-center py-4 text-muted small'>
															Chưa có sự kiện nào trong nhật ký.
														</td>
													</tr>
												) : (
													auditLogs.map((log) => (
														<tr key={log.id}>
															<td className='small'>#{log.id}</td>
															<td className='small fw-bold'>
																@{log.actor_username}
															</td>
															<td>
																<span
																	className={`badge ${
																		log.action ===
																		'security_lockout'
																			? 'bg-danger'
																			: log.action.includes(
																					'credit',
																			  ) ||
																			  log.action ===
																					'deposit_approve'
																			? 'bg-l10-success text-success'
																			: log.action ===
																			  'grant_exclusive_voucher'
																			? 'bg-l10-primary text-primary'
																			: 'bg-l10-warning text-warning'
																	}`}>
																	{log.action}
																</span>
															</td>
															<td className='small'>{log.summary}</td>
															<td className='small font-monospace text-muted'>
																{log.ip || '-'}
															</td>
															<td className='small text-muted'>
																{formatDateTime(log.created_at)}
															</td>
														</tr>
													))
												)}
											</tbody>
										</table>
									</div>
									{auditPagination.total_pages > 1 && (
										<div className='d-flex justify-content-between align-items-center mt-3 pt-2 border-top small'>
											<span className='text-muted'>
												Trang <strong>{auditPagination.page}</strong> /{' '}
												{auditPagination.total_pages}
											</span>
											<div className='d-flex gap-2'>
												<Button
													size='sm'
													color='light'
													isDisable={auditPage <= 1}
													onClick={() =>
														setAuditPage((p) => Math.max(1, p - 1))
													}>
													← Trước
												</Button>
												<Button
													size='sm'
													color='light'
													isDisable={
														auditPage >= auditPagination.total_pages
													}
													onClick={() => setAuditPage((p) => p + 1)}>
													Sau →
												</Button>
											</div>
										</div>
									)}
								</CardBody>
							</Card>
						)}

						{activeTab === 'leaderboard' && <AdminLeaderboardTab />}
						{activeTab === 'affiliate_rewards' && <AdminAffiliateRewardsTab />}
					</>
				)}
			</Page>

			{/* Customer 360° Inspector, Compensation & Exclusive Giftcode Modal */}
			<AdminUser360Modal
				userId={profileModalUserId}
				initialTab={profileModalTab}
				onClose={() => setProfileModalUserId(null)}
				onMutated={loadAll}
			/>
		</PageWrapper>
	);
};

export default AdminUsersPage;

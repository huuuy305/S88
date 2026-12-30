import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, { CardBody, CardHeader, CardLabel, CardTitle } from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Input from '../../components/bootstrap/forms/Input';
import Spinner from '../../components/bootstrap/Spinner';
import showNotification from '../../components/extras/showNotification';
import AuthContext from '../../contexts/authContext';
import { RANK_TOTEM_META, RankBannerBackdrop, RankTotemGlyph } from '../../components/s88/RankTotemArt';
import UserAvatar, {
	compressAvatarFile,
	getAvatarRankMeta,
	TAvatarRank,
} from '../../components/s88/UserAvatar';
import {
	apiRequest,
	copyTextToClipboard,
	formatDateTime,
	formatVnd,
	ISmmUser,
	ITierInfo,
	ITierRetentionStatus,
	TOKEN_STORAGE_KEY,
} from '../../services/api';

const FALLBACK_TIERS: ITierInfo[] = [
	{ key: 'member', label: 'Thành viên', discountPercent: 0, minDeposit: 0, color: 'secondary' },
	{ key: 'ctv', label: 'Cộng tác viên', discountPercent: 3, minDeposit: 1000000, color: 'info' },
	{ key: 'agency', label: 'Đại lý', discountPercent: 6, minDeposit: 5000000, color: 'primary' },
	{
		key: 'npp',
		label: 'Nhà phân phối',
		discountPercent: 10,
		minDeposit: 20000000,
		color: 'warning',
	},
];

interface I2FASetupData {
	secret: string;
	otpauth_url: string;
	qr_url: string;
}

const ProfilePage = () => {
	const { currentUser, setCurrentUser, refreshUser } = useContext(AuthContext);
	const navigate = useNavigate();
	const avatarInputRef = useRef<HTMLInputElement | null>(null);
	const [tiers, setTiers] = useState<ITierInfo[]>(FALLBACK_TIERS);
	const [tierRetention, setTierRetention] = useState<ITierRetentionStatus | null>(null);
	const [previewRank, setPreviewRank] = useState<TAvatarRank | null>(null);

	useEffect(() => {
		apiRequest<{ tiers: ITierInfo[] }>('/api/public/overview')
			.then((res) => {
				if (res.tiers && res.tiers.length > 0) setTiers(res.tiers);
			})
			.catch(() => {});
		apiRequest<{ tier_retention?: ITierRetentionStatus | null }>('/api/auth/me')
			.then((res) => {
				if (res.tier_retention) setTierRetention(res.tier_retention);
			})
			.catch(() => {});
	}, []);

	// Profile & Avatar state
	const [fullName, setFullName] = useState<string>(currentUser?.full_name || '');
	const [savingProfile, setSavingProfile] = useState<boolean>(false);
	const [uploadingAvatar, setUploadingAvatar] = useState<boolean>(false);
	const [togglingAlert, setTogglingAlert] = useState<boolean>(false);
	const [loggingOutAll, setLoggingOutAll] = useState<boolean>(false);

	useEffect(() => {
		if (currentUser) {
			setFullName(currentUser.full_name || '');
		}
	}, [currentUser]);

	// Password state
	const [currentPassword, setCurrentPassword] = useState<string>('');
	const [newPassword, setNewPassword] = useState<string>('');
	const [confirmPassword, setConfirmPassword] = useState<string>('');
	const [showCurPass, setShowCurPass] = useState<boolean>(false);
	const [showNewPass, setShowNewPass] = useState<boolean>(false);
	const [showConfirmPass, setShowConfirmPass] = useState<boolean>(false);
	const [savingPass, setSavingPass] = useState<boolean>(false);

	// Dual 2FA state (Email OTP + Google Authenticator TOTP)
	const [selected2faMode, setSelected2faMode] = useState<'email' | 'totp'>('email');
	const [email2faPassword, setEmail2faPassword] = useState<string>('');
	const [enablingEmail2fa, setEnablingEmail2fa] = useState<boolean>(false);
	const [setup2fa, setSetup2fa] = useState<I2FASetupData | null>(null);
	const [loading2faSetup, setLoading2faSetup] = useState<boolean>(false);
	const [enableCode, setEnableCode] = useState<string>('');
	const [enabling2fa, setEnabling2fa] = useState<boolean>(false);
	const [showDisable2faForm, setShowDisable2faForm] = useState<boolean>(false);
	const [disablePassword, setDisablePassword] = useState<string>('');
	const [disableCode, setDisableCode] = useState<string>('');
	const [disabling2fa, setDisabling2fa] = useState<boolean>(false);

	const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		e.target.value = '';
		if (!file) return;

		setUploadingAvatar(true);
		try {
			const dataUrl = await compressAvatarFile(file);
			const res = await apiRequest<{ user: ISmmUser }>('/api/auth/profile', {
				method: 'PUT',
				body: { avatar_url: dataUrl },
			});
			setCurrentUser(res.user);
			showNotification('Đã đổi ảnh đại diện', 'Ảnh mới đã được lưu.', 'success');
		} catch (err: any) {
			showNotification('Không thể tải ảnh', err.message, 'danger');
		} finally {
			setUploadingAvatar(false);
		}
	};

	const handleRemoveAvatar = async () => {
		setUploadingAvatar(true);
		try {
			const res = await apiRequest<{ user: ISmmUser }>('/api/auth/profile', {
				method: 'PUT',
				body: { avatar_url: '' },
			});
			setCurrentUser(res.user);
			showNotification('Đã gỡ ảnh đại diện', 'Chuyển về avatar chữ cái mặc định.', 'info');
		} catch (err: any) {
			showNotification('Lỗi gỡ ảnh', err.message, 'danger');
		} finally {
			setUploadingAvatar(false);
		}
	};

	const handleSaveProfile = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!fullName.trim()) {
			showNotification('Thiếu họ tên', 'Họ và tên không được để trống.', 'warning');
			return;
		}
		setSavingProfile(true);
		try {
			const res = await apiRequest<{ user: ISmmUser }>('/api/auth/profile', {
				method: 'PUT',
				body: { full_name: fullName.trim() },
			});
			setCurrentUser(res.user);
			showNotification('Đã lưu', 'Họ và tên đã được cập nhật.', 'success');
		} catch (err: any) {
			showNotification('Lỗi cập nhật', err.message, 'danger');
		} finally {
			setSavingProfile(false);
		}
	};

	const handleToggleLoginAlert = async () => {
		setTogglingAlert(true);
		try {
			const nextVal = !(currentUser?.login_alert_email ?? true);
			const res = await apiRequest<{ user: ISmmUser }>('/api/auth/profile', {
				method: 'PUT',
				body: { login_alert_email: nextVal },
			});
			setCurrentUser(res.user);
			showNotification(
				nextVal ? 'Đã bật cảnh báo đăng nhập lạ' : 'Đã tắt cảnh báo đăng nhập lạ',
				nextVal
					? 'Hệ thống sẽ gửi Email khi có thiết bị hoặc IP lạ đăng nhập.'
					: 'Bạn sẽ không nhận email cảnh báo đăng nhập mới.',
				nextVal ? 'success' : 'info',
			);
		} catch (err: any) {
			showNotification('Lỗi cập nhật', err.message, 'danger');
		} finally {
			setTogglingAlert(false);
		}
	};

	const handleLogoutAllDevices = async () => {
		setLoggingOutAll(true);
		try {
			const res = await apiRequest<{ token?: string; message?: string }>(
				'/api/auth/logout-all',
				{ method: 'POST' },
			);
			if (res.token) localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
			showNotification(
				'Đã đăng xuất thiết bị khác',
				res.message || 'Toàn bộ phiên cũ đã bị vô hiệu hóa.',
				'success',
			);
		} catch (err: any) {
			showNotification('Lỗi xử lý', err.message, 'danger');
		} finally {
			setLoggingOutAll(false);
		}
	};

	const handleChangePassword = async (e: React.FormEvent) => {
		e.preventDefault();
		if (newPassword.length < 6) {
			showNotification('Mật khẩu quá ngắn', 'Cần tối thiểu 6 ký tự.', 'warning');
			return;
		}
		if (newPassword !== confirmPassword) {
			showNotification('Không khớp', 'Mật khẩu xác nhận chưa trùng nhau.', 'warning');
			return;
		}
		setSavingPass(true);
		try {
			const res = await apiRequest<{ token?: string; message?: string }>(
				'/api/auth/password',
				{
					method: 'PUT',
					body: { current_password: currentPassword, new_password: newPassword },
				},
			);
			if (res.token) localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
			showNotification(
				'Đổi mật khẩu thành công',
				'Các thiết bị cũ đã tự đăng xuất.',
				'success',
			);
			setCurrentPassword('');
			setNewPassword('');
			setConfirmPassword('');
		} catch (err: any) {
			showNotification('Đổi mật khẩu thất bại', err.message, 'danger');
		} finally {
			setSavingPass(false);
		}
	};

	const handleStart2faSetup = async () => {
		setLoading2faSetup(true);
		try {
			const res = await apiRequest<I2FASetupData>('/api/auth/2fa/setup', { method: 'POST' });
			setSetup2fa(res);
			setEnableCode('');
		} catch (err: any) {
			showNotification('Lỗi tạo mã 2FA', err.message, 'danger');
		} finally {
			setLoading2faSetup(false);
		}
	};

	const handleEnable2fa = async (e: React.FormEvent) => {
		e.preventDefault();
		const cleanCode = enableCode.replace(/\s+/g, '');
		if (cleanCode.length !== 6) {
			showNotification('Thiếu mã', 'Nhập đủ 6 số từ Google Authenticator.', 'warning');
			return;
		}
		setEnabling2fa(true);
		try {
			const res = await apiRequest<{ ok: boolean; message: string }>('/api/auth/2fa/enable', {
				method: 'POST',
				body: { code: cleanCode },
			});
			setSetup2fa(null);
			setEnableCode('');
			await refreshUser();
			showNotification('Đã bật 2FA', res.message, 'success');
		} catch (err: any) {
			showNotification('Mã 2FA chưa đúng', err.message, 'danger');
		} finally {
			setEnabling2fa(false);
		}
	};

	const handleEnableEmail2fa = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!email2faPassword) {
			showNotification(
				'Thiếu mật khẩu',
				'Nhập mật khẩu hiện tại để bật 2FA Email.',
				'warning',
			);
			return;
		}
		setEnablingEmail2fa(true);
		try {
			const res = await apiRequest<{ user: ISmmUser; message: string }>(
				'/api/auth/2fa/email/enable',
				{
					method: 'POST',
					body: { password: email2faPassword },
				},
			);
			setEmail2faPassword('');
			if (res.user) setCurrentUser(res.user);
			else await refreshUser();
			showNotification('Đã bật 2FA qua Email', res.message, 'success');
		} catch (err: any) {
			showNotification('Không thể bật 2FA Email', err.message, 'danger');
		} finally {
			setEnablingEmail2fa(false);
		}
	};

	const handleDisable2fa = async (e: React.FormEvent) => {
		e.preventDefault();
		const cleanCode = disableCode.replace(/\s+/g, '');
		const activeMethod =
			currentUser?.twofa_method || (currentUser?.totp_enabled ? 'totp' : 'none');
		if (!disablePassword || (activeMethod === 'totp' && cleanCode.length !== 6)) {
			showNotification(
				'Thiếu thông tin',
				activeMethod === 'totp'
					? 'Nhập mật khẩu và mã 6 số Google Authenticator.'
					: 'Nhập mật khẩu hiện tại để tắt 2FA.',
				'warning',
			);
			return;
		}
		setDisabling2fa(true);
		try {
			const res = await apiRequest<{ user?: ISmmUser; message: string }>(
				'/api/auth/2fa/disable',
				{
					method: 'POST',
					body: {
						password: disablePassword,
						code: activeMethod === 'totp' ? cleanCode : undefined,
					},
				},
			);
			setShowDisable2faForm(false);
			setDisablePassword('');
			setDisableCode('');
			if (res.user) setCurrentUser(res.user);
			else await refreshUser();
			showNotification('Đã tắt 2FA', res.message, 'info');
		} catch (err: any) {
			showNotification('Không thể tắt 2FA', err.message, 'danger');
		} finally {
			setDisabling2fa(false);
		}
	};

	const isAdminAccount = currentUser?.role === 'admin';
	const sortedTiers = useMemo(
		() => [...tiers].sort((a, b) => a.minDeposit - b.minDeposit),
		[tiers],
	);
	const currentTierIdx = useMemo(() => {
		if (isAdminAccount) return Math.max(0, sortedTiers.length - 1);
		const curKey = String(currentUser?.tier || 'member').toLowerCase();
		const idx = sortedTiers.findIndex((t) => t.key === curKey);
		return idx >= 0 ? idx : 0;
	}, [sortedTiers, currentUser?.tier, isAdminAccount]);

	const tierProgress = useMemo(() => {
		if (isAdminAccount || currentTierIdx >= sortedTiers.length - 1) {
			return { nextTier: null, remaining: 0, percent: 100 };
		}
		const nextTier = sortedTiers[currentTierIdx + 1] || null;
		if (!nextTier) return { nextTier: null, remaining: 0, percent: 100 };

		const target = Math.max(1, Number(nextTier.minDeposit || 0));
		const totalDeposited = Math.max(0, Number(currentUser?.total_deposited || 0));
		const effectiveAmount =
			totalDeposited < target
				? totalDeposited
				: Math.min(target, Math.max(0, Number(tierRetention?.cycle_activity || 0)));

		const remaining = Math.max(0, target - effectiveAmount);
		const percent = Math.min(100, Math.max(0, Math.round((effectiveAmount / target) * 100)));
		return {
			nextTier,
			remaining,
			percent,
		};
	}, [
		sortedTiers,
		currentTierIdx,
		isAdminAccount,
		currentUser?.total_deposited,
		tierRetention?.cycle_activity,
	]);

	const hasCustomAvatar = Boolean((currentUser?.avatar_url || '').trim());
	const active2faMethod =
		currentUser?.twofa_method && currentUser.twofa_method !== 'none'
			? currentUser.twofa_method
			: currentUser?.totp_enabled
			? 'totp'
			: 'none';
	const is2faEnabled = active2faMethod !== 'none';
	const loginAlertOn = currentUser?.login_alert_email ?? true;
	const rankMeta = getAvatarRankMeta(currentUser);
	const activeBannerRank: TAvatarRank = previewRank || rankMeta.rank;
	const activeSymbol = RANK_TOTEM_META[activeBannerRank] || RANK_TOTEM_META.member;
	const keepRatio = tierRetention?.keep_ratio_percent ?? 20;
	const cycleEnabled = tierRetention?.enabled !== false;
	const isMemberTier = !currentUser?.tier || currentUser.tier === 'member';
	const isRetentionLocked = Boolean(tierRetention?.is_locked) || isAdminAccount;
	const endDateLabel = tierRetention?.end_date_label || '31/12/2026';
	const nextResetLabel = tierRetention?.next_reset_label || 'kỳ tiếp theo';
	const daysRemaining = tierRetention?.days_remaining ?? 0;
	const showUpgradeGauge = Boolean(tierProgress.nextTier) && !isAdminAccount;
	const showCycleGauge =
		cycleEnabled && !isMemberTier && Boolean(tierRetention) && !isRetentionLocked;

	return (
		<PageWrapper title='Tài khoản & Bảo mật'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='ManageAccounts' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Tài khoản &amp; Bảo mật</div>
						<div className='small text-muted'>
							Hồ sơ cá nhân, 2FA và cấp bậc chiết khấu
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button
						color='light'
						icon='SupportAgent'
						className='border fw-semibold'
						onClick={() => navigate('/tickets')}>
						Hỗ trợ &amp; Đổi thông tin
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<input
					ref={avatarInputRef}
					type='file'
					accept='image/png,image/jpeg,image/webp'
					className='d-none'
					onChange={handleAvatarFileChange}
				/>

				{/* Bold Priority-Banking Symbolic Rank Profile Hero Banner */}
				<div className={`s88-profile-master-card is-rank-${activeBannerRank} mb-4`}>
					<RankBannerBackdrop rank={activeBannerRank} />
					<span className='s88-pm-sheen' aria-hidden='true' />

					<div className='s88-pm-content'>
						{previewRank && (
							<div className='d-flex justify-content-end mb-2'>
								<button
									type='button'
									className='s88-pm-preview-pill'
									onClick={() => setPreviewRank(null)}>
									<span>
										Đang xem thử: <strong>{activeSymbol.shortLabel}</strong> ·{' '}
										Quay về hạng của tôi
									</span>
									<Icon icon='Close' size='sm' />
								</button>
							</div>
						)}

						{/* Row 1: Identity (Left) + Next-Rank Progress Meter (Right) */}
						<div className='s88-pm-header'>
							<div className='d-flex align-items-center gap-3 min-w-0'>
								<div
									className='s88-avatar-uploader'
									role='button'
									tabIndex={0}
									title='Bấm để đổi ảnh đại diện'
									onClick={() => avatarInputRef.current?.click()}
									onKeyDown={(e) => {
										if (e.key === 'Enter' || e.key === ' ') {
											avatarInputRef.current?.click();
										}
									}}>
									<UserAvatar user={currentUser} size={80} showTierRing />
									<span className='s88-avatar-cam-btn' aria-hidden='true'>
										{uploadingAvatar ? (
											<Spinner isSmall />
										) : (
											<svg
												width='12'
												height='12'
												viewBox='0 0 24 24'
												fill='none'
												stroke='currentColor'
												strokeWidth='2.3'
												strokeLinecap='round'
												strokeLinejoin='round'>
												<path d='M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z' />
												<circle cx='12' cy='13' r='4' />
											</svg>
										)}
									</span>
								</div>

								<div className='min-w-0'>
									<div className='mb-1'>
										<span className='s88-pm-symbol-pill'>
											{activeSymbol.badge}
										</span>
									</div>
									<div className='d-flex flex-wrap align-items-center gap-2'>
										<h2 className='s88-pm-name mb-0 text-truncate'>
											{currentUser?.full_name || currentUser?.username}
										</h2>
										<span className={`s88-pm-rank-badge is-${rankMeta.rank}`}>
											<span className='s88-pm-rank-label'>
												<Icon
													icon={
														isAdminAccount ? 'VerifiedUser' : 'Stars'
													}
													size='sm'
												/>
												<span>
													{isAdminAccount
														? 'Admin'
														: currentUser?.tier_label || 'Thành viên'}
												</span>
											</span>
											{Number(currentUser?.tier_discount || 0) > 0 && (
												<span className='s88-pm-rank-off s88-num'>
													-{currentUser?.tier_discount}%
												</span>
											)}
										</span>
									</div>

									<div className='s88-pm-meta-line mt-1'>
										<strong>@{currentUser?.username}</strong>
										<span className='s88-pm-dot'>·</span>
										<span className='text-truncate'>
											{currentUser?.email}
										</span>
									</div>
								</div>
							</div>

							{/* Right: Compact Next-Rank Progress % Widget */}
							<div className='s88-pm-tier-widget'>
								<div className='s88-pm-tw-head'>
									<span className='s88-pm-tw-title'>
										{showUpgradeGauge && tierProgress.nextTier ? (
											<>
												Lên {tierProgress.nextTier.label}{' '}
												<span className='s88-pm-tw-disc s88-num'>
													(-{tierProgress.nextTier.discountPercent}%)
												</span>
											</>
										) : isAdminAccount ? (
											'Đặc quyền Quản trị'
										) : (
											`${currentUser?.tier_label || 'Nhà phân phối'} · Cao nhất`
										)}
									</span>
									<span className='s88-pm-tw-pct s88-num'>
										{tierProgress.percent}%
									</span>
								</div>
								<div className='s88-pm-track'>
									<div
										className={`s88-pm-fill ${
											showUpgradeGauge ? 'is-upgrade' : 'is-ok'
										}`}
										style={{ width: `${tierProgress.percent}%` }}
									/>
								</div>
								<div className='s88-pm-tw-foot'>
									{showUpgradeGauge && tierProgress.nextTier ? (
										<>
											<span className='s88-num'>
												Còn thiếu{' '}
												<strong>{formatVnd(tierProgress.remaining)}</strong>
											</span>
											<button
												type='button'
												className='s88-pm-tw-link'
												onClick={() => navigate('/deposit')}>
												Nạp ngay →
											</button>
										</>
									) : (
										<span>Đã mở khóa toàn bộ đặc quyền chiết khấu</span>
									)}
								</div>
							</div>
						</div>

						{/* Row 2: 3 Harmonized Frosted-Glass Financial Metrics */}
						<div className='s88-profile-kpi-strip'>
							<div className='s88-profile-kpi-item'>
								<span className='s88-profile-kpi-lbl'>Số dư khả dụng</span>
								<span className='s88-profile-kpi-val is-balance s88-num'>
									{formatVnd(currentUser?.balance || 0)}
								</span>
							</div>
							<div className='s88-profile-kpi-item'>
								<span className='s88-profile-kpi-lbl'>Tổng đã nạp</span>
								<span className='s88-profile-kpi-val is-deposit s88-num'>
									{formatVnd(currentUser?.total_deposited || 0)}
								</span>
							</div>
							<div className='s88-profile-kpi-item'>
								<span className='s88-profile-kpi-lbl'>Tổng chi tiêu</span>
								<span className='s88-profile-kpi-val is-spent s88-num'>
									{formatVnd(currentUser?.total_spent || 0)}
								</span>
							</div>
						</div>

						{/* Row 3: Slim 6-Month Review & Retention Footer Strip */}
						<div className='s88-pm-vip-strip'>
							{showCycleGauge && tierRetention ? (
								<div className='s88-pm-gauge-item'>
									<div className='s88-pm-gauge-head'>
										<span className='s88-pm-gauge-lbl'>
											Duy trì hạng kỳ này
											<span className='s88-pm-days-tag s88-num'>
												Còn {daysRemaining} ngày
											</span>
										</span>
										<span className='s88-pm-gauge-val s88-num'>
											<strong>
												{formatVnd(tierRetention.cycle_activity)}
											</strong>{' '}
											/ {formatVnd(tierRetention.required_amount)} (
											{keepRatio}%)
										</span>
									</div>
									<div className='s88-pm-track'>
										<div
											className={`s88-pm-fill ${
												tierRetention.qualified ? 'is-ok' : 'is-cycle'
											}`}
											style={{
												width: `${Math.max(
													tierRetention.cycle_activity > 0 ? 4 : 0,
													tierRetention.progress_percent,
												)}%`,
											}}
										/>
									</div>
									<div className='s88-pm-gauge-foot'>
										<span>
											Thứ hạng sẽ được cập nhật lại sau {endDateLabel}
										</span>
										<span
											className={
												tierRetention.qualified
													? 's88-pm-ok-txt'
													: 's88-pm-warn-txt'
											}>
											{tierRetention.qualified
												? `Đủ điều kiện giữ hạng cho ${nextResetLabel}`
												: `Cần thêm ${formatVnd(
														tierRetention.remaining_amount,
												  )} để giữ hạng`}
										</span>
									</div>
								</div>
							) : (
								<div className='s88-pm-locked-line'>
									<span className='s88-pm-verified-badge'>
										<Icon icon='VerifiedUser' size='sm' />
										<span>
											{!cycleEnabled
												? 'Cấp bậc duy trì trọn đời'
												: isAdminAccount || isRetentionLocked
												? 'Bảo lưu hạng vĩnh viễn'
												: 'Hạng khởi điểm · Không áp dụng hạ bậc'}
										</span>
									</span>
									{cycleEnabled && (
										<span className='s88-pm-cycle-note s88-num'>
											Thứ hạng sẽ được cập nhật lại sau {endDateLabel}
										</span>
									)}
								</div>
							)}
						</div>
					</div>
				</div>

				<div className='row g-4 mb-4'>
					{/* LEFT COLUMN: Profile Info + Password */}
					<div className='col-lg-7 d-flex flex-column gap-4'>
						<Card className='mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Badge' iconColor='primary'>
									<CardTitle>Thông tin cá nhân</CardTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<form onSubmit={handleSaveProfile} className='row g-3'>
									<div className='col-sm-6'>
										<label
											htmlFor='prof-name'
											className='form-label s88-field-label'>
											<span>Họ và tên</span>
										</label>
										<Input
											id='prof-name'
											placeholder='Nhập họ và tên'
											value={fullName}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setFullName(e.target.value)
											}
											required
										/>
									</div>
									<div className='col-sm-6'>
										<label
											htmlFor='prof-user'
											className='form-label s88-field-label'>
											<span>Tên đăng nhập</span>
											<span className='s88-lock-tag'>
												<Icon icon='Lock' size='sm' /> Cố định
											</span>
										</label>
										<Input
											id='prof-user'
											className='s88-locked-input'
											readOnly
											disabled
											value={currentUser?.username || ''}
										/>
									</div>

									<div className='col-sm-6'>
										<label
											htmlFor='prof-email'
											className='form-label s88-field-label'>
											<span>Email khôi phục</span>
											<span className='s88-lock-tag'>
												<Icon icon='Lock' size='sm' /> Đã khóa
											</span>
										</label>
										<Input
											id='prof-email'
											className='s88-locked-input'
											readOnly
											disabled
											value={currentUser?.email || 'Chưa cập nhật'}
										/>
									</div>

									<div className='col-sm-6'>
										<label
											htmlFor='prof-phone'
											className='form-label s88-field-label'>
											<span>Số điện thoại / Zalo</span>
											<span className='s88-lock-tag'>
												<Icon icon='Lock' size='sm' /> Đã khóa
											</span>
										</label>
										<Input
											id='prof-phone'
											className='s88-locked-input'
											readOnly
											disabled
											value={currentUser?.phone || 'Chưa cập nhật'}
										/>
									</div>

									{/* Minimal inline locked-contact note */}
									<div className='col-12 d-flex flex-wrap align-items-center justify-content-between gap-2 pt-1'>
										<div className='small text-muted d-flex align-items-center gap-1 flex-wrap'>
											<Icon icon='Lock' size='sm' />
											<span>Email &amp; SĐT cố định để bảo mật.</span>
											<button
												type='button'
												className='btn btn-link btn-sm p-0 text-decoration-none fw-semibold'
												onClick={() => navigate('/tickets')}>
												Liên hệ Admin hỗ trợ đổi →
											</button>
										</div>
										<div className='d-flex align-items-center gap-2'>
											{hasCustomAvatar && (
												<Button
													type='button'
													color='light'
													isLight
													className='border fw-semibold px-3'
													icon='HideImage'
													isDisable={uploadingAvatar}
													onClick={handleRemoveAvatar}>
													Gỡ ảnh
												</Button>
											)}
											<Button
												type='submit'
												color='primary'
												icon='Save'
												className='fw-semibold px-4'
												isDisable={savingProfile}>
												{savingProfile && (
													<Spinner isSmall inButton isGrow />
												)}
												Lưu thông tin
											</Button>
										</div>
									</div>
								</form>
							</CardBody>
						</Card>

						<Card className='mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel icon='VpnKey' iconColor='warning'>
									<CardTitle>Đổi mật khẩu</CardTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<form onSubmit={handleChangePassword} className='row g-3'>
									<div className='col-12'>
										<label
											htmlFor='pass-cur'
											className='form-label s88-field-label'>
											<span>Mật khẩu hiện tại</span>
										</label>
										<div className='s88-input-wrap'>
											<Input
												id='pass-cur'
												type={showCurPass ? 'text' : 'password'}
												placeholder='Nhập mật khẩu hiện tại'
												value={currentPassword}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setCurrentPassword(e.target.value)}
												autoComplete='current-password'
												required
											/>
											<button
												type='button'
												className='s88-input-eye'
												aria-label='Hiện hoặc ẩn mật khẩu'
												onClick={() => setShowCurPass((v) => !v)}>
												<Icon
													icon={
														showCurPass ? 'VisibilityOff' : 'Visibility'
													}
													size='sm'
												/>
											</button>
										</div>
									</div>
									<div className='col-sm-6'>
										<label
											htmlFor='pass-new'
											className='form-label s88-field-label'>
											<span>Mật khẩu mới</span>
										</label>
										<div className='s88-input-wrap'>
											<Input
												id='pass-new'
												type={showNewPass ? 'text' : 'password'}
												placeholder='Tối thiểu 6 ký tự'
												value={newPassword}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setNewPassword(e.target.value)}
												autoComplete='new-password'
												required
											/>
											<button
												type='button'
												className='s88-input-eye'
												aria-label='Hiện hoặc ẩn mật khẩu mới'
												onClick={() => setShowNewPass((v) => !v)}>
												<Icon
													icon={
														showNewPass ? 'VisibilityOff' : 'Visibility'
													}
													size='sm'
												/>
											</button>
										</div>
									</div>
									<div className='col-sm-6'>
										<label
											htmlFor='pass-confirm'
											className='form-label s88-field-label'>
											<span>Nhập lại mật khẩu mới</span>
										</label>
										<div className='s88-input-wrap'>
											<Input
												id='pass-confirm'
												type={showConfirmPass ? 'text' : 'password'}
												placeholder='Xác nhận mật khẩu mới'
												value={confirmPassword}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setConfirmPassword(e.target.value)}
												autoComplete='new-password'
												required
											/>
											<button
												type='button'
												className='s88-input-eye'
												aria-label='Hiện hoặc ẩn xác nhận mật khẩu'
												onClick={() => setShowConfirmPass((v) => !v)}>
												<Icon
													icon={
														showConfirmPass
															? 'VisibilityOff'
															: 'Visibility'
													}
													size='sm'
												/>
											</button>
										</div>
									</div>
									<div className='col-12 d-flex justify-content-end'>
										<Button
											type='submit'
											color='dark'
											icon='Security'
											className='fw-semibold px-4'
											isDisable={savingPass}>
											{savingPass && <Spinner isSmall inButton isGrow />}
											Cập nhật mật khẩu
										</Button>
									</div>
								</form>
							</CardBody>
						</Card>
					</div>

					{/* RIGHT COLUMN: Unified Security Card */}
					<div className='col-lg-5'>
						<Card stretch className='mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel
									icon='PhonelinkLock'
									iconColor={is2faEnabled ? 'success' : 'primary'}>
									<CardTitle>Bảo mật tài khoản</CardTitle>
								</CardLabel>
								<span
									className={`s88-status-chip ${
										is2faEnabled ? 'is-on' : 'is-off'
									}`}>
									2FA {is2faEnabled ? 'Đang bật' : 'Đang tắt'}
								</span>
							</CardHeader>
							<CardBody className='d-flex flex-column justify-content-between gap-3'>
								<div>
									{is2faEnabled ? (
										<div>
											<div className='s88-2fa-active-box mb-3'>
												<div className='d-flex align-items-center gap-3'>
													<div className='s88-2fa-icon is-on'>
														<Icon
															icon={
																active2faMethod === 'email'
																	? 'MarkEmailRead'
																	: 'VerifiedUser'
															}
															size='lg'
														/>
													</div>
													<div>
														<div className='fw-bold text-success small'>
															{active2faMethod === 'email'
																? '2FA qua Email đang bật'
																: '2FA Google Authenticator đang bật'}
														</div>
														<div className='small text-muted'>
															{active2faMethod === 'email'
																? `Mỗi lần đăng nhập gửi mã 6 số về ${currentUser?.email}.`
																: 'Đăng nhập yêu cầu mã 6 số từ app Authenticator.'}
														</div>
													</div>
												</div>
											</div>

											{!showDisable2faForm ? (
												<div className='d-flex justify-content-between align-items-center gap-2'>
													<span className='small text-muted'>
														{active2faMethod === 'email'
															? 'Có thể tắt hoặc đổi sang app bất cứ lúc nào.'
															: 'Mất máy? Nhắn Admin tắt khẩn cấp.'}
													</span>
													<Button
														size='sm'
														color='danger'
														isLight
														icon='NoEncryption'
														onClick={() => setShowDisable2faForm(true)}>
														Tắt 2FA
													</Button>
												</div>
											) : (
												<form
													onSubmit={handleDisable2fa}
													className='p-3 rounded-3 border bg-light'>
													<div className='fw-bold small mb-2 text-danger'>
														Xác nhận tắt 2FA
													</div>
													<div className='mb-2'>
														<Input
															id='disable-2fa-pass'
															size='sm'
															type='password'
															placeholder='Mật khẩu hiện tại'
															value={disablePassword}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) => setDisablePassword(e.target.value)}
															required
														/>
													</div>
													{active2faMethod === 'totp' && (
														<div className='mb-2'>
															<Input
																id='disable-2fa-code'
																size='sm'
																inputMode='numeric'
																placeholder='Mã 6 số Authenticator'
																className='font-monospace fw-bold text-center'
																value={disableCode}
																onChange={(
																	e: React.ChangeEvent<HTMLInputElement>,
																) =>
																	setDisableCode(
																		e.target.value
																			.replace(/\D/g, '')
																			.slice(0, 6),
																	)
																}
																required
															/>
														</div>
													)}
													<div className='d-flex gap-2'>
														<Button
															type='submit'
															size='sm'
															color='danger'
															className='fw-semibold flex-grow-1'
															isDisable={disabling2fa}>
															{disabling2fa && (
																<Spinner isSmall inButton isGrow />
															)}
															Xác nhận tắt
														</Button>
														<Button
															type='button'
															size='sm'
															color='light'
															isLight
															className='border'
															onClick={() => {
																setShowDisable2faForm(false);
																setDisablePassword('');
																setDisableCode('');
															}}>
															Hủy
														</Button>
													</div>
												</form>
											)}
										</div>
									) : setup2fa ? (
										<div>
											<div className='small text-muted mb-2'>
												<strong>Bước 1:</strong> Quét mã QR bằng{' '}
												<strong>Google Authenticator</strong> (hoặc Authy):
											</div>

											<div className='s88-2fa-qr-stage mb-3'>
												<div className='s88-2fa-qr-paper'>
													<img
														src={setup2fa.qr_url}
														alt='Mã QR 2FA'
														width={160}
														height={160}
													/>
												</div>
												<div className='d-flex align-items-center justify-content-center gap-2 flex-wrap mt-2'>
													<code className='px-2 py-1 rounded border bg-white text-dark fw-bold small'>
														{setup2fa.secret}
													</code>
													<Button
														type='button'
														size='sm'
														color='light'
														isLight
														className='border'
														icon='ContentCopy'
														onClick={async () => {
															await copyTextToClipboard(
																setup2fa.secret,
															);
															showNotification(
																'Đã copy khóa 2FA',
																'Hãy lưu lại khóa dự phòng này.',
																'info',
															);
														}}>
														Copy
													</Button>
												</div>
											</div>

											<form onSubmit={handleEnable2fa}>
												<label
													htmlFor='enable-2fa-code'
													className='form-label s88-field-label'>
													<span>Bước 2: Nhập mã 6 số trên ứng dụng</span>
												</label>
												<Input
													id='enable-2fa-code'
													inputMode='numeric'
													placeholder='000000'
													className='font-monospace fw-bold fs-5 text-center mb-2'
													style={{ letterSpacing: '0.28em' }}
													value={enableCode}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) =>
														setEnableCode(
															e.target.value
																.replace(/\D/g, '')
																.slice(0, 6),
														)
													}
													required
												/>
												<div className='d-flex gap-2'>
													<Button
														type='submit'
														color='success'
														icon='VerifiedUser'
														className='fw-bold flex-grow-1'
														isDisable={enabling2fa}>
														{enabling2fa && (
															<Spinner isSmall inButton isGrow />
														)}
														Kích hoạt 2FA
													</Button>
													<Button
														type='button'
														color='light'
														isLight
														className='border'
														onClick={() => {
															setSetup2fa(null);
															setEnableCode('');
														}}>
														Hủy
													</Button>
												</div>
											</form>
										</div>
									) : (
										<div>
											<div className='small text-muted mb-2'>
												Chọn 1 trong 2 phương thức xác thực (không bắt
												buộc):
											</div>
											<div className='d-flex flex-column gap-2 mb-3'>
												<div
													role='presentation'
													className={`s88-2fa-option-card ${
														selected2faMode === 'email'
															? 'is-selected'
															: ''
													}`}
													onClick={() => setSelected2faMode('email')}>
													<div className='d-flex justify-content-between align-items-center'>
														<div className='fw-bold small d-flex align-items-center gap-1'>
															<Icon
																icon='MailOutline'
																size='sm'
																color='primary'
															/>
															Gửi mã 6 số qua Email
														</div>
														<span className='badge bg-l10-success text-success'>
															Dễ dùng nhất
														</span>
													</div>
													<div className='small text-muted mt-1'>
														Không cần cài app. Mỗi lần đăng nhập nhận mã
														OTP về Gmail đăng ký.
													</div>
												</div>

												<div
													role='presentation'
													className={`s88-2fa-option-card ${
														selected2faMode === 'totp'
															? 'is-selected'
															: ''
													}`}
													onClick={() => setSelected2faMode('totp')}>
													<div className='d-flex justify-content-between align-items-center'>
														<div className='fw-bold small d-flex align-items-center gap-1'>
															<Icon
																icon='PhonelinkLock'
																size='sm'
																color='info'
															/>
															Google Authenticator (App)
														</div>
														<span className='badge bg-light text-muted border'>
															Bảo mật cao
														</span>
													</div>
													<div className='small text-muted mt-1'>
														Quét mã QR, tạo mã 6 số offline mỗi 30 giây
														trên điện thoại.
													</div>
												</div>
											</div>

											{selected2faMode === 'email' ? (
												<form
													onSubmit={handleEnableEmail2fa}
													className='d-flex flex-column gap-2'>
													<Input
														size='sm'
														type='password'
														placeholder='Nhập mật khẩu hiện tại để kích hoạt'
														value={email2faPassword}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setEmail2faPassword(e.target.value)}
														required
													/>
													<Button
														type='submit'
														color='primary'
														icon='MarkEmailRead'
														className='w-100 fw-semibold'
														isDisable={enablingEmail2fa}>
														{enablingEmail2fa && (
															<Spinner isSmall inButton isGrow />
														)}
														Bật 2FA qua Email ngay
													</Button>
												</form>
											) : (
												<Button
													color='primary'
													icon='QrCodeScanner'
													className='w-100 fw-semibold'
													isDisable={loading2faSetup}
													onClick={handleStart2faSetup}>
													{loading2faSetup && (
														<Spinner isSmall inButton isGrow />
													)}
													Tạo mã QR Google Authenticator
												</Button>
											)}
										</div>
									)}
								</div>

								{/* New-Device Email Alert + Session Control */}
								<div className='border-top pt-3 d-flex flex-column gap-3'>
									<div className='d-flex align-items-start justify-content-between gap-3'>
										<div>
											<div className='fw-bold small d-flex align-items-center gap-1'>
												<Icon icon='MarkEmailRead' size='sm' color='info' />
												Cảnh báo thiết bị lạ qua Email
											</div>
											<div className='small text-muted'>
												Tự động gửi mail khi có thiết bị hoặc IP lạ đăng
												nhập.
											</div>
										</div>
										<div className='form-check form-switch m-0 pt-1'>
											<input
												id='toggle-login-alert'
												type='checkbox'
												className='form-check-input'
												role='switch'
												style={{ cursor: 'pointer' }}
												checked={loginAlertOn}
												disabled={togglingAlert}
												onChange={handleToggleLoginAlert}
											/>
										</div>
									</div>

									<div className='d-flex align-items-center justify-content-between gap-2 small pt-2 border-top'>
										<div className='text-muted'>
											<div>
												Gần nhất:{' '}
												<strong className='text-body'>
													{currentUser?.last_login_at
														? formatDateTime(currentUser.last_login_at)
														: 'Hiện tại'}
												</strong>
											</div>
											<div>
												IP: <code>{currentUser?.last_login_ip || '-'}</code>
											</div>
										</div>
										<Button
											size='sm'
											color='light'
											isLight
											className='border fw-semibold flex-shrink-0'
											icon='DevicesOther'
											isDisable={loggingOutAll}
											onClick={handleLogoutAllDevices}>
											{loggingOutAll && <Spinner isSmall inButton isGrow />}
											Đăng xuất máy khác
										</Button>
									</div>
								</div>
							</CardBody>
						</Card>
					</div>
				</div>

				{/* Sleek Compact 4-Tier VIP Privilege Rail */}
				{(() => {
					const TIER_METAL_META: Record<
						string,
						{ material: string; code: string }
					> = {
						member: { material: RANK_TOTEM_META.member.roleTitle, code: 'HẠNG 01' },
						ctv: { material: RANK_TOTEM_META.ctv.roleTitle, code: 'HẠNG 02' },
						agency: { material: RANK_TOTEM_META.agency.roleTitle, code: 'HẠNG 03' },
						npp: { material: RANK_TOTEM_META.npp.roleTitle, code: 'HẠNG 04' },
					};

					return (
						<div className='s88-vip-rail-card mb-0'>
							<div className='s88-vip-rail-head'>
								<div className='d-flex align-items-center gap-2'>
									<span className='s88-est-ico'>
										<Icon icon='EmojiEvents' size='sm' />
									</span>
									<div>
										<div className='s88-est-title'>4 Cấp bậc VIP</div>
										<div className='s88-est-sub'>
											{cycleEnabled
												? `Tự động nâng hạng khi đạt mốc nạp · Duy trì định kỳ mỗi 6 tháng với ${keepRatio}% mốc hạng`
												: 'Tự động nâng hạng theo tổng nạp tích lũy'}
										</div>
									</div>
								</div>
							</div>

							<div className='s88-vip-rail-grid'>
								{sortedTiers.map((t, idx) => {
									const isCurrent = idx === currentTierIdx;
									const isPreviewed = previewRank === (t.key as TAvatarRank);
									const unlocked = isAdminAccount || idx < currentTierIdx;
									const mMeta = TIER_METAL_META[t.key] || {
										material: 'Viền kim loại',
										code: t.key.toUpperCase(),
									};
									const keepRequired =
										t.key === 'member' || t.minDeposit <= 0
											? 0
											: Math.round((t.minDeposit * keepRatio) / 100);
									const previewUser = {
										full_name: currentUser?.full_name || t.label,
										username: currentUser?.username || t.key,
										avatar_url: currentUser?.avatar_url || '',
										role: 'user',
										tier: t.key,
										total_deposited: t.key === 'member' ? 10000 : t.minDeposit,
									};
									return (
										<div
											key={t.key}
											role='button'
											tabIndex={0}
											title='Bấm để xem thử banner hạng này'
											onClick={() =>
												setPreviewRank((prev) =>
													prev === (t.key as TAvatarRank)
														? null
														: (t.key as TAvatarRank),
												)
											}
											onKeyDown={(e) => {
												if (e.key === 'Enter' || e.key === ' ') {
													e.preventDefault();
													setPreviewRank((prev) =>
														prev === (t.key as TAvatarRank)
															? null
															: (t.key as TAvatarRank),
													);
												}
											}}
											className={`s88-vip-tier-tile is-rank-${t.key} is-clickable ${
												isCurrent ? 'is-current' : ''
											} ${isPreviewed ? 'is-previewing' : ''}`}>
											<span className='s88-tier-sheen' aria-hidden='true' />
											<RankTotemGlyph
												rank={t.key as TAvatarRank}
												className='s88-vip-tile-totem'
											/>

											<div className='s88-vip-tile-top'>
												<span className='s88-vip-tile-code'>
													{mMeta.code}
												</span>
												{isCurrent ? (
													<span className='s88-vip-tile-badge is-current'>
														<span
															className='s88-tier-live-dot'
															aria-hidden='true'
														/>
														Hiện tại
													</span>
												) : unlocked ? (
													<span className='s88-vip-tile-badge is-unlocked'>
														Đã mở
													</span>
												) : (
													<span className='s88-vip-tile-badge is-locked'>
														Chưa đạt
													</span>
												)}
											</div>

											<div className='s88-vip-tile-body'>
												<div className='s88-vip-tile-av'>
													<UserAvatar
														user={previewUser}
														size={54}
														showTierRing
													/>
												</div>
												<div className='min-w-0'>
													<div className='s88-vip-tile-pct s88-num'>
														{t.discountPercent > 0
															? `-${t.discountPercent}%`
															: '0%'}
													</div>
													<div className='s88-vip-tile-name text-truncate'>
														{t.label}
													</div>
													<div className='s88-vip-tile-mat text-truncate'>
														{mMeta.material}
													</div>
												</div>
											</div>

											<div className='s88-vip-tile-specs'>
												<div className='s88-vip-tile-spec'>
													<span>Mốc nâng hạng</span>
													<strong className='s88-num'>
														{t.minDeposit > 0
															? formatVnd(t.minDeposit)
															: 'Miễn phí'}
													</strong>
												</div>
												<div className='s88-vip-tile-spec'>
													<span>Duy trì / 6 tháng</span>
													<strong className='s88-num'>
														{keepRequired > 0 && cycleEnabled
															? formatVnd(keepRequired)
															: 'Không giới hạn'}
													</strong>
												</div>
											</div>
										</div>
									);
								})}
							</div>
						</div>
					);
				})()}
			</Page>
		</PageWrapper>
	);
};

export default ProfilePage;

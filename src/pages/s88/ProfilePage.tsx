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
import UserAvatar, { compressAvatarFile } from '../../components/s88/UserAvatar';
import {
	apiRequest,
	copyTextToClipboard,
	formatDateTime,
	formatVnd,
	ISmmUser,
	ITierInfo,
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

	useEffect(() => {
		apiRequest<{ tiers: ITierInfo[] }>('/api/public/overview')
			.then((res) => {
				if (res.tiers && res.tiers.length > 0) setTiers(res.tiers);
			})
			.catch(() => {});
	}, []);

	// Profile & Avatar state
	const [fullName, setFullName] = useState<string>(currentUser?.full_name || '');
	const [savingProfile, setSavingProfile] = useState<boolean>(false);
	const [uploadingAvatar, setUploadingAvatar] = useState<boolean>(false);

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
	const [savingPass, setSavingPass] = useState<boolean>(false);

	// 2FA Google Authenticator state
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
			const res = await apiRequest<{ user: ISmmUser; message?: string }>(
				'/api/auth/profile',
				{
					method: 'PUT',
					body: { avatar_url: dataUrl },
				},
			);
			setCurrentUser(res.user);
			showNotification(
				'Đã cập nhật ảnh đại diện',
				'Ảnh đại diện mới của bạn đã được lưu.',
				'success',
			);
		} catch (err: any) {
			showNotification('Không thể tải ảnh đại diện', err.message, 'danger');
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
			showNotification(
				'Đã gỡ ảnh đại diện',
				'Hệ thống sẽ hiển thị avatar chữ cái theo họ tên của bạn.',
				'info',
			);
		} catch (err: any) {
			showNotification('Lỗi gỡ ảnh đại diện', err.message, 'danger');
		} finally {
			setUploadingAvatar(false);
		}
	};

	const handleSaveProfile = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!fullName.trim()) {
			showNotification('Thiếu thông tin', 'Họ và tên không được để trống.', 'warning');
			return;
		}
		setSavingProfile(true);
		try {
			const res = await apiRequest<{ user: ISmmUser }>('/api/auth/profile', {
				method: 'PUT',
				body: { full_name: fullName.trim() },
			});
			setCurrentUser(res.user);
			showNotification('Cập nhật thành công', 'Họ và tên hiển thị đã được lưu.', 'success');
		} catch (err: any) {
			showNotification('Lỗi cập nhật', err.message, 'danger');
		} finally {
			setSavingProfile(false);
		}
	};

	const handleChangePassword = async (e: React.FormEvent) => {
		e.preventDefault();
		if (newPassword.length < 6) {
			showNotification('Mật khẩu quá ngắn', 'Mật khẩu mới cần tối thiểu 6 ký tự.', 'warning');
			return;
		}
		if (newPassword !== confirmPassword) {
			showNotification(
				'Mật khẩu không khớp',
				'Mật khẩu mới và xác nhận chưa trùng nhau.',
				'warning',
			);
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
			if (res.token) {
				localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
			}
			showNotification(
				'Đổi mật khẩu thành công',
				res.message || 'Vui lòng ghi nhớ mật khẩu mới của bạn.',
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
			const res = await apiRequest<I2FASetupData>('/api/auth/2fa/setup', {
				method: 'POST',
			});
			setSetup2fa(res);
			setEnableCode('');
		} catch (err: any) {
			showNotification('Không thể khởi tạo 2FA', err.message, 'danger');
		} finally {
			setLoading2faSetup(false);
		}
	};

	const handleEnable2fa = async (e: React.FormEvent) => {
		e.preventDefault();
		const cleanCode = enableCode.replace(/\s+/g, '');
		if (cleanCode.length !== 6) {
			showNotification('Mã chưa hợp lệ', 'Vui lòng nhập đủ 6 chữ số từ ứng dụng.', 'warning');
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
			showNotification('Đã bật bảo mật 2FA', res.message, 'success');
		} catch (err: any) {
			showNotification('Xác thực 2FA thất bại', err.message, 'danger');
		} finally {
			setEnabling2fa(false);
		}
	};

	const handleDisable2fa = async (e: React.FormEvent) => {
		e.preventDefault();
		const cleanCode = disableCode.replace(/\s+/g, '');
		if (!disablePassword || cleanCode.length !== 6) {
			showNotification(
				'Thiếu thông tin xác nhận',
				'Vui lòng nhập mật khẩu hiện tại và mã 6 số từ Google Authenticator.',
				'warning',
			);
			return;
		}
		setDisabling2fa(true);
		try {
			const res = await apiRequest<{ ok: boolean; message: string }>(
				'/api/auth/2fa/disable',
				{
					method: 'POST',
					body: { password: disablePassword, code: cleanCode },
				},
			);
			setShowDisable2faForm(false);
			setDisablePassword('');
			setDisableCode('');
			await refreshUser();
			showNotification('Đã tắt bảo mật 2FA', res.message, 'info');
		} catch (err: any) {
			showNotification('Không thể tắt 2FA', err.message, 'danger');
		} finally {
			setDisabling2fa(false);
		}
	};

	// Compute tier progression
	const tierProgress = useMemo(() => {
		const deposited = Number(currentUser?.total_deposited || 0);
		const sorted = [...tiers].sort((a, b) => a.minDeposit - b.minDeposit);
		const nextTier = sorted.find((t) => t.minDeposit > deposited) || null;
		if (!nextTier) {
			return { nextTier: null, remaining: 0, percent: 100 };
		}
		const prevMin =
			[...sorted].reverse().find((t) => t.minDeposit <= deposited)?.minDeposit || 0;
		const span = Math.max(1, nextTier.minDeposit - prevMin);
		const pct = Math.min(100, Math.max(4, Math.round(((deposited - prevMin) / span) * 100)));
		return {
			nextTier,
			remaining: Math.max(0, nextTier.minDeposit - deposited),
			percent: pct,
		};
	}, [tiers, currentUser?.total_deposited]);

	const hasCustomAvatar = Boolean((currentUser?.avatar_url || '').trim());
	const is2faEnabled = Boolean(currentUser?.totp_enabled);

	return (
		<PageWrapper title='Tài khoản & Bảo mật'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='ManageAccounts' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Hồ sơ cá nhân &amp; Bảo mật</div>
						<div className='small text-muted'>
							Quản lý ảnh đại diện, bảo mật 2FA và chính sách chiết khấu cấp bậc
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button color='primary' icon='QrCode2' onClick={() => navigate('/deposit')}>
						Nạp tiền ngay
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{/* Hidden file input for Avatar */}
				<input
					ref={avatarInputRef}
					type='file'
					accept='image/png,image/jpeg,image/webp'
					className='d-none'
					onChange={handleAvatarFileChange}
				/>

				{/* Top Identity Hero Card */}
				<Card className='s88-profile-hero-card mb-4'>
					<CardBody className='p-4'>
						<div className='d-flex flex-column flex-xl-row align-items-start align-items-xl-center justify-content-between gap-4'>
							{/* Left: Avatar + Identity */}
							<div className='d-flex flex-column flex-sm-row align-items-start align-items-sm-center gap-3 gap-sm-4'>
								<div className='s88-avatar-uploader'>
									<UserAvatar user={currentUser} size={88} borderRing />
									<button
										type='button'
										className='s88-avatar-cam-btn'
										disabled={uploadingAvatar}
										title='Đổi ảnh đại diện'
										onClick={() => avatarInputRef.current?.click()}>
										{uploadingAvatar ? (
											<Spinner isSmall />
										) : (
											<Icon icon='PhotoCamera' size='sm' />
										)}
									</button>
								</div>

								<div>
									<div className='d-flex flex-wrap align-items-center gap-2 mb-1'>
										<h2 className='fw-bold fs-4 mb-0'>
											{currentUser?.full_name || currentUser?.username}
										</h2>
										<span
											className={`badge rounded-pill px-2 py-1 bg-l10-${
												currentUser?.tier_color || 'primary'
											} text-dark fw-semibold`}>
											{currentUser?.role === 'admin'
												? 'Quản trị viên'
												: currentUser?.tier_label}
											{currentUser?.tier_discount
												? ` • -${currentUser.tier_discount}%`
												: ''}
										</span>
										<span
											className={`badge rounded-pill px-2 py-1 fw-semibold ${
												is2faEnabled
													? 'bg-l10-success text-success'
													: 'bg-light text-muted border'
											}`}>
											<Icon
												icon={is2faEnabled ? 'VerifiedUser' : 'Shield'}
												size='sm'
												className='me-1'
											/>
											{is2faEnabled ? '2FA đã bật' : '2FA chưa bật'}
										</span>
									</div>

									<div className='small text-muted d-flex flex-wrap align-items-center gap-3 mb-2'>
										<span>
											<strong>@{currentUser?.username}</strong>
										</span>
										<span>•</span>
										<span>{currentUser?.email}</span>
										<span>•</span>
										<span>
											Tham gia: {formatDateTime(currentUser?.created_at)}
										</span>
									</div>

									<div className='d-flex flex-wrap align-items-center gap-2'>
										<Button
											size='sm'
											color='dark'
											icon='Upload'
											isDisable={uploadingAvatar}
											onClick={() => avatarInputRef.current?.click()}>
											{hasCustomAvatar
												? 'Đổi ảnh đại diện'
												: 'Tải ảnh đại diện'}
										</Button>
										{hasCustomAvatar && (
											<Button
												size='sm'
												color='light'
												isLight
												className='border'
												icon='DeleteOutline'
												isDisable={uploadingAvatar}
												onClick={handleRemoveAvatar}>
												Dùng avatar chữ cái
											</Button>
										)}
										<span className='small text-muted ms-1'>
											PNG / JPG / WEBP • Tự căn vuông
										</span>
									</div>
								</div>
							</div>

							{/* Right: Compact Financial Summary Pills */}
							<div className='d-flex flex-wrap gap-2 w-100 w-xl-auto justify-content-xl-end'>
								<div className='s88-profile-stat-pill'>
									<div className='s88-profile-stat-label'>Số dư khả dụng</div>
									<div className='s88-profile-stat-value text-primary'>
										{formatVnd(currentUser?.balance || 0)}
									</div>
								</div>
								<div className='s88-profile-stat-pill'>
									<div className='s88-profile-stat-label'>Tổng đã nạp</div>
									<div className='s88-profile-stat-value text-success'>
										{formatVnd(currentUser?.total_deposited || 0)}
									</div>
								</div>
								<div className='s88-profile-stat-pill'>
									<div className='s88-profile-stat-label'>Tổng chi tiêu</div>
									<div className='s88-profile-stat-value'>
										{formatVnd(currentUser?.total_spent || 0)}
									</div>
								</div>
							</div>
						</div>
					</CardBody>
				</Card>

				<div className='row g-4 mb-4'>
					{/* LEFT COLUMN: Personal Info + Change Password */}
					<div className='col-lg-7 d-flex flex-column gap-4'>
						{/* Personal Info & Locked Contact Card */}
						<Card className='mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Badge' iconColor='primary'>
									<CardTitle>Thông tin định danh &amp; Liên hệ</CardTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<form onSubmit={handleSaveProfile} className='row g-3'>
									<div className='col-sm-6'>
										<label
											htmlFor='prof-name'
											className='form-label small fw-bold'>
											Họ và tên hiển thị
										</label>
										<Input
											id='prof-name'
											placeholder='Nhập họ và tên của bạn'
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
											className='form-label small fw-bold d-flex align-items-center justify-content-between'>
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
											className='form-label small fw-bold d-flex align-items-center justify-content-between'>
											<span>Email khôi phục mật khẩu</span>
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
											className='form-label small fw-bold d-flex align-items-center justify-content-between'>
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

									<div className='col-12'>
										<div className='s88-contact-lock-banner'>
											<div className='d-flex align-items-start gap-2'>
												<Icon
													icon='Info'
													color='info'
													className='flex-shrink-0 mt-1'
												/>
												<div className='small'>
													<strong>
														Email và Số điện thoại được khóa để bảo vệ
														tài khoản
													</strong>
													<div className='text-muted mt-1'>
														Email dùng để nhận mã OTP khôi phục mật khẩu
														khi quên. Nếu cần thay đổi Email hoặc SĐT,
														vui lòng tạo yêu cầu hỗ trợ để Admin xác
														minh và cập nhật trên hệ thống.
													</div>
												</div>
											</div>
											<Button
												type='button'
												size='sm'
												color='light'
												isLight
												className='border flex-shrink-0 fw-semibold'
												icon='SupportAgent'
												onClick={() => navigate('/tickets')}>
												Báo Admin đổi Email / SĐT
											</Button>
										</div>
									</div>

									<div className='col-12 d-flex justify-content-end'>
										<Button
											type='submit'
											color='primary'
											icon='Check'
											className='fw-semibold px-4'
											isDisable={savingProfile}>
											{savingProfile && <Spinner isSmall inButton isGrow />}
											Lưu họ tên
										</Button>
									</div>
								</form>
							</CardBody>
						</Card>

						{/* Change Password Card */}
						<Card className='mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel icon='VpnKey' iconColor='warning'>
									<CardTitle>Đổi mật khẩu đăng nhập</CardTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<form onSubmit={handleChangePassword} className='row g-3'>
									<div className='col-12'>
										<label
											htmlFor='pass-cur'
											className='form-label small fw-bold'>
											Mật khẩu hiện tại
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
											className='form-label small fw-bold'>
											Mật khẩu mới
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
											className='form-label small fw-bold'>
											Xác nhận mật khẩu mới
										</label>
										<Input
											id='pass-confirm'
											type={showNewPass ? 'text' : 'password'}
											placeholder='Nhập lại mật khẩu mới'
											value={confirmPassword}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setConfirmPassword(e.target.value)
											}
											autoComplete='new-password'
											required
										/>
									</div>
									<div className='col-12 d-flex justify-content-between align-items-center flex-wrap gap-2'>
										<span className='small text-muted'>
											Đổi mật khẩu sẽ tự làm mới phiên đăng nhập an toàn.
										</span>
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

					{/* RIGHT COLUMN: Optional 2FA Google Authenticator + Security Telemetry */}
					<div className='col-lg-5 d-flex flex-column gap-4'>
						<Card className='mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel
									icon='PhonelinkLock'
									iconColor={is2faEnabled ? 'success' : 'primary'}>
									<CardTitle>Bảo mật 2 lớp (2FA)</CardTitle>
								</CardLabel>
								<span
									className={`badge rounded-pill px-2 py-1 ${
										is2faEnabled
											? 'bg-l10-success text-success'
											: 'bg-light text-muted border'
									}`}>
									{is2faEnabled ? 'Đang bật' : 'Tùy chọn'}
								</span>
							</CardHeader>
							<CardBody>
								{is2faEnabled ? (
									<div>
										<div className='s88-2fa-active-box mb-3'>
											<div className='d-flex align-items-start gap-3'>
												<div className='s88-2fa-icon is-on'>
													<Icon icon='VerifiedUser' size='lg' />
												</div>
												<div>
													<div className='fw-bold text-success'>
														Tài khoản đang được bảo vệ bằng 2FA
													</div>
													<div className='small text-muted mt-1'>
														Mỗi lần đăng nhập mới sẽ yêu cầu mã xác thực
														6 số từ ứng dụng Google Authenticator hoặc
														Authy.
													</div>
												</div>
											</div>
										</div>

										{!showDisable2faForm ? (
											<div className='d-flex justify-content-between align-items-center flex-wrap gap-2'>
												<span className='small text-muted'>
													Mất điện thoại? Nhắn Admin để tắt khẩn cấp.
												</span>
												<Button
													size='sm'
													color='danger'
													isLight
													icon='NoEncryption'
													onClick={() => setShowDisable2faForm(true)}>
													Tắt bảo mật 2FA
												</Button>
											</div>
										) : (
											<form
												onSubmit={handleDisable2fa}
												className='p-3 rounded-3 border bg-light'>
												<div className='fw-bold small mb-2 text-danger'>
													Xác nhận tắt bảo mật 2 lớp
												</div>
												<div className='mb-2'>
													<label
														htmlFor='disable-2fa-pass'
														className='form-label small fw-semibold mb-1'>
														Mật khẩu hiện tại
													</label>
													<Input
														id='disable-2fa-pass'
														size='sm'
														type='password'
														placeholder='Nhập mật khẩu'
														value={disablePassword}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setDisablePassword(e.target.value)}
														required
													/>
												</div>
												<div className='mb-3'>
													<label
														htmlFor='disable-2fa-code'
														className='form-label small fw-semibold mb-1'>
														Mã 6 số từ Google Authenticator
													</label>
													<Input
														id='disable-2fa-code'
														size='sm'
														inputMode='numeric'
														placeholder='000000'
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
														Xác nhận tắt 2FA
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
										<div className='small text-muted mb-3'>
											<strong>Bước 1:</strong> Mở ứng dụng{' '}
											<strong>Google Authenticator</strong> (hoặc Authy) trên
											điện thoại và quét mã QR bên dưới:
										</div>

										<div className='s88-2fa-qr-stage mb-3'>
											<div className='s88-2fa-qr-paper'>
												<img
													src={setup2fa.qr_url}
													alt='Mã QR thiết lập 2FA'
													width={176}
													height={176}
												/>
											</div>
											<div className='small text-muted mt-2 mb-1'>
												Hoặc nhập mã khóa thủ công:
											</div>
											<div className='d-flex align-items-center justify-content-center gap-2 flex-wrap'>
												<code className='px-2 py-1 rounded border bg-white text-dark fw-bold'>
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
														await copyTextToClipboard(setup2fa.secret);
														showNotification(
															'Đã sao chép khóa 2FA',
															'Bạn có thể dán vào ứng dụng Google Authenticator.',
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
												className='form-label small fw-bold'>
												Bước 2: Nhập mã 6 số hiển thị trên ứng dụng
											</label>
											<Input
												id='enable-2fa-code'
												inputMode='numeric'
												placeholder='Nhập 6 chữ số...'
												className='font-monospace fw-bold fs-5 text-center mb-3'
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
										<div className='d-flex align-items-start gap-3 mb-3'>
											<div className='s88-2fa-icon'>
												<Icon icon='PhonelinkLock' size='lg' />
											</div>
											<div>
												<div className='fw-bold'>
													Google Authenticator (Tùy chọn)
												</div>
												<div className='small text-muted mt-1'>
													Không bắt buộc kích hoạt. Tuy nhiên chúng tôi
													khuyến nghị bật 2FA nếu tài khoản có số dư lớn
													để chống truy cập trái phép.
												</div>
											</div>
										</div>

										<ul className='list-unstyled small text-muted mb-3 d-flex flex-column gap-2'>
											<li className='d-flex align-items-center gap-2'>
												<Icon
													icon='CheckCircle'
													size='sm'
													color='success'
												/>
												Hoạt động offline qua Google Authenticator / Authy
											</li>
											<li className='d-flex align-items-center gap-2'>
												<Icon
													icon='CheckCircle'
													size='sm'
													color='success'
												/>
												Có thể tự tắt bất cứ lúc nào khi có mã 6 số
											</li>
											<li className='d-flex align-items-center gap-2'>
												<Icon
													icon='CheckCircle'
													size='sm'
													color='success'
												/>
												Hỗ trợ Admin tắt khẩn cấp nếu bạn đổi điện thoại
											</li>
										</ul>

										<Button
											color='primary'
											icon='QrCodeScanner'
											className='w-100 fw-semibold py-2'
											isDisable={loading2faSetup}
											onClick={handleStart2faSetup}>
											{loading2faSetup && <Spinner isSmall inButton isGrow />}
											Thiết lập bảo mật 2FA ngay
										</Button>
									</div>
								)}
							</CardBody>
						</Card>

						{/* Compact Security Activity Card */}
						<Card className='mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel icon='History' iconColor='info'>
									<CardTitle>Hoạt động đăng nhập &amp; API</CardTitle>
								</CardLabel>
							</CardHeader>
							<CardBody className='d-flex flex-column gap-2 small'>
								<div className='d-flex justify-content-between align-items-center py-1 border-bottom'>
									<span className='text-muted'>Đăng nhập gần nhất</span>
									<strong>
										{currentUser?.last_login_at
											? formatDateTime(currentUser.last_login_at)
											: 'Phiên hiện tại'}
									</strong>
								</div>
								<div className='d-flex justify-content-between align-items-center py-1 border-bottom'>
									<span className='text-muted'>Địa chỉ IP gần nhất</span>
									<code className='fw-semibold'>
										{currentUser?.last_login_ip || 'Đang ghi nhận'}
									</code>
								</div>
								<div className='d-flex justify-content-between align-items-center py-1'>
									<span className='text-muted'>Tích hợp API Reseller</span>
									<Button
										size='sm'
										color='light'
										isLight
										className='border'
										icon='Code'
										onClick={() => navigate('/api-docs')}>
										Xem API Key
									</Button>
								</div>
							</CardBody>
						</Card>
					</div>
				</div>

				{/* Tier Roadmap with Progress */}
				<Card className='mb-0'>
					<CardHeader borderSize={1}>
						<CardLabel icon='WorkspacePremium' iconColor='warning'>
							<CardTitle>Chính sách Cấp bậc &amp; Chiết khấu tự động</CardTitle>
						</CardLabel>
						<div className='small text-muted'>
							{tierProgress.nextTier ? (
								<>
									Còn nạp thêm{' '}
									<strong className='text-primary'>
										{formatVnd(tierProgress.remaining)}
									</strong>{' '}
									để lên <strong>{tierProgress.nextTier.label}</strong> (-
									{tierProgress.nextTier.discountPercent}%)
								</>
							) : (
								<span className='text-success fw-semibold'>
									Bạn đã đạt cấp bậc chiết khấu cao nhất!
								</span>
							)}
						</div>
					</CardHeader>
					<CardBody>
						<div className='mb-4'>
							<div className='progress' style={{ height: 8, borderRadius: 999 }}>
								<div
									className='progress-bar bg-primary'
									role='progressbar'
									style={{ width: `${tierProgress.percent}%` }}
									aria-valuenow={tierProgress.percent}
									aria-valuemin={0}
									aria-valuemax={100}
								/>
							</div>
						</div>

						<div className='row g-3'>
							{tiers.map((t) => {
								const isCurrent = currentUser?.tier === t.key;
								const unlocked =
									Number(currentUser?.total_deposited || 0) >= t.minDeposit;
								return (
									<div className='col-sm-6 col-xl-3' key={t.key}>
										<div
											className={`s88-tier-card h-100 ${
												isCurrent ? 'is-current' : ''
											}`}>
											<div className='d-flex justify-content-between align-items-center mb-2'>
												<span className='fw-bold fs-6'>{t.label}</span>
												{isCurrent ? (
													<span className='badge bg-primary rounded-pill'>
														Hiện tại
													</span>
												) : unlocked ? (
													<Icon
														icon='CheckCircle'
														size='sm'
														color='success'
													/>
												) : (
													<Icon icon='LockOpen' size='sm' color='light' />
												)}
											</div>
											<div className='h3 fw-bold text-primary mb-2'>
												Giảm {t.discountPercent}%
											</div>
											<div className='small text-muted'>
												Tổng nạp tích lũy:{' '}
												<strong className='text-body'>
													{formatVnd(t.minDeposit)}
												</strong>
											</div>
										</div>
									</div>
								);
							})}
						</div>
					</CardBody>
				</Card>
			</Page>
		</PageWrapper>
	);
};

export default ProfilePage;

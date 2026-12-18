import React, { useContext, useEffect, useState } from 'react';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, { CardBody, CardHeader, CardLabel, CardTitle } from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Input from '../../components/bootstrap/forms/Input';
import Spinner from '../../components/bootstrap/Spinner';
import showNotification from '../../components/extras/showNotification';
import AuthContext from '../../contexts/authContext';
import {
	apiRequest,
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

const ProfilePage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const [tiers, setTiers] = useState<ITierInfo[]>(FALLBACK_TIERS);

	useEffect(() => {
		apiRequest<{ tiers: ITierInfo[] }>('/api/public/overview')
			.then((res) => {
				if (res.tiers && res.tiers.length > 0) setTiers(res.tiers);
			})
			.catch(() => {});
	}, []);

	const [fullName, setFullName] = useState<string>(currentUser?.full_name || '');
	const [phone, setPhone] = useState<string>(currentUser?.phone || '');
	const [savingProfile, setSavingProfile] = useState<boolean>(false);

	useEffect(() => {
		if (currentUser) {
			setFullName(currentUser.full_name || '');
			setPhone(currentUser.phone || '');
		}
	}, [currentUser]);

	const [currentPassword, setCurrentPassword] = useState<string>('');
	const [newPassword, setNewPassword] = useState<string>('');
	const [confirmPassword, setConfirmPassword] = useState<string>('');
	const [savingPass, setSavingPass] = useState<boolean>(false);

	const handleSaveProfile = async (e: React.FormEvent) => {
		e.preventDefault();
		setSavingProfile(true);
		try {
			const res = await apiRequest<{ user: ISmmUser }>('/api/auth/profile', {
				method: 'PUT',
				body: { full_name: fullName.trim(), phone: phone.trim() },
			});
			setCurrentUser(res.user);
			showNotification('Cập nhật thành công', 'Thông tin hồ sơ đã được lưu.', 'success');
		} catch (err: any) {
			showNotification('Lỗi cập nhật', err.message, 'danger');
		} finally {
			setSavingProfile(false);
		}
	};

	const handleChangePassword = async (e: React.FormEvent) => {
		e.preventDefault();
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

	return (
		<PageWrapper title='Tài khoản & Cấp bậc'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='ManageAccounts' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Quản lý tài khoản & Cấp bậc ưu đãi</div>
						<div className='small text-muted'>
							Tài khoản: <strong>@{currentUser?.username}</strong> • Ngày tạo:{' '}
							{formatDateTime(currentUser?.created_at)}
						</div>
					</div>
				</SubHeaderLeft>
			</SubHeader>

			<Page>
				<div className='row g-4 mb-4'>
					<div className='col-lg-6'>
						<Card stretch className='border-0 shadow-sm mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel icon='ManageAccounts' iconColor='primary'>
									<CardTitle>Thông tin cá nhân</CardTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<form onSubmit={handleSaveProfile} className='row g-3'>
									<div className='col-sm-6'>
										<label
											htmlFor='prof-user'
											className='form-label small fw-bold'>
											Tên đăng nhập
										</label>
										<Input
											id='prof-user'
											readOnly
											value={currentUser?.username || ''}
										/>
									</div>
									<div className='col-sm-6'>
										<label
											htmlFor='prof-email'
											className='form-label small fw-bold'>
											Email
										</label>
										<Input
											id='prof-email'
											readOnly
											value={currentUser?.email || ''}
										/>
									</div>
									<div className='col-12'>
										<label
											htmlFor='prof-name'
											className='form-label small fw-bold'>
											Họ và tên
										</label>
										<Input
											id='prof-name'
											value={fullName}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setFullName(e.target.value)
											}
											required
										/>
									</div>
									<div className='col-12'>
										<label
											htmlFor='prof-phone'
											className='form-label small fw-bold'>
											Số điện thoại / Zalo
										</label>
										<Input
											id='prof-phone'
											value={phone}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setPhone(e.target.value)
											}
										/>
									</div>
									<div className='col-12'>
										<Button
											type='submit'
											color='primary'
											icon='Check'
											isDisable={savingProfile}>
											{savingProfile && <Spinner isSmall inButton isGrow />}
											Lưu thay đổi
										</Button>
									</div>
								</form>
							</CardBody>
						</Card>
					</div>

					<div className='col-lg-6'>
						<Card stretch className='border-0 shadow-sm mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Security' iconColor='warning'>
									<CardTitle>Đổi mật khẩu</CardTitle>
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
										<Input
											id='pass-cur'
											type='password'
											value={currentPassword}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setCurrentPassword(e.target.value)
											}
											required
										/>
									</div>
									<div className='col-sm-6'>
										<label
											htmlFor='pass-new'
											className='form-label small fw-bold'>
											Mật khẩu mới
										</label>
										<Input
											id='pass-new'
											type='password'
											value={newPassword}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setNewPassword(e.target.value)
											}
											required
										/>
									</div>
									<div className='col-sm-6'>
										<label
											htmlFor='pass-confirm'
											className='form-label small fw-bold'>
											Xác nhận mật khẩu mới
										</label>
										<Input
											id='pass-confirm'
											type='password'
											value={confirmPassword}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setConfirmPassword(e.target.value)
											}
											required
										/>
									</div>
									<div className='col-12'>
										<Button
											type='submit'
											color='warning'
											icon='VpnKey'
											isDisable={savingPass}>
											{savingPass && <Spinner isSmall inButton isGrow />}
											Cập nhật mật khẩu
										</Button>
									</div>
								</form>
							</CardBody>
						</Card>
					</div>
				</div>

				{/* Tier Roadmap */}
				<Card className='border-0 shadow-sm'>
					<CardHeader borderSize={1}>
						<CardLabel icon='Star' iconColor='warning'>
							<CardTitle>Chính sách Cấp bậc & Chiết khấu tự động</CardTitle>
						</CardLabel>
					</CardHeader>
					<CardBody>
						<div className='row g-3'>
							{tiers.map((t) => {
								const isCurrent = currentUser?.tier === t.key;
								return (
									<div className='col-sm-6 col-xl-3' key={t.key}>
										<div
											className={`p-4 rounded-3 h-100 border ${
												isCurrent
													? 'border-primary border-2 bg-l10-primary'
													: `bg-l10-${t.color}`
											}`}>
											<div className='d-flex justify-content-between align-items-center mb-2'>
												<span className='fw-bold fs-5'>{t.label}</span>
												{isCurrent && (
													<span className='badge bg-primary'>
														Hiện tại
													</span>
												)}
											</div>
											<div className='h3 fw-bold text-primary mb-2'>
												Giảm {t.discountPercent}%
											</div>
											<div className='small text-muted'>
												Tổng nạp tích lũy:{' '}
												<strong>{formatVnd(t.minDeposit)}</strong>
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

import React, { useCallback, useEffect, useState } from 'react';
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
import showNotification from '../../../components/extras/showNotification';
import { apiRequest, BANK_OPTIONS, buildVietQrUrl, formatVnd } from '../../../services/api';

interface ISystemSettings {
	site_name: string;
	site_tagline: string;
	provider_api_url: string;
	provider_api_key_masked: string;
	has_provider_key: boolean;
	provider_mode: 'demo' | 'live';
	provider_currency: 'VND' | 'USD';
	usd_to_vnd: number;
	default_markup_percent: number;
	bank_id: string;
	bank_name: string;
	bank_account_no: string;
	bank_account_name: string;
	deposit_prefix: string;
	deposit_bonus_percent: number;
	deposit_min_amount: number;
	support_zalo: string;
	support_telegram: string;
	support_facebook: string;
	support_hours: string;
}

const AdminProviderPage = () => {
	const [settings, setSettings] = useState<ISystemSettings | null>(null);
	const [newApiKey, setNewApiKey] = useState<string>('');
	const [loading, setLoading] = useState<boolean>(true);
	const [saving, setSaving] = useState<boolean>(false);
	const [testing, setTesting] = useState<boolean>(false);
	const [syncing, setSyncing] = useState<boolean>(false);
	const [providerBalance, setProviderBalance] = useState<string>('');

	const loadSettings = useCallback(async () => {
		try {
			const res = await apiRequest<{ settings: ISystemSettings }>('/api/admin/provider');
			setSettings(res.settings);
		} catch (err: any) {
			showNotification('Lỗi tải cấu hình', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadSettings();
	}, [loadSettings]);

	const updateField = <K extends keyof ISystemSettings>(key: K, value: ISystemSettings[K]) => {
		setSettings((prev) => (prev ? { ...prev, [key]: value } : prev));
	};

	const handleSave = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!settings) return;
		setSaving(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/provider', {
				method: 'PUT',
				body: {
					...settings,
					provider_api_key: newApiKey.trim() || undefined,
				},
			});
			showNotification('Lưu cấu hình thành công', res.message, 'success');
			setNewApiKey('');
			await loadSettings();
		} catch (err: any) {
			showNotification('Lỗi lưu cấu hình', err.message, 'danger');
		} finally {
			setSaving(false);
		}
	};

	const handleTestConnection = async () => {
		setTesting(true);
		try {
			const res = await apiRequest<{
				mode: string;
				balance: string;
				currency: string;
				message: string;
			}>('/api/admin/provider/test', { method: 'POST' });
			setProviderBalance(
				`${Number(res.balance).toLocaleString('vi-VN')} ${
					res.currency
				} (${res.mode.toUpperCase()})`,
			);
			showNotification('Kiểm tra API nguồn', res.message, 'success');
		} catch (err: any) {
			showNotification('Kiểm tra API thất bại', err.message, 'danger');
		} finally {
			setTesting(false);
		}
	};

	const handleSyncServices = async () => {
		if (!settings) return;
		setSyncing(true);
		try {
			const res = await apiRequest<{
				total: number;
				created: number;
				updated: number;
				message: string;
			}>('/api/admin/provider/sync', {
				method: 'POST',
				body: {
					markup_percent: settings.default_markup_percent,
					usd_to_vnd: settings.usd_to_vnd,
					provider_currency: settings.provider_currency,
				},
			});
			showNotification('Đồng bộ dịch vụ Baostar thành công', res.message, 'success');
		} catch (err: any) {
			showNotification('Đồng bộ thất bại', err.message, 'danger');
		} finally {
			setSyncing(false);
		}
	};

	return (
		<PageWrapper requireAdmin title='Kết nối API Nguồn Baostar & VietQR'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='SyncAlt' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>
							Kết nối API nguồn smm.baostar.net & Cấu hình VietQR
						</div>
						<div className='small text-muted'>
							API Key được lưu bảo mật hoàn toàn trong database SQLite phía server,
							không bao giờ lộ ra trình duyệt
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button
						color='info'
						isLight
						icon='Bolt'
						isDisable={testing}
						onClick={handleTestConnection}>
						{testing && <Spinner isSmall inButton isGrow />}
						Kiểm tra số dư nguồn
					</Button>
					<Button
						color='success'
						icon='Sync'
						isDisable={syncing}
						onClick={handleSyncServices}>
						{syncing && <Spinner isSmall inButton isGrow />}
						Đồng bộ dịch vụ Baostar
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{loading || !settings ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : (
					<form onSubmit={handleSave}>
						<div className='row g-4 mb-4'>
							{/* Left: Baostar API V2 Configuration */}
							<div className='col-lg-7'>
								<Card stretch className='border-0 shadow-sm mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='SyncAlt' iconColor='primary'>
											<CardTitle>
												1. Kết nối API V2 (smm.baostar.net)
											</CardTitle>
											<CardSubTitle>
												Lấy API Key tại mục Cài đặt tài khoản trên
												smm.baostar.net rồi dán vào đây
											</CardSubTitle>
										</CardLabel>
									</CardHeader>
									<CardBody className='row g-3'>
										<div className='col-12'>
											<label
												htmlFor='api-url'
												className='form-label small fw-bold'>
												API Endpoint URL
											</label>
											<Input
												id='api-url'
												value={settings.provider_api_url}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													updateField('provider_api_url', e.target.value)
												}
											/>
										</div>

										<div className='col-12'>
											<label
												htmlFor='api-key'
												className='form-label small fw-bold'>
												API Key nguồn Baostar{' '}
												{settings.has_provider_key && (
													<span className='badge bg-l10-success text-success ms-2'>
														Đã lưu: {settings.provider_api_key_masked}
													</span>
												)}
											</label>
											<Input
												id='api-key'
												type='password'
												placeholder={
													settings.has_provider_key
														? 'Để trống nếu giữ nguyên Key hiện tại, hoặc dán Key mới...'
														: 'Dán API Key từ smm.baostar.net vào đây...'
												}
												value={newApiKey}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setNewApiKey(e.target.value)}
											/>
										</div>

										<div className='col-sm-6'>
											<label
												htmlFor='prov-mode'
												className='form-label small fw-bold'>
												Chế độ vận hành đặt đơn
											</label>
											<select
												id='prov-mode'
												className='form-select'
												value={settings.provider_mode}
												onChange={(e) =>
													updateField(
														'provider_mode',
														e.target.value as 'demo' | 'live',
													)
												}>
												<option value='demo'>
													Chế độ Demo (Mô phỏng, không trừ tiền thật)
												</option>
												<option value='live'>
													Chế độ Live (Đặt đơn thật qua smm.baostar.net)
												</option>
											</select>
										</div>

										<div className='col-sm-6'>
											<label
												htmlFor='prov-markup'
												className='form-label small fw-bold'>
												% Lợi nhuận cộng thêm mặc định
											</label>
											<Input
												id='prov-markup'
												type='number'
												min={0}
												max={500}
												value={settings.default_markup_percent}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													updateField(
														'default_markup_percent',
														Number(e.target.value),
													)
												}
											/>
										</div>

										<div className='col-sm-6'>
											<label
												htmlFor='prov-currency'
												className='form-label small fw-bold'>
												Đơn vị giá trả về từ nguồn
											</label>
											<select
												id='prov-currency'
												className='form-select'
												value={settings.provider_currency}
												onChange={(e) =>
													updateField(
														'provider_currency',
														e.target.value as 'VND' | 'USD',
													)
												}>
												<option value='VND'>VND (Việt Nam Đồng)</option>
												<option value='USD'>
													USD (Tự nhân tỉ giá sang VNĐ)
												</option>
											</select>
										</div>

										<div className='col-sm-6'>
											<label
												htmlFor='prov-rate'
												className='form-label small fw-bold'>
												Tỉ giá quy đổi 1 USD → VNĐ
											</label>
											<Input
												id='prov-rate'
												type='number'
												value={settings.usd_to_vnd}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													updateField(
														'usd_to_vnd',
														Number(e.target.value),
													)
												}
											/>
										</div>

										{providerBalance && (
											<div className='col-12'>
												<div className='alert alert-success mb-0 d-flex align-items-center'>
													<Icon
														icon='AccountBalanceWallet'
														className='me-2'
													/>
													<span>
														Số dư nguồn hiện tại:{' '}
														<strong>{providerBalance}</strong>
													</span>
												</div>
											</div>
										)}
									</CardBody>
								</Card>
							</div>

							{/* Right: VietQR Bank Config + Preview */}
							<div className='col-lg-5'>
								<Card stretch className='border-0 shadow-sm mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='QrCode2' iconColor='success'>
											<CardTitle>2. Cấu hình Ngân hàng VietQR</CardTitle>
										</CardLabel>
									</CardHeader>
									<CardBody className='row g-3'>
										<div className='col-12'>
											<label
												htmlFor='bank-select'
												className='form-label small fw-bold'>
												Ngân hàng nhận tiền
											</label>
											<select
												id='bank-select'
												className='form-select'
												value={settings.bank_id}
												onChange={(e) => {
													const b = BANK_OPTIONS.find(
														(x) => x.id === e.target.value,
													);
													updateField('bank_id', e.target.value);
													if (b) updateField('bank_name', b.name);
												}}>
												{BANK_OPTIONS.map((b) => (
													<option key={b.id} value={b.id}>
														{b.id} — {b.name}
													</option>
												))}
											</select>
										</div>

										<div className='col-sm-6'>
											<label
												htmlFor='bank-no'
												className='form-label small fw-bold'>
												Số tài khoản
											</label>
											<Input
												id='bank-no'
												value={settings.bank_account_no}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => updateField('bank_account_no', e.target.value)}
											/>
										</div>

										<div className='col-sm-6'>
											<label
												htmlFor='bank-owner'
												className='form-label small fw-bold'>
												Tên chủ tài khoản
											</label>
											<Input
												id='bank-owner'
												value={settings.bank_account_name}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													updateField('bank_account_name', e.target.value)
												}
											/>
										</div>

										<div className='col-sm-4'>
											<label
												htmlFor='dep-prefix'
												className='form-label small fw-bold'>
												Cú pháp nạp
											</label>
											<Input
												id='dep-prefix'
												value={settings.deposit_prefix}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => updateField('deposit_prefix', e.target.value)}
											/>
										</div>

										<div className='col-sm-4'>
											<label
												htmlFor='dep-bonus'
												className='form-label small fw-bold'>
												Thưởng nạp (%)
											</label>
											<Input
												id='dep-bonus'
												type='number'
												min={0}
												max={100}
												value={settings.deposit_bonus_percent}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													updateField(
														'deposit_bonus_percent',
														Number(e.target.value),
													)
												}
											/>
										</div>

										<div className='col-sm-4'>
											<label
												htmlFor='dep-min'
												className='form-label small fw-bold'>
												Nạp tối thiểu
											</label>
											<Input
												id='dep-min'
												type='number'
												step={10000}
												value={settings.deposit_min_amount}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													updateField(
														'deposit_min_amount',
														Number(e.target.value),
													)
												}
											/>
										</div>

										<div className='col-12 text-center pt-2'>
											<div className='small text-muted mb-2'>
												Xem trước mã VietQR ({formatVnd(100000)} •{' '}
												{settings.deposit_prefix} DEMO):
											</div>
											<img
												src={buildVietQrUrl(
													settings.bank_id,
													settings.bank_account_no,
													settings.bank_account_name,
													100000,
													`${settings.deposit_prefix} DEMO`,
												)}
												alt='Preview VietQR'
												className='rounded-3 border bg-white p-2'
												style={{ maxWidth: 160 }}
											/>
										</div>
									</CardBody>
								</Card>
							</div>
						</div>

						<div className='d-flex justify-content-end'>
							<Button
								type='submit'
								color='primary'
								size='lg'
								icon='CheckCircle'
								className='px-5 fw-bold'
								isDisable={saving}>
								{saving && <Spinner isSmall inButton isGrow />}
								Lưu toàn bộ cấu hình
							</Button>
						</div>
					</form>
				)}
			</Page>
		</PageWrapper>
	);
};

export default AdminProviderPage;

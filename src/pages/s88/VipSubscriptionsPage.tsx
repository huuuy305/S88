import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, {
	CardBody,
	CardHeader,
	CardLabel,
	CardSubTitle,
	CardTitle,
} from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Input from '../../components/bootstrap/forms/Input';
import Spinner from '../../components/bootstrap/Spinner';
import showNotification from '../../components/extras/showNotification';
import AuthContext from '../../contexts/authContext';
import useDarkMode from '../../hooks/useDarkMode';
import { SmmHubTabs } from '../../components/s88/SmmHubTabs';
import BrandLogo from '../../components/s88/BrandLogo';
import {
	apiRequest,
	formatDateTime,
	formatNumber,
	formatVnd,
	getPlatformMeta,
	ISmmService,
	ISmmUser,
	IVipSubscription,
} from '../../services/api';

const REACTION_OPTIONS = [
	{ key: 'like', label: '👍 Like' },
	{ key: 'love', label: '❤️ Love' },
	{ key: 'care', label: '🥰 Care' },
	{ key: 'haha', label: '😂 Haha' },
	{ key: 'wow', label: '😮 Wow' },
	{ key: 'sad', label: '😢 Sad' },
	{ key: 'angry', label: '😡 Angry' },
];

const DURATION_OPTIONS = [7, 15, 30, 60, 90];

const VipSubscriptionsPage = () => {
	const navigate = useNavigate();
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const { darkModeStatus } = useDarkMode();

	const [services, setServices] = useState<ISmmService[]>([]);
	const [subs, setSubs] = useState<IVipSubscription[]>([]);
	const [vipDiscountPct, setVipDiscountPct] = useState<number>(10);
	const [loading, setLoading] = useState<boolean>(true);
	const [submitting, setSubmitting] = useState<boolean>(false);
	const [busyId, setBusyId] = useState<number | null>(null);

	// Form state
	const [platform, setPlatform] = useState<string>('facebook');
	const [serviceId, setServiceId] = useState<number>(0);
	const [targetLabel, setTargetLabel] = useState<string>('');
	const [targetLink, setTargetLink] = useState<string>('');
	const [postsPerDay, setPostsPerDay] = useState<number>(5);
	const [qtyPerPost, setQtyPerPost] = useState<number>(100);
	const [durationDays, setDurationDays] = useState<number>(30);
	const [selectedReaction, setSelectedReaction] = useState<string>('like');
	const [note, setNote] = useState<string>('');

	const loadData = useCallback(async () => {
		setLoading(true);
		try {
			const [svcRes, subRes] = await Promise.all([
				apiRequest<{ services: ISmmService[] }>('/api/services'),
				apiRequest<{ subscriptions: IVipSubscription[]; vip_discount_percent?: number }>(
					'/api/growth/subscriptions',
				),
			]);
			const list = svcRes.services || [];
			setServices(list);
			setSubs(subRes.subscriptions || []);
			if (subRes.vip_discount_percent !== undefined) {
				setVipDiscountPct(Number(subRes.vip_discount_percent));
			}
			if (list.length > 0) {
				const fbFirst = list.find((s) => s.platform === 'facebook') || list[0];
				setServiceId((prev) => prev || fbFirst.id);
				setPlatform(fbFirst.platform);
			}
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu gói VIP', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadData();
	}, [loadData]);

	const filteredServices = useMemo(() => {
		const list = services.filter((s) => s.platform === platform);
		return list.length > 0 ? list : services;
	}, [services, platform]);

	const activeService = useMemo(
		() => filteredServices.find((s) => s.id === serviceId) || filteredServices[0] || null,
		[filteredServices, serviceId],
	);

	const totalQty = Math.max(1, postsPerDay) * Math.max(20, qtyPerPost) * durationDays;
	const bundleUnitRate = activeService
		? Math.max(100, Math.round((activeService.effective_rate * (100 - vipDiscountPct)) / 100))
		: 0;
	const totalCharge = activeService
		? Math.max(1, Math.round((bundleUnitRate * totalQty) / 1000))
		: 0;
	const remainingBalance = (currentUser?.balance || 0) - totalCharge;
	const isMaint = activeService?.service_status === 'maintenance';

	const selectSingleReaction = (key: string) => {
		setSelectedReaction(key);
	};

	const handleSubscribe = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!activeService) return;
		if (!targetLink.trim()) {
			showNotification(
				'Thiếu đường dẫn',
				'Vui lòng nhập Link Profile / Fanpage / Kênh.',
				'warning',
			);
			return;
		}
		if (remainingBalance < 0) {
			showNotification('Số dư không đủ', 'Vui lòng nạp thêm vào Tài khoản chính.', 'danger');
			return;
		}
		setSubmitting(true);
		try {
			const res = await apiRequest<{
				subscription: IVipSubscription;
				user: ISmmUser;
				message: string;
			}>('/api/growth/subscriptions', {
				method: 'POST',
				body: {
					service_id: activeService.id,
					target_label: targetLabel.trim(),
					target_link: targetLink.trim(),
					posts_per_day: postsPerDay,
					qty_per_post: qtyPerPost,
					duration_days: durationDays,
					reactions: selectedReaction,
					note: note.trim(),
				},
			});
			if (res.user) setCurrentUser(res.user);
			showNotification('Kích hoạt gói VIP thành công', res.message, 'success');
			setTargetLabel('');
			setTargetLink('');
			setNote('');
			await loadData();
		} catch (err: any) {
			showNotification('Lỗi đăng ký VIP', err.message, 'danger');
		} finally {
			setSubmitting(false);
		}
	};

	const handleToggleStatus = async (sub: IVipSubscription) => {
		setBusyId(sub.id);
		try {
			const next = sub.status === 'active' ? 'paused' : 'active';
			const res = await apiRequest<{ subscription: IVipSubscription; message: string }>(
				`/api/growth/subscriptions/${sub.id}/status`,
				{ method: 'PATCH', body: { status: next } },
			);
			setSubs((prev) => prev.map((x) => (x.id === sub.id ? res.subscription : x)));
			showNotification('Cập nhật gói VIP', res.message, 'info');
		} catch (err: any) {
			showNotification('Lỗi cập nhật', err.message, 'danger');
		} finally {
			setBusyId(null);
		}
	};

	const handleRenew = async (sub: IVipSubscription) => {
		setBusyId(sub.id);
		try {
			const res = await apiRequest<{
				subscription: IVipSubscription;
				user: ISmmUser;
				message: string;
			}>(`/api/growth/subscriptions/${sub.id}/renew`, {
				method: 'POST',
				body: { days: 30 },
			});
			if (res.user) setCurrentUser(res.user);
			setSubs((prev) => prev.map((x) => (x.id === sub.id ? res.subscription : x)));
			showNotification('Gia hạn VIP thành công', res.message, 'success');
		} catch (err: any) {
			showNotification('Không thể gia hạn', err.message, 'danger');
		} finally {
			setBusyId(null);
		}
	};

	return (
		<PageWrapper title='Gói VIP Tự động theo tháng'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='Stars' size='2x' color='warning' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>
							Gói VIP Tự Động Theo Tháng (Auto-Like / Auto-View)
						</div>
						<div className='small text-muted'>
							Cài 1 lần duy nhất - mỗi khi đăng bài/video mới hệ thống tự bơm tương
							tác tự động + Giảm thêm {vipDiscountPct}% giá gói tháng!
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<span className='badge bg-l10-warning text-warning px-3 py-2 rounded-pill'>
						Giảm thêm -{vipDiscountPct}% so với đặt lẻ
					</span>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<SmmHubTabs />
				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : (
					<div className='row g-4'>
						{/* Left: Subscription Configurator */}
						<div className='col-lg-6'>
							<Card className='border-0 shadow-sm'>
								<CardHeader borderSize={1}>
									<CardLabel icon='AutoAwesome' iconColor='primary'>
										<CardTitle>Đăng ký gói VIP tự động mới</CardTitle>
										<CardSubTitle>
											Phù hợp Fanpage bán hàng, KOL, TikToker đăng bài thường
											xuyên
										</CardSubTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<form onSubmit={handleSubscribe} className='row g-3'>
										<div className='col-12'>
											<div className='small fw-bold mb-2'>
												1. Chọn nền tảng
											</div>
											<div className='d-flex flex-wrap gap-2'>
												{['facebook', 'tiktok', 'instagram', 'youtube'].map(
													(pKey) => {
														const pm = getPlatformMeta(pKey);
														const active = platform === pKey;
														return (
															<button
																key={pKey}
																type='button'
																className={`s88-platform-chip is-sm ${
																	active ? 'is-active' : ''
																}`}
																onClick={() => {
																	setPlatform(pKey);
																	const first = services.find(
																		(s) => s.platform === pKey,
																	);
																	if (first)
																		setServiceId(first.id);
																}}>
																<BrandLogo brand={pKey} size={20} />
																<span>{pm.label}</span>
															</button>
														);
													},
												)}
											</div>
										</div>

										<div className='col-12'>
											<label
												htmlFor='vip-svc'
												className='form-label small fw-bold'>
												2. Chọn gói dịch vụ tự động bơm cho mỗi bài mới
											</label>
											<select
												id='vip-svc'
												className='form-select'
												value={activeService?.id || ''}
												onChange={(e) =>
													setServiceId(Number(e.target.value))
												}>
												{filteredServices.map((s) => (
													<option key={s.id} value={s.id}>
														#{s.provider_service_id} - {s.name} (
														{formatVnd(
															Math.round(
																(s.effective_rate *
																	(100 - vipDiscountPct)) /
																	100,
															),
														)}
														/1k VIP)
														{s.service_status === 'maintenance'
															? ' [🔴 BẢO TRÌ]'
															: s.service_status === 'slow'
															? ' [🟡 CHẬM]'
															: ''}
													</option>
												))}
											</select>
										</div>

										<div className='col-sm-5'>
											<label
												htmlFor='vip-label'
												className='form-label small fw-bold'>
												Tên gợi nhớ (Fanpage/Kênh)
											</label>
											<Input
												id='vip-label'
												placeholder='VD: Fanpage Mỹ Phẩm A'
												value={targetLabel}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setTargetLabel(e.target.value)}
											/>
										</div>
										<div className='col-sm-7'>
											<label
												htmlFor='vip-link'
												className='form-label small fw-bold'>
												3. Link Profile / Fanpage / Kênh (hoặc UID)
											</label>
											<Input
												id='vip-link'
												placeholder='https://www.facebook.com/... hoặc @username'
												value={targetLink}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setTargetLink(e.target.value)}
												required
											/>
										</div>

										<div className='col-sm-4'>
											<label
												htmlFor='vip-posts'
												className='form-label small fw-bold'>
												Số bài tối đa / ngày
											</label>
											<Input
												id='vip-posts'
												type='number'
												min={1}
												max={30}
												value={postsPerDay}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setPostsPerDay(Number(e.target.value))}
												required
											/>
										</div>
										<div className='col-sm-4'>
											<label
												htmlFor='vip-qty'
												className='form-label small fw-bold'>
												Số lượng / bài mới
											</label>
											<Input
												id='vip-qty'
												type='number'
												min={20}
												max={20000}
												step={50}
												value={qtyPerPost}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setQtyPerPost(Number(e.target.value))}
												required
											/>
										</div>
										<div className='col-sm-4'>
											<label
												htmlFor='vip-days'
												className='form-label small fw-bold'>
												Thời hạn gói (Ngày)
											</label>
											<select
												id='vip-days'
												className='form-select'
												value={durationDays}
												onChange={(e) =>
													setDurationDays(Number(e.target.value))
												}>
												{DURATION_OPTIONS.map((d) => (
													<option key={d} value={d}>
														{d} ngày {d >= 30 ? '(Phổ biến)' : ''}
													</option>
												))}
											</select>
										</div>

										{platform === 'facebook' && (
											<div className='col-12'>
												<div className='small fw-bold mb-1'>
													Chọn 1 cảm xúc chạy cho bài viết (Facebook):
												</div>
												<div className='d-flex flex-wrap gap-2'>
													{REACTION_OPTIONS.map((r) => {
														const on = selectedReaction === r.key;
														return (
															<Button
																key={r.key}
																size='sm'
																color={on ? 'primary' : 'light'}
																isLight={!on}
																onClick={() =>
																	selectSingleReaction(r.key)
																}>
																{r.label}
															</Button>
														);
													})}
												</div>
											</div>
										)}

										<div className='col-12'>
											<label
												htmlFor='vip-note'
												className='form-label small fw-semibold'>
												Ghi chú (tùy chọn)
											</label>
											<Input
												id='vip-note'
												placeholder='VD: Chạy đều trong khung giờ 8h - 22h...'
												value={note}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setNote(e.target.value)}
											/>
										</div>

										<div className='col-12'>
											<div
												className={classNames('p-3 rounded-3', {
													'bg-l10-primary': !darkModeStatus,
													'bg-lo10-primary': darkModeStatus,
												})}>
												<div className='d-flex justify-content-between small mb-1'>
													<span className='text-muted'>
														Tổng lượt dự kiến ({postsPerDay} bài ×{' '}
														{formatNumber(qtyPerPost)} × {durationDays}{' '}
														ngày):
													</span>
													<span className='fw-bold'>
														{formatNumber(totalQty)} lượt
													</span>
												</div>
												<div className='d-flex justify-content-between small mb-2'>
													<span className='text-muted'>
														Đơn giá ưu đãi gói VIP (-{vipDiscountPct}%):
													</span>
													<span className='fw-semibold text-success'>
														{formatVnd(bundleUnitRate)} / 1.000
													</span>
												</div>
												<hr className='my-2' />
												<div className='d-flex justify-content-between align-items-center'>
													<span className='fw-bold'>
														Tổng thanh toán trọn gói:
													</span>
													<span className='fs-3 fw-bold text-primary'>
														{formatVnd(totalCharge)}
													</span>
												</div>
												{remainingBalance < 0 && (
													<div className='small text-danger fw-semibold mt-1 text-end'>
														Thiếu{' '}
														{formatVnd(Math.abs(remainingBalance))} để
														kích hoạt gói VIP này
													</div>
												)}
											</div>
										</div>

										<div className='col-12'>
											<div className='d-flex gap-2'>
												<Button
													type='submit'
													color={isMaint ? 'danger' : 'primary'}
													size='lg'
													icon={isMaint ? 'Block' : 'WorkspacePremium'}
													className='flex-grow-1 fw-bold py-3'
													isDisable={
														submitting ||
														isMaint ||
														remainingBalance < 0
													}>
													{submitting && (
														<Spinner isSmall inButton isGrow />
													)}
													{isMaint
														? 'Server đang bảo trì - Chọn Server khác'
														: `Kích hoạt gói VIP ngay (${formatVnd(
																totalCharge,
														  )})`}
												</Button>
												{remainingBalance < 0 && (
													<Button
														color='success'
														size='lg'
														icon='QrCode2'
														className='fw-bold px-4'
														onClick={() => navigate('/deposit')}>
														Nạp tiền
													</Button>
												)}
											</div>
										</div>
									</form>
								</CardBody>
							</Card>
						</div>

						{/* Right: My Active & Past VIP Subscriptions */}
						<div className='col-lg-6'>
							<Card stretch className='border-0 shadow-sm mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='ListAlt' iconColor='success'>
										<CardTitle>Gói VIP đang quản lý ({subs.length})</CardTitle>
										<CardSubTitle>
											Tạm dừng, bật lại hoặc gia hạn thêm 30 ngày chỉ bằng 1
											chạm
										</CardSubTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									{subs.length === 0 ? (
										<div className='text-center py-5 text-muted small'>
											Bạn chưa đăng ký gói VIP tự động nào. Điền thông tin ở
											cột bên trái để cài đặt chạy tự động cho Fanpage / Kênh
											ngay!
										</div>
									) : (
										<div className='d-flex flex-column gap-3'>
											{subs.map((s) => {
												const maxPosts = s.posts_per_day * s.duration_days;
												const pct =
													maxPosts > 0
														? Math.min(
																100,
																Math.round(
																	(s.posts_delivered / maxPosts) *
																		100,
																),
														  )
														: 0;
												return (
													<div
														key={s.id}
														className='p-3 rounded-3 border'>
														<div className='d-flex justify-content-between align-items-start gap-2 mb-2'>
															<div>
																<div className='fw-bold d-flex align-items-center gap-2'>
																	<BrandLogo
																		brand={s.platform}
																		size={22}
																	/>
																	<span>
																		#{s.id} - {s.target_label}
																	</span>
																</div>
																<div
																	className='small text-muted text-truncate'
																	style={{ maxWidth: 320 }}>
																	{s.target_link}
																</div>
															</div>
															<span
																className={`badge ${
																	s.status === 'active'
																		? 'bg-l10-success text-success'
																		: s.status === 'paused'
																		? 'bg-l10-warning text-warning'
																		: 'bg-l10-danger text-danger'
																}`}>
																{s.status === 'active'
																	? 'Đang quét tự động'
																	: s.status === 'paused'
																	? 'Tạm dừng'
																	: s.status}
															</span>
														</div>

														<div className='small fw-semibold mb-1'>
															{s.service_name}
														</div>
														<div className='small text-muted mb-2'>
															Định mức:{' '}
															<strong>
																{s.posts_per_day} bài/ngày ×{' '}
																{formatNumber(s.qty_per_post)} lượt
															</strong>{' '}
															• Hết hạn:{' '}
															<strong>
																{formatDateTime(s.expires_at)}
															</strong>
														</div>

														<div
															className='progress mb-2'
															style={{ height: 6 }}>
															<div
																className='progress-bar bg-success'
																style={{ width: `${pct}%` }}
															/>
														</div>

														<div className='d-flex justify-content-between align-items-center flex-wrap gap-2 pt-2 border-top'>
															<span className='small text-muted'>
																Đã quét:{' '}
																<strong>
																	{s.posts_delivered}/{maxPosts}{' '}
																	bài
																</strong>{' '}
																• {formatVnd(s.total_charge)}
															</span>
															<div className='d-flex gap-1'>
																{['active', 'paused'].includes(
																	s.status,
																) && (
																	<Button
																		size='sm'
																		color={
																			s.status === 'active'
																				? 'warning'
																				: 'success'
																		}
																		isLight
																		isDisable={busyId === s.id}
																		onClick={() =>
																			handleToggleStatus(s)
																		}>
																		{s.status === 'active'
																			? 'Tạm dừng'
																			: 'Tiếp tục'}
																	</Button>
																)}
																<Button
																	size='sm'
																	color='primary'
																	isLight
																	icon='Autorenew'
																	isDisable={busyId === s.id}
																	onClick={() => handleRenew(s)}>
																	Gia hạn +30 ngày
																</Button>
															</div>
														</div>
													</div>
												);
											})}
										</div>
									)}
								</CardBody>
							</Card>
						</div>
					</div>
				)}
			</Page>
		</PageWrapper>
	);
};

export default VipSubscriptionsPage;

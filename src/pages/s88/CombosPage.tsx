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
import Modal, {
	ModalBody,
	ModalFooter,
	ModalHeader,
	ModalTitle,
} from '../../components/bootstrap/Modal';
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
	IComboOrder,
	IFreeTrialStatus,
	IServiceCombo,
	ISmmUser,
	PLATFORM_LIST,
} from '../../services/api';

const CombosPage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const { darkModeStatus } = useDarkMode();
	const navigate = useNavigate();

	const [combos, setCombos] = useState<IServiceCombo[]>([]);
	const [myOrders, setMyOrders] = useState<IComboOrder[]>([]);
	const [trial, setTrial] = useState<IFreeTrialStatus | null>(null);
	const [platformFilter, setPlatformFilter] = useState<string>('all');
	const [loading, setLoading] = useState<boolean>(true);

	// Free Trial 0đ claim state
	const [trialLink, setTrialLink] = useState<string>('');
	const [claimingTrial, setClaimingTrial] = useState<boolean>(false);

	// Combo Checkout Modal state
	const [activeCombo, setActiveCombo] = useState<IServiceCombo | null>(null);
	const [comboLink, setComboLink] = useState<string>('');
	const [comboNote, setComboNote] = useState<string>('');
	const [orderingCombo, setOrderingCombo] = useState<boolean>(false);

	const loadAll = useCallback(async () => {
		setLoading(true);
		try {
			const [cbRes, ordRes, trRes] = await Promise.all([
				apiRequest<{ combos: IServiceCombo[] }>('/api/combos'),
				apiRequest<{ orders: IComboOrder[] }>('/api/combos/my-orders'),
				apiRequest<{ trial: IFreeTrialStatus }>('/api/combos/trial/status'),
			]);
			setCombos(cbRes.combos || []);
			setMyOrders(ordRes.orders || []);
			setTrial(trRes.trial || null);
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu Combo', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadAll();
	}, [loadAll]);

	const filteredCombos = useMemo(() => {
		if (platformFilter === 'all') return combos;
		return combos.filter((c) => c.platform === platformFilter);
	}, [combos, platformFilter]);

	const handleClaimFreeTrial = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!trialLink.trim()) {
			showNotification(
				'Thiếu đường dẫn',
				'Vui lòng dán link bài viết / video cần chạy thử.',
				'warning',
			);
			return;
		}
		setClaimingTrial(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/combos/trial/claim', {
				method: 'POST',
				body: { link: trialLink.trim() },
			});
			showNotification('Nhận Dùng thử 0đ thành công!', res.message, 'success');
			setTrialLink('');
			await loadAll();
		} catch (err: any) {
			showNotification('Không thể nhận Dùng thử 0đ', err.message, 'danger');
		} finally {
			setClaimingTrial(false);
		}
	};

	const handlePlaceCombo = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!activeCombo) return;
		if (!comboLink.trim()) {
			showNotification(
				'Thiếu link',
				'Vui lòng nhập link bài viết / video / kênh.',
				'warning',
			);
			return;
		}
		if ((currentUser?.balance || 0) < activeCombo.effective_price) {
			showNotification(
				'Số dư không đủ',
				'Vui lòng nạp thêm tiền qua VietQR hoặc USDT.',
				'danger',
			);
			return;
		}
		setOrderingCombo(true);
		try {
			const res = await apiRequest<{ user: ISmmUser; message: string }>(
				`/api/combos/${activeCombo.id}/order`,
				{
					method: 'POST',
					body: {
						link: comboLink.trim(),
						note: comboNote.trim(),
					},
				},
			);
			if (res.user) setCurrentUser(res.user);
			showNotification('Đặt Combo 1 chạm thành công!', res.message, 'success');
			setActiveCombo(null);
			setComboLink('');
			setComboNote('');
			await loadAll();
		} catch (err: any) {
			showNotification('Đặt Combo thất bại', err.message, 'danger');
		} finally {
			setOrderingCombo(false);
		}
	};

	const comboRemainingBalance = activeCombo
		? (currentUser?.balance || 0) - activeCombo.effective_price
		: 0;

	return (
		<PageWrapper title='Combo 1 Chạm & Dùng thử 0đ'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='AutoAwesome' size='2x' color='warning' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>
							Combo 1 Chạm Theo Mục Tiêu &amp; Quà Dùng Thử 0đ
						</div>
						<div className='small text-muted'>
							Dán 1 đường link chạy đồng thời nhiều tương tác chuẩn thuật toán - tiết
							kiệm đến 15% + kiểm chứng tốc độ thật miễn phí 0đ!
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button
						color='primary'
						isLight
						icon='ReceiptLong'
						onClick={() => navigate('/orders')}>
						Xem tiến độ đơn hàng
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<SmmHubTabs />
				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : (
					<>
						{/* ==================== ZERO-RISK FREE TRIAL 0đ BANNER ==================== */}
						{trial?.enabled && trial.service && (
							<Card className='mb-4 overflow-hidden'>
								<div className='s88-tribar' />
								<CardBody
									className='p-4'
									style={{
										background: darkModeStatus
											? 'linear-gradient(135deg, rgba(217, 45, 32, 0.14) 0%, rgba(14, 116, 144, 0.14) 100%)'
											: 'linear-gradient(135deg, rgba(217, 45, 32, 0.05) 0%, rgba(14, 116, 144, 0.05) 100%)',
									}}>
									<div className='row g-3 align-items-center'>
										<div className='col-lg-6'>
											<div className='d-flex align-items-center gap-2 mb-2 flex-wrap'>
												<span className='badge bg-success px-3 py-2 rounded-pill'>
													🎁 MIỄN PHÍ 0đ
												</span>
												<span className='badge bg-l10-primary text-primary px-3 py-2 rounded-pill'>
													Tặng ngay +{formatNumber(trial.quantity)} lượt
												</span>
											</div>
											<h4 className='fw-bold mb-1'>{trial.title}</h4>
											<div className='small text-muted mb-2'>
												{trial.note}
											</div>
											<div className='small fw-semibold text-primary'>
												Gói áp dụng: #{trial.service.provider_service_id} -{' '}
												{trial.service.name}
											</div>
										</div>
										<div className='col-lg-6'>
											{trial.already_claimed && trial.claim ? (
												<div className='p-3 rounded-3 bg-l10-success border border-success d-flex align-items-center justify-content-between flex-wrap gap-2'>
													<div>
														<div className='fw-bold text-success d-flex align-items-center gap-1'>
															<Icon icon='CheckCircle' size='sm' />
															Bạn đã nhận quà Dùng thử 0đ (Đơn #
															{trial.claim.order_id})!
														</div>
														<div className='small text-muted'>
															+{formatNumber(trial.claim.quantity)}{' '}
															lượt cho <code>{trial.claim.link}</code>
														</div>
													</div>
													<Button
														size='sm'
														color='success'
														icon='ReceiptLong'
														onClick={() => navigate('/orders')}>
														Xem đơn #{trial.claim.order_id}
													</Button>
												</div>
											) : (
												<form
													onSubmit={handleClaimFreeTrial}
													className='d-flex flex-column gap-2'>
													<label
														htmlFor='trial-link-input'
														className='form-label small fw-bold mb-0'>
														Dán link bài viết / video công khai để chạy
														thử 0đ ngay:
													</label>
													<div className='d-flex gap-2 flex-wrap'>
														<Input
															id='trial-link-input'
															className='flex-grow-1'
															placeholder='https://www.tiktok.com/@.../video/... hoặc link FB'
															value={trialLink}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) => setTrialLink(e.target.value)}
															required
														/>
														<Button
															type='submit'
															color='success'
															icon='Bolt'
															className='fw-bold'
															isDisable={claimingTrial}>
															{claimingTrial && (
																<Spinner isSmall inButton isGrow />
															)}
															Chạy thử 0đ ngay
														</Button>
													</div>
												</form>
											)}
										</div>
									</div>
								</CardBody>
							</Card>
						)}

						{/* ==================== PLATFORM FILTER STRIP ==================== */}
						<div className='s88-scroll-x mb-4'>
							{PLATFORM_LIST.filter(
								(p) => p.key === 'all' || combos.some((c) => c.platform === p.key),
							).map((p) => (
								<button
									key={p.key}
									type='button'
									className={`s88-platform-chip is-sm ${
										platformFilter === p.key ? 'is-active' : ''
									}`}
									onClick={() => setPlatformFilter(p.key)}>
									<BrandLogo brand={p.key} size={20} />
									<span>{p.label}</span>
								</button>
							))}
						</div>

						{/* ==================== SMART GROWTH COMBOS GRID ==================== */}
						{filteredCombos.length === 0 ? (
							<Card className='border-0 shadow-sm mb-4'>
								<CardBody className='text-center py-5 text-muted'>
									Chưa có gói Combo nào thuộc nền tảng này.
								</CardBody>
							</Card>
						) : (
							<div className='row g-4 mb-4'>
								{filteredCombos.map((cb) => {
									const pm = getPlatformMeta(cb.platform);
									return (
										<div className='col-md-6 col-xl-4' key={cb.id}>
											<Card
												stretch
												className={classNames(
													'border-0 shadow-sm mb-0 s88-card-hover',
													{ 'opacity-75': cb.has_maintenance_item },
												)}>
												<CardHeader borderSize={1} className='py-3'>
													<div className='d-flex align-items-center gap-2 min-w-0'>
														<BrandLogo brand={cb.platform} size={28} />
														<span className='fw-bold fs-6 text-truncate'>
															{pm.label} Combo
														</span>
													</div>
													<div className='d-flex gap-1 align-items-center'>
														{cb.saving_percent > 0 && (
															<span className='badge bg-l10-success text-success'>
																Tiết kiệm {cb.saving_percent}%
															</span>
														)}
														{cb.badge && (
															<span className='badge bg-l10-warning text-warning'>
																{cb.badge}
															</span>
														)}
													</div>
												</CardHeader>
												<CardBody className='d-flex flex-column justify-content-between'>
													<div>
														<h5 className='fw-bold mb-2'>{cb.name}</h5>
														<p className='small text-muted mb-3'>
															{cb.description}
														</p>

														<div
															className={classNames(
																'p-3 rounded-3 mb-3 border',
																{
																	'bg-light': !darkModeStatus,
																	'bg-dark border-secondary':
																		darkModeStatus,
																},
															)}>
															<div className='small fw-bold mb-2 text-primary'>
																Bao gồm {cb.items.length} dịch vụ
																chạy song song:
															</div>
															<ul className='list-unstyled mb-0 d-flex flex-column gap-2 small'>
																{cb.items.map((it, idx) => (
																	<li
																		key={`${it.service_id}-${idx}`}
																		className='d-flex justify-content-between align-items-start gap-2'>
																		<span className='d-flex align-items-start gap-1'>
																			<Icon
																				icon='CheckCircle'
																				color='success'
																				size='sm'
																				className='mt-1 flex-shrink-0'
																			/>
																			<span>
																				<strong>
																					{formatNumber(
																						it.quantity,
																					)}
																				</strong>{' '}
																				× {it.service_name}
																			</span>
																		</span>
																	</li>
																))}
															</ul>
														</div>
													</div>

													<div className='d-flex align-items-center justify-content-between pt-2 border-top'>
														<div>
															<div className='h4 fw-bold text-primary mb-0'>
																{formatVnd(cb.effective_price)}
															</div>
															{cb.original_price >
																cb.effective_price && (
																<div className='small text-muted text-decoration-line-through'>
																	Lẻ:{' '}
																	{formatVnd(cb.original_price)}
																</div>
															)}
														</div>
														<Button
															color={
																cb.has_maintenance_item
																	? 'danger'
																	: 'primary'
															}
															isLight={cb.has_maintenance_item}
															icon={
																cb.has_maintenance_item
																	? 'Block'
																	: 'Bolt'
															}
															isDisable={cb.has_maintenance_item}
															onClick={() => {
																setActiveCombo(cb);
																setComboLink('');
																setComboNote('');
															}}>
															{cb.has_maintenance_item
																? 'Đang bảo trì'
																: 'Đặt 1 chạm'}
														</Button>
													</div>
												</CardBody>
											</Card>
										</div>
									);
								})}
							</div>
						)}

						{/* ==================== MY COMBO ORDER HISTORY ==================== */}
						<Card className='border-0 shadow-sm'>
							<CardHeader borderSize={1}>
								<CardLabel icon='ReceiptLong' iconColor='info'>
									<CardTitle>
										Lịch sử Combo 1 chạm đã đặt ({myOrders.length})
									</CardTitle>
									<CardSubTitle>
										Mỗi Combo tự động tạo nhiều đơn con tương ứng trong mục Lịch
										sử đơn MXH
									</CardSubTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<div className='table-responsive'>
									<table className='table table-modern table-hover align-middle mb-0'>
										<thead>
											<tr>
												<th>#Combo</th>
												<th>Gói Combo &amp; Link</th>
												<th>Các đơn con đã tạo</th>
												<th>Tổng tiền</th>
												<th>Thời gian</th>
											</tr>
										</thead>
										<tbody>
											{myOrders.length === 0 ? (
												<tr>
													<td
														colSpan={5}
														className='text-center py-4 text-muted small'>
														Bạn chưa đặt gói Combo nào. Chọn 1 gói phía
														trên để đẩy tương tác trọn gói chỉ bằng 1
														link!
													</td>
												</tr>
											) : (
												myOrders.map((o) => (
													<tr key={o.id}>
														<td className='fw-bold'>#CB{o.id}</td>
														<td>
															<div className='fw-semibold small'>
																{o.combo_name}
															</div>
															<div
																className='small text-muted text-truncate'
																style={{ maxWidth: 260 }}>
																{o.link}
															</div>
														</td>
														<td>
															<div className='d-flex flex-wrap gap-1'>
																{(o.child_order_ids || []).map(
																	(cid) => (
																		<span
																			key={cid}
																			role='presentation'
																			onClick={() =>
																				navigate('/orders')
																			}
																			className='badge bg-l10-primary text-primary cursor-pointer'>
																			#{cid}
																		</span>
																	),
																)}
															</div>
														</td>
														<td className='fw-bold text-primary'>
															{formatVnd(o.total_charge)}
														</td>
														<td className='small text-muted'>
															{formatDateTime(o.created_at)}
														</td>
													</tr>
												))
											)}
										</tbody>
									</table>
								</div>
							</CardBody>
						</Card>
					</>
				)}
			</Page>

			{/* ==================== 1-CLICK COMBO CHECKOUT MODAL ==================== */}
			<Modal
				isOpen={Boolean(activeCombo)}
				setIsOpen={(open) => {
					if (!open) setActiveCombo(null);
				}}
				size='lg'
				isCentered
				titleId='combo-checkout-modal'>
				<ModalHeader
					setIsOpen={(open) => {
						if (!open) setActiveCombo(null);
					}}>
					<ModalTitle id='combo-checkout-modal'>
						Đặt Combo 1 chạm - {activeCombo?.name}
					</ModalTitle>
				</ModalHeader>
				<form onSubmit={handlePlaceCombo}>
					<ModalBody>
						{activeCombo && (
							<>
								<div className='p-3 rounded-3 bg-l10-primary mb-3 small'>
									<div className='fw-bold mb-2'>
										Hệ thống sẽ tự động chạy đồng thời{' '}
										{activeCombo.items.length} gói sau cho 1 đường link:
									</div>
									<ul className='mb-0 ps-3'>
										{activeCombo.items.map((it, idx) => (
											<li key={`${it.service_id}-${idx}`}>
												<strong>{formatNumber(it.quantity)}</strong> ×{' '}
												{it.service_name}
											</li>
										))}
									</ul>
								</div>

								<div className='mb-3'>
									<label
										htmlFor='cb-link-input'
										className='form-label small fw-bold'>
										1. Dán Link bài viết / Video / Kênh (chế độ Công khai)
									</label>
									<Input
										id='cb-link-input'
										size='lg'
										placeholder='https://www.tiktok.com/@.../video/... hoặc link bài viết'
										value={comboLink}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setComboLink(e.target.value)
										}
										required
									/>
								</div>

								<div className='mb-3'>
									<label
										htmlFor='cb-note-input'
										className='form-label small fw-semibold'>
										Ghi chú riêng (tùy chọn)
									</label>
									<Input
										id='cb-note-input'
										placeholder='Ghi chú để bạn dễ quản lý đơn khách...'
										value={comboNote}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setComboNote(e.target.value)
										}
									/>
								</div>

								<div className='p-3 rounded-3 border d-flex justify-content-between align-items-center flex-wrap gap-2'>
									<div>
										<div className='small text-muted'>
											Tổng thanh toán trọn gói (tiết kiệm{' '}
											{formatVnd(activeCombo.saving_amount)}):
										</div>
										<div className='fs-3 fw-bold text-primary'>
											{formatVnd(activeCombo.effective_price)}
										</div>
									</div>
									<div className='text-end small'>
										<div className='text-muted'>Số dư sau khi đặt:</div>
										<div
											className={`fw-bold ${
												comboRemainingBalance >= 0
													? 'text-success'
													: 'text-danger'
											}`}>
											{comboRemainingBalance >= 0
												? formatVnd(comboRemainingBalance)
												: `Thiếu ${formatVnd(
														Math.abs(comboRemainingBalance),
												  )}`}
										</div>
									</div>
								</div>
							</>
						)}
					</ModalBody>
					<ModalFooter>
						<Button color='light' onClick={() => setActiveCombo(null)}>
							Đóng
						</Button>
						{comboRemainingBalance < 0 ? (
							<Button
								color='success'
								icon='QrCode2'
								className='fw-bold'
								onClick={() => navigate('/deposit')}>
								Nạp tiền VietQR ngay
							</Button>
						) : (
							<Button
								type='submit'
								color='primary'
								icon='Bolt'
								className='fw-bold'
								isDisable={orderingCombo}>
								{orderingCombo && <Spinner isSmall inButton isGrow />}
								Xác nhận chạy Combo ngay (
								{formatVnd(activeCombo?.effective_price || 0)})
							</Button>
						)}
					</ModalFooter>
				</form>
			</Modal>
		</PageWrapper>
	);
};

export default CombosPage;

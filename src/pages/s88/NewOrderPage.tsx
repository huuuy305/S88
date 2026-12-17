import React, { useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
import {
	apiRequest,
	formatNumber,
	formatPerUnitVnd,
	formatVnd,
	getPlatformMeta,
	ISmmOrder,
	ISmmService,
	ISmmUser,
	PLATFORM_LIST,
} from '../../services/api';

const NewOrderPage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const { darkModeStatus } = useDarkMode();
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();

	const [services, setServices] = useState<ISmmService[]>([]);
	const [orderNoticeLines, setOrderNoticeLines] = useState<string[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [submitting, setSubmitting] = useState<boolean>(false);

	const [platform, setPlatform] = useState<string>('facebook');
	const [selectedCategory, setSelectedCategory] = useState<string>('');
	const [selectedServiceId, setSelectedServiceId] = useState<number>(0);
	const [serviceSearch, setServiceSearch] = useState<string>('');

	const [link, setLink] = useState<string>('');
	const [quantity, setQuantity] = useState<number>(1000);
	const [comments, setComments] = useState<string>('');
	const [note, setNote] = useState<string>('');

	useEffect(() => {
		let mounted = true;
		Promise.all([
			apiRequest<{ services: ISmmService[] }>('/api/services'),
			apiRequest<{ site: { order_notice?: string } }>('/api/public/overview'),
		])
			.then(([res, ov]) => {
				if (!mounted) return;
				const list = res.services || [];
				setServices(list);
				if (ov?.site?.order_notice) {
					setOrderNoticeLines(
						ov.site.order_notice
							.split('\n')
							.map((l) => l.trim())
							.filter(Boolean),
					);
				}

				const preselectId = Number(searchParams.get('service') || 0);
				const found = preselectId ? list.find((s) => s.id === preselectId) : list[0];
				if (found) {
					setPlatform(found.platform);
					setSelectedCategory(found.category);
					setSelectedServiceId(found.id);
					setQuantity(Math.max(found.min_qty, Math.min(1000, found.max_qty)));
				}
			})
			.catch((err) => {
				showNotification('Lỗi tải dịch vụ', err.message, 'danger');
			})
			.finally(() => {
				if (mounted) setLoading(false);
			});
		return () => {
			mounted = false;
		};
	}, [searchParams]);

	const platformCounts = useMemo(() => {
		const map: Record<string, number> = { all: services.length };
		services.forEach((s) => {
			map[s.platform] = (map[s.platform] || 0) + 1;
		});
		return map;
	}, [services]);

	const platformServices = useMemo(() => {
		if (platform === 'all') return services;
		return services.filter((s) => s.platform === platform);
	}, [services, platform]);

	const categories = useMemo(() => {
		const set = new Set<string>();
		platformServices.forEach((s) => set.add(s.category));
		return Array.from(set);
	}, [platformServices]);

	const categoryServices = useMemo(() => {
		const q = serviceSearch.trim().toLowerCase();
		if (q) {
			return services.filter(
				(s) =>
					s.name.toLowerCase().includes(q) ||
					s.category.toLowerCase().includes(q) ||
					s.provider_service_id.toLowerCase().includes(q),
			);
		}
		if (!selectedCategory) return platformServices;
		return platformServices.filter((s) => s.category === selectedCategory);
	}, [services, platformServices, selectedCategory, serviceSearch]);

	const activeService = useMemo(
		() =>
			categoryServices.find((s) => s.id === selectedServiceId) || categoryServices[0] || null,
		[categoryServices, selectedServiceId],
	);

	const handleSelectPlatform = (newPlatform: string) => {
		setServiceSearch('');
		setPlatform(newPlatform);
		const list =
			newPlatform === 'all' ? services : services.filter((s) => s.platform === newPlatform);
		if (list.length > 0) {
			setSelectedCategory(list[0].category);
			setSelectedServiceId(list[0].id);
			setQuantity(Math.max(list[0].min_qty, Math.min(1000, list[0].max_qty)));
		} else {
			setSelectedCategory('');
			setSelectedServiceId(0);
		}
	};

	const handleSelectCategory = (newCat: string) => {
		setSelectedCategory(newCat);
		const list = platformServices.filter((s) => s.category === newCat);
		if (list.length > 0) {
			setSelectedServiceId(list[0].id);
			setQuantity(Math.max(list[0].min_qty, Math.min(1000, list[0].max_qty)));
		}
	};

	const isCustomComment = (activeService?.type || '').toLowerCase().includes('comment');
	const commentLineCount = useMemo(
		() =>
			comments
				.split('\n')
				.map((l) => l.trim())
				.filter(Boolean).length,
		[comments],
	);

	const effectiveQty = isCustomComment && commentLineCount > 0 ? commentLineCount : quantity;

	const totalCharge = activeService
		? Math.max(1, Math.round((activeService.effective_rate * Math.max(0, effectiveQty)) / 1000))
		: 0;
	const remainingBalance = (currentUser?.balance || 0) - totalCharge;

	const handleSubmitOrder = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!activeService) return;
		if (!link.trim()) {
			showNotification(
				'Thiếu thông tin',
				'Vui lòng nhập đường dẫn (Link) hoặc UID cần chạy.',
				'warning',
			);
			return;
		}
		if (effectiveQty < activeService.min_qty || effectiveQty > activeService.max_qty) {
			showNotification(
				'Số lượng không hợp lệ',
				`Vui lòng nhập số lượng từ ${formatNumber(
					activeService.min_qty,
				)} đến ${formatNumber(activeService.max_qty)}.`,
				'warning',
			);
			return;
		}
		if (remainingBalance < 0) {
			showNotification(
				'Số dư không đủ',
				'Vui lòng nạp thêm tiền qua VietQR để hoàn tất đơn hàng này.',
				'danger',
			);
			return;
		}

		setSubmitting(true);
		try {
			const res = await apiRequest<{ order: ISmmOrder; user: ISmmUser; message: string }>(
				'/api/orders',
				{
					method: 'POST',
					body: {
						service_id: activeService.id,
						link: link.trim(),
						quantity: effectiveQty,
						comments: isCustomComment ? comments : '',
						note: note.trim(),
					},
				},
			);
			if (res.user) setCurrentUser(res.user);
			showNotification('Đặt đơn thành công', res.message, 'success');
			setLink('');
			setComments('');
			setNote('');
		} catch (err: any) {
			showNotification('Đặt đơn thất bại', err.message, 'danger');
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<PageWrapper title='Tạo đơn mới'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='AddShoppingCart' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Tạo đơn dịch vụ mới</div>
						<div className='small text-muted'>
							Chọn nền tảng → Chọn server/gói → Dán link → Đặt đơn tự động
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					{/* [TẠM ẨN - Mở comment khi bật lại trang Đặt nhiều đơn (MassOrderPage)]
					<Button
						color='info'
						isLight
						icon='PlaylistAdd'
						onClick={() => navigate('/mass-order')}>
						Đặt nhiều đơn
					</Button>
					*/}
					<Button
						color='primary'
						isLight
						icon='ReceiptLong'
						onClick={() => navigate('/orders')}>
						Lịch sử đơn hàng
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : (
					<>
						{/* Platform Selection Strip (Horizontal Scroll on Mobile) */}
						<Card className='border-0 shadow-sm mb-4'>
							<CardBody className='py-3'>
								<div className='s88-scroll-x'>
									{PLATFORM_LIST.map((p) => {
										const count = platformCounts[p.key] || 0;
										if (p.key !== 'all' && count === 0) return null;
										const isActive = platform === p.key;
										return (
											<Button
												key={p.key}
												color={isActive ? 'primary' : 'light'}
												isLight={!isActive}
												icon={p.icon}
												onClick={() => handleSelectPlatform(p.key)}>
												{p.label}{' '}
												<span
													className={classNames(
														'badge ms-1 rounded-pill',
														{
															'bg-white text-primary': isActive,
															'bg-l10-primary text-primary':
																!isActive,
														},
													)}>
													{count}
												</span>
											</Button>
										);
									})}
								</div>
							</CardBody>
						</Card>

						<div className='row g-4'>
							{/* Left Order Form */}
							<div className='col-lg-7'>
								<Card className='border-0 shadow-sm'>
									<CardHeader borderSize={1}>
										<CardLabel icon='ShoppingCart' iconColor='primary'>
											<CardTitle>Thông tin đơn hàng</CardTitle>
											<CardSubTitle>
												Tự động trừ chiết khấu{' '}
												{currentUser?.tier_discount || 0}% (
												{currentUser?.tier_label})
											</CardSubTitle>
										</CardLabel>
									</CardHeader>
									<CardBody>
										<form onSubmit={handleSubmitOrder}>
											{/* Instant Search Across All Services */}
											<div className='mb-3'>
												<div className='d-flex justify-content-between align-items-center mb-1'>
													<label
														htmlFor='order-search-svc'
														className='form-label small fw-bold mb-0'>
														Tìm nhanh gói dịch vụ theo từ khóa hoặc mã
														ID
													</label>
													{serviceSearch.trim() && (
														<Button
															size='sm'
															color='light'
															onClick={() => setServiceSearch('')}>
															✕ Xóa tìm kiếm
														</Button>
													)}
												</div>
												<Input
													id='order-search-svc'
													placeholder='Gõ nhanh: like việt, follow tiktok, mắt live, #101...'
													value={serviceSearch}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setServiceSearch(e.target.value)}
												/>
											</div>

											{/* Category */}
											{!serviceSearch.trim() && (
												<div className='mb-4'>
													<label
														htmlFor='order-category'
														className='form-label fw-bold'>
														1. Danh mục dịch vụ
													</label>
													<select
														id='order-category'
														className='form-select form-select-lg'
														value={selectedCategory}
														onChange={(e) =>
															handleSelectCategory(e.target.value)
														}>
														{categories.map((cat) => (
															<option key={cat} value={cat}>
																{cat}
															</option>
														))}
													</select>
												</div>
											)}

											{/* Server / Service radio cards */}
											<div className='mb-4'>
												<div className='form-label fw-bold mb-2'>
													2. Chọn Server / Gói dịch vụ
												</div>
												<div className='d-flex flex-column gap-2'>
													{categoryServices.length === 0 ? (
														<div className='p-4 rounded-3 border text-center text-muted small'>
															Không tìm thấy gói dịch vụ nào khớp từ
															khóa “<strong>{serviceSearch}</strong>”.
															<div className='mt-2'>
																<Button
																	size='sm'
																	color='primary'
																	isLight
																	onClick={() =>
																		setServiceSearch('')
																	}>
																	Hiện lại danh sách dịch vụ
																</Button>
															</div>
														</div>
													) : (
														categoryServices.map((svc) => {
															const isSelected =
																activeService?.id === svc.id;
															return (
																<div
																	key={svc.id}
																	role='presentation'
																	onClick={() => {
																		setSelectedServiceId(
																			svc.id,
																		);
																		setQuantity(
																			Math.max(
																				svc.min_qty,
																				Math.min(
																					quantity ||
																						1000,
																					svc.max_qty,
																				),
																			),
																		);
																	}}
																	className={classNames(
																		'p-3 rounded-3 border cursor-pointer transition',
																		{
																			'border-primary bg-l10-primary':
																				isSelected &&
																				!darkModeStatus,
																			'border-primary bg-lo10-primary':
																				isSelected &&
																				darkModeStatus,
																			'border-light':
																				!isSelected &&
																				!darkModeStatus,
																			'border-secondary':
																				!isSelected &&
																				darkModeStatus,
																		},
																	)}>
																	<div className='d-flex justify-content-between align-items-start gap-2 flex-wrap'>
																		<div className='d-flex align-items-start gap-2'>
																			<input
																				type='radio'
																				className='form-check-input mt-1'
																				checked={isSelected}
																				onChange={() =>
																					setSelectedServiceId(
																						svc.id,
																					)
																				}
																			/>
																			<div>
																				<div className='fw-bold'>
																					<span className='badge bg-primary me-2'>
																						#
																						{
																							svc.provider_service_id
																						}
																					</span>
																					{svc.name}
																				</div>
																				<div className='small text-muted mt-1'>
																					Min:{' '}
																					{formatNumber(
																						svc.min_qty,
																					)}{' '}
																					• Max:{' '}
																					{formatNumber(
																						svc.max_qty,
																					)}{' '}
																					• TB:{' '}
																					{
																						svc.average_time
																					}
																				</div>
																			</div>
																		</div>
																		<div className='text-end'>
																			<div className='fw-bold text-primary fs-6'>
																				{formatVnd(
																					svc.effective_rate,
																				)}{' '}
																				/ 1.000
																			</div>
																			<div className='small text-muted'>
																				≈{' '}
																				{formatPerUnitVnd(
																					svc.effective_rate,
																				)}{' '}
																				/ lượt
																			</div>
																			<div className='mt-1'>
																				{svc.refill ? (
																					<span className='badge bg-l10-success text-success'>
																						Có bảo hành
																					</span>
																				) : (
																					<span className='badge bg-l10-light text-muted'>
																						Không BH
																					</span>
																				)}
																			</div>
																		</div>
																	</div>
																</div>
															);
														})
													)}
												</div>
											</div>

											{/* Link / UID */}
											<div className='mb-3'>
												<label
													htmlFor='order-link'
													className='form-label fw-bold'>
													3. Link bài viết / Video / Trang cá nhân (hoặc
													UID)
												</label>
												<Input
													id='order-link'
													size='lg'
													placeholder='Ví dụ: https://www.facebook.com/... hoặc https://www.tiktok.com/@...'
													value={link}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setLink(e.target.value)}
													required
												/>
											</div>

											{/* Custom Comments if applicable */}
											{isCustomComment && (
												<div className='mb-3'>
													<label
														htmlFor='order-comments'
														className='form-label fw-bold'>
														Nội dung bình luận (mỗi dòng = 1 bình luận,
														hiện có:{' '}
														<span className='text-primary'>
															{commentLineCount}
														</span>{' '}
														dòng)
													</label>
													<textarea
														id='order-comments'
														className='form-control'
														rows={5}
														placeholder={
															'Sản phẩm chất lượng quá!\nShop tư vấn nhiệt tình\nCho mình xin giá với ạ'
														}
														value={comments}
														onChange={(e) =>
															setComments(e.target.value)
														}
													/>
												</div>
											)}

											{/* Quantity */}
											<div className='mb-3'>
												<label
													htmlFor='order-qty'
													className='form-label fw-bold'>
													4. Số lượng cần tăng
												</label>
												<Input
													id='order-qty'
													type='number'
													size='lg'
													min={activeService?.min_qty || 1}
													max={activeService?.max_qty || 1000000}
													disabled={
														isCustomComment && commentLineCount > 0
													}
													value={effectiveQty}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setQuantity(Number(e.target.value))}
													required
												/>
												{!isCustomComment && (
													<div className='d-flex gap-2 mt-2 flex-wrap'>
														{[100, 500, 1000, 2000, 5000, 10000].map(
															(preset) => (
																<Button
																	key={preset}
																	size='sm'
																	color='primary'
																	isLight={quantity !== preset}
																	onClick={() =>
																		setQuantity(preset)
																	}>
																	{formatNumber(preset)}
																</Button>
															),
														)}
													</div>
												)}
											</div>

											{/* Optional Note */}
											<div className='mb-4'>
												<label
													htmlFor='order-note'
													className='form-label fw-semibold'>
													Ghi chú riêng (tùy chọn)
												</label>
												<Input
													id='order-note'
													placeholder='Ghi chú để bạn dễ nhớ đơn khách hàng...'
													value={note}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setNote(e.target.value)}
												/>
											</div>

											{/* Price Breakdown */}
											<div
												className={classNames('p-4 rounded-3 mb-4', {
													'bg-l10-primary': !darkModeStatus,
													'bg-lo10-primary': darkModeStatus,
												})}>
												<div className='d-flex justify-content-between mb-2 small'>
													<span className='text-muted'>
														Đơn giá áp dụng:
													</span>
													<span className='fw-semibold'>
														{formatVnd(
															activeService?.effective_rate || 0,
														)}{' '}
														/ 1.000
													</span>
												</div>
												<div className='d-flex justify-content-between mb-2 small'>
													<span className='text-muted'>Số lượng:</span>
													<span className='fw-semibold'>
														{formatNumber(effectiveQty)}
													</span>
												</div>
												<hr className='my-2' />
												<div className='d-flex justify-content-between align-items-center mb-1'>
													<span className='fw-bold fs-5'>
														Tổng thanh toán:
													</span>
													<span className='fw-bold fs-3 text-primary'>
														{formatVnd(totalCharge)}
													</span>
												</div>
												<div className='d-flex justify-content-between small'>
													<span className='text-muted'>
														Số dư sau khi đặt:
													</span>
													<span
														className={classNames('fw-bold', {
															'text-success': remainingBalance >= 0,
															'text-danger': remainingBalance < 0,
														})}>
														{remainingBalance >= 0
															? formatVnd(remainingBalance)
															: `Thiếu ${formatVnd(
																	Math.abs(remainingBalance),
															  )}`}
													</span>
												</div>
											</div>

											<div className='d-flex gap-2'>
												<Button
													type='submit'
													color='primary'
													size='lg'
													icon='CheckCircle'
													className='flex-grow-1 py-3 fw-bold'
													isDisable={
														submitting ||
														!activeService ||
														remainingBalance < 0
													}>
													{submitting && (
														<Spinner isSmall inButton isGrow />
													)}
													Tạo đơn hàng ngay ({formatVnd(totalCharge)})
												</Button>
												{remainingBalance < 0 && (
													<Button
														color='success'
														size='lg'
														icon='QrCode2'
														onClick={() => navigate('/deposit')}>
														Nạp tiền
													</Button>
												)}
											</div>
										</form>
									</CardBody>
								</Card>
							</div>

							{/* Right Sticky Info & Rules Panel */}
							<div className='col-lg-5'>
								{activeService && (
									<Card className='border-0 shadow-sm mb-4'>
										<CardHeader borderSize={1}>
											<CardLabel
												icon={getPlatformMeta(activeService.platform).icon}
												iconColor={
													getPlatformMeta(activeService.platform).color
												}>
												<CardTitle>Chi tiết gói đang chọn</CardTitle>
												<CardSubTitle>
													ID nguồn: #{activeService.provider_service_id}
												</CardSubTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<h5 className='fw-bold mb-3'>{activeService.name}</h5>
											<div className='row g-2 mb-3'>
												<div className='col-6'>
													<div className='p-3 rounded-3 bg-l10-info'>
														<div className='small text-muted'>
															Giới hạn Min – Max
														</div>
														<div className='fw-bold'>
															{formatNumber(activeService.min_qty)} –{' '}
															{formatNumber(activeService.max_qty)}
														</div>
													</div>
												</div>
												<div className='col-6'>
													<div className='p-3 rounded-3 bg-l10-warning'>
														<div className='small text-muted'>
															Thời gian TB
														</div>
														<div className='fw-bold'>
															{activeService.average_time}
														</div>
													</div>
												</div>
											</div>
											<div className='d-flex gap-2 flex-wrap mb-3'>
												<span
													className={`badge px-3 py-2 ${
														activeService.refill
															? 'bg-l10-success text-success'
															: 'bg-l10-light text-muted'
													}`}>
													{activeService.refill
														? '✓ Có nút Bảo hành (Refill)'
														: '✕ Không bảo hành'}
												</span>
												<span
													className={`badge px-3 py-2 ${
														activeService.cancel
															? 'bg-l10-info text-info'
															: 'bg-l10-light text-muted'
													}`}>
													{activeService.cancel
														? '✓ Hỗ trợ yêu cầu hủy'
														: '✕ Không hỗ trợ hủy'}
												</span>
											</div>
											<div className='p-3 rounded-3 border small'>
												<div className='fw-bold mb-1'>
													Mô tả & ghi chú server:
												</div>
												<div className='text-muted'>
													{activeService.description ||
														'Dịch vụ tự động chất lượng cao, vui lòng kiểm tra kỹ link trước khi đặt.'}
												</div>
											</div>
										</CardBody>
									</Card>
								)}

								<Card className='border-0 shadow-sm bg-l10-warning'>
									<CardHeader borderSize={1}>
										<CardLabel icon='Warning' iconColor='warning'>
											<CardTitle>Lưu ý quan trọng khi đặt đơn</CardTitle>
										</CardLabel>
									</CardHeader>
									<CardBody className='small'>
										<ul className='mb-0 ps-3 d-flex flex-column gap-2'>
											{(orderNoticeLines.length > 0
												? orderNoticeLines
												: [
														'Bài viết, video hoặc tài khoản cần bật chế độ Công khai (Public) trước khi đặt đơn.',
														'Không đặt trùng nhiều đơn cho cùng 1 link khi đơn trước chưa hoàn thành.',
														'Không đổi Username / khóa riêng tư link trong suốt quá trình chạy và bảo hành.',
												  ]
											).map((line) => (
												<li key={line}>{line}</li>
											))}
											<li>
												Cần hỗ trợ nhanh hoặc bảo hành đơn? Mở{' '}
												<Button
													size='sm'
													color='primary'
													isLink
													className='p-0 align-baseline'
													onClick={() => navigate('/tickets')}>
													Phiếu hỗ trợ
												</Button>{' '}
												kèm mã đơn hàng.
											</li>
										</ul>
									</CardBody>
								</Card>
							</div>
						</div>
					</>
				)}
			</Page>
		</PageWrapper>
	);
};

export default NewOrderPage;

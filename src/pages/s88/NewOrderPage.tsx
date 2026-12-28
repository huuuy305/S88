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
import SiteConfigContext from '../../contexts/siteConfigContext';
import useDarkMode from '../../hooks/useDarkMode';
import { SmmHubTabs } from '../../components/s88/SmmHubTabs';
import BrandLogo from '../../components/s88/BrandLogo';
import { CountryBadge, CountryFlag, inferServiceOrigin } from '../../components/s88/CountryFlag';
import {
	apiRequest,
	buildPlatformListFromGroups,
	formatCategoryDisplayName,
	formatNumber,
	formatPerUnitVnd,
	formatServiceDisplayName,
	formatVnd,
	generateSeedingComments,
	getServiceOpStatusMeta,
	ISavedTarget,
	ISmmOrder,
	ISmmService,
	ISmmUser,
	SEEDING_PRESETS,
} from '../../services/api';

const NewOrderPage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const { smmGroups } = useContext(SiteConfigContext);
	const dynamicPlatforms = useMemo(() => buildPlatformListFromGroups(smmGroups), [smmGroups]);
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
	const [serverFilter, setServerFilter] = useState<'all' | 'cheapest' | 'refill'>('all');
	const [originFilter, setOriginFilter] = useState<'all' | 'vn' | 'intl'>('all');
	const [pickerMode, setPickerMode] = useState<'list' | 'dropdown'>('list');
	const [expandServers, setExpandServers] = useState<boolean>(false);
	const [showVoucherBox, setShowVoucherBox] = useState<boolean>(false);
	const [showNoteBox, setShowNoteBox] = useState<boolean>(false);

	const [link, setLink] = useState<string>('');
	const [quantity, setQuantity] = useState<number>(1000);
	const [comments, setComments] = useState<string>('');
	const [note, setNote] = useState<string>('');

	// Drip-Feed state
	const [useDrip, setUseDrip] = useState<boolean>(false);
	const [dripRuns, setDripRuns] = useState<number>(2);
	const [dripInterval, setDripInterval] = useState<number>(30);

	// Voucher / Discount state
	const [voucherCode, setVoucherCode] = useState<string>('');
	const [checkingVoucher, setCheckingVoucher] = useState<boolean>(false);
	const [appliedVoucher, setAppliedVoucher] = useState<{
		code: string;
		discount_amount: number;
		final_charge: number;
		note?: string;
	} | null>(null);

	// Favorite toggle state
	const [togglingFavId, setTogglingFavId] = useState<number | null>(null);

	// Agency Saved Client Links & Seeding Comment Generator
	const [savedTargets, setSavedTargets] = useState<ISavedTarget[]>([]);
	const [showSaveTargetBox, setShowSaveTargetBox] = useState<boolean>(false);
	const [newTargetLabel, setNewTargetLabel] = useState<string>('');
	const [savingTarget, setSavingTarget] = useState<boolean>(false);
	const [seedingNiche, setSeedingNiche] = useState<string>('livestream');
	const [seedingCount, setSeedingCount] = useState<number>(10);

	useEffect(() => {
		let mounted = true;
		const reorderId = Number(searchParams.get('reorder') || 0);
		Promise.all([
			apiRequest<{ services: ISmmService[] }>('/api/services'),
			apiRequest<{ site: { order_notice?: string } }>('/api/public/overview'),
			apiRequest<{ targets: ISavedTarget[] }>('/api/growth/saved-targets').catch(() => ({
				targets: [] as ISavedTarget[],
			})),
			reorderId > 0
				? apiRequest<{ orders: ISmmOrder[] }>('/api/orders')
				: Promise.resolve({ orders: [] as ISmmOrder[] }),
		])
			.then(([res, ov, tgtRes, ordRes]) => {
				if (!mounted) return;
				const list = res.services || [];
				setServices(list);
				setSavedTargets(tgtRes.targets || []);
				if (ov?.site?.order_notice) {
					setOrderNoticeLines(
						ov.site.order_notice
							.split('\n')
							.map((l) => l.trim())
							.filter(Boolean),
					);
				}

				const reorderMatch =
					reorderId > 0 ? (ordRes.orders || []).find((o) => o.id === reorderId) : null;

				if (reorderMatch) {
					const svc = list.find((s) => s.id === reorderMatch.service_id) || list[0];
					if (svc) {
						setPlatform(svc.platform);
						setSelectedCategory(svc.category);
						setSelectedServiceId(svc.id);
						const runs = Number(reorderMatch.drip_runs || 1);
						if (runs > 1 && svc.dripfeed) {
							setUseDrip(true);
							setDripRuns(runs);
							setDripInterval(Number(reorderMatch.drip_interval || 30));
							setQuantity(
								Math.max(
									svc.min_qty,
									Math.min(Math.round(reorderMatch.quantity / runs), svc.max_qty),
								),
							);
						} else {
							setUseDrip(false);
							setQuantity(
								Math.max(svc.min_qty, Math.min(reorderMatch.quantity, svc.max_qty)),
							);
						}
					}
					setLink(reorderMatch.link || '');
					setComments(reorderMatch.comments || '');
					setNote(reorderMatch.note || '');
					showNotification(
						'Đã điền sẵn đơn đặt lại',
						`Tự động điền dịch vụ, link và số lượng từ đơn #${reorderMatch.id}.`,
						'info',
					);
					return;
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

	const favoriteCount = useMemo(
		() => services.filter((s) => Boolean(s.is_favorite)).length,
		[services],
	);

	const platformCounts = useMemo(() => {
		const map: Record<string, number> = { all: services.length, favorites: favoriteCount };
		services.forEach((s) => {
			map[s.platform] = (map[s.platform] || 0) + 1;
		});
		return map;
	}, [services, favoriteCount]);

	const platformServices = useMemo(() => {
		if (platform === 'favorites') return services.filter((s) => Boolean(s.is_favorite));
		if (platform === 'all') return services;
		return services.filter((s) => s.platform === platform);
	}, [services, platform]);

	const categories = useMemo(() => {
		const set = new Set<string>();
		platformServices.forEach((s) => set.add(s.category));
		return Array.from(set);
	}, [platformServices]);

	const baseCategoryServices = useMemo(() => {
		const q = serviceSearch.trim().toLowerCase();
		if (q) {
			return services.filter(
				(s) =>
					s.name.toLowerCase().includes(q) ||
					s.category.toLowerCase().includes(q) ||
					String(s.id).includes(q) ||
					s.provider_service_id.toLowerCase().includes(q),
			);
		}
		if (!selectedCategory) return platformServices;
		return platformServices.filter((s) => s.category === selectedCategory);
	}, [services, platformServices, selectedCategory, serviceSearch]);

	const hasBothOrigins = useMemo(() => {
		let hasVn = false;
		let hasIntl = false;
		baseCategoryServices.forEach((s) => {
			if (inferServiceOrigin(s).code === 'VN') hasVn = true;
			else hasIntl = true;
		});
		return hasVn && hasIntl;
	}, [baseCategoryServices]);

	const categoryServices = useMemo(() => {
		let filtered = baseCategoryServices;
		if (hasBothOrigins) {
			if (originFilter === 'vn') {
				filtered = filtered.filter((s) => inferServiceOrigin(s).code === 'VN');
			} else if (originFilter === 'intl') {
				filtered = filtered.filter((s) => inferServiceOrigin(s).code !== 'VN');
			}
		}
		if (serverFilter === 'refill') {
			filtered = filtered.filter((s) => Boolean(s.refill));
		}
		if (serverFilter === 'cheapest') {
			return [...filtered].sort((a, b) => a.effective_rate - b.effective_rate);
		}
		return filtered;
	}, [baseCategoryServices, hasBothOrigins, serverFilter, originFilter]);

	const showPlatformLogoInList =
		platform === 'all' || platform === 'favorites' || Boolean(serviceSearch.trim());

	const activeService = useMemo(
		() =>
			categoryServices.find((s) => s.id === selectedServiceId) || categoryServices[0] || null,
		[categoryServices, selectedServiceId],
	);
	const activeOrigin = useMemo(
		() => (activeService ? inferServiceOrigin(activeService) : null),
		[activeService],
	);

	const handleSelectPlatform = (newPlatform: string) => {
		setServiceSearch('');
		setServerFilter('all');
		setOriginFilter('all');
		setPlatform(newPlatform);
		const list =
			newPlatform === 'favorites'
				? services.filter((s) => Boolean(s.is_favorite))
				: newPlatform === 'all'
				? services
				: services.filter((s) => s.platform === newPlatform);
		if (list.length > 0) {
			setSelectedCategory(list[0].category);
			setSelectedServiceId(list[0].id);
			setQuantity(Math.max(list[0].min_qty, Math.min(1000, list[0].max_qty)));
		} else {
			setSelectedCategory('');
			setSelectedServiceId(0);
		}
	};

	const handleToggleFavorite = async (e: React.MouseEvent, serviceId: number) => {
		e.stopPropagation();
		setTogglingFavId(serviceId);
		try {
			const res = await apiRequest<{ service_id: number; is_favorite: boolean }>(
				`/api/marketing/favorites/${serviceId}/toggle`,
				{ method: 'POST' },
			);
			setServices((prev) =>
				prev.map((s) => (s.id === serviceId ? { ...s, is_favorite: res.is_favorite } : s)),
			);
			showNotification(
				res.is_favorite ? 'Đã ghim server yêu thích' : 'Đã bỏ ghim server',
				res.is_favorite
					? 'Bạn có thể truy cập nhanh trong tab ★ Yêu thích.'
					: 'Server đã được gỡ khỏi danh sách yêu thích.',
				'info',
			);
		} catch (err: any) {
			showNotification('Lỗi cập nhật yêu thích', err.message, 'danger');
		} finally {
			setTogglingFavId(null);
		}
	};

	const handleSelectCategory = (newCat: string) => {
		setSelectedCategory(newCat);
		setServerFilter('all');
		setOriginFilter('all');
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
	const canDripFeed = Boolean(activeService?.dripfeed) && !isCustomComment;
	const effectiveDripRuns =
		canDripFeed && useDrip ? Math.max(2, Math.min(100, Math.round(dripRuns || 2))) : 1;
	const effectiveDripInterval =
		canDripFeed && useDrip ? Math.max(5, Math.min(10080, Math.round(dripInterval || 30))) : 0;
	const totalQty = effectiveQty * effectiveDripRuns;

	const subtotalCharge = activeService
		? Math.max(1, Math.round((activeService.effective_rate * Math.max(0, totalQty)) / 1000))
		: 0;

	useEffect(() => {
		setAppliedVoucher(null);
	}, [activeService?.id, totalQty]);

	const discountAmount = appliedVoucher
		? Math.min(subtotalCharge, appliedVoucher.discount_amount)
		: 0;
	const totalCharge = Math.max(0, subtotalCharge - discountAmount);
	const remainingBalance = (currentUser?.balance || 0) - totalCharge;

	const handleSaveTarget = async () => {
		if (!link.trim() || !newTargetLabel.trim()) {
			showNotification(
				'Thiếu thông tin',
				'Vui lòng nhập Link và Tên gợi nhớ để lưu vào Sổ khách quen.',
				'warning',
			);
			return;
		}
		setSavingTarget(true);
		try {
			const res = await apiRequest<{ target: ISavedTarget; message: string }>(
				'/api/growth/saved-targets',
				{
					method: 'POST',
					body: {
						label: newTargetLabel.trim(),
						link: link.trim(),
						platform: activeService?.platform || platform || 'facebook',
					},
				},
			);
			setSavedTargets((prev) => [res.target, ...prev]);
			setNewTargetLabel('');
			setShowSaveTargetBox(false);
			showNotification('Đã lưu link khách quen', res.message, 'success');
		} catch (err: any) {
			showNotification('Lỗi lưu link', err.message, 'danger');
		} finally {
			setSavingTarget(false);
		}
	};

	const handleDeleteTarget = async (id: number) => {
		try {
			await apiRequest(`/api/growth/saved-targets/${id}`, { method: 'DELETE' });
			setSavedTargets((prev) => prev.filter((t) => t.id !== id));
		} catch (err: any) {
			showNotification('Lỗi xóa link', err.message, 'danger');
		}
	};

	const handleApplyVoucher = async () => {
		const code = voucherCode.trim().toUpperCase();
		if (!code) {
			showNotification(
				'Thiếu mã giảm giá',
				'Vui lòng nhập mã Voucher trước khi áp dụng.',
				'warning',
			);
			return;
		}
		if (subtotalCharge <= 0) return;
		setCheckingVoucher(true);
		try {
			const res = await apiRequest<{
				code: string;
				discount_amount: number;
				final_charge: number;
				note?: string;
				message: string;
			}>('/api/marketing/vouchers/preview', {
				method: 'POST',
				body: { code, subtotal: subtotalCharge },
			});
			setAppliedVoucher({
				code: res.code,
				discount_amount: res.discount_amount,
				final_charge: res.final_charge,
				note: res.note,
			});
			showNotification('Áp dụng mã thành công', res.message, 'success');
		} catch (err: any) {
			setAppliedVoucher(null);
			showNotification('Mã giảm giá không hợp lệ', err.message, 'danger');
		} finally {
			setCheckingVoucher(false);
		}
	};

	const isMaintenance = activeService?.service_status === 'maintenance';
	const isSlow = activeService?.service_status === 'slow';

	const handleSubmitOrder = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!activeService) return;
		if (activeService.service_status === 'maintenance') {
			showNotification(
				'Server đang bảo trì',
				activeService.status_note ||
					'Server này đang bảo trì tạm thời. Vui lòng chọn Server hoạt động tốt khác!',
				'danger',
			);
			return;
		}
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
						voucher_code: appliedVoucher ? appliedVoucher.code : undefined,
						drip_runs: effectiveDripRuns > 1 ? effectiveDripRuns : undefined,
						drip_interval: effectiveDripRuns > 1 ? effectiveDripInterval : undefined,
					},
				},
			);
			if (res.user) setCurrentUser(res.user);
			showNotification('Đặt đơn thành công', res.message, 'success');
			setLink('');
			setComments('');
			setNote('');
			setAppliedVoucher(null);
			setVoucherCode('');
			setUseDrip(false);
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
						<div className='fw-bold fs-5'>Tạo đơn dịch vụ</div>
						<div className='small text-muted'>
							Chọn nền tảng, gói dịch vụ và dán link cần tăng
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
						color='light'
						icon='ReceiptLong'
						className='border fw-semibold s88-subheader-btn'
						onClick={() => navigate('/orders')}>
						Lịch sử đơn hàng
					</Button>
					<Button
						color='primary'
						icon='QrCode2'
						className='fw-semibold s88-subheader-btn'
						onClick={() => navigate('/deposit')}>
						Nạp tiền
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
						{/* Platform Selection Strip with Authentic Full-Color Brand Vector Logos */}
						<Card className='mb-4'>
							<CardBody className='py-3'>
								<div className='s88-scroll-x'>
									<button
										type='button'
										className={classNames('s88-platform-chip is-fav', {
											'is-active': platform === 'favorites',
										})}
										onClick={() => handleSelectPlatform('favorites')}>
										<BrandLogo brand='favorites' size={22} />
										<span>Yêu thích</span>
										<span className='s88-platform-count'>{favoriteCount}</span>
									</button>
									{dynamicPlatforms.map((p) => {
										const count = platformCounts[p.key] || 0;
										if (p.key !== 'all' && count === 0) return null;
										const isActive = platform === p.key;
										return (
											<button
												key={p.key}
												type='button'
												className={classNames('s88-platform-chip', {
													'is-active': isActive,
												})}
												onClick={() => handleSelectPlatform(p.key)}>
												<BrandLogo brand={p.key} size={22} />
												<span>{p.label}</span>
												<span className='s88-platform-count'>{count}</span>
											</button>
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
											{/* Row 1: Aligned Category Select + Clean Search */}
											<div className='row g-3 mb-3'>
												{!serviceSearch.trim() && (
													<div className='col-md-7'>
														<label
															htmlFor='order-category'
															className='form-label s88-field-label'>
															<span>1. Danh mục dịch vụ</span>
														</label>
														<select
															id='order-category'
															className='form-select'
															value={selectedCategory}
															onChange={(e) =>
																handleSelectCategory(e.target.value)
															}>
															{categories.map((cat) => (
																<option key={cat} value={cat}>
																	{formatCategoryDisplayName(cat)}
																</option>
															))}
														</select>
													</div>
												)}
												<div
													className={
														serviceSearch.trim() ? 'col-12' : 'col-md-5'
													}>
													<label
														htmlFor='order-search-svc'
														className='form-label s88-field-label'>
														<span>Tìm nhanh gói dịch vụ</span>
														{(serviceSearch.trim() ||
															serverFilter !== 'all' ||
															originFilter !== 'all') && (
															<button
																type='button'
																className='btn btn-link btn-sm p-0 text-danger text-decoration-none fw-semibold'
																style={{ fontSize: '0.75rem' }}
																onClick={() => {
																	setServiceSearch('');
																	setServerFilter('all');
																	setOriginFilter('all');
																}}>
																Xóa lọc
															</button>
														)}
													</label>
													<div className='s88-input-wrap has-icon'>
														<span className='s88-input-ico'>
															<Icon icon='Search' size='sm' />
														</span>
														<Input
															id='order-search-svc'
															placeholder='Nhập tên gói, nền tảng, #ID...'
															value={serviceSearch}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) => setServiceSearch(e.target.value)}
														/>
													</div>
												</div>

												{/* Sleek Unified Filter Toolbar (Segmented Origin + Sort/Refill Pills) */}
												{(categoryServices.length > 1 ||
													serverFilter !== 'all' ||
													originFilter !== 'all') && (
													<div className='col-12'>
														<div className='s88-order-filter-bar'>
															{hasBothOrigins && (
																<div className='s88-seg-group'>
																	<button
																		type='button'
																		className={classNames(
																			's88-seg-btn',
																			{
																				'is-active':
																					originFilter ===
																					'all',
																			},
																		)}
																		onClick={() =>
																			setOriginFilter('all')
																		}>
																		Tất cả
																	</button>
																	<button
																		type='button'
																		className={classNames(
																			's88-seg-btn',
																			{
																				'is-active':
																					originFilter ===
																					'vn',
																			},
																		)}
																		onClick={() =>
																			setOriginFilter('vn')
																		}>
																		<CountryFlag
																			code='VN'
																			width={14}
																		/>
																		<span>Việt Nam</span>
																	</button>
																	<button
																		type='button'
																		className={classNames(
																			's88-seg-btn',
																			{
																				'is-active':
																					originFilter ===
																					'intl',
																			},
																		)}
																		onClick={() =>
																			setOriginFilter('intl')
																		}>
																		<CountryFlag
																			code='GLOBAL'
																			width={14}
																		/>
																		<span>Quốc tế</span>
																	</button>
																</div>
															)}

															<div className='d-flex align-items-center gap-2 flex-wrap ms-auto'>
																<button
																	type='button'
																	className={classNames(
																		's88-qf-chip',
																		{
																			'is-active':
																				serverFilter ===
																				'cheapest',
																		},
																	)}
																	onClick={() =>
																		setServerFilter((f) =>
																			f === 'cheapest'
																				? 'all'
																				: 'cheapest',
																		)
																	}>
																	<Icon icon='Bolt' size='sm' />
																	<span>Giá rẻ nhất</span>
																</button>

																<button
																	type='button'
																	className={classNames(
																		's88-qf-chip',
																		{
																			'is-active':
																				serverFilter ===
																				'refill',
																		},
																	)}
																	onClick={() =>
																		setServerFilter((f) =>
																			f === 'refill'
																				? 'all'
																				: 'refill',
																		)
																	}>
																	<Icon
																		icon='VerifiedUser'
																		size='sm'
																	/>
																	<span>Có bảo hành</span>
																</button>
															</div>
														</div>
													</div>
												)}
											</div>

											{/* Section 2: Clean Scalable Server Picker (Handles 3 to 20+ servers effortlessly) */}
											<div className='mb-4'>
												<div className='d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2'>
													<div className='form-label mb-0 d-flex align-items-center gap-2'>
														<span>2. Chọn gói dịch vụ</span>
														<span className='badge bg-light text-muted border fw-semibold'>
															{categoryServices.length} gói
														</span>
													</div>
													{categoryServices.length > 4 && (
														<div className='s88-pill-switch'>
															<button
																type='button'
																className={classNames(
																	's88-pill-switch-btn',
																	{
																		'is-active':
																			pickerMode === 'list',
																	},
																)}
																onClick={() =>
																	setPickerMode('list')
																}>
																Danh sách
															</button>
															<button
																type='button'
																className={classNames(
																	's88-pill-switch-btn',
																	{
																		'is-active':
																			pickerMode ===
																			'dropdown',
																	},
																)}
																onClick={() =>
																	setPickerMode('dropdown')
																}>
																Gọn (Dropdown)
															</button>
														</div>
													)}
												</div>

												{categoryServices.length === 0 ? (
													<div className='p-4 rounded-3 border text-center text-muted small'>
														{platform === 'favorites' &&
														!serviceSearch.trim() ? (
															<>
																Bạn chưa ghim gói yêu thích nào. Bấm
																biểu tượng ngôi sao ★ ở bất kỳ gói
																nào để lưu nhanh.
															</>
														) : serverFilter !== 'all' ||
														  originFilter !== 'all' ? (
															<>
																Không có gói nào khớp bộ lọc đang
																chọn trong danh mục này.
															</>
														) : (
															<>
																Không tìm thấy gói nào khớp từ khóa
																“<strong>{serviceSearch}</strong>”.
															</>
														)}
														<div className='mt-2'>
															<Button
																size='sm'
																color='primary'
																isLight
																onClick={() => {
																	setServiceSearch('');
																	setServerFilter('all');
																	setOriginFilter('all');
																	if (platform === 'favorites') {
																		handleSelectPlatform('all');
																	}
																}}>
																Hiện lại danh sách
															</Button>
														</div>
													</div>
												) : pickerMode === 'dropdown' &&
												  categoryServices.length > 4 ? (
													<select
														aria-label='Chọn gói dịch vụ'
														className='form-select'
														value={activeService?.id || ''}
														onChange={(e) => {
															const nextSvc = categoryServices.find(
																(s) =>
																	s.id === Number(e.target.value),
															);
															if (nextSvc) {
																setSelectedServiceId(nextSvc.id);
																setQuantity(
																	Math.max(
																		nextSvc.min_qty,
																		Math.min(
																			quantity || 1000,
																			nextSvc.max_qty,
																		),
																	),
																);
															}
														}}>
														{categoryServices.map((svc) => (
															<option key={svc.id} value={svc.id}>
																#{svc.provider_service_id} -{' '}
																{formatServiceDisplayName(svc.name)}{' '}
																({formatVnd(svc.effective_rate)}/1k)
																{svc.refill ? ' [Có BH]' : ''}
															</option>
														))}
													</select>
												) : (
													<>
														<div
															className={classNames(
																's88-server-viewport s88-slim-scroll',
																{ 'is-expanded': expandServers },
															)}>
															{categoryServices.map((svc) => {
																const isSelected =
																	activeService?.id === svc.id;
																const op = getServiceOpStatusMeta(
																	svc.service_status,
																);
																const origin =
																	inferServiceOrigin(svc);
																const cleanName =
																	formatServiceDisplayName(
																		svc.name,
																	);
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
																			's88-server-item',
																			{
																				'is-selected':
																					isSelected,
																				'is-maintenance':
																					svc.service_status ===
																					'maintenance',
																			},
																		)}>
																		<div className='d-flex align-items-center gap-2 min-w-0 flex-grow-1'>
																			<input
																				type='radio'
																				className='form-check-input mt-0 flex-shrink-0'
																				checked={isSelected}
																				onChange={() =>
																					setSelectedServiceId(
																						svc.id,
																					)
																				}
																			/>
																			{showPlatformLogoInList && (
																				<BrandLogo
																					brand={
																						svc.platform
																					}
																					size={20}
																				/>
																			)}
																			<div className='min-w-0 flex-grow-1'>
																				<div className='fw-semibold small lh-sm d-flex flex-wrap align-items-center gap-2'>
																					<span className='s88-server-id'>
																						#{svc.id}
																					</span>
																					<span className='text-truncate'>
																						{cleanName}
																					</span>
																					<CountryBadge
																						code={
																							origin.code
																						}
																						compact
																					/>
																				</div>
																				<div
																					className='d-flex flex-wrap align-items-center gap-2 mt-1 text-muted'
																					style={{
																						fontSize:
																							'0.72rem',
																					}}>
																					<span>
																						{formatNumber(
																							svc.min_qty,
																						)}{' '}
																						-{' '}
																						{formatNumber(
																							svc.max_qty,
																						)}
																					</span>
																					<span>•</span>
																					<span>
																						{
																							svc.average_time
																						}
																					</span>
																					<span
																						className={`s88-sv-tag is-status-${
																							op.key ===
																							'maintenance'
																								? 'danger'
																								: op.key ===
																								  'slow'
																								? 'warning'
																								: 'success'
																						}`}>
																						<span className='s88-sv-status-dot' />
																						<span>
																							{
																								op.shortLabel
																							}
																						</span>
																					</span>
																					{svc.refill &&
																						!/bảo hành|bh\s*\d+/i.test(
																							cleanName,
																						) && (
																							<span className='s88-sv-tag is-refill'>
																								Bảo hành
																							</span>
																						)}
																					{svc.dripfeed && (
																						<span className='s88-sv-tag is-drip'>
																							Nhỏ giọt
																						</span>
																					)}
																				</div>
																			</div>
																		</div>

																		<div className='d-flex align-items-center gap-2 flex-shrink-0'>
																			<div className='text-end lh-sm'>
																				<div className='fw-bold text-primary small s88-num text-nowrap'>
																					{formatVnd(
																						svc.effective_rate,
																					)}
																					<span
																						className='text-muted fw-normal'
																						style={{
																							fontSize:
																								'0.7rem',
																						}}>
																						/1k
																					</span>
																				</div>
																			</div>
																			<button
																				type='button'
																				disabled={
																					togglingFavId ===
																					svc.id
																				}
																				className={classNames(
																					's88-fav-star-btn',
																					{
																						'is-fav':
																							svc.is_favorite,
																					},
																				)}
																				title={
																					svc.is_favorite
																						? 'Bỏ yêu thích'
																						: 'Lưu gói yêu thích'
																				}
																				aria-label='Ghim server yêu thích'
																				onClick={(
																					e: React.MouseEvent,
																				) =>
																					handleToggleFavorite(
																						e,
																						svc.id,
																					)
																				}>
																				<Icon
																					icon={
																						svc.is_favorite
																							? 'Star'
																							: 'StarBorder'
																					}
																					size='md'
																				/>
																			</button>
																		</div>
																	</div>
																);
															})}
														</div>
														{categoryServices.length > 5 && (
															<div className='d-flex align-items-center justify-content-between gap-2 mt-2 px-1'>
																<span
																	className='text-muted'
																	style={{ fontSize: '0.73rem' }}>
																	{expandServers
																		? `Đang hiển thị đủ ${categoryServices.length} gói`
																		: `Cuộn trong khung để xem ${categoryServices.length} gói`}
																</span>
																<button
																	type='button'
																	className='btn btn-link btn-sm p-0 text-primary text-decoration-none fw-semibold'
																	style={{ fontSize: '0.76rem' }}
																	onClick={() =>
																		setExpandServers((v) => !v)
																	}>
																	{expandServers
																		? 'Thu gọn khung ↑'
																		: `Mở rộng tất cả (${categoryServices.length}) ↓`}
																</button>
															</div>
														)}
													</>
												)}
											</div>

											{/* Section 3: Link / UID + Saved Targets */}
											<div className='mb-3'>
												<div className='d-flex justify-content-between align-items-center flex-wrap gap-2 mb-1'>
													<label
														htmlFor='order-link'
														className='form-label small fw-bold mb-0'>
														3. Link bài viết / Video / Trang cá nhân
														(hoặc UID)
													</label>
													<button
														type='button'
														className='btn btn-link btn-sm p-0 text-info text-decoration-none fw-semibold d-inline-flex align-items-center gap-1'
														style={{ fontSize: '0.78rem' }}
														onClick={() =>
															setShowSaveTargetBox((v) => !v)
														}>
														<Icon icon='BookmarkBorder' size='sm' />
														<span>
															{showSaveTargetBox
																? 'Đóng'
																: 'Lưu link khách quen'}
														</span>
													</button>
												</div>
												<Input
													id='order-link'
													placeholder='Dán link Facebook, TikTok, Instagram, YouTube hoặc UID...'
													value={link}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setLink(e.target.value)}
													required
												/>
												{showSaveTargetBox && (
													<div className='mt-2 p-2 px-3 rounded-3 border bg-l10-info d-flex gap-2 flex-wrap align-items-center'>
														<Input
															size='sm'
															className='flex-grow-1'
															placeholder='Tên gợi nhớ (VD: Fanpage Shop A, Kênh TikTok B)...'
															value={newTargetLabel}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) => setNewTargetLabel(e.target.value)}
														/>
														<Button
															size='sm'
															color='info'
															isDisable={savingTarget}
															onClick={handleSaveTarget}>
															{savingTarget && (
																<Spinner isSmall inButton isGrow />
															)}
															Lưu vào danh bạ
														</Button>
													</div>
												)}
												{savedTargets.length > 0 && (
													<div className='mt-2 d-flex flex-wrap gap-1 align-items-center'>
														<span className='small text-muted me-1'>
															Chọn nhanh:
														</span>
														{savedTargets.slice(0, 8).map((t) => (
															<span
																key={t.id}
																className='badge bg-l10-primary text-primary d-inline-flex align-items-center gap-1 px-2 py-1'>
																<span
																	role='presentation'
																	className='cursor-pointer'
																	onClick={() => setLink(t.link)}
																	title={t.link}>
																	{t.label}
																</span>
																<span
																	role='presentation'
																	className='cursor-pointer text-danger ms-1'
																	title='Xóa khỏi danh bạ'
																	onClick={() =>
																		handleDeleteTarget(t.id)
																	}>
																	×
																</span>
															</span>
														))}
													</div>
												)}
											</div>

											{/* Custom Comments if applicable + Natural Seeding Generator */}
											{isCustomComment && (
												<div className='mb-3'>
													<div className='d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2'>
														<label
															htmlFor='order-comments'
															className='form-label fw-bold mb-0'>
															Nội dung bình luận (mỗi dòng = 1 bình
															luận, hiện có:{' '}
															<span className='text-primary'>
																{commentLineCount}
															</span>{' '}
															dòng)
														</label>
													</div>
													<div className='p-2 px-3 rounded-3 border bg-l10-info mb-2 d-flex flex-wrap align-items-center gap-2'>
														<span className='small fw-bold text-info'>
															✨ Sinh bình luận Seeding tự nhiên:
														</span>
														<select
															aria-label='Chọn ngành hàng seeding'
															className='form-select form-select-sm'
															style={{ width: 185 }}
															value={seedingNiche}
															onChange={(e) =>
																setSeedingNiche(e.target.value)
															}>
															{Object.entries(SEEDING_PRESETS).map(
																([k, v]) => (
																	<option key={k} value={k}>
																		{v.label}
																	</option>
																),
															)}
														</select>
														<select
															aria-label='Số câu bình luận muốn sinh'
															className='form-select form-select-sm'
															style={{ width: 95 }}
															value={seedingCount}
															onChange={(e) =>
																setSeedingCount(
																	Number(e.target.value),
																)
															}>
															<option value={5}>5 câu</option>
															<option value={10}>10 câu</option>
															<option value={20}>20 câu</option>
														</select>
														<Button
															size='sm'
															color='info'
															icon='AutoAwesome'
															onClick={() => {
																const text =
																	generateSeedingComments(
																		seedingNiche,
																		seedingCount,
																	);
																setComments(text);
																showNotification(
																	'Đã tạo bình luận Seeding',
																	`Sinh thành công ${seedingCount} bình luận tự nhiên theo ngành đã chọn.`,
																	'success',
																);
															}}>
															Sinh ngay
														</Button>
													</div>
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

											{/* Section 4: Quantity + Slim Presets */}
											<div className='mb-3'>
												<label
													htmlFor='order-qty'
													className='form-label small fw-bold mb-1'>
													4. Số lượng cần tăng
												</label>
												<Input
													id='order-qty'
													type='number'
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
													<div className='d-flex gap-1 mt-2 flex-wrap'>
														{[100, 500, 1000, 2000, 5000, 10000].map(
															(preset) => (
																<button
																	key={preset}
																	type='button'
																	className={classNames(
																		's88-qty-chip',
																		{
																			'is-active':
																				quantity === preset,
																		},
																	)}
																	onClick={() =>
																		setQuantity(preset)
																	}>
																	{formatNumber(preset)}
																</button>
															),
														)}
													</div>
												)}
											</div>

											{/* Compact Optional Extras Row (Voucher • Drip-Feed • Note) */}
											<div className='mb-4'>
												<div className='d-flex flex-wrap align-items-center gap-2'>
													<button
														type='button'
														className={classNames('s88-extra-toggle', {
															'is-applied': Boolean(appliedVoucher),
															'is-on':
																showVoucherBox && !appliedVoucher,
														})}
														onClick={() =>
															setShowVoucherBox((v) => !v)
														}>
														<Icon icon='LocalOffer' size='sm' />
														<span>
															{appliedVoucher
																? `Mã ${
																		appliedVoucher.code
																  } (-${formatVnd(discountAmount)})`
																: 'Có mã giảm giá?'}
														</span>
													</button>

													{canDripFeed && (
														<button
															type='button'
															className={classNames(
																's88-extra-toggle',
																{ 'is-on': useDrip },
															)}
															onClick={() => setUseDrip((v) => !v)}>
															<Icon icon='WaterDrop' size='sm' />
															<span>
																{useDrip
																	? `Nhỏ giọt: ${effectiveDripRuns} đợt`
																	: 'Chạy nhỏ giọt'}
															</span>
														</button>
													)}

													<button
														type='button'
														className={classNames('s88-extra-toggle', {
															'is-on':
																showNoteBox || Boolean(note.trim()),
														})}
														onClick={() => setShowNoteBox((v) => !v)}>
														<Icon icon='EditNote' size='sm' />
														<span>
															{note.trim()
																? 'Đã có ghi chú'
																: 'Thêm ghi chú'}
														</span>
													</button>
												</div>

												{/* Expandable 1-line Voucher Box (Button never wraps!) */}
												{(showVoucherBox || appliedVoucher) && (
													<div className='s88-extra-panel'>
														<div className='d-flex align-items-center gap-2'>
															<Input
																id='order-voucher'
																className='flex-grow-1'
																placeholder='Nhập mã giảm giá / Voucher...'
																value={voucherCode}
																onChange={(
																	e: React.ChangeEvent<HTMLInputElement>,
																) =>
																	setVoucherCode(
																		e.target.value.toUpperCase(),
																	)
																}
															/>
															<Button
																color='primary'
																isLight
																className='text-nowrap flex-shrink-0 px-3 fw-semibold'
																isDisable={checkingVoucher}
																onClick={handleApplyVoucher}>
																{checkingVoucher && (
																	<Spinner
																		isSmall
																		inButton
																		isGrow
																	/>
																)}
																Áp dụng
															</Button>
														</div>
														{appliedVoucher && (
															<div className='mt-2 d-flex align-items-center justify-content-between gap-2 small text-success'>
																<span>
																	<Icon
																		icon='CheckCircle'
																		size='sm'
																		className='me-1'
																	/>
																	Đã áp dụng{' '}
																	<strong>
																		{appliedVoucher.code}
																	</strong>
																	: giảm{' '}
																	<strong>
																		-{formatVnd(discountAmount)}
																	</strong>
																</span>
																<button
																	type='button'
																	className='btn btn-link btn-sm p-0 text-danger text-decoration-none fw-semibold'
																	onClick={() => {
																		setAppliedVoucher(null);
																		setVoucherCode('');
																	}}>
																	Bỏ mã
																</button>
															</div>
														)}
													</div>
												)}

												{/* Expandable Drip-Feed Settings */}
												{canDripFeed && useDrip && (
													<div className='s88-extra-panel'>
														<div className='d-flex justify-content-between align-items-center mb-2'>
															<span className='small fw-bold text-info'>
																Cấu hình chạy nhỏ giọt (Drip-Feed)
															</span>
															<button
																type='button'
																className='btn btn-link btn-sm p-0 text-muted text-decoration-none'
																style={{ fontSize: '0.75rem' }}
																onClick={() => setUseDrip(false)}>
																Tắt
															</button>
														</div>
														<div className='row g-2'>
															<div className='col-sm-6'>
																<label
																	htmlFor='order-drip-runs'
																	className='form-label small text-muted mb-1'>
																	Số đợt chạy (2 – 100)
																</label>
																<Input
																	id='order-drip-runs'
																	type='number'
																	min={2}
																	max={100}
																	value={dripRuns}
																	onChange={(
																		e: React.ChangeEvent<HTMLInputElement>,
																	) =>
																		setDripRuns(
																			Number(e.target.value),
																		)
																	}
																/>
															</div>
															<div className='col-sm-6'>
																<label
																	htmlFor='order-drip-interval'
																	className='form-label small text-muted mb-1'>
																	Giãn cách mỗi đợt (phút)
																</label>
																<Input
																	id='order-drip-interval'
																	type='number'
																	min={5}
																	max={10080}
																	value={dripInterval}
																	onChange={(
																		e: React.ChangeEvent<HTMLInputElement>,
																	) =>
																		setDripInterval(
																			Number(e.target.value),
																		)
																	}
																/>
															</div>
															<div className='col-12 small text-info fw-semibold'>
																Tổng chạy:{' '}
																{formatNumber(effectiveQty)} ×{' '}
																{effectiveDripRuns} đợt ={' '}
																{formatNumber(totalQty)} lượt (mỗi{' '}
																{effectiveDripInterval} phút)
															</div>
														</div>
													</div>
												)}

												{/* Expandable Note Input */}
												{showNoteBox && (
													<div className='s88-extra-panel'>
														<Input
															id='order-note'
															placeholder='Ghi chú riêng cho đơn hàng này...'
															value={note}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) => setNote(e.target.value)}
														/>
													</div>
												)}
											</div>

											{/* Price Breakdown */}
											<div
												className={classNames('p-4 rounded-3 border mb-4', {
													'bg-light': !darkModeStatus,
													'bg-dark border-secondary': darkModeStatus,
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
													<span className='text-muted'>
														Tổng số lượng:
													</span>
													<span className='fw-semibold'>
														{effectiveDripRuns > 1
															? `${formatNumber(
																	effectiveQty,
															  )} × ${effectiveDripRuns} đợt = ${formatNumber(
																	totalQty,
															  )}`
															: formatNumber(totalQty)}
													</span>
												</div>
												{discountAmount > 0 && (
													<>
														<div className='d-flex justify-content-between mb-1 small'>
															<span className='text-muted'>
																Tạm tính:
															</span>
															<span className='text-decoration-line-through text-muted'>
																{formatVnd(subtotalCharge)}
															</span>
														</div>
														<div className='d-flex justify-content-between mb-2 small text-success fw-semibold'>
															<span>
																Giảm giá Voucher (
																{appliedVoucher?.code}):
															</span>
															<span>
																-{formatVnd(discountAmount)}
															</span>
														</div>
													</>
												)}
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

											{/* Operational Status Warning / Maintenance Banner */}
											{(isMaintenance || isSlow) && activeService && (
												<div
													className={`alert ${
														isMaintenance
															? 'alert-danger'
															: 'alert-warning'
													} py-2 px-3 rounded-3 small mb-3 d-flex align-items-start gap-2`}>
													<Icon
														icon={isMaintenance ? 'Error' : 'Warning'}
														className='flex-shrink-0 mt-1'
													/>
													<div>
														<div className='fw-bold'>
															{isMaintenance
																? '🔴 Server này đang tạm bảo trì (Đã khóa đặt đơn)'
																: '🟡 Lưu ý: Server này đang chạy chậm / tải cao'}
														</div>
														<div>
															{activeService.status_note ||
																(isMaintenance
																	? 'Server này đang bảo trì nâng cấp - vui lòng chọn Server có nhãn 🟢 Ổn định phía trên để đơn chạy ngay!'
																	: 'Lượng đơn hiện tại đang cao nên tốc độ lên có thể chậm hơn dự kiến. Nếu cần gấp bạn nên chọn Server khác.')}
														</div>
													</div>
												</div>
											)}

											<div className='d-flex gap-2'>
												<Button
													type='submit'
													color={isMaintenance ? 'danger' : 'primary'}
													size='lg'
													icon={isMaintenance ? 'Block' : 'CheckCircle'}
													className='flex-grow-1 py-3 fw-bold'
													isDisable={
														submitting ||
														!activeService ||
														isMaintenance ||
														remainingBalance < 0
													}>
													{submitting && (
														<Spinner isSmall inButton isGrow />
													)}
													{isMaintenance
														? 'Server đang bảo trì - Chọn Server khác'
														: `Tạo đơn hàng ngay (${formatVnd(
																totalCharge,
														  )})`}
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

							{/* Right Sticky Info & Rules Panel (Redesigned Clean Minimalist Card) */}
							<div className='col-lg-5'>
								<div className='s88-order-sticky d-flex flex-column gap-3'>
									{activeService && (
										<div className='s88-svc-detail-card'>
											{/* Clean Top Bar: Logo + Meta + Unit Price */}
											<div className='s88-svc-detail-head'>
												<div className='d-flex align-items-center gap-3 min-w-0'>
													<div className='s88-svc-detail-logo'>
														<BrandLogo
															brand={activeService.platform}
															size={30}
														/>
													</div>
													<div className='min-w-0'>
														<div className='d-flex align-items-center gap-2 flex-wrap'>
															<span className='s88-svc-code-pill'>
																Server #{activeService.id}
															</span>
															{activeOrigin && (
																<CountryBadge
																	code={activeOrigin.code}
																	compact
																/>
															)}
														</div>
														<div className='s88-svc-unit-rate mt-1'>
															<strong>
																≈{' '}
																{formatPerUnitVnd(
																	activeService.effective_rate,
																)}
															</strong>
															<span> / lượt</span>
														</div>
													</div>
												</div>
												{activeService.health && (
													<span
														className={`s88-svc-health-pill is-${
															activeService.health.status === 'issue'
																? 'danger'
																: activeService.health.status ===
																  'slow'
																? 'warning'
																: 'success'
														}`}>
														<span className='s88-svc-health-dot' />
														<span>
															{activeService.health.success_rate}%{' '}
															{activeService.health.label}
														</span>
													</span>
												)}
											</div>

											<div className='s88-svc-detail-body'>
												<h5 className='fw-bold mb-3 lh-base' style={{ fontSize: '1.04rem' }}>
													{formatServiceDisplayName(activeService.name)}
												</h5>

												{/* Clean 2x2 Uniform Metric Grid */}
												<div className='s88-svc-metric-grid mb-3'>
													<div className='s88-svc-metric-cell'>
														<span className='s88-svc-metric-lbl'>
															Min – Max
														</span>
														<span className='s88-svc-metric-val s88-num'>
															{formatNumber(activeService.min_qty)} –{' '}
															{formatNumber(activeService.max_qty)}
														</span>
													</div>
													<div className='s88-svc-metric-cell'>
														<span className='s88-svc-metric-lbl'>
															Thời gian TB
														</span>
														<span className='s88-svc-metric-val'>
															{activeService.average_time}
														</span>
													</div>
													<div className='s88-svc-metric-cell'>
														<span className='s88-svc-metric-lbl'>
															Bảo hành (Refill)
														</span>
														<span
															className={`s88-svc-metric-val ${
																activeService.refill
																	? 'text-success'
																	: 'text-muted'
															}`}>
															{activeService.refill
																? 'Hỗ trợ 1 chạm'
																: 'Theo gói chuẩn'}
														</span>
													</div>
													<div className='s88-svc-metric-cell'>
														<span className='s88-svc-metric-lbl'>
															Tiện ích gói
														</span>
														<span className='s88-svc-metric-val'>
															{activeService.dripfeed
																? 'Chạy nhỏ giọt'
																: activeService.cancel
																? 'Hỗ trợ hủy đơn'
																: 'Tự động chuẩn'}
														</span>
													</div>
												</div>

												{/* Clean Description Box */}
												<div className='s88-svc-desc-box'>
													<div className='d-flex align-items-center gap-1 fw-bold small mb-1'>
														<Icon
															icon='Description'
															size='sm'
															color='primary'
														/>
														<span>Mô tả gói dịch vụ</span>
													</div>
													<div
														className='small text-muted'
														style={{ lineHeight: 1.6 }}>
														{activeService.description ||
															'Dịch vụ tự động chất lượng cao, vui lòng kiểm tra kỹ link trước khi đặt.'}
													</div>
												</div>
											</div>
										</div>
									)}

									{/* Refined Minimalist Rules Card */}
									<div className='s88-order-rules-card'>
										<div className='d-flex align-items-center gap-2 mb-2 pb-2 border-bottom'>
											<span className='s88-order-rules-ico'>
												<Icon icon='Info' size='sm' />
											</span>
											<h6 className='fw-bold mb-0 small text-uppercase'>
												Lưu ý khi đặt đơn
											</h6>
										</div>
										<ul className='s88-order-rules-list mb-0'>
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
												Cần hỗ trợ nhanh hoặc bảo hành? Mở{' '}
												<Button
													size='sm'
													color='primary'
													isLink
													className='p-0 align-baseline fw-semibold'
													onClick={() => navigate('/tickets')}>
													Phiếu hỗ trợ
												</Button>{' '}
												kèm mã đơn hàng.
											</li>
										</ul>
									</div>
								</div>
							</div>
						</div>
					</>
				)}
			</Page>
		</PageWrapper>
	);
};

export default NewOrderPage;

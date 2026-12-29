import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, { CardBody } from '../../components/bootstrap/Card';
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
import BrandLogo, { inferResourceBrand } from '../../components/s88/BrandLogo';
import {
	apiRequest,
	copyTextToClipboard,
	downloadTextFile,
	formatNumber,
	formatVnd,
	getServiceOpStatusMeta,
	IResourceOrder,
	IResourceProduct,
	ISmmUser,
} from '../../services/api';

const isSoftwareProduct = (p: IResourceProduct): boolean =>
	(p.group_slug || '') === 'premium' ||
	/chatgpt|claude|gemini|cursor|openai|canva|capcut|netflix|spotify|youtube premium|adobe|windows|office|vpn|\bai\b/i.test(
		`${p.category || ''} ${p.name || ''}`,
	);

const formatDurationBadge = (days?: number): string => {
	const d = Number(days || 0);
	if (d <= 0) return 'Trọn gói';
	if (d >= 360) return `${Math.round(d / 365)} Năm`;
	if (d >= 28 && d % 30 === 0) return `${d / 30} Tháng`;
	return `${d} Ngày`;
};

const computeExpiryInfo = (createdAt: string, durationDays: number) => {
	const startMs = new Date(`${String(createdAt || '').replace(' ', 'T')}Z`).getTime();
	if (!Number.isFinite(startMs) || durationDays <= 0) return null;
	const endMs = startMs + durationDays * 86400000;
	const daysLeft = Math.ceil((endMs - Date.now()) / 86400000);
	const endDate = new Date(endMs);
	const dd = String(endDate.getDate()).padStart(2, '0');
	const mm = String(endDate.getMonth() + 1).padStart(2, '0');
	const yyyy = endDate.getFullYear();
	return {
		daysLeft,
		expiryLabel: `${dd}/${mm}/${yyyy}`,
		state: daysLeft <= 0 ? 'expired' : daysLeft <= 5 ? 'soon' : 'active',
	};
};

const SoftwareStorePage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const navigate = useNavigate();

	const [products, setProducts] = useState<IResourceProduct[]>([]);
	const [myOrders, setMyOrders] = useState<IResourceOrder[]>([]);
	const [selectedCategory, setSelectedCategory] = useState<string>('all');
	const [search, setSearch] = useState<string>('');
	const [loading, setLoading] = useState<boolean>(true);

	// Checkout Modal state
	const [buyModalOpen, setBuyModalOpen] = useState<boolean>(false);
	const [selectedProduct, setSelectedProduct] = useState<IResourceProduct | null>(null);
	const [buyQty, setBuyQty] = useState<number>(1);
	const [customerInput, setCustomerInput] = useState<string>('');
	const [buying, setBuying] = useState<boolean>(false);
	const [deliveredOrder, setDeliveredOrder] = useState<IResourceOrder | null>(null);
	const [deliveredItems, setDeliveredItems] = useState<string[]>([]);

	const loadData = useCallback(async () => {
		setLoading(true);
		try {
			const [prodRes, ordRes] = await Promise.all([
				apiRequest<{ products: IResourceProduct[] }>('/api/resources/products'),
				apiRequest<{ orders: IResourceOrder[] }>('/api/resources/orders').catch(() => ({
					orders: [],
				})),
			]);
			const swProducts = (prodRes.products || []).filter(isSoftwareProduct);
			setProducts(swProducts);
			setMyOrders(ordRes.orders || []);
		} catch (err: any) {
			showNotification('Lỗi tải danh mục Phần mềm & AI', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadData();
	}, [loadData]);

	const categories = useMemo(() => {
		const map = new Map<string, number>();
		products.forEach((p) => {
			map.set(p.category, (map.get(p.category) || 0) + 1);
		});
		return Array.from(map.entries()).map(([category, count]) => ({ category, count }));
	}, [products]);

	const filtered = useMemo(() => {
		const q = search.trim().toLowerCase();
		return products.filter((p) => {
			if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
			if (
				q &&
				!p.name.toLowerCase().includes(q) &&
				!p.category.toLowerCase().includes(q) &&
				!(p.description || '').toLowerCase().includes(q)
			) {
				return false;
			}
			return true;
		});
	}, [products, selectedCategory, search]);

	// Track active/expiring user software subscriptions for 1-click renewal
	const activeSubscriptions = useMemo(() => {
		const prodMap = new Map<number, IResourceProduct>();
		products.forEach((p) => prodMap.set(p.id, p));
		const seen = new Set<number>();
		return myOrders
			.filter((o) => o.status === 'completed' && prodMap.has(o.product_id))
			.map((o) => {
				const prod = prodMap.get(o.product_id)!;
				const days = Number(prod.duration_days || 30);
				const exp = computeExpiryInfo(o.created_at, days);
				return { order: o, product: prod, expiry: exp };
			})
			.filter((x) => {
				if (!x.expiry || seen.has(x.product.id)) return false;
				seen.add(x.product.id);
				return true;
			})
			.slice(0, 4);
	}, [myOrders, products]);

	const openBuyModal = (product: IResourceProduct) => {
		setSelectedProduct(product);
		setBuyQty(1);
		setCustomerInput('');
		setDeliveredOrder(null);
		setDeliveredItems([]);
		setBuyModalOpen(true);
	};

	const isManualProduct = selectedProduct?.delivery_type === 'manual_fulfill';
	const unitPrice = selectedProduct
		? selectedProduct.effective_price || selectedProduct.price
		: 0;
	const totalPrice = unitPrice * Math.max(0, buyQty);
	const maxStock = isManualProduct ? 10 : selectedProduct?.stock_count || 0;
	const remainingBalance = (currentUser?.balance || 0) - totalPrice;

	const handleConfirmBuy = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selectedProduct) return;
		if (!isManualProduct && (buyQty < 1 || buyQty > maxStock)) {
			showNotification(
				'Số lượng không hợp lệ',
				`Kho hiện chỉ còn ${maxStock} slot sẵn sàng.`,
				'warning',
			);
			return;
		}
		if (isManualProduct && customerInput.trim().length < 3) {
			showNotification(
				'Thiếu thông tin nâng cấp',
				`Vui lòng điền ${
					selectedProduct.customer_input_label || 'Email / Tài khoản cần kích hoạt'
				}.`,
				'warning',
			);
			return;
		}
		if (remainingBalance < 0) {
			showNotification('Số dư không đủ', 'Vui lòng nạp thêm tiền qua VietQR / USDT.', 'danger');
			return;
		}
		setBuying(true);
		try {
			const res = await apiRequest<{
				order: IResourceOrder;
				items: string[];
				user: ISmmUser;
				message: string;
			}>('/api/resources/buy', {
				method: 'POST',
				body: {
					product_id: selectedProduct.id,
					quantity: buyQty,
					customer_input: isManualProduct ? customerInput.trim() : undefined,
				},
			});
			if (res.user) setCurrentUser(res.user);
			setDeliveredOrder(res.order);
			setDeliveredItems(res.items || []);
			showNotification('Đặt mua thành công', res.message, 'success');
			await loadData();
		} catch (err: any) {
			showNotification('Mua gói thất bại', err.message, 'danger');
		} finally {
			setBuying(false);
		}
	};

	return (
		<PageWrapper title='Phần mềm & AI Bản quyền'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='AutoAwesome' size='2x' color='warning' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Phần mềm &amp; AI Bản quyền</div>
						<div className='small text-muted'>
							Tài khoản có thời hạn &amp; Key bản quyền bảo hành trọn gói • Giảm{' '}
							<strong>{currentUser?.tier_discount || 0}%</strong> (
							{currentUser?.tier_label})
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<div className='d-flex align-items-center gap-2'>
						<Button
							color='light'
							icon='Storefront'
							className='border fw-semibold s88-subheader-btn'
							onClick={() => navigate('/resources')}>
							Kho Tài Nguyên MMO
						</Button>
						<Button
							color='light'
							icon='ReceiptLong'
							className='border fw-semibold s88-subheader-btn'
							onClick={() => navigate('/my-resources')}>
							Gói đã mua
						</Button>
					</div>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{/* Storefront Hero Banner */}
				<div className='s88-store-hero is-software mb-4'>
					<div className='row align-items-center g-3'>
						<div className='col-lg-8'>
							<div className='d-flex align-items-center gap-2 flex-wrap mb-2'>
								<span className='s88-store-pill is-gold'>
									<Icon icon='AutoAwesome' size='sm' />
									<span>BẢN QUYỀN &amp; SUBSCRIPTION</span>
								</span>
								<span className='s88-store-pill'>
									Tiết kiệm tới 70% • Bảo hành trọn thời gian gói
								</span>
							</div>
							<h3 className='fw-bold mb-1 text-white'>
								Tài khoản AI, Thiết kế, Giải trí &amp; Key Bản quyền chính hãng
							</h3>
							<div className='small s88-store-hero-sub'>
								Phân tách riêng khỏi Kho Tài Nguyên MMO để bạn theo dõi thời hạn sử
								dụng, bảo hành 1 đổi 1 và gia hạn nhanh mỗi tháng. Tham gia tính
								điểm <strong>Top Phần Mềm &amp; AI</strong> hằng tháng!
							</div>
						</div>
						<div className='col-lg-4'>
							<div className='s88-store-hero-stats'>
								<div className='s88-store-hero-stat'>
									<div className='s88-store-hero-stat-val s88-num'>
										{products.length}
									</div>
									<div className='s88-store-hero-stat-lbl'>Gói sẵn sàng</div>
								</div>
								<div className='s88-store-hero-stat'>
									<div className='s88-store-hero-stat-val is-gold s88-num'>
										-{currentUser?.tier_discount || 0}%
									</div>
									<div className='s88-store-hero-stat-lbl'>Ưu đãi VIP</div>
								</div>
								<div className='s88-store-hero-stat'>
									<div className='s88-store-hero-stat-val is-emerald'>1s</div>
									<div className='s88-store-hero-stat-lbl'>Giao tự động</div>
								</div>
							</div>
						</div>
					</div>
				</div>

				{/* Active Subscription & 1-Click Renewal Strip */}
				{activeSubscriptions.length > 0 && (
					<Card className='border-0 shadow-sm mb-4 s88-sub-tracker-card'>
						<CardBody className='py-3'>
							<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3'>
								<div className='d-flex align-items-center gap-2'>
									<Icon icon='Schedule' color='warning' />
									<span className='fw-bold'>
										Gói phần mềm bạn đã mua &amp; Hạn sử dụng
									</span>
								</div>
								<Button
									size='sm'
									color='light'
									className='border'
									onClick={() => navigate('/my-resources')}>
									Xem tất cả đơn →
								</Button>
							</div>
							<div className='row g-3'>
								{activeSubscriptions.map(({ order, product, expiry }) => (
									<div className='col-md-6 col-xl-3' key={order.id}>
										<div className='s88-sub-chip'>
											<div className='d-flex align-items-center gap-2 min-w-0 mb-2'>
												<BrandLogo
													brand={inferResourceBrand(product)}
													size={26}
												/>
												<div className='min-w-0'>
													<div className='fw-bold small text-truncate'>
														{product.name}
													</div>
													<div
														className='text-muted'
														style={{ fontSize: '0.72rem' }}>
														Hết hạn: {expiry?.expiryLabel}
													</div>
												</div>
											</div>
											<div className='d-flex align-items-center justify-content-between gap-2'>
												<span
													className={classNames('s88-exp-pill', {
														'is-ok': expiry?.state === 'active',
														'is-soon': expiry?.state === 'soon',
														'is-expired': expiry?.state === 'expired',
													})}>
													{expiry && expiry.daysLeft > 0
														? `Còn ${expiry.daysLeft} ngày`
														: 'Đã hết hạn'}
												</span>
												<Button
													size='sm'
													color='primary'
													isLight
													className='rounded-pill px-3 py-1'
													onClick={() => openBuyModal(product)}>
													Gia hạn
												</Button>
											</div>
										</div>
									</div>
								))}
							</div>
						</CardBody>
					</Card>
				)}

				{/* Category Filter & Search */}
				<Card className='border-0 shadow-sm mb-4'>
					<CardBody className='py-3'>
						<div className='row g-3 align-items-center'>
							<div className='col-lg-8 s88-scroll-x'>
								<Button
									size='sm'
									color={selectedCategory === 'all' ? 'dark' : 'light'}
									className={classNames('rounded-pill px-3', {
										border: selectedCategory !== 'all',
										'text-white': selectedCategory === 'all',
									})}
									onClick={() => setSelectedCategory('all')}>
									Tất cả gói ({products.length})
								</Button>
								{categories.map((c) => (
									<Button
										key={c.category}
										size='sm'
										color={selectedCategory === c.category ? 'dark' : 'light'}
										className={classNames('rounded-pill px-3', {
											border: selectedCategory !== c.category,
											'text-white': selectedCategory === c.category,
										})}
										onClick={() => setSelectedCategory(c.category)}>
										{c.category} ({c.count})
									</Button>
								))}
							</div>
							<div className='col-lg-4'>
								<Input
									placeholder='Tìm ChatGPT, Claude, Gemini, Canva, Netflix, Office...'
									value={search}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setSearch(e.target.value)
									}
								/>
							</div>
						</div>
					</CardBody>
				</Card>

				{/* Luxury SaaS Product Grid */}
				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : filtered.length === 0 ? (
					<Card className='border-0 shadow-sm'>
						<CardBody className='text-center py-5 text-muted'>
							Chưa tìm thấy gói Phần mềm / AI phù hợp với từ khóa của bạn.
						</CardBody>
					</Card>
				) : (
					<div className='row g-4'>
						{filtered.map((p) => {
							const isManual = p.delivery_type === 'manual_fulfill';
							const inStock = isManual || (p.stock_count || 0) > 0;
							const op = getServiceOpStatusMeta(p.service_status);
							const isMaint = op.key === 'maintenance';
							const canBuy = inStock && !isMaint;
							const finalPrice = p.effective_price || p.price;
							const savePct =
								p.original_price > finalPrice
									? Math.round(
											((p.original_price - finalPrice) / p.original_price) *
												100,
									  )
									: 0;
							const brandKey = inferResourceBrand(p);
							return (
								<div className='col-md-6 col-xl-4' key={p.id}>
									<div
										className={classNames('s88-sw-card h-100', {
											'opacity-75': isMaint,
										})}>
										<div className='s88-sw-card-head'>
											<div className='d-flex align-items-center gap-3 min-w-0'>
												<div className='s88-sw-brand-tile'>
													<BrandLogo brand={brandKey} size={32} />
												</div>
												<div className='min-w-0'>
													<div className='s88-sw-cat text-truncate'>
														{p.category}
													</div>
													<div className='d-flex align-items-center gap-1 flex-wrap mt-1'>
														<span className='s88-sw-dur-pill'>
															<Icon icon='Schedule' size='sm' />
															<span>
																{formatDurationBadge(
																	p.duration_days,
																)}
															</span>
														</span>
														{p.badge && (
															<span className='s88-res-badge is-hot'>
																{p.badge}
															</span>
														)}
													</div>
												</div>
											</div>
											{savePct >= 10 && (
												<span className='s88-sw-save-pill s88-num'>
													-{savePct}%
												</span>
											)}
										</div>

										<div className='s88-sw-card-body'>
											<h5 className='fw-bold mb-2 s88-sw-title'>{p.name}</h5>
											<p className='small text-muted mb-3 s88-line-clamp-2'>
												{p.description}
											</p>

											<div className='s88-sw-features mb-3'>
												<div className='s88-sw-feat-item is-green'>
													<Icon icon='VerifiedUser' size='sm' />
													<span>{p.warranty}</span>
												</div>
												<div className='s88-sw-feat-item'>
													<Icon
														icon={isManual ? 'SupportAgent' : 'Bolt'}
														size='sm'
													/>
													<span>
														{isManual
															? 'Nâng cấp trực tiếp trên tài khoản chính chủ'
															: 'Giao tài khoản / Key tự động sau 1 giây'}
													</span>
												</div>
												<div className='s88-sw-feat-item'>
													<Icon icon='Inventory2' size='sm' />
													<span>
														{isManual
															? 'Nhận đơn nâng cấp liên tục'
															: inStock
															? `Sẵn ${formatNumber(
																	p.stock_count,
															  )} slot • Đã bán ${formatNumber(
																	p.sold_count,
															  )}`
															: 'Tạm hết slot'}
													</span>
												</div>
											</div>

											<div className='s88-sw-card-foot'>
												<div className='min-w-0'>
													<div className='s88-sw-price s88-num'>
														{formatVnd(finalPrice)}
													</div>
													{p.original_price > finalPrice && (
														<div className='s88-sw-orig s88-num'>
															Giá gốc {formatVnd(p.original_price)}
														</div>
													)}
												</div>
												<Button
													color={
														isMaint
															? 'danger'
															: canBuy
															? 'primary'
															: 'light'
													}
													isLight={isMaint}
													icon={isMaint ? 'Block' : 'ShoppingCart'}
													className='rounded-pill px-3 fw-semibold flex-shrink-0'
													isDisable={!canBuy}
													onClick={() => openBuyModal(p)}>
													{isMaint
														? 'Bảo trì'
														: isManual
														? 'Nâng cấp'
														: inStock
														? 'Mua ngay'
														: 'Hết hàng'}
												</Button>
											</div>
										</div>
									</div>
								</div>
							);
						})}
					</div>
				)}
			</Page>

			{/* Checkout & Instant Delivery Modal */}
			<Modal
				isOpen={buyModalOpen}
				setIsOpen={setBuyModalOpen}
				size='lg'
				isCentered
				titleId='buy-sw-modal'>
				<ModalHeader setIsOpen={setBuyModalOpen}>
					<ModalTitle id='buy-sw-modal'>
						{deliveredOrder ? (
							`Kích hoạt & bàn giao thành công - ${deliveredOrder.order_code}`
						) : (
							<span className='d-inline-flex align-items-center gap-2 flex-wrap'>
								{selectedProduct && (
									<BrandLogo
										brand={inferResourceBrand(selectedProduct)}
										size={26}
									/>
								)}
								<span>{selectedProduct?.name || 'Đặt mua gói bản quyền'}</span>
							</span>
						)}
					</ModalTitle>
				</ModalHeader>

				{deliveredOrder ? (
					<>
						<ModalBody>
							<div className='alert alert-success d-flex align-items-center mb-3'>
								<Icon icon='CheckCircle' size='lg' className='me-2' />
								<div>
									Đã thanh toán{' '}
									<strong>{formatVnd(deliveredOrder.total_price)}</strong> cho{' '}
									<strong>{deliveredOrder.quantity}</strong> gói. Đơn hàng đã lưu
									tại mục <strong>Gói đã mua</strong> để bạn tiện theo dõi hạn
									dùng &amp; bảo hành.
								</div>
							</div>
							{deliveredOrder.delivery_type === 'manual_fulfill' ? (
								<div className='p-3 rounded-3 bg-light border small'>
									<div className='fw-bold text-primary mb-1'>
										Đơn nâng cấp chính chủ đang được đội ngũ S88 xử lý!
									</div>
									<div>
										Thông tin bạn gửi:{' '}
										<code>{deliveredOrder.customer_input}</code>
									</div>
								</div>
							) : (
								<>
									<div className='small fw-bold mb-1'>
										Thông tin tài khoản / Key bàn giao ({deliveredItems.length}):
									</div>
									<textarea
										readOnly
										className='form-control font-monospace small'
										rows={Math.min(8, Math.max(4, deliveredItems.length + 1))}
										value={deliveredItems.join('\n')}
									/>
								</>
							)}
						</ModalBody>
						<ModalFooter>
							{deliveredItems.length > 0 && (
								<>
									<Button
										color='info'
										isLight
										icon='ContentCopy'
										onClick={async () => {
											await copyTextToClipboard(deliveredItems.join('\n'));
											showNotification(
												'Đã sao chép',
												'Đã copy thông tin tài khoản vào bộ nhớ tạm.',
												'success',
											);
										}}>
										Sao chép
									</Button>
									<Button
										color='success'
										icon='Download'
										onClick={() =>
											downloadTextFile(
												`${deliveredOrder.order_code}.txt`,
												deliveredItems.join('\n'),
											)
										}>
										Tải file .TXT
									</Button>
								</>
							)}
							<Button color='light' onClick={() => setBuyModalOpen(false)}>
								Đóng
							</Button>
						</ModalFooter>
					</>
				) : (
					<form onSubmit={handleConfirmBuy}>
						<ModalBody>
							{selectedProduct && (
								<>
									<div className='p-3 rounded-3 bg-light border mb-3 small'>
										<div className='d-flex flex-wrap justify-content-between gap-2 mb-1'>
											<span className='text-muted'>Thời hạn sử dụng:</span>
											<strong className='text-primary'>
												{formatDurationBadge(selectedProduct.duration_days)}
											</strong>
										</div>
										<div className='d-flex flex-wrap justify-content-between gap-2 mb-1'>
											<span className='text-muted'>Chế độ bảo hành:</span>
											<strong className='text-success'>
												{selectedProduct.warranty}
											</strong>
										</div>
										<div className='d-flex flex-wrap justify-content-between gap-2'>
											<span className='text-muted'>Đơn giá áp dụng VIP:</span>
											<strong className='s88-num'>
												{formatVnd(unitPrice)} / gói
											</strong>
										</div>
									</div>

									<div className='row g-3 mb-3'>
										<div className='col-sm-6'>
											<label
												htmlFor='sw-buy-qty'
												className='form-label fw-semibold small'>
												Số lượng gói (tối đa {maxStock})
											</label>
											<Input
												id='sw-buy-qty'
												type='number'
												min={1}
												max={Math.max(1, maxStock)}
												value={buyQty}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setBuyQty(Number(e.target.value))}
											/>
										</div>
										<div className='col-sm-6 d-flex flex-column justify-content-end'>
											<div className='small text-muted'>Tổng thanh toán</div>
											<div className='fs-4 fw-bold text-primary s88-num'>
												{formatVnd(totalPrice)}
											</div>
										</div>
									</div>

									{isManualProduct && (
										<div className='mb-3'>
											<label
												htmlFor='sw-customer-in'
												className='form-label fw-semibold small'>
												{selectedProduct.customer_input_label ||
													'Email / Tài khoản cần nâng cấp'}
											</label>
											<Input
												id='sw-customer-in'
												placeholder={
													selectedProduct.customer_input_placeholder ||
													'Nhập email tài khoản chính chủ của bạn...'
												}
												value={customerInput}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setCustomerInput(e.target.value)}
												required
											/>
										</div>
									)}

									<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 p-2 px-3 rounded-3 border small'>
										<span>
											Số dư hiện tại:{' '}
											<strong className='s88-num'>
												{formatVnd(currentUser?.balance || 0)}
											</strong>
										</span>
										{remainingBalance < 0 ? (
											<Button
												size='sm'
												color='danger'
												icon='QrCode2'
												onClick={() => {
													setBuyModalOpen(false);
													navigate('/deposit');
												}}>
												Thiếu {formatVnd(Math.abs(remainingBalance))} • Nạp
												ngay
											</Button>
										) : (
											<span className='text-success fw-semibold'>
												Còn lại: {formatVnd(remainingBalance)}
											</span>
										)}
									</div>
								</>
							)}
						</ModalBody>
						<ModalFooter>
							<Button
								color='light'
								type='button'
								onClick={() => setBuyModalOpen(false)}>
								Hủy
							</Button>
							<Button
								color='primary'
								type='submit'
								icon='ShoppingCart'
								isDisable={buying || remainingBalance < 0}>
								{buying ? 'Đang xử lý...' : `Thanh toán ${formatVnd(totalPrice)}`}
							</Button>
						</ModalFooter>
					</form>
				)}
			</Modal>
		</PageWrapper>
	);
};

export default SoftwareStorePage;

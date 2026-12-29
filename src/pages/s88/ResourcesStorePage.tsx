import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
	CountryBadge,
	CountryFlag,
	getCountryMeta,
	normalizeCountryCode,
} from '../../components/s88/CountryFlag';
import {
	apiRequest,
	copyTextToClipboard,
	downloadTextFile,
	formatNumber,
	formatVnd,
	getServiceOpStatusMeta,
	ICatalogGroup,
	IResourceOrder,
	IResourceProduct,
	ISmmUser,
} from '../../services/api';

const isSoftwareItem = (p: IResourceProduct): boolean =>
	(p.group_slug || '') === 'premium' ||
	/chatgpt|claude|gemini|cursor|openai|canva|capcut|netflix|spotify|youtube premium|adobe|windows|office|vpn|\bai\b/i.test(
		`${p.category || ''} ${p.name || ''}`,
	);

const ResourcesStorePage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();
	const initialGroup = searchParams.get('group') || 'all';

	const [products, setProducts] = useState<IResourceProduct[]>([]);
	const [groups, setGroups] = useState<ICatalogGroup[]>([]);
	const [categories, setCategories] = useState<
		{ category: string; group_slug?: string; product_count: number }[]
	>([]);
	const [selectedGroup, setSelectedGroup] = useState<string>(
		initialGroup === 'premium' ? 'all' : initialGroup,
	);
	const [selectedCategory, setSelectedCategory] = useState<string>('all');
	const [selectedCountry, setSelectedCountry] = useState<string>('all');
	const [search, setSearch] = useState<string>('');
	const [loading, setLoading] = useState<boolean>(true);

	// Purchase modal state
	const [buyModalOpen, setBuyModalOpen] = useState<boolean>(false);
	const [selectedProduct, setSelectedProduct] = useState<IResourceProduct | null>(null);
	const [buyQty, setBuyQty] = useState<number>(1);
	const [customerInput, setCustomerInput] = useState<string>('');
	const [buying, setBuying] = useState<boolean>(false);

	// Delivered result state
	const [deliveredOrder, setDeliveredOrder] = useState<IResourceOrder | null>(null);
	const [deliveredItems, setDeliveredItems] = useState<string[]>([]);

	const loadProducts = useCallback(async () => {
		setLoading(true);
		try {
			const res = await apiRequest<{
				products: IResourceProduct[];
				groups?: ICatalogGroup[];
				categories: { category: string; group_slug?: string; product_count: number }[];
			}>('/api/resources/products');
			const mmoProducts = (res.products || []).filter((p) => !isSoftwareItem(p));
			const mmoGroups = (res.groups || []).filter((g) => g.slug !== 'premium');
			const catCountMap = new Map<string, { category: string; group_slug?: string; product_count: number }>();
			mmoProducts.forEach((p) => {
				const key = `${p.group_slug || 'marketing'}::${p.category}`;
				const prev = catCountMap.get(key);
				if (prev) prev.product_count += 1;
				else
					catCountMap.set(key, {
						category: p.category,
						group_slug: p.group_slug || 'marketing',
						product_count: 1,
					});
			});
			setProducts(mmoProducts);
			setGroups(mmoGroups);
			setCategories(Array.from(catCountMap.values()));
		} catch (err: any) {
			showNotification('Lỗi tải kho tài nguyên', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadProducts();
	}, [loadProducts]);

	useEffect(() => {
		const g = searchParams.get('group');
		if (g === 'premium') {
			navigate('/software', { replace: true });
			return;
		}
		if (g) {
			setSelectedGroup(g);
			setSelectedCategory('all');
		}
	}, [searchParams, navigate]);

	const visibleCategories = useMemo(() => {
		if (selectedGroup === 'all') return categories;
		return categories.filter((c) => (c.group_slug || 'marketing') === selectedGroup);
	}, [categories, selectedGroup]);

	const availableCountries = useMemo(() => {
		const seen = new Set<string>();
		products.forEach((p) => {
			if (selectedGroup !== 'all' && (p.group_slug || 'marketing') !== selectedGroup) return;
			seen.add(normalizeCountryCode(p.country));
		});
		return Array.from(seen).map((code) => getCountryMeta(code));
	}, [products, selectedGroup]);

	const filtered = useMemo(() => {
		const q = search.trim().toLowerCase();
		return products.filter((p) => {
			if (selectedGroup !== 'all' && (p.group_slug || 'marketing') !== selectedGroup) {
				return false;
			}
			if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
			if (selectedCountry !== 'all' && normalizeCountryCode(p.country) !== selectedCountry) {
				return false;
			}
			if (
				q &&
				!p.name.toLowerCase().includes(q) &&
				!p.category.toLowerCase().includes(q) &&
				!p.description.toLowerCase().includes(q) &&
				!(p.country || '').toLowerCase().includes(q)
			) {
				return false;
			}
			return true;
		});
	}, [products, selectedGroup, selectedCategory, selectedCountry, search]);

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
	const maxStock = isManualProduct ? 20 : selectedProduct?.stock_count || 0;
	const remainingBalance = (currentUser?.balance || 0) - totalPrice;

	const handleConfirmBuy = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selectedProduct) return;
		if (!isManualProduct && (buyQty < 1 || buyQty > maxStock)) {
			showNotification(
				'Số lượng không hợp lệ',
				`Kho hiện chỉ còn ${maxStock} sản phẩm.`,
				'warning',
			);
			return;
		}
		if (isManualProduct && customerInput.trim().length < 3) {
			showNotification(
				'Thiếu thông tin nâng cấp',
				`Vui lòng điền ${
					selectedProduct.customer_input_label || 'Email / Tài khoản cần xử lý'
				}.`,
				'warning',
			);
			return;
		}
		if (remainingBalance < 0) {
			showNotification('Số dư không đủ', 'Vui lòng nạp thêm tiền qua VietQR.', 'danger');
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
			showNotification('Mua tài nguyên thành công', res.message, 'success');
			await loadProducts();
		} catch (err: any) {
			showNotification('Mua hàng thất bại', err.message, 'danger');
		} finally {
			setBuying(false);
		}
	};

	return (
		<PageWrapper title='Kho Tài Nguyên MMO'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='Storefront' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Kho Tài Nguyên MMO</div>
						<div className='small text-muted'>
							Via, Clone, BM Ads, Proxy &amp; Mail giao file .TXT 1 giây • Giảm{' '}
							<strong>{currentUser?.tier_discount || 0}%</strong> (
							{currentUser?.tier_label})
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<div className='d-flex align-items-center gap-2'>
						<Button
							color='light'
							icon='AutoAwesome'
							className='border fw-semibold s88-subheader-btn'
							onClick={() => navigate('/software')}>
							Phần mềm &amp; AI
						</Button>
						<Button
							color='light'
							icon='ReceiptLong'
							className='border fw-semibold s88-subheader-btn'
							onClick={() => navigate('/my-resources')}>
							Tài nguyên đã mua
						</Button>
					</div>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{/* MMO Warehouse Hero Banner */}
				<div className='s88-store-hero is-mmo mb-4'>
					<div className='row align-items-center g-3'>
						<div className='col-lg-8'>
							<div className='d-flex align-items-center gap-2 flex-wrap mb-2'>
								<span className='s88-store-pill is-cyan'>
									<Icon icon='Storefront' size='sm' />
									<span>KHO NGUYÊN LIỆU MMO &amp; ADS</span>
								</span>
								<span className='s88-store-pill'>
									Kho sẵn + Nguồn dự phòng API • Xuất file .TXT tức thì
								</span>
							</div>
							<h3 className='fw-bold mb-1 text-white'>
								Via Facebook, Clone, BM Ads, Proxy Sạch &amp; Gmail Cổ
							</h3>
							<div className='small s88-store-hero-sub'>
								Dữ liệu bàn giao chuẩn định dạng <code>UID|PASS|2FA|MAIL</code> hỗ
								trợ mua số lượng lớn, báo lỗi đổi mới 1 chạm và tính điểm{' '}
								<strong>Top Kho Tài Nguyên MMO</strong> hằng tháng.
							</div>
						</div>
						<div className='col-lg-4'>
							<div className='s88-store-hero-stats'>
								<div className='s88-store-hero-stat'>
									<div className='s88-store-hero-stat-val s88-num'>
										{products.length}
									</div>
									<div className='s88-store-hero-stat-lbl'>Mã sản phẩm</div>
								</div>
								<div className='s88-store-hero-stat'>
									<div className='s88-store-hero-stat-val is-emerald s88-num'>
										{formatNumber(
											products.reduce(
												(s, x) => s + Number(x.stock_count || 0),
												0,
											),
										)}
									</div>
									<div className='s88-store-hero-stat-lbl'>Sẵn trong kho</div>
								</div>
								<div className='s88-store-hero-stat'>
									<div className='s88-store-hero-stat-val is-gold s88-num'>
										-{currentUser?.tier_discount || 0}%
									</div>
									<div className='s88-store-hero-stat-lbl'>Ưu đãi VIP</div>
								</div>
							</div>
						</div>
					</div>
				</div>

				{/* Level 1: Dynamic Vertical Group Tabs (Auto-hidden when only 1 vertical has active products) */}
				{groups.length > 1 && (
					<div className='mb-3'>
						<div className='s88-hub-bar'>
							{groups.map((g) => (
								<button
									key={g.slug}
									type='button'
									className={`s88-hub-tab ${
										selectedGroup === g.slug ? 'is-active' : ''
									}`}
									onClick={() => {
										setSelectedGroup(g.slug);
										setSelectedCategory('all');
										setSelectedCountry('all');
									}}>
									<Icon icon={(g.icon || 'Category') as any} size='sm' />
									<span>
										{g.name} ({g.product_count || 0})
									</span>
								</button>
							))}
							<button
								type='button'
								className={`s88-hub-tab ${
									selectedGroup === 'all' ? 'is-active' : ''
								}`}
								onClick={() => {
									setSelectedGroup('all');
									setSelectedCategory('all');
									setSelectedCountry('all');
								}}>
								<Icon icon='Apps' size='sm' />
								<span>Tất cả ngành ({products.length})</span>
							</button>
						</div>
					</div>
				)}

				{/* Level 2: Category & Search Filter Bar */}
				<Card className='border-0 shadow-sm mb-4'>
					<CardBody className='py-3'>
						<div className='row g-3 align-items-center'>
							<div className='col-lg-8 s88-scroll-x'>
								{visibleCategories.map((c) => (
									<Button
										key={`${c.group_slug || 'm'}-${c.category}`}
										size='sm'
										color={selectedCategory === c.category ? 'dark' : 'light'}
										className={classNames({
											border: selectedCategory !== c.category,
											'text-white': selectedCategory === c.category,
										})}
										onClick={() => setSelectedCategory(c.category)}>
										{c.category} ({c.product_count})
									</Button>
								))}
								<Button
									size='sm'
									color={selectedCategory === 'all' ? 'dark' : 'light'}
									className={classNames({
										border: selectedCategory !== 'all',
										'text-white': selectedCategory === 'all',
									})}
									onClick={() => setSelectedCategory('all')}>
									Tất cả danh mục (
									{selectedGroup === 'all'
										? products.length
										: products.filter(
												(p) =>
													(p.group_slug || 'marketing') === selectedGroup,
										  ).length}
									)
								</Button>
							</div>
							<div className='col-lg-4'>
								<Input
									placeholder='Tìm Via FB, Clone, BM Ads, Proxy IPv4, Gmail cổ...'
									value={search}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setSearch(e.target.value)
									}
								/>
							</div>
						</div>
						{availableCountries.length > 1 && (
							<div className='d-flex align-items-center gap-2 flex-wrap mt-3 pt-2 border-top'>
								<span className='small text-muted fw-semibold'>
									Lọc theo quốc gia:
								</span>
								{availableCountries.map((c) => (
									<button
										key={c.code}
										type='button'
										className={classNames('s88-country-filter-btn', {
											'is-active': selectedCountry === c.code,
										})}
										onClick={() => setSelectedCountry(c.code)}>
										<CountryFlag code={c.code} width={16} />
										<span>{c.label}</span>
									</button>
								))}
								<button
									type='button'
									className={classNames('s88-country-filter-btn', {
										'is-active': selectedCountry === 'all',
									})}
									onClick={() => setSelectedCountry('all')}>
									Tất cả
								</button>
							</div>
						)}
					</CardBody>
				</Card>

				{/* Product Grid */}
				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : filtered.length === 0 ? (
					<Card className='border-0 shadow-sm'>
						<CardBody className='text-center py-5 text-muted'>
							Không tìm thấy sản phẩm tài nguyên phù hợp.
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
							const brandKey = inferResourceBrand(p);
							return (
								<div className='col-md-6 col-xl-4' key={p.id}>
									<Card
										stretch
										className={classNames(
											'border-0 shadow-sm mb-0 s88-card-hover',
											{ 'opacity-75': isMaint },
										)}>
										<div className='s88-res-card-head'>
											<div className='d-flex align-items-center gap-2 min-w-0'>
												<div className='s88-res-brand-box'>
													<BrandLogo brand={brandKey} size={26} />
												</div>
												<div className='min-w-0 lh-sm'>
													<div className='fw-bold small text-truncate'>
														{p.category}
													</div>
													<div className='mt-1'>
														<CountryBadge code={p.country} compact />
													</div>
												</div>
											</div>
											<div className='d-flex align-items-center gap-1 flex-shrink-0'>
												{p.badge && (
													<span className='s88-res-badge is-hot'>
														{p.badge}
													</span>
												)}
												{op.key !== 'active' && (
													<span
														className={`s88-res-badge is-${
															isMaint ? 'danger' : 'warning'
														}`}>
														{op.dot} {op.shortLabel}
													</span>
												)}
											</div>
										</div>

										<CardBody className='d-flex flex-column justify-content-between pt-3'>
											<div>
												<h5
													className='fw-bold mb-2 lh-snug'
													style={{ fontSize: '1.02rem' }}>
													{p.name}
												</h5>
												{(isMaint || op.key === 'slow') && (
													<div
														className={`s88-res-status-strip mb-2 ${
															isMaint ? 'is-maint' : 'is-slow'
														}`}>
														<Icon
															icon={
																isMaint
																	? 'ErrorOutline'
																	: 'Schedule'
															}
															size='sm'
															className='flex-shrink-0'
														/>
														<span>
															{p.status_note ||
																(isMaint
																	? 'Sản phẩm hiện đang tạm bảo trì.'
																	: 'Số lượng có hạn, cập nhật chậm hơn bình thường.')}
														</span>
													</div>
												)}
												<p
													className='small text-muted mb-3 s88-line-clamp-2'
													style={{ lineHeight: 1.55 }}>
													{p.description}
												</p>

												<div className='s88-res-spec-box mb-3'>
													<div className='s88-res-spec-row'>
														<span className='s88-res-spec-lbl'>
															Định dạng
														</span>
														<span className='s88-res-spec-val'>
															{isManual ? (
																<span className='text-info fw-semibold'>
																	Nâng cấp / Cấp thủ công
																</span>
															) : (
																<code
																	className='s88-res-format-code'
																	title={p.format_hint}>
																	{p.format_hint}
																</code>
															)}
														</span>
													</div>

													{Number(p.duration_days || 0) > 0 && (
														<div className='s88-res-spec-row'>
															<span className='s88-res-spec-lbl'>
																Thời hạn
															</span>
															<span className='s88-res-spec-val fw-bold text-primary'>
																{p.duration_days} ngày
															</span>
														</div>
													)}

													<div className='s88-res-spec-row is-warranty'>
														<span className='s88-res-spec-lbl'>
															<Icon
																icon='VerifiedUser'
																size='sm'
																color='success'
															/>
															<span>Bảo hành</span>
														</span>
														<span className='s88-res-spec-val text-success fw-semibold'>
															{p.warranty}
														</span>
													</div>

													<div className='s88-res-stock-bar'>
														<span
															className={`s88-res-stock-pill ${
																isManual || inStock
																	? 'is-ok'
																	: 'is-out'
															}`}>
															{isManual
																? 'Nhận đơn liên tục'
																: inStock
																? `Còn ${formatNumber(
																		p.stock_count,
																  )}`
																: 'Tạm hết hàng'}
														</span>
														<span className='text-muted fw-medium'>
															Đã bán {formatNumber(p.sold_count)}
														</span>
													</div>
												</div>
											</div>

											<div className='s88-res-card-foot'>
												<div className='min-w-0'>
													<div className='d-flex align-items-baseline gap-2 flex-wrap'>
														<span className='s88-res-price s88-num'>
															{formatVnd(
																p.effective_price || p.price,
															)}
														</span>
														{p.original_price >
															(p.effective_price || p.price) && (
															<span className='s88-res-save-tag'>
																-
																{Math.round(
																	((p.original_price -
																		(p.effective_price ||
																			p.price)) /
																		p.original_price) *
																		100,
																)}
																%
															</span>
														)}
													</div>
													{p.original_price >
														(p.effective_price || p.price) && (
														<div
															className='text-muted text-decoration-line-through'
															style={{ fontSize: '0.76rem' }}>
															{formatVnd(p.original_price)}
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
														? 'Đặt nâng cấp'
														: inStock
														? 'Mua ngay'
														: 'Hết hàng'}
												</Button>
											</div>
										</CardBody>
									</Card>
								</div>
							);
						})}
					</div>
				)}
			</Page>

			{/* Buy & Instant Delivery Modal */}
			<Modal
				isOpen={buyModalOpen}
				setIsOpen={setBuyModalOpen}
				size='lg'
				isCentered
				titleId='buy-res-modal'>
				<ModalHeader setIsOpen={setBuyModalOpen}>
					<ModalTitle id='buy-res-modal'>
						{deliveredOrder ? (
							`Giao tài nguyên thành công - ${deliveredOrder.order_code}`
						) : (
							<span className='d-inline-flex align-items-center gap-2 flex-wrap'>
								{selectedProduct && (
									<BrandLogo
										brand={inferResourceBrand(selectedProduct)}
										size={26}
									/>
								)}
								<span>{selectedProduct?.name || 'Mua tài nguyên'}</span>
								{selectedProduct && (
									<CountryBadge code={selectedProduct.country} compact />
								)}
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
									<strong>{deliveredOrder.quantity}</strong>{' '}
									{deliveredOrder.delivery_type === 'manual_fulfill'
										? 'gói nâng cấp / dịch vụ.'
										: 'tài nguyên.'}{' '}
									Đơn hàng đã được lưu vào mục <strong>Tài nguyên đã mua</strong>.
								</div>
							</div>
							{deliveredOrder.delivery_type === 'manual_fulfill' ? (
								<div className='p-3 rounded-3 bg-light border small'>
									<div className='fw-bold text-primary mb-1'>
										⏳ Đơn hàng đang được đội ngũ S88 xử lý!
									</div>
									<div>
										Thông tin bạn đã gửi:{' '}
										<code>{deliveredOrder.customer_input}</code>
									</div>
									<div className='text-muted mt-1'>
										Kết quả kích hoạt / bàn giao và ngày hết hạn sẽ tự động cập
										nhật trong mục <strong>Tài nguyên đã mua</strong>.
									</div>
								</div>
							) : (
								<>
									<div className='small fw-bold mb-1'>
										Dữ liệu bàn giao ({deliveredItems.length} dòng) - Định dạng:{' '}
										<code>{selectedProduct?.format_hint}</code>
									</div>
									<textarea
										readOnly
										className='form-control font-monospace small'
										rows={Math.min(10, Math.max(4, deliveredItems.length + 1))}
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
												`Đã copy ${deliveredItems.length} dòng tài nguyên!`,
												'success',
											);
										}}>
										Copy toàn bộ
									</Button>
									<Button
										color='success'
										icon='ReceiptLong'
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
							<Button color='primary' onClick={() => setBuyModalOpen(false)}>
								Đóng
							</Button>
						</ModalFooter>
					</>
				) : (
					<form onSubmit={handleConfirmBuy}>
						<ModalBody>
							{selectedProduct && (
								<>
									<div className='p-3 rounded-3 bg-l10-info small mb-3'>
										<div className='fw-bold mb-1'>{selectedProduct.name}</div>
										<div className='text-muted'>
											{isManualProduct ? (
												<span>
													🛠️ <strong>Dịch vụ nâng cấp chính chủ</strong>
													{Number(selectedProduct.duration_days || 0) > 0
														? ` • Thời hạn ${selectedProduct.duration_days} ngày`
														: ''}
												</span>
											) : (
												<>
													Định dạng:{' '}
													<code>{selectedProduct.format_hint}</code> • Tồn
													kho hiện tại:{' '}
													<strong className='text-success'>
														{maxStock}
													</strong>
													{Number(selectedProduct.duration_days || 0) > 0
														? ` • Hạn dùng ${selectedProduct.duration_days} ngày`
														: ''}
												</>
											)}
										</div>
									</div>

									{isManualProduct && (
										<div className='mb-3'>
											<label
												htmlFor='res-cust-input'
												className='form-label fw-bold'>
												{selectedProduct.customer_input_label ||
													'Thông tin tài khoản / Email cần nâng cấp'}{' '}
												<span className='text-danger'>*</span>
											</label>
											<Input
												id='res-cust-input'
												size='lg'
												placeholder={
													selectedProduct.customer_input_placeholder ||
													'Nhập chính xác Email / Tài khoản cần xử lý...'
												}
												value={customerInput}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setCustomerInput(e.target.value)}
												required
											/>
										</div>
									)}

									<div className='mb-3'>
										<label htmlFor='res-buy-qty' className='form-label fw-bold'>
											Số lượng muốn mua (tối đa {maxStock})
										</label>
										<Input
											id='res-buy-qty'
											type='number'
											size='lg'
											min={1}
											max={maxStock}
											value={buyQty}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setBuyQty(Number(e.target.value))
											}
											required
										/>
										<div className='d-flex gap-2 mt-2 flex-wrap'>
											{[1, 2, 5, 10]
												.filter((n) => n <= maxStock)
												.map((n) => (
													<Button
														key={n}
														size='sm'
														color='primary'
														isLight={buyQty !== n}
														onClick={() => setBuyQty(n)}>
														{n} cái
													</Button>
												))}
										</div>
									</div>

									<div className='p-3 rounded-3 bg-l10-primary'>
										<div className='d-flex justify-content-between small mb-1'>
											<span className='text-muted'>
												Đơn giá (đã áp chiết khấu):
											</span>
											<span className='fw-semibold'>
												{formatVnd(unitPrice)}
											</span>
										</div>
										<div className='d-flex justify-content-between align-items-center mb-1'>
											<span className='fw-bold'>Tổng thanh toán:</span>
											<span className='h4 fw-bold text-primary mb-0'>
												{formatVnd(totalPrice)}
											</span>
										</div>
										<div className='d-flex justify-content-between small'>
											<span className='text-muted'>Số dư sau khi mua:</span>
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
								</>
							)}
						</ModalBody>
						<ModalFooter>
							<Button color='light' onClick={() => setBuyModalOpen(false)}>
								Hủy
							</Button>
							{remainingBalance < 0 ? (
								<Button
									color='success'
									icon='QrCode2'
									onClick={() => navigate('/deposit')}>
									Nạp tiền VietQR ngay
								</Button>
							) : (
								<Button
									type='submit'
									color='primary'
									icon='CheckCircle'
									isDisable={buying || buyQty < 1 || buyQty > maxStock}>
									{buying && <Spinner isSmall inButton isGrow />}
									Thanh toán & Nhận hàng ngay ({formatVnd(totalPrice)})
								</Button>
							)}
						</ModalFooter>
					</form>
				)}
			</Modal>
		</PageWrapper>
	);
};

export default ResourcesStorePage;

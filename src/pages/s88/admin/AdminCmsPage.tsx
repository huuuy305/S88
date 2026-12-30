import React, { useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import SiteConfigContext from '../../../contexts/siteConfigContext';
import Logo from '../../../components/Logo';
import AnniversaryCrest from '../../../components/s88/AnniversaryCrest';
import PromoPercent3D from '../../../components/s88/PromoPercent3D';
import {
	apiRequest,
	DEFAULT_SITE_MODULES,
	IFaqItem,
	ISiteModules,
	ITierInfo,
	TBrandSeason,
} from '../../../services/api';

const BRAND_SEASON_OPTIONS: { id: TBrandSeason; label: string; desc: string }[] = [
	{ id: 'default', label: 'Mặc định', desc: 'Logo S88 PRO tiêu chuẩn' },
	{ id: 'noel', label: 'Giáng Sinh (Noel)', desc: 'Mũ ông già Noel trên chữ PRO' },
	{ id: 'tet', label: 'Tết Nguyên Đán', desc: 'Hoa mai vàng trên chữ PRO' },
	{ id: 'trungthu', label: 'Trung Thu', desc: 'Trăng vàng & đèn lồng trên chữ PRO' },
];

interface ICmsSettings {
	site_name: string;
	site_domain: string;
	site_tagline: string;
	login_slogan: string;
	hero_badge: string;
	hero_title: string;
	hero_highlight: string;
	hero_description: string;
	hero_slide2_badge: string;
	hero_slide2_title: string;
	hero_slide2_desc: string;
	hero_slide3_badge: string;
	hero_slide3_title: string;
	hero_slide3_desc: string;
	hero_image: string;
	brand_season: TBrandSeason;
	landing_years_exp: string;
	promo_section_title: string;
	promo_section_desc: string;
	terms_content: string;
	faqs: IFaqItem[];
	footer_text: string;
	legal_disclaimer: string;
	order_notice: string;
	deposit_notice: string;
	support_zalo: string;
	support_telegram: string;
	support_facebook: string;
	support_hotline: string;
	support_hours: string;
	modules: ISiteModules;
	tiers: ITierInfo[];
	tier_review?: {
		enabled: boolean;
		keep_ratio_percent: number;
		last_cycle?: string;
		current_cycle?: {
			cycleKey: string;
			label: string;
			endDateLabel: string;
			daysRemaining: number;
		};
	};
}

const compressBannerImage = (file: File): Promise<string> =>
	new Promise((resolve, reject) => {
		const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
		if (!allowed.includes(file.type)) {
			reject(new Error('Chỉ hỗ trợ ảnh PNG, JPG hoặc WEBP.'));
			return;
		}
		const reader = new FileReader();
		reader.onerror = () => reject(new Error('Không thể đọc file ảnh.'));
		reader.onload = () => {
			const img = new Image();
			img.onerror = () => reject(new Error('File ảnh không hợp lệ.'));
			img.onload = () => {
				const maxW = 1200;
				const scale = Math.min(1, maxW / img.width);
				const w = Math.round(img.width * scale);
				const h = Math.round(img.height * scale);
				const canvas = document.createElement('canvas');
				canvas.width = w;
				canvas.height = h;
				const ctx = canvas.getContext('2d');
				if (!ctx) {
					reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
					return;
				}
				ctx.drawImage(img, 0, 0, w, h);
				let dataUrl = canvas.toDataURL('image/webp', 0.82);
				if (!dataUrl.startsWith('data:image/webp')) {
					dataUrl = canvas.toDataURL('image/jpeg', 0.82);
				}
				if (dataUrl.length > 650000) {
					dataUrl = canvas.toDataURL('image/jpeg', 0.68);
				}
				resolve(dataUrl);
			};
			img.src = String(reader.result || '');
		};
		reader.readAsDataURL(file);
	});

const MODULE_CONTROLS: { key: keyof ISiteModules; title: string; desc: string }[] = [
	{
		key: 'resources',
		title: 'Kho Tài Nguyên Số (Via, Clone, Proxy, AI...)',
		desc: 'Tắt nếu bạn chỉ muốn chạy web thuần dịch vụ SMM giống Baostar.',
	},
	{
		key: 'combos',
		title: 'Combo 1 Chạm & Quà Dùng Thử 0đ',
		desc: 'Gói ghép nhiều dịch vụ chạy chung 1 link + quà tặng chạy thử miễn phí 0đ.',
	},
	{
		key: 'vip',
		title: 'Gói VIP Tự Động Theo Tháng',
		desc: 'Bán gói Auto-Like / Auto-View định kỳ theo tháng cho Fanpage & Kênh.',
	},
	{
		key: 'tools',
		title: 'Tiện ích MMO, Affiliate, Thuê Web Con & API',
		desc: 'Trang /tools gồm Hoa hồng giới thiệu, 2FA TOTP, Lọc định dạng, Thuê Web Con & API.',
	},
	{
		key: 'updates',
		title: 'Nhật ký Biến động & Sức khỏe Server',
		desc: 'Hiển thị lịch sử giảm giá/bảo trì và bảng đo tỉ lệ ổn định từng Server.',
	},
	{
		key: 'checkin',
		title: 'Điểm danh hằng ngày (100đ / ngày)',
		desc: 'Vòng lặp điểm danh tự động reset mỗi tuần trên trang Tổng quan.',
	},
	{
		key: 'leaderboard',
		title: 'Đua Top Tháng Vinh Danh',
		desc: 'Bảng xếp hạng tháng theo từng mảng (Dịch vụ MXH, Kho Tài Nguyên MMO, Phần mềm & AI Bản quyền) — tự tính đơn hoàn thành thật.',
	},
	{
		key: 'usdt',
		title: 'Cổng nạp tiền USDT Crypto (TRC20 / BEP20)',
		desc: 'Hiển thị thêm tab nạp USDT cạnh VietQR cho dân MMO & khách quốc tế.',
	},
	{
		key: 'show_demo_login',
		title: 'Nút "Đăng nhập nhanh Demo / Admin"',
		desc: 'Bật khi đang thử nghiệm - hãy TẮT 1 chạm khi đưa web lên chạy thật!',
	},
	{
		key: 'affiliate_withdraw',
		title: 'Rút tiền Hoa hồng về Ngân hàng',
		desc: 'Cho phép đối tác gửi lệnh rút từ Ví Hoa hồng riêng (có phí đối soát 10%).',
	},
	{
		key: 'affiliate_rewards',
		title: 'Chương trình Tích điểm & Đổi quà S88',
		desc: 'Hiển thị khu vực nhiệm vụ tích điểm & kho quà tặng & thẻ ví 3D trong trang Đối tác.',
	},
];

const AdminCmsPage = () => {
	const navigate = useNavigate();
	const { refreshSiteConfig } = useContext(SiteConfigContext);
	const [cms, setCms] = useState<ICmsSettings | null>(null);
	const [cmsDefaults, setCmsDefaults] = useState<{
		terms_content: string;
		faqs: IFaqItem[];
	} | null>(null);
	const [heroTab, setHeroTab] = useState<1 | 2 | 3>(1);
	const [loading, setLoading] = useState<boolean>(true);
	const [saving, setSaving] = useState<boolean>(false);

	const loadCms = useCallback(async () => {
		try {
			const res = await apiRequest<{
				cms: ICmsSettings;
				defaults?: { terms_content: string; faqs: IFaqItem[] };
			}>('/api/admin/cms');
			setCms({
				...res.cms,
				brand_season: (res.cms.brand_season || 'default') as TBrandSeason,
				faqs: Array.isArray(res.cms.faqs) ? res.cms.faqs : [],
				modules: { ...DEFAULT_SITE_MODULES, ...(res.cms.modules || {}) },
			});
			if (res.defaults) setCmsDefaults(res.defaults);
		} catch (err: any) {
			showNotification('Lỗi tải cấu hình CMS', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadCms();
	}, [loadCms]);

	const updateField = <K extends keyof ICmsSettings>(key: K, value: ICmsSettings[K]) => {
		setCms((prev) => (prev ? { ...prev, [key]: value } : prev));
	};

	const updateFaq = (index: number, field: keyof IFaqItem, value: string) => {
		setCms((prev) => {
			if (!prev) return prev;
			const nextFaqs = prev.faqs.map((item, idx) =>
				idx === index ? { ...item, [field]: value } : item,
			);
			return { ...prev, faqs: nextFaqs };
		});
	};

	const addFaq = () => {
		setCms((prev) =>
			prev
				? {
						...prev,
						faqs: [...prev.faqs, { q: '', a: '' }],
				  }
				: prev,
		);
	};

	const removeFaq = (index: number) => {
		setCms((prev) =>
			prev
				? {
						...prev,
						faqs: prev.faqs.filter((_, idx) => idx !== index),
				  }
				: prev,
		);
	};

	const toggleModule = (key: keyof ISiteModules, enabled: boolean) => {
		setCms((prev) =>
			prev
				? {
						...prev,
						modules: { ...prev.modules, [key]: enabled },
				  }
				: prev,
		);
	};

	const updateTier = (index: number, field: keyof ITierInfo, value: string | number) => {
		setCms((prev) => {
			if (!prev) return prev;
			const nextTiers = prev.tiers.map((t, i) =>
				i === index ? { ...t, [field]: value } : t,
			);
			return { ...prev, tiers: nextTiers };
		});
	};

	const handleSave = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!cms) return;
		setSaving(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/cms', {
				method: 'PUT',
				body: cms,
			});
			await refreshSiteConfig();
			showNotification('Lưu nội dung & phân hệ thành công', res.message, 'success');
		} catch (err: any) {
			showNotification('Lỗi lưu CMS', err.message, 'danger');
		} finally {
			setSaving(false);
		}
	};

	return (
		<PageWrapper requireAdmin title='Quản lý Giao diện & Nội dung Web (CMS)'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='DesignServices' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>
							Quản lý Giao diện & Nội dung hiển thị (CMS)
						</div>
						<div className='small text-muted'>
							Chỉnh sửa trực tiếp nội dung Trang chủ, Footer, Liên hệ hỗ trợ, Lưu ý
							đặt đơn/nạp tiền và Cấp bậc chiết khấu
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button
						color='light'
						icon='OpenInNew'
						className='border fw-semibold'
						onClick={() => navigate('/landing')}>
						Xem Landing Page
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{loading || !cms ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : (
					<form onSubmit={handleSave}>
						{/* 0. Dynamic Module Control Center */}
						<Card className='border-0 shadow-sm mb-4'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Tune' iconColor='warning'>
									<CardTitle>
										0. Bật / Tắt Linh Động Các Phân Hệ Website (Module Control)
									</CardTitle>
									<CardSubTitle>
										Tắt bất kỳ tính năng nào bạn chưa dùng để giao diện khách
										hàng siêu tinh gọn - bật lại bất cứ lúc nào trong 1 giây!
									</CardSubTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<div className='row g-3'>
									{MODULE_CONTROLS.map((m) => (
										<div className='col-md-6 col-xl-3' key={m.key}>
											<div
												className={`p-3 rounded-3 border h-100 ${
													cms.modules[m.key]
														? 'border-success border-start border-3'
														: 'opacity-75'
												}`}>
												<div className='form-check form-switch mb-1'>
													<input
														id={`mod-${m.key}`}
														type='checkbox'
														className='form-check-input'
														checked={Boolean(cms.modules[m.key])}
														onChange={(e) =>
															toggleModule(m.key, e.target.checked)
														}
													/>
													<label
														htmlFor={`mod-${m.key}`}
														className='form-check-label fw-bold small'>
														{m.title}
													</label>
												</div>
												<div className='small text-muted'>{m.desc}</div>
											</div>
										</div>
									))}
								</div>
							</CardBody>
						</Card>

						<div className='row g-4 mb-4'>
							{/* 1. Branding & Landing Page Hero */}
							<div className='col-lg-7'>
								<Card stretch className='border-0 shadow-sm mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='Home' iconColor='primary'>
											<CardTitle>
												1. Nội dung Trang chủ (Landing Page) & Thương hiệu
											</CardTitle>
											<CardSubTitle>
												Thay đổi sẽ cập nhật ngay trên trang giới thiệu công
												khai
											</CardSubTitle>
										</CardLabel>
									</CardHeader>
									<CardBody className='row g-3'>
										<div className='col-sm-4'>
											<label
												htmlFor='cms-name'
												className='form-label s88-field-label'>
												<span>Tên thương hiệu</span>
											</label>
											<Input
												id='cms-name'
												value={cms.site_name}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => updateField('site_name', e.target.value)}
											/>
										</div>
										<div className='col-sm-4'>
											<label
												htmlFor='cms-domain'
												className='form-label s88-field-label'>
												<span>Tên miền Website</span>
											</label>
											<Input
												id='cms-domain'
												placeholder='tenmien-cua-ban.vn'
												value={cms.site_domain || ''}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => updateField('site_domain', e.target.value)}
											/>
										</div>
										<div className='col-sm-4'>
											<label
												htmlFor='cms-years'
												className='form-label s88-field-label'>
												<span>
													Kinh nghiệm vận hành (tự đổi 6+, 7+, 8+, 10+...)
												</span>
											</label>
											<Input
												id='cms-years'
												placeholder='VD: 6+ Năm, 7+ Năm, 10+ Năm'
												value={cms.landing_years_exp || '6+ Năm'}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													updateField('landing_years_exp', e.target.value)
												}
											/>
											<div className='mt-2 d-flex align-items-center gap-2'>
												<span className='small text-muted'>Xem trước:</span>
												<AnniversaryCrest
													yearsText={cms.landing_years_exp || '6+ Năm'}
													variant='pill'
												/>
											</div>
										</div>
										<div className='col-12'>
											<div className='form-label s88-field-label mb-2'>
												<span>
													Phong cách Logo thương hiệu theo mùa lễ hội
													(Noel / Tết / Trung Thu)
												</span>
											</div>
											<div className='row g-2'>
												{BRAND_SEASON_OPTIONS.map((opt) => {
													const isActive =
														(cms.brand_season || 'default') === opt.id;
													return (
														<div
															className='col-sm-6 col-xl-3'
															key={opt.id}>
															<button
																type='button'
																className={`s88-cms-season-card w-100 text-start ${
																	isActive ? 'is-active' : ''
																}`}
																onClick={() =>
																	updateField(
																		'brand_season',
																		opt.id,
																	)
																}>
																<div className='mb-2 pt-3 pb-1'>
																	<Logo
																		height={28}
																		seasonOverride={opt.id}
																	/>
																</div>
																<div className='fw-bold small d-flex align-items-center justify-content-between'>
																	<span>{opt.label}</span>
																	{isActive && (
																		<Icon
																			icon='CheckCircle'
																			size='sm'
																			color='primary'
																		/>
																	)}
																</div>
																<div
																	className='text-muted'
																	style={{ fontSize: '0.73rem' }}>
																	{opt.desc}
																</div>
															</button>
														</div>
													);
												})}
											</div>
										</div>
										<div className='col-12'>
											<label
												htmlFor='cms-tag'
												className='form-label s88-field-label'>
												<span>Khẩu hiệu (Tagline / SEO Description)</span>
											</label>
											<Input
												id='cms-tag'
												value={cms.site_tagline}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => updateField('site_tagline', e.target.value)}
											/>
										</div>
										<div className='col-12'>
											<label
												htmlFor='cms-login-slogan'
												className='form-label s88-field-label'>
												<span>
													Khẩu hiệu trang Đăng nhập / Đăng ký (Login
													Slogan)
												</span>
											</label>
											<Input
												id='cms-login-slogan'
												value={cms.login_slogan || ''}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => updateField('login_slogan', e.target.value)}
											/>
										</div>
										<div className='col-12'>
											<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2'>
												<span className='form-label small fw-bold mb-0'>
													Nội dung 3 Slide Banner Hero (Landing Page)
												</span>
												<div className='s88-hub-bar py-1 px-1'>
													{([1, 2, 3] as const).map((n) => (
														<button
															key={n}
															type='button'
															className={`s88-hub-tab py-1 px-3 ${
																heroTab === n ? 'is-active' : ''
															}`}
															onClick={() => setHeroTab(n)}>
															<span>Slide {n}</span>
														</button>
													))}
												</div>
											</div>
										</div>
										{heroTab === 1 && (
											<>
												<div className='col-12'>
													<label
														htmlFor='cms-badge'
														className='form-label small fw-bold'>
														Nhãn nổi bật Slide 1 (Hero Badge)
													</label>
													<Input
														id='cms-badge'
														value={cms.hero_badge}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateField(
																'hero_badge',
																e.target.value,
															)
														}
													/>
												</div>
												<div className='col-sm-6'>
													<label
														htmlFor='cms-htitle'
														className='form-label small fw-bold'>
														Tiêu đề lớn Slide 1 (phần 1)
													</label>
													<Input
														id='cms-htitle'
														value={cms.hero_title}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateField(
																'hero_title',
																e.target.value,
															)
														}
													/>
												</div>
												<div className='col-sm-6'>
													<label
														htmlFor='cms-hhigh'
														className='form-label small fw-bold'>
														Tiêu đề nhấn màu Slide 1 (phần 2)
													</label>
													<Input
														id='cms-hhigh'
														value={cms.hero_highlight}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateField(
																'hero_highlight',
																e.target.value,
															)
														}
													/>
												</div>
												<div className='col-12'>
													<label
														htmlFor='cms-hdesc'
														className='form-label small fw-bold'>
														Đoạn mô tả Slide 1
													</label>
													<textarea
														id='cms-hdesc'
														className='form-control'
														rows={3}
														value={cms.hero_description}
														onChange={(e) =>
															updateField(
																'hero_description',
																e.target.value,
															)
														}
													/>
												</div>
											</>
										)}
										{heroTab === 2 && (
											<>
												<div className='col-12'>
													<label
														htmlFor='cms-s2-badge'
														className='form-label small fw-bold'>
														Nhãn nổi bật Slide 2
													</label>
													<Input
														id='cms-s2-badge'
														value={cms.hero_slide2_badge || ''}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateField(
																'hero_slide2_badge',
																e.target.value,
															)
														}
													/>
												</div>
												<div className='col-12'>
													<label
														htmlFor='cms-s2-title'
														className='form-label small fw-bold'>
														Tiêu đề Slide 2 (xuống dòng để tách 2 dòng)
													</label>
													<textarea
														id='cms-s2-title'
														className='form-control'
														rows={2}
														value={cms.hero_slide2_title || ''}
														onChange={(e) =>
															updateField(
																'hero_slide2_title',
																e.target.value,
															)
														}
													/>
												</div>
												<div className='col-12'>
													<label
														htmlFor='cms-s2-desc'
														className='form-label small fw-bold'>
														Đoạn mô tả Slide 2
													</label>
													<textarea
														id='cms-s2-desc'
														className='form-control'
														rows={3}
														value={cms.hero_slide2_desc || ''}
														onChange={(e) =>
															updateField(
																'hero_slide2_desc',
																e.target.value,
															)
														}
													/>
												</div>
											</>
										)}
										{heroTab === 3 && (
											<>
												<div className='col-12'>
													<label
														htmlFor='cms-s3-badge'
														className='form-label small fw-bold'>
														Nhãn nổi bật Slide 3
													</label>
													<Input
														id='cms-s3-badge'
														value={cms.hero_slide3_badge || ''}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateField(
																'hero_slide3_badge',
																e.target.value,
															)
														}
													/>
												</div>
												<div className='col-12'>
													<label
														htmlFor='cms-s3-title'
														className='form-label small fw-bold'>
														Tiêu đề Slide 3 (xuống dòng để tách 2 dòng)
													</label>
													<textarea
														id='cms-s3-title'
														className='form-control'
														rows={2}
														value={cms.hero_slide3_title || ''}
														onChange={(e) =>
															updateField(
																'hero_slide3_title',
																e.target.value,
															)
														}
													/>
												</div>
												<div className='col-12'>
													<label
														htmlFor='cms-s3-desc'
														className='form-label small fw-bold'>
														Đoạn mô tả Slide 3
													</label>
													<textarea
														id='cms-s3-desc'
														className='form-control'
														rows={3}
														value={cms.hero_slide3_desc || ''}
														onChange={(e) =>
															updateField(
																'hero_slide3_desc',
																e.target.value,
															)
														}
													/>
												</div>
											</>
										)}
										<div className='col-12'>
											<label
												htmlFor='cms-hero-img'
												className='form-label s88-field-label'>
												<span>
													Ảnh Hero Landing Page (Dán link ảnh hoặc Tải ảnh
													từ máy)
												</span>
												{cms.hero_image &&
													cms.hero_image !==
														'/assets/s88/hero-showcase.jpg' && (
														<button
															type='button'
															className='btn btn-link btn-sm p-0 text-danger text-decoration-none'
															onClick={() =>
																updateField(
																	'hero_image',
																	'/assets/s88/hero-showcase.jpg',
																)
															}>
															Dùng ảnh mặc định
														</button>
													)}
											</label>
											<div className='d-flex gap-2 flex-wrap align-items-center'>
												<Input
													id='cms-hero-img'
													className='flex-grow-1'
													placeholder='https://... hoặc bấm Tải ảnh bên cạnh'
													value={
														cms.hero_image?.startsWith('data:')
															? '(Đã tải ảnh từ máy tính)'
															: cms.hero_image || ''
													}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => updateField('hero_image', e.target.value)}
												/>
												<label className='btn btn-dark btn-sm mb-0 fw-semibold px-3 cursor-pointer'>
													<Icon
														icon='Upload'
														size='sm'
														className='me-1'
													/>
													Tải ảnh
													<input
														type='file'
														accept='image/png,image/jpeg,image/webp'
														className='d-none'
														onChange={async (e) => {
															const file = e.target.files?.[0];
															e.target.value = '';
															if (!file) return;
															try {
																const dataUrl =
																	await compressBannerImage(file);
																updateField('hero_image', dataUrl);
																showNotification(
																	'Đã tải ảnh Hero',
																	'Bấm Lưu bên dưới để áp dụng ra Landing Page.',
																	'success',
																);
															} catch (err: any) {
																showNotification(
																	'Lỗi tải ảnh',
																	err.message,
																	'danger',
																);
															}
														}}
													/>
												</label>
											</div>
											<div className='mt-2'>
												<img
													src={
														(cms.hero_image || '').startsWith('/assets/')
															? `${process.env.PUBLIC_URL || ''}${
																	cms.hero_image
															  }`
															: cms.hero_image ||
															  `${
																	process.env.PUBLIC_URL || ''
															  }/assets/s88/hero-showcase.jpg`
													}
													alt='Xem trước ảnh Hero'
													className='rounded-3 border'
													style={{
														maxHeight: 110,
														maxWidth: '100%',
														objectFit: 'cover',
													}}
												/>
											</div>
										</div>
										<div className='col-12'>
											<label
												htmlFor='cms-promo-title'
												className='form-label small fw-bold'>
												Tiêu đề mục Ưu đãi (Landing Page)
											</label>
											<Input
												id='cms-promo-title'
												value={cms.promo_section_title || ''}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													updateField(
														'promo_section_title',
														e.target.value,
													)
												}
											/>
										</div>
										<div className='col-12'>
											<label
												htmlFor='cms-promo-desc'
												className='form-label small fw-bold'>
												Mô tả mục Ưu đãi (Landing Page)
											</label>
											<textarea
												id='cms-promo-desc'
												className='form-control'
												rows={2}
												value={cms.promo_section_desc || ''}
												onChange={(e) =>
													updateField(
														'promo_section_desc',
														e.target.value,
													)
												}
											/>
										</div>
										<div className='col-12'>
											<label
												htmlFor='cms-footer'
												className='form-label small fw-bold'>
												Nội dung Footer (Bản quyền cuối trang)
											</label>
											<Input
												id='cms-footer'
												value={cms.footer_text}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => updateField('footer_text', e.target.value)}
											/>
										</div>
										<div className='col-12'>
											<label
												htmlFor='cms-disclaimer'
												className='form-label small fw-bold'>
												Tuyên bố tuân thủ pháp lý (Footer)
											</label>
											<textarea
												id='cms-disclaimer'
												className='form-control'
												rows={3}
												value={cms.legal_disclaimer || ''}
												onChange={(e) =>
													updateField('legal_disclaimer', e.target.value)
												}
											/>
										</div>
									</CardBody>
								</Card>
							</div>

							{/* 2. Contact & Support Channels */}
							<div className='col-lg-5'>
								<Card stretch className='border-0 shadow-sm mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='SupportAgent' iconColor='success'>
											<CardTitle>
												2. Kênh liên hệ & Hỗ trợ khách hàng
											</CardTitle>
											<CardSubTitle>
												Hiển thị ở Trang Hỗ trợ, Footer và Landing Page
											</CardSubTitle>
										</CardLabel>
									</CardHeader>
									<CardBody className='row g-3'>
										<div className='col-12'>
											<label
												htmlFor='cms-zalo'
												className='form-label small fw-bold'>
												Link Zalo hỗ trợ
											</label>
											<Input
												id='cms-zalo'
												placeholder='https://zalo.me/...'
												value={cms.support_zalo}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => updateField('support_zalo', e.target.value)}
											/>
										</div>
										<div className='col-12'>
											<label
												htmlFor='cms-tele'
												className='form-label small fw-bold'>
												Link Telegram hỗ trợ
											</label>
											<Input
												id='cms-tele'
												placeholder='https://t.me/...'
												value={cms.support_telegram}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													updateField('support_telegram', e.target.value)
												}
											/>
										</div>
										<div className='col-12'>
											<label
												htmlFor='cms-fb'
												className='form-label small fw-bold'>
												Link Fanpage Facebook
											</label>
											<Input
												id='cms-fb'
												placeholder='https://facebook.com/...'
												value={cms.support_facebook}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													updateField('support_facebook', e.target.value)
												}
											/>
										</div>
										<div className='col-sm-6'>
											<label
												htmlFor='cms-hotline'
												className='form-label small fw-bold'>
												Hotline / Số điện thoại
											</label>
											<Input
												id='cms-hotline'
												value={cms.support_hotline}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => updateField('support_hotline', e.target.value)}
											/>
										</div>
										<div className='col-sm-6'>
											<label
												htmlFor='cms-hours'
												className='form-label small fw-bold'>
												Khung giờ làm việc
											</label>
											<Input
												id='cms-hours'
												value={cms.support_hours}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => updateField('support_hours', e.target.value)}
											/>
										</div>
									</CardBody>
								</Card>
							</div>
						</div>

						{/* 3. Order & Deposit Notices */}
						<div className='row g-4 mb-4'>
							<div className='col-lg-6'>
								<Card stretch className='border-0 shadow-sm mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='Warning' iconColor='warning'>
											<CardTitle>
												3. Lưu ý khi đặt đơn (trang Tạo đơn mới)
											</CardTitle>
											<CardSubTitle>
												Mỗi dòng là 1 gạch đầu dòng hiển thị cho khách
											</CardSubTitle>
										</CardLabel>
									</CardHeader>
									<CardBody>
										<textarea
											className='form-control'
											rows={5}
											value={cms.order_notice}
											onChange={(e) =>
												updateField('order_notice', e.target.value)
											}
										/>
									</CardBody>
								</Card>
							</div>
							<div className='col-lg-6'>
								<Card stretch className='border-0 shadow-sm mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='QrCode2' iconColor='info'>
											<CardTitle>
												4. Lưu ý nạp tiền (trang Nạp tiền VietQR)
											</CardTitle>
											<CardSubTitle>
												Mỗi dòng là 1 gạch đầu dòng hiển thị dưới mã QR
											</CardSubTitle>
										</CardLabel>
									</CardHeader>
									<CardBody>
										<textarea
											className='form-control'
											rows={5}
											value={cms.deposit_notice}
											onChange={(e) =>
												updateField('deposit_notice', e.target.value)
											}
										/>
									</CardBody>
								</Card>
							</div>
						</div>

						{/* 4. Dynamic Member Tiers & Discount */}
						<Card className='border-0 shadow-sm mb-4'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Star' iconColor='warning'>
									<CardTitle>
										5. Cấp bậc thành viên & Mức chiết khấu (Áp dụng thật khi đặt
										đơn)
									</CardTitle>
									<CardSubTitle>
										Tùy chỉnh tên cấp bậc, % giảm giá (tự động đổi số 3D Vàng
										Kim trên Landing Page) và mốc tổng nạp lên hạng
									</CardSubTitle>
								</CardLabel>
								<div className='d-none d-md-flex align-items-center gap-2 px-3 py-2 rounded-3 bg-dark'>
									<span className='small text-white-50 fw-semibold'>
										Xem trước Landing:
									</span>
									<PromoPercent3D
										value={Math.max(
											0,
											...cms.tiers.map((t) => Number(t.discountPercent || 0)),
										)}
										compact
									/>
								</div>
							</CardHeader>
							<CardBody>
								<div className='row g-3'>
									{cms.tiers.map((tier, idx) => (
										<div className='col-md-6 col-xl-3' key={tier.key}>
											<div
												className={`p-3 rounded-3 border bg-l10-${tier.color}`}>
												<div className='small text-muted fw-bold mb-2'>
													Mã cấp: <code>{tier.key}</code>
												</div>
												<div className='mb-2'>
													<label
														htmlFor={`tier-label-${tier.key}`}
														className='form-label small fw-semibold mb-1'>
														Tên hiển thị
													</label>
													<Input
														id={`tier-label-${tier.key}`}
														value={tier.label}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateTier(idx, 'label', e.target.value)
														}
													/>
												</div>
												<div className='mb-2'>
													<label
														htmlFor={`tier-disc-${tier.key}`}
														className='form-label small fw-semibold mb-1'>
														Chiết khấu (%)
													</label>
													<Input
														id={`tier-disc-${tier.key}`}
														type='number'
														min={0}
														max={80}
														value={tier.discountPercent}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateTier(
																idx,
																'discountPercent',
																Number(e.target.value),
															)
														}
													/>
												</div>
												<div>
													<label
														htmlFor={`tier-min-${tier.key}`}
														className='form-label small fw-semibold mb-1'>
														Tổng nạp tối thiểu (VNĐ)
													</label>
													<Input
														id={`tier-min-${tier.key}`}
														type='number'
														min={0}
														step={100000}
														value={tier.minDeposit}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateTier(
																idx,
																'minDeposit',
																Number(e.target.value),
															)
														}
													/>
												</div>
											</div>
										</div>
									))}
								</div>

								{/* Semi-Annual VIP Tier Review Controls (Shopee-style 01/01 & 01/07) */}
								<div className='s88-quest-stat-tile mt-4'>
									<div className='row g-3 align-items-center'>
										<div className='col-lg-5'>
											<div className='form-check form-switch mb-1'>
												<input
													id='cms-tier-review-on'
													type='checkbox'
													className='form-check-input'
													checked={Boolean(cms.tier_review?.enabled)}
													onChange={(e) =>
														setCms((prev) =>
															prev
																? {
																		...prev,
																		tier_review: {
																			enabled:
																				e.target.checked,
																			keep_ratio_percent:
																				prev.tier_review
																					?.keep_ratio_percent ??
																				20,
																			last_cycle:
																				prev.tier_review
																					?.last_cycle,
																			current_cycle:
																				prev.tier_review
																					?.current_cycle,
																		},
																  }
																: prev,
														)
													}
												/>
												<label
													htmlFor='cms-tier-review-on'
													className='form-check-label fw-bold small'>
													Bật xét hạ bậc VIP 6 tháng/lần (01/01 &amp;
													01/07 kiểu Shopee)
												</label>
											</div>
											<div className='small text-muted'>
												Mỗi kỳ chỉ hạ tối đa 1 bậc. User được khóa{' '}
												<strong>Giữ hạng vĩnh viễn</strong> sẽ không bao
												giờ bị hạ.
												{cms.tier_review?.current_cycle
													? ` Kỳ hiện tại: ${cms.tier_review.current_cycle.label}.`
													: ''}
											</div>
										</div>
										<div className='col-sm-6 col-lg-3'>
											<label
												htmlFor='cms-tier-keep-ratio'
												className='form-label small fw-bold mb-1'>
												Mức giữ hạng (% mốc lên)
											</label>
											<Input
												id='cms-tier-keep-ratio'
												type='number'
												min={5}
												max={100}
												value={cms.tier_review?.keep_ratio_percent ?? 20}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													setCms((prev) =>
														prev
															? {
																	...prev,
																	tier_review: {
																		enabled: Boolean(
																			prev.tier_review
																				?.enabled,
																		),
																		keep_ratio_percent: Number(
																			e.target.value,
																		),
																		last_cycle:
																			prev.tier_review
																				?.last_cycle,
																		current_cycle:
																			prev.tier_review
																				?.current_cycle,
																	},
															  }
															: prev,
													)
												}
											/>
										</div>
										<div className='col-sm-6 col-lg-4 d-flex gap-2 justify-content-lg-end'>
											<Button
												type='button'
												size='sm'
												color='light'
												className='border fw-semibold'
												onClick={async () => {
													try {
														const r = await apiRequest<{
															message: string;
														}>('/api/admin/tiers/run-review', {
															method: 'POST',
															body: { dry_run: true },
														});
														showNotification(
															'Xem trước xét hạng',
															r.message,
															'info',
														);
													} catch (err: any) {
														showNotification(
															'Lỗi xem trước',
															err.message,
															'danger',
														);
													}
												}}>
												Xem trước kỳ hiện tại
											</Button>
										</div>
									</div>
								</div>
							</CardBody>
						</Card>

						{/* 6. FAQ Editor (Landing Page) */}
						<Card className='border-0 shadow-sm mb-4'>
							<CardHeader borderSize={1}>
								<CardLabel icon='HelpOutline' iconColor='success'>
									<CardTitle>
										6. Câu hỏi thường gặp trên Trang chủ (FAQ -{' '}
										{cms.faqs.length} câu)
									</CardTitle>
									<CardSubTitle>
										Đã soạn sẵn nội dung mẫu - sửa trực tiếp, thêm mới hoặc xóa
										bất kỳ câu hỏi nào
									</CardSubTitle>
								</CardLabel>
								<div className='d-flex gap-2'>
									{cmsDefaults?.faqs && (
										<Button
											type='button'
											size='sm'
											color='light'
											className='border fw-semibold'
											icon='Restore'
											onClick={() =>
												updateField('faqs', cmsDefaults.faqs)
											}>
											Khôi phục mẫu
										</Button>
									)}
									<Button
										type='button'
										size='sm'
										color='primary'
										icon='Add'
										className='fw-semibold'
										onClick={addFaq}>
										Thêm câu hỏi
									</Button>
								</div>
							</CardHeader>
							<CardBody className='d-flex flex-column gap-3'>
								{cms.faqs.map((item, idx) => (
									<div
										key={`faq-${idx}`}
										className='p-3 rounded-3 border bg-light'>
										<div className='d-flex align-items-center justify-content-between mb-2'>
											<span className='badge bg-l10-primary text-primary fw-bold'>
												Câu #{idx + 1}
											</span>
											<Button
												type='button'
												size='sm'
												color='danger'
												isLight
												icon='DeleteOutline'
												onClick={() => removeFaq(idx)}>
												Xóa
											</Button>
										</div>
										<div className='mb-2'>
											<Input
												placeholder='Nhập câu hỏi...'
												value={item.q}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => updateFaq(idx, 'q', e.target.value)}
											/>
										</div>
										<textarea
											className='form-control'
											rows={2}
											placeholder='Nhập câu trả lời...'
											value={item.a}
											onChange={(e) => updateFaq(idx, 'a', e.target.value)}
										/>
									</div>
								))}
							</CardBody>
						</Card>

						{/* 7. Terms of Service Editor */}
						<Card className='border-0 shadow-sm mb-4'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Gavel' iconColor='info'>
									<CardTitle>
										7. Điều khoản &amp; Chính sách sử dụng (/terms)
									</CardTitle>
									<CardSubTitle>
										Định dạng hỗ trợ tự chia mục lục đẹp: <code>## 01. Tiêu đề</code>,{' '}
										<code>&gt; Tóm tắt</code>, <code>- Nội dung</code>
									</CardSubTitle>
								</CardLabel>
								<div className='d-flex gap-2'>
									{cmsDefaults?.terms_content && (
										<Button
											type='button'
											size='sm'
											color='light'
											className='border fw-semibold'
											icon='Restore'
											onClick={() =>
												updateField(
													'terms_content',
													cmsDefaults.terms_content,
												)
											}>
											Khôi phục 9 điều khoản mẫu
										</Button>
									)}
									<Button
										type='button'
										size='sm'
										color='light'
										className='border fw-semibold'
										icon='OpenInNew'
										onClick={() => navigate('/terms')}>
										Xem trang /terms
									</Button>
								</div>
							</CardHeader>
							<CardBody>
								<textarea
									className='form-control font-monospace small'
									rows={14}
									style={{ lineHeight: 1.65 }}
									value={cms.terms_content || ''}
									onChange={(e) => updateField('terms_content', e.target.value)}
								/>
							</CardBody>
						</Card>

						<div className='d-flex justify-content-end'>
							<Button
								type='submit'
								color='primary'
								size='lg'
								icon='CheckCircle'
								className='px-5 fw-bold'
								isDisable={saving}>
								{saving && <Spinner isSmall inButton isGrow />}
								Lưu toàn bộ nội dung Web & Cấp bậc
							</Button>
						</div>
					</form>
				)}
			</Page>
		</PageWrapper>
	);
};

export default AdminCmsPage;

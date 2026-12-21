import React, { useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import AuthContext from '../../contexts/authContext';
import BrandLogo from '../../components/s88/BrandLogo';
import { CountryBadge, CountryFlag, inferServiceOrigin } from '../../components/s88/CountryFlag';
import {
	apiRequest,
	formatCategoryDisplayName,
	formatNumber,
	formatServiceDisplayName,
	formatVnd,
	ISmmService,
	PLATFORM_LIST,
} from '../../services/api';

const ServicesPage = () => {
	const { currentUser } = useContext(AuthContext);
	const navigate = useNavigate();

	const [services, setServices] = useState<ISmmService[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [platform, setPlatform] = useState<string>('all');
	const [originFilter, setOriginFilter] = useState<'all' | 'vn' | 'intl'>('all');
	const [search, setSearch] = useState<string>('');
	const [refillOnly, setRefillOnly] = useState<boolean>(false);

	useEffect(() => {
		apiRequest<{ services: ISmmService[] }>('/api/services')
			.then((res) => setServices(res.services || []))
			.catch(() => {})
			.finally(() => setLoading(false));
	}, []);

	const filtered = useMemo(() => {
		const q = search.trim().toLowerCase();
		return services.filter((s) => {
			if (platform !== 'all' && s.platform !== platform) return false;
			if (originFilter === 'vn' && inferServiceOrigin(s).code !== 'VN') return false;
			if (originFilter === 'intl' && inferServiceOrigin(s).code === 'VN') return false;
			if (refillOnly && !s.refill) return false;
			if (
				q &&
				!s.name.toLowerCase().includes(q) &&
				!s.category.toLowerCase().includes(q) &&
				!s.provider_service_id.toLowerCase().includes(q)
			) {
				return false;
			}
			return true;
		});
	}, [services, platform, originFilter, search, refillOnly]);

	return (
		<PageWrapper title='Bảng giá dịch vụ'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='ListAlt' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Bảng giá dịch vụ toàn hệ thống</div>
						<div className='small text-muted'>
							Giá đang hiển thị đã áp dụng chiết khấu cấp bậc{' '}
							<strong className='text-primary'>
								{currentUser?.tier_label} (-{currentUser?.tier_discount || 0}%)
							</strong>
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button
						color='primary'
						icon='AddShoppingCart'
						onClick={() => navigate('/new-order')}>
						Tạo đơn ngay
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<Card className='border-0 shadow-sm'>
					<CardHeader borderSize={1}>
						<CardLabel icon='Search' iconColor='primary'>
							<CardTitle>Danh mục dịch vụ ({filtered.length})</CardTitle>
							<CardSubTitle>Đơn giá tính theo 1.000 lượt tương tác</CardSubTitle>
						</CardLabel>
						<div className='d-flex gap-2 flex-wrap'>
							<Input
								placeholder='Tìm theo tên gói, nền tảng, ID...'
								value={search}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setSearch(e.target.value)
								}
								style={{ minWidth: 250 }}
							/>
							<Button
								color='success'
								isLight={!refillOnly}
								icon='Verified'
								onClick={() => setRefillOnly(!refillOnly)}>
								Chỉ xem gói Bảo hành
							</Button>
						</div>
					</CardHeader>
					<CardBody>
						<div className='d-flex flex-wrap gap-2 mb-3'>
							{PLATFORM_LIST.map((p) => (
								<button
									key={p.key}
									type='button'
									className={`s88-platform-chip is-sm ${
										platform === p.key ? 'is-active' : ''
									}`}
									onClick={() => setPlatform(p.key)}>
									<BrandLogo brand={p.key} size={20} />
									<span>{p.label}</span>
								</button>
							))}
						</div>
						<div className='d-flex align-items-center gap-2 flex-wrap mb-4'>
							<span className='small text-muted fw-semibold'>Xuất xứ dịch vụ:</span>
							<button
								type='button'
								className={`s88-country-filter-btn ${
									originFilter === 'vn' ? 'is-active' : ''
								}`}
								onClick={() => setOriginFilter('vn')}>
								<CountryFlag code='VN' width={16} />
								<span>Việt Nam</span>
							</button>
							<button
								type='button'
								className={`s88-country-filter-btn ${
									originFilter === 'intl' ? 'is-active' : ''
								}`}
								onClick={() => setOriginFilter('intl')}>
								<CountryFlag code='GLOBAL' width={16} />
								<span>Quốc tế</span>
							</button>
							<button
								type='button'
								className={`s88-country-filter-btn ${
									originFilter === 'all' ? 'is-active' : ''
								}`}
								onClick={() => setOriginFilter('all')}>
								Tất cả
							</button>
						</div>

						{loading ? (
							<div className='text-center py-5'>
								<Spinner color='primary' />
							</div>
						) : (
							<div className='table-responsive'>
								<table className='table table-modern table-hover align-middle'>
									<thead>
										<tr>
											<th>Mã Server</th>
											<th>Dịch vụ & Mô tả</th>
											<th>Giá của bạn / 1k</th>
											<th>Min – Max</th>
											<th>Thời gian TB</th>
											<th>Bảo hành</th>
											<th className='text-end'>Mua ngay</th>
										</tr>
									</thead>
									<tbody>
										{filtered.map((s) => {
											const origin = inferServiceOrigin(s);
											return (
												<tr key={s.id}>
													<td>
														<span className='badge bg-dark text-white fw-bold'>
															#{s.provider_service_id}
														</span>
													</td>
													<td>
														<div className='d-flex align-items-start gap-2'>
															<BrandLogo
																brand={s.platform}
																size={26}
																className='mt-1'
															/>
															<div>
																<div className='fw-bold d-flex align-items-center gap-2 flex-wrap'>
																	<span>
																		{formatServiceDisplayName(
																			s.name,
																		)}
																	</span>
																	<CountryBadge
																		code={origin.code}
																		compact
																	/>
																</div>
																<div className='small text-muted'>
																	{formatCategoryDisplayName(
																		s.category,
																	)}
																</div>
																{s.description && (
																	<div className='small text-muted fst-italic mt-1'>
																		{s.description}
																	</div>
																)}
															</div>
														</div>
													</td>
													<td>
														<div className='fw-bold text-primary fs-6'>
															{formatVnd(s.effective_rate)}
														</div>
														{s.base_rate &&
															s.base_rate > s.effective_rate && (
																<div className='small text-muted text-decoration-line-through'>
																	{formatVnd(s.base_rate)}
																</div>
															)}
													</td>
													<td className='small'>
														{formatNumber(s.min_qty)} –{' '}
														{formatNumber(s.max_qty)}
													</td>
													<td className='small text-muted'>
														{s.average_time}
													</td>
													<td>
														{s.refill ? (
															<span className='badge bg-l10-success text-success'>
																Có bảo hành
															</span>
														) : (
															<span className='badge bg-l10-light text-muted'>
																Không BH
															</span>
														)}
													</td>
													<td className='text-end'>
														<Button
															size='sm'
															color='primary'
															isLight
															icon='ShoppingCart'
															onClick={() =>
																navigate(
																	`/new-order?service=${s.id}`,
																)
															}>
															Đặt ngay
														</Button>
													</td>
												</tr>
											);
										})}
									</tbody>
								</table>
							</div>
						)}
					</CardBody>
				</Card>
			</Page>
		</PageWrapper>
	);
};

export default ServicesPage;

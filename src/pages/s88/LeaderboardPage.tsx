import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, {
	CardActions,
	CardBody,
	CardHeader,
	CardLabel,
	CardSubTitle,
	CardTitle,
} from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Spinner from '../../components/bootstrap/Spinner';
import {
	apiRequest,
	formatNumber,
	formatVnd,
	ILeaderboardEntry,
	ILeaderboardResponse,
	TLeaderboardCategory,
} from '../../services/api';

const formatCountdown = (seconds: number): string => {
	if (seconds <= 0) return 'Đã kết thúc tháng';
	const d = Math.floor(seconds / 86400);
	const h = Math.floor((seconds % 86400) / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	return `${d} ngày ${h} giờ ${m} phút`;
};

const formatMonthLabel = (monthKey: string): string => {
	const [y, m] = String(monthKey || '').split('-');
	if (!y || !m) return monthKey;
	return `Tháng ${m}/${y}`;
};

const formatMetric = (val: number, unit: string): string =>
	unit === 'đơn' ? `${formatNumber(val)} đơn` : formatVnd(val);

const getInitials = (name: string): string => {
	const clean = String(name || '')
		.replace(/^@/, '')
		.replace(/\*/g, '')
		.trim();
	return (clean.slice(0, 2) || 'S8').toUpperCase();
};

const RACE_ICONS: Record<
	TLeaderboardCategory,
	{ icon: 'TrendingUp' | 'Storefront' | 'AutoAwesome'; color: string }
> = {
	smm: { icon: 'TrendingUp', color: '#e11d2e' },
	resource: { icon: 'Storefront', color: '#0ea5e9' },
	ai: { icon: 'AutoAwesome', color: '#f59e0b' },
};

const LeaderboardPage = () => {
	const navigate = useNavigate();
	const [category, setCategory] = useState<TLeaderboardCategory>('smm');
	const [monthKey, setMonthKey] = useState<string>('');
	const [topLimit, setTopLimit] = useState<10 | 50>(50);
	const [data, setData] = useState<ILeaderboardResponse | null>(null);
	const [loading, setLoading] = useState<boolean>(true);
	const [remainingSec, setRemainingSec] = useState<number>(0);

	const loadBoard = useCallback(
		async (targetCat: TLeaderboardCategory, targetLimit: number, targetMonth?: string) => {
			setLoading(true);
			try {
				const params = new URLSearchParams({
					category: targetCat,
					limit: String(targetLimit),
				});
				if (targetMonth) params.set('month', targetMonth);
				const res = await apiRequest<ILeaderboardResponse>(
					`/api/growth/leaderboard?${params.toString()}`,
				);
				setData(res);
				setRemainingSec(res.remaining_seconds || 0);
				if (!targetMonth) setMonthKey(res.month_key);
			} catch {
				// ignore
			} finally {
				setLoading(false);
			}
		},
		[],
	);

	useEffect(() => {
		loadBoard(category, topLimit, monthKey || undefined);
	}, [loadBoard, category, topLimit, monthKey]);

	useEffect(() => {
		if (!data?.is_current_month || remainingSec <= 0) return undefined;
		const timer = window.setInterval(() => {
			setRemainingSec((s) => Math.max(0, s - 60));
		}, 60000);
		return () => window.clearInterval(timer);
	}, [data?.is_current_month, remainingSec]);

	const unit = data?.category_meta?.unit || 'đ';
	const tiers = data?.category_meta?.tiers || data?.config?.tiers || [];
	const rankings = data?.rankings || [];
	const rank1 = rankings[0] || null;
	const rank2 = rankings[1] || null;
	const rank3 = rankings[2] || null;

	// Arrange Olympic podium visually: [2nd, 1st (center elevated), 3rd]
	const podiumSlots: {
		rankNum: 1 | 2 | 3;
		entry: ILeaderboardEntry | null;
		tier: typeof tiers[number] | null;
		variant: 'gold' | 'silver' | 'bronze';
		colCls: string;
	}[] = [
		{
			rankNum: 2,
			entry: rank2,
			tier: tiers.find((t) => 2 >= t.rank_from && 2 <= t.rank_to) || null,
			variant: 'silver',
			colCls: 'col-md-4 order-2 order-md-1',
		},
		{
			rankNum: 1,
			entry: rank1,
			tier: tiers.find((t) => 1 >= t.rank_from && 1 <= t.rank_to) || null,
			variant: 'gold',
			colCls: 'col-md-4 order-1 order-md-2 s88-podium-col-gold',
		},
		{
			rankNum: 3,
			entry: rank3,
			tier: tiers.find((t) => 3 >= t.rank_from && 3 <= t.rank_to) || null,
			variant: 'bronze',
			colCls: 'col-md-4 order-3 order-md-3',
		},
	];

	const my = data?.my_status;
	const myProgress =
		my && my.min_spend > 0
			? Math.min(100, Math.round(((my.metric_value || 0) / my.min_spend) * 100))
			: my?.qualified
			? 100
			: 0;

	return (
		<PageWrapper title='Đua Top Tháng S88 — Thưởng Tiền Mặt & Quà Tặng'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='EmojiEvents' size='2x' color='warning' className='me-2' />
					<div className='lh-sm'>
						<div className='fw-bold fs-5'>
							{data?.config.title || 'Đua Top Tháng S88'}
						</div>
						<div className='small text-muted'>
							{data?.config.subtitle ||
								'3 bảng xếp hạng riêng: Dịch vụ MXH, Kho Tài Nguyên và Dịch vụ AI & Premium • Reset 00:00 mùng 1 hàng tháng'}
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<select
						aria-label='Chọn tháng đua top'
						className='form-select form-select-sm'
						style={{ width: 155 }}
						value={monthKey || data?.month_key || ''}
						onChange={(e) => setMonthKey(e.target.value)}>
						{(data?.available_months || []).map((mk) => (
							<option key={mk} value={mk}>
								{formatMonthLabel(mk)}
							</option>
						))}
					</select>
					<Button
						size='sm'
						color='primary'
						icon={
							category === 'ai'
								? 'AutoAwesome'
								: category === 'resource'
								? 'Storefront'
								: 'AddShoppingCart'
						}
						className='fw-semibold'
						onClick={() =>
							navigate(
								category === 'ai'
									? '/resources?group=premium'
									: category === 'resource'
									? '/resources'
									: '/new-order',
							)
						}>
						{category === 'ai'
							? 'Mua Dịch vụ AI'
							: category === 'resource'
							? 'Mua Kho Tài Nguyên'
							: 'Đặt đơn tăng tốc'}
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{loading && !data ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : !data?.config.enabled ? (
					<Card className='text-center py-5'>
						<CardBody>
							<Icon icon='EmojiEvents' size='3x' color='secondary' className='mb-2' />
							<h5 className='fw-bold'>Chương trình Đua Top Tháng đang tạm nghỉ</h5>
							<p className='text-muted small mb-0'>
								Hãy theo dõi Bảng tin Trang chủ để cập nhật kỳ Đua Top tiếp theo!
							</p>
						</CardBody>
					</Card>
				) : (
					<>
						{/* ============================================================
						 * 1. 3 RACE CATEGORY TABS (Dịch vụ MXH / Kho Tài Nguyên / Dịch vụ AI & Premium)
						 * ============================================================ */}
						<div className='row g-3 mb-4'>
							{(data.categories_list || []).map((cat) => {
								const isActive = cat.key === category;
								const meta = RACE_ICONS[cat.key] || RACE_ICONS.smm;
								return (
									<div className='col-md-4' key={cat.key}>
										<button
											type='button'
											className={`s88-race-pill ${
												isActive ? 'is-active' : ''
											}`}
											onClick={() => setCategory(cat.key)}>
											<div
												className='rounded-3 d-flex align-items-center justify-content-center flex-shrink-0'
												style={{
													width: 42,
													height: 42,
													background: isActive
														? 'rgba(217, 45, 32, 0.12)'
														: 'rgba(15, 23, 42, 0.05)',
												}}>
												<Icon
													icon={meta.icon}
													size='lg'
													style={{ color: meta.color }}
												/>
											</div>
											<div className='min-w-0 flex-grow-1'>
												<div className='fw-bold text-truncate'>
													{cat.label}
												</div>
												<div
													className={`text-truncate ${
														isActive
															? 'text-primary fw-semibold'
															: 'text-muted'
													}`}
													style={{ fontSize: '0.76rem' }}>
													Top 1: +{formatVnd(cat.top_reward)}
													{cat.top_gift ? ` + ${cat.top_gift}` : ''}
												</div>
											</div>
										</button>
									</div>
								);
							})}
						</div>

						{/* ============================================================
						 * 2. GRAND OLYMPIC 3-TIER CHAMPIONSHIP PODIUM ARENA (HARMONIZED)
						 * ============================================================ */}
						<div className='s88-podium-arena mb-4'>
							{/* Arena Top Bar: Race Name + Countdown + Personal Rank Pill */}
							<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4'>
								<div>
									<div className='d-flex align-items-center gap-2 flex-wrap mb-1'>
										<span className='badge bg-l10-warning text-warning fw-bold px-3 py-1 rounded-pill'>
											🏆 {data.category_meta.label} -{' '}
											{formatMonthLabel(data.month_key)}
										</span>
										<span className='badge bg-l10-info text-info px-3 py-1 rounded-pill'>
											⏱️{' '}
											{data.is_current_month
												? `Còn ${formatCountdown(remainingSec)}`
												: 'Đã khép lại'}
										</span>
									</div>
									<div className='small text-muted'>
										{data.category_meta.description}
									</div>
								</div>

								{/* My Live Rank Compact Summary */}
								{my && (
									<div className='px-3 py-2 rounded-3 border bg-light bg-opacity-50 d-flex align-items-center gap-3'>
										<div className='lh-sm'>
											<div
												className='text-muted'
												style={{ fontSize: '0.72rem' }}>
												Hạng của bạn
											</div>
											<div className='fw-bold text-primary'>
												{my.rank ? `Top #${my.rank}` : 'Chưa lên bảng'}
											</div>
										</div>
										<div className='vr opacity-25' />
										<div className='lh-sm'>
											<div
												className='text-muted'
												style={{ fontSize: '0.72rem' }}>
												Thành tích tháng
											</div>
											<div className='fw-bold'>
												{formatMetric(my.metric_value || 0, unit)}
											</div>
										</div>
									</div>
								)}
							</div>

							{/* 3 Grand Podium Cards (Top 2 | Elevated Top 1 | Top 3) */}
							<div className='row g-3 align-items-end pt-md-2'>
								{podiumSlots.map((slot) => {
									const e = slot.entry;
									const rewardVal = e
										? e.projected_reward
										: slot.tier?.reward || 0;
									const giftText = e ? e.gift_item : slot.tier?.gift_item || '';
									const badgeLabel =
										e?.prize_badge ||
										slot.tier?.badge ||
										`Top #${slot.rankNum}`;

									return (
										<div className={slot.colCls} key={slot.rankNum}>
											<div className={`s88-podium-card is-${slot.variant}`}>
												<div>
													<div className='mb-1'>
														{slot.rankNum === 1 ? (
															<span className='s88-podium-crown'>
																👑
															</span>
														) : (
															<span className='fs-3'>
																{slot.rankNum === 2 ? '🥈' : '🥉'}
															</span>
														)}
													</div>

													<span
														className={`badge rounded-pill px-3 py-1 fw-bold ${
															slot.rankNum === 1
																? 'bg-warning text-dark'
																: slot.rankNum === 2
																? 'bg-secondary bg-opacity-25 text-body'
																: 'bg-l10-danger text-danger'
														}`}
														style={{ fontSize: '0.72rem' }}>
														TOP {slot.rankNum} • {badgeLabel}
													</span>

													<div
														className={`s88-podium-avatar is-${slot.variant}`}>
														{e ? getInitials(e.display_name) : '?'}
													</div>

													<div className='fw-bold fs-6 text-truncate'>
														{e ? e.display_name : 'Đang chờ chủ nhân'}
													</div>

													<div
														className={`fw-bold mt-1 ${
															slot.rankNum === 1
																? 'h4 text-primary'
																: 'h5'
														} mb-1`}>
														{e
															? formatMetric(e.metric_value, unit)
															: '-'}
													</div>

													<div
														className='text-muted'
														style={{ fontSize: '0.75rem' }}>
														{e
															? `${formatNumber(
																	e.completed_orders,
															  )} đơn hoàn thành`
															: `Mốc mở khóa: ≥ ${formatMetric(
																	slot.tier?.min_spend || 0,
																	unit,
															  )}`}
													</div>
												</div>

												{/* Prominent Cash + Physical/Digital Gift Showcase */}
												<div className='s88-prize-box'>
													<div
														className='text-success fw-bold'
														style={{ fontSize: '0.9rem' }}>
														💰 +{formatVnd(rewardVal)}
													</div>
													{giftText && (
														<div
															className='fw-semibold mt-1'
															style={{ fontSize: '0.76rem' }}>
															🎁 {giftText}
														</div>
													)}
													{e && (
														<div className='mt-2'>
															{e.awarded ? (
																<span className='badge bg-l10-success text-success'>
																	✓ Đã trao giải
																</span>
															) : e.qualified ? (
																<span className='badge bg-l10-success text-success'>
																	✅ Đủ mốc nhận thưởng
																</span>
															) : (
																<span className='badge bg-l10-warning text-warning'>
																	Thiếu{' '}
																	{formatMetric(
																		e.shortfall_to_qualify,
																		unit,
																	)}
																</span>
															)}
														</div>
													)}
												</div>
											</div>
										</div>
									);
								})}
							</div>

							{/* Personal Progress Bar at Bottom of Arena */}
							{my && my.min_spend > 0 && (
								<div className='mt-4 pt-3 border-top d-flex flex-wrap align-items-center justify-content-between gap-3'>
									<div className='flex-grow-1' style={{ minWidth: 240 }}>
										<div className='d-flex justify-content-between small mb-1'>
											<span className='text-muted'>
												Tiến độ đạt mốc nhận quà của bạn:
											</span>
											<strong className='text-primary'>
												{myProgress}% (
												{formatMetric(my.metric_value || 0, unit)} /{' '}
												{formatMetric(my.min_spend, unit)})
											</strong>
										</div>
										<div className='progress' style={{ height: 7 }}>
											<div
												className={`progress-bar ${
													my.qualified ? 'bg-success' : 'bg-primary'
												}`}
												role='progressbar'
												style={{ width: `${myProgress}%` }}
											/>
										</div>
									</div>
									<div className='small text-muted'>
										{my.gap_to_above && my.gap_to_above > 0 ? (
											<span>
												Còn thiếu{' '}
												<strong className='text-primary'>
													{formatMetric(my.gap_to_above, unit)}
												</strong>{' '}
												để vượt lên Hạng #{(my.rank || 2) - 1}
											</span>
										) : my.qualified ? (
											<span className='text-success fw-bold'>
												✅ Bạn đã đủ điều kiện nhận giải!
											</span>
										) : (
											<span>
												Cần thêm{' '}
												<strong className='text-primary'>
													{formatMetric(my.shortfall_to_qualify, unit)}
												</strong>{' '}
												để mở khóa giải thưởng
											</span>
										)}
									</div>
								</div>
							)}
						</div>

						{/* ============================================================
						 * 3. FULL RANKING TABLE (8 cols) + PRIZE & RULES SIDEBAR (4 cols)
						 * ============================================================ */}
						<div className='row g-4 align-items-start'>
							<div className='col-xl-8'>
								<Card className='mb-0'>
									<CardHeader borderSize={1} className='py-3'>
										<CardLabel icon='Leaderboard' iconColor='primary'>
											<CardTitle>
												Bảng xếp hạng {data.category_meta.label}
											</CardTitle>
											<CardSubTitle>
												Đang hiển thị Top {topLimit}
												{data.total_participants > 0
													? ` • Tổng ${formatNumber(
															data.total_participants,
													  )} thành viên tham gia`
													: ''}
											</CardSubTitle>
										</CardLabel>
										<CardActions>
											<div
												className='s88-pill-switch'
												role='group'
												aria-label='Chọn số lượng hiển thị bảng xếp hạng'>
												{([10, 50] as const).map((lim) => (
													<button
														key={lim}
														type='button'
														onClick={() => setTopLimit(lim)}
														className={`s88-pill-switch-btn ${
															topLimit === lim ? 'is-active' : ''
														}`}>
														Top {lim}
													</button>
												))}
											</div>
										</CardActions>
									</CardHeader>
									<CardBody className='p-2 p-sm-3'>
										<div
											className='table-responsive s88-slim-scroll'
											style={{ maxHeight: 540, overflowY: 'auto' }}>
											<table className='table table-modern table-hover align-middle mb-0 s88-sticky-table'>
												<thead>
													<tr>
														<th>Hạng</th>
														<th>Thành viên</th>
														<th>
															{category === 'ai'
																? 'Chi tiêu Dịch vụ AI'
																: category === 'resource'
																? 'Chi tiêu Tài nguyên'
																: 'Chi tiêu Dịch vụ MXH'}
														</th>
														<th>Tiền thưởng &amp; Quà tặng</th>
														<th>Trạng thái mốc</th>
													</tr>
												</thead>
												<tbody>
													{rankings.length === 0 ? (
														<tr>
															<td
																colSpan={5}
																className='text-center py-5 text-muted small'>
																Chưa có thành viên nào trên đường
																đua này trong tháng.
															</td>
														</tr>
													) : (
														rankings.map((r) => (
															<tr
																key={r.rank}
																className={
																	r.is_me
																		? 'table-warning fw-semibold'
																		: ''
																}>
																<td className='fw-bold'>
																	{r.rank === 1
																		? '👑 #1'
																		: r.rank === 2
																		? '🥈 #2'
																		: r.rank === 3
																		? '🥉 #3'
																		: `#${r.rank}`}
																</td>
																<td>
																	<div className='fw-bold small'>
																		{r.display_name}
																	</div>
																	<div
																		className='text-muted'
																		style={{
																			fontSize: '0.73rem',
																		}}>
																		{r.prize_badge ||
																			`${formatNumber(
																				r.completed_orders,
																			)} đơn hoàn thành`}
																	</div>
																</td>
																<td className='fw-bold text-primary'>
																	{formatMetric(
																		r.metric_value,
																		unit,
																	)}
																</td>
																<td className='small'>
																	{r.projected_reward > 0 ||
																	r.gift_item ? (
																		<>
																			{r.projected_reward >
																				0 && (
																				<div className='fw-bold text-success'>
																					+
																					{formatVnd(
																						r.projected_reward,
																					)}
																				</div>
																			)}
																			{r.gift_item && (
																				<div
																					className='text-warning fw-semibold'
																					style={{
																						fontSize:
																							'0.74rem',
																					}}>
																					🎁 {r.gift_item}
																				</div>
																			)}
																		</>
																	) : (
																		<span className='text-muted'>
																			-
																		</span>
																	)}
																</td>
																<td>
																	{r.awarded ? (
																		<span className='badge bg-l10-success text-success'>
																			Đã trao giải
																		</span>
																	) : r.projected_reward <= 0 &&
																	  !r.gift_item ? (
																		<span className='small text-muted'>
																			Đang bám đuổi
																		</span>
																	) : r.qualified ? (
																		<span className='badge bg-l10-success text-success'>
																			Đủ mốc nhận giải
																		</span>
																	) : (
																		<span className='badge bg-l10-warning text-warning'>
																			Thiếu{' '}
																			{formatMetric(
																				r.shortfall_to_qualify,
																				unit,
																			)}
																		</span>
																	)}
																</td>
															</tr>
														))
													)}
												</tbody>
											</table>
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-xl-4 d-flex flex-column gap-3'>
								<Card className='mb-0'>
									<CardHeader borderSize={1} className='py-3'>
										<CardLabel icon='CardGiftcard' iconColor='warning'>
											<CardTitle className='fs-6'>
												Giải thưởng {data.category_meta.short_label}
											</CardTitle>
										</CardLabel>
									</CardHeader>
									<CardBody className='p-3 d-flex flex-column gap-2'>
										{tiers.map((t, idx) => (
											<div
												key={idx}
												className='p-2 px-3 rounded-3 border d-flex flex-column gap-1'>
												<div className='d-flex justify-content-between align-items-center gap-2'>
													<span className='fw-bold small'>{t.badge}</span>
													<span className='badge bg-l10-success text-success fw-bold'>
														+{formatVnd(t.reward)}
													</span>
												</div>
												{t.gift_item && (
													<div
														className='text-primary fw-semibold'
														style={{ fontSize: '0.76rem' }}>
														🎁 {t.gift_item}
													</div>
												)}
												<div
													className='text-muted'
													style={{ fontSize: '0.73rem' }}>
													{t.rank_from === t.rank_to
														? `Hạng #${t.rank_from}`
														: `Hạng #${t.rank_from} – #${t.rank_to}`}{' '}
													• Điều kiện ≥{' '}
													<strong>
														{formatMetric(t.min_spend, unit)}
													</strong>
												</div>
											</div>
										))}

										<div className='p-2 px-3 rounded-3 bg-light border small text-muted mt-1'>
											<div className='fw-bold text-body mb-1'>
												Thể lệ chống gian lận:
											</div>
											<ul className='mb-0 ps-3'>
												<li>
													<strong>Top Dịch Vụ MXH:</strong> Tính đơn MXH
													&amp; Gói VIP hoàn thành thực tế (đã trừ
													hủy/hoàn).
												</li>
												<li>
													<strong>Top Kho Tài Nguyên:</strong> Tính đơn
													mua Via, Clone, BM, Proxy &amp; Email hoàn
													thành (đã trừ hoàn bảo hành).
												</li>
												<li>
													<strong>Top Dịch Vụ AI &amp; Premium:</strong>{' '}
													Tính đơn mua Tài khoản AI &amp; Bản quyền
													(ChatGPT Plus, Claude Pro, Gemini, Canva,
													Netflix...) hoàn thành thực tế.
												</li>
											</ul>
										</div>
									</CardBody>
								</Card>

								{data.hall_of_fame.length > 0 && (
									<Card className='mb-0'>
										<CardHeader borderSize={1} className='py-3'>
											<CardLabel icon='Stars' iconColor='success'>
												<CardTitle className='fs-6'>
													Bảng Vàng Vinh Danh
												</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody className='p-3 d-flex flex-column gap-2'>
											{data.hall_of_fame.slice(0, 6).map((w, idx) => (
												<div
													key={`${w.month_key}-${w.rank_pos}-${idx}`}
													className='pb-2 border-bottom small'>
													<div className='d-flex justify-content-between align-items-center'>
														<span className='fw-bold'>
															{w.display_name}{' '}
															<span className='text-muted fw-normal'>
																(Top #{w.rank_pos} •{' '}
																{formatMonthLabel(w.month_key)})
															</span>
														</span>
														<span className='fw-bold text-success'>
															+{formatVnd(w.reward_amount)}
														</span>
													</div>
													{w.gift_item && (
														<div
															className='text-muted'
															style={{ fontSize: '0.73rem' }}>
															🎁 {w.gift_item}
														</div>
													)}
												</div>
											))}
										</CardBody>
									</Card>
								)}
							</div>
						</div>
					</>
				)}
			</Page>
		</PageWrapper>
	);
};

export default LeaderboardPage;

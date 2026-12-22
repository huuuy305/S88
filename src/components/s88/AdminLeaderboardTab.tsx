import React, { useCallback, useContext, useEffect, useState } from 'react';
import Card, {
	CardActions,
	CardBody,
	CardHeader,
	CardLabel,
	CardSubTitle,
	CardTitle,
} from '../bootstrap/Card';
import Button from '../bootstrap/Button';
import Input from '../bootstrap/forms/Input';
import Spinner from '../bootstrap/Spinner';
import showNotification from '../extras/showNotification';
import SiteConfigContext from '../../contexts/siteConfigContext';
import {
	apiRequest,
	formatDateTime,
	formatNumber,
	formatVnd,
	ILeaderboardResponse,
	ILeaderboardTier,
	TLeaderboardCategory,
} from '../../services/api';

const formatMonthLabel = (mk: string) => {
	const [y, m] = String(mk || '').split('-');
	return y && m ? `Tháng ${m}/${y}` : mk;
};

const formatMetric = (val: number, unit: string) =>
	unit === 'đơn' ? `${formatNumber(val)} đơn` : formatVnd(val);

export const AdminLeaderboardTab: React.FC = () => {
	const { refreshSiteConfig } = useContext(SiteConfigContext);
	const [category, setCategory] = useState<TLeaderboardCategory>('spend');
	const [monthKey, setMonthKey] = useState<string>('');
	const [data, setData] = useState<ILeaderboardResponse | null>(null);
	const [loading, setLoading] = useState<boolean>(true);
	const [savingCfg, setSavingCfg] = useState<boolean>(false);
	const [awarding, setAwarding] = useState<boolean>(false);
	const [broadcasting, setBroadcasting] = useState<boolean>(false);
	const [clearingDemo, setClearingDemo] = useState<boolean>(false);

	// Editable Config state
	const [cfgEnabled, setCfgEnabled] = useState<boolean>(true);
	const [cfgExcludeDemo, setCfgExcludeDemo] = useState<boolean>(false);
	const [cfgTitle, setCfgTitle] = useState<string>('');
	const [cfgSubtitle, setCfgSubtitle] = useState<string>('');
	const [cfgTiers, setCfgTiers] = useState<ILeaderboardTier[]>([]);

	const loadBoard = useCallback(async (targetCat: TLeaderboardCategory, targetMonth?: string) => {
		setLoading(true);
		try {
			const params = new URLSearchParams({ category: targetCat });
			if (targetMonth) params.set('month', targetMonth);
			const res = await apiRequest<ILeaderboardResponse>(
				`/api/admin/leaderboard?${params.toString()}`,
			);
			setData(res);
			if (!targetMonth) setMonthKey(res.month_key);
			setCfgEnabled(res.config.enabled);
			setCfgExcludeDemo(res.config.exclude_demo);
			setCfgTitle(res.config.title);
			setCfgSubtitle(res.config.subtitle);
			setCfgTiers(res.category_meta?.tiers || res.config.tiers || []);
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu Đua Top', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadBoard(category, monthKey || undefined);
	}, [loadBoard, category, monthKey]);

	const handleSaveConfig = async (e: React.FormEvent) => {
		e.preventDefault();
		setSavingCfg(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/leaderboard/config', {
				method: 'PUT',
				body: {
					enabled: cfgEnabled,
					exclude_demo: cfgExcludeDemo,
					title: cfgTitle,
					subtitle: cfgSubtitle,
					category,
					tiers: cfgTiers,
				},
			});
			showNotification('Đã lưu cấu hình Đua Top', res.message, 'success');
			await refreshSiteConfig();
			await loadBoard(category, monthKey || undefined);
		} catch (err: any) {
			showNotification('Lỗi lưu cấu hình', err.message, 'danger');
		} finally {
			setSavingCfg(false);
		}
	};

	const handleAward = async (userId?: number) => {
		if (!data) return;
		const catName = data.category_meta.label;
		const confirmMsg = userId
			? `Xác nhận cộng tiền thưởng ${catName} Tháng ${data.month_key} vào ví khách này?`
			: `Xác nhận CHỐT & TRAO THƯỞNG toàn bộ khách đủ mốc của "${catName}" Tháng ${data.month_key}? (Hệ thống tự chặn trao trùng 100%)`;
		if (!window.confirm(confirmMsg)) return;

		setAwarding(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/leaderboard/award', {
				method: 'POST',
				body: { month_key: data.month_key, category, user_id: userId ?? null },
			});
			showNotification('Trao thưởng Đua Top thành công', res.message, 'success');
			await loadBoard(category, data.month_key);
		} catch (err: any) {
			showNotification('Chưa trao thưởng được', err.message, 'warning');
		} finally {
			setAwarding(false);
		}
	};

	const handleToggleExclude = async (userId: number, excluded: boolean) => {
		try {
			const res = await apiRequest<{ message: string }>(
				'/api/admin/leaderboard/exclude-user',
				{
					method: 'POST',
					body: { user_id: userId, excluded },
				},
			);
			showNotification('Cập nhật chống gian lận', res.message, 'info');
			await loadBoard(category, monthKey || undefined);
		} catch (err: any) {
			showNotification('Lỗi cập nhật', err.message, 'danger');
		}
	};

	const handleBroadcastChannel = async () => {
		if (!data) return;
		setBroadcasting(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/leaderboard/broadcast', {
				method: 'POST',
				body: { month_key: data.month_key, category },
			});
			showNotification('Đã đăng Kênh Telegram', res.message, 'success');
		} catch (err: any) {
			showNotification('Chưa gửi được Kênh Telegram', err.message, 'warning');
		} finally {
			setBroadcasting(false);
		}
	};

	const handleClearDemoSamples = async () => {
		if (
			!window.confirm(
				'Xác nhận XÓA SẠCH toàn bộ tài khoản & đơn test mẫu (@demo.s88.vn) để chạy dữ liệu khách thật 100%?',
			)
		) {
			return;
		}
		setClearingDemo(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/leaderboard/clear-demo', {
				method: 'POST',
			});
			showNotification('Đã dọn dữ liệu test mẫu', res.message, 'success');
			await loadBoard(category, monthKey || undefined);
		} catch (err: any) {
			showNotification('Lỗi dọn dữ liệu mẫu', err.message, 'danger');
		} finally {
			setClearingDemo(false);
		}
	};

	const updateTierField = (idx: number, field: keyof ILeaderboardTier, val: string | number) => {
		setCfgTiers((prev) => prev.map((t, i) => (i === idx ? { ...t, [field]: val } : t)));
	};

	const addTierRow = () => {
		const lastRank = cfgTiers.reduce((m, t) => Math.max(m, t.rank_to), 0);
		setCfgTiers((prev) => [
			...prev,
			{
				rank_from: lastRank + 1,
				rank_to: lastRank + 1,
				reward: 20000,
				gift_item: 'Quà tặng khuyến khích',
				min_spend: category === 'orders' ? 5 : 500000,
				badge: `🎖️ Top ${lastRank + 1}`,
				bonus_note: 'Cộng ví S88 khuyến khích',
			},
		]);
	};

	const removeTierRow = (idx: number) => {
		setCfgTiers((prev) => prev.filter((_, i) => i !== idx));
	};

	if (loading && !data) {
		return (
			<div className='text-center py-5'>
				<Spinner color='primary' />
			</div>
		);
	}

	const pg = data?.profit_guard;
	const unit = data?.category_meta?.unit || 'đ';

	return (
		<div className='d-flex flex-column gap-4'>
			{/* 0. Race Category Selector + Demo Cleanup Bar */}
			<div className='d-flex flex-wrap align-items-center justify-content-between gap-2'>
				<div className='s88-hub-bar'>
					{(
						[
							{ key: 'spend', label: '🏆 Top Chi Tiêu Tổng' },
							{ key: 'orders', label: '⚡ Top Cày Đơn' },
							{ key: 'referral', label: '🤝 Top Giới Thiệu F1' },
						] as const
					).map((c) => (
						<button
							key={c.key}
							type='button'
							className={`s88-hub-tab ${category === c.key ? 'is-active' : ''}`}
							onClick={() => setCategory(c.key)}>
							<span>{c.label}</span>
						</button>
					))}
				</div>

				{Number(data?.demo_sample_count || 0) > 0 && (
					<Button
						size='sm'
						color='danger'
						isLight
						icon='DeleteSweep'
						isDisable={clearingDemo}
						onClick={handleClearDemoSamples}>
						{clearingDemo && <Spinner isSmall inButton isGrow />}
						Dọn {data?.demo_sample_count} nick test mẫu (khi chạy thật)
					</Button>
				)}
			</div>

			{/* 1. Profit Guard Financial Safety Strip */}
			{pg && (
				<Card
					className={`border-0 shadow-sm mb-0 ${
						pg.is_safe_margin ? '' : 'border border-danger bg-l10-danger'
					}`}>
					<CardHeader borderSize={1} className='py-3'>
						<CardLabel
							icon={pg.is_safe_margin ? 'VerifiedUser' : 'Warning'}
							iconColor={pg.is_safe_margin ? 'success' : 'danger'}>
							<CardTitle>
								Kiểm soát Lãi Ròng - {data?.category_meta?.label} (
								{formatMonthLabel(data?.month_key || '')})
							</CardTitle>
							<CardSubTitle>
								{data?.category_meta?.description}.
								{pg.is_safe_margin
									? ' ✅ Biên lợi nhuận an toàn!'
									: ' ⚠️ Cảnh báo: Tỷ lệ quà vượt quá 10% doanh thu hoặc âm lãi ròng!'}
							</CardSubTitle>
						</CardLabel>
						<CardActions>
							<div className='d-flex flex-wrap gap-2 align-items-center'>
								<select
									aria-label='Chọn tháng chốt sổ'
									className='form-select form-select-sm'
									style={{ width: 148 }}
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
									color='info'
									isLight
									icon='Send'
									isDisable={broadcasting}
									onClick={handleBroadcastChannel}>
									{broadcasting && <Spinner isSmall inButton isGrow />}
									Đăng BXH lên Tele
								</Button>
								<Button
									size='sm'
									color='success'
									icon='EmojiEvents'
									isDisable={awarding || pg.pending_award_count === 0}
									onClick={() => handleAward()}>
									{awarding && <Spinner isSmall inButton isGrow />}
									Chốt &amp; Trao ({pg.pending_award_count} đủ mốc)
								</Button>
							</div>
						</CardActions>
					</CardHeader>
					<CardBody className='p-3'>
						<div className='row g-3'>
							<div className='col-6 col-xl-3'>
								<div className='p-3 rounded-3 border bg-light h-100'>
									<div className='small text-muted'>
										{category === 'referral'
											? 'Tổng nạp F1 Top giải'
											: 'Doanh thu thực Top giải'}
									</div>
									<div className='h5 fw-bold text-primary mb-0'>
										{formatVnd(pg.prize_zone_revenue)}
									</div>
									<div className='small text-muted'>
										Ước tính vốn: {formatVnd(pg.prize_zone_cost)}
									</div>
								</div>
							</div>
							<div className='col-6 col-xl-3'>
								<div className='p-3 rounded-3 border bg-light h-100'>
									<div className='small text-muted'>Lãi gộp Top giải</div>
									<div className='h5 fw-bold text-info mb-0'>
										{formatVnd(pg.prize_zone_gross_profit)}
									</div>
									<div className='small text-muted'>
										{pg.qualified_count} khách đã đủ mốc
									</div>
								</div>
							</div>
							<div className='col-6 col-xl-3'>
								<div className='p-3 rounded-3 border bg-light h-100'>
									<div className='small text-muted'>Quỹ thưởng tiền mặt/ví</div>
									<div className='h5 fw-bold text-warning mb-0'>
										{formatVnd(pg.qualified_reward_budget)}
									</div>
									<div className='small text-muted'>
										Chiếm <strong>{pg.reward_to_revenue_percent}%</strong> doanh
										thu (Đã phát: {formatVnd(pg.already_awarded_total)})
									</div>
								</div>
							</div>
							<div className='col-6 col-xl-3'>
								<div
									className={`p-3 rounded-3 border h-100 ${
										pg.net_profit_after_rewards >= 0
											? 'bg-l10-success border-success'
											: 'bg-l10-danger border-danger'
									}`}>
									<div className='small text-muted'>LÃI RÒNG SAU THƯỞNG</div>
									<div
										className={`h5 fw-bold mb-0 ${
											pg.net_profit_after_rewards >= 0
												? 'text-success'
												: 'text-danger'
										}`}>
										{formatVnd(pg.net_profit_after_rewards)}
									</div>
									<div className='small text-muted'>
										Chưa tính giá trị quà hiện vật nếu có
									</div>
								</div>
							</div>
						</div>
					</CardBody>
				</Card>
			)}

			{/* 2. Live Unmasked Admin Leaderboard + Anti-Fraud Table */}
			<Card className='border-0 shadow-sm mb-0'>
				<CardHeader borderSize={1} className='py-3'>
					<CardLabel icon='Leaderboard' iconColor='primary'>
						<CardTitle>
							Bảng đối chiếu Thật - {data?.category_meta?.label} (
							{data?.rankings.length || 0} tài khoản)
						</CardTitle>
					</CardLabel>
				</CardHeader>
				<CardBody className='p-3'>
					<div className='table-responsive'>
						<table className='table table-modern table-hover align-middle mb-0'>
							<thead>
								<tr>
									<th>Hạng</th>
									<th>Khách hàng</th>
									<th>Thành tích</th>
									<th>Lãi gộp</th>
									<th>Tiền thưởng &amp; Quà tặng</th>
									<th>Trạng thái mốc</th>
									<th className='text-end'>Thao tác</th>
								</tr>
							</thead>
							<tbody>
								{!data?.rankings || data.rankings.length === 0 ? (
									<tr>
										<td
											colSpan={7}
											className='text-center py-4 text-muted small'>
											Chưa có tài khoản nào đạt chỉ số ở đường đua này trong
											tháng.
										</td>
									</tr>
								) : (
									data.rankings.map((r) => (
										<tr key={r.user_id || r.rank}>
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
												<div className='fw-bold small d-flex align-items-center gap-1'>
													<span>@{r.username}</span>
													{r.is_demo_sample && (
														<span
															className='badge bg-l10-info text-info'
															style={{ fontSize: '0.65rem' }}>
															Mẫu test
														</span>
													)}
												</div>
												<div className='small text-muted'>
													{r.full_name} •{' '}
													{category === 'referral'
														? `${r.f1_count || 0} F1 nạp thực`
														: `${formatNumber(
																r.completed_orders,
														  )} đơn xong`}
												</div>
											</td>
											<td>
												<div className='fw-bold text-primary'>
													{formatMetric(r.metric_value, unit)}
												</div>
												{category !== 'spend' && (
													<div
														className='text-muted'
														style={{ fontSize: '0.72rem' }}>
														Chi tiêu: {formatVnd(r.net_spend)}
													</div>
												)}
											</td>
											<td className='small fw-bold text-success'>
												{formatVnd(r.gross_profit || 0)}
											</td>
											<td className='small'>
												{r.projected_reward > 0 || r.gift_item ? (
													<>
														<div className='fw-bold text-success'>
															+{formatVnd(r.projected_reward)}
														</div>
														{r.gift_item && (
															<div
																className='text-primary fw-semibold'
																style={{ fontSize: '0.73rem' }}>
																🎁 {r.gift_item}
															</div>
														)}
													</>
												) : (
													<span className='text-muted'>-</span>
												)}
											</td>
											<td>
												{r.awarded ? (
													<div>
														<span className='badge bg-l10-success text-success'>
															Đã trao +{formatVnd(r.awarded_amount)}
														</span>
														{r.awarded_at && (
															<div
																className='text-muted mt-1'
																style={{ fontSize: '0.7rem' }}>
																{formatDateTime(r.awarded_at)}
															</div>
														)}
													</div>
												) : r.projected_reward <= 0 && !r.gift_item ? (
													<span className='small text-muted'>
														Ngoài Top giải
													</span>
												) : r.qualified ? (
													<span className='badge bg-l10-success text-success'>
														Đủ mốc (≥ {formatMetric(r.min_spend, unit)})
													</span>
												) : (
													<span className='badge bg-l10-warning text-warning'>
														Thiếu{' '}
														{formatMetric(r.shortfall_to_qualify, unit)}
													</span>
												)}
											</td>
											<td className='text-end'>
												<div className='d-flex justify-content-end gap-1 flex-wrap'>
													{r.qualified && !r.awarded && r.user_id && (
														<Button
															size='sm'
															color='success'
															isLight
															icon='CardGiftcard'
															isDisable={awarding}
															onClick={() => handleAward(r.user_id)}>
															Trao giải
														</Button>
													)}
													{r.user_id && (
														<Button
															size='sm'
															color='danger'
															isLight
															icon='Block'
															onClick={() =>
																handleToggleExclude(
																	r.user_id || 0,
																	true,
																)
															}>
															Loại BXH
														</Button>
													)}
												</div>
											</td>
										</tr>
									))
								)}
							</tbody>
						</table>
					</div>

					{data?.excluded_users && data.excluded_users.length > 0 && (
						<div className='mt-3 pt-3 border-top'>
							<div className='small fw-bold text-danger mb-2'>
								🚫 Tài khoản đang bị loại khỏi BXH ({data.excluded_users.length}):
							</div>
							<div className='d-flex flex-wrap gap-2'>
								{data.excluded_users.map((ex) => (
									<div
										key={ex.user_id}
										className='px-3 py-1 rounded-pill border bg-l10-danger small d-inline-flex align-items-center gap-2'>
										<span>
											<strong>@{ex.username}</strong>
										</span>
										<button
											type='button'
											className='btn btn-link btn-sm p-0 fw-bold text-primary text-decoration-none'
											onClick={() => handleToggleExclude(ex.user_id, false)}>
											Khôi phục
										</button>
									</div>
								))}
							</div>
						</div>
					)}
				</CardBody>
			</Card>

			{/* 3. Editable Prize, Cash & Product Gifts Config per Race Category */}
			<Card className='border-0 shadow-sm mb-0'>
				<CardHeader borderSize={1} className='py-3'>
					<CardLabel icon='Tune' iconColor='warning'>
						<CardTitle>
							Chỉnh Giải thưởng, Quà Sản phẩm &amp; Mốc Tối Thiểu -{' '}
							{data?.category_meta?.label}
						</CardTitle>
						<CardSubTitle>
							Tự điền tiền thưởng (cộng ví / tiền mặt) và quà tặng sản phẩm (Netflix,
							Proxy, Canva, iPhone...) cho từng hạng - lưu là cập nhật ngay lên Bục
							Top 1-2-3!
						</CardSubTitle>
					</CardLabel>
				</CardHeader>
				<CardBody className='p-3'>
					<form onSubmit={handleSaveConfig} className='row g-3'>
						<div className='col-md-6'>
							<label htmlFor='lb-title' className='form-label small fw-bold'>
								Tiêu đề chung sự kiện Đua Top
							</label>
							<Input
								id='lb-title'
								value={cfgTitle}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setCfgTitle(e.target.value)
								}
								required
							/>
						</div>
						<div className='col-md-6 d-flex align-items-end gap-4 pb-1'>
							<div className='form-check form-switch'>
								<input
									id='lb-enabled'
									type='checkbox'
									className='form-check-input'
									checked={cfgEnabled}
									onChange={(e) => setCfgEnabled(e.target.checked)}
								/>
								<label
									htmlFor='lb-enabled'
									className='form-check-label small fw-bold'>
									Bật Đua Top Tháng
								</label>
							</div>
							<div className='form-check form-switch'>
								<input
									id='lb-ex-demo'
									type='checkbox'
									className='form-check-input'
									checked={cfgExcludeDemo}
									onChange={(e) => setCfgExcludeDemo(e.target.checked)}
								/>
								<label
									htmlFor='lb-ex-demo'
									className='form-check-label small fw-semibold'>
									Ẩn nick @demo
								</label>
							</div>
						</div>
						<div className='col-12'>
							<label htmlFor='lb-sub' className='form-label small fw-bold'>
								Mô tả ngắn thể lệ
							</label>
							<Input
								id='lb-sub'
								value={cfgSubtitle}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setCfgSubtitle(e.target.value)
								}
							/>
						</div>

						<div className='col-12'>
							<div className='d-flex justify-content-between align-items-center mb-2'>
								<span className='small fw-bold'>
									Cơ cấu giải - {data?.category_meta?.label}
								</span>
								<Button
									size='sm'
									color='info'
									isLight
									icon='Add'
									onClick={addTierRow}>
									Thêm hạng giải
								</Button>
							</div>
							<div className='table-responsive'>
								<table className='table table-sm align-middle mb-0'>
									<thead>
										<tr className='small text-muted'>
											<th style={{ width: 65 }}>Từ</th>
											<th style={{ width: 65 }}>Đến</th>
											<th style={{ width: 170 }}>Danh hiệu</th>
											<th style={{ width: 130 }}>Tiền thưởng (đ)</th>
											<th>Quà sản phẩm / Tiền mặt tặng kèm</th>
											<th style={{ width: 145 }}>Mốc tối thiểu ({unit})</th>
											<th style={{ width: 46 }} />
										</tr>
									</thead>
									<tbody>
										{cfgTiers.map((t, idx) => (
											<tr key={idx}>
												<td>
													<Input
														type='number'
														min={1}
														value={t.rank_from}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateTierField(
																idx,
																'rank_from',
																Number(e.target.value),
															)
														}
													/>
												</td>
												<td>
													<Input
														type='number'
														min={1}
														value={t.rank_to}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateTierField(
																idx,
																'rank_to',
																Number(e.target.value),
															)
														}
													/>
												</td>
												<td>
													<Input
														value={t.badge}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateTierField(
																idx,
																'badge',
																e.target.value,
															)
														}
													/>
												</td>
												<td>
													<Input
														type='number'
														min={0}
														step={10000}
														value={t.reward}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateTierField(
																idx,
																'reward',
																Number(e.target.value),
															)
														}
													/>
												</td>
												<td>
													<Input
														placeholder='VD: Tặng 1 tháng Netflix 4K / Tiền mặt CK...'
														value={t.gift_item || ''}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateTierField(
																idx,
																'gift_item',
																e.target.value,
															)
														}
													/>
												</td>
												<td>
													<Input
														type='number'
														min={0}
														step={category === 'orders' ? 5 : 100000}
														value={t.min_spend}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															updateTierField(
																idx,
																'min_spend',
																Number(e.target.value),
															)
														}
													/>
												</td>
												<td>
													{cfgTiers.length > 1 && (
														<Button
															size='sm'
															color='danger'
															isLight
															icon='Delete'
															onClick={() => removeTierRow(idx)}
														/>
													)}
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</div>

						<div className='col-12 d-flex justify-content-end'>
							<Button
								type='submit'
								color='primary'
								icon='Save'
								isDisable={savingCfg}
								className='fw-bold px-4'>
								{savingCfg && <Spinner isSmall inButton isGrow />}
								Lưu cấu hình {data?.category_meta?.short_label}
							</Button>
						</div>
					</form>
				</CardBody>
			</Card>
		</div>
	);
};

export default AdminLeaderboardTab;

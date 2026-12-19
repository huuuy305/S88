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
} from '../../services/api';

const formatMonthLabel = (mk: string) => {
	const [y, m] = String(mk || '').split('-');
	return y && m ? `Tháng ${m}/${y}` : mk;
};

export const AdminLeaderboardTab: React.FC = () => {
	const { refreshSiteConfig } = useContext(SiteConfigContext);
	const [monthKey, setMonthKey] = useState<string>('');
	const [data, setData] = useState<ILeaderboardResponse | null>(null);
	const [loading, setLoading] = useState<boolean>(true);
	const [savingCfg, setSavingCfg] = useState<boolean>(false);
	const [awarding, setAwarding] = useState<boolean>(false);
	const [broadcasting, setBroadcasting] = useState<boolean>(false);

	// Editable Config state
	const [cfgEnabled, setCfgEnabled] = useState<boolean>(true);
	const [cfgExcludeDemo, setCfgExcludeDemo] = useState<boolean>(false);
	const [cfgTitle, setCfgTitle] = useState<string>('');
	const [cfgSubtitle, setCfgSubtitle] = useState<string>('');
	const [cfgTiers, setCfgTiers] = useState<ILeaderboardTier[]>([]);

	const loadBoard = useCallback(async (targetMonth?: string) => {
		setLoading(true);
		try {
			const qs = targetMonth ? `?month=${encodeURIComponent(targetMonth)}` : '';
			const res = await apiRequest<ILeaderboardResponse>(`/api/admin/leaderboard${qs}`);
			setData(res);
			if (!targetMonth) setMonthKey(res.month_key);
			setCfgEnabled(res.config.enabled);
			setCfgExcludeDemo(res.config.exclude_demo);
			setCfgTitle(res.config.title);
			setCfgSubtitle(res.config.subtitle);
			setCfgTiers(res.config.tiers);
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu Đua Top', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadBoard(monthKey || undefined);
	}, [loadBoard, monthKey]);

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
					tiers: cfgTiers,
				},
			});
			showNotification('Đã lưu cấu hình Đua Top', res.message, 'success');
			await refreshSiteConfig();
			await loadBoard(monthKey || undefined);
		} catch (err: any) {
			showNotification('Lỗi lưu cấu hình', err.message, 'danger');
		} finally {
			setSavingCfg(false);
		}
	};

	const handleAward = async (userId?: number) => {
		if (!data) return;
		const confirmMsg = userId
			? `Xác nhận cộng tiền thưởng Đua Top Tháng ${data.month_key} vào ví khách này?`
			: `Xác nhận CHỐT & TRAO THƯỞNG toàn bộ khách đủ mốc chi tiêu Tháng ${data.month_key}? (Hệ thống tự chặn trao trùng 100%)`;
		if (!window.confirm(confirmMsg)) return;

		setAwarding(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/leaderboard/award', {
				method: 'POST',
				body: { month_key: data.month_key, user_id: userId ?? null },
			});
			showNotification('Trao thưởng Đua Top thành công', res.message, 'success');
			await loadBoard(data.month_key);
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
			await loadBoard(monthKey || undefined);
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
				body: { month_key: data.month_key },
			});
			showNotification('Đã đăng Kênh Telegram', res.message, 'success');
		} catch (err: any) {
			showNotification('Chưa gửi được Kênh Telegram', err.message, 'warning');
		} finally {
			setBroadcasting(false);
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
				min_spend: 500000,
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

	return (
		<div className='d-flex flex-column gap-4'>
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
								Kiểm soát Lợi nhuận &amp; Chống Lỗ —{' '}
								{formatMonthLabel(data?.month_key || '')}
							</CardTitle>
							<CardSubTitle>
								Chỉ tính đơn hoàn thành thực (đã trừ đơn hủy/hoàn &amp; bảo hành).
								{pg.is_safe_margin
									? ' ✅ Tỷ lệ thưởng an toàn — luôn có lãi ròng!'
									: ' ⚠️ Cảnh báo: Tổng thưởng vượt quá 10% doanh thu hoặc âm lãi ròng!'}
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
									<div className='small text-muted'>Doanh thu thực Top giải</div>
									<div className='h5 fw-bold text-primary mb-0'>
										{formatVnd(pg.prize_zone_revenue)}
									</div>
									<div className='small text-muted'>
										Giá vốn gốc: {formatVnd(pg.prize_zone_cost)}
									</div>
								</div>
							</div>
							<div className='col-6 col-xl-3'>
								<div className='p-3 rounded-3 border bg-light h-100'>
									<div className='small text-muted'>Lãi gộp từ Top giải</div>
									<div className='h5 fw-bold text-info mb-0'>
										{formatVnd(pg.prize_zone_gross_profit)}
									</div>
									<div className='small text-muted'>
										{pg.qualified_count} khách đã đủ mốc nhận giải
									</div>
								</div>
							</div>
							<div className='col-6 col-xl-3'>
								<div className='p-3 rounded-3 border bg-light h-100'>
									<div className='small text-muted'>Quỹ thưởng dự kiến phát</div>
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
									<div className='small text-muted'>
										LÃI RÒNG SAU KHI TRAO QUÀ
									</div>
									<div
										className={`h5 fw-bold mb-0 ${
											pg.net_profit_after_rewards >= 0
												? 'text-success'
												: 'text-danger'
										}`}>
										{formatVnd(pg.net_profit_after_rewards)}
									</div>
									<div className='small text-muted'>
										Quà cộng ví S88 (không rút tiền mặt)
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
							Bảng đối chiếu Thật ({data?.rankings.length || 0} khách có doanh số)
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
									<th>Chi tiêu thực</th>
									<th>Vốn / Lãi gộp</th>
									<th>Thưởng dự kiến</th>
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
											Chưa có khách hàng nào có đơn hoàn thành trong tháng
											này.
										</td>
									</tr>
								) : (
									data.rankings.map((r) => (
										<tr key={r.user_id || r.rank}>
											<td className='fw-bold'>
												{r.rank === 1
													? '🥇 #1'
													: r.rank === 2
													? '🥈 #2'
													: r.rank === 3
													? '🥉 #3'
													: `#${r.rank}`}
											</td>
											<td>
												<div className='fw-bold small'>@{r.username}</div>
												<div className='small text-muted'>
													{r.full_name} •{' '}
													{formatNumber(r.completed_orders)} đơn xong
												</div>
											</td>
											<td>
												<div className='fw-bold text-primary'>
													{formatVnd(r.net_spend)}
												</div>
												<div
													className='text-muted'
													style={{ fontSize: '0.73rem' }}>
													SMM: {formatVnd(r.smm_spend)} • Kho:{' '}
													{formatVnd(r.resource_spend)}
												</div>
											</td>
											<td className='small'>
												<div>Vốn: {formatVnd(r.net_cost || 0)}</div>
												<div className='fw-bold text-success'>
													Lãi: {formatVnd(r.gross_profit || 0)}
												</div>
											</td>
											<td>
												{r.projected_reward > 0 ? (
													<>
														<div className='fw-bold text-success'>
															+{formatVnd(r.projected_reward)}
														</div>
														<div
															className='text-muted'
															style={{ fontSize: '0.73rem' }}>
															({r.reward_ratio_percent || 0}% doanh
															thu)
														</div>
													</>
												) : (
													<span className='text-muted small'>—</span>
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
												) : r.projected_reward <= 0 ? (
													<span className='small text-muted'>
														Ngoài Top giải
													</span>
												) : r.qualified ? (
													<span className='badge bg-l10-success text-success'>
														Đủ mốc (≥ {formatVnd(r.min_spend)})
													</span>
												) : (
													<span className='badge bg-l10-warning text-warning'>
														Thiếu {formatVnd(r.shortfall_to_qualify)}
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
															title='Loại tài khoản nghi gian lận khỏi BXH'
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

					{/* Excluded Users Restore List */}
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
											<strong>@{ex.username}</strong> (
											{formatVnd(ex.net_spend)})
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

			{/* 3. Editable Prize Structure & Minimum Threshold Config */}
			<Card className='border-0 shadow-sm mb-0'>
				<CardHeader borderSize={1} className='py-3'>
					<CardLabel icon='Tune' iconColor='warning'>
						<CardTitle>
							Cấu hình Cơ cấu Giải thưởng &amp; Mốc Chi tiêu Chống Lỗ
						</CardTitle>
						<CardSubTitle>
							Khuyến nghị giữ tỷ lệ Quà / Mốc chi tiêu tối thiểu ở mức 4% – 6% để luôn
							đảm bảo biên lãi ròng dương!
						</CardSubTitle>
					</CardLabel>
				</CardHeader>
				<CardBody className='p-3'>
					<form onSubmit={handleSaveConfig} className='row g-3'>
						<div className='col-md-6'>
							<label htmlFor='lb-title' className='form-label small fw-bold'>
								Tiêu đề sự kiện Đua Top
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
									Loại tài khoản @demo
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
								<span className='small fw-bold'>Các hạng giải thưởng</span>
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
											<th style={{ width: 80 }}>Từ hạng</th>
											<th style={{ width: 80 }}>Đến hạng</th>
											<th>Tên danh hiệu</th>
											<th style={{ width: 150 }}>Tiền thưởng (đ)</th>
											<th style={{ width: 165 }}>Mốc chi tối thiểu (đ)</th>
											<th style={{ width: 95 }}>Tỷ lệ quà</th>
											<th style={{ width: 50 }} />
										</tr>
									</thead>
									<tbody>
										{cfgTiers.map((t, idx) => {
											const ratio =
												t.min_spend > 0
													? Number(
															(
																(t.reward / t.min_spend) *
																100
															).toFixed(1),
													  )
													: 100;
											return (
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
															type='number'
															min={0}
															step={100000}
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
														<span
															className={`badge ${
																ratio <= 7
																	? 'bg-l10-success text-success'
																	: ratio <= 12
																	? 'bg-l10-warning text-warning'
																	: 'bg-l10-danger text-danger'
															}`}>
															{ratio}%
														</span>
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
											);
										})}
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
								Lưu cấu hình Đua Top
							</Button>
						</div>
					</form>
				</CardBody>
			</Card>
		</div>
	);
};

export default AdminLeaderboardTab;

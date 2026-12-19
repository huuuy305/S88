import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, { CardBody, CardHeader, CardLabel, CardTitle } from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Spinner from '../../components/bootstrap/Spinner';
import { apiRequest, formatNumber, formatVnd, ILeaderboardResponse } from '../../services/api';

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

const LeaderboardPage = () => {
	const navigate = useNavigate();
	const [monthKey, setMonthKey] = useState<string>('');
	const [data, setData] = useState<ILeaderboardResponse | null>(null);
	const [loading, setLoading] = useState<boolean>(true);
	const [remainingSec, setRemainingSec] = useState<number>(0);

	const loadBoard = useCallback(async (targetMonth?: string) => {
		setLoading(true);
		try {
			const qs = targetMonth ? `?month=${encodeURIComponent(targetMonth)}` : '';
			const res = await apiRequest<ILeaderboardResponse>(`/api/growth/leaderboard${qs}`);
			setData(res);
			setRemainingSec(res.remaining_seconds || 0);
			if (!targetMonth) setMonthKey(res.month_key);
		} catch {
			// ignore
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadBoard(monthKey || undefined);
	}, [loadBoard, monthKey]);

	useEffect(() => {
		if (!data?.is_current_month || remainingSec <= 0) return undefined;
		const timer = window.setInterval(() => {
			setRemainingSec((s) => Math.max(0, s - 60));
		}, 60000);
		return () => window.clearInterval(timer);
	}, [data?.is_current_month, remainingSec]);

	const top3 = (data?.rankings || []).slice(0, 3);
	const my = data?.my_status;
	const myProgress =
		my && my.min_spend > 0
			? Math.min(100, Math.round((my.net_spend / my.min_spend) * 100))
			: my?.qualified
			? 100
			: 0;

	return (
		<PageWrapper title='Đua Top Chi Tiêu Tháng'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='EmojiEvents' size='2x' color='warning' className='me-2' />
					<div className='lh-sm'>
						<div className='fw-bold fs-5'>
							{data?.config.title || 'Đua Top Chi Tiêu Tháng S88'}
						</div>
						<div className='small text-muted'>
							Chỉ tính đơn hàng hoàn thành thực tế • Reset 00:00 ngày 01 hằng tháng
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
						icon='AddShoppingCart'
						className='fw-semibold'
						onClick={() => navigate('/new-order')}>
						Tạo đơn tăng tốc
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : !data?.config.enabled ? (
					<Card className='text-center py-5'>
						<CardBody>
							<Icon icon='EmojiEvents' size='3x' color='secondary' className='mb-2' />
							<h5 className='fw-bold'>Chương trình Đua Top Tháng đang tạm nghỉ</h5>
							<p className='text-muted small mb-0'>
								Hãy theo dõi Bảng tin Trang chủ để cập nhật đợt Đua Top tiếp theo!
							</p>
						</CardBody>
					</Card>
				) : (
					<>
						{/* 1. Personal Rank & Countdown Hero Strip */}
						<Card className='mb-4 s88-gradient-banner border-0'>
							<CardBody className='p-4'>
								<div className='row g-4 align-items-center'>
									<div className='col-lg-7'>
										<div className='d-flex align-items-center gap-2 flex-wrap mb-2'>
											<span className='badge bg-warning text-dark fw-bold px-3 py-1 rounded-pill'>
												🏆 {formatMonthLabel(data.month_key)}
											</span>
											<span className='badge bg-white bg-opacity-10 text-white px-3 py-1 rounded-pill'>
												⏱️{' '}
												{data.is_current_month
													? `Còn lại: ${formatCountdown(remainingSec)}`
													: 'Đã khép lại kỳ đua'}
											</span>
											<span className='badge bg-white bg-opacity-10 text-white px-2 py-1 rounded-pill'>
												{formatNumber(data.total_participants)} thành viên
												tham gia
											</span>
										</div>
										<h4 className='fw-bold text-white mb-2'>
											{data.config.title}
										</h4>
										<div className='small text-white-50'>
											{data.config.subtitle}
										</div>
									</div>

									{/* My Live Status Card */}
									<div className='col-lg-5'>
										<div
											className='p-3 rounded-4 border'
											style={{
												background: 'rgba(255,255,255,0.08)',
												borderColor: 'rgba(255,255,255,0.16)',
											}}>
											<div className='d-flex justify-content-between align-items-center mb-2'>
												<span className='small text-white-50 fw-semibold'>
													Thứ hạng của bạn
												</span>
												<span className='badge bg-warning text-dark fw-bold'>
													{my?.rank
														? `Hạng #${my.rank}`
														: 'Chưa có đơn hoàn thành'}
												</span>
											</div>
											<div className='d-flex justify-content-between align-items-baseline mb-2'>
												<div className='h4 fw-bold text-white mb-0'>
													{formatVnd(my?.net_spend || 0)}
												</div>
												<span className='small text-white-50'>
													{formatNumber(my?.completed_orders || 0)} đơn
													hoàn thành
												</span>
											</div>

											{my && my.min_spend > 0 && (
												<>
													<div
														className='progress mb-2'
														style={{
															height: 7,
															backgroundColor:
																'rgba(255,255,255,0.18)',
														}}>
														<div
															className={`progress-bar ${
																my.qualified
																	? 'bg-success'
																	: 'bg-warning'
															}`}
															role='progressbar'
															style={{ width: `${myProgress}%` }}
														/>
													</div>
													<div
														className='small'
														style={{ color: '#e2e8f0' }}>
														{my.qualified ? (
															<>
																✅ Đã đạt mốc mở khóa giải thưởng{' '}
																<strong className='text-warning'>
																	+
																	{formatVnd(my.projected_reward)}
																</strong>
																!
															</>
														) : (
															<>
																Cần thêm{' '}
																<strong className='text-warning'>
																	{formatVnd(
																		my.shortfall_to_qualify,
																	)}
																</strong>{' '}
																để đạt mốc tối thiểu nhận thưởng.
															</>
														)}
														{my.gap_to_above && my.gap_to_above > 0 ? (
															<div className='text-white-50 mt-1'>
																Chỉ thiếu{' '}
																<strong className='text-white'>
																	{formatVnd(my.gap_to_above)}
																</strong>{' '}
																để vượt lên Hạng #
																{(my.rank || 2) - 1}!
															</div>
														) : null}
													</div>
												</>
											)}
										</div>
									</div>
								</div>
							</CardBody>
						</Card>

						{/* 2. Top 3 Podium Cards */}
						{top3.length > 0 && (
							<div className='row g-3 mb-4'>
								{top3.map((entry, i) => {
									const medals = ['🥇', '🥈', '🥉'];
									const borderColors = [
										'border-warning',
										'border-secondary',
										'border-info',
									];
									return (
										<div className='col-md-4' key={entry.rank}>
											<Card
												stretch
												className={`mb-0 border-2 ${
													borderColors[i] || ''
												}`}>
												<CardBody className='p-3 text-center d-flex flex-column justify-content-between'>
													<div>
														<div className='fs-2 mb-1'>
															{medals[i] || `#${entry.rank}`}
														</div>
														<div className='fw-bold fs-6'>
															{entry.display_name}
														</div>
														<div className='small text-muted mb-2'>
															{entry.prize_badge ||
																`Top ${entry.rank}`}
														</div>
														<div className='h4 fw-bold text-primary mb-1'>
															{formatVnd(entry.net_spend)}
														</div>
														<div className='small text-muted mb-2'>
															{formatNumber(entry.completed_orders)}{' '}
															đơn hoàn thành
														</div>
													</div>
													<div className='pt-2 border-top d-flex justify-content-between align-items-center small'>
														<span className='text-muted'>
															Thưởng dự kiến:
														</span>
														<span className='fw-bold text-success'>
															+{formatVnd(entry.projected_reward)}{' '}
															{entry.awarded
																? ' (Đã trao)'
																: entry.qualified
																? '✅'
																: '(Chưa đủ mốc)'}
														</span>
													</div>
												</CardBody>
											</Card>
										</div>
									);
								})}
							</div>
						)}

						{/* 3. Main Rankings Table (8 cols) + Prize Rules & Hall of Fame (4 cols) */}
						<div className='row g-4 align-items-start'>
							<div className='col-xl-8'>
								<Card className='mb-0'>
									<CardHeader borderSize={1} className='py-3'>
										<CardLabel icon='Leaderboard' iconColor='primary'>
											<CardTitle>
												Bảng xếp hạng {formatMonthLabel(data.month_key)}
											</CardTitle>
										</CardLabel>
									</CardHeader>
									<CardBody className='p-3'>
										<div className='table-responsive'>
											<table className='table table-modern table-hover align-middle mb-0'>
												<thead>
													<tr>
														<th>Hạng</th>
														<th>Thành viên</th>
														<th>Đơn xong</th>
														<th>Chi tiêu thực</th>
														<th>Giải thưởng</th>
														<th>Điều kiện mốc</th>
													</tr>
												</thead>
												<tbody>
													{data.rankings.length === 0 ? (
														<tr>
															<td
																colSpan={6}
																className='text-center py-5 text-muted small'>
																Tháng này chưa có đơn hoàn thành
																nào. Hãy là người đầu tiên dẫn đầu
																bảng xếp hạng!
															</td>
														</tr>
													) : (
														data.rankings.map((r) => (
															<tr
																key={r.rank}
																className={
																	r.is_me
																		? 'table-warning fw-semibold'
																		: ''
																}>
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
																	<div className='fw-bold small'>
																		{r.display_name}
																	</div>
																	{r.prize_badge && (
																		<div
																			className='text-muted'
																			style={{
																				fontSize: '0.73rem',
																			}}>
																			{r.prize_badge}
																		</div>
																	)}
																</td>
																<td className='small'>
																	{formatNumber(
																		r.completed_orders,
																	)}
																</td>
																<td className='fw-bold text-primary'>
																	{formatVnd(r.net_spend)}
																</td>
																<td className='fw-bold text-success small'>
																	{r.projected_reward > 0
																		? `+${formatVnd(
																				r.projected_reward,
																		  )}`
																		: '—'}
																</td>
																<td>
																	{r.awarded ? (
																		<span className='badge bg-l10-success text-success'>
																			Đã trao thưởng
																		</span>
																	) : r.projected_reward <= 0 ? (
																		<span className='small text-muted'>
																			Ngoài Top giải
																		</span>
																	) : r.qualified ? (
																		<span className='badge bg-l10-success text-success'>
																			Đủ mốc nhận giải
																		</span>
																	) : (
																		<span className='badge bg-l10-warning text-warning'>
																			Thiếu{' '}
																			{formatVnd(
																				r.shortfall_to_qualify,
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
								{/* Prize Structure Card */}
								<Card className='mb-0'>
									<CardHeader borderSize={1} className='py-3'>
										<CardLabel icon='CardGiftcard' iconColor='warning'>
											<CardTitle className='fs-6'>
												Cơ cấu giải thưởng &amp; Điều kiện
											</CardTitle>
										</CardLabel>
									</CardHeader>
									<CardBody className='p-3 d-flex flex-column gap-2'>
										{data.config.tiers.map((t, idx) => (
											<div
												key={idx}
												className='p-2 px-3 rounded-3 border d-flex justify-content-between align-items-center gap-2'>
												<div className='min-w-0'>
													<div className='fw-bold small'>{t.badge}</div>
													<div
														className='text-muted'
														style={{ fontSize: '0.74rem' }}>
														{t.rank_from === t.rank_to
															? `Hạng #${t.rank_from}`
															: `Hạng #${t.rank_from} – #${t.rank_to}`}{' '}
														• Mốc ≥{' '}
														<strong>{formatVnd(t.min_spend)}</strong>
													</div>
												</div>
												<span className='badge bg-l10-success text-success fw-bold flex-shrink-0'>
													+{formatVnd(t.reward)}
												</span>
											</div>
										))}

										<div className='p-2 px-3 rounded-3 bg-light border small text-muted mt-1'>
											<div className='fw-bold text-body mb-1'>
												Quy tắc minh bạch &amp; Chống gian lận:
											</div>
											<ul className='mb-0 ps-3'>
												<li>
													Chỉ tính doanh số đơn{' '}
													<strong>Hoàn thành thực tế</strong> (SMM, Kho
													Tài Nguyên, Gói VIP).
												</li>
												<li>
													Không tính tiền nạp ví, đơn đang chờ hoặc đơn bị
													hủy/hoàn tiền.
												</li>
												<li>
													Cần đạt <strong>mốc chi tiêu tối thiểu</strong>{' '}
													của hạng để mở khóa giải thưởng (cộng trực tiếp
													vào ví S88 đầu tháng sau).
												</li>
											</ul>
										</div>
									</CardBody>
								</Card>

								{/* Past Winners Hall of Fame */}
								{data.hall_of_fame.length > 0 && (
									<Card className='mb-0'>
										<CardHeader borderSize={1} className='py-3'>
											<CardLabel icon='WorkspacePremium' iconColor='success'>
												<CardTitle className='fs-6'>
													Bảng Vàng Vinh Danh
												</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody className='p-3 d-flex flex-column gap-2'>
											{data.hall_of_fame.slice(0, 6).map((w, idx) => (
												<div
													key={`${w.month_key}-${w.rank_pos}-${idx}`}
													className='d-flex justify-content-between align-items-center small pb-2 border-bottom'>
													<div>
														<span className='fw-bold'>
															{w.display_name}
														</span>{' '}
														<span className='text-muted'>
															(Top #{w.rank_pos} •{' '}
															{formatMonthLabel(w.month_key)})
														</span>
													</div>
													<span className='fw-bold text-success'>
														+{formatVnd(w.reward_amount)}
													</span>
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

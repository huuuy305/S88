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
import Spinner from '../../components/bootstrap/Spinner';
import showNotification from '../../components/extras/showNotification';
import AuthContext from '../../contexts/authContext';
import { apiRequest, formatNumber, formatVnd, ISmmService, ISmmUser } from '../../services/api';

interface IParsedLine {
	lineNo: number;
	raw: string;
	serviceIdStr: string;
	link: string;
	quantity: number;
	service?: ISmmService;
	charge: number;
	error?: string;
}

const MassOrderPage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const navigate = useNavigate();

	const [services, setServices] = useState<ISmmService[]>([]);
	const [rawText, setRawText] = useState<string>('');
	const [submitting, setSubmitting] = useState<boolean>(false);
	const [submitResults, setSubmitResults] = useState<
		{ line: number; ok: boolean; order_id?: number; charge?: number; error?: string }[]
	>([]);

	useEffect(() => {
		apiRequest<{ services: ISmmService[] }>('/api/services')
			.then((res) => setServices(res.services || []))
			.catch(() => {});
	}, []);

	const serviceByProviderId = useMemo(() => {
		const map: Record<string, ISmmService> = {};
		services.forEach((s) => {
			map[String(s.provider_service_id)] = s;
			map[String(s.id)] = s;
		});
		return map;
	}, [services]);

	const parsedLines = useMemo<IParsedLine[]>(() => {
		return rawText
			.split('\n')
			.map((l) => l.trim())
			.filter(Boolean)
			.map((line, idx) => {
				const parts = line.split('|').map((p) => p.trim());
				if (parts.length < 3) {
					return {
						lineNo: idx + 1,
						raw: line,
						serviceIdStr: parts[0] || '',
						link: parts[1] || '',
						quantity: 0,
						charge: 0,
						error: 'Sai cú pháp. Đúng định dạng: service_id | link | quantity',
					};
				}
				const [svcId, link, qtyStr] = parts;
				const qty = Number(qtyStr);
				const svc = serviceByProviderId[svcId];
				if (!svc) {
					return {
						lineNo: idx + 1,
						raw: line,
						serviceIdStr: svcId,
						link,
						quantity: qty,
						charge: 0,
						error: `Không tìm thấy dịch vụ ID #${svcId}`,
					};
				}
				if (!Number.isInteger(qty) || qty < svc.min_qty || qty > svc.max_qty) {
					return {
						lineNo: idx + 1,
						raw: line,
						serviceIdStr: svcId,
						link,
						quantity: qty,
						service: svc,
						charge: 0,
						error: `Số lượng phải từ ${formatNumber(svc.min_qty)} đến ${formatNumber(
							svc.max_qty,
						)}`,
					};
				}
				const charge = Math.max(1, Math.round((svc.effective_rate * qty) / 1000));
				return {
					lineNo: idx + 1,
					raw: line,
					serviceIdStr: svcId,
					link,
					quantity: qty,
					service: svc,
					charge,
				};
			});
	}, [rawText, serviceByProviderId]);

	const validLines = parsedLines.filter((l) => !l.error && l.service);
	const totalEstimate = validLines.reduce((sum, l) => sum + l.charge, 0);

	const insertExample = () => {
		const s1 = services[0]?.provider_service_id || '101';
		const s2 = services[6]?.provider_service_id || '201';
		setRawText(
			`${s1} | https://www.facebook.com/s88/posts/1001 | 500\n${s2} | https://www.tiktok.com/@s88/video/9002 | 1000`,
		);
	};

	const handleSubmit = async () => {
		if (validLines.length === 0) {
			showNotification(
				'Không có đơn hợp lệ',
				'Vui lòng kiểm tra lại định dạng các dòng đơn.',
				'warning',
			);
			return;
		}
		if ((currentUser?.balance || 0) < totalEstimate) {
			showNotification(
				'Số dư không đủ',
				'Vui lòng nạp thêm tiền trước khi đặt hàng loạt.',
				'danger',
			);
			return;
		}
		setSubmitting(true);
		setSubmitResults([]);
		try {
			const res = await apiRequest<{
				success_count: number;
				failed_count: number;
				results: {
					line: number;
					ok: boolean;
					order_id?: number;
					charge?: number;
					error?: string;
				}[];
				user: ISmmUser;
			}>('/api/orders/mass', {
				method: 'POST',
				body: {
					items: validLines.map((l) => ({
						service_id: l.service?.id,
						link: l.link,
						quantity: l.quantity,
					})),
				},
			});
			if (res.user) setCurrentUser(res.user);
			setSubmitResults(res.results || []);
			showNotification(
				'Hoàn tất đặt hàng loạt',
				`Thành công: ${res.success_count} đơn • Thất bại: ${res.failed_count} đơn.`,
				res.failed_count === 0 ? 'success' : 'warning',
			);
			if (res.failed_count === 0) setRawText('');
		} catch (err: any) {
			showNotification('Lỗi đặt hàng loạt', err.message, 'danger');
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<PageWrapper title='Đặt nhiều đơn (Mass Order)'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='PlaylistAdd' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Đặt nhiều đơn hàng loạt (Mass Order)</div>
						<div className='small text-muted'>
							Mỗi dòng 1 đơn theo cú pháp: <code>service_id | link | quantity</code>
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button
						color='info'
						isLight
						icon='ListAlt'
						onClick={() => navigate('/services')}>
						Tra cứu ID dịch vụ
					</Button>
					<Button
						color='primary'
						isLight
						icon='AddShoppingCart'
						onClick={() => navigate('/new-order')}>
						Tạo đơn lẻ
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<div className='row g-4'>
					<div className='col-lg-6'>
						<Card className='border-0 shadow-sm'>
							<CardHeader borderSize={1}>
								<CardLabel icon='PlaylistAdd' iconColor='primary'>
									<CardTitle>Nhập danh sách đơn hàng</CardTitle>
									<CardSubTitle>Tối đa 50 dòng mỗi lần gửi</CardSubTitle>
								</CardLabel>
								<Button size='sm' color='primary' isLight onClick={insertExample}>
									Điền ví dụ mẫu
								</Button>
							</CardHeader>
							<CardBody>
								<textarea
									className='form-control font-monospace mb-3'
									rows={10}
									placeholder={
										'101 | https://www.facebook.com/post/123 | 500\n201 | https://www.tiktok.com/@user/video/456 | 1000'
									}
									value={rawText}
									onChange={(e) => setRawText(e.target.value)}
								/>
								<div className='d-flex justify-content-between align-items-center p-3 rounded-3 bg-l10-primary mb-3'>
									<div>
										<div className='small text-muted'>
											Đơn hợp lệ: <strong>{validLines.length}</strong> /{' '}
											{parsedLines.length} dòng
										</div>
										<div className='fw-bold text-primary fs-5'>
											Tổng tạm tính: {formatVnd(totalEstimate)}
										</div>
										{(currentUser?.balance || 0) < totalEstimate && (
											<div className='small text-danger fw-semibold'>
												Thiếu{' '}
												{formatVnd(
													totalEstimate - (currentUser?.balance || 0),
												)}
											</div>
										)}
									</div>
									<div className='d-flex gap-2'>
										<Button
											color='primary'
											size='lg'
											icon='CheckCircle'
											isDisable={
												submitting ||
												validLines.length === 0 ||
												(currentUser?.balance || 0) < totalEstimate
											}
											onClick={handleSubmit}>
											{submitting && <Spinner isSmall inButton isGrow />}
											Đặt {validLines.length} đơn
										</Button>
										{(currentUser?.balance || 0) < totalEstimate && (
											<Button
												color='success'
												size='lg'
												icon='QrCode2'
												onClick={() => navigate('/deposit')}>
												Nạp tiền
											</Button>
										)}
									</div>
								</div>

								{submitResults.length > 0 && (
									<div className='mt-3'>
										<div className='fw-bold small mb-2'>
											Kết quả xử lý vừa gửi:
										</div>
										<div className='d-flex flex-column gap-1'>
											{submitResults.map((r) => (
												<div
													key={r.line}
													className={`small p-2 rounded-2 ${
														r.ok
															? 'bg-l10-success text-success'
															: 'bg-l10-danger text-danger'
													}`}>
													Dòng #{r.line}:{' '}
													{r.ok
														? `Thành công - Mã đơn #${
																r.order_id
														  } (${formatVnd(r.charge)})`
														: `Lỗi - ${r.error}`}
												</div>
											))}
										</div>
									</div>
								)}
							</CardBody>
						</Card>
					</div>

					<div className='col-lg-6'>
						<Card className='border-0 shadow-sm'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Visibility' iconColor='info'>
									<CardTitle>
										Kiểm tra trước khi gửi ({parsedLines.length} dòng)
									</CardTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								{parsedLines.length === 0 ? (
									<div className='text-center py-5 text-muted'>
										Nhập các dòng đơn bên trái để hệ thống tự động kiểm tra ID
										dịch vụ, số lượng và tính tiền ngay lập tức.
									</div>
								) : (
									<div className='table-responsive'>
										<table className='table table-modern table-sm align-middle mb-0'>
											<thead>
												<tr>
													<th>#</th>
													<th>Dịch vụ</th>
													<th>SL</th>
													<th>Tiền</th>
													<th>Trạng thái</th>
												</tr>
											</thead>
											<tbody>
												{parsedLines.map((l) => (
													<tr key={l.lineNo}>
														<td>{l.lineNo}</td>
														<td>
															<div className='fw-semibold small'>
																{l.service
																	? l.service.name
																	: `ID #${l.serviceIdStr}`}
															</div>
															<div
																className='small text-muted text-truncate'
																style={{ maxWidth: 200 }}>
																{l.link}
															</div>
														</td>
														<td>{formatNumber(l.quantity)}</td>
														<td className='fw-bold text-primary'>
															{formatVnd(l.charge)}
														</td>
														<td>
															{l.error ? (
																<span className='badge bg-l10-danger text-danger'>
																	{l.error}
																</span>
															) : (
																<span className='badge bg-l10-success text-success'>
																	Hợp lệ
																</span>
															)}
														</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
								)}
							</CardBody>
						</Card>
					</div>
				</div>
			</Page>
		</PageWrapper>
	);
};

export default MassOrderPage;

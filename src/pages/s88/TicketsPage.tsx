import React, { useCallback, useContext, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import classNames from 'classnames';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, { CardBody, CardHeader, CardLabel, CardTitle } from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Input from '../../components/bootstrap/forms/Input';
import Spinner from '../../components/bootstrap/Spinner';
import showNotification from '../../components/extras/showNotification';
import AuthContext from '../../contexts/authContext';
import useDarkMode from '../../hooks/useDarkMode';
import {
	apiRequest,
	formatDateTime,
	ITicket,
	ITicketMessage,
	TICKET_CATEGORIES,
} from '../../services/api';

const TicketsPage = () => {
	const { isAdmin } = useContext(AuthContext);
	const { darkModeStatus } = useDarkMode();
	const [searchParams] = useSearchParams();

	const [tickets, setTickets] = useState<ITicket[]>([]);
	const [selectedTicket, setSelectedTicket] = useState<ITicket | null>(null);
	const [messages, setMessages] = useState<ITicketMessage[]>([]);
	const [contactInfo, setContactInfo] = useState<{
		support_zalo?: string;
		support_telegram?: string;
		support_facebook?: string;
		support_hotline?: string;
		support_hours?: string;
	} | null>(null);
	const [loading, setLoading] = useState<boolean>(true);
	const [creating, setCreating] = useState<boolean>(false);
	const [replying, setReplying] = useState<boolean>(false);
	const [showAllAdmin, setShowAllAdmin] = useState<boolean>(false);

	// New ticket form (supports ?orderId= prefill from OrdersPage)
	const prefillOrder = searchParams.get('orderId') || '';
	const [category, setCategory] = useState<string>('warranty');
	const [orderId, setOrderId] = useState<string>(prefillOrder);
	const [subject, setSubject] = useState<string>(
		prefillOrder ? `Hỗ trợ / Bảo hành đơn hàng #${prefillOrder}` : '',
	);
	const [message, setMessage] = useState<string>('');
	const [replyText, setReplyText] = useState<string>('');

	useEffect(() => {
		const qOrder = searchParams.get('orderId');
		if (qOrder) {
			setOrderId(qOrder);
			setSubject((prev) => prev || `Hỗ trợ / Bảo hành đơn hàng #${qOrder}`);
		}
	}, [searchParams]);

	const loadTickets = useCallback(async () => {
		setLoading(true);
		try {
			const url = isAdmin && showAllAdmin ? '/api/tickets?all=1' : '/api/tickets';
			const res = await apiRequest<{ tickets: ITicket[] }>(url);
			setTickets(res.tickets || []);
		} catch (err: any) {
			showNotification('Lỗi tải phiếu hỗ trợ', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [isAdmin, showAllAdmin]);

	useEffect(() => {
		loadTickets();
		apiRequest<{ site: any }>('/api/public/overview')
			.then((res) => setContactInfo(res.site || null))
			.catch(() => {});
	}, [loadTickets]);

	const openTicket = async (ticketId: number) => {
		try {
			const res = await apiRequest<{ ticket: ITicket; messages: ITicketMessage[] }>(
				`/api/tickets/${ticketId}`,
			);
			setSelectedTicket(res.ticket);
			setMessages(res.messages || []);
		} catch (err: any) {
			showNotification('Không mở được phiếu', err.message, 'danger');
		}
	};

	const handleCreateTicket = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!subject.trim() || !message.trim()) {
			showNotification(
				'Thiếu thông tin',
				'Vui lòng nhập tiêu đề và nội dung yêu cầu.',
				'warning',
			);
			return;
		}
		setCreating(true);
		try {
			const res = await apiRequest<{ ticket: ITicket; message: string }>('/api/tickets', {
				method: 'POST',
				body: {
					category,
					order_id: orderId ? Number(orderId) : null,
					subject: subject.trim(),
					message: message.trim(),
				},
			});
			showNotification('Đã gửi hỗ trợ', res.message, 'success');
			setSubject('');
			setMessage('');
			setOrderId('');
			await loadTickets();
			await openTicket(res.ticket.id);
		} catch (err: any) {
			showNotification('Gửi thất bại', err.message, 'danger');
		} finally {
			setCreating(false);
		}
	};

	const handleSendReply = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selectedTicket || !replyText.trim()) return;
		setReplying(true);
		try {
			const res = await apiRequest<{ ticket: ITicket; messages: ITicketMessage[] }>(
				`/api/tickets/${selectedTicket.id}/reply`,
				{
					method: 'POST',
					body: { message: replyText.trim() },
				},
			);
			setSelectedTicket(res.ticket);
			setMessages(res.messages || []);
			setReplyText('');
			await loadTickets();
		} catch (err: any) {
			showNotification('Lỗi gửi phản hồi', err.message, 'danger');
		} finally {
			setReplying(false);
		}
	};

	const handleCloseTicket = async () => {
		if (!selectedTicket) return;
		try {
			const res = await apiRequest<{ ticket: ITicket }>(
				`/api/tickets/${selectedTicket.id}/status`,
				{
					method: 'PATCH',
					body: { status: selectedTicket.status === 'closed' ? 'open' : 'closed' },
				},
			);
			setSelectedTicket(res.ticket);
			await loadTickets();
		} catch (err: any) {
			showNotification('Lỗi cập nhật trạng thái', err.message, 'danger');
		}
	};

	return (
		<PageWrapper title='Hỗ trợ & Bảo hành'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='SupportAgent' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Trung tâm Hỗ trợ & Bảo hành đơn hàng</div>
						<div className='small text-muted'>
							Hỗ trợ trực tuyến{' '}
							{contactInfo?.support_hours || '08:00 – 24:00 hằng ngày'} (Bảo hành, Lỗi
							nạp tiền, Hủy / Tăng tốc)
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					{isAdmin && (
						<Button
							color={showAllAdmin ? 'warning' : 'light'}
							icon='AdminPanelSettings'
							onClick={() => setShowAllAdmin(!showAllAdmin)}>
							{showAllAdmin
								? 'Đang xem phiếu mọi khách (Admin)'
								: 'Xem tất cả phiếu khách'}
						</Button>
					)}
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{contactInfo && (
					<div className='row g-3 mb-4'>
						<div className='col-sm-6 col-xl-3'>
							<Card stretch className='mb-0 border-0 shadow-sm'>
								<CardBody className='py-3 d-flex align-items-center justify-content-between'>
									<div>
										<div className='small text-muted'>Kênh Zalo hỗ trợ</div>
										<div className='fw-bold'>Liên hệ nhanh</div>
									</div>
									{contactInfo.support_zalo ? (
										<Button
											size='sm'
											color='info'
											isLight
											tag='a'
											href={contactInfo.support_zalo}
											target='_blank'>
											Mở Zalo
										</Button>
									) : (
										<span className='badge bg-l10-light text-muted'>
											Chưa cài
										</span>
									)}
								</CardBody>
							</Card>
						</div>
						<div className='col-sm-6 col-xl-3'>
							<Card stretch className='mb-0 border-0 shadow-sm'>
								<CardBody className='py-3 d-flex align-items-center justify-content-between'>
									<div>
										<div className='small text-muted'>Telegram CSKH</div>
										<div className='fw-bold'>Phản hồi tức thì</div>
									</div>
									{contactInfo.support_telegram ? (
										<Button
											size='sm'
											color='primary'
											isLight
											tag='a'
											href={contactInfo.support_telegram}
											target='_blank'>
											Mở Telegram
										</Button>
									) : (
										<span className='badge bg-l10-light text-muted'>
											Chưa cài
										</span>
									)}
								</CardBody>
							</Card>
						</div>
						<div className='col-sm-6 col-xl-3'>
							<Card stretch className='mb-0 border-0 shadow-sm'>
								<CardBody className='py-3 d-flex align-items-center justify-content-between'>
									<div>
										<div className='small text-muted'>Hotline</div>
										<div className='fw-bold text-success'>
											{contactInfo.support_hotline || '0988 888 888'}
										</div>
									</div>
									<Icon icon='SupportAgent' size='2x' color='success' />
								</CardBody>
							</Card>
						</div>
						<div className='col-sm-6 col-xl-3'>
							<Card stretch className='mb-0 border-0 shadow-sm'>
								<CardBody className='py-3'>
									<div className='small text-muted'>Giờ làm việc</div>
									<div className='fw-bold small'>
										{contactInfo.support_hours || '08:00 - 24:00 hằng ngày'}
									</div>
								</CardBody>
							</Card>
						</div>
					</div>
				)}
				<div className='row g-4'>
					{/* Left: Create Ticket Form + Ticket List */}
					<div className='col-lg-5'>
						<Card className='border-0 shadow-sm mb-4'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Add' iconColor='primary'>
									<CardTitle>Gửi yêu cầu hỗ trợ mới</CardTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<form onSubmit={handleCreateTicket} className='row g-3'>
									<div className='col-sm-7'>
										<label
											htmlFor='ticket-cat'
											className='form-label small fw-bold'>
											Vấn đề cần hỗ trợ
										</label>
										<select
											id='ticket-cat'
											className='form-select'
											value={category}
											onChange={(e) => setCategory(e.target.value)}>
											{TICKET_CATEGORIES.map((c) => (
												<option key={c.value} value={c.value}>
													{c.label}
												</option>
											))}
										</select>
									</div>
									<div className='col-sm-5'>
										<label
											htmlFor='ticket-order'
											className='form-label small fw-bold'>
											Mã đơn (nếu có)
										</label>
										<Input
											id='ticket-order'
											type='number'
											placeholder='VD: 12'
											value={orderId}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setOrderId(e.target.value)
											}
										/>
									</div>
									<div className='col-12'>
										<label
											htmlFor='ticket-subject'
											className='form-label small fw-bold'>
											Tiêu đề ngắn gọn
										</label>
										<Input
											id='ticket-subject'
											placeholder='Ví dụ: Cần bảo hành đơn Follow TikTok #12 bị tụt'
											value={subject}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setSubject(e.target.value)
											}
											required
										/>
									</div>
									<div className='col-12'>
										<label
											htmlFor='ticket-msg'
											className='form-label small fw-bold'>
											Nội dung chi tiết
										</label>
										<textarea
											id='ticket-msg'
											className='form-control'
											rows={4}
											placeholder='Mô tả vấn đề bạn gặp phải, kèm link hoặc mã giao dịch để hỗ trợ nhanh nhất...'
											value={message}
											onChange={(e) => setMessage(e.target.value)}
											required
										/>
									</div>
									<div className='col-12'>
										<Button
											type='submit'
											color='primary'
											icon='Send'
											className='w-100 fw-bold'
											isDisable={creating}>
											{creating && <Spinner isSmall inButton isGrow />}
											Gửi phiếu hỗ trợ
										</Button>
									</div>
								</form>
							</CardBody>
						</Card>

						<Card className='border-0 shadow-sm'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Forum' iconColor='info'>
									<CardTitle>Danh sách phiếu ({tickets.length})</CardTitle>
								</CardLabel>
							</CardHeader>
							<CardBody style={{ maxHeight: 420, overflowY: 'auto' }}>
								{loading ? (
									<div className='text-center py-4'>
										<Spinner color='primary' />
									</div>
								) : tickets.length === 0 ? (
									<div className='text-center py-4 text-muted small'>
										Chưa có phiếu hỗ trợ nào.
									</div>
								) : (
									<div className='d-flex flex-column gap-2'>
										{tickets.map((t) => {
											const isSel = selectedTicket?.id === t.id;
											return (
												<div
													key={t.id}
													role='presentation'
													onClick={() => openTicket(t.id)}
													className={classNames(
														'p-3 rounded-3 border cursor-pointer',
														{
															'border-primary bg-l10-primary':
																isSel && !darkModeStatus,
															'border-primary bg-lo10-primary':
																isSel && darkModeStatus,
															'border-light':
																!isSel && !darkModeStatus,
															'border-secondary':
																!isSel && darkModeStatus,
														},
													)}>
													<div className='d-flex justify-content-between align-items-start gap-2 mb-1'>
														<div className='fw-bold small'>
															#{t.id} — {t.subject}
														</div>
														<span
															className={`badge ${
																t.status === 'answered'
																	? 'bg-l10-success text-success'
																	: t.status === 'closed'
																	? 'bg-l10-light text-muted'
																	: 'bg-l10-warning text-warning'
															}`}>
															{t.status === 'answered'
																? 'Đã trả lời'
																: t.status === 'closed'
																? 'Đã đóng'
																: 'Đang chờ'}
														</span>
													</div>
													<div className='small text-muted d-flex justify-content-between'>
														<span>
															{t.username ? `@${t.username} • ` : ''}
															{t.order_id
																? `Đơn #${t.order_id}`
																: 'Chung'}
														</span>
														<span>{formatDateTime(t.updated_at)}</span>
													</div>
												</div>
											);
										})}
									</div>
								)}
							</CardBody>
						</Card>
					</div>

					{/* Right: Conversation Thread */}
					<div className='col-lg-7'>
						<Card stretch className='border-0 shadow-sm mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel icon='ChatBubble' iconColor='primary'>
									<CardTitle>
										{selectedTicket
											? `Phiếu #${selectedTicket.id}: ${selectedTicket.subject}`
											: 'Nội dung hội thoại'}
									</CardTitle>
								</CardLabel>
								{selectedTicket && (
									<Button
										size='sm'
										color={
											selectedTicket.status === 'closed' ? 'success' : 'light'
										}
										onClick={handleCloseTicket}>
										{selectedTicket.status === 'closed'
											? 'Mở lại phiếu'
											: 'Đóng phiếu'}
									</Button>
								)}
							</CardHeader>
							<CardBody className='d-flex flex-column justify-content-between'>
								{!selectedTicket ? (
									<div className='text-center py-5 my-auto text-muted'>
										<Icon
											icon='Forum'
											size='4x'
											color='light'
											className='mb-3'
										/>
										<div>
											Chọn một phiếu hỗ trợ ở danh sách bên trái để xem trao
											đổi hoặc phản hồi.
										</div>
									</div>
								) : (
									<>
										<div
											className='d-flex flex-column gap-3 mb-4 pe-2'
											style={{ maxHeight: 460, overflowY: 'auto' }}>
											{messages.map((m) => {
												const isStaff = m.sender_role === 'admin';
												return (
													<div
														key={m.id}
														className={classNames('p-3 rounded-3', {
															'bg-l10-primary ms-4': !isStaff,
															'bg-l10-success me-4': isStaff,
														})}>
														<div className='d-flex justify-content-between align-items-center mb-1'>
															<span className='fw-bold small'>
																{isStaff
																	? '🛡 Hỗ trợ viên S88'
																	: `👤 ${
																			m.full_name ||
																			m.username
																	  }`}
															</span>
															<span className='small text-muted'>
																{formatDateTime(m.created_at)}
															</span>
														</div>
														<div
															className='small'
															style={{ whiteSpace: 'pre-wrap' }}>
															{m.message}
														</div>
													</div>
												);
											})}
										</div>

										{selectedTicket.status !== 'closed' ? (
											<form
												onSubmit={handleSendReply}
												className='d-flex gap-2'>
												<Input
													placeholder='Nhập nội dung phản hồi...'
													value={replyText}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setReplyText(e.target.value)}
													required
												/>
												<Button
													type='submit'
													color='primary'
													icon='Send'
													isDisable={replying}>
													{replying && (
														<Spinner isSmall inButton isGrow />
													)}
													Gửi
												</Button>
											</form>
										) : (
											<div className='alert alert-secondary mb-0 small text-center'>
												Phiếu hỗ trợ này đã đóng. Bạn có thể bấm “Mở lại
												phiếu” nếu cần hỗ trợ thêm.
											</div>
										)}
									</>
								)}
							</CardBody>
						</Card>
					</div>
				</div>
			</Page>
		</PageWrapper>
	);
};

export default TicketsPage;

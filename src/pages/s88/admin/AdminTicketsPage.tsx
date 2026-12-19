import React, { useCallback, useEffect, useState } from 'react';
import classNames from 'classnames';
import PageWrapper from '../../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../../layout/SubHeader/SubHeader';
import Page from '../../../layout/Page/Page';
import Card, {
	CardBody,
	CardHeader,
	CardLabel,
	CardTitle,
} from '../../../components/bootstrap/Card';
import Button from '../../../components/bootstrap/Button';
import Icon from '../../../components/icon/Icon';
import Input from '../../../components/bootstrap/forms/Input';
import Spinner from '../../../components/bootstrap/Spinner';
import showNotification from '../../../components/extras/showNotification';
import useDarkMode from '../../../hooks/useDarkMode';
import { apiRequest, formatDateTime, ITicket, ITicketMessage } from '../../../services/api';

const AdminTicketsPage = () => {
	const { darkModeStatus } = useDarkMode();
	const [tickets, setTickets] = useState<ITicket[]>([]);
	const [selected, setSelected] = useState<ITicket | null>(null);
	const [messages, setMessages] = useState<ITicketMessage[]>([]);
	const [statusFilter, setStatusFilter] = useState<string>('all');
	const [loading, setLoading] = useState<boolean>(true);
	const [replyText, setReplyText] = useState<string>('');
	const [replying, setReplying] = useState<boolean>(false);

	const loadTickets = useCallback(async () => {
		setLoading(true);
		try {
			const res = await apiRequest<{ tickets: ITicket[] }>('/api/tickets?all=1');
			setTickets(res.tickets || []);
		} catch (err: any) {
			showNotification('Lỗi tải phiếu hỗ trợ', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadTickets();
	}, [loadTickets]);

	const openTicket = async (id: number) => {
		try {
			const res = await apiRequest<{ ticket: ITicket; messages: ITicketMessage[] }>(
				`/api/tickets/${id}`,
			);
			setSelected(res.ticket);
			setMessages(res.messages || []);
		} catch (err: any) {
			showNotification('Lỗi mở phiếu', err.message, 'danger');
		}
	};

	const handleReply = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selected || !replyText.trim()) return;
		setReplying(true);
		try {
			const res = await apiRequest<{ ticket: ITicket; messages: ITicketMessage[] }>(
				`/api/tickets/${selected.id}/reply`,
				{ method: 'POST', body: { message: replyText.trim() } },
			);
			setSelected(res.ticket);
			setMessages(res.messages || []);
			setReplyText('');
			await loadTickets();
			showNotification('Đã gửi phản hồi', `Đã trả lời phiếu #${selected.id}`, 'success');
		} catch (err: any) {
			showNotification('Lỗi gửi phản hồi', err.message, 'danger');
		} finally {
			setReplying(false);
		}
	};

	const handleToggleClose = async () => {
		if (!selected) return;
		try {
			const next = selected.status === 'closed' ? 'open' : 'closed';
			const res = await apiRequest<{ ticket: ITicket }>(
				`/api/tickets/${selected.id}/status`,
				{
					method: 'PATCH',
					body: { status: next },
				},
			);
			setSelected(res.ticket);
			await loadTickets();
		} catch (err: any) {
			showNotification('Lỗi cập nhật trạng thái', err.message, 'danger');
		}
	};

	const filtered = tickets.filter((t) =>
		statusFilter === 'all' ? true : t.status === statusFilter,
	);
	const openCount = tickets.filter((t) => t.status === 'open').length;

	return (
		<PageWrapper requireStaff title='Quản lý Hỗ trợ & Bảo hành (Admin)'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='SupportAgent' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Trung tâm xử lý Phiếu hỗ trợ & Bảo hành</div>
						<div className='small text-muted'>
							Hiện có <strong className='text-warning'>{openCount}</strong> phiếu đang
							chờ Admin phản hồi
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button color='light' icon='Refresh' onClick={loadTickets}>
						Làm mới
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<div className='row g-4'>
					<div className='col-lg-5'>
						<Card stretch className='border-0 shadow-sm mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Forum' iconColor='primary'>
									<CardTitle>Tất cả phiếu ({filtered.length})</CardTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<div className='d-flex flex-wrap gap-2 mb-3'>
									{[
										{ key: 'all', label: 'Tất cả' },
										{ key: 'open', label: `Chờ trả lời (${openCount})` },
										{ key: 'answered', label: 'Đã trả lời' },
										{ key: 'closed', label: 'Đã đóng' },
									].map((tab) => (
										<Button
											key={tab.key}
											size='sm'
											color={statusFilter === tab.key ? 'primary' : 'light'}
											isLight={statusFilter !== tab.key}
											onClick={() => setStatusFilter(tab.key)}>
											{tab.label}
										</Button>
									))}
								</div>

								{loading ? (
									<div className='text-center py-4'>
										<Spinner color='primary' />
									</div>
								) : filtered.length === 0 ? (
									<div className='text-center py-5 text-muted small'>
										Không có phiếu hỗ trợ nào trong mục này.
									</div>
								) : (
									<div
										className='d-flex flex-column gap-2'
										style={{ maxHeight: 520, overflowY: 'auto' }}>
										{filtered.map((t) => {
											const isSel = selected?.id === t.id;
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
																t.status === 'open'
																	? 'bg-l10-warning text-warning'
																	: t.status === 'answered'
																	? 'bg-l10-success text-success'
																	: 'bg-l10-light text-muted'
															}`}>
															{t.status === 'open'
																? 'Chờ trả lời'
																: t.status === 'answered'
																? 'Đã trả lời'
																: 'Đã đóng'}
														</span>
													</div>
													<div className='small text-muted d-flex justify-content-between'>
														<span>
															Khách: <strong>@{t.username}</strong>
															{t.order_id
																? ` • Đơn #${t.order_id}`
																: ''}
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

					<div className='col-lg-7'>
						<Card stretch className='border-0 shadow-sm mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel icon='ChatBubble' iconColor='success'>
									<CardTitle>
										{selected
											? `Phiếu #${selected.id} (@${selected.username}) — ${selected.subject}`
											: 'Chọn phiếu hỗ trợ để xử lý'}
									</CardTitle>
								</CardLabel>
								{selected && (
									<Button
										size='sm'
										color={selected.status === 'closed' ? 'success' : 'light'}
										onClick={handleToggleClose}>
										{selected.status === 'closed' ? 'Mở lại' : 'Đóng phiếu'}
									</Button>
								)}
							</CardHeader>
							<CardBody className='d-flex flex-column justify-content-between'>
								{!selected ? (
									<div className='text-center py-5 my-auto text-muted'>
										<Icon
											icon='SupportAgent'
											size='4x'
											color='light'
											className='mb-3'
										/>
										<div>
											Chọn một phiếu ở cột bên trái để đọc nội dung và phản
											hồi cho khách hàng.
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
															'bg-l10-info me-4': !isStaff,
															'bg-l10-success ms-4': isStaff,
														})}>
														<div className='d-flex justify-content-between small mb-1'>
															<span className='fw-bold'>
																{isStaff
																	? '🛡 Admin S88'
																	: `👤 @${m.username}`}
															</span>
															<span className='text-muted'>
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

										<form onSubmit={handleReply} className='d-flex gap-2'>
											<Input
												placeholder='Nhập câu trả lời của Admin cho khách hàng...'
												value={replyText}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setReplyText(e.target.value)}
												required
											/>
											<Button
												type='submit'
												color='success'
												icon='Send'
												isDisable={replying}>
												{replying && <Spinner isSmall inButton isGrow />}
												Trả lời
											</Button>
										</form>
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

export default AdminTicketsPage;

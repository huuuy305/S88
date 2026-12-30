import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import IosEmojiPicker from '../../../components/s88/IosEmojiPicker';
import {
	apiRequest,
	formatDateTime,
	ITicket,
	ITicketAttachment,
	ITicketMessage,
} from '../../../services/api';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ACCEPT_FILES =
	'.jpg,.jpeg,.png,.webp,.gif,.pdf,.txt,.csv,.xlsx,.xls,.doc,.docx,.zip,image/jpeg,image/png,image/webp,image/gif';

function formatFileSize(bytes: number): string {
	if (!bytes || bytes < 1024) return `${bytes || 0} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileToBase64(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result || ''));
		reader.onerror = () => reject(new Error('Không đọc được file.'));
		reader.readAsDataURL(file);
	});
}

const AdminTicketsPage = () => {
	const { darkModeStatus } = useDarkMode();
	const fileInputRef = useRef<HTMLInputElement | null>(null);
	const [tickets, setTickets] = useState<ITicket[]>([]);
	const [selected, setSelected] = useState<ITicket | null>(null);
	const [messages, setMessages] = useState<ITicketMessage[]>([]);
	const [statusFilter, setStatusFilter] = useState<string>('all');
	const [loading, setLoading] = useState<boolean>(true);
	const [replyText, setReplyText] = useState<string>('');
	const [pendingAtts, setPendingAtts] = useState<ITicketAttachment[]>([]);
	const [uploading, setUploading] = useState<boolean>(false);
	const [replying, setReplying] = useState<boolean>(false);
	const [takingOver, setTakingOver] = useState<boolean>(false);
	const [emojiOpen, setEmojiOpen] = useState<boolean>(false);
	const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

	const loadTickets = useCallback(async (silent = false) => {
		if (!silent) setLoading(true);
		try {
			const res = await apiRequest<{ tickets: ITicket[] }>('/api/tickets?all=1');
			setTickets(res.tickets || []);
		} catch (err: any) {
			if (!silent) showNotification('Lỗi tải phiếu hỗ trợ', err.message, 'danger');
		} finally {
			if (!silent) setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadTickets();
	}, [loadTickets]);

	const openTicket = useCallback(async (id: number, silent = false) => {
		try {
			const res = await apiRequest<{ ticket: ITicket; messages: ITicketMessage[] }>(
				`/api/tickets/${id}`,
			);
			setSelected(res.ticket);
			setMessages(res.messages || []);
		} catch (err: any) {
			if (!silent) showNotification('Lỗi mở phiếu', err.message, 'danger');
		}
	}, []);

	// Poll selected open room every 5s so live customer messages appear automatically
	useEffect(() => {
		if (!selected || selected.status === 'closed') return undefined;
		const timer = setInterval(() => {
			openTicket(selected.id, true);
			loadTickets(true);
		}, 5000);
		return () => clearInterval(timer);
	}, [selected, openTicket, loadTickets]);

	const handleUploadFiles = async (fileList: FileList | null) => {
		if (!fileList || fileList.length === 0) return;
		setUploading(true);
		try {
			const files = Array.from(fileList).slice(0, 4);
			const next: ITicketAttachment[] = [];
			for (let i = 0; i < files.length; i += 1) {
				const f = files[i];
				if (f.size > MAX_FILE_SIZE_BYTES) {
					showNotification('File quá lớn', `"${f.name}" vượt quá 5 MB.`, 'warning');
					// eslint-disable-next-line no-continue
					continue;
				}
				// eslint-disable-next-line no-await-in-loop
				const dataBase64 = await fileToBase64(f);
				// eslint-disable-next-line no-await-in-loop
				const res = await apiRequest<{ attachment: ITicketAttachment }>(
					'/api/tickets/upload',
					{ method: 'POST', body: { fileName: f.name, mimeType: f.type, dataBase64 } },
				);
				if (res.attachment) next.push(res.attachment);
			}
			if (next.length > 0) setPendingAtts((prev) => [...prev, ...next].slice(0, 4));
		} catch (err: any) {
			showNotification('Lỗi tải file', err.message, 'danger');
		} finally {
			setUploading(false);
		}
	};

	const handleTakeover = async () => {
		if (!selected) return;
		setTakingOver(true);
		try {
			const res = await apiRequest<{ ticket: ITicket; messages: ITicketMessage[] }>(
				`/api/tickets/${selected.id}/takeover`,
				{
					method: 'PATCH',
					body: {
						message:
							'Xin chào! Nhân viên CSKH S88 đã tiếp nhận phòng hỗ trợ thay Trợ lý AI. Mình đang kiểm tra yêu cầu của bạn ngay đây.',
					},
				},
			);
			setSelected(res.ticket);
			setMessages(res.messages || []);
			await loadTickets(true);
			showNotification(
				'Đã tiếp nhận phòng',
				`Bạn đã vào phòng #${selected.id} thay AI.`,
				'success',
			);
		} catch (err: any) {
			showNotification('Lỗi tiếp nhận', err.message, 'danger');
		} finally {
			setTakingOver(false);
		}
	};

	const handleReply = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selected || (!replyText.trim() && pendingAtts.length === 0)) return;
		setReplying(true);
		setEmojiOpen(false);
		try {
			const res = await apiRequest<{ ticket: ITicket; messages: ITicketMessage[] }>(
				`/api/tickets/${selected.id}/reply`,
				{
					method: 'POST',
					body: { message: replyText.trim(), attachments: pendingAtts },
				},
			);
			setSelected(res.ticket);
			setMessages(res.messages || []);
			setReplyText('');
			setPendingAtts([]);
			await loadTickets(true);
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
				{ method: 'PATCH', body: { status: next } },
			);
			setSelected(res.ticket);
			await loadTickets(true);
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
						<div className='fw-bold fs-5'>Trung tâm xử lý Phiếu hỗ trợ &amp; Bảo hành</div>
						<div className='small text-muted'>
							Hiện có <strong className='text-warning'>{openCount}</strong> phiếu đang
							chờ phản hồi (có thể trả lời nhanh qua Telegram: <code>/traloi</code>)
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button color='light' icon='Refresh' onClick={() => loadTickets()}>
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
															#{t.id} - {t.subject}
														</div>
														<span
															className={`badge ${
																t.status === 'closed'
																	? 'bg-l10-light text-muted'
																	: t.mode === 'waiting_staff' &&
																	  t.status === 'open'
																	? 'bg-danger text-white'
																	: t.status === 'open'
																	? 'bg-l10-warning text-warning'
																	: 'bg-l10-success text-success'
															}`}>
															{t.status === 'closed'
																? 'Đã đóng'
																: t.mode === 'waiting_staff' &&
																  t.status === 'open'
																? 'Chờ NV thay AI'
																: t.status === 'open'
																? 'Chờ trả lời'
																: 'Đã trả lời'}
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
											? `Phiếu #${selected.id} (@${selected.username}) - ${selected.subject}`
											: 'Chọn phiếu hỗ trợ để xử lý'}
									</CardTitle>
								</CardLabel>
								{selected && (
									<div className='d-flex gap-2'>
										{selected.mode === 'waiting_staff' &&
											selected.status !== 'closed' && (
												<Button
													size='sm'
													color='danger'
													icon='SupportAgent'
													isDisable={takingOver}
													onClick={handleTakeover}>
													Tiếp nhận thay AI
												</Button>
											)}
										<Button
											size='sm'
											color={
												selected.status === 'closed' ? 'success' : 'light'
											}
											onClick={handleToggleClose}>
											{selected.status === 'closed' ? 'Mở lại' : 'Đóng phiếu'}
										</Button>
									</div>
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
											style={{ maxHeight: 440, overflowY: 'auto' }}>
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
																	? 'Admin S88'
																	: `@${m.username}`}
															</span>
															<span className='text-muted'>
																{formatDateTime(m.created_at)}
															</span>
														</div>
														{m.message && (
															<div
																className='small'
																style={{ whiteSpace: 'pre-wrap' }}>
																{m.message}
															</div>
														)}
														{m.attachments && m.attachments.length > 0 && (
															<div className='s88-hd-att-list mt-2'>
																{m.attachments.map((att) =>
																	att.is_image ? (
																		<button
																			key={att.url}
																			type='button'
																			className='s88-hd-att-img-btn'
																			onClick={() =>
																				setLightboxUrl(
																					att.url,
																				)
																			}>
																			<img
																				src={att.url}
																				alt={att.name}
																				className='s88-hd-att-img'
																			/>
																		</button>
																	) : (
																		<a
																			key={att.url}
																			href={att.url}
																			download={att.name}
																			className='s88-hd-att-file'>
																			<Icon
																				icon='InsertDriveFile'
																				size='sm'
																			/>
																			<span className='s88-hd-att-file-meta'>
																				<span className='s88-hd-att-file-name'>
																					{att.name}
																				</span>
																				<span className='s88-hd-att-file-size'>
																					{formatFileSize(
																						att.size,
																					)}
																				</span>
																			</span>
																			<Icon
																				icon='Download'
																				size='sm'
																			/>
																		</a>
																	),
																)}
															</div>
														)}
													</div>
												);
											})}
										</div>

										<div className='position-relative'>
											<IosEmojiPicker
												isOpen={emojiOpen}
												onSelect={(em) => setReplyText((v) => `${v}${em}`)}
												onClose={() => setEmojiOpen(false)}
											/>
											{pendingAtts.length > 0 && (
												<div className='s88-hd-attach-strip mb-2'>
													{pendingAtts.map((att) => (
														<div
															key={att.url}
															className='s88-hd-attach-pill'>
															{att.is_image ? (
																<img
																	src={att.url}
																	alt={att.name}
																	className='s88-hd-attach-thumb'
																/>
															) : (
																<Icon
																	icon='InsertDriveFile'
																	size='sm'
																/>
															)}
															<span className='s88-hd-attach-name'>
																{att.name}
															</span>
															<button
																type='button'
																className='s88-hd-attach-rm'
																onClick={() =>
																	setPendingAtts((prev) =>
																		prev.filter(
																			(a) =>
																				a.url !== att.url,
																		),
																	)
																}>
																<Icon icon='Close' size='sm' />
															</button>
														</div>
													))}
												</div>
											)}
											<form onSubmit={handleReply} className='d-flex gap-2'>
												<input
													ref={fileInputRef}
													type='file'
													accept={ACCEPT_FILES}
													multiple
													hidden
													onChange={(e) => {
														handleUploadFiles(e.target.files);
														e.target.value = '';
													}}
												/>
												<Button
													type='button'
													color='light'
													icon='AttachFile'
													title='Đính kèm ảnh/file (tối đa 5MB)'
													isDisable={uploading}
													onClick={() => fileInputRef.current?.click()}
												/>
												<Button
													type='button'
													color='light'
													icon='Mood'
													title='Chèn icon cảm xúc'
													onClick={() => setEmojiOpen((v) => !v)}
												/>
												<Input
													placeholder='Nhập câu trả lời của Admin...'
													value={replyText}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setReplyText(e.target.value)}
												/>
												<Button
													type='submit'
													color='success'
													icon='Send'
													isDisable={
														replying ||
														uploading ||
														(!replyText.trim() &&
															pendingAtts.length === 0)
													}>
													{replying && (
														<Spinner isSmall inButton isGrow />
													)}
													Trả lời
												</Button>
											</form>
										</div>
									</>
								)}
							</CardBody>
						</Card>
					</div>
				</div>

				{lightboxUrl && (
					<div
						className='s88-hd-lightbox'
						role='presentation'
						onClick={() => setLightboxUrl(null)}>
						<button
							type='button'
							className='s88-hd-lightbox-close'
							aria-label='Đóng ảnh'
							onClick={() => setLightboxUrl(null)}>
							<Icon icon='Close' size='lg' />
						</button>
						<img
							src={lightboxUrl}
							alt='Xem ảnh đính kèm'
							className='s88-hd-lightbox-img'
							onClick={(e) => e.stopPropagation()}
						/>
					</div>
				)}
			</Page>
		</PageWrapper>
	);
};

export default AdminTicketsPage;

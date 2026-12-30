import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import classNames from 'classnames';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Input from '../../components/bootstrap/forms/Input';
import Spinner from '../../components/bootstrap/Spinner';
import showNotification from '../../components/extras/showNotification';
import AuthContext from '../../contexts/authContext';
import IosEmojiPicker from '../../components/s88/IosEmojiPicker';
import {
	apiRequest,
	formatDateTime,
	ITicket,
	ITicketAttachment,
	ITicketMessage,
	TICKET_CATEGORIES,
} from '../../services/api';

interface IAiContactChannel {
	type: 'zalo' | 'telegram' | 'facebook' | 'hotline';
	label: string;
	value?: string;
	href: string;
}

interface IAiChatMessage {
	id: string;
	role: 'assistant' | 'user';
	text: string;
	time: string;
	suggestions?: string[];
	contactChannels?: IAiContactChannel[];
}

const STARTER_PROMPTS: string[] = [
	'Đơn tụt tương tác, bảo hành thế nào?',
	'Nạp tiền VietQR / USDT bao lâu thì cộng?',
	'Gói tăng tương tác nào ít tụt nhất?',
	'Liên hệ nhân viên CSKH qua đâu?',
];

const QUICK_CATEGORY_PILLS: { value: string; label: string }[] = [
	{ value: 'warranty', label: 'Bảo hành đơn' },
	{ value: 'deposit', label: 'Đối soát nạp tiền' },
	{ value: 'speed', label: 'Tiến độ / Hủy đơn' },
	{ value: 'other', label: 'Tài khoản & Đại lý' },
];

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ACCEPT_FILES =
	'.jpg,.jpeg,.png,.webp,.gif,.pdf,.txt,.csv,.xlsx,.xls,.doc,.docx,.zip,image/jpeg,image/png,image/webp,image/gif';

function formatNowTime(): string {
	return new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function formatFileSize(bytes: number): string {
	if (!bytes || bytes < 1024) return `${bytes || 0} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileToBase64(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result || ''));
		reader.onerror = () => reject(new Error('Không đọc được file đã chọn.'));
		reader.readAsDataURL(file);
	});
}

function contactIconName(type: IAiContactChannel['type']): string {
	if (type === 'telegram') return 'Send';
	if (type === 'hotline') return 'Call';
	if (type === 'facebook') return 'Public';
	return 'Chat';
}

const ContactBrandGlyph: React.FC<{ type: IAiContactChannel['type'] }> = ({ type }) => {
	if (type === 'zalo') {
		return (
			<svg width='16' height='16' viewBox='0 0 24 24' fill='none' aria-hidden='true'>
				<rect x='2' y='2' width='20' height='20' rx='6' fill='#0068FF' />
				<text
					x='12'
					y='15.4'
					textAnchor='middle'
					fill='#FFFFFF'
					fontSize='8.2'
					fontWeight='800'
					fontFamily='Inter, system-ui, sans-serif'>
					Zalo
				</text>
			</svg>
		);
	}
	if (type === 'telegram') {
		return (
			<svg width='16' height='16' viewBox='0 0 24 24' fill='none' aria-hidden='true'>
				<circle cx='12' cy='12' r='10' fill='#229ED9' />
				<path
					d='M16.9 7.8L15.1 16.4C14.95 17 14.6 17.15 14.1 16.87L11.4 14.88L10.1 16.13C9.95 16.28 9.83 16.4 9.55 16.4L9.75 13.64L14.78 9.1C15 8.9 14.73 8.8 14.44 8.98L8.22 12.9L5.54 12.06C4.96 11.88 4.95 11.48 5.66 11.2L16.12 7.17C16.6 6.99 17.03 7.28 16.9 7.8Z'
					fill='#FFFFFF'
				/>
			</svg>
		);
	}
	if (type === 'facebook') {
		return (
			<svg width='16' height='16' viewBox='0 0 24 24' fill='none' aria-hidden='true'>
				<circle cx='12' cy='12' r='10' fill='#1877F2' />
				<path
					d='M13.3 18.5V12.6H15.3L15.6 10.3H13.3V8.8C13.3 8.15 13.5 7.7 14.45 7.7H15.7V5.65C15.48 5.62 14.75 5.55 13.9 5.55C12.1 5.55 10.9 6.65 10.9 8.65V10.3H8.9V12.6H10.9V18.5H13.3Z'
					fill='#FFFFFF'
				/>
			</svg>
		);
	}
	return <Icon icon={contactIconName(type)} size='sm' />;
};

const S88AiAvatar: React.FC<{ size?: 'sm' | 'md'; online?: boolean }> = ({
	size = 'sm',
	online = false,
}) => {
	const publicBase = process.env.PUBLIC_URL || '';
	const imgPx = size === 'md' ? 32 : 21;
	return (
		<span className={classNames('s88-ai-avatar', `is-${size}`)}>
			<span className='s88-ai-avatar-ring'>
				<img
					src={`${publicBase}/assets/s88/s88-logo.png?v=3`}
					alt='S88 AI'
					width={imgPx}
					height={imgPx}
				/>
			</span>
			<svg
				className='s88-ai-avatar-spark'
				viewBox='0 0 16 16'
				fill='none'
				aria-hidden='true'>
				<path
					d='M8 0.5C8.55 4.8 11.2 7.45 15.5 8C11.2 8.55 8.55 11.2 8 15.5C7.45 11.2 4.8 8.55 0.5 8C4.8 7.45 7.45 4.8 8 0.5Z'
					fill='#f8d98b'
					stroke='#1b0a14'
					strokeWidth='0.8'
				/>
			</svg>
			{online && <span className='s88-hd-online-dot' />}
		</span>
	);
};

function renderFormattedInline(line: string, keyPrefix: string): React.ReactNode[] {
	const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
	return parts.map((part, idx) => {
		const k = `${keyPrefix}-${idx}`;
		if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
			return <strong key={k}>{part.slice(2, -2)}</strong>;
		}
		if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
			return (
				<code key={k} className='s88-hd-code'>
					{part.slice(1, -1)}
				</code>
			);
		}
		return <React.Fragment key={k}>{part}</React.Fragment>;
	});
}

function renderFormattedText(text: string): React.ReactNode {
	const lines = String(text || '').split('\n');
	return lines.map((line, i) => (
		<React.Fragment key={`ln-${i}`}>
			{renderFormattedInline(line, `p-${i}`)}
			{i < lines.length - 1 && <br />}
		</React.Fragment>
	));
}

const TicketsPage = () => {
	const { isAdmin, currentUser } = useContext(AuthContext);
	const [searchParams] = useSearchParams();
	const chatEndRef = useRef<HTMLDivElement | null>(null);
	const ticketEndRef = useRef<HTMLDivElement | null>(null);
	const replyFileRef = useRef<HTMLInputElement | null>(null);
	const composeFileRef = useRef<HTMLInputElement | null>(null);

	const displayUserName = currentUser?.full_name || currentUser?.username || 'bạn';
	const userInitial = String(displayUserName).trim().charAt(0).toUpperCase() || 'U';

	const [tickets, setTickets] = useState<ITicket[]>([]);
	const [selectedTicket, setSelectedTicket] = useState<ITicket | null>(null);
	const [messages, setMessages] = useState<ITicketMessage[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [creating, setCreating] = useState<boolean>(false);
	const [replying, setReplying] = useState<boolean>(false);
	const [uploading, setUploading] = useState<boolean>(false);
	const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
	const [showAllAdmin, setShowAllAdmin] = useState<boolean>(false);
	const [filterStatus, setFilterStatus] = useState<'all' | 'open' | 'closed'>('all');

	const prefillOrder = searchParams.get('orderId') || '';
	const [leftTab, setLeftTab] = useState<'compose' | 'list' | 'detail'>('compose');

	// Compact Pure-Q&A AI state
	const [aiMessages, setAiMessages] = useState<IAiChatMessage[]>([]);
	const [aiInput, setAiInput] = useState<string>('');
	const [aiLoading, setAiLoading] = useState<boolean>(false);

	// Attachments, Emoji picker & Lightbox
	const [pendingReplyAtts, setPendingReplyAtts] = useState<ITicketAttachment[]>([]);
	const [pendingComposeAtts, setPendingComposeAtts] = useState<ITicketAttachment[]>([]);
	const [emojiOpen, setEmojiOpen] = useState<'none' | 'ai' | 'reply'>('none');
	const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

	// Ticket compose / reply form
	const [category, setCategory] = useState<string>('warranty');
	const [orderId, setOrderId] = useState<string>(prefillOrder);
	const [subject, setSubject] = useState<string>(
		prefillOrder ? `Yêu cầu bảo hành đơn hàng #${prefillOrder}` : '',
	);
	const [message, setMessage] = useState<string>('');
	const [replyText, setReplyText] = useState<string>('');

	useEffect(() => {
		const qOrder = searchParams.get('orderId');
		if (qOrder) {
			setOrderId(qOrder);
			setCategory('warranty');
			setSubject((prev) => prev || `Yêu cầu bảo hành đơn hàng #${qOrder}`);
			setLeftTab('compose');
		}
	}, [searchParams]);

	useEffect(() => {
		if (aiMessages.length > 0) {
			chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
		}
	}, [aiMessages, aiLoading]);

	useEffect(() => {
		if (leftTab === 'detail') {
			ticketEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
		}
	}, [messages.length, leftTab]);

	const loadTickets = useCallback(
		async (silent = false) => {
			if (!silent) setLoading(true);
			try {
				const url = isAdmin && showAllAdmin ? '/api/tickets?all=1' : '/api/tickets';
				const res = await apiRequest<{ tickets: ITicket[] }>(url);
				setTickets(res.tickets || []);
			} catch (err: any) {
				if (!silent) showNotification('Lỗi tải phiếu hỗ trợ', err.message, 'danger');
			} finally {
				if (!silent) setLoading(false);
			}
		},
		[isAdmin, showAllAdmin],
	);

	useEffect(() => {
		loadTickets();
	}, [loadTickets]);

	const openTicket = useCallback(async (ticketId: number, silent = false) => {
		try {
			const res = await apiRequest<{ ticket: ITicket; messages: ITicketMessage[] }>(
				`/api/tickets/${ticketId}`,
			);
			setSelectedTicket(res.ticket);
			setMessages(res.messages || []);
			if (!silent) {
				setLeftTab('detail');
				setEmojiOpen('none');
			}
		} catch (err: any) {
			if (!silent) showNotification('Không mở được phiếu', err.message, 'danger');
		}
	}, []);

	// Poll active ticket thread every 5s so replies appear automatically
	useEffect(() => {
		if (leftTab !== 'detail' || !selectedTicket || selectedTicket.status === 'closed') {
			return undefined;
		}
		const timer = setInterval(() => {
			openTicket(selectedTicket.id, true);
			loadTickets(true);
		}, 5000);
		return () => clearInterval(timer);
	}, [leftTab, selectedTicket, openTicket, loadTickets]);

	const filteredTickets = useMemo(() => {
		if (filterStatus === 'open') return tickets.filter((t) => t.status !== 'closed');
		if (filterStatus === 'closed') return tickets.filter((t) => t.status === 'closed');
		return tickets;
	}, [tickets, filterStatus]);

	const openCount = useMemo(
		() => tickets.filter((t) => t.status !== 'closed').length,
		[tickets],
	);
	const closedCount = useMemo(
		() => tickets.filter((t) => t.status === 'closed').length,
		[tickets],
	);

	const uploadFiles = async (fileList: FileList | null, target: 'reply' | 'compose') => {
		if (!fileList || fileList.length === 0) return;
		const files = Array.from(fileList).slice(0, 4);
		setUploading(true);
		const uploaded: ITicketAttachment[] = [];
		try {
			for (let i = 0; i < files.length; i += 1) {
				const f = files[i];
				if (f.size > MAX_FILE_SIZE_BYTES) {
					showNotification(
						'File quá lớn',
						`"${f.name}" vượt quá giới hạn tối đa 5 MB.`,
						'warning',
					);
					// eslint-disable-next-line no-continue
					continue;
				}
				// eslint-disable-next-line no-await-in-loop
				const dataBase64 = await fileToBase64(f);
				// eslint-disable-next-line no-await-in-loop
				const res = await apiRequest<{ attachment: ITicketAttachment }>(
					'/api/tickets/upload',
					{
						method: 'POST',
						body: { fileName: f.name, mimeType: f.type, dataBase64 },
					},
				);
				if (res.attachment) uploaded.push(res.attachment);
			}
			if (uploaded.length === 0) return;
			if (target === 'reply') {
				setPendingReplyAtts((prev) => [...prev, ...uploaded].slice(0, 4));
			} else {
				setPendingComposeAtts((prev) => [...prev, ...uploaded].slice(0, 4));
			}
		} catch (err: any) {
			showNotification('Lỗi tải file', err.message, 'danger');
		} finally {
			setUploading(false);
		}
	};

	const sendToAi = async (textOverride?: string) => {
		const raw = String(textOverride !== undefined ? textOverride : aiInput).trim();
		if (!raw || aiLoading) return;

		const userMsg: IAiChatMessage = {
			id: `u-${Date.now()}`,
			role: 'user',
			text: raw,
			time: formatNowTime(),
		};
		const nextHistory = [...aiMessages, userMsg].slice(-8).map((m) => ({
			role: m.role,
			text: m.text,
		}));

		setAiMessages((prev) => [...prev, userMsg]);
		setAiInput('');
		setEmojiOpen('none');
		setAiLoading(true);

		try {
			const res = await apiRequest<{
				reply: string;
				suggestions?: string[];
				contactChannels?: IAiContactChannel[];
			}>('/api/tickets/ai-chat', {
				method: 'POST',
				body: { message: raw, history: nextHistory },
			});
			setAiMessages((prev) => [
				...prev,
				{
					id: `a-${Date.now()}`,
					role: 'assistant',
					text: res.reply,
					time: formatNowTime(),
					suggestions: res.suggestions || [],
					contactChannels: res.contactChannels || [],
				},
			]);
		} catch (err: any) {
			setAiMessages((prev) => [
				...prev,
				{
					id: `err-${Date.now()}`,
					role: 'assistant',
					text: `Tạm thời không kết nối được Trợ lý AI (${err.message || 'lỗi mạng'}). Bạn vui lòng tạo **Phiếu hỗ trợ** bên trái để đội ngũ S88 xử lý giúp bạn.`,
					time: formatNowTime(),
				},
			]);
		} finally {
			setAiLoading(false);
		}
	};

	const handleResetAiChat = () => {
		setAiMessages([]);
		setAiInput('');
		setEmojiOpen('none');
	};

	const handleCreateTicket = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!subject.trim() || (!message.trim() && pendingComposeAtts.length === 0)) {
			showNotification(
				'Thiếu thông tin',
				'Vui lòng nhập tiêu đề và nội dung (hoặc đính kèm file).',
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
					attachments: pendingComposeAtts,
				},
			});
			showNotification('Đã gửi phiếu hỗ trợ', res.message, 'success');
			setSubject('');
			setMessage('');
			setOrderId('');
			setPendingComposeAtts([]);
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
		if (!selectedTicket || (!replyText.trim() && pendingReplyAtts.length === 0)) return;
		setReplying(true);
		setEmojiOpen('none');
		try {
			const res = await apiRequest<{ ticket: ITicket; messages: ITicketMessage[] }>(
				`/api/tickets/${selectedTicket.id}/reply`,
				{
					method: 'POST',
					body: {
						message: replyText.trim(),
						attachments: pendingReplyAtts,
					},
				},
			);
			setSelectedTicket(res.ticket);
			setMessages(res.messages || []);
			setReplyText('');
			setPendingReplyAtts([]);
			await loadTickets(true);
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
			await loadTickets(true);
		} catch (err: any) {
			showNotification('Lỗi cập nhật trạng thái', err.message, 'danger');
		}
	};

	const latestAiMsgId = useMemo(() => {
		for (let i = aiMessages.length - 1; i >= 0; i -= 1) {
			if (aiMessages[i].role === 'assistant') return aiMessages[i].id;
		}
		return '';
	}, [aiMessages]);

	const renderTicketStatusChip = (t: ITicket) => {
		if (t.status === 'closed') {
			return <span className='s88-hd-chip is-closed'>Đã đóng</span>;
		}
		if (t.mode === 'waiting_staff' && t.status === 'open') {
			return <span className='s88-hd-chip is-waiting'>Chờ xử lý</span>;
		}
		if (t.status === 'answered') {
			return <span className='s88-hd-chip is-answered'>Đã trả lời</span>;
		}
		return <span className='s88-hd-chip is-open'>Đang mở</span>;
	};

	const renderAttachments = (atts?: ITicketAttachment[]) => {
		if (!atts || atts.length === 0) return null;
		return (
			<div className='s88-hd-att-list'>
				{atts.map((att) =>
					att.is_image ? (
						<button
							key={att.url}
							type='button'
							className='s88-hd-att-img-btn'
							onClick={() => setLightboxUrl(att.url)}
							title={`Xem ảnh: ${att.name}`}>
							<img src={att.url} alt={att.name} className='s88-hd-att-img' />
						</button>
					) : (
						<a
							key={att.url}
							href={att.url}
							download={att.name}
							className='s88-hd-att-file'>
							<Icon icon='InsertDriveFile' size='sm' />
							<span className='s88-hd-att-file-meta'>
								<span className='s88-hd-att-file-name'>{att.name}</span>
								<span className='s88-hd-att-file-size'>
									{formatFileSize(att.size)}
								</span>
							</span>
							<Icon icon='Download' size='sm' />
						</a>
					),
				)}
			</div>
		);
	};

	const renderPendingStrip = (
		list: ITicketAttachment[],
		onRemove: (url: string) => void,
	) => {
		if (list.length === 0) return null;
		return (
			<div className='s88-hd-attach-strip'>
				{list.map((att) => (
					<div key={att.url} className='s88-hd-attach-pill'>
						{att.is_image ? (
							<img src={att.url} alt={att.name} className='s88-hd-attach-thumb' />
						) : (
							<Icon icon='InsertDriveFile' size='sm' />
						)}
						<span className='s88-hd-attach-name'>{att.name}</span>
						<button
							type='button'
							className='s88-hd-attach-rm'
							onClick={() => onRemove(att.url)}
							aria-label='Gỡ file'>
							<Icon icon='Close' size='sm' />
						</button>
					</div>
				))}
			</div>
		);
	};

	const renderEmojiPopover = (target: 'ai' | 'reply') => (
		<IosEmojiPicker
			isOpen={emojiOpen === target}
			onSelect={(em) => {
				if (target === 'ai') setAiInput((v) => `${v}${em}`);
				else setReplyText((v) => `${v}${em}`);
			}}
			onClose={() => setEmojiOpen('none')}
		/>
	);

	return (
		<PageWrapper title='Hỗ trợ & Bảo hành'>
			<SubHeader>
				<SubHeaderLeft>
					<div className='s88-ico-sq-40 is-crimson me-3'>
						<Icon icon='SupportAgent' />
					</div>
					<div>
						<div className='fw-bold fs-5'>Hỗ trợ &amp; Bảo hành</div>
						<div className='small text-muted'>
							Tạo phiếu bảo hành đơn hàng &amp; giải đáp nhanh cùng Trợ lý AI S88
						</div>
					</div>
				</SubHeaderLeft>
				{isAdmin && (
					<SubHeaderRight>
						<Button
							color={showAllAdmin ? 'warning' : 'light'}
							isLight={!showAllAdmin}
							icon='AdminPanelSettings'
							onClick={() => {
								const next = !showAllAdmin;
								setShowAllAdmin(next);
								if (next) setLeftTab('list');
							}}>
							{showAllAdmin ? 'Mọi phiếu (Admin)' : 'Phiếu của tôi'}
						</Button>
					</SubHeaderRight>
				)}
			</SubHeader>

			<Page>
				<div className='row g-4 align-items-stretch'>
					{/* LEFT PRIMARY COLUMN: Warranty & Support Tickets */}
					<div className='col-lg-7 d-flex'>
						<section className='s88-sup-card'>
							<header className='s88-sup-head'>
								{leftTab === 'detail' && selectedTicket ? (
									<>
										<div className='d-flex align-items-center gap-2 min-w-0'>
											<button
												type='button'
												className='s88-hd-icon-btn'
												title='Quay lại danh sách phiếu'
												onClick={() => setLeftTab('list')}>
												<Icon icon='ArrowBack' size='sm' />
											</button>
											<span className='s88-hd-main-title text-truncate'>
												{selectedTicket.subject}
											</span>
											<span className='s88-hd-tk-pill s88-num flex-shrink-0'>
												#{selectedTicket.id}
											</span>
											{renderTicketStatusChip(selectedTicket)}
										</div>
										<button
											type='button'
											className='s88-hd-outline-btn flex-shrink-0'
											onClick={handleCloseTicket}>
											{selectedTicket.status === 'closed'
												? 'Mở lại'
												: 'Đóng phiếu'}
										</button>
									</>
								) : (
									<>
										<div className='s88-sup-tabs'>
											<button
												type='button'
												className={classNames('s88-sup-tab', {
													'is-active': leftTab === 'compose',
												})}
												onClick={() => setLeftTab('compose')}>
												<Icon icon='AddBox' size='sm' />
												<span>Tạo phiếu mới</span>
											</button>
											<button
												type='button'
												className={classNames('s88-sup-tab', {
													'is-active': leftTab === 'list',
												})}
												onClick={() => setLeftTab('list')}>
												<Icon icon='ConfirmationNumber' size='sm' />
												<span>
													Phiếu của bạn ({tickets.length})
												</span>
											</button>
										</div>
										<span className='s88-sup-hours d-none d-sm-inline'>
											08:00 - 24:00
										</span>
									</>
								)}
							</header>

							{leftTab === 'compose' && (
								<div className='s88-sup-body'>
									<div className='s88-hd-pill-row mb-3'>
										{QUICK_CATEGORY_PILLS.map((pill) => (
											<button
												key={pill.value}
												type='button'
												className={classNames('s88-hd-cat-pill', {
													'is-active': category === pill.value,
												})}
												onClick={() => setCategory(pill.value)}>
												{pill.label}
											</button>
										))}
									</div>

									<form onSubmit={handleCreateTicket} className='row g-3'>
										<div className='col-sm-7'>
											<label
												htmlFor='ticket-cat'
												className='form-label small fw-semibold text-muted mb-1'>
												Danh mục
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
												className='form-label small fw-semibold text-muted mb-1'>
												Mã đơn hàng (nếu có)
											</label>
											<Input
												id='ticket-order'
												type='number'
												placeholder='VD: 12'
												value={orderId}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setOrderId(e.target.value)}
											/>
										</div>
										<div className='col-12'>
											<label
												htmlFor='ticket-subject'
												className='form-label small fw-semibold text-muted mb-1'>
												Tiêu đề
											</label>
											<Input
												id='ticket-subject'
												placeholder='Tóm tắt vấn đề bạn cần hỗ trợ'
												value={subject}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setSubject(e.target.value)}
												required
											/>
										</div>
										<div className='col-12'>
											<label
												htmlFor='ticket-msg'
												className='form-label small fw-semibold text-muted mb-1'>
												Nội dung chi tiết
											</label>
											<textarea
												id='ticket-msg'
												className='form-control'
												rows={3}
												placeholder='Mô tả ngắn gọn, kèm link bài viết hoặc mã tham chiếu chuyển khoản...'
												value={message}
												onChange={(e) => setMessage(e.target.value)}
											/>
										</div>
										<div className='col-12'>
											<input
												ref={composeFileRef}
												type='file'
												accept={ACCEPT_FILES}
												multiple
												hidden
												onChange={(e) => {
													uploadFiles(e.target.files, 'compose');
													e.target.value = '';
												}}
											/>
											<button
												type='button'
												className={classNames('s88-sup-upload-zone', {
													'is-dragging': isDraggingFile,
													'is-busy': uploading,
												})}
												disabled={uploading}
												onClick={() => composeFileRef.current?.click()}
												onDragOver={(e) => {
													e.preventDefault();
													if (!isDraggingFile) setIsDraggingFile(true);
												}}
												onDragLeave={() => setIsDraggingFile(false)}
												onDrop={(e) => {
													e.preventDefault();
													setIsDraggingFile(false);
													uploadFiles(e.dataTransfer.files, 'compose');
												}}>
												<span className='s88-sup-upload-ico'>
													{uploading ? (
														<Spinner isSmall />
													) : (
														<Icon icon='CloudUpload' size='md' />
													)}
												</span>
												<span className='s88-sup-upload-meta'>
													<span className='s88-sup-upload-title'>
														{uploading
															? 'Đang tải tệp lên...'
															: isDraggingFile
															? 'Thả tệp vào đây để đính kèm'
															: 'Đính kèm ảnh chụp hoặc tài liệu'}
													</span>
													<span className='s88-sup-upload-sub'>
														JPG, PNG, WEBP, PDF, XLSX, DOCX, ZIP · Tối
														đa 5 MB / tệp (tối đa 4 tệp)
													</span>
												</span>
												<span className='s88-sup-upload-pill'>
													Chọn tệp
												</span>
											</button>
											{renderPendingStrip(pendingComposeAtts, (url) =>
												setPendingComposeAtts((prev) =>
													prev.filter((a) => a.url !== url),
												),
											)}
										</div>
										<div className='col-12 d-flex justify-content-end pt-1'>
											<button
												type='submit'
												className='s88-hd-primary-btn'
												disabled={creating || uploading}>
												{creating && <Spinner isSmall inButton isGrow />}
												Gửi phiếu hỗ trợ
											</button>
										</div>
									</form>
								</div>
							)}

							{leftTab === 'list' && (
								<div className='s88-sup-body'>
									<div className='d-flex align-items-center justify-content-between gap-2 mb-3'>
										<div className='s88-hd-filter-tabs'>
											<button
												type='button'
												className={classNames('s88-hd-filter-tab', {
													'is-active': filterStatus === 'all',
												})}
												onClick={() => setFilterStatus('all')}>
												Tất cả
											</button>
											<button
												type='button'
												className={classNames('s88-hd-filter-tab', {
													'is-active': filterStatus === 'open',
												})}
												onClick={() => setFilterStatus('open')}>
												Mở ({openCount})
											</button>
											<button
												type='button'
												className={classNames('s88-hd-filter-tab', {
													'is-active': filterStatus === 'closed',
												})}
												onClick={() => setFilterStatus('closed')}>
												Đóng ({closedCount})
											</button>
										</div>
										<button
											type='button'
											className='s88-hd-icon-btn is-sm'
											title='Làm mới'
											onClick={() => loadTickets()}>
											<Icon icon='Refresh' size='sm' />
										</button>
									</div>

									{loading ? (
										<div className='text-center py-5'>
											<Spinner color='secondary' size='sm' />
										</div>
									) : filteredTickets.length === 0 ? (
										<div className='s88-hd-empty-box py-5'>
											<Icon
												icon='Forum'
												size='lg'
												className='opacity-50 mb-1'
											/>
											<div className='fw-semibold small'>
												{tickets.length === 0
													? 'Chưa có phiếu hỗ trợ nào'
													: 'Không có phiếu phù hợp'}
											</div>
											<div className='s88-hd-empty-sub mb-3'>
												Gửi phiếu bảo hành kèm mã đơn hoặc ảnh biên lai để
												được xử lý nhanh.
											</div>
											<button
												type='button'
												className='s88-hd-primary-btn'
												onClick={() => setLeftTab('compose')}>
												Tạo phiếu đầu tiên
											</button>
										</div>
									) : (
										<div
											className='d-flex flex-column gap-2'
											style={{ maxHeight: 420, overflowY: 'auto' }}>
											{filteredTickets.map((t) => (
												<button
													key={t.id}
													type='button'
													onClick={() => openTicket(t.id)}
													className={classNames('s88-hd-ticket-card', {
														'is-active': selectedTicket?.id === t.id,
													})}>
													<div className='d-flex align-items-center justify-content-between gap-2 mb-1'>
														<span className='d-inline-flex align-items-center gap-1'>
															<span className='s88-hd-tk-id s88-num'>
																#{t.id}
															</span>
															{t.order_id && (
																<span className='s88-hd-tk-order s88-num'>
																	Đơn #{t.order_id}
																</span>
															)}
														</span>
														{renderTicketStatusChip(t)}
													</div>
													<div className='s88-hd-tk-subj'>{t.subject}</div>
													<div className='s88-hd-tk-meta'>
														<span className='s88-num'>
															{t.message_count || 1} tin nhắn
														</span>
														<span className='s88-num'>
															{formatDateTime(t.updated_at)}
														</span>
													</div>
												</button>
											))}
										</div>
									)}
								</div>
							)}

							{leftTab === 'detail' && selectedTicket && (
								<>
									<div className='s88-sup-thread-scroll'>
										<div className='s88-hd-thread'>
											{messages.map((m) => {
												const isStaff = m.sender_role === 'admin';
												return (
													<div
														key={m.id}
														className={classNames(
															's88-hd-msg-row',
															isStaff ? 'is-ai' : 'is-user',
														)}>
														{isStaff && (
															<span
																className='s88-hd-avatar is-staff'
																title='CSKH S88'>
																S88
															</span>
														)}
														<div
															className={classNames(
																's88-hd-bubble',
																isStaff ? 'is-ai' : 'is-user',
															)}>
															{m.message && (
																<div
																	className='s88-hd-bubble-text'
																	style={{
																		whiteSpace: 'pre-wrap',
																	}}>
																	{m.message}
																</div>
															)}
															{renderAttachments(m.attachments)}
															<div className='s88-hd-bubble-time s88-num'>
																{isStaff
																	? 'CSKH S88'
																	: m.full_name ||
																	  m.username ||
																	  userInitial}{' '}
																· {formatDateTime(m.created_at)}
															</div>
														</div>
													</div>
												);
											})}
											<div ref={ticketEndRef} />
										</div>
									</div>

									<footer className='s88-sup-ai-foot'>
										<div className='position-relative'>
											{renderEmojiPopover('reply')}
											{renderPendingStrip(pendingReplyAtts, (url) =>
												setPendingReplyAtts((prev) =>
													prev.filter((a) => a.url !== url),
												),
											)}
											{selectedTicket.status !== 'closed' ? (
												<form
													onSubmit={handleSendReply}
													className='s88-hd-input-wrap'>
													<input
														ref={replyFileRef}
														type='file'
														accept={ACCEPT_FILES}
														multiple
														hidden
														onChange={(e) => {
															uploadFiles(e.target.files, 'reply');
															e.target.value = '';
														}}
													/>
													<button
														type='button'
														className='s88-hd-tool-btn'
														title='Đính kèm ảnh / file (tối đa 5MB)'
														disabled={uploading}
														onClick={() =>
															replyFileRef.current?.click()
														}>
														<Icon icon='AttachFile' size='sm' />
													</button>
													<button
														type='button'
														className='s88-hd-tool-btn'
														title='Chèn icon cảm xúc'
														onClick={() =>
															setEmojiOpen((v) =>
																v === 'reply' ? 'none' : 'reply',
															)
														}>
														<Icon icon='Mood' size='sm' />
													</button>
													<input
														type='text'
														className='s88-hd-input'
														placeholder='Nhập phản hồi hoặc đính kèm file (<=5MB)...'
														value={replyText}
														onChange={(e) =>
															setReplyText(e.target.value)
														}
														disabled={replying}
													/>
													<button
														type='submit'
														className='s88-hd-send-btn'
														disabled={
															replying ||
															uploading ||
															(!replyText.trim() &&
																pendingReplyAtts.length === 0)
														}
														aria-label='Gửi phản hồi'>
														{replying || uploading ? (
															<Spinner isSmall inButton isGrow />
														) : (
															<Icon icon='ArrowUpward' size='sm' />
														)}
													</button>
												</form>
											) : (
												<div className='s88-hd-closed-note'>
													Phiếu đã đóng. Bấm Mở lại nếu bạn cần trao đổi
													thêm.
												</div>
											)}
										</div>
									</footer>
								</>
							)}
						</section>
					</div>

					{/* RIGHT COMPACT HELPER: Pure Q&A S88 AI Assistant */}
					<div className='col-lg-5 d-flex'>
						<aside className='s88-sup-ai-card'>
							<header className='s88-sup-head'>
								<div className='d-flex align-items-center gap-2 min-w-0'>
									<S88AiAvatar size='sm' online />
									<div className='min-w-0 lh-sm'>
										<div className='s88-hd-main-title text-truncate'>
											Trợ lý AI S88
										</div>
										<div className='s88-hd-main-sub'>Hỏi đáp nhanh</div>
									</div>
								</div>
								{aiMessages.length > 0 && (
									<button
										type='button'
										className='s88-hd-icon-btn is-sm'
										title='Làm mới hội thoại'
										onClick={handleResetAiChat}>
										<Icon icon='Refresh' size='sm' />
									</button>
								)}
							</header>

							<div className='s88-sup-ai-body'>
								{aiMessages.length === 0 ? (
									<div className='s88-sup-ai-welcome'>
										<S88AiAvatar size='md' online />
										<div className='fw-bold mt-2 mb-1'>
											Hỏi đáp nhanh cùng S88 AI
										</div>
										<div className='small text-muted'>
											Tra cứu đơn #ID, tư vấn dịch vụ, bảo hành &amp; kênh
											CSKH.
										</div>
										<div className='s88-sup-ai-prompts'>
											{STARTER_PROMPTS.map((q) => (
												<button
													key={q}
													type='button'
													className='s88-sup-ai-prompt'
													onClick={() => sendToAi(q)}>
													<span>{q}</span>
													<Icon
														icon='ArrowForward'
														size='sm'
														className='opacity-50 flex-shrink-0'
													/>
												</button>
											))}
										</div>
									</div>
								) : (
									<div className='s88-hd-thread'>
										{aiMessages.map((m) => {
											const isUser = m.role === 'user';
											const isLatestAssistant =
												!isUser && m.id === latestAiMsgId;
											return (
												<div
													key={m.id}
													className={classNames('s88-hd-msg-group', {
														'is-user': isUser,
													})}>
													<div
														className={classNames(
															's88-hd-msg-row',
															isUser ? 'is-user' : 'is-ai',
														)}>
														{!isUser && <S88AiAvatar size='sm' />}
														<div
															className={classNames(
																's88-hd-bubble',
																isUser ? 'is-user' : 'is-ai',
															)}>
															<div className='s88-hd-bubble-text'>
																{renderFormattedText(m.text)}
															</div>
															<div className='s88-hd-bubble-time s88-num'>
																{m.time}
															</div>
														</div>
													</div>

													{!isUser &&
														m.contactChannels &&
														m.contactChannels.length > 0 && (
															<div className='s88-sup-contact-list'>
																{m.contactChannels.map((ch) => (
																	<a
																		key={`${m.id}-${ch.type}`}
																		href={ch.href}
																		target={
																			ch.type === 'hotline'
																				? undefined
																				: '_blank'
																		}
																		rel={
																			ch.type === 'hotline'
																				? undefined
																				: 'noreferrer'
																		}
																		className={classNames(
																			's88-sup-contact-btn',
																			`is-${ch.type}`,
																		)}>
																		<ContactBrandGlyph
																			type={ch.type}
																		/>
																		<span>{ch.label}</span>
																		{ch.type === 'hotline' &&
																			ch.value && (
																				<span className='s88-num opacity-75'>
																					{ch.value}
																				</span>
																			)}
																	</a>
																))}
															</div>
														)}

													{isLatestAssistant &&
														!aiLoading &&
														m.suggestions &&
														m.suggestions.length > 0 && (
															<div className='s88-hd-suggest-wrap'>
																{m.suggestions.map((q) => (
																	<button
																		key={q}
																		type='button'
																		className='s88-hd-suggest-chip'
																		onClick={() => sendToAi(q)}>
																		{q}
																	</button>
																))}
															</div>
														)}
												</div>
											);
										})}

										{aiLoading && (
											<div className='s88-hd-msg-row is-ai'>
												<S88AiAvatar size='sm' />
												<div className='s88-hd-typing'>
													<span className='s88-hd-typing-dot' />
													<span className='s88-hd-typing-dot' />
													<span className='s88-hd-typing-dot' />
												</div>
											</div>
										)}
										<div ref={chatEndRef} />
									</div>
								)}
							</div>

							<footer className='s88-sup-ai-foot'>
								<div className='position-relative'>
									{renderEmojiPopover('ai')}
									<form
										onSubmit={(e) => {
											e.preventDefault();
											sendToAi();
										}}
										className='s88-hd-input-wrap'>
										<button
											type='button'
											className='s88-hd-tool-btn'
											title='Chèn icon cảm xúc'
											onClick={() =>
												setEmojiOpen((v) => (v === 'ai' ? 'none' : 'ai'))
											}>
											<Icon icon='Mood' size='sm' />
										</button>
										<input
											type='text'
											className='s88-hd-input'
											placeholder='Hỏi về đơn #ID, dịch vụ, CSKH...'
											value={aiInput}
											onChange={(e) => setAiInput(e.target.value)}
											disabled={aiLoading}
										/>
										<button
											type='submit'
											className='s88-hd-send-btn'
											disabled={aiLoading || !aiInput.trim()}
											aria-label='Gửi câu hỏi'>
											<Icon icon='ArrowUpward' size='sm' />
										</button>
									</form>
								</div>
							</footer>
						</aside>
					</div>
				</div>

				{/* Image Lightbox Modal */}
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

export default TicketsPage;

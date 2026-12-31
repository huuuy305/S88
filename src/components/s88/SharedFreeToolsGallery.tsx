import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import Card, { CardBody } from '../bootstrap/Card';
import Button from '../bootstrap/Button';
import Icon from '../icon/Icon';
import Input from '../bootstrap/forms/Input';
import Spinner from '../bootstrap/Spinner';
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle } from '../bootstrap/Modal';
import showNotification from '../extras/showNotification';
import AuthContext from '../../contexts/authContext';
import { apiRequest, copyTextToClipboard, formatNumber, ISharedFreeTool } from '../../services/api';

const TOOL_CATEGORIES = [
	'Tài liệu & Kịch bản',
	'Tool & Extension',
	'Template & Sheet',
	'Script / Utility',
];

const TOOL_ICON_OPTIONS = [
	{ value: 'MenuBook', label: 'Bài viết / Cẩm nang' },
	{ value: 'Description', label: 'Tài liệu / Kịch bản' },
	{ value: 'Code', label: 'Script / Mã nguồn' },
	{ value: 'TableChart', label: 'Bảng tính / Sheet' },
	{ value: 'Extension', label: 'Extension / Tiện ích' },
	{ value: 'Brush', label: 'Thiết kế / Canva' },
	{ value: 'Bolt', label: 'Tự động hóa / Nhanh' },
	{ value: 'Download', label: 'Tệp tải về' },
];

interface ISharedToolForm {
	id?: number;
	title: string;
	category: string;
	version: string;
	platform: string;
	description: string;
	download_url: string;
	guide_note: string;
	badge: string;
	icon: string;
	is_featured: boolean;
	is_active: boolean;
	sort_order: number;
}

const EMPTY_FORM: ISharedToolForm = {
	title: '',
	category: 'Tài liệu & Kịch bản',
	version: 'v1.0',
	platform: 'MMO / MXH',
	description: '',
	download_url: '',
	guide_note: '',
	badge: 'Hướng dẫn',
	icon: 'MenuBook',
	is_featured: false,
	is_active: true,
	sort_order: 0,
};

const getCategoryTone = (cat: string): string => {
	const k = cat.toLowerCase();
	if (k.includes('extension') || k.includes('tool')) return 'is-crimson';
	if (k.includes('sheet') || k.includes('template')) return 'is-emerald';
	if (k.includes('script') || k.includes('utility')) return 'is-cyan';
	return 'is-amber';
};

const hasValidExternalUrl = (url?: string | null): boolean =>
	Boolean(url && /^https?:\/\//i.test(url.trim()));

const isDirectDownloadUrl = (url?: string | null): boolean =>
	Boolean(
		url &&
			/\.(zip|rar|7z|exe|msi|txt|csv|xlsx|xls|pdf|py|js|json)(\?|$)|drive\.google\.com|mediafire\.com|mega\.nz|dropbox\.com|github\.com\/.+\/releases/i.test(
				url.trim(),
			),
	);

/** Render inline **bold** and `code` fragments safely */
const renderInlineFormatted = (text: string) => {
	const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
	return parts.map((part, idx) => {
		if (part.startsWith('**') && part.endsWith('**')) {
			return (
				<strong key={idx} className='s88-blog-strong'>
					{part.slice(2, -2)}
				</strong>
			);
		}
		if (part.startsWith('`') && part.endsWith('`')) {
			return (
				<code key={idx} className='s88-blog-inline-code'>
					{part.slice(1, -1)}
				</code>
			);
		}
		return <React.Fragment key={idx}>{part}</React.Fragment>;
	});
};

/** Extract ### section headings for Blog Table of Contents */
function extractBlogHeadings(content: string): { id: string; text: string }[] {
	const raw = String(content || '').replace(/\r\n/g, '\n');
	const out: { id: string; text: string }[] = [];
	let inCode = false;
	raw.split('\n').forEach((line) => {
		const t = line.trim();
		if (t.startsWith('```')) {
			inCode = !inCode;
			return;
		}
		if (!inCode && /^#{1,3}\s+/.test(t)) {
			out.push({
				id: `s88-blog-sec-${out.length}`,
				text: t.replace(/^#{1,3}\s+/, '').trim(),
			});
		}
	});
	return out;
}

function estimateReadMinutes(content: string): number {
	const words = String(content || '')
		.trim()
		.split(/\s+/)
		.filter(Boolean).length;
	return Math.max(1, Math.ceil(words / 180));
}

/** Clean Markdown-like Blog Article Renderer (headings with anchor IDs, lists, callouts, copyable code blocks) */
const BlogArticleBody: React.FC<{
	content: string;
	fontScale: 'sm' | 'md' | 'lg';
	onCopyCode: (code: string) => void;
}> = ({ content, fontScale, onCopyCode }) => {
	const [copiedBlockIdx, setCopiedBlockIdx] = useState<number | null>(null);

	const blocks = useMemo(() => {
		const raw = String(content || '').replace(/\r\n/g, '\n').trim();
		if (!raw) return [];

		const result: (
			| { type: 'code'; lang: string; code: string }
			| { type: 'heading'; id: string; text: string }
			| { type: 'quote'; text: string }
			| { type: 'ul'; items: string[] }
			| { type: 'ol'; items: string[] }
			| { type: 'p'; text: string }
		)[] = [];

		let headingIdx = 0;
		const segments = raw.split(/(```[\s\S]*?```)/g);
		segments.forEach((seg) => {
			if (seg.startsWith('```') && seg.endsWith('```')) {
				const inner = seg.slice(3, -3);
				const firstNl = inner.indexOf('\n');
				const lang = firstNl >= 0 ? inner.slice(0, firstNl).trim() : '';
				const code = (firstNl >= 0 ? inner.slice(firstNl + 1) : inner).trim();
				if (code) result.push({ type: 'code', lang: lang || 'text', code });
				return;
			}

			const lines = seg.split('\n');
			let ulBuf: string[] = [];
			let olBuf: string[] = [];

			const flushLists = () => {
				if (ulBuf.length > 0) {
					result.push({ type: 'ul', items: ulBuf });
					ulBuf = [];
				}
				if (olBuf.length > 0) {
					result.push({ type: 'ol', items: olBuf });
					olBuf = [];
				}
			};

			lines.forEach((rawLine) => {
				const line = rawLine.trim();
				if (!line) {
					flushLists();
					return;
				}
				if (/^#{1,3}\s+/.test(line)) {
					flushLists();
					result.push({
						type: 'heading',
						id: `s88-blog-sec-${headingIdx}`,
						text: line.replace(/^#{1,3}\s+/, ''),
					});
					headingIdx += 1;
				} else if (line.startsWith('>')) {
					flushLists();
					result.push({ type: 'quote', text: line.replace(/^>\s*/, '') });
				} else if (/^[-*•]\s+/.test(line)) {
					if (olBuf.length > 0) flushLists();
					ulBuf.push(line.replace(/^[-*•]\s+/, ''));
				} else if (/^\d+[.)]\s+/.test(line)) {
					if (ulBuf.length > 0) flushLists();
					olBuf.push(line.replace(/^\d+[.)]\s+/, ''));
				} else {
					flushLists();
					result.push({ type: 'p', text: line });
				}
			});
			flushLists();
		});

		return result;
	}, [content]);

	if (blocks.length === 0) {
		return (
			<p className='s88-blog-p text-muted'>
				Bài viết đang được cập nhật nội dung chi tiết.
			</p>
		);
	}

	return (
		<div className={`s88-blog-article-body is-scale-${fontScale}`}>
			{blocks.map((blk, i) => {
				if (blk.type === 'heading') {
					return (
						<h4 key={i} id={blk.id} className='s88-blog-h3'>
							{blk.text}
						</h4>
					);
				}
				if (blk.type === 'quote') {
					return (
						<div key={i} className='s88-blog-callout'>
							<Icon icon='Lightbulb' size='sm' className='s88-blog-callout-ico' />
							<div>{renderInlineFormatted(blk.text)}</div>
						</div>
					);
				}
				if (blk.type === 'ul') {
					return (
						<ul key={i} className='s88-blog-list'>
							{blk.items.map((it, idx) => (
								<li key={idx}>{renderInlineFormatted(it)}</li>
							))}
						</ul>
					);
				}
				if (blk.type === 'ol') {
					return (
						<ol key={i} className='s88-blog-olist'>
							{blk.items.map((it, idx) => (
								<li key={idx}>{renderInlineFormatted(it)}</li>
							))}
						</ol>
					);
				}
				if (blk.type === 'code') {
					const isCopied = copiedBlockIdx === i;
					return (
						<div key={i} className='s88-blog-code-wrap'>
							<div className='s88-blog-code-head'>
								<span className='s88-blog-code-lang'>{blk.lang}</span>
								<button
									type='button'
									className={classNames('s88-blog-copy-btn', {
										'is-copied': isCopied,
									})}
									onClick={() => {
										onCopyCode(blk.code);
										setCopiedBlockIdx(i);
										window.setTimeout(() => setCopiedBlockIdx(null), 1800);
									}}>
									<Icon icon={isCopied ? 'Check' : 'ContentCopy'} size='sm' />
									<span>{isCopied ? 'Đã sao chép' : 'Sao chép'}</span>
								</button>
							</div>
							<pre className='s88-blog-pre'>
								<code>{blk.code}</code>
							</pre>
						</div>
					);
				}
				return (
					<p key={i} className='s88-blog-p'>
						{renderInlineFormatted(blk.text)}
					</p>
				);
			})}
		</div>
	);
};

const SharedFreeToolsGallery: React.FC<{ onCountChange?: (count: number) => void }> = ({
	onCountChange,
}) => {
	const { isAdmin } = useContext(AuthContext);
	const [tools, setTools] = useState<ISharedFreeTool[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [selectedCat, setSelectedCat] = useState<string>('all');
	const [search, setSearch] = useState<string>('');

	// Full In-Page Blog Reader state + Font Scale & Bookmarks
	const [activePost, setActivePost] = useState<ISharedFreeTool | null>(null);
	const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>('md');
	const [savedIds, setSavedIds] = useState<number[]>(() => {
		try {
			const raw = localStorage.getItem('s88_blog_bookmarks');
			const arr = raw ? JSON.parse(raw) : [];
			return Array.isArray(arr) ? arr : [];
		} catch {
			return [];
		}
	});

	const toggleBookmark = (id: number) => {
		setSavedIds((prev) => {
			const exists = prev.includes(id);
			const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
			try {
				localStorage.setItem('s88_blog_bookmarks', JSON.stringify(next));
			} catch {
				// ignore
			}
			showNotification(
				exists ? 'Đã bỏ lưu bài viết' : 'Đã lưu bài viết',
				exists ? 'Bạn có thể lưu lại bất cứ lúc nào.' : 'Bài viết đã được đánh dấu để đọc lại nhanh.',
				exists ? 'info' : 'success',
			);
			return next;
		});
	};

	// Admin Add/Edit Modal
	const [editModalOpen, setEditModalOpen] = useState<boolean>(false);
	const [form, setForm] = useState<ISharedToolForm>(EMPTY_FORM);
	const [saving, setSaving] = useState<boolean>(false);

	const loadTools = useCallback(async () => {
		setLoading(true);
		try {
			const res = await apiRequest<{ tools: ISharedFreeTool[] }>(
				`/api/growth/shared-tools${isAdmin ? '?include_inactive=1' : ''}`,
			);
			const list = res.tools || [];
			setTools(list);
			setActivePost((prev) => (prev ? list.find((x) => x.id === prev.id) || null : null));
			if (onCountChange) {
				onCountChange(list.filter((t) => Boolean(t.is_active)).length);
			}
		} catch (err: any) {
			showNotification('Không tải được kho chia sẻ', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [isAdmin, onCountChange]);

	useEffect(() => {
		loadTools();
	}, [loadTools]);

	const categories = useMemo(() => {
		const map = new Map<string, number>();
		tools.forEach((t) => {
			map.set(t.category, (map.get(t.category) || 0) + 1);
		});
		return Array.from(map.entries()).map(([cat, count]) => ({ cat, count }));
	}, [tools]);

	const filtered = useMemo(() => {
		const q = search.trim().toLowerCase();
		return tools
			.filter((t) => {
				if (selectedCat !== 'all' && t.category !== selectedCat) return false;
				if (
					q &&
					!t.title.toLowerCase().includes(q) &&
					!t.description.toLowerCase().includes(q) &&
					!t.platform.toLowerCase().includes(q) &&
					!t.category.toLowerCase().includes(q)
				) {
					return false;
				}
				return true;
			})
			.sort(
				(a, b) =>
					Number(b.downloads_count || 0) - Number(a.downloads_count || 0) ||
					Number(a.sort_order || 0) - Number(b.sort_order || 0) ||
					b.id - a.id,
			);
	}, [tools, selectedCat, search]);

	const bumpCounter = async (toolId: number) => {
		try {
			const res = await apiRequest<{ tool: ISharedFreeTool }>(
				`/api/growth/shared-tools/${toolId}/download`,
				{ method: 'POST' },
			);
			if (res.tool) {
				setTools((prev) => prev.map((x) => (x.id === toolId ? res.tool : x)));
				setActivePost((prev) => (prev && prev.id === toolId ? res.tool : prev));
			}
		} catch {
			// non-blocking
		}
	};

	const openBlogPost = (tool: ISharedFreeTool) => {
		setActivePost(tool);
		bumpCounter(tool.id);
		window.scrollTo({ top: 0, behavior: 'smooth' });
	};

	const handleExternalOpen = async (tool: ISharedFreeTool, e?: React.MouseEvent) => {
		if (e) e.stopPropagation();
		if (!hasValidExternalUrl(tool.download_url)) {
			openBlogPost(tool);
			return;
		}
		bumpCounter(tool.id);
		window.open(tool.download_url, '_blank', 'noopener,noreferrer');
	};

	const handleCopyCode = async (code: string) => {
		await copyTextToClipboard(code);
		showNotification('Đã sao chép', 'Nội dung đã sẵn sàng để dán.', 'success');
	};

	const openCreate = () => {
		setForm(EMPTY_FORM);
		setEditModalOpen(true);
	};

	const openEdit = (tool: ISharedFreeTool, e?: React.MouseEvent) => {
		if (e) e.stopPropagation();
		setForm({
			id: tool.id,
			title: tool.title,
			category: tool.category,
			version: tool.version || 'v1.0',
			platform: tool.platform || 'MMO / MXH',
			description: tool.description || '',
			download_url: tool.download_url || '',
			guide_note: tool.guide_note || '',
			badge: tool.badge || 'Hướng dẫn',
			icon: tool.icon || 'MenuBook',
			is_featured: Boolean(tool.is_featured),
			is_active: Boolean(tool.is_active),
			sort_order: Number(tool.sort_order || 0),
		});
		setEditModalOpen(true);
	};

	const handleSaveTool = async (e: React.FormEvent) => {
		e.preventDefault();
		setSaving(true);
		try {
			if (form.id) {
				await apiRequest(`/api/growth/shared-tools/${form.id}`, {
					method: 'PUT',
					body: form,
				});
				showNotification('Đã cập nhật bài chia sẻ', form.title, 'success');
			} else {
				await apiRequest('/api/growth/shared-tools', {
					method: 'POST',
					body: form,
				});
				showNotification('Đã đăng bài chia sẻ mới', form.title, 'success');
			}
			setEditModalOpen(false);
			await loadTools();
		} catch (err: any) {
			showNotification('Lưu thất bại', err.message, 'danger');
		} finally {
			setSaving(false);
		}
	};

	const handleDeleteTool = async (tool: ISharedFreeTool, e?: React.MouseEvent) => {
		if (e) e.stopPropagation();
		if (!window.confirm(`Xóa "${tool.title}" khỏi Blog & Kho Chia Sẻ?`)) return;
		try {
			await apiRequest(`/api/growth/shared-tools/${tool.id}`, { method: 'DELETE' });
			showNotification('Đã xóa bài viết', tool.title, 'info');
			if (activePost?.id === tool.id) setActivePost(null);
			await loadTools();
		} catch (err: any) {
			showNotification('Xóa thất bại', err.message, 'danger');
		}
	};

	// ==================== FULL 2-COLUMN EDITORIAL BLOG ARTICLE READER ====================
	if (activePost) {
		const tone = getCategoryTone(activePost.category);
		const hasLink = hasValidExternalUrl(activePost.download_url);
		const isFileDownload = isDirectDownloadUrl(activePost.download_url);
		const fullBody = activePost.guide_note || activePost.description;
		const headings = extractBlogHeadings(fullBody);
		const readMins = estimateReadMinutes(fullBody);
		const isSaved = savedIds.includes(activePost.id);
		const related = [...tools]
			.filter((t) => t.id !== activePost.id && t.is_active)
			.sort(
				(a, b) =>
					Number(b.downloads_count || 0) - Number(a.downloads_count || 0) ||
					b.id - a.id,
			)
			.slice(0, 4);

		return (
			<div className='s88-blog-reader-wrap'>
				{/* Top Navigation & Reading Controls */}
				<div className='s88-blog-reader-topbar'>
					<div className='d-flex align-items-center gap-2 flex-wrap'>
						<button
							type='button'
							className='s88-blog-back-btn'
							onClick={() => setActivePost(null)}>
							<Icon icon='ArrowBack' size='sm' />
							<span>Quay lại Kho Chia Sẻ</span>
						</button>
						<span className='small text-muted d-none d-sm-inline'>
							/ {activePost.category}
						</span>
					</div>

					<div className='d-flex align-items-center gap-2 flex-wrap'>
						{/* Reading Font Size Switcher */}
						<div className='s88-blog-font-switch' role='group' aria-label='Cỡ chữ đọc bài'>
							{(
								[
									{ k: 'sm', lbl: 'A-' },
									{ k: 'md', lbl: 'A' },
									{ k: 'lg', lbl: 'A+' },
								] as const
							).map((sz) => (
								<button
									key={sz.k}
									type='button'
									className={classNames('s88-blog-font-btn', {
										'is-active': fontScale === sz.k,
									})}
									onClick={() => setFontScale(sz.k)}>
									{sz.lbl}
								</button>
							))}
						</div>

						<button
							type='button'
							className={classNames('s88-blog-icon-pill', { 'is-saved': isSaved })}
							onClick={() => toggleBookmark(activePost.id)}>
							<Icon icon={isSaved ? 'Bookmark' : 'BookmarkBorder'} size='sm' />
							<span>{isSaved ? 'Đã lưu' : 'Lưu bài'}</span>
						</button>

						{isAdmin && (
							<Button
								size='sm'
								color='light'
								icon='Edit'
								className='border rounded-pill px-3'
								onClick={() => openEdit(activePost)}>
								Sửa bài
							</Button>
						)}
					</div>
				</div>

				{/* 2-Column Magazine Reader: Article (8 cols) + Sticky TOC & Actions Sidebar (4 cols) */}
				<div className='row g-4 align-items-start'>
					<div className='col-lg-8'>
						<article className='s88-blog-paper'>
							<header className={`s88-blog-hero-band ${tone}`}>
								<div className='d-flex flex-wrap align-items-center gap-2 mb-3'>
									<span className={`s88-shared-tool-ico is-sm ${tone}`}>
										<Icon icon={(activePost.icon || 'MenuBook') as any} />
									</span>
									<span className='s88-shared-cat'>{activePost.category}</span>
									{activePost.version && (
										<span className='s88-shared-ver s88-num'>
											{activePost.version}
										</span>
									)}
									{activePost.badge && (
										<span className='s88-shared-badge'>{activePost.badge}</span>
									)}
								</div>

								<h2 className='s88-blog-title'>{activePost.title}</h2>
								{activePost.description && (
									<p className='s88-blog-excerpt'>{activePost.description}</p>
								)}

								<div className='s88-blog-meta-bar'>
									<span className='s88-blog-meta-chip'>
										<Icon icon='VerifiedUser' size='sm' />
										<span>Biên soạn bởi Đội ngũ S88</span>
									</span>
									<span className='s88-blog-meta-chip s88-num'>
										<Icon icon='Schedule' size='sm' />
										<span>~{readMins} phút đọc</span>
									</span>
									{activePost.platform && (
										<span className='s88-blog-meta-chip'>
											<Icon icon='Devices' size='sm' />
											<span>{activePost.platform}</span>
										</span>
									)}
									<span className='s88-blog-meta-chip s88-num'>
										<Icon icon='Visibility' size='sm' />
										<span>{formatNumber(activePost.downloads_count)} lượt đọc</span>
									</span>
								</div>

								{hasLink && (
									<div className='s88-blog-attach-bar'>
										<div className='d-flex align-items-center gap-2 min-w-0'>
											<Icon
												icon={isFileDownload ? 'FolderZip' : 'Link'}
												color='primary'
											/>
											<div className='min-w-0'>
												<div className='fw-bold small'>
													{isFileDownload
														? 'Tài nguyên / Tệp cài đặt đính kèm'
														: 'Liên kết công cụ / tài liệu gốc'}
												</div>
												<div
													className='text-muted text-truncate'
													style={{ fontSize: '0.75rem' }}>
													{activePost.download_url}
												</div>
											</div>
										</div>
										<Button
											size='sm'
											color='primary'
											icon={isFileDownload ? 'Download' : 'OpenInNew'}
											className='rounded-pill px-3 fw-semibold flex-shrink-0'
											onClick={() => handleExternalOpen(activePost)}>
											{isFileDownload ? 'Tải về ngay' : 'Mở liên kết'}
										</Button>
									</div>
								)}
							</header>

							<div className='s88-blog-paper-inner'>
								<BlogArticleBody
									content={fullBody}
									fontScale={fontScale}
									onCopyCode={handleCopyCode}
								/>

								<footer className='s88-blog-footer'>
									<button
										type='button'
										className='s88-blog-back-btn'
										onClick={() => setActivePost(null)}>
										<Icon icon='ArrowBack' size='sm' />
										<span>Xem tất cả bài viết</span>
									</button>
									<div className='d-flex flex-wrap align-items-center gap-2'>
										<Button
											size='sm'
											color='light'
											icon='ContentCopy'
											className='border rounded-pill px-3'
											onClick={() =>
												handleCopyCode(
													`${activePost.title}\n\n${fullBody}`,
												)
											}>
											Sao chép toàn bộ bài
										</Button>
										{hasLink && (
											<Button
												size='sm'
												color='primary'
												icon={isFileDownload ? 'Download' : 'OpenInNew'}
												className='rounded-pill px-3 fw-semibold'
												onClick={() => handleExternalOpen(activePost)}>
												{isFileDownload ? 'Tải tệp về' : 'Mở tài nguyên'}
											</Button>
										)}
									</div>
								</footer>
							</div>
						</article>
					</div>

					{/* Sticky Right Blog Sidebar: Auto TOC + Quick Actions + Related Reads */}
					<aside className='col-lg-4'>
						<div className='s88-blog-sidebar'>
							{headings.length > 0 && (
								<div className='s88-blog-side-card'>
									<div className='s88-blog-side-title'>
										<Icon icon='FormatListBulleted' size='sm' />
										<span>Mục lục bài viết</span>
									</div>
									<nav className='s88-blog-toc-list' aria-label='Mục lục bài viết'>
										{headings.map((h, idx) => (
											<button
												key={h.id}
												type='button'
												className='s88-blog-toc-item'
												onClick={() => {
													const el = document.getElementById(h.id);
													if (el) {
														el.scrollIntoView({
															behavior: 'smooth',
															block: 'start',
														});
													}
												}}>
												<span className='s88-blog-toc-idx s88-num'>
													{String(idx + 1).padStart(2, '0')}
												</span>
												<span className='text-start'>{h.text}</span>
											</button>
										))}
									</nav>
								</div>
							)}

							{related.length > 0 && (
								<div className='s88-blog-side-card'>
									<div className='s88-blog-side-title'>
										<Icon icon='AutoStories' size='sm' />
										<span>Bài chia sẻ liên quan</span>
									</div>
									<div className='d-flex flex-column gap-2'>
										{related.map((item) => (
											<button
												key={item.id}
												type='button'
												className='s88-blog-related-row'
												onClick={() => openBlogPost(item)}>
												<span className='s88-blog-related-cat'>
													{item.category}
												</span>
												<span className='s88-blog-related-title'>
													{item.title}
												</span>
											</button>
										))}
									</div>
								</div>
							)}
						</div>
					</aside>
				</div>
			</div>
		);
	}

	// ==================== EDITORIAL BLOG & TOOL GALLERY VIEW ====================
	return (
		<div>
			{/* Refined Unified Filter & Admin Action Toolbar */}
			<div className='s88-shared-toolbar mb-4'>
				<div className='s88-shared-cats s88-scroll-x'>
					<button
						type='button'
						className={classNames('s88-shared-cat-pill', {
							'is-active': selectedCat === 'all',
						})}
						onClick={() => setSelectedCat('all')}>
						<span>Tất cả</span>
						<span className='s88-shared-cat-cnt s88-num'>{tools.length}</span>
					</button>
					{categories.map((c) => (
						<button
							key={c.cat}
							type='button'
							className={classNames('s88-shared-cat-pill', {
								'is-active': selectedCat === c.cat,
							})}
							onClick={() => setSelectedCat(c.cat)}>
							<span>{c.cat}</span>
							<span className='s88-shared-cat-cnt s88-num'>{c.count}</span>
						</button>
					))}
				</div>
				<div className='s88-shared-search-wrap'>
					<div className='s88-shared-search-box'>
						<Icon icon='Search' size='sm' className='s88-shared-search-ico' />
						<Input
							className='s88-shared-search-input'
							placeholder='Tìm bài hướng dẫn, kịch bản, script, tool...'
							value={search}
							onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
								setSearch(e.target.value)
							}
						/>
					</div>
					{isAdmin && (
						<Button
							color='primary'
							icon='Add'
							size='sm'
							className='flex-shrink-0 rounded-pill px-3 fw-semibold'
							onClick={openCreate}>
							Đăng bài / Tool
						</Button>
					)}
				</div>
			</div>

			{loading ? (
				<div className='text-center py-5'>
					<Spinner color='primary' />
				</div>
			) : filtered.length === 0 ? (
				<Card className='border-0 shadow-sm'>
					<CardBody className='text-center py-5 text-muted'>
						Chưa có bài viết hoặc công cụ nào khớp từ khóa tìm kiếm.
					</CardBody>
				</Card>
			) : (
				<div className='row g-4'>
					{filtered.map((tool) => {
						const tone = getCategoryTone(tool.category);
						const inactive = !tool.is_active;
						const hasLink = hasValidExternalUrl(tool.download_url);
						const isFile = isDirectDownloadUrl(tool.download_url);
						return (
							<div className='col-md-6 col-xl-4' key={tool.id}>
								<div
									role='button'
									tabIndex={0}
									onClick={() => openBlogPost(tool)}
									onKeyDown={(e) => {
										if (e.key === 'Enter' || e.key === ' ') {
											e.preventDefault();
											openBlogPost(tool);
										}
									}}
									className={classNames('s88-shared-tool-card is-blog h-100', {
										'opacity-50': inactive,
									})}>
									<div className='d-flex align-items-start justify-content-between gap-2 mb-3'>
										<div className='d-flex align-items-center gap-3 min-w-0'>
											<span className={`s88-shared-tool-ico ${tone}`}>
												<Icon icon={(tool.icon || 'MenuBook') as any} />
											</span>
											<div className='min-w-0'>
												<div className='d-flex align-items-center gap-1 flex-wrap'>
													<span className='s88-shared-cat'>
														{tool.category}
													</span>
													{tool.version && (
														<span className='s88-shared-ver s88-num'>
															{tool.version}
														</span>
													)}
												</div>
												<div
													className='text-muted mt-1 text-truncate'
													style={{ fontSize: '0.73rem' }}>
													{tool.platform}
												</div>
											</div>
										</div>
										<div className='d-flex align-items-center gap-1 flex-shrink-0'>
											<span
												className={classNames(
													's88-shared-type-pill',
													hasLink ? 'is-download' : 'is-article',
												)}>
												{hasLink
													? isFile
														? 'Có file tải'
														: 'Link & HD'
													: 'Bài đọc'}
											</span>
											{inactive && (
												<span className='badge bg-secondary'>Đã ẩn</span>
											)}
										</div>
									</div>

									<h6 className='fw-bold mb-2 s88-shared-title'>{tool.title}</h6>
									<p className='small text-muted mb-3 s88-line-clamp-3'>
										{tool.description}
									</p>

									<div className='s88-shared-foot mt-auto'>
										<div className='d-flex align-items-center justify-content-between gap-2 mb-2'>
											<span className='small text-muted d-inline-flex align-items-center gap-1 s88-num'>
												<Icon
													icon={hasLink ? 'Download' : 'Visibility'}
													size='sm'
												/>
												<span>
													{formatNumber(tool.downloads_count)}{' '}
													{hasLink ? 'lượt mở' : 'lượt đọc'}
												</span>
											</span>
											{tool.badge && (
												<span className='s88-shared-badge'>{tool.badge}</span>
											)}
										</div>
										<div className='d-flex align-items-center gap-2'>
											<Button
												color='primary'
												icon='MenuBook'
												size='sm'
												className='rounded-pill flex-grow-1 fw-semibold'
												onClick={(e: React.MouseEvent) => {
													e.stopPropagation();
													openBlogPost(tool);
												}}>
												Đọc hướng dẫn
											</Button>
											{hasLink && (
												<Button
													size='sm'
													color='light'
													icon={isFile ? 'Download' : 'OpenInNew'}
													className='border rounded-pill px-3 fw-semibold flex-shrink-0'
													title={isFile ? 'Tải tệp ngay' : 'Mở liên kết'}
													onClick={(e: React.MouseEvent) =>
														handleExternalOpen(tool, e)
													}>
													{isFile ? 'Tải' : 'Mở'}
												</Button>
											)}
											{isAdmin && (
												<>
													<Button
														size='sm'
														color='light'
														icon='Edit'
														className='border'
														title='Sửa'
														onClick={(e: React.MouseEvent) =>
															openEdit(tool, e)
														}
													/>
													<Button
														size='sm'
														color='danger'
														isLight
														icon='Delete'
														title='Xóa'
														onClick={(e: React.MouseEvent) =>
															handleDeleteTool(tool, e)
														}
													/>
												</>
											)}
										</div>
									</div>
								</div>
							</div>
						);
					})}
				</div>
			)}

			{/* Admin Add / Edit Blog Post or Shared Tool Modal */}
			{isAdmin && (
				<Modal
					isOpen={editModalOpen}
					setIsOpen={setEditModalOpen}
					size='lg'
					isCentered
					titleId='admin-shared-tool-modal'>
					<ModalHeader setIsOpen={setEditModalOpen}>
						<ModalTitle id='admin-shared-tool-modal'>
							{form.id
								? 'Chỉnh sửa Bài chia sẻ / Tool MMO'
								: 'Đăng Bài hướng dẫn / Tool MMO miễn phí'}
						</ModalTitle>
					</ModalHeader>
					<form onSubmit={handleSaveTool}>
						<ModalBody>
							<div className='row g-3'>
								<div className='col-md-8'>
									<label htmlFor='st-title' className='form-label small fw-bold'>
										Tiêu đề bài viết / tên công cụ
									</label>
									<Input
										id='st-title'
										value={form.title}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setForm({ ...form, title: e.target.value })
										}
										placeholder='VD: Hướng dẫn Đăng nhập VIA bằng Cookie & 2FA an toàn'
										required
									/>
								</div>
								<div className='col-md-4'>
									<label htmlFor='st-ver' className='form-label small fw-bold'>
										Phiên bản / Năm
									</label>
									<Input
										id='st-ver'
										value={form.version}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setForm({ ...form, version: e.target.value })
										}
										placeholder='v2027'
									/>
								</div>
								<div className='col-md-4'>
									<label htmlFor='st-cat' className='form-label small fw-bold'>
										Chuyên mục
									</label>
									<select
										id='st-cat'
										className='form-select'
										value={form.category}
										onChange={(e) =>
											setForm({ ...form, category: e.target.value })
										}>
										{TOOL_CATEGORIES.map((c) => (
											<option key={c} value={c}>
												{c}
											</option>
										))}
									</select>
								</div>
								<div className='col-md-4'>
									<label htmlFor='st-plat' className='form-label small fw-bold'>
										Áp dụng cho
									</label>
									<Input
										id='st-plat'
										value={form.platform}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setForm({ ...form, platform: e.target.value })
										}
										placeholder='TikTok / Facebook / Chrome'
									/>
								</div>
								<div className='col-md-4'>
									<label htmlFor='st-icon' className='form-label small fw-bold'>
										Biểu tượng
									</label>
									<select
										id='st-icon'
										className='form-select'
										value={form.icon}
										onChange={(e) => setForm({ ...form, icon: e.target.value })}>
										{TOOL_ICON_OPTIONS.map((o) => (
											<option key={o.value} value={o.value}>
												{o.label}
											</option>
										))}
									</select>
								</div>
								<div className='col-md-8'>
									<label htmlFor='st-url' className='form-label small fw-bold'>
										Link tải file / mở ngoài{' '}
										<span className='text-muted fw-normal'>
											(Tùy chọn — bỏ trống nếu là bài hướng dẫn dạng Blog)
										</span>
									</label>
									<Input
										id='st-url'
										type='url'
										value={form.download_url}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setForm({ ...form, download_url: e.target.value })
										}
										placeholder='Để trống nếu chỉ đọc bài, hoặc dán https://drive.google.com/...'
									/>
								</div>
								<div className='col-md-4'>
									<label htmlFor='st-badge' className='form-label small fw-bold'>
										Nhãn nổi bật
									</label>
									<Input
										id='st-badge'
										value={form.badge}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setForm({ ...form, badge: e.target.value })
										}
										placeholder='Thực chiến / Miễn phí / Mới'
									/>
								</div>
								<div className='col-12'>
									<label htmlFor='st-desc' className='form-label small fw-bold'>
										Tóm tắt ngắn (hiển thị ngoài thẻ)
									</label>
									<textarea
										id='st-desc'
										className='form-control'
										rows={2}
										value={form.description}
										onChange={(e) =>
											setForm({ ...form, description: e.target.value })
										}
										placeholder='Tóm tắt 1-2 câu nội dung chính của bài chia sẻ...'
									/>
								</div>
								<div className='col-12'>
									<label htmlFor='st-guide' className='form-label small fw-bold'>
										Nội dung bài hướng dẫn (hỗ trợ ### Tiêu đề, - Gạch dòng, &gt; Mẹo nhỏ, ```code```)
									</label>
									<textarea
										id='st-guide'
										className='form-control font-monospace'
										rows={8}
										value={form.guide_note}
										onChange={(e) =>
											setForm({ ...form, guide_note: e.target.value })
										}
										placeholder={'### 1. Hướng dẫn chi tiết\n- Bước 1: ...\n> Mẹo: ...'}
									/>
								</div>
								<div className='col-12 d-flex flex-wrap gap-4'>
									<label className='form-check d-inline-flex align-items-center gap-2 mb-0'>
										<input
											type='checkbox'
											className='form-check-input'
											checked={form.is_featured}
											onChange={(e) =>
												setForm({ ...form, is_featured: e.target.checked })
											}
										/>
										<span className='small fw-semibold'>Ghim nổi bật đầu trang</span>
									</label>
									<label className='form-check d-inline-flex align-items-center gap-2 mb-0'>
										<input
											type='checkbox'
											className='form-check-input'
											checked={form.is_active}
											onChange={(e) =>
												setForm({ ...form, is_active: e.target.checked })
											}
										/>
										<span className='small fw-semibold'>Hiển thị công khai</span>
									</label>
								</div>
							</div>
						</ModalBody>
						<ModalFooter>
							<Button
								type='button'
								color='light'
								onClick={() => setEditModalOpen(false)}>
								Hủy
							</Button>
							<Button type='submit' color='primary' icon='Save' isDisable={saving}>
								{saving ? 'Đang lưu...' : form.id ? 'Lưu thay đổi' : 'Đăng bài chia sẻ'}
							</Button>
						</ModalFooter>
					</form>
				</Modal>
			)}
		</div>
	);
};

export default SharedFreeToolsGallery;

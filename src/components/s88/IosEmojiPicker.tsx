import React, { useEffect, useMemo, useRef, useState } from 'react';
import classNames from 'classnames';

interface IIosEmojiPickerProps {
	isOpen: boolean;
	onSelect: (emoji: string) => void;
	onClose: () => void;
	align?: 'left' | 'right';
}

interface IEmojiCategory {
	id: string;
	label: string;
	glyph: string;
	emojis: string[];
}

const RECENT_STORAGE_KEY = 's88_recent_emojis';

const DEFAULT_RECENTS = ['👍', '❤️', '😂', '🙏', '🔥', '✅', '💰', '😊'];

const EMOJI_KEYWORDS: Record<string, string> = {
	'😀': 'cuoi vui smile happy',
	'😂': 'cuoi ra nuoc mat lol haha',
	'🤣': 'cuoi lan lol haha',
	'😊': 'vui mim cuoi happy warm',
	'😍': 'yeu me heart eyes love',
	'🥰': 'yeu thuong love',
	'😘': 'hon kiss love',
	'😎': 'ngau cool kinh ram',
	'🤩': 'sao me man star',
	'🥳': 'chuc mung party tiec',
	'😢': 'buon khoc cry sad',
	'😭': 'khoc to cry sad',
	'😡': 'gian tuc angry',
	'🤔': 'nghi suy nghi think',
	'🙏': 'cam on please thanks chuc',
	'👍': 'like ok tot thumbs up',
	'👎': 'dislike khong thich',
	'👌': 'ok chuan',
	'🤝': 'hop tac bat tay deal',
	'👏': 'vo tay clap',
	'❤️': 'tim yeu love heart do',
	'🔥': 'lua hot chay fire',
	'⚡': 'set nhanh dien bolt fast',
	'💎': 'kim cuong vip diamond',
	'💰': 'tien money bag vi',
	'💵': 'tien dollar usd cash',
	'💸': 'tien bay spend pay',
	'💳': 'the card bank atm',
	'📈': 'tang len chart growth',
	'📉': 'giam xuong chart down',
	'✅': 'tich xanh xong done check ok',
	'❌': 'sai loi huy close',
	'⚠️': 'canh bao warning chu y',
	'❓': 'hoi question',
	'🎉': 'chuc mung party phaohoa',
	'🎁': 'qua gift hop qua',
	'👑': 'vuong mien vip king crown',
	'⭐': 'sao star danh gia',
	'✨': 'lap lanh sparkle ai',
	'🚀': 'ten lua rocket tang nhanh',
	'📱': 'dien thoai phone iphone',
	'💻': 'laptop may tinh pc',
	'📸': 'chup anh camera',
	'📎': 'dinh kem file attach',
	'🔒': 'khoa bao mat lock',
	'🛡': 'bao ve shield an toan',
	'⏳': 'cho doi loading time',
	'📞': 'goi hotline call phone',
	'💬': 'chat tin nhan message',
};

const EMOJI_CATEGORIES: IEmojiCategory[] = [
	{
		id: 'smileys',
		label: 'Mặt cười & cảm xúc',
		glyph: '😀',
		emojis: [
			'😀', '😃', '😄', '😁', '😆', '🥹', '😅', '🤣',
			'😂', '🙂', '🙃', '🫠', '😉', '😊', '😇', '🥰',
			'😍', '🤩', '😘', '😗', '☺️', '😚', '😙', '🥲',
			'😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭',
			'🫢', '🫣', '🤫', '🤔', '🫡', '🤐', '🤨', '😐',
			'😑', '😶', '🫥', '😏', '😒', '🙄', '😬', '😌',
			'😔', '😪', '😴', '😷', '🤒', '🤕', '🤢', '🥵',
			'🥶', '😵', '🤯', '🤠', '🥳', '🥸', '😎', '🤓',
			'🧐', '😕', '🫤', '😟', '🙁', '😮', '😯', '😲',
			'😳', '🥺', '😦', '😨', '😰', '😥', '😢', '😭',
			'😱', '😖', '😣', '😞', '😓', '😩', '😫', '😤',
			'😡', '😠', '🤬', '😈', '💀', '🤡', '👻', '🤖',
		],
	},
	{
		id: 'gestures',
		label: 'Cử chỉ & bàn tay',
		glyph: '👍',
		emojis: [
			'👍', '👎', '👌', '🤌', '🤏', '✌️', '🤞', '🫰',
			'🤟', '🤘', '🤙', '👈', '👉', '👆', '👇', '☝️',
			'✋', '🤚', '🖐️', '🖖', '👋', '🫱', '🫲', '👏',
			'🙌', '🫶', '👐', '🤲', '🤝', '🙏', '✍️', '💪',
			'🦾', '💅', '👀', '👁️', '🧠', '👤', '👥', '🙋',
			'🙇', '💁', '🙆', '🙅', '🤷', '🤦', '🧑‍💻', '👑',
		],
	},
	{
		id: 'hearts',
		label: 'Trái tim & năng lượng',
		glyph: '❤️',
		emojis: [
			'❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍',
			'🤎', '🩷', '🩵', '🩶', '💔', '❤️‍🔥', '❣️', '💕',
			'💞', '💓', '💗', '💖', '💘', '💝', '💟', '💯',
			'🔥', '⚡', '✨', '🌟', '⭐', '💫', '🎉', '🎊',
			'🎈', '🎁', '🏆', '🥇', '🥈', '🥉', '🎖️', '🏅',
			'🌹', '🌸', '🍀', '☀️', '🌙', '🌈', '❄️', '💥',
		],
	},
	{
		id: 'work',
		label: 'Công việc & tài chính',
		glyph: '💰',
		emojis: [
			'💰', '💵', '💴', '💶', '💷', '💸', '💳', '🪙',
			'🏦', '💹', '📈', '📉', '📊', '💼', '📋', '📌',
			'📍', '📝', '📄', '📑', '📁', '📂', '🗂️', '📅',
			'📆', '⏰', '⏱️', '⏳', '⌛', '🔔', '🔕', '📣',
			'📢', '🧾', '🏷️', '🛒', '🛍️', '📦', '📬', '✉️',
		],
	},
	{
		id: 'tech',
		label: 'Đồ vật & công nghệ',
		glyph: '📱',
		emojis: [
			'📱', '📲', '💻', '🖥️', '⌨️', '🖱️', '🖨️', '💾',
			'💿', '🔋', '🔌', '💡', '🔦', '📷', '📸', '📹',
			'🎥', '🎧', '🎤', '📡', '🛰️', '🌐', '🔗', '📎',
			'🔒', '🔓', '🔑', '🗝️', '🛡️', '⚙️', '🔧', '🔨',
			'🧰', '🧲', '🚀', '✈️', '🚗', '🏍️', '🏠', '☕',
		],
	},
	{
		id: 'symbols',
		label: 'Ký hiệu & biểu tượng',
		glyph: '✅',
		emojis: [
			'✅', '☑️', '✔️', '❌', '❎', '➕', '➖', '❗',
			'❕', '❓', '❔', '‼️', '⁉️', '⚠️', '⛔', '🚫',
			'🔴', '🟠', '🟡', '🟢', '🔵', '🟣', '⚫', '⚪',
			'🔶', '🔷', '🔸', '🔹', '🔺', '🔻', '💎', '♾️',
			'🔄', '🔁', '▶️', '⏸️', '➡️', '⬅️', '⬆️', '⬇️',
			'↗️', '↙️', 'ℹ️', '🆕', '🆓', '🆙', '🇻🇳', '🇺🇸',
		],
	},
];

function readRecentEmojis(): string[] {
	try {
		const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
		if (!raw) return DEFAULT_RECENTS;
		const parsed = JSON.parse(raw);
		if (Array.isArray(parsed) && parsed.length > 0) {
			return parsed.filter((x) => typeof x === 'string').slice(0, 24);
		}
	} catch {
		// ignore storage errors
	}
	return DEFAULT_RECENTS;
}

const IosEmojiPicker: React.FC<IIosEmojiPickerProps> = ({
	isOpen,
	onSelect,
	onClose,
	align = 'left',
}) => {
	const rootRef = useRef<HTMLDivElement | null>(null);
	const [activeTab, setActiveTab] = useState<string>('smileys');
	const [query, setQuery] = useState<string>('');
	const [recents, setRecents] = useState<string[]>(() => readRecentEmojis());

	useEffect(() => {
		if (!isOpen) return undefined;
		const onDocMouseDown = (e: MouseEvent) => {
			const target = e.target as Node;
			if (rootRef.current && !rootRef.current.contains(target)) {
				onClose();
			}
		};
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') onClose();
		};
		document.addEventListener('mousedown', onDocMouseDown);
		document.addEventListener('keydown', onKeyDown);
		return () => {
			document.removeEventListener('mousedown', onDocMouseDown);
			document.removeEventListener('keydown', onKeyDown);
		};
	}, [isOpen, onClose]);

	const allEmojis = useMemo(() => {
		const seen = new Set<string>();
		const out: string[] = [];
		EMOJI_CATEGORIES.forEach((c) => {
			c.emojis.forEach((em) => {
				if (!seen.has(em)) {
					seen.add(em);
					out.push(em);
				}
			});
		});
		return out;
	}, []);

	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		if (!q) {
			if (activeTab === 'recent') return recents;
			return EMOJI_CATEGORIES.find((c) => c.id === activeTab)?.emojis || [];
		}
		return allEmojis.filter((em) => {
			const kw = EMOJI_KEYWORDS[em] || '';
			return em.includes(q) || kw.includes(q);
		});
	}, [query, activeTab, recents, allEmojis]);

	const activeLabel = query.trim()
		? `Kết quả "${query.trim()}"`
		: activeTab === 'recent'
		? 'Sử dụng gần đây'
		: EMOJI_CATEGORIES.find((c) => c.id === activeTab)?.label || '';

	const handlePick = (emoji: string) => {
		onSelect(emoji);
		setRecents((prev) => {
			const next = [emoji, ...prev.filter((x) => x !== emoji)].slice(0, 24);
			try {
				window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
			} catch {
				// ignore
			}
			return next;
		});
	};

	if (!isOpen) return null;

	return (
		<div
			ref={rootRef}
			className={classNames('s88-ios-emoji-picker', {
				'is-align-right': align === 'right',
			})}
			role='dialog'
			aria-label='Bảng chọn biểu tượng cảm xúc'>
			<div className='s88-ios-emoji-head'>
				<input
					type='text'
					className='s88-ios-emoji-search'
					placeholder='Tìm emoji: cười, tim, ok, tiền, lửa...'
					value={query}
					onChange={(e) => setQuery(e.target.value)}
				/>
			</div>

			<div className='s88-ios-emoji-body'>
				<div className='s88-ios-emoji-sec-lbl'>{activeLabel}</div>
				{filtered.length === 0 ? (
					<div className='s88-ios-emoji-empty'>
						Không tìm thấy biểu tượng phù hợp.
					</div>
				) : (
					<div className='s88-ios-emoji-grid'>
						{filtered.map((em) => (
							<button
								key={`${activeTab}-${em}`}
								type='button'
								className='s88-ios-emoji-cell'
								onClick={() => handlePick(em)}
								title={EMOJI_KEYWORDS[em] || em}>
								{em}
							</button>
						))}
					</div>
				)}
			</div>

			<div className='s88-ios-emoji-tabs' role='tablist' aria-label='Nhóm emoji'>
				<button
					type='button'
					role='tab'
					aria-selected={activeTab === 'recent' && !query.trim()}
					title='Gần đây'
					className={classNames('s88-ios-emoji-tab', {
						'is-active': activeTab === 'recent' && !query.trim(),
					})}
					onClick={() => {
						setQuery('');
						setActiveTab('recent');
					}}>
					🕘
				</button>
				{EMOJI_CATEGORIES.map((cat) => {
					const isActive = activeTab === cat.id && !query.trim();
					return (
						<button
							key={cat.id}
							type='button'
							role='tab'
							aria-selected={isActive}
							title={cat.label}
							className={classNames('s88-ios-emoji-tab', { 'is-active': isActive })}
							onClick={() => {
								setQuery('');
								setActiveTab(cat.id);
							}}>
							{cat.glyph}
						</button>
					);
				})}
			</div>
		</div>
	);
};

export default IosEmojiPicker;

const { all, get, getAllSettings } = require('../db');
const { DEFAULT_CMS } = require('../config/cmsDefaults');

function normalizeVi(str) {
	return String(str || '')
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/đ/g, 'd')
		.replace(/[^a-z0-9#\s]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function fmtVnd(amount) {
	const num = Number(amount || 0);
	return `${Math.round(num).toLocaleString('vi-VN')}đ`;
}

function sanitizeCopy(text) {
	return String(text || '')
		.replace(/\s*[—–]\s*/g, ' - ')
		.replace(/\b24\/7\b/gi, '08:00 - 24:00 hằng ngày')
		.replace(/sub88\.vn/gi, 'S88 Social Media')
		.replace(/\b9999\b/g, '24K')
		.trim();
}

function buildContactChannels(settings = {}) {
	const channels = [];
	const rawZalo = String(settings.support_zalo || DEFAULT_CMS.support_zalo || '').trim();
	const rawTg = String(settings.support_telegram || DEFAULT_CMS.support_telegram || '').trim();
	const rawFb = String(settings.support_facebook || DEFAULT_CMS.support_facebook || '').trim();
	const rawHotline = String(settings.support_hotline || DEFAULT_CMS.support_hotline || '').trim();

	if (rawZalo) {
		const href = /^https?:\/\//i.test(rawZalo)
			? rawZalo
			: `https://zalo.me/${rawZalo.replace(/[^\d]/g, '')}`;
		channels.push({ type: 'zalo', label: 'Zalo CSKH', value: 'Nhắn ngay', href });
	}
	if (rawTg) {
		const href = /^https?:\/\//i.test(rawTg)
			? rawTg
			: `https://t.me/${rawTg.replace(/^@/, '')}`;
		channels.push({ type: 'telegram', label: 'Telegram', value: 'Hỗ trợ nhanh', href });
	}
	if (rawFb) {
		const href = /^https?:\/\//i.test(rawFb) ? rawFb : `https://facebook.com/${rawFb}`;
		channels.push({ type: 'facebook', label: 'Fanpage', value: 'Messenger', href });
	}
	if (rawHotline) {
		channels.push({
			type: 'hotline',
			label: 'Hotline',
			value: rawHotline,
			href: `tel:${rawHotline.replace(/\s+/g, '')}`,
		});
	}
	return channels;
}

function statusLabelVi(status) {
	const s = String(status || '').toLowerCase();
	if (s === 'completed') return 'Hoàn thành';
	if (s === 'in progress' || s === 'inprogress') return 'Đang chạy';
	if (s === 'processing') return 'Đang xử lý';
	if (s === 'pending') return 'Đang chờ';
	if (s === 'partial') return 'Hoàn thành một phần (đã tự hoàn phần thiếu)';
	if (s === 'canceled' || s === 'cancelled') return 'Đã hủy (đã hoàn tiền)';
	if (s === 'approved' || s === 'success') return 'Thành công';
	if (s === 'rejected' || s === 'failed') return 'Từ chối / Thất bại';
	return status || 'Không rõ';
}

function extractOrderId(rawMessage) {
	const s = String(rawMessage || '');
	const m =
		s.match(
			/(?:#|đơn\s*hàng\s*#?|đơn\s*#?|don\s*hang\s*#?|don\s*#?|id\s*#?|ma\s*don\s*#?)(\d{1,9})\b/i,
		) || s.match(/\b(?:refill|bao\s*hanh|huy|check)\s+#?(\d{1,9})\b/i);
	return m ? Number(m[1]) : null;
}

function detectPlatform(norm) {
	if (/tiktok|tik tok|\btt\b/.test(norm)) return 'TikTok';
	if (/facebook|\bfb\b|fanpage/.test(norm)) return 'Facebook';
	if (/instagram|\big\b|insta/.test(norm)) return 'Instagram';
	if (/youtube|\byt\b|shorts/.test(norm)) return 'YouTube';
	if (/telegram|\btele\b/.test(norm)) return 'Telegram';
	if (/shopee/.test(norm)) return 'Shopee';
	return null;
}

function loadUserContext(userId, specificOrderId) {
	let recentOrders = [];
	let recentDeposits = [];
	let matchedOrder = null;
	let settings = {};

	try {
		recentOrders = all(
			`SELECT id, service_name, platform, status, quantity, remains, charge, refill_available, created_at
			 FROM orders
			 WHERE user_id = ?
			 ORDER BY id DESC
			 LIMIT 5`,
			[userId],
		);
	} catch (_) {
		recentOrders = [];
	}

	if (specificOrderId) {
		try {
			matchedOrder = get(
				`SELECT id, service_name, platform, status, quantity, remains, charge, refill_available, link, created_at
				 FROM orders
				 WHERE id = ? AND user_id = ?
				 LIMIT 1`,
				[specificOrderId, userId],
			);
		} catch (_) {
			matchedOrder = null;
		}
	}

	try {
		recentDeposits = all(
			`SELECT id, amount, method, transfer_code, status, created_at
			 FROM deposits
			 WHERE user_id = ?
			 ORDER BY id DESC
			 LIMIT 3`,
			[userId],
		);
	} catch (_) {
		recentDeposits = [];
	}

	try {
		settings = getAllSettings() || {};
	} catch (_) {
		settings = {};
	}

	return { recentOrders, recentDeposits, matchedOrder, settings };
}

function queryPlatformServices(platform) {
	try {
		const rows = all(
			`SELECT id, name, category, sell_rate, refill, cancel, average_time
			 FROM services
			 WHERE is_active = 1 AND LOWER(platform) = LOWER(?)
			 ORDER BY refill DESC, sell_rate ASC
			 LIMIT 3`,
			[platform],
		);
		if (rows.length > 0) return rows;
		return all(
			`SELECT id, name, category, sell_rate, refill, cancel, average_time
			 FROM services
			 WHERE is_active = 1 AND LOWER(name) LIKE ?
			 ORDER BY refill DESC, sell_rate ASC
			 LIMIT 3`,
			[`%${String(platform).toLowerCase()}%`],
		);
	} catch (_) {
		return [];
	}
}

function buildCompactContextText({ user, recentOrders, recentDeposits, matchedOrder, settings }) {
	const minDep = fmtVnd(settings.bank_min_deposit || 10000);
	const hours = sanitizeCopy(settings.support_hours || DEFAULT_CMS.support_hours);
	const usdtBonus = Number(settings.usdt_bonus_percent ?? 2);
	const lines = [
		`Người dùng: ${user.username || 'Khách'} (Số dư: ${fmtVnd(user.balance || 0)})`,
		`Nạp tối thiểu VietQR: ${minDep}; USDT thưởng thêm: +${usdtBonus}%; Giờ trực CSKH: ${hours}`,
	];
	if (matchedOrder) {
		lines.push(
			`Đơn được nhắc tới #${matchedOrder.id}: ${matchedOrder.service_name} | Trạng thái: ${statusLabelVi(
				matchedOrder.status,
			)} | SL: ${matchedOrder.quantity}, còn lại: ${matchedOrder.remains} | Phí: ${fmtVnd(
				matchedOrder.charge,
			)} | Bảo hành: ${matchedOrder.refill_available ? 'Có' : 'Không'}`,
		);
	}
	if (recentOrders.length > 0) {
		lines.push(
			`5 đơn gần đây: ${recentOrders
				.map(
					(o) =>
						`#${o.id} (${o.platform}, ${statusLabelVi(o.status)}, SL ${o.quantity}, còn ${o.remains})`,
				)
				.join('; ')}`,
		);
	} else {
		lines.push('Khách chưa có đơn hàng nào.');
	}
	if (recentDeposits.length > 0) {
		lines.push(
			`3 lệnh nạp gần đây: ${recentDeposits
				.map(
					(d) =>
						`#${d.id} ${fmtVnd(d.amount)} (${d.method}, ${statusLabelVi(d.status)}, mã ${d.transfer_code})`,
				)
				.join('; ')}`,
		);
	}
	return lines.join('\n');
}

function runLocalS88Assistant({ user, message, ctx }) {
	const raw = String(message || '').trim();
	const norm = normalizeVi(raw);
	const orderIdNum = extractOrderId(raw);
	const platform = detectPlatform(norm);
	const minDeposit = fmtVnd(ctx.settings.bank_min_deposit || 10000);
	const supportHours = sanitizeCopy(ctx.settings.support_hours || DEFAULT_CMS.support_hours);
	const usdtBonus = Number(ctx.settings.usdt_bonus_percent ?? 2);
	const contacts = buildContactChannels(ctx.settings);

	// 1. Direct request for CSKH / Contact channels
	if (
		/(nhan vien|nguoi that|gap cskh|cskh|lien he|zalo|telegram|tele\b|hotline|fanpage|messenger|sdt|so dien thoai|admin|tu van truc tiep|khieu nai|kho qua|ho tro truc tiep|rep luon|chat truc tiep)/.test(
			norm,
		) &&
		!/(don hang|web con|api|tiktok|facebook|instagram|youtube)/.test(norm)
	) {
		return {
			reply: sanitizeCopy(
				`Bạn có thể liên hệ trực tiếp đội ngũ **CSKH S88** qua các kênh dưới đây (giờ trực: **${supportHours}**, phản hồi nhanh):\n\n• Cần **bảo hành đơn hàng** hoặc **gửi kèm ảnh biên lai**, bạn có thể tạo nhanh **Phiếu hỗ trợ** ngay khung bên trái để hệ thống lưu lịch sử xử lý rõ ràng.`,
			),
			suggestions: [
				'Kiểm tra đơn hàng gần đây của tôi',
				'Đơn tụt tương tác, bảo hành thế nào?',
				'Nạp tiền VietQR / USDT bao lâu thì cộng?',
			],
			contactChannels: contacts,
			poweredBy: 's88-ai',
		};
	}

	// 2. Specific Order #ID live lookup
	if (orderIdNum) {
		if (ctx.matchedOrder) {
			const o = ctx.matchedOrder;
			const st = statusLabelVi(o.status);
			const refillTxt = o.refill_available
				? '**Có hỗ trợ bảo hành** - bạn có thể tạo **Phiếu bảo hành** bên trái kèm mã đơn nếu bị tụt.'
				: 'Gói này **không kèm nhãn bảo hành tự động** - nếu số lượng thiếu hụt bất thường, hãy gửi Phiếu hỗ trợ kèm ảnh để được kiểm tra.';
			return {
				reply: sanitizeCopy(
					`Thông tin trực tiếp **Đơn #${o.id}** trên hệ thống:\n\n• **Dịch vụ:** ${o.service_name} (${o.platform})\n• **Trạng thái:** ${st}\n• **Tiến độ:** SL đặt **${o.quantity}** | Còn lại **${o.remains}**\n• **Tổng phí:** ${fmtVnd(o.charge)}\n• **Bảo hành:** ${refillTxt}`,
				),
				suggestions: [
					'Đơn tụt tương tác, bảo hành thế nào?',
					'Có thể hủy đơn hoặc đổi link không?',
					'Liên hệ nhân viên CSKH qua đâu?',
				],
				contactChannels: [],
				poweredBy: 's88-ai',
			};
		}
		return {
			reply: sanitizeCopy(
				`Mình chưa tìm thấy **Đơn #${orderIdNum}** trong tài khoản **${user.username}**.\n\nBạn kiểm tra lại mã số trong mục **Lịch sử đơn hàng** (chỉ nhập phần số sau dấu #). Nếu đơn thuộc tài khoản/Web Con khác, hãy gửi **Phiếu hỗ trợ** bên trái hoặc nhắn CSKH bên dưới.`,
			),
			suggestions: [
				'Kiểm tra đơn hàng gần đây của tôi',
				'Nạp tiền VietQR / USDT bao lâu thì cộng?',
				'Liên hệ nhân viên CSKH qua đâu?',
			],
			contactChannels: contacts,
			poweredBy: 's88-ai',
		};
	}

	// 3. Greeting & Capability Overview
	if (/^(xin chao|chao|hi|hello|hey|alo|bat dau|start|help|tro giup)\b/.test(norm) && norm.length < 36) {
		return {
			reply: sanitizeCopy(
				`Chào **${user.full_name || user.username}**! Mình là **Trợ lý AI S88**. Bạn có thể hỏi mình bất cứ điều gì về:\n\n• **Tra cứu đơn #ID**, bảo hành, hủy đơn & hoàn tiền\n• **Nạp tiền VietQR / USDT**, lỗi sai nội dung CK\n• **Mẹo lấy link chuẩn**, tránh bóp tương tác & đẩy xu hướng\n• **Kho Tài Nguyên**, Đối tác **Vàng 24K**, **Web Con** & **API V2**\n\nCần gặp CSKH trực tiếp chỉ cần gõ **"Liên hệ CSKH"**!`,
			),
			suggestions: [
				'Đơn tụt tương tác, bảo hành thế nào?',
				'Cách lấy link chuẩn khi đặt đơn?',
				'Mẹo tăng tương tác lên xu hướng FYP?',
				'Liên hệ nhân viên CSKH qua đâu?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 4. Recent orders & Wallet balance lookup
	if (/(don gan day|don hang cua toi|kiem tra don|xem don|trang thai don|lich su don|so du|vi cua toi|con bao nhieu tien)/.test(norm)) {
		const balLine = `**Số dư khả dụng hiện tại:** **${fmtVnd(user.balance || 0)}**`;
		if (ctx.recentOrders.length === 0) {
			return {
				reply: sanitizeCopy(
					`${balLine}\n\nTài khoản của bạn hiện **chưa có đơn hàng nào**. Bạn có thể vào mục **Dịch vụ MXH** để đặt đơn đầu tiên - nhớ bật chế độ **Công khai** cho bài viết/tài khoản trước khi đặt nhé.`,
				),
				suggestions: [
					'Cách lấy link chuẩn khi đặt đơn?',
					'Gói tăng tương tác nào ít tụt nhất?',
					'Nạp tiền VietQR / USDT bao lâu thì cộng?',
				],
				contactChannels: [],
				poweredBy: 's88-ai',
			};
		}
		const list = ctx.recentOrders
			.map(
				(o) =>
					`• **#${o.id}** - ${o.platform} | ${statusLabelVi(o.status)} | SL ${o.quantity} (còn ${o.remains})`,
			)
			.join('\n');
		return {
			reply: sanitizeCopy(
				`${balLine}\n\n**${ctx.recentOrders.length} đơn hàng gần đây của bạn:**\n${list}\n\nGõ **#mã_đơn** (ví dụ: \`#${ctx.recentOrders[0].id}\`) để xem chi tiết từng đơn nhé!`,
			),
			suggestions: [
				`Kiểm tra đơn #${ctx.recentOrders[0].id}`,
				'Đơn tụt tương tác, bảo hành thế nào?',
				'Đơn chạy chậm / đứng số xử lý sao?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 5. Warranty / Drop / Refill
	if (
		!/(it tut|khong tut|goi nao|nen chon|nen mua|tu van|gia bao nhieu)/.test(norm) &&
		/(bao hanh|refill|bi tut|tut luot|tut follow|tut like|tut view|\btut\b|hut|roi follow|roi like|giam tuong tac|chay bu|bu luot)/.test(
			norm,
		)
	) {
		const latest = ctx.recentOrders[0];
		return {
			reply: sanitizeCopy(
				`**Quy trình bảo hành đơn tụt tương tác tại S88:**\n\n1. Kiểm tra dịch vụ có nhãn **Bảo hành** trong mục **Lịch sử đơn hàng**.\n2. Giữ link/tài khoản ở chế độ **Công khai** và **không đổi username** sau khi đặt.\n3. Điền **Phiếu bảo hành** ngay khung bên trái kèm **Mã đơn** (VD: \`${latest ? `#${latest.id}` : '#123'}\`), số lượng tụt và ảnh chụp nếu có.\n\n**Lưu ý:** Không nên đặt chồng nhiều đơn cùng loại trên 1 link khi đang chờ bảo hành.`,
			),
			suggestions: [
				latest ? `Kiểm tra đơn #${latest.id}` : 'Kiểm tra đơn hàng gần đây của tôi',
				'So sánh máy chủ giá rẻ và máy chủ ổn định?',
				'Liên hệ nhân viên CSKH qua đâu?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 6. Deposit / VietQR / USDT / Wrong Memo
	if (/(nap tien|chuyen khoan|vietqr|chua cong|chua vao|usdt|crypto|nap toi thieu|bill|ma giao dich|ck nham|sai noi dung|quen noi dung|trc20|bep20)/.test(norm)) {
		const depLine =
			ctx.recentDeposits.length > 0
				? `\n\n**Lệnh nạp gần nhất:**\n• #${ctx.recentDeposits[0].id} - **${fmtVnd(
						ctx.recentDeposits[0].amount,
				  )}** (${String(ctx.recentDeposits[0].method || 'vietqr').toUpperCase()}) - **${statusLabelVi(
						ctx.recentDeposits[0].status,
				  )}** - Mã CK: \`${ctx.recentDeposits[0].transfer_code}\``
				: '';
		const stuckIssue = /(chua cong|chua vao|ck nham|quen noi dung|sai noi dung|loi nap|mat tien|qua 5 phut)/.test(norm);
		return {
			reply: sanitizeCopy(
				`**Hướng dẫn nạp tiền tự động S88:**\n\n• **VietQR ngân hàng:** tối thiểu **${minDeposit}**, hệ thống đối soát tự động trong **30 giây - 2 phút** khi ghi đúng nội dung chuyển khoản.\n• **USDT (TRC20 / BEP20):** tự động quy đổi & cộng ưu đãi **+${usdtBonus}%** (chọn đúng mạng lưới trước khi gửi).\n• **Nạp sai / quên nội dung hoặc quá 5 phút chưa cộng:** tạo **Phiếu đối soát nạp tiền** bên trái kèm ảnh biên lai, hoặc nhắn trực tiếp CSKH qua kênh bên dưới để xử lý ngay.${depLine}`,
			),
			suggestions: [
				'Chính sách Đối tác & đổi quà VIP?',
				'Kiểm tra đơn hàng gần đây của tôi',
				'Liên hệ nhân viên CSKH qua đâu?',
			],
			contactChannels: stuckIssue ? contacts : [],
			poweredBy: 's88-ai',
		};
	}

	// 7. How to copy valid Link / Format guidelines
	if (/(lay link|copy link|dinh dang link|link sai|khong nhan link|che do cong khai|private|rieng tu|nhap link|dan link|trung don)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`**Cách lấy link chuẩn trước khi đặt đơn:**\n\n• **TikTok:** bấm *Chia sẻ* > *Sao chép liên kết* (mở Public video/trang cá nhân). Hỗ trợ cả link rút gọn \`vt.tiktok.com\` và link đầy đủ.\n• **Facebook:** dùng link bài viết/Reels/Fanpage đang mở **Công khai** (không để Bạn bè hoặc nhóm kín).\n• **Instagram:** tắt chế độ Tài khoản riêng tư (*Private*), copy đúng URL bài viết hoặc username.\n• **YouTube / Telegram / Shopee:** dùng đúng URL video/kênh/sản phẩm công khai.\n\n**Quan trọng:** Không đặt 2 đơn cùng loại cho 1 link khi đơn cũ chưa chạy xong để tránh đếm sai số lượng.`,
			),
			suggestions: [
				'Mẹo tăng tương tác lên xu hướng FYP?',
				'So sánh máy chủ giá rẻ và máy chủ ổn định?',
				'Đơn chạy chậm / đứng số xử lý sao?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 8. Algorithm / FYP / Avoiding shadowban & drop
	if (/(len xu huong|fyp|de xuat|nuoi kenh|ty le tuong tac|bop tuong tac|xay kenh|khung gio|khong co view|flop|thuattoan|thuat toan)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`**Mẹo đẩy đề xuất (FYP) & giữ tương tác tự nhiên:**\n\n• **Tỷ lệ vàng:** nên phối hợp đều View - Like - Comment (tham khảo **100 view : 5-8 tim : 1 bình luận**), tránh chỉ tăng mỗi tim hoặc follow quá đột ngột.\n• **Dùng Drip-Feed (Nhỏ giọt):** chia nhỏ đơn chạy rải đều trong **3 - 6 giờ** để mô phỏng tăng trưởng thật, giảm rủi ro tụt.\n• **Thời điểm vàng:** đặt đơn sau khi đăng video **10 - 20 phút** (lúc thuật toán đang quét vòng đầu).\n• **Kênh mới:** tăng nhẹ từ **100 - 500 lượt/bài** ở tuần đầu rồi mới nâng dần.`,
			),
			suggestions: [
				'Gói tăng tương tác nào ít tụt nhất?',
				'Drip-Feed nhỏ giọt là gì?',
				'So sánh máy chủ giá rẻ và máy chủ ổn định?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 9. Comparing Cheap vs Stable/Warranty servers
	if (/(gia re|sv nao|server nao|may chu nao|khac nhau|so sanh|chat luong|toc do cao|chon sv|chon server)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`**Cách chọn giữa Máy chủ Giá rẻ và Máy chủ Ổn định / Bảo hành:**\n\n• **Máy chủ Giá rẻ:** phù hợp seeding số lượng lớn, chạy chiến dịch ngắn hạn, test nội dung (có thể tụt nhẹ, ít hoặc không kèm bảo hành).\n• **Máy chủ Ổn định / Có Bảo hành:** ưu tiên cho **kênh bán hàng, KOL, Fanpage thương hiệu** cần giữ uy tín lâu dài, tỷ lệ tụt thấp và được hỗ trợ chạy bù.\n\n**Mẹo nhanh:** trên trang đặt đơn luôn xem 3 nhãn cạnh tên server: **Trạng thái hoạt động**, **Bảo hành (Refill)** và **Thời gian bắt đầu**.`,
			),
			suggestions: [
				'Tư vấn dịch vụ TikTok ít tụt',
				'Tư vấn dịch vụ Facebook ổn định',
				'Drip-Feed nhỏ giọt là gì?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 10. Cancel / Wrong Link / Partial Refund
	if (/(huy don|cancel|sai link|doi link|nham link|dat nham|hoan tien|refund|partial|hoan thanh mot phan)/.test(norm)) {
		const latest = ctx.recentOrders[0];
		return {
			reply: sanitizeCopy(
				`**Quy định hủy đơn & hoàn tiền tự động:**\n\n• Đơn đang ở **Đang chờ (Pending)** hoặc máy chủ có nhãn **Hỗ trợ hủy** có thể gửi **Phiếu hỗ trợ** kèm mã đơn để yêu cầu kiểm tra hủy.\n• Đơn **đã chạy / hoàn thành** không thể đổi link giữa chừng.\n• Khi hệ thống cập nhật **Đã hủy (Canceled)** hoặc **Hoàn thành một phần (Partial)**, tiền phần chưa chạy sẽ **tự động hoàn về Số dư chính** ngay lập tức.`,
			),
			suggestions: [
				latest ? `Kiểm tra đơn #${latest.id}` : 'Kiểm tra đơn hàng gần đây của tôi',
				'Đơn chạy chậm / đứng số xử lý sao?',
				'Liên hệ nhân viên CSKH qua đâu?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 11. Slow / Stuck / Pending order
	if (/(cham|dung so|chua chay|pending|khong len|lau qua|tien do|tang toc|bi dung|tre|bao lau chay)/.test(norm)) {
		const latest = ctx.recentOrders[0];
		return {
			reply: sanitizeCopy(
				`**Vì sao đơn hàng chạy chậm hoặc chưa tăng ngay?**\n\n• Đa số máy chủ cần **15 - 60 phút đầu** để khởi động và phân phối tự nhiên.\n• Kiểm tra lại bài viết/kênh đang mở **Công khai**, không ẩn số lượt thích/bình luận.\n• Nếu đơn **đứng số quá 2 - 4 giờ**, tạo **Phiếu hỗ trợ** bên trái kèm **Mã đơn** (VD: \`${latest ? `#${latest.id}` : '#123'}\`) để kỹ thuật kiểm tra đẩy tốc độ hoặc đổi máy chủ.`,
			),
			suggestions: [
				latest ? `Kiểm tra đơn #${latest.id}` : 'Kiểm tra đơn hàng gần đây của tôi',
				'Có thể hủy đơn hoặc đổi link không?',
				'Cách lấy link chuẩn khi đặt đơn?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 12. Drip-Feed & Combo
	if (/(drip|nho giot|combo|goi gop)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`**Drip-Feed (Nhỏ giọt) & Combo 1 chạm:**\n\n• **Drip-Feed** tự động chia tổng số lượng thành nhiều đợt chạy nhỏ cách nhau theo phút - tăng tự nhiên, khó bị quét và bảo vệ kênh tốt hơn.\n• **Combo 1 chạm** tích hợp sẵn trong trang **Dịch vụ MXH** giúp đặt trọn bộ view + like + bình luận cho 1 bài viết chỉ trong một thao tác.`,
			),
			suggestions: [
				'Mẹo tăng tương tác lên xu hướng FYP?',
				'Gói tăng tương tác nào ít tụt nhất?',
				'So sánh máy chủ giá rẻ và máy chủ ổn định?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 13. Partner Rewards Showroom & 24K Gold / Gifts
	if (/(kho qua|doi qua|vang 24k|vang\b|iphone|airpods|the s88|diem doi qua|tich diem|phan thuong|ba lo|o du)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`**Kho Quà Đối tác S88 (tích điểm riêng biệt):**\n\n• Điểm quà tích lũy song song từ doanh số F1 hợp lệ - **đổi quà KHÔNG bị trừ tiền Hoa hồng**!\n• Danh mục quà phong phú: **Thẻ S88**, **Ba Lô Laptop S88**, **Ô Dù Gấp Gọn Tự Động S88**, **Vàng 24K** (nhiều mốc từ 1 phân đến 1 chỉ), **AirPods Pro** đến **iPhone 18 Pro Max**.\n• Xem số điểm hiện có và đổi trực tiếp tại **Phòng Đối Tác** > tab **Kho Quà**.`,
			),
			suggestions: [
				'Phân biệt Quy đổi TK chính và Rút ngân hàng?',
				'Chính sách Đối tác & hoa hồng 5 cấp?',
				'Cấp bậc VIP và chu kỳ xét hạng?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 14. Partner Affiliate 5-Level & Convert vs Withdraw
	if (/(doi tac|hoa hong|affiliate|gioi thieu|rut tien|quy doi|ngan hang|f1\b|dac quyen|dai ly|thu nhap)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`**Chính sách Đối tác & Quy đổi Hoa hồng S88:**\n\n• **Hoa hồng 5 cấp** từ **5% đến 15%** theo tổng nạp F1 hợp lệ; bạn bè mới đăng ký qua link được thưởng **+5% nạp đầu**.\n• **Quy đổi về TK chính:** tối thiểu **10.000đ**, phí **0%**, **tặng thêm +2% cộng ngay**.\n• **Rút về Ngân hàng:** tối thiểu **100.000đ**, phí **10%**, yêu cầu tối thiểu **2 F1 đã nạp** (F1 không trùng IP, chi tiêu từ 20% tiền nạp).\n• Mọi thao tác quy đổi / rút thực hiện trực tiếp tại mục **Nạp & Rút tiền**.`,
			),
			suggestions: [
				'Kho Quà Đối tác & đổi Vàng 24K?',
				'Thuê Web Con và API V2 như thế nào?',
				'Cấp bậc VIP và chu kỳ xét hạng?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 15. VIP Member Tiers & 6-Month Reset Cycle
	if (/(vip|cap bac|len hang|duy tri|reset|chu ky|chiet khau|giam gia|thanh vien|6 thang)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`**Cấp bậc Thành viên VIP & Chu kỳ duy trì 6 tháng:**\n\n• Đạt mốc tổng nạp tích lũy sẽ tự động nâng hạng VIP, **giảm giá trực tiếp** trên cả **Dịch vụ MXH**, **Kho Tài Nguyên** và **Phần mềm AI**.\n• Hệ thống áp dụng **chu kỳ xét lại mỗi 6 tháng** (chỉ cần duy trì **20%** mức chi tiêu của hạng hiện tại để giữ đặc quyền - rất nhẹ nhàng so với thông thường).\n• Bạn theo dõi thanh tiến độ nâng hạng ngay tại trang **Hồ sơ / Cấp bậc**.`,
			),
			suggestions: [
				'Chính sách Đối tác & hoa hồng 5 cấp?',
				'Giftcode & điểm danh nhận thưởng ở đâu?',
				'Nạp tiền VietQR / USDT bao lâu thì cộng?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 16. SMM API V2 integration
	if (/(api|api v2|api key|endpoint|ket noi tool|curl|webhook|tich hop|code mau)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`**Hướng dẫn tích hợp SMM API V2 S88:**\n\n• Endpoint chuẩn \`POST /api/v2\` (JSON, đơn vị tiền tệ VND), lấy **API Key** và xem code mẫu (cURL, Node.js, Python, PHP) tại **Phòng Đối Tác** > tab **API V2**.\n• Hỗ trợ đầy đủ lệnh: \`balance\` (số dư), \`services\` (danh sách dịch vụ), \`add\` (đặt đơn MXH), \`status\` (kiểm tra tiến độ), \`resource_products\` & \`buy_resource\` (Kho Tài Nguyên).\n• Có thể bấm **Đổi Key** bất kỳ lúc nào nếu cần bảo mật lại.`,
			),
			suggestions: [
				'Thuê Web Con như thế nào?',
				'Chính sách Đối tác & hoa hồng 5 cấp?',
				'Liên hệ nhân viên CSKH qua đâu?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 17. Child Panel (Thuê Web Con)
	if (/(web con|child panel|thue web|nameserver|dns|ten mien|mo web|reseller)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`**Thuê Web Con mang thương hiệu riêng (Child Panel):**\n\n• Chạy hoàn toàn trên **tên miền, logo và ngân hàng nhận tiền riêng của bạn**, tự do cài biên lợi nhuận từng dịch vụ.\n• Đồng bộ tự động toàn bộ kho dịch vụ & tài nguyên từ S88.\n• **Cách đăng ký:** vào **Phòng Đối Tác** > tab **Web Con**, trỏ 2 Nameserver về S88 Cloud, điền tên miền + thương hiệu rồi bấm khởi tạo là kỹ thuật cài SSL và bàn giao hoàn chỉnh.`,
			),
			suggestions: [
				'Hướng dẫn tích hợp API V2?',
				'Chính sách Đối tác & hoa hồng 5 cấp?',
				'Liên hệ nhân viên CSKH qua đâu?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 18. Platform / Service recommendation (live DB query)
	if (
		platform ||
		/(goi nao tot|it tut|an toan|nen chon goi|gia bao nhieu|tu van dich vu|buff|tang follow|tang like|tang view|mua view|mua like|mua follow)/.test(
			norm,
		)
	) {
		const targetPlatform = platform || 'TikTok';
		const rows = queryPlatformServices(targetPlatform);
		const svcText =
			rows.length > 0
				? `\n\n**Gợi ý gói ${targetPlatform} đang mở:**\n${rows
						.map(
							(s) =>
								`• **${sanitizeCopy(s.name)}** - từ **${fmtVnd(s.sell_rate)}/1.000**${
									s.refill ? ' - **Có Bảo hành**' : ''
								}`,
						)
						.join('\n')}`
				: '';
		return {
			reply: sanitizeCopy(
				`**Tư vấn chọn gói ${targetPlatform} an toàn & ít tụt:**\n\n• Ưu tiên máy chủ có nhãn **Bảo hành** nếu dùng cho kênh chính hoặc bài bán hàng.\n• Kết hợp **Drip-Feed nhỏ giọt** để giữ tốc độ tăng tự nhiên.\n• Không bao giờ cần cung cấp mật khẩu - chỉ dùng link công khai.${svcText}`,
			),
			suggestions: [
				'Tư vấn dịch vụ Facebook ổn định',
				'Mẹo tăng tương tác lên xu hướng FYP?',
				'Cách lấy link chuẩn khi đặt đơn?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 19. Digital Resources & AI Accounts
	if (/(tai nguyen|via|clone|\bbm\b|proxy|chatgpt|claude|canva|phan mem|file txt|mua acc|capcut|gemini)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`**Kho Tài Nguyên Số & Phần mềm AI:**\n\n• Thanh toán xong nhận ngay dữ liệu định dạng **.TXT** trong **Lịch sử đơn hàng** (tab Tài nguyên đã mua).\n• Nên kiểm tra đăng nhập bằng **IP sạch**, đổi mật khẩu/email khôi phục (nếu sản phẩm cho phép) ngay sau khi mua.\n• Nếu file lỗi hoặc sai thông tin đăng nhập ban đầu, gửi **Phiếu bảo hành** bên trái kèm mã đơn và ảnh chụp màn hình để được đổi mới.`,
			),
			suggestions: [
				'Đơn tụt tương tác, bảo hành thế nào?',
				'Bảo mật tài khoản & 2FA trên S88?',
				'Liên hệ nhân viên CSKH qua đâu?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 20. Security / No Password / 2FA
	if (/(mat khau|password|bao mat|2fa|otp|bi khoa|an toan tai khoan|lua dao|uy tin)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`**Bảo mật tài khoản trên S88 Social Media:**\n\n• S88 **không bao giờ yêu cầu mật khẩu** Facebook, TikTok, Instagram hay YouTube để tăng tương tác - chỉ cần đường link công khai.\n• Khuyến nghị bật **xác thực 2 lớp (2FA)** trong mục **Hồ sơ** và không chia sẻ **API Key** cho người lạ.`,
			),
			suggestions: [
				'Cách lấy link chuẩn khi đặt đơn?',
				'Nạp tiền VietQR / USDT bao lâu thì cộng?',
				'Điều khoản sử dụng & pháp lý?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 21. Free MMO Tools
	if (/(tien ich|cong cu|mien phi|uid|loc trung|2fa code|lay id|tao ma)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`Mục **Tiện ích MMO** trên thanh menu trái cung cấp miễn phí nhiều công cụ thiết thực: **lấy UID Facebook**, **lọc trùng văn bản/email**, **lấy mã 2FA (OTP)**, **đếm ký tự** và kiểm tra định dạng - dùng thoải mái không mất phí.`,
			),
			suggestions: [
				'Kho Tài Nguyên Số có những gì?',
				'Chính sách Đối tác & hoa hồng 5 cấp?',
				'Cách lấy link chuẩn khi đặt đơn?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 22. Giftcode / Check-in / Monthly Leaderboard
	if (/(giftcode|ma qua tang|diem danh|dua top|bang xep hang|ma giam gia|voucher|code thuong)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`**Giftcode, Điểm danh & Đua Top Tháng:**\n\n• **Giftcode:** nhập mã ngay tại ô **Đổi Giftcode** phía dưới trang **Nạp & Rút tiền** để nhận số dư thưởng tức thì.\n• **Điểm danh hằng ngày & Bảng xếp hạng:** giúp tích thêm ưu đãi & theo dõi thứ hạng thành viên hoạt động nổi bật mỗi tháng.\n• Theo dõi Fanpage / Telegram S88 để nhận các đợt mã thưởng sự kiện mới nhất.`,
			),
			suggestions: [
				'Liên hệ nhân viên CSKH qua đâu?',
				'Cấp bậc VIP và chu kỳ xét hạng?',
				'Nạp tiền VietQR / USDT bao lâu thì cộng?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 23. Terms of Service & Legal Compliance
	if (/(dieu khoan|phap luat|quy dinh|chinh sach|vi pham|nghi dinh|ban quyen|doi tra)/.test(norm)) {
		return {
			reply: sanitizeCopy(
				`**Điều khoản sử dụng & Tuân thủ pháp luật:**\n\n• **S88 Social Media** là nền tảng công cụ kỹ thuật trung gian độc lập (không trực thuộc Meta, TikTok, Google, Telegram hay Shopee).\n• Người dùng từ 18 tuổi trở lên tự chịu trách nhiệm pháp lý với nội dung và mục đích sử dụng theo **Luật An ninh mạng & Nghị định 147/2024/NĐ-CP**.\n• Bạn xem đầy đủ điều khoản tại trang **Điều khoản sử dụng** dưới chân trang.`,
			),
			suggestions: [
				'Bảo mật tài khoản & 2FA trên S88?',
				'Quy định hủy đơn & hoàn tiền?',
				'Liên hệ nhân viên CSKH qua đâu?',
			],
			contactChannels: [],
			poweredBy: 's88-ai',
		};
	}

	// 24. Smart Fallback -> guide to ask sharper OR click CSKH channels
	return {
		reply: sanitizeCopy(
			`Câu hỏi **"${raw.slice(0, 120)}"** hơi chuyên sâu nên mình chưa trả lời tự động đầy đủ.\n\nBạn có thể hỏi kèm từ khóa (**#mã_đơn**, **bảo hành**, **nạp tiền**, **lấy link**, **FYP**, **Web Con**, **API V2**), tạo **Phiếu hỗ trợ** bên trái, hoặc nhắn trực tiếp **CSKH S88** qua các kênh bên dưới (**${supportHours}**).`,
		),
		suggestions: [
			'Đơn tụt tương tác, bảo hành thế nào?',
			'Nạp tiền VietQR / USDT bao lâu thì cộng?',
			'Mẹo tăng tương tác lên xu hướng FYP?',
		],
		contactChannels: contacts,
		poweredBy: 's88-ai',
	};
}

async function tryGeminiAssistant({ user, message, history, ctx }) {
	const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
	if (!apiKey || typeof fetch !== 'function') return null;

	const contextText = buildCompactContextText({ user, ...ctx });
	const historyText = Array.isArray(history)
		? history
				.slice(-6)
				.map(
					(h) =>
						`${h.role === 'user' ? 'Khách' : 'S88 AI'}: ${String(h.text || '').slice(0, 400)}`,
				)
				.join('\n')
		: '';

	const prompt = [
		'Bạn là Trợ lý AI hỏi đáp nhanh của nền tảng S88 Social Media (dịch vụ tăng tương tác MXH, Kho Tài Nguyên số, Đối tác Affiliate/Kho Quà Vàng 24K, Web Con & API V2).',
		'Quy tắc bắt buộc:',
		'- Trả lời tiếng Việt tự nhiên, chi tiết vừa đủ, rõ ý (dùng **in đậm** và dấu chấm đầu dòng • khi cần).',
		'- Tuyệt đối KHÔNG dùng ký tự gạch dài "—", KHÔNG ghi "24/7", KHÔNG ghi "sub88.vn", KHÔNG ghi "9999" (dùng "24K"), KHÔNG nhắc tới duyệt tay qua Telegram hay nút "chuyển nhân viên thay AI".',
		'- Nếu khách muốn liên hệ CSKH/nhân viên thật hoặc hỏi quá khó, hãy giới thiệu khách bấm trực tiếp các nút Zalo/Telegram/Fanpage/Hotline hiển thị ngay bên dưới hoặc tạo Phiếu hỗ trợ bên trái.',
		'- Chỉ trả về đúng JSON hợp lệ dạng: {"reply":"...","suggestions":["...","...","..."],"showContacts":false}',
		'',
		'Dữ liệu thực tế từ hệ thống:',
		contextText,
		historyText ? `\nLịch sử gần đây:\n${historyText}` : '',
		`\nCâu hỏi mới của khách: ${message}`,
	]
		.filter(Boolean)
		.join('\n');

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 8000);
	try {
		const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
			apiKey,
		)}`;
		const resp = await fetch(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			signal: controller.signal,
			body: JSON.stringify({
				contents: [{ parts: [{ text: prompt }] }],
				generationConfig: {
					temperature: 0.35,
					maxOutputTokens: 560,
					responseMimeType: 'application/json',
				},
			}),
		});
		if (!resp.ok) return null;
		const data = await resp.json();
		const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
		if (!text) return null;
		const parsed = JSON.parse(
			String(text)
				.replace(/^```json\s*|\s*```$/g, '')
				.trim(),
		);
		if (!parsed || !parsed.reply) return null;

		return {
			reply: sanitizeCopy(parsed.reply),
			suggestions: Array.isArray(parsed.suggestions)
				? parsed.suggestions.slice(0, 4).map((s) => sanitizeCopy(s))
				: [],
			contactChannels: parsed.showContacts ? buildContactChannels(ctx.settings) : [],
			poweredBy: 'gemini',
		};
	} catch (_) {
		return null;
	} finally {
		clearTimeout(timer);
	}
}

async function generateSupportReply({ user, message, history = [] }) {
	const cleanMsg = String(message || '').trim().slice(0, 1500);
	const orderIdNum = extractOrderId(cleanMsg);
	const ctx = loadUserContext(user.id, orderIdNum);

	const geminiRes = await tryGeminiAssistant({ user, message: cleanMsg, history, ctx });
	if (geminiRes) return geminiRes;

	return runLocalS88Assistant({ user, message: cleanMsg, ctx });
}

module.exports = {
	generateSupportReply,
};

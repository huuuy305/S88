const fs = require('fs');
const path = require('path');
const { DATA_DIR, DB_PATH, saveDb, getSetting, setSetting, execTransaction } = require('../db');
const telegramService = require('./telegramService');

const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_FILE_REGEX = /^s88-backup-[0-9]{8}-[0-9]{6}\.sqlite$/;

const state = {
	timer: null,
	isRunning: false,
	lastBackupAt: null,
	lastBackupFile: '',
	lastTelegramSent: false,
	lastError: '',
};

function ensureBackupDir() {
	if (!fs.existsSync(BACKUP_DIR)) {
		fs.mkdirSync(BACKUP_DIR, { recursive: true });
	}
}

function getBackupConfig() {
	const enabledRaw = getSetting('backup_enabled', '1');
	const intervalRaw = Number(getSetting('backup_interval_hours', '24'));
	const keepRaw = Number(getSetting('backup_keep_count', '7'));
	const sendTgRaw = getSetting('backup_send_telegram', '1');

	return {
		enabled: enabledRaw === '1' || enabledRaw === 'true',
		intervalHours: Number.isFinite(intervalRaw) ? Math.max(1, Math.min(168, Math.round(intervalRaw))) : 24,
		keepCount: Number.isFinite(keepRaw) ? Math.max(2, Math.min(30, Math.round(keepRaw))) : 7,
		sendTelegram: sendTgRaw === '1' || sendTgRaw === 'true',
	};
}

function formatStamp(d = new Date()) {
	const pad = (n) => String(n).padStart(2, '0');
	return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(
		d.getMinutes(),
	)}${pad(d.getSeconds())}`;
}

function listBackups() {
	ensureBackupDir();
	return fs
		.readdirSync(BACKUP_DIR)
		.filter((name) => BACKUP_FILE_REGEX.test(name))
		.map((name) => {
			const full = path.join(BACKUP_DIR, name);
			const st = fs.statSync(full);
			return {
				file_name: name,
				size_bytes: st.size,
				created_at: st.mtime.toISOString(),
			};
		})
		.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

function resolveBackupPath(fileName) {
	const clean = path.basename(String(fileName || '').trim());
	if (!BACKUP_FILE_REGEX.test(clean)) {
		return null;
	}
	const full = path.join(BACKUP_DIR, clean);
	return fs.existsSync(full) ? full : null;
}

function pruneOldBackups(keepCount) {
	const files = listBackups();
	if (files.length <= keepCount) return 0;
	let removed = 0;
	files.slice(keepCount).forEach((f) => {
		try {
			fs.unlinkSync(path.join(BACKUP_DIR, f.file_name));
			removed += 1;
		} catch (_err) {
			// ignore unlink race
		}
	});
	return removed;
}

async function createBackup({ sendTelegram = null, reason = 'manual' } = {}) {
	if (state.isRunning) {
		return { skipped: true, reason: 'Đang có phiên sao lưu chạy song song.' };
	}
	state.isRunning = true;
	state.lastError = '';
	try {
		ensureBackupDir();
		saveDb();

		if (!fs.existsSync(DB_PATH)) {
			throw new Error('Không tìm thấy file database s88.sqlite để sao lưu.');
		}

		const cfg = getBackupConfig();
		const fileName = `s88-backup-${formatStamp()}.sqlite`;
		const destPath = path.join(BACKUP_DIR, fileName);
		fs.copyFileSync(DB_PATH, destPath);
		const st = fs.statSync(destPath);
		pruneOldBackups(cfg.keepCount);

		const shouldSendTg = sendTelegram === null ? cfg.sendTelegram : Boolean(sendTelegram);
		let telegramSent = false;
		let telegramNote = '';
		if (shouldSendTg) {
			try {
				const sizeKb = Math.round(st.size / 1024);
				const caption = [
					`💾 <b>SAO LƯU DATABASE S88 SOCIAL MEDIA</b>`,
					`• File: <code>${fileName}</code> (${sizeKb} KB)`,
					`• Chế độ: ${reason === 'scheduled' ? 'Tự động định kỳ' : 'Thủ công từ Admin Studio'}`,
					`• Thời gian: ${new Date().toLocaleString('vi-VN')}`,
				].join('\n');
				const res = await telegramService.sendTelegramDocument(destPath, caption);
				telegramSent = Boolean(res.sent);
				telegramNote = res.sent ? 'Đã gửi thẳng file backup về Telegram Admin.' : res.reason || '';
			} catch (tgErr) {
				telegramNote = `Lưu file cục bộ thành công (chưa gửi được Telegram: ${tgErr.message})`;
			}
		}

		const nowIso = new Date().toISOString();
		state.lastBackupAt = nowIso;
		state.lastBackupFile = fileName;
		state.lastTelegramSent = telegramSent;
		setSetting('backup_last_run_at', nowIso);

		return {
			skipped: false,
			file_name: fileName,
			size_bytes: st.size,
			created_at: nowIso,
			telegram_sent: telegramSent,
			telegram_note: telegramNote,
		};
	} catch (err) {
		state.lastError = err.message || 'Lỗi sao lưu database.';
		throw err;
	} finally {
		state.isRunning = false;
	}
}

function getBackupStatus() {
	const cfg = getBackupConfig();
	const backups = listBackups();
	const persistedLast = getSetting('backup_last_run_at', '') || backups[0]?.created_at || null;
	return {
		enabled: cfg.enabled,
		interval_hours: cfg.intervalHours,
		keep_count: cfg.keepCount,
		send_telegram: cfg.sendTelegram,
		is_running: state.isRunning,
		last_backup_at: state.lastBackupAt || persistedLast,
		last_backup_file: state.lastBackupFile || backups[0]?.file_name || '',
		last_telegram_sent: state.lastTelegramSent,
		last_error: state.lastError,
		backups,
	};
}

function updateBackupConfig(patch = {}) {
	execTransaction(() => {
		if (patch.enabled !== undefined) {
			setSetting('backup_enabled', patch.enabled ? '1' : '0', { skipSave: true });
		}
		if (patch.interval_hours !== undefined) {
			const v = Math.max(1, Math.min(168, Math.round(Number(patch.interval_hours) || 24)));
			setSetting('backup_interval_hours', String(v), { skipSave: true });
		}
		if (patch.keep_count !== undefined) {
			const v = Math.max(2, Math.min(30, Math.round(Number(patch.keep_count) || 7)));
			setSetting('backup_keep_count', String(v), { skipSave: true });
		}
		if (patch.send_telegram !== undefined) {
			setSetting('backup_send_telegram', patch.send_telegram ? '1' : '0', { skipSave: true });
		}
	});
	startBackupScheduler();
	return getBackupStatus();
}

function stopBackupScheduler() {
	if (state.timer) {
		clearInterval(state.timer);
		state.timer = null;
	}
}

function startBackupScheduler() {
	stopBackupScheduler();
	const cfg = getBackupConfig();
	if (!cfg.enabled) return;

	const checkAndRun = () => {
		const cur = getBackupConfig();
		if (!cur.enabled || state.isRunning) return;
		const lastIso = state.lastBackupAt || getSetting('backup_last_run_at', '');
		const lastMs = lastIso ? Date.parse(lastIso) : 0;
		const intervalMs = cur.intervalHours * 3600 * 1000;
		if (!lastMs || Date.now() - lastMs >= intervalMs) {
			createBackup({ sendTelegram: cur.sendTelegram, reason: 'scheduled' }).catch(() => {});
		}
	};

	// Check every 30 minutes whether the next scheduled backup is due
	state.timer = setInterval(checkAndRun, 30 * 60 * 1000);
	if (typeof state.timer.unref === 'function') {
		state.timer.unref();
	}
}

module.exports = {
	BACKUP_DIR,
	getBackupConfig,
	getBackupStatus,
	updateBackupConfig,
	listBackups,
	resolveBackupPath,
	createBackup,
	startBackupScheduler,
	stopBackupScheduler,
};

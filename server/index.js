const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { initDb } = require('./db');
const { startWorker } = require('./services/automationWorker');
const { startWatchdog } = require('./services/providerWatchdog');
const { startBackupScheduler } = require('./services/backupService');
const { startTelegramCommander } = require('./services/telegramBotCommander');

const authRoutes = require('./routes/auth');
const publicRoutes = require('./routes/public');
const ordersRoutes = require('./routes/orders');
const walletRoutes = require('./routes/wallet');
const ticketsRoutes = require('./routes/tickets');
const adminRoutes = require('./routes/admin');
const smmApiV2Routes = require('./routes/smmApiV2');
const resourcesRoutes = require('./routes/resources');
const webhooksRoutes = require('./routes/webhooks');
const marketingRoutes = require('./routes/marketing');
const growthRoutes = require('./routes/growth');
const combosRoutes = require('./routes/combos');

const PORT = Number(process.env.API_PORT || process.env.PORT || 4000);

async function startServer() {
	await initDb();
	startWorker();
	startWatchdog();
	startBackupScheduler();
	startTelegramCommander();

	const app = express();
	app.use(cors());
	app.use(express.json({ limit: '2mb' }));
	app.use(express.urlencoded({ extended: true }));

	// Health check
	app.get('/api/health', (_req, res) => {
		res.json({
			ok: true,
			service: 'S88 Social Media Backend',
			timestamp: new Date().toISOString(),
		});
	});

	// API routes
	app.use('/api/auth', authRoutes);
	app.use('/api', publicRoutes);
	app.use('/api/orders', ordersRoutes);
	app.use('/api/wallet', walletRoutes);
	app.use('/api/tickets', ticketsRoutes);
	app.use('/api/resources', resourcesRoutes);
	app.use('/api/marketing', marketingRoutes);
	app.use('/api/growth', growthRoutes);
	app.use('/api/combos', combosRoutes);
	app.use('/api/webhooks', webhooksRoutes);
	app.use('/api/admin', adminRoutes);
	app.use('/api/v2', smmApiV2Routes);

	// Serve React production build when available
	const buildDir = path.join(__dirname, '..', 'build');
	if (fs.existsSync(buildDir)) {
		app.use(express.static(buildDir));
		app.use((req, res, next) => {
			if (req.method === 'GET' && !req.path.startsWith('/api')) {
				return res.sendFile(path.join(buildDir, 'index.html'));
			}
			return next();
		});
	}

	app.use((err, _req, res, _next) => {
		// eslint-disable-next-line no-console
		console.error('[S88 API Error]', err);
		res.status(err.status || 500).json({ error: err.message || 'Lỗi máy chủ nội bộ.' });
	});

	const server = app.listen(PORT, (err) => {
		if (err) {
			if (err.code === 'EADDRINUSE') {
				// eslint-disable-next-line no-console
				console.error(
					`[S88 Server] LỖI: Cổng ${PORT} đang bị chiếm bởi một tiến trình Node cũ! Hãy tắt tiến trình cũ (taskkill /F /IM node.exe) rồi chạy lại yarn start.`,
				);
			} else {
				// eslint-disable-next-line no-console
				console.error('[S88 Server] Lỗi khởi động server:', err);
			}
			process.exit(1);
		}
		// eslint-disable-next-line no-console
		console.log(`[S88 Server] Running at http://localhost:${PORT}`);
	});

	const shutdown = () => {
		server.close(() => process.exit(0));
		setTimeout(() => process.exit(0), 2000).unref();
	};
	process.on('SIGINT', shutdown);
	process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
	// eslint-disable-next-line no-console
	console.error('[S88 Server] Failed to initialize:', err);
	process.exit(1);
});

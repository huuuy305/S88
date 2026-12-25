import React, { useContext, useEffect, useRef } from 'react';
import AppearanceContext, {
	TEffectIntensity,
	TSeasonalEffect,
} from '../../contexts/appearanceContext';

interface IParticle {
	x: number;
	y: number;
	scale: number;
	speedY: number;
	speedX: number;
	angle: number;
	spin: number;
	tilt: number;
	tiltSpeed: number;
	swayAmp: number;
	swayFreq: number;
	phase: number;
	opacity: number;
	spriteIdx: number;
}

const COUNT_MAP: Record<TEffectIntensity, Record<Exclude<TSeasonalEffect, 'default'>, number>> = {
	light: { tet: 20, noel: 32, trungthu: 16 },
	medium: { tet: 34, noel: 54, trungthu: 24 },
	vivid: { tet: 50, noel: 76, trungthu: 34 },
};

const drawRoundedRect = (
	ctx: CanvasRenderingContext2D,
	rx: number,
	ry: number,
	w: number,
	h: number,
	radius: number,
) => {
	const r = Math.min(radius, w / 2, h / 2);
	ctx.beginPath();
	ctx.moveTo(rx + r, ry);
	ctx.lineTo(rx + w - r, ry);
	ctx.quadraticCurveTo(rx + w, ry, rx + w, ry + r);
	ctx.lineTo(rx + w, ry + h - r);
	ctx.quadraticCurveTo(rx + w, ry + h, rx + w - r, ry + h);
	ctx.lineTo(rx + r, ry + h);
	ctx.quadraticCurveTo(rx, ry + h, rx, ry + h - r);
	ctx.lineTo(rx, ry + r);
	ctx.quadraticCurveTo(rx, ry, rx + r, ry);
	ctx.closePath();
};

const makeSprite = (
	size: number,
	draw: (ctx: CanvasRenderingContext2D, half: number) => void,
): HTMLCanvasElement => {
	const c = document.createElement('canvas');
	c.width = size;
	c.height = size;
	const ctx = c.getContext('2d');
	if (ctx) {
		ctx.translate(size / 2, size / 2);
		draw(ctx, size / 2);
	}
	return c;
};

/**
 * Pre-renders each festival's particle shapes onto tiny offscreen canvases ONCE.
 * Zero gradients, zero shadowBlur, and zero path construction per animation frame -> ultra-smooth UI!
 */
const buildSprites = (effect: Exclude<TSeasonalEffect, 'default'>): HTMLCanvasElement[] => {
	if (effect === 'tet') {
		const buildFlower = (isMai: boolean) =>
			makeSprite(44, (ctx) => {
				const r = 14;
				const outerColor = isMai ? '#f59e0b' : '#f43f5e';
				const midColor = isMai ? '#fcd34d' : '#fda4af';
				const innerColor = isMai ? '#fef9c3' : '#fff1f2';
				const centerColor = isMai ? '#92400e' : '#be123c';

				ctx.shadowColor = isMai ? 'rgba(245, 158, 11, 0.35)' : 'rgba(244, 63, 94, 0.32)';
				ctx.shadowBlur = 5;

				for (let i = 0; i < 5; i += 1) {
					ctx.save();
					ctx.rotate((i * Math.PI * 2) / 5);
					const pGrad = ctx.createLinearGradient(0, 0, 0, -r);
					pGrad.addColorStop(0, innerColor);
					pGrad.addColorStop(0.55, midColor);
					pGrad.addColorStop(1, outerColor);
					ctx.beginPath();
					ctx.ellipse(0, -r * 0.54, r * 0.38, r * 0.55, 0, 0, Math.PI * 2);
					ctx.fillStyle = pGrad;
					ctx.fill();
					ctx.restore();
				}

				ctx.shadowBlur = 0;
				ctx.beginPath();
				ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
				ctx.fillStyle = centerColor;
				ctx.fill();

				ctx.fillStyle = '#fef08a';
				for (let i = 0; i < 5; i += 1) {
					const a = (i * Math.PI * 2) / 5 + 0.3;
					ctx.beginPath();
					ctx.arc(Math.cos(a) * r * 0.28, Math.sin(a) * r * 0.28, 1.1, 0, Math.PI * 2);
					ctx.fill();
				}
			});

		const goldDust = makeSprite(20, (ctx) => {
			const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 9);
			g.addColorStop(0, 'rgba(254, 249, 195, 1)');
			g.addColorStop(0.45, 'rgba(251, 191, 36, 0.55)');
			g.addColorStop(1, 'rgba(251, 191, 36, 0)');
			ctx.fillStyle = g;
			ctx.beginPath();
			ctx.arc(0, 0, 9, 0, Math.PI * 2);
			ctx.fill();
		});

		return [buildFlower(false), buildFlower(true), goldDust];
	}

	if (effect === 'noel') {
		const softSnow = makeSprite(24, (ctx) => {
			const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 11);
			g.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
			g.addColorStop(0.5, 'rgba(224, 242, 254, 0.78)');
			g.addColorStop(1, 'rgba(147, 197, 253, 0)');
			ctx.fillStyle = g;
			ctx.beginPath();
			ctx.arc(0, 0, 11, 0, Math.PI * 2);
			ctx.fill();
		});

		const crystalSnow = makeSprite(42, (ctx) => {
			const r = 13;
			ctx.strokeStyle = 'rgba(224, 242, 254, 0.96)';
			ctx.shadowColor = 'rgba(56, 189, 248, 0.52)';
			ctx.shadowBlur = 5;
			ctx.lineWidth = 1.6;
			ctx.lineCap = 'round';
			for (let i = 0; i < 6; i += 1) {
				ctx.save();
				ctx.rotate((i * Math.PI) / 3);
				ctx.beginPath();
				ctx.moveTo(0, 0);
				ctx.lineTo(0, -r);
				ctx.moveTo(0, -r * 0.65);
				ctx.lineTo(-r * 0.28, -r * 0.84);
				ctx.moveTo(0, -r * 0.65);
				ctx.lineTo(r * 0.28, -r * 0.84);
				ctx.moveTo(0, -r * 0.36);
				ctx.lineTo(-r * 0.2, -r * 0.5);
				ctx.moveTo(0, -r * 0.36);
				ctx.lineTo(r * 0.2, -r * 0.5);
				ctx.stroke();
				ctx.restore();
			}
			ctx.beginPath();
			ctx.arc(0, 0, 2, 0, Math.PI * 2);
			ctx.fillStyle = '#ffffff';
			ctx.fill();
		});

		return [softSnow, crystalSnow];
	}

	// Trung Thu: Luminous lantern + warm firefly sprites
	const lantern = makeSprite(72, (ctx) => {
		const size = 16;
		const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
		halo.addColorStop(0, 'rgba(253, 224, 71, 0.44)');
		halo.addColorStop(0.5, 'rgba(249, 115, 22, 0.16)');
		halo.addColorStop(1, 'rgba(234, 88, 12, 0)');
		ctx.fillStyle = halo;
		ctx.beginPath();
		ctx.arc(0, 0, 34, 0, Math.PI * 2);
		ctx.fill();

		const w = size * 0.96;
		const h = size * 1.24;
		const bodyGrad = ctx.createRadialGradient(0, h * 0.15, 1.5, 0, 0, h * 0.82);
		bodyGrad.addColorStop(0, '#fef9c3');
		bodyGrad.addColorStop(0.38, '#fbbf24');
		bodyGrad.addColorStop(0.74, '#ea580c');
		bodyGrad.addColorStop(1, '#b91c1c');
		drawRoundedRect(ctx, -w / 2, -h / 2, w, h, w * 0.4);
		ctx.fillStyle = bodyGrad;
		ctx.fill();

		ctx.strokeStyle = 'rgba(124, 45, 18, 0.3)';
		ctx.lineWidth = 0.85;
		ctx.beginPath();
		ctx.ellipse(0, 0, w * 0.24, h * 0.48, 0, 0, Math.PI * 2);
		ctx.stroke();

		ctx.fillStyle = '#78350f';
		drawRoundedRect(ctx, -w * 0.3, -h / 2 - 2.2, w * 0.6, 2.6, 1.3);
		ctx.fill();
		drawRoundedRect(ctx, -w * 0.26, h / 2 - 0.4, w * 0.52, 2.4, 1.2);
		ctx.fill();

		ctx.strokeStyle = '#ef4444';
		ctx.lineWidth = 1.5;
		ctx.beginPath();
		ctx.moveTo(0, h / 2 + 2);
		ctx.lineTo(0, h / 2 + 9);
		ctx.stroke();
	});

	const firefly = makeSprite(24, (ctx) => {
		const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 11);
		g.addColorStop(0, 'rgba(255, 251, 235, 1)');
		g.addColorStop(0.35, 'rgba(251, 191, 36, 0.68)');
		g.addColorStop(1, 'rgba(245, 158, 11, 0)');
		ctx.fillStyle = g;
		ctx.beginPath();
		ctx.arc(0, 0, 11, 0, Math.PI * 2);
		ctx.fill();
	});

	return [lantern, firefly];
};

const SeasonalEffectsOverlay: React.FC = () => {
	const { settings } = useContext(AppearanceContext);
	const { effect, intensity, reducedMotion } = settings;
	const canvasRef = useRef<HTMLCanvasElement | null>(null);

	useEffect(() => {
		if (effect === 'default' || reducedMotion) return undefined;
		const canvas = canvasRef.current;
		if (!canvas) return undefined;
		const ctx = canvas.getContext('2d', { alpha: true });
		if (!ctx) return undefined;

		const sprites = buildSprites(effect);
		let width = window.innerWidth;
		let height = window.innerHeight;
		// Crisp HiDPI rendering up to 2x DPR at native display refresh rate (120Hz / 144Hz+)
		const dpr = Math.min(window.devicePixelRatio || 1, 2);

		const resize = () => {
			width = window.innerWidth;
			height = window.innerHeight;
			canvas.width = Math.floor(width * dpr);
			canvas.height = Math.floor(height * dpr);
			canvas.style.width = `${width}px`;
			canvas.style.height = `${height}px`;
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		};
		resize();
		window.addEventListener('resize', resize, { passive: true });

		const count = COUNT_MAP[intensity][effect];
		const spawnParticle = (randomY: boolean): IParticle => {
			if (effect === 'tet') {
				const roll = Math.random();
				const spriteIdx = roll > 0.78 ? 2 : roll > 0.38 ? 1 : 0;
				return {
					x: Math.random() * width,
					y: randomY ? Math.random() * height : -28 - Math.random() * 60,
					scale:
						spriteIdx === 2 ? 0.45 + Math.random() * 0.55 : 0.45 + Math.random() * 0.52,
					speedY: spriteIdx === 2 ? 18 + Math.random() * 26 : 32 + Math.random() * 52,
					speedX: -14 + Math.random() * 28,
					angle: Math.random() * Math.PI * 2,
					spin: (Math.random() - 0.5) * 1.4,
					tilt: Math.random() * Math.PI * 2,
					tiltSpeed: 0.9 + Math.random() * 1.3,
					swayAmp: spriteIdx === 2 ? 12 : 24 + Math.random() * 44,
					swayFreq: 0.7 + Math.random() * 0.85,
					phase: Math.random() * Math.PI * 2,
					opacity:
						spriteIdx === 2 ? 0.6 + Math.random() * 0.32 : 0.72 + Math.random() * 0.25,
					spriteIdx,
				};
			}
			if (effect === 'noel') {
				const isCrystal = Math.random() > 0.74;
				const isNear = !isCrystal && Math.random() > 0.5;
				return {
					x: Math.random() * width,
					y: randomY ? Math.random() * height : -24 - Math.random() * 50,
					scale: isCrystal
						? 0.48 + Math.random() * 0.46
						: isNear
						? 0.45 + Math.random() * 0.45
						: 0.22 + Math.random() * 0.24,
					speedY: isCrystal
						? 30 + Math.random() * 38
						: isNear
						? 46 + Math.random() * 48
						: 20 + Math.random() * 24,
					speedX: -10 + Math.random() * 22,
					angle: Math.random() * Math.PI * 2,
					spin: isCrystal ? (Math.random() - 0.5) * 1.0 : 0,
					tilt: 0,
					tiltSpeed: 0,
					swayAmp: isNear || isCrystal ? 22 + Math.random() * 34 : 10,
					swayFreq: 0.6 + Math.random() * 0.8,
					phase: Math.random() * Math.PI * 2,
					opacity: isCrystal
						? 0.64 + Math.random() * 0.3
						: isNear
						? 0.5 + Math.random() * 0.36
						: 0.36 + Math.random() * 0.24,
					spriteIdx: isCrystal ? 1 : 0,
				};
			}
			// Trung Thu
			const isFirefly = Math.random() > 0.44;
			return {
				x: Math.random() * width,
				y: randomY ? Math.random() * height : height + 32 + Math.random() * 75,
				scale: isFirefly ? 0.42 + Math.random() * 0.48 : 0.62 + Math.random() * 0.52,
				speedY: -(18 + Math.random() * 32),
				speedX: -8 + Math.random() * 16,
				angle: 0,
				spin: 0,
				tilt: 0,
				tiltSpeed: 0,
				swayAmp: isFirefly ? 26 : 16 + Math.random() * 24,
				swayFreq: 0.6 + Math.random() * 0.7,
				phase: Math.random() * Math.PI * 2,
				opacity: isFirefly ? 0.58 + Math.random() * 0.35 : 0.72 + Math.random() * 0.22,
				spriteIdx: isFirefly ? 1 : 0,
			};
		};

		const particles: IParticle[] = Array.from({ length: count }, () => spawnParticle(true));
		let frameId = 0;
		let lastTime = performance.now();
		let elapsed = 0;

		const render = (now: number) => {
			frameId = window.requestAnimationFrame(render);
			if (document.hidden) {
				lastTime = now;
				return;
			}
			// Unlocked native refresh rate (120fps / 144fps / 240fps) with smooth dt normalization
			const deltaMs = now - lastTime;
			const dt = Math.min(Math.max(deltaMs / 1000, 0.001), 0.05);
			lastTime = now;
			elapsed += dt;

			ctx.clearRect(0, 0, width, height);
			const windGust = Math.sin(elapsed * 0.38) * 18;

			for (let i = 0; i < particles.length; i += 1) {
				const p = particles[i];
				p.y += p.speedY * dt;
				p.x +=
					(p.speedX + windGust + Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp) *
					dt;
				p.angle += p.spin * dt;
				p.tilt += p.tiltSpeed * dt;

				if (effect === 'trungthu') {
					if (p.y < -52 || p.x < -64 || p.x > width + 64) {
						particles[i] = spawnParticle(false);
					}
				} else if (p.y > height + 40 || p.x < -52 || p.x > width + 52) {
					particles[i] = spawnParticle(false);
				}

				const sprite = sprites[p.spriteIdx];
				const drawW = sprite.width * p.scale;
				const drawH = sprite.height * p.scale;

				let alpha = p.opacity;
				if (
					(effect === 'trungthu' && p.spriteIdx === 1) ||
					(effect === 'tet' && p.spriteIdx === 2)
				) {
					alpha *= 0.52 + 0.48 * Math.sin(elapsed * 3.8 + p.phase);
				}

				ctx.save();
				ctx.globalAlpha = alpha;
				ctx.translate(p.x, p.y);
				if (effect === 'tet' && p.spriteIdx !== 2) {
					ctx.rotate(p.angle);
					ctx.scale(1, 0.58 + 0.42 * Math.abs(Math.cos(p.tilt)));
				} else if (effect === 'noel' && p.spriteIdx === 1) {
					ctx.rotate(p.angle);
				} else if (effect === 'trungthu' && p.spriteIdx === 0) {
					ctx.rotate(Math.sin(elapsed * 1.5 + p.phase) * 0.08);
				}
				ctx.drawImage(sprite, -drawW / 2, -drawH / 2, drawW, drawH);
				ctx.restore();
			}
		};

		frameId = window.requestAnimationFrame(render);
		return () => {
			window.cancelAnimationFrame(frameId);
			window.removeEventListener('resize', resize);
			ctx.clearRect(0, 0, width, height);
		};
	}, [effect, intensity, reducedMotion]);

	if (effect === 'default') return null;

	return (
		<>
			<div className={`s88-seasonal-aura is-${effect}`} aria-hidden='true' />

			{effect === 'tet' && (
				<div className='s88-tet-decor d-none d-md-block' aria-hidden='true'>
					<svg
						className='s88-tet-lantern is-left'
						width='44'
						height='84'
						viewBox='0 0 44 84'
						fill='none'>
						<line x1='22' y1='0' x2='22' y2='14' stroke='#D97706' strokeWidth='1.6' />
						<rect x='14' y='13' width='16' height='4' rx='2' fill='#F59E0B' />
						<ellipse cx='22' cy='34' rx='17' ry='18' fill='url(#tetLanternL)' />
						<ellipse
							cx='22'
							cy='34'
							rx='9'
							ry='17.5'
							stroke='#FDE047'
							strokeOpacity='0.5'
							strokeWidth='1'
						/>
						<rect x='15' y='51' width='14' height='4' rx='2' fill='#F59E0B' />
						<line
							x1='22'
							y1='55'
							x2='22'
							y2='79'
							stroke='#EF4444'
							strokeWidth='2.2'
							strokeLinecap='round'
						/>
						<circle cx='22' cy='60' r='2.5' fill='#FBBF24' />
						<defs>
							<radialGradient
								id='tetLanternL'
								cx='0'
								cy='0'
								r='1'
								gradientUnits='userSpaceOnUse'
								gradientTransform='translate(22 32) rotate(90) scale(20 18)'>
								<stop stopColor='#FCA5A5' />
								<stop offset='0.45' stopColor='#DC2626' />
								<stop offset='1' stopColor='#991B1B' />
							</radialGradient>
						</defs>
					</svg>
					<svg
						className='s88-tet-lantern is-right'
						width='40'
						height='76'
						viewBox='0 0 44 84'
						fill='none'>
						<line x1='22' y1='0' x2='22' y2='14' stroke='#D97706' strokeWidth='1.6' />
						<rect x='14' y='13' width='16' height='4' rx='2' fill='#F59E0B' />
						<ellipse cx='22' cy='34' rx='17' ry='18' fill='url(#tetLanternR)' />
						<ellipse
							cx='22'
							cy='34'
							rx='9'
							ry='17.5'
							stroke='#FDE047'
							strokeOpacity='0.5'
							strokeWidth='1'
						/>
						<rect x='15' y='51' width='14' height='4' rx='2' fill='#F59E0B' />
						<line
							x1='22'
							y1='55'
							x2='22'
							y2='79'
							stroke='#EF4444'
							strokeWidth='2.2'
							strokeLinecap='round'
						/>
						<circle cx='22' cy='60' r='2.5' fill='#FBBF24' />
						<defs>
							<radialGradient
								id='tetLanternR'
								cx='0'
								cy='0'
								r='1'
								gradientUnits='userSpaceOnUse'
								gradientTransform='translate(22 32) rotate(90) scale(20 18)'>
								<stop stopColor='#FDE68A' />
								<stop offset='0.4' stopColor='#EA580C' />
								<stop offset='1' stopColor='#B91C1C' />
							</radialGradient>
						</defs>
					</svg>
				</div>
			)}

			{effect === 'noel' && (
				<div className='s88-noel-garland' aria-hidden='true'>
					{Array.from({ length: 14 }).map((_, idx) => (
						<span
							// eslint-disable-next-line react/no-array-index-key
							key={idx}
							className={`s88-noel-bulb is-c-${idx % 4}`}
							style={{ animationDelay: `${(idx % 5) * 0.45}s` }}
						/>
					))}
				</div>
			)}

			{effect === 'trungthu' && (
				<div className='s88-trungthu-moon d-none d-md-block' aria-hidden='true' />
			)}

			{!reducedMotion && (
				<canvas ref={canvasRef} className='s88-seasonal-canvas' aria-hidden='true' />
			)}
		</>
	);
};

export default SeasonalEffectsOverlay;

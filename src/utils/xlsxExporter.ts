/**
 * Native Office Open XML (.xlsx) Workbook Generator (Zero External Dependencies)
 * - Genuine Microsoft Excel .xlsx (ZIP + IEEE CRC-32 + OOXML + DrawingML PNG Logo)
 * - Embeds the official S88 Logo in the header block (xl/media/image1.png)
 * - Built-in Live Excel Statistics KPI Row (COUNTA, COUNTIF, SUM formulas)
 * - Symmetrical Center-Aligned cells with generous widths & row heights (zero cramped text)
 * - Frozen table headers, AutoFilter, Zebra borders, Status colors, and SUM Total row
 */

export type TXlsxColumnType = 'text' | 'number' | 'currency' | 'status';

export interface IXlsxColumnSpec {
	header: string;
	type?: TXlsxColumnType;
	width?: number;
	sum?: boolean;
}

export interface IXlsxExportOptions {
	filename: string;
	sheetTitle: string;
	reportTitle?: string;
	columns: IXlsxColumnSpec[];
	rows: (string | number | null | undefined)[][];
	logoPngBytes?: Uint8Array | null;
}

// ============================================================================
// 1. IEEE 802.3 CRC-32 & Spec-Compliant Store-Mode ZIP Writer (Binary-Safe)
// ============================================================================
const CRC32_TABLE = (() => {
	const table = new Uint32Array(256);
	for (let i = 0; i < 256; i += 1) {
		let c = i;
		for (let k = 0; k < 8; k += 1) {
			c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		}
		table[i] = c >>> 0;
	}
	return table;
})();

function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (let i = 0; i < bytes.length; i += 1) {
		crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function encodeUtf8(str: string): Uint8Array {
	if (typeof TextEncoder !== 'undefined') {
		return new TextEncoder().encode(str);
	}
	const out: number[] = [];
	for (let i = 0; i < str.length; i += 1) {
		let code = str.charCodeAt(i);
		if (code < 0x80) {
			out.push(code);
		} else if (code < 0x800) {
			out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
		} else if (code < 0xd800 || code >= 0xe000) {
			out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
		} else {
			i += 1;
			code = 0x10000 + (((code & 0x3ff) << 10) | (str.charCodeAt(i) & 0x3ff));
			out.push(
				0xf0 | (code >> 18),
				0x80 | ((code >> 12) & 0x3f),
				0x80 | ((code >> 6) & 0x3f),
				0x80 | (code & 0x3f),
			);
		}
	}
	return new Uint8Array(out);
}

function getDosDateTime(date: Date): { dosTime: number; dosDate: number } {
	const year = Math.max(1980, date.getFullYear());
	const dosTime =
		((date.getHours() & 0x1f) << 11) |
		((date.getMinutes() & 0x3f) << 5) |
		((Math.floor(date.getSeconds() / 2) & 0x1f));
	const dosDate =
		(((year - 1980) & 0x7f) << 9) |
		(((date.getMonth() + 1) & 0x0f) << 5) |
		(date.getDate() & 0x1f);
	return { dosTime, dosDate };
}

function buildZip(files: { name: string; data: Uint8Array }[]): Uint8Array {
	const now = new Date();
	const { dosTime, dosDate } = getDosDateTime(now);
	const localChunks: Uint8Array[] = [];
	const centralChunks: Uint8Array[] = [];
	let offset = 0;

	files.forEach((f) => {
		const nameBytes = encodeUtf8(f.name);
		const dataBytes = f.data;
		const checksum = crc32(dataBytes);
		const size = dataBytes.length;

		const localHeader = new Uint8Array(30 + nameBytes.length);
		const lv = new DataView(localHeader.buffer);
		lv.setUint32(0, 0x04034b50, true);
		lv.setUint16(4, 20, true);
		lv.setUint16(6, 0x0800, true);
		lv.setUint16(8, 0, true);
		lv.setUint16(10, dosTime, true);
		lv.setUint16(12, dosDate, true);
		lv.setUint32(14, checksum, true);
		lv.setUint32(18, size, true);
		lv.setUint32(22, size, true);
		lv.setUint16(26, nameBytes.length, true);
		lv.setUint16(28, 0, true);
		localHeader.set(nameBytes, 30);

		localChunks.push(localHeader, dataBytes);

		const centralHeader = new Uint8Array(46 + nameBytes.length);
		const cv = new DataView(centralHeader.buffer);
		cv.setUint32(0, 0x02014b50, true);
		cv.setUint16(4, 20, true);
		cv.setUint16(6, 20, true);
		cv.setUint16(8, 0x0800, true);
		cv.setUint16(10, 0, true);
		cv.setUint16(12, dosTime, true);
		cv.setUint16(14, dosDate, true);
		cv.setUint32(16, checksum, true);
		cv.setUint32(20, size, true);
		cv.setUint32(24, size, true);
		cv.setUint16(28, nameBytes.length, true);
		cv.setUint16(30, 0, true);
		cv.setUint16(32, 0, true);
		cv.setUint16(34, 0, true);
		cv.setUint16(36, 0, true);
		cv.setUint32(38, 0, true);
		cv.setUint32(42, offset, true);
		centralHeader.set(nameBytes, 46);

		centralChunks.push(centralHeader);
		offset += localHeader.length + dataBytes.length;
	});

	const centralDirOffset = offset;
	let centralDirSize = 0;
	centralChunks.forEach((c) => {
		centralDirSize += c.length;
	});

	const eocd = new Uint8Array(22);
	const ev = new DataView(eocd.buffer);
	ev.setUint32(0, 0x06054b50, true);
	ev.setUint16(4, 0, true);
	ev.setUint16(6, 0, true);
	ev.setUint16(8, files.length, true);
	ev.setUint16(10, files.length, true);
	ev.setUint32(12, centralDirSize, true);
	ev.setUint32(16, centralDirOffset, true);
	ev.setUint16(20, 0, true);

	const totalSize = centralDirOffset + centralDirSize + eocd.length;
	const out = new Uint8Array(totalSize);
	let pos = 0;
	localChunks.forEach((c) => {
		out.set(c, pos);
		pos += c.length;
	});
	centralChunks.forEach((c) => {
		out.set(c, pos);
		pos += c.length;
	});
	out.set(eocd, pos);
	return out;
}

// ============================================================================
// 2. OOXML Helpers & Stylesheet (Clean Centered Executive Statement Aesthetic)
// ============================================================================
function escapeXml(raw: unknown): string {
	return String(raw ?? '')
		.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

function colIndexToLetter(colIdx: number): string {
	let n = colIdx + 1;
	let letters = '';
	while (n > 0) {
		const rem = (n - 1) % 26;
		letters = String.fromCharCode(65 + rem) + letters;
		n = Math.floor((n - 1) / 26);
	}
	return letters;
}

function sanitizeSheetName(raw: string): string {
	const cleaned = String(raw || 'S88 Bao Cao')
		.replace(/[\\/*?:[\]]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 31);
	return cleaned || 'S88 Bao Cao';
}

function detectStatusStyleIdx(text: string, isAlt: boolean): number {
	const lower = String(text || '').toLowerCase();
	if (
		lower.includes('hoàn thành') ||
		lower.includes('đã cộng') ||
		lower.includes('đã chuyển') ||
		lower.includes('đã đổi') ||
		lower.includes('thành công')
	) {
		return isAlt ? 11 : 10;
	}
	if (
		lower.includes('hủy') ||
		lower.includes('từ chối') ||
		lower.includes('lỗi') ||
		lower.includes('thất bại')
	) {
		return isAlt ? 15 : 14;
	}
	if (
		lower.includes('chờ') ||
		lower.includes('xử lý') ||
		lower.includes('đối soát') ||
		lower.includes('đang chạy') ||
		lower.includes('hoàn 1 phần') ||
		lower.includes('hoàn tiền')
	) {
		return isAlt ? 13 : 12;
	}
	return isAlt ? 5 : 4;
}

/**
 * Style indices in xl/styles.xml:
 *  0: Default
 *  1: Brand Header Title (Crimson #B91C1C 15pt Bold, White bg, Centered)
 *  2: Report Subtitle (Dark Slate #0F172A 11.5pt Bold, White bg, Centered)
 *  3: Table Header (White 10.5pt Bold on S88 Crimson #D92D20, Centered, Medium Bottom Border)
 *  4: Data Text (White bg, Centered, Wrap, Thin Border)
 *  5: Data Text Alt (#F8FAFC bg, Centered, Wrap, Thin Border)
 *  6: Data Number (White bg, #,##0, Centered, Thin Border)
 *  7: Data Number Alt (#F8FAFC bg, #,##0, Centered, Thin Border)
 *  8: Data Currency (White bg, #,##0 "đ", Centered Bold #0F172A, Thin Border)
 *  9: Data Currency Alt (#F8FAFC bg, #,##0 "đ", Centered Bold #0F172A, Thin Border)
 * 10: Status Success (White bg, Emerald #047857 Bold, Centered)
 * 11: Status Success Alt (#F8FAFC bg, Emerald #047857 Bold, Centered)
 * 12: Status Warning (White bg, Amber #B45309 Bold, Centered)
 * 13: Status Warning Alt (#F8FAFC bg, Amber #B45309 Bold, Centered)
 * 14: Status Danger (White bg, Crimson #B91C1C Bold, Centered)
 * 15: Status Danger Alt (#F8FAFC bg, Crimson #B91C1C Bold, Centered)
 * 16: Summary Footer Label (#FEF2F2 bg, Crimson #991B1B Bold, Centered, Medium Top Border)
 * 17: Summary Footer Number (#FEF2F2 bg, #,##0, Crimson #991B1B Bold, Centered)
 * 18: Summary Footer Currency (#FEF2F2 bg, #,##0 "đ", Crimson #991B1B Bold, Centered)
 * 19: Meta Info Line (Slate #64748B 9.5pt Italic, White bg, Centered, Bottom Crimson Rule)
 * 20: Logo Cell Box (White bg, Centered, Bottom Crimson Rule)
 * 21: KPI Label Cell (#F1F5F9 bg, Slate #334155 9.5pt Bold, Centered, Thin Border)
 * 22: KPI Value Number (#FEF2F2 bg, Crimson #B91C1C 10.5pt Bold, #,##0, Centered, Thin Border)
 * 23: KPI Value Currency (#FEF2F2 bg, Crimson #B91C1C 10.5pt Bold, #,##0 "đ", Centered, Thin Border)
 */
const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="#,##0"/>
    <numFmt numFmtId="165" formatCode="#,##0 &quot;đ&quot;"/>
  </numFmts>
  <fonts count="12">
    <font><sz val="10"/><color rgb="FF1E293B"/><name val="Segoe UI"/></font>
    <font><b/><sz val="15"/><color rgb="FFB91C1C"/><name val="Segoe UI"/></font>
    <font><b/><sz val="11.5"/><color rgb="FF0F172A"/><name val="Segoe UI"/></font>
    <font><b/><sz val="10.5"/><color rgb="FFFFFFFF"/><name val="Segoe UI"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F172A"/><name val="Segoe UI"/></font>
    <font><b/><sz val="10"/><color rgb="FF047857"/><name val="Segoe UI"/></font>
    <font><b/><sz val="10"/><color rgb="FFB45309"/><name val="Segoe UI"/></font>
    <font><b/><sz val="10"/><color rgb="FFB91C1C"/><name val="Segoe UI"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF991B1B"/><name val="Segoe UI"/></font>
    <font><i/><sz val="9.5"/><color rgb="FF64748B"/><name val="Segoe UI"/></font>
    <font><b/><sz val="9.5"/><color rgb="FF334155"/><name val="Segoe UI"/></font>
    <font><b/><sz val="10.5"/><color rgb="FFB91C1C"/><name val="Segoe UI"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFB91C1C"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFD92D20"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF2F2"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="5">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FFB91C1C"/></left>
      <right style="thin"><color rgb="FFB91C1C"/></right>
      <top style="thin"><color rgb="FFB91C1C"/></top>
      <bottom style="medium"><color rgb="FF991B1B"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FFFECACA"/></left>
      <right style="thin"><color rgb="FFFECACA"/></right>
      <top style="medium"><color rgb="FFD92D20"/></top>
      <bottom style="thin"><color rgb="FFFECACA"/></bottom>
    </border>
    <border>
      <left/><right/><top/>
      <bottom style="medium"><color rgb="FFD92D20"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="24">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="165" fontId="4" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="165" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="5" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="6" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="6" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="7" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="7" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="8" fillId="6" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="8" fillId="6" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="165" fontId="8" fillId="6" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="9" fillId="5" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="4" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="10" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="11" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="165" fontId="11" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;

function formatExportTimestamp(): string {
	const d = new Date();
	const p = (n: number) => String(n).padStart(2, '0');
	return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(
		d.getMinutes(),
	)}`;
}

// Cache the rendered S88 PNG logo bytes in memory so subsequent Excel downloads are instant
let cachedLogoPromise: Promise<Uint8Array | null> | null = null;

async function loadS88LogoPngBytes(): Promise<Uint8Array | null> {
	if (typeof window === 'undefined' || typeof document === 'undefined') return null;
	if (cachedLogoPromise) return cachedLogoPromise;

	cachedLogoPromise = (async () => {
		const publicBase = process.env.PUBLIC_URL || '';
		const candidates = [
			`${publicBase}/logo192.png`,
			`${publicBase}/assets/s88/s88-logo.png`,
		];
		for (let i = 0; i < candidates.length; i += 1) {
			try {
				// eslint-disable-next-line no-await-in-loop
				const res = await fetch(candidates[i]);
				if (!res.ok) continue;
				// eslint-disable-next-line no-await-in-loop
				const blob = await res.blob();
				const imgUrl = URL.createObjectURL(blob);
				try {
					// eslint-disable-next-line no-await-in-loop
					const img = await new Promise<HTMLImageElement>((resolve, reject) => {
						const el = new Image();
						el.onload = () => resolve(el);
						el.onerror = reject;
						el.src = imgUrl;
					});
					const size = 128;
					const canvas = document.createElement('canvas');
					canvas.width = size;
					canvas.height = size;
					const ctx = canvas.getContext('2d');
					if (!ctx) continue;
					ctx.clearRect(0, 0, size, size);
					const scale = Math.min((size - 8) / img.width, (size - 8) / img.height);
					const dw = img.width * scale;
					const dh = img.height * scale;
					ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
					// eslint-disable-next-line no-await-in-loop
					const outBlob = await new Promise<Blob | null>((resolve) =>
						canvas.toBlob(resolve, 'image/png'),
					);
					if (outBlob) {
						// eslint-disable-next-line no-await-in-loop
						const ab = await outBlob.arrayBuffer();
						return new Uint8Array(ab);
					}
				} finally {
					URL.revokeObjectURL(imgUrl);
				}
			} catch {
				// try next candidate
			}
		}
		return null;
	})();

	return cachedLogoPromise;
}

export function buildXlsxBytes(options: IXlsxExportOptions): Uint8Array {
	const { columns, rows, logoPngBytes } = options;
	const hasLogo = Boolean(logoPngBytes && logoPngBytes.length > 0);
	const colCount = Math.max(2, columns.length);
	const lastColLetter = colIndexToLetter(colCount - 1);
	const sheetName = sanitizeSheetName(options.sheetTitle);
	const cleanReportTitle = (options.reportTitle || sheetName)
		.replace(/^S88\s+SOCIAL\s+MEDIA\s*[—–-]\s*/i, '')
		.trim()
		.toUpperCase();
	const metaText = `Ngày xuất: ${formatExportTimestamp()}   •   Tổng bản ghi: ${rows.length.toLocaleString(
		'vi-VN',
	)}   •   Hệ thống đối soát S88 Social Media`;

	// Calculate generous Excel column widths so text NEVER tangles or clips
	const colWidths = columns.map((col, cIdx) => {
		let maxLen = String(col.header || '').length + 6;
		rows.forEach((r) => {
			const val = r[cIdx];
			if (val === null || val === undefined) return;
			const s =
				typeof val === 'number'
					? col.type === 'currency'
						? `${val.toLocaleString('vi-VN')} đ`
						: val.toLocaleString('vi-VN')
					: String(val);
			if (s.length + 5 > maxLen) maxLen = s.length + 5;
		});
		const computed = Math.max(15, Math.min(46, Math.ceil(maxLen * 1.12)));
		const baseW = col.width && col.width > 0 ? Math.max(col.width + 3, 15) : computed;
		// Keep Column A wide enough to frame the S88 Logo gracefully without overlapping Column B
		return cIdx === 0 && hasLogo ? Math.max(16, baseW) : Math.min(48, baseW);
	});

	const colsXml = `<cols>${colWidths
		.map(
			(w, idx) =>
				`<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`,
		)
		.join('')}</cols>`;

	const xmlRows: string[] = [];
	const merges: string[] = [];

	// =========================================================================
	// ROWS 1–3: EXECUTIVE BRANDED HEADER (S88 LOGO IN A1:A3 + CENTERED TITLE)
	// =========================================================================
	const titleStartCol = hasLogo ? 1 : 0;
	const titleStartLetter = colIndexToLetter(titleStartCol);

	// Row 1: Brand Title
	const r1Cells = columns
		.map((_, cIdx) => {
			const ref = `${colIndexToLetter(cIdx)}1`;
			if (cIdx === 0 && hasLogo) return `<c r="${ref}" s="20"/>`;
			if (cIdx === titleStartCol) {
				return `<c r="${ref}" t="inlineStr" s="1"><is><t>S88 SOCIAL MEDIA</t></is></c>`;
			}
			return `<c r="${ref}" s="1"/>`;
		})
		.join('');
	xmlRows.push(`<row r="1" ht="30" customHeight="1">${r1Cells}</row>`);

	// Row 2: Report Title
	const r2Cells = columns
		.map((_, cIdx) => {
			const ref = `${colIndexToLetter(cIdx)}2`;
			if (cIdx === 0 && hasLogo) return `<c r="${ref}" s="20"/>`;
			if (cIdx === titleStartCol) {
				return `<c r="${ref}" t="inlineStr" s="2"><is><t>${escapeXml(
					cleanReportTitle,
				)}</t></is></c>`;
			}
			return `<c r="${ref}" s="2"/>`;
		})
		.join('');
	xmlRows.push(`<row r="2" ht="24" customHeight="1">${r2Cells}</row>`);

	// Row 3: Export Metadata + Crimson Underline Rule
	const r3Cells = columns
		.map((_, cIdx) => {
			const ref = `${colIndexToLetter(cIdx)}3`;
			if (cIdx === 0 && hasLogo) return `<c r="${ref}" s="20"/>`;
			if (cIdx === titleStartCol) {
				return `<c r="${ref}" t="inlineStr" s="19"><is><t>${escapeXml(
					metaText,
				)}</t></is></c>`;
			}
			return `<c r="${ref}" s="19"/>`;
		})
		.join('');
	xmlRows.push(`<row r="3" ht="22" customHeight="1">${r3Cells}</row>`);

	if (hasLogo) {
		merges.push('A1:A3');
	}
	if (titleStartCol < colCount - 1) {
		merges.push(`${titleStartLetter}1:${lastColLetter}1`);
		merges.push(`${titleStartLetter}2:${lastColLetter}2`);
		merges.push(`${titleStartLetter}3:${lastColLetter}3`);
	}

	// Row 4: Breathing Spacer
	xmlRows.push('<row r="4" ht="10" customHeight="1"/>');

	// =========================================================================
	// ROW 5: BUILT-IN LIVE EXCEL STATISTICS KPI BAR (COUNTA, COUNTIF, SUM)
	// =========================================================================
	const headerRowNum = 7;
	const dataStartRow = 8;
	const dataEndRow = Math.max(dataStartRow, dataStartRow + rows.length - 1);

	const statusColIdx = columns.findIndex((c) => c.type === 'status');
	const currencySumIdx = columns.findIndex((c) => c.sum && c.type === 'currency');
	const numberSumIdx = columns.findIndex((c) => c.sum && c.type === 'number');

	interface IKpiSlot {
		label: string;
		formula: string;
		styleIdx: number;
	}
	const kpiSlots: IKpiSlot[] = [
		{
			label: 'Tổng bản ghi',
			formula: rows.length > 0 ? `COUNTA(A${dataStartRow}:A${dataEndRow})` : '0',
			styleIdx: 22,
		},
	];
	if (statusColIdx >= 0 && rows.length > 0) {
		const sc = colIndexToLetter(statusColIdx);
		kpiSlots.push({
			label: 'Đã hoàn thành',
			formula: `COUNTIF(${sc}${dataStartRow}:${sc}${dataEndRow},"*Hoàn thành*")+COUNTIF(${sc}${dataStartRow}:${sc}${dataEndRow},"*Đã cộng*")+COUNTIF(${sc}${dataStartRow}:${sc}${dataEndRow},"*Đã chuyển*")+COUNTIF(${sc}${dataStartRow}:${sc}${dataEndRow},"*Đã đổi*")`,
			styleIdx: 22,
		});
	}
	if (currencySumIdx >= 0 && rows.length > 0) {
		const cc = colIndexToLetter(currencySumIdx);
		const shortLbl = columns[currencySumIdx].header.replace(/\s*\(VNĐ\)/i, '').trim();
		kpiSlots.push({
			label: `Tổng ${shortLbl}`,
			formula: `SUM(${cc}${dataStartRow}:${cc}${dataEndRow})`,
			styleIdx: 23,
		});
	} else if (numberSumIdx >= 0 && rows.length > 0) {
		const nc = colIndexToLetter(numberSumIdx);
		kpiSlots.push({
			label: `Tổng ${columns[numberSumIdx].header}`,
			formula: `SUM(${nc}${dataStartRow}:${nc}${dataEndRow})`,
			styleIdx: 22,
		});
	}

	const kpiCells: string[] = [];
	const maxKpiPairs = Math.floor(colCount / 2);
	kpiSlots.slice(0, maxKpiPairs).forEach((slot, idx) => {
		const lblCol = idx * 2;
		const valCol = idx * 2 + 1;
		const lblRef = `${colIndexToLetter(lblCol)}5`;
		const valRef = `${colIndexToLetter(valCol)}5`;
		kpiCells.push(
			`<c r="${lblRef}" t="inlineStr" s="21"><is><t>${escapeXml(slot.label)}</t></is></c>`,
		);
		kpiCells.push(
			`<c r="${valRef}" s="${slot.styleIdx}"><f>${escapeXml(slot.formula)}</f></c>`,
		);
	});
	xmlRows.push(`<row r="5" ht="26" customHeight="1">${kpiCells.join('')}</row>`);

	// Row 6: Breathing Spacer
	xmlRows.push('<row r="6" ht="10" customHeight="1"/>');

	// =========================================================================
	// ROW 7: CENTERED CRIMSON TABLE HEADER (FROZEN + AUTOFILTER)
	// =========================================================================
	const headerCells = columns
		.map((col, cIdx) => {
			const ref = `${colIndexToLetter(cIdx)}${headerRowNum}`;
			return `<c r="${ref}" t="inlineStr" s="3"><is><t>${escapeXml(col.header)}</t></is></c>`;
		})
		.join('');
	xmlRows.push(`<row r="${headerRowNum}" ht="28" customHeight="1">${headerCells}</row>`);

	// =========================================================================
	// ROWS 8..N: CENTERED SPACIOUS DATA ROWS (ZERO TANGLED TEXT)
	// =========================================================================
	rows.forEach((row, rIdx) => {
		const excelRow = dataStartRow + rIdx;
		const isAlt = rIdx % 2 === 1;
		let maxLines = 1;

		const cellsXml = columns
			.map((col, cIdx) => {
				const ref = `${colIndexToLetter(cIdx)}${excelRow}`;
				const rawVal = row[cIdx];
				const colType = col.type || (typeof rawVal === 'number' ? 'number' : 'text');

				if (
					(colType === 'number' || colType === 'currency') &&
					typeof rawVal === 'number' &&
					Number.isFinite(rawVal)
				) {
					const styleIdx =
						colType === 'currency' ? (isAlt ? 9 : 8) : isAlt ? 7 : 6;
					return `<c r="${ref}" s="${styleIdx}"><v>${rawVal}</v></c>`;
				}

				const strVal = String(rawVal ?? '');
				const colW = colWidths[cIdx] || 20;
				const approxLines = Math.max(1, Math.ceil(strVal.length / Math.max(10, colW - 4)));
				if (approxLines > maxLines) maxLines = Math.min(4, approxLines);

				const styleIdx =
					colType === 'status'
						? detectStatusStyleIdx(strVal, isAlt)
						: isAlt
						? 5
						: 4;
				return `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t xml:space="preserve">${escapeXml(
					strVal,
				)}</t></is></c>`;
			})
			.join('');

		const rowHt = Math.max(26, maxLines * 18 + 8);
		xmlRows.push(`<row r="${excelRow}" ht="${rowHt}" customHeight="1">${cellsXml}</row>`);
	});

	const hasAnySum = rows.length > 0 && columns.some((c) => c.sum);

	// =========================================================================
	// ROW N+1: CENTERED SUMMARY FOOTER ROW (LIVE EXCEL =SUM FORMULAS)
	// =========================================================================
	if (hasAnySum) {
		const sumRowNum = dataEndRow + 1;
		const sumCells = columns
			.map((col, cIdx) => {
				const colLetter = colIndexToLetter(cIdx);
				const ref = `${colLetter}${sumRowNum}`;
				if (cIdx === 0) {
					return `<c r="${ref}" t="inlineStr" s="16"><is><t>TỔNG CỘNG</t></is></c>`;
				}
				if (col.sum) {
					const styleIdx = col.type === 'currency' ? 18 : 17;
					return `<c r="${ref}" s="${styleIdx}"><f>SUM(${colLetter}${dataStartRow}:${colLetter}${dataEndRow})</f></c>`;
				}
				return `<c r="${ref}" s="16"/>`;
			})
			.join('');
		xmlRows.push(`<row r="${sumRowNum}" ht="28" customHeight="1">${sumCells}</row>`);
	}

	const lastSheetRow = hasAnySum ? dataEndRow + 1 : dataEndRow;
	const mergeXml =
		merges.length > 0
			? `<mergeCells count="${merges.length}">${merges
					.map((m) => `<mergeCell ref="${m}"/>`)
					.join('')}</mergeCells>`
			: '';

	const autoFilterXml =
		rows.length > 0
			? `<autoFilter ref="A${headerRowNum}:${lastColLetter}${dataEndRow}"/>`
			: '';

	const drawingTagXml = hasLogo ? '<drawing r:id="rId1"/>' : '';

	const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <dimension ref="A1:${lastColLetter}${lastSheetRow}"/>
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="${headerRowNum}" topLeftCell="A${dataStartRow}" activePane="bottomLeft" state="frozen"/>
      <selection pane="bottomLeft" activeCell="A${dataStartRow}" sqref="A${dataStartRow}"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="26"/>
  ${colsXml}
  <sheetData>${xmlRows.join('')}</sheetData>
  ${autoFilterXml}
  ${mergeXml}
  <pageMargins left="0.45" right="0.45" top="0.55" bottom="0.55" header="0.3" footer="0.3"/>
  ${drawingTagXml}
</worksheet>`;

	const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>${
		hasLogo ? '\n  <Default Extension="png" ContentType="image/png"/>' : ''
  }
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${
		hasLogo
			? '\n  <Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'
			: ''
  }
</Types>`;

	const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

	const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

	const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

	const zipEntries: { name: string; data: Uint8Array }[] = [
		{ name: '[Content_Types].xml', data: encodeUtf8(contentTypesXml) },
		{ name: '_rels/.rels', data: encodeUtf8(rootRelsXml) },
		{ name: 'xl/workbook.xml', data: encodeUtf8(workbookXml) },
		{ name: 'xl/_rels/workbook.xml.rels', data: encodeUtf8(workbookRelsXml) },
		{ name: 'xl/styles.xml', data: encodeUtf8(STYLES_XML) },
		{ name: 'xl/worksheets/sheet1.xml', data: encodeUtf8(sheetXml) },
	];

	if (hasLogo && logoPngBytes) {
		const sheetRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`;

		const drawingRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>
</Relationships>`;

		// 64x64px centered gracefully inside A1:A3
		const drawingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <xdr:oneCellAnchor>
    <xdr:from>
      <xdr:col>0</xdr:col>
      <xdr:colOff>180975</xdr:colOff>
      <xdr:row>0</xdr:row>
      <xdr:rowOff>123825</xdr:rowOff>
    </xdr:from>
    <xdr:ext cx="628650" cy="628650"/>
    <xdr:pic>
      <xdr:nvPicPr>
        <xdr:cNvPr id="2" name="S88 Logo"/>
        <xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr>
      </xdr:nvPicPr>
      <xdr:blipFill>
        <a:blip r:embed="rId1"/>
        <a:stretch><a:fillRect/></a:stretch>
      </xdr:blipFill>
      <xdr:spPr>
        <a:xfrm><a:off x="0" y="0"/><a:ext cx="628650" cy="628650"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
      </xdr:spPr>
    </xdr:pic>
    <xdr:clientData/>
  </xdr:oneCellAnchor>
</xdr:wsDr>`;

		zipEntries.push(
			{ name: 'xl/worksheets/_rels/sheet1.xml.rels', data: encodeUtf8(sheetRelsXml) },
			{ name: 'xl/drawings/drawing1.xml', data: encodeUtf8(drawingXml) },
			{ name: 'xl/drawings/_rels/drawing1.xml.rels', data: encodeUtf8(drawingRelsXml) },
			{ name: 'xl/media/image1.png', data: logoPngBytes },
		);
	}

	return buildZip(zipEntries);
}

export function downloadXlsxWorkbook(options: IXlsxExportOptions): void {
	const baseName = options.filename.replace(/\.(xls|xlsx)$/i, '');
	const safeName = `${baseName}.xlsx`;

	void (async () => {
		const logoBytes =
			options.logoPngBytes !== undefined ? options.logoPngBytes : await loadS88LogoPngBytes();
		const bytes = buildXlsxBytes({ ...options, logoPngBytes: logoBytes });
		const blob = new Blob([bytes.buffer as ArrayBuffer], {
			type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
		});
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = safeName;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
	})();
}

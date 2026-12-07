const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"] as const;

/** "2025.08.03" — the dotted style used across the site. */
export function formatDate(value: Date | string | null | undefined): string {
	if (!value) return "";
	const date = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(date.getTime())) return "";
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, "0");
	const d = String(date.getDate()).padStart(2, "0");
	return `${y}.${m}.${d}`;
}

/** "2025年8月3日（日）" */
export function formatDateLong(value: Date | string | null | undefined): string {
	if (!value) return "";
	const date = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(date.getTime())) return "";
	return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日（${WEEKDAYS[date.getDay()]}）`;
}

export function toDate(value: Date | string | null | undefined): Date | null {
	if (!value) return null;
	const date = value instanceof Date ? value : new Date(value);
	return Number.isNaN(date.getTime()) ? null : date;
}

/** Format "¥3500" -> "¥3,500", "¥6000〜" -> "¥6,000〜" for display. */
export function formatPrice(value: string | null | undefined): string {
	if (!value) return "";
	return value.replace(/\d{4,}/g, (match) => Number(match).toLocaleString("en-US"));
}

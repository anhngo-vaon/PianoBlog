/**
 * Piano inquiries plugin
 *
 * Owns the data submitted by the public contact and trial-lesson forms and
 * exposes it in the admin panel at /_emdash/admin/plugins/piano-inquiries/inquiries.
 *
 * The public site posts to `/_emdash/api/plugins/piano-inquiries/intake`; the
 * admin page talks to the private `admin` route with Block Kit interactions.
 */

const COLLECTION = "inquiries";
const PAGE_LIMIT = 50;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const KIND_LABEL = {
	contact: "Contact",
	trial: "Trial lesson",
};

const STATUS_LABEL = {
	new: "New",
	done: "Processed",
};

/** @param {unknown} value */
function isRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @param {unknown} value @param {number} max */
function text(value, max) {
	return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/**
 * Build an error the plugin router maps to a non-2xx response.
 * `isPluginRouteError()` checks these three properties.
 * @param {string} code @param {string} message @param {number} status
 */
function routeError(code, message, status = 400) {
	const error = /** @type {Error & { code: string; status: number }} */ (
		new Error(message)
	);
	error.name = "PluginRouteError";
	error.code = code;
	error.status = status;
	return error;
}

/** @param {string | null | undefined} iso */
function formatDate(iso) {
	if (!iso) return "—";
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return iso;
	return new Intl.DateTimeFormat("ja-JP", {
		dateStyle: "medium",
		timeStyle: "short",
		timeZone: "Asia/Tokyo",
	}).format(date);
}

/** @param {string} filter */
function normalizeFilter(filter) {
	return filter === "all" || filter === "done" ? filter : "new";
}

/**
 * @param {unknown} value
 * @returns {{ filter: string, id: string | null }}
 */
function readActionValue(value) {
	if (typeof value === "string") {
		return { filter: normalizeFilter(value), id: null };
	}
	if (!isRecord(value)) return { filter: "new", id: null };
	return {
		filter: normalizeFilter(typeof value.filter === "string" ? value.filter : "new"),
		id: typeof value.id === "string" ? value.id : null,
	};
}

/**
 * @param {{ id: string; data: Record<string, any> }[]} items
 * @param {string} filter
 */
function renderInquiries(items, filter, counts, hasMore) {
	/** @type {any[]} */
	const blocks = [
		{ type: "header", text: "Inquiries" },
		{
			type: "context",
			text: "Submissions from the trial lesson and contact forms on the public site.",
		},
		{
			type: "stats",
			items: [
				{ label: "Total", value: counts.total },
				{ label: "New", value: counts.new },
				{ label: "Processed", value: counts.done },
			],
		},
		{
			type: "actions",
			elements: [
				{
					type: "button",
					action_id: "filter",
					label: `New (${counts.new})`,
					value: { filter: "new" },
					style: filter === "new" ? "primary" : "secondary",
				},
				{
					type: "button",
					action_id: "filter",
					label: `All (${counts.total})`,
					value: { filter: "all" },
					style: filter === "all" ? "primary" : "secondary",
				},
				{
					type: "button",
					action_id: "filter",
					label: `Processed (${counts.done})`,
					value: { filter: "done" },
					style: filter === "done" ? "primary" : "secondary",
				},
			],
		},
		{ type: "divider" },
	];

	if (items.length === 0) {
		blocks.push({
			type: "empty",
			title: filter === "new" ? "No new inquiries" : "No inquiries",
			description:
				filter === "new"
					? "Every inquiry has been handled. New submissions will appear here."
					: "Submissions appear here after someone sends the contact or trial form.",
		});
		return blocks;
	}

	for (const { id, data } of items) {
		const status = data.status === "done" ? "done" : "new";
		const kind = data.kind === "trial" ? "trial" : "contact";

		/** @type {any[]} */
		const fields = [
			{ label: "Name", value: String(data.name ?? "—") },
			{ label: "Email", value: String(data.email ?? "—") },
			{ label: "Phone", value: String(data.phone ?? "—") },
			{ label: "Type", value: KIND_LABEL[kind] },
			{ label: "Received", value: formatDate(data.createdAt) },
			{ label: "Status", value: STATUS_LABEL[status] },
		];
		if (data.course) fields.push({ label: "Course", value: String(data.course) });
		if (data.child) fields.push({ label: "Child", value: String(data.child) });
		if (data.processedAt) {
			fields.push({ label: "Processed", value: formatDate(data.processedAt) });
		}

		/** @type {any[]} */
		const children = [{ type: "fields", fields }];
		const message = typeof data.message === "string" ? data.message.trim() : "";
		if (message) children.push({ type: "section", text: message });
		children.push({
			type: "actions",
			elements: [
				{
					type: "button",
					action_id: status === "done" ? "mark_new" : "mark_done",
					label: status === "done" ? "Move back to new" : "Mark as processed",
					value: { id, filter },
					style: status === "done" ? "secondary" : "primary",
				},
			],
		});

		blocks.push({
			type: "accordion",
			block_id: `inquiry-${id}`,
			label: `${data.name ?? "(no name)"} · ${KIND_LABEL[kind]} · ${STATUS_LABEL[status]} · ${formatDate(data.createdAt)}`,
			default_open: false,
			blocks: children,
		});
	}

	if (hasMore) {
		blocks.push({
			type: "context",
			text: `Showing the ${PAGE_LIMIT} most recent inquiries. Older ones are still stored.`,
		});
	}

	return blocks;
}

/**
 * Load the page for a filter.
 * @param {any} ctx @param {string} filter
 */
async function loadPage(ctx, filter) {
	const store = ctx.storage[COLLECTION];
	const [total, newCount, doneCount, result] = await Promise.all([
		store.count(),
		store.count({ status: "new" }),
		store.count({ status: "done" }),
		store.query({
			where: filter === "all" ? {} : { status: filter },
			orderBy: { createdAt: "desc" },
			limit: PAGE_LIMIT,
		}),
	]);

	return {
		blocks: renderInquiries(
			result.items,
			filter,
			{ total, new: newCount, done: doneCount },
			result.hasMore,
		),
	};
}

/** Compact summary for the dashboard; the full page handles status changes. */
async function loadDashboard(ctx) {
	const store = ctx.storage[COLLECTION];
	const [newCount, doneCount, result] = await Promise.all([
		store.count({ status: "new" }),
		store.count({ status: "done" }),
		store.query({ where: { status: "new" }, orderBy: { createdAt: "desc" }, limit: 5 }),
	]);
	return {
		blocks: [
			{ type: "stats", items: [{ label: "未対応", value: String(newCount) }, { label: "対応済み", value: String(doneCount) }] },
			...(result.items.length ? result.items.map(({ data }) => ({
				type: "accordion",
				label: `${String(data.name || "名前なし")} · ${data.kind === "trial" ? "体験レッスン" : "お問い合わせ"} · ${formatDate(data.createdAt)}`,
				blocks: [{ type: "fields", fields: [
					{ label: "メール", value: String(data.email || "—") },
					{ label: "電話", value: String(data.phone || "—") },
				] }, ...(data.message ? [{ type: "section", text: String(data.message) }] : [])],
			})) : [{ type: "context", text: "未対応のお問い合わせはありません。" }]),
			{ type: "context", text: "最新の未対応のお問い合わせを最大5件表示しています。対応状況の変更やすべてのお問い合わせは、メニューの Inquiries から確認できます。" },
		],
	};
}

/**
 * Flip an inquiry between new and processed.
 * The guarded update makes repeated clicks a no-op instead of a toggle.
 * @param {any} ctx @param {string} id @param {"new" | "done"} status
 */
async function setStatus(ctx, id, status) {
	const processedAt = status === "done" ? new Date().toISOString() : null;
	await ctx.storage[COLLECTION].updateIf(id, {
		where: { status: status === "done" ? "new" : "done" },
		set: { status, processedAt },
	});
}

export default {
	routes: {
		/**
		 * Public intake used by /contact and /trial.
		 * Mirrors the validation of the former /api/inquiry endpoint.
		 */
		intake: {
			public: true,
			methods: ["POST"],
			handler: async (routeCtx, ctx) => {
				const body = isRecord(routeCtx.input) ? routeCtx.input : {};

				// Honeypot: real users never fill this hidden field.
				if (text(body.company, 200)) return { ok: true };

				const kind = body.kind === "trial" ? "trial" : "contact";
				const name = text(body.name, 120);
				const email = text(body.email, 254);
				const phone = text(body.phone, 40);
				const course = text(body.course, 120);
				const child = text(body.child, 120);
				const message = text(body.message, 5000);
				const consent = body.consent === "on" || body.consent === true;

				if (!name || !EMAIL.test(email) || !consent) {
					throw routeError("INVALID_INPUT", "invalid_input", 400);
				}
				if (kind === "contact" && !message) {
					throw routeError("INVALID_INPUT", "invalid_input", 400);
				}

				const createdAt = new Date().toISOString();
				await ctx.storage[COLLECTION].put(crypto.randomUUID(), {
					kind,
					name,
					email,
					phone: phone || null,
					course: course || null,
					child: child || null,
					message: message || null,
					status: "new",
					createdAt,
					processedAt: null,
				});

				return { ok: true };
			},
		},

		/** Block Kit page rendered in the admin panel. */
		admin: {
			handler: async (routeCtx, ctx) => {
				const interaction = isRecord(routeCtx.input) ? routeCtx.input : {};
				if (interaction.type === "page_load" && interaction.page === "widget:recent-inquiries") {
					return loadDashboard(ctx);
				}

				if (interaction.type === "block_action") {
					const actionId = interaction.action_id;
					const { filter, id } = readActionValue(interaction.value);

					if (actionId === "filter") return loadPage(ctx, filter);

					if ((actionId === "mark_done" || actionId === "mark_new") && id) {
						await setStatus(ctx, id, actionId === "mark_done" ? "done" : "new");
						return {
							...(await loadPage(ctx, filter)),
							toast: {
								type: "success",
								message:
									actionId === "mark_done"
										? "Marked as processed"
										: "Moved back to new",
							},
						};
					}
				}

				return loadPage(ctx, "new");
			},
		},
	},
};

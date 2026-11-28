import { CATEGORY_MAP } from "@/lib/categories";
import type { Report } from "@/lib/types";

/** Everything the hover card needs that isn't on the report itself (translations, departments). */
export type PopupCtx = {
  cat: (c: Report["category"]) => string;
  sub: (s: string) => string;
  state: (s: Report["state"]) => string;
  sev: (n: number) => string;
  timeAgo: (ms: number) => string;
  duration: (ms: number) => string;
  t: (key: "pop.by" | "pop.open" | "pop.confirm" | "pop.source" | "pop.approx" | "rd.dueIn" | "rd.overdue", vars?: Record<string, string | number>) => string;
  dept: (r: Report) => { name: string; phone: string } | null;
};

const STATE_COLOR: Record<Report["state"], string> = {
  active: "#e11d48",
  in_progress: "#0284c7",
  stale: "#78716c",
  disputed: "#d97706",
  resolved: "#16a35f",
};

/** Tiny DOM builder. Text is always set with textContent, so nothing user-written is ever parsed as HTML. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string, style?: Partial<CSSStyleDeclaration>) {
  const n = document.createElement(tag);
  n.className = cls;
  if (text != null) n.textContent = text;
  if (style) Object.assign(n.style, style);
  return n;
}

/** The short-and-complete card shown when you hover (or tap) a problem on the map. */
export function buildPopup(r: Report, ctx: PopupCtx): HTMLElement {
  const c = CATEGORY_MAP[r.category];
  const root = el("div", "ss-pop");

  if (r.photoId) {
    const img = el("img", "ss-pop-img");
    img.src = `/api/photos/${encodeURIComponent(r.photoId)}`;
    img.alt = "";
    img.loading = "lazy";
    root.append(img);
  } else {
    root.append(el("div", "ss-pop-band", c.emoji, { background: `linear-gradient(135deg, ${c.color}, ${c.color}aa)` }));
  }

  const body = el("div", "ss-pop-body");
  body.append(el("p", "ss-pop-kicker", `${c.emoji} ${ctx.cat(r.category)} · ${ctx.sub(r.subtype)}`, { color: c.color }));
  body.append(el("p", "ss-pop-title", r.title));

  const pills = el("div", "ss-pop-pills");
  pills.append(el("span", "ss-pop-pill", ctx.state(r.state), { background: STATE_COLOR[r.state] }));
  if (r.severity === 3) pills.append(el("span", "ss-pop-pill", `⚠ ${ctx.sev(3)}`, { background: "#be123c" }));
  else pills.append(el("span", "ss-pop-pill is-soft", ctx.sev(r.severity)));
  body.append(pills);

  const sourced = !!r.sourceUrl;
  if (r.status !== "resolved" && !sourced) {
    const due = r.createdAt + c.slaHours * 3600_000 - Date.now();
    body.append(
      el("p", `ss-pop-row ${due < 0 ? "is-late" : ""}`, due < 0 ? `⏱ ${ctx.t("rd.overdue", { t: ctx.duration(-due) })}` : `⏱ ${ctx.t("rd.dueIn", { t: ctx.duration(due) })}`),
    );
  }
  if (sourced) {
    // Reported publicly (news / official list), not by a resident: say where it came from.
    body.append(el("p", "ss-pop-row is-dept", `📰 ${ctx.t("pop.source", { name: r.sourceName })} · ${ctx.timeAgo(r.createdAt)}`));
  } else {
    body.append(el("p", "ss-pop-row", `👤 ${ctx.t("pop.by", { name: r.reporterName ?? "Neighbour" })} · ${ctx.timeAgo(r.createdAt)}`));
  }
  if (r.address || r.locality) body.append(el("p", "ss-pop-row", `📍 ${[r.address, r.locality].filter(Boolean).join(", ")}`));
  if (sourced) body.append(el("p", "ss-pop-row", `ℹ️ ${ctx.t("pop.approx")}`));
  body.append(el("p", "ss-pop-row", `👥 ${ctx.t("pop.confirm", { n: r.confirms, m: r.denies })}`));
  const d = ctx.dept(r);
  if (d) body.append(el("p", "ss-pop-row is-dept", `🏛 ${d.name}${d.phone ? ` · ${d.phone}` : ""}`));

  const a = el("a", "ss-pop-btn", `${ctx.t("pop.open")} →`);
  a.href = `/reports/${encodeURIComponent(r.id)}`;
  body.append(a);
  root.append(body);
  return root;
}

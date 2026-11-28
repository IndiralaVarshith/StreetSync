import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { db, schema } from "./db";
import { CATEGORY_MAP } from "./categories";
import type { ReportRow } from "./reports";
import { signPurpose } from "./session";

/**
 * Email alerts to departments. Works with any free SMTP account
 * (e.g. Gmail with an App Password, or Brevo's free plan). If SMTP isn't
 * configured, alerts are logged as "skipped" and the app keeps working;
 * the report page then offers a one-tap "email them yourself" link.
 */
let transporter: Transporter | null | undefined;
function getTransporter() {
  if (transporter !== undefined) return transporter;
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  transporter =
    SMTP_HOST && SMTP_USER && SMTP_PASS
      ? nodemailer.createTransport({
          host: SMTP_HOST,
          port: Number(SMTP_PORT ?? 587),
          secure: Number(SMTP_PORT) === 465,
          auth: { user: SMTP_USER, pass: SMTP_PASS },
        })
      : null;
  return transporter;
}

export const emailEnabled = () => !!getTransporter();

export function appUrl() {
  return (process.env.APP_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")).replace(/\/$/, "");
}

export function alertText(r: ReportRow, reason: "new" | "reopened") {
  const c = CATEGORY_MAP[r.category];
  const sub = c.subtypes.find((s) => s.key === r.subtype)?.label ?? r.subtype;
  const link = `${appUrl()}/reports/${r.id}`;
  const subject = `[StreetSync] ${reason === "reopened" ? "REOPENED: " : ""}${c.label}: ${r.title}`;
  const body = [
    `A resident has ${reason === "reopened" ? "reopened" : "reported"} a problem your department handles.`,
    "",
    `Type:      ${c.label} – ${sub}`,
    `Severity:  ${["", "Minor", "Medium", "Dangerous"][r.severity]}`,
    `Location:  ${r.address || "(no address)"}${r.locality ? `, ${r.locality}` : ""}`,
    `Map:       https://www.google.com/maps?q=${r.lat},${r.lng}`,
    `Target:    fix within ${c.slaHours} hours`,
    "",
    r.description ? `Details:   ${r.description}\n` : "",
    `Photos, neighbour confirmations and the full timeline:`,
    link,
    "",
    `Please mark it "Work started" and "Fixed" (with an after-photo) on your StreetSync authority dashboard: ${appUrl()}/authority`,
  ].join("\n");
  return { subject, body, link };
}

/** Emails every department responsible for this report's issue type and logs the result. */
export async function notifyDepartments(r: ReportRow, reason: "new" | "reopened" = "new") {
  // Only departments an admin has switched alerts on for, and that have an email address.
  const depts = (await db.select().from(schema.departments)).filter((d) => d.notify && d.email && d.categories.split(",").includes(r.category));
  if (!depts.length) return;
  const t = getTransporter();
  const { subject, body } = alertText(r, reason);
  await Promise.all(
    depts.map(async (d) => {
      let status: "sent" | "failed" | "skipped" = "skipped";
      let error: string | null = null;
      if (t) {
        try {
          await t.sendMail({ from: process.env.MAIL_FROM ?? process.env.SMTP_USER, to: d.email, subject, text: body });
          status = "sent";
        } catch (e) {
          status = "failed";
          error = (e as Error).message.slice(0, 300);
          console.error("Alert email failed", error);
        }
      }
      await db.insert(schema.notifications).values({
        id: crypto.randomUUID(),
        reportId: r.id,
        departmentId: d.id,
        email: d.email,
        status,
        error,
        createdAt: Date.now(),
      });
    }),
  );
}

/** Sends a "confirm your email" link (needed before official/admin powers are granted). */
export async function sendVerificationEmail(userId: string, email: string, name: string) {
  const t = getTransporter();
  if (!t) return false;
  const token = await signPurpose(userId, "verify-email", "2d");
  const link = `${appUrl()}/api/auth/verify?token=${encodeURIComponent(token)}`;
  try {
    await t.sendMail({
      from: process.env.MAIL_FROM ?? process.env.SMTP_USER,
      to: email,
      subject: "Confirm your StreetSync email",
      text: `Hi ${name.replace(/[\r\n]/g, " ")},\n\nConfirm your email address by opening this link (valid for 2 days):\n${link}\n\nIf you didn't create a StreetSync account, ignore this email.`,
    });
    return true;
  } catch (e) {
    console.error("Verification email failed", (e as Error).message);
    return false;
  }
}

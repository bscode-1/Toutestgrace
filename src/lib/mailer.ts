import nodemailer, { type Transporter } from "nodemailer";

let transport: Transporter | null = null;

function getTransport() {
  if (transport) return transport;
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) throw new Error("GMAIL_USER / GMAIL_APP_PASSWORD are not set");
  transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
  });
  return transport;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function sendCodeEmail(opts: {
  to: string;
  name: string;
  code: string;
  purpose: "LOGIN" | "ENABLE";
  lang: string;
}) {
  const fr = opts.lang === "fr";
  const subject = fr ? `${opts.code} est votre code TIMS B` : `${opts.code} is your TIMS B code`;
  const hello = fr ? `Bonjour ${opts.name},` : `Hi ${opts.name},`;
  const intro =
    opts.purpose === "ENABLE"
      ? fr ? "Utilisez ce code pour activer la vérification en deux étapes." : "Use this code to turn on two-step verification."
      : fr ? "Utilisez ce code pour terminer votre connexion." : "Use this code to finish signing in.";
  const expires = fr ? "Ce code expire dans 10 minutes." : "This code expires in 10 minutes.";
  const ignore = fr
    ? "Si ce n'est pas vous, ignorez cet e-mail et changez votre mot de passe."
    : "If this wasn't you, ignore this email and change your password.";

  const text = `${hello}\n\n${intro}\n\n${opts.code}\n\n${expires}\n${ignore}`;
  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:420px;margin:0 auto;padding:24px;color:#0f172a">
    <p style="font-size:18px;font-weight:700;margin:0 0 16px">TIMS B</p>
    <p style="margin:0 0 8px">${esc(hello)}</p>
    <p style="margin:0 0 20px;color:#475569">${esc(intro)}</p>
    <p style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;background:#f1f5f9;border-radius:12px;padding:16px;margin:0 0 20px">${opts.code}</p>
    <p style="margin:0 0 4px;color:#475569;font-size:13px">${esc(expires)}</p>
    <p style="margin:0;color:#94a3b8;font-size:12px">${esc(ignore)}</p>
  </div>`;

  await getTransport().sendMail({
    from: `"TIMS B" <${process.env.GMAIL_USER}>`,
    to: opts.to,
    subject,
    text,
    html,
  });
}


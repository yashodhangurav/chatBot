import nodemailer from 'nodemailer';

function getFromAddress() {
  return (process.env.EMAIL_FROM || 'YINDRA <no-reply@yindra.local>').trim();
}

export function isEmailProviderConfigured() {
  const hasSmtp = Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
  const hasApiKey = Boolean(process.env.EMAIL_PROVIDER_API_KEY?.trim());
  return hasSmtp || hasApiKey;
}

export async function sendTransactionalEmail({ to, subject, text, html }) {
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const apiKey = process.env.EMAIL_PROVIDER_API_KEY?.trim();
  const from = getFromAddress();

  if (smtpHost && smtpUser && smtpPass) {
    const port = Number(process.env.SMTP_PORT || '587');
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number.isFinite(port) ? port : 587,
      secure: port === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({ from, to, subject, text, html });
    return { delivered: true, mode: 'smtp' };
  }

  if (apiKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Transactional email provider failed (${res.status}): ${detail.slice(0, 160)}`);
    }

    return { delivered: true, mode: 'resend' };
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Email provider is not configured for production password reset delivery.');
  }

  console.info(
    `[Email Dev Fallback] Email delivery skipped (no SMTP/EMAIL_PROVIDER_API_KEY configured). Recipient=${to} Subject="${subject}"`
  );
  return { delivered: false, mode: 'dev-console-fallback' };
}

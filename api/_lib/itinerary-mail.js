// Dedicated opt-in SMTP transport. Other Brevo API integrations are untouched.
const HOST = 'smtp-relay.brevo.com';
function mailError(code) { return Object.assign(new Error(code), { code }); }

export function itineraryTransport(env = process.env) {
  const selected = String(env.BREVO_ITINERARY_TRANSPORT || 'api').trim().toLowerCase();
  if (selected !== 'smtp' && selected !== 'api') throw mailError('EMAIL_NOT_CONFIGURED');
  return selected;
}

export function smtpConfig(env = process.env, prefix = 'BREVO_ITINERARY') {
  const user = String(env[prefix + '_SMTP_USER'] || '').trim();
  const pass = String(env[prefix + '_SMTP_KEY'] || '').trim();
  if (!user || !pass) throw mailError('EMAIL_NOT_CONFIGURED');
  return {
    host: HOST, port: 587, secure: false, requireTLS: true,
    tls: { servername: HOST, minVersion: 'TLSv1.2', rejectUnauthorized: true },
    auth: { user, pass }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 25000,
    logger: false, debug: false, disableFileAccess: true, disableUrlAccess: true
  };
}

export function buildSMTPMessage(payload, senderEmail, senderName) {
  return {
    from: { address: senderEmail, name: senderName },
    to: payload.to.map(recipient => ({ address: recipient.email, name: recipient.name || '' })),
    subject: payload.subject,
    ...(payload.replyTo && { replyTo: payload.replyTo.email }),
    text: payload.textContent,
    html: payload.htmlContent,
    attachments: (payload.attachment || []).map(file => ({
      filename: file.name,
      content: Buffer.from(file.content, 'base64'),
      contentType: file.name.toLowerCase().endsWith('.xlsx')
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'application/pdf'
    })),
    disableFileAccess: true, disableUrlAccess: true
  };
}

export async function sendItineraryMail(payload, senderEmail, apiSend, {env = process.env, createTransport} = {}) {
  if (itineraryTransport(env) === 'api') return apiSend(payload, senderEmail);
  // SMTP is deliberately selected, not a fallback after an ambiguous API failure.
  // This avoids duplicate deliveries and keeps the API authorization policy intact.
  return sendSmtpMail(payload, senderEmail, {env, createTransport});
}

export async function sendSmtpMail(payload, senderEmail, {env = process.env, prefix, createTransport} = {}) {
  const config = smtpConfig(env, prefix);
  try {
    const factory = createTransport || (await import('nodemailer')).default.createTransport;
    const transporter = factory(config);
    try {
      const result = await transporter.sendMail(buildSMTPMessage(payload, senderEmail,
        String(env.BREVO_SENDER_NAME || 'I Travel By My Own').trim().slice(0, 70)));
      if (!Array.isArray(result.accepted) || !result.accepted.length || result.rejected?.length)
        throw mailError('EMAIL_PROVIDER_FAILED');
      return { messageId: result.messageId || null };
    } finally { transporter.close?.(); }
  } catch (error) {
    // SMTP errors may contain recipient or credentials; log only a bounded provider code.
    console.error('ITBMO SMTP delivery failed', {
      code: ['EAUTH','ECONNECTION','ETIMEDOUT','ESOCKET','EENVELOPE','EMESSAGE','EMAIL_PROVIDER_FAILED'].includes(error?.code) ? error.code : 'SMTP_ERROR',
      responseCode: Number.isInteger(error?.responseCode) ? error.responseCode : undefined
    });
    throw mailError('EMAIL_PROVIDER_FAILED');
  }
}

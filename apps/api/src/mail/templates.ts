export interface MailContent {
  subject: string;
  text: string;
  html: string;
}

type Locale = 'en' | 'es';

function pick(locale: string | null | undefined): Locale {
  return locale && locale.toLowerCase().startsWith('es') ? 'es' : 'en';
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Shared shell: keeps the brand look and stays readable on small screens. */
function layout(input: { title: string; body: string; ctaLabel?: string; ctaUrl?: string; footer: string }): string {
  const button =
    input.ctaUrl && input.ctaLabel
      ? `<p style="margin:24px 0"><a href="${escapeHtml(input.ctaUrl)}" style="display:inline-block;background:#6d28d9;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">${escapeHtml(input.ctaLabel)}</a></p>
         <p style="font-size:12px;color:#6b7280;word-break:break-all">${escapeHtml(input.ctaUrl)}</p>`
      : '';
  return `<!doctype html>
<html>
  <body style="margin:0;background:#f5f3ff;font-family:Arial,Helvetica,sans-serif;color:#111827">
    <div style="max-width:560px;margin:0 auto;padding:24px">
      <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;padding:28px">
        <p style="margin:0 0 16px;font-size:14px;font-weight:700;color:#6d28d9">♟ Shatria</p>
        <h1 style="margin:0 0 12px;font-size:22px">${escapeHtml(input.title)}</h1>
        <div style="font-size:15px;line-height:1.6">${input.body}</div>
        ${button}
      </div>
      <p style="font-size:12px;color:#6b7280;margin:16px 4px">${escapeHtml(input.footer)}</p>
    </div>
  </body>
</html>`;
}

export function verificationEmail(input: { locale?: string | null; displayName: string; url: string }): MailContent {
  const es = pick(input.locale) === 'es';
  const name = input.displayName || (es ? 'jugador' : 'player');
  const title = es ? 'Verifica tu correo' : 'Verify your email';
  const intro = es
    ? `Hola ${name}, confirma que este correo es tuyo para activar tu cuenta de Shatria. El enlace vence en 24 horas y solo se puede usar una vez.`
    : `Hi ${name}, confirm this address to activate your Shatria account. The link expires in 24 hours and works only once.`;
  const cta = es ? 'Verificar correo' : 'Verify email';
  const footer = es
    ? 'Si no creaste esta cuenta, ignora este correo.'
    : 'If you did not create this account, ignore this email.';
  return {
    subject: es ? 'Verifica tu correo — Shatria' : 'Verify your email — Shatria',
    text: `${intro}\n\n${cta}: ${input.url}\n\n${footer}`,
    html: layout({
      title,
      body: `<p>${escapeHtml(intro)}</p>`,
      ctaLabel: cta,
      ctaUrl: input.url,
      footer,
    }),
  };
}

export function passwordResetEmail(input: { locale?: string | null; displayName: string; url: string }): MailContent {
  const es = pick(input.locale) === 'es';
  const name = input.displayName || (es ? 'jugador' : 'player');
  const title = es ? 'Restablece tu contraseña' : 'Reset your password';
  const intro = es
    ? `Hola ${name}, pediste cambiar tu contraseña. El enlace vence en 1 hora y solo se puede usar una vez.`
    : `Hi ${name}, you asked to change your password. The link expires in 1 hour and works only once.`;
  const cta = es ? 'Elegir contraseña nueva' : 'Choose a new password';
  const footer = es
    ? 'Si no hiciste esta solicitud, ignora este correo. Tu contraseña no cambia.'
    : 'If you did not ask for this, ignore this email. Your password stays the same.';
  return {
    subject: es ? 'Restablece tu contraseña — Shatria' : 'Reset your password — Shatria',
    text: `${intro}\n\n${cta}: ${input.url}\n\n${footer}`,
    html: layout({
      title,
      body: `<p>${escapeHtml(intro)}</p>`,
      ctaLabel: cta,
      ctaUrl: input.url,
      footer,
    }),
  };
}

/** Sent to the NEW address: the link proves the person can read that mailbox. */
export function emailChangeEmail(input: {
  locale?: string | null;
  displayName: string;
  url: string;
  newEmail: string;
}): MailContent {
  const es = pick(input.locale) === 'es';
  const name = input.displayName || (es ? 'jugador' : 'player');
  const title = es ? 'Confirma tu nuevo correo' : 'Confirm your new email';
  const intro = es
    ? `Hola ${name}, pediste usar ${input.newEmail} en tu cuenta de Shatria. Abre el enlace para confirmarlo. Vence en 24 horas y solo se puede usar una vez. Hasta entonces tu correo actual sigue siendo el válido.`
    : `Hi ${name}, you asked to use ${input.newEmail} for your Shatria account. Open the link to confirm it. It expires in 24 hours and works only once. Until then your current address stays the valid one.`;
  const cta = es ? 'Confirmar correo' : 'Confirm email';
  const footer = es
    ? 'Si no hiciste esta solicitud, ignora este correo. Tu cuenta no cambia.'
    : 'If you did not ask for this, ignore this email. Your account stays the same.';
  return {
    subject: es ? 'Confirma tu nuevo correo — Shatria' : 'Confirm your new email — Shatria',
    text: `${intro}\n\n${cta}: ${input.url}\n\n${footer}`,
    html: layout({
      title,
      body: `<p>${escapeHtml(intro)}</p>`,
      ctaLabel: cta,
      ctaUrl: input.url,
      footer,
    }),
  };
}

/** Sent to the OLD address: warning that a change was requested. */
export function emailChangedNoticeEmail(input: {
  locale?: string | null;
  displayName: string;
  newEmail: string;
}): MailContent {
  const es = pick(input.locale) === 'es';
  const name = input.displayName || (es ? 'jugador' : 'player');
  const title = es ? 'Se pidió cambiar tu correo' : 'A change of email was requested';
  const body = es
    ? `Hola ${name}, alguien pidió mover tu cuenta de Shatria a ${input.newEmail}. El cambio solo ocurre si se abre el enlace enviado a esa dirección. Si no fuiste tú, cambia tu contraseña ahora.`
    : `Hi ${name}, someone asked to move your Shatria account to ${input.newEmail}. The change happens only if the link sent to that address is opened. If this was not you, change your password now.`;
  const footer = es ? 'Aviso de seguridad de Shatria.' : 'Shatria security notice.';
  return {
    subject: es ? 'Se pidió cambiar tu correo — Shatria' : 'A change of email was requested — Shatria',
    text: `${body}\n\n${footer}`,
    html: layout({ title, body: `<p>${escapeHtml(body)}</p>`, footer }),
  };
}

export function passwordChangedEmail(input: { locale?: string | null; displayName: string }): MailContent {
  const es = pick(input.locale) === 'es';
  const name = input.displayName || (es ? 'jugador' : 'player');
  const title = es ? 'Tu contraseña cambió' : 'Your password changed';
  const body = es
    ? `Hola ${name}, tu contraseña de Shatria se cambió. Por seguridad, cerramos las demás sesiones. Si no fuiste tú, recupera tu cuenta de inmediato.`
    : `Hi ${name}, your Shatria password was changed. For safety, we closed your other sessions. If this was not you, recover your account now.`;
  const footer = es ? 'Aviso de seguridad de Shatria.' : 'Shatria security notice.';
  return {
    subject: es ? 'Tu contraseña cambió — Shatria' : 'Your password changed — Shatria',
    text: `${body}\n\n${footer}`,
    html: layout({ title, body: `<p>${escapeHtml(body)}</p>`, footer }),
  };
}

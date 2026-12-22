import { Injectable, Logger } from '@nestjs/common';
import type { Transporter } from 'nodemailer';
import { ApiError } from '../common/api-error';
import type { MailContent } from './templates';

export interface MailMessage extends MailContent {
  to: string;
}

/**
 * Transactional mail, phase 2.
 *
 * `MAIL_DRIVER=smtp` sends through SMTP (any provider) with the
 * `SMTP_*` / `MAIL_FROM` variables. `MAIL_DRIVER=log` (default) prints the
 * message to the server log so local development works without a provider.
 * A production deployment with the log driver refuses to send: the operator
 * must configure real delivery instead of silently dropping account mail.
 *
 * Phase 9 replaces this with the full template, queue and delivery system.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger('Mail');
  private transport: Transporter | null = null;
  private readonly driver = (process.env.MAIL_DRIVER || 'log').toLowerCase();
  private readonly from = process.env.MAIL_FROM || 'Shatria <no-reply@shatria.local>';

  async send(message: MailMessage): Promise<void> {
    if (this.driver === 'smtp') {
      await this.smtp().sendMail({
        from: this.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
      return;
    }

    if (process.env.NODE_ENV === 'production') {
      throw new ApiError(503, 'mail_unavailable', 'Email delivery is not configured.');
    }

    // Development only: the log is how a developer gets the verification link.
    this.logger.log(`[mail:log] to=${message.to} subject="${message.subject}"\n${message.text}`);
  }

  private smtp(): Transporter {
    if (this.transport) return this.transport;
    // Lazy require keeps the module load fast when SMTP is not used.
    const nodemailer = require('nodemailer') as typeof import('nodemailer');
    this.transport = process.env.SMTP_URL
      ? nodemailer.createTransport(process.env.SMTP_URL)
      : nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT ?? 587),
          secure: process.env.SMTP_SECURE === 'true',
          auth:
            process.env.SMTP_USER && process.env.SMTP_PASS
              ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
              : undefined,
        });
    return this.transport;
  }
}

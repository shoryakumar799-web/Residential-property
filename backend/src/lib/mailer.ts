import nodemailer, { type Transporter } from 'nodemailer';
import { env, isTest } from '../config/env';
import { logger } from './logger';

/** In tests, emails are captured here instead of being sent. */
export const testOutbox: { to: string; subject: string; text: string }[] = [];
let transporter: Transporter | undefined;

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  if (isTest) {
    testOutbox.push({ to, subject, text });
    return;
  }
  if (!env.SMTP_HOST) {
    logger.info({ to, subject, text }, '[mail:dev] SMTP not configured, printing instead');
    return;
  }
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  await transporter.sendMail({ from: env.MAIL_FROM, to, subject, text });
}

/** Mail must never break the request that triggered it. */
export const sendMailSafe = (to: string, subject: string, text: string) =>
  sendMail(to, subject, text).catch((err) => logger.error({ err, to, subject }, 'mail failed'));

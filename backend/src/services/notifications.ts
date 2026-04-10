import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { pool } from '../db/pool.js';

const transporter =
  env.MAIL_TRANSPORT === 'stream'
    ? nodemailer.createTransport({ streamTransport: true, newline: 'unix' })
    : nodemailer.createTransport({
        sendmail: true,
        newline: 'unix',
        path: '/usr/sbin/sendmail',
      });

export async function createNotification(userId: string, type: string, title: string, message: string, metadata: object = {}) {
  await pool.query(
    `INSERT INTO notifications (user_id, type, title, message, metadata)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [userId, type, title, message, JSON.stringify(metadata)],
  );
}

export async function sendEmail(to: string, subject: string, text: string) {
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    text,
  });
}

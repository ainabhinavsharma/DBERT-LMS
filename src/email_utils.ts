/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import nodemailer from 'nodemailer';
import * as config from './config.ts';
import { getDb, nowstr } from './db.ts';

const transporter = nodemailer.createTransport({
  host: config.SMTP_HOST,
  port: config.SMTP_PORT,
  secure: config.SMTP_PORT === 465,
  auth: {
    user: config.SMTP_USER,
    pass: config.SMTP_PASS,
  },
});

async function logEmail(email: string, name: string, subject: string, success: boolean) {
  const db = getDb();
  db.prepare('INSERT INTO email_log (timestamp, email, name, subject, email_sent) VALUES (?, ?, ?, ?, ?)')
    .run(nowstr(), email, name, subject, success ? 'YES' : 'NO');
}

export async function sendEmail(to: string, subject: string, body: string, name: string = '') {
  try {
    const info = await transporter.sendMail({
      from: `"${config.FROM_NAME}" <${config.FROM_EMAIL}>`,
      to,
      subject,
      html: body,
    });
    await logEmail(to, name, subject, true);
    return info;
  } catch (error) {
    console.error('Email Error:', error);
    await logEmail(to, name, subject, false);
    return null;
  }
}

export async function sendApplicationReceivedEmail(name: string, toEmail: string, domain: string) {
  const body = `
    <h1>Hello ${name},</h1>
    <p>We have received your application for the <b>${domain}</b> internship.</p>
    <p>Our team will review it and get back to you soon.</p>
  `;
  return sendEmail(toEmail, `Application Received - ${domain}`, body, name);
}

export async function sendStatusUpdateEmail(name: string, toEmail: string, domain: string, status: string, note: string = '') {
  const body = `
    <h1>Update on your Application</h1>
    <p>Hi ${name}, your application for <b>${domain}</b> has been updated to: <b>${status}</b>.</p>
    ${note ? `<p><b>Mentor Note:</b> ${note}</p>` : ''}
  `;
  return sendEmail(toEmail, `Application Status Update - ${domain}`, body, name);
}

export async function sendEnrollmentConfirmationEmail(name: string, toEmail: string, domain: string) {
  const body = `
    <h1>Enrollment Confirmed!</h1>
    <p>Welcome aboard, ${name}! Your enrollment for the <b>${domain}</b> batch starting ${config.BATCH_LABEL} is confirmed.</p>
  `;
  return sendEmail(toEmail, `Enrollment Confirmed - ${domain}`, body, name);
}

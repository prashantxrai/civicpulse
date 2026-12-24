import crypto from 'node:crypto';
import { saveEmailOutboxPg } from './pgStore';

export async function dispatchTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ id: string; provider: 'resend' | 'postgres-outbox'; status: string }> {
  const id = `mail-${crypto.randomUUID().slice(0, 8)}`;
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim() || 'CivicPulse Alerts <onboarding@resend.dev>';

  if (resendKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          from,
          to: [params.to],
          subject: params.subject,
          text: params.text,
        }),
      });
      if (res.ok) {
        await saveEmailOutboxPg({
          id,
          recipient: params.to,
          subject: params.subject,
          body: params.text,
          provider: 'resend',
          status: 'delivered',
        });
        return { id, provider: 'resend', status: 'delivered' };
      }
    } catch {
      // fall through to Postgres outbox audit log
    }
  }

  await saveEmailOutboxPg({
    id,
    recipient: params.to,
    subject: params.subject,
    body: params.text,
    provider: 'postgres-outbox',
    status: 'queued_audit',
  });
  return { id, provider: 'postgres-outbox', status: 'queued_audit' };
}

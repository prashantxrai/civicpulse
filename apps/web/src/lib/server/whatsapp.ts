/**
 * Outbound Meta WhatsApp Cloud API notification helper (two-way status push-back).
 * Activates automatically when WHATSAPP_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID are set.
 */
export async function sendWhatsAppStatusPush(params: {
  toPhone?: string | null;
  ticketCode: string;
  title: string;
  status: string;
  reportUrl: string;
}): Promise<{ sent: boolean; mode: 'cloud_api' | 'preview' }> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const cleanTo = (params.toPhone || '').replace(/\D/g, '');

  if (!token || !phoneId || cleanTo.length < 10) {
    return { sent: false, mode: 'preview' };
  }

  try {
    const body = {
      messaging_product: 'whatsapp',
      to: cleanTo,
      type: 'text',
      text: {
        body: [
          `CivicPulse Update · ${params.ticketCode}`,
          `Issue: ${params.title}`,
          `Status: ${params.status.replace(/_/g, ' ').toUpperCase()}`,
          `Verify before/after proof: ${params.reportUrl}`,
        ].join('\n'),
      },
    };
    const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify(body),
    });
    return { sent: res.ok, mode: 'cloud_api' };
  } catch {
    return { sent: false, mode: 'cloud_api' };
  }
}

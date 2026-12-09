import { env } from '../config/env';
import { AppError } from './errors';

const OTP_URL = 'https://control.msg91.com/api/v5/otp';

function configuration() {
  if (!env.MSG91_AUTH_KEY || !env.MSG91_TEMPLATE_ID) {
    throw new AppError(503, 'OTP_PROVIDER_NOT_CONFIGURED', 'Mobile verification is temporarily unavailable.');
  }
  return { authKey: env.MSG91_AUTH_KEY, templateId: env.MSG91_TEMPLATE_ID };
}

async function responseBody(response: Response) {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new AppError(502, 'OTP_PROVIDER_FAILED', 'Mobile verification could not be completed.');
  }
  if (!body || typeof body !== 'object' || !('type' in body) || typeof body.type !== 'string') {
    throw new AppError(502, 'OTP_PROVIDER_FAILED', 'Mobile verification could not be completed.');
  }
  const payload = body as { type: string };
  if (!response.ok || payload.type.toLowerCase() === 'error') {
    throw new AppError(502, 'OTP_PROVIDER_FAILED', 'Mobile verification could not be completed.');
  }
  return payload;
}

export const msg91OtpProvider = {
  assertConfigured() {
    configuration();
  },

  async request(phone: string) {
    const { authKey, templateId } = configuration();
    const url = new URL(OTP_URL);
    url.searchParams.set('template_id', templateId);
    url.searchParams.set('mobile', phone.replace(/\D/g, ''));
    url.searchParams.set('otp_length', '6');
    url.searchParams.set('otp_expiry', '5');
    await responseBody(
      await fetch(url, {
        method: 'POST',
        headers: { authkey: authKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
    );
  },

  async verify(phone: string, otp: string) {
    const { authKey } = configuration();
    const url = new URL(`${OTP_URL}/verify`);
    url.searchParams.set('mobile', phone.replace(/\D/g, ''));
    url.searchParams.set('otp', otp);
    const payload = await responseBody(await fetch(url, { headers: { authkey: authKey } }));
    return payload.type?.toLowerCase() === 'success';
  },
};

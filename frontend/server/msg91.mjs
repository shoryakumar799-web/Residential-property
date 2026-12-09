import { HttpError } from './httpUtils.mjs';

const MSG91_API = 'https://control.msg91.com/api/v5/otp';

function providerConfig() {
  const authKey = process.env.MSG91_AUTH_KEY?.trim();
  const templateId = process.env.MSG91_TEMPLATE_ID?.trim();
  if (!authKey || !templateId) {
    throw new HttpError(
      503,
      'OTP_PROVIDER_NOT_CONFIGURED',
      'Phone verification is temporarily unavailable. Please contact the site administrator.'
    );
  }
  return { authKey, templateId };
}

async function readProviderResponse(response) {
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    // MSG91 responses may be empty; the HTTP status remains authoritative.
  }
  if (!payload || typeof payload !== 'object') payload = {};
  if (!response.ok || String(payload.type || '').toLowerCase() === 'error') {
    throw new HttpError(502, 'OTP_PROVIDER_FAILED', 'Unable to verify your mobile number right now.');
  }
  return payload;
}

export const msg91OtpProvider = {
  async request(phone) {
    const { authKey, templateId } = providerConfig();
    const url = new URL(MSG91_API);
    url.searchParams.set('template_id', templateId);
    url.searchParams.set('mobile', phone.replace(/\D/g, ''));
    url.searchParams.set('otp_length', '6');
    url.searchParams.set('otp_expiry', '5');

    await readProviderResponse(
      await fetch(url, {
        method: 'POST',
        headers: { authkey: authKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
    );
  },

  async verify(phone, otp) {
    const { authKey } = providerConfig();
    const url = new URL(`${MSG91_API}/verify`);
    url.searchParams.set('mobile', phone.replace(/\D/g, ''));
    url.searchParams.set('otp', otp);
    const payload = await readProviderResponse(
      await fetch(url, { headers: { authkey: authKey } })
    );
    return String(payload.type || '').toLowerCase() === 'success';
  },
};

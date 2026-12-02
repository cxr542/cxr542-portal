import { createHmac, timingSafeEqual } from 'node:crypto';
import { JWT, OAuth2Client } from 'google-auth-library';
import { buildLedger, LedgerFormatError, ledgerRanges } from '../lib/todayShoesLedger.mjs';
import { liveDataDenial } from '../server/portalMode.js';

const cookieName = '__Host-today-shoes';
const sessionSeconds = 8 * 60 * 60;
const googleLogin = new OAuth2Client();

function cookie(value, age) {
  return `${cookieName}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
}

function sign(value, secret) {
  return createHmac('sha256', secret).update(value).digest('hex');
}

function validSession(header, config) {
  const token = header?.split(';').map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`));
  const match = token?.slice(cookieName.length + 1).match(/^(\d{10})\.([a-f0-9]{64})$/);
  if (!match) return false;
  const [, expires, signature] = match;
  if (Number(expires) <= Math.floor(Date.now() / 1000)) return false;
  const expected = sign(`${expires}.${config.owner}`, config.secret);
  return timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'));
}

function isOwner(identity, ownerSub, ownerEmail) {
  if (ownerSub) return identity?.sub === ownerSub;
  const email = identity?.email?.toLowerCase();
  return Boolean(identity?.email_verified && email === ownerEmail && (email.endsWith('@gmail.com') || identity.hd));
}

function loadConfiguration() {
  const clientId = process.env.TODAY_SHOES_GOOGLE_CLIENT_ID;
  const ownerSub = process.env.TODAY_SHOES_OWNER_SUB;
  const ownerEmail = process.env.TODAY_SHOES_OWNER_EMAIL?.trim().toLowerCase();
  const secret = process.env.TODAY_SHOES_SESSION_SECRET;
  const spreadsheetId = process.env.TODAY_SHOES_SPREADSHEET_ID;
  const serviceEmail = process.env.TODAY_SHOES_SERVICE_EMAIL;
  const serviceKey = process.env.TODAY_SHOES_SERVICE_KEY;
  const owner = ownerSub || ownerEmail;
  if (!clientId || !secret || secret.length < 32 || !owner || !/^[\w-]+$/.test(spreadsheetId ?? '') || !serviceEmail || !serviceKey) {
    return null;
  }
  return { clientId, owner, ownerSub, ownerEmail, secret, spreadsheetId, serviceEmail, serviceKey };
}

let sheetsClient;

async function readLedger(config) {
  sheetsClient ??= new JWT({
    email: config.serviceEmail,
    key: config.serviceKey.replaceAll('\\n', '\n'),
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  });
  const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/edit`;
  const url = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${config.spreadsheetId}/values:batchGet`);
  for (const range of ledgerRanges) url.searchParams.append('ranges', range);
  url.searchParams.set('valueRenderOption', 'UNFORMATTED_VALUE');
  url.searchParams.set('dateTimeRenderOption', 'SERIAL_NUMBER');
  const { data } = await sheetsClient.request({ url: url.href, timeout: 8000 });
  return { ...buildLedger(data.valueRanges), spreadsheetUrl, fetchedAt: new Date().toISOString() };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const denial = liveDataDenial();
  if (denial) return res.status(denial.status).json({ error: denial.code });
  const { method, headers } = req;
  if (!['GET', 'POST', 'DELETE'].includes(method)) {
    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  const config = loadConfiguration();
  if (!config) return res.status(503).json({ error: 'not_configured' });

  if (method === 'GET') {
    if (!validSession(headers.cookie, config)) {
      return res.status(401).json({ error: 'sign_in_required', clientId: config.clientId });
    }
    try {
      return res.status(200).json(await readLedger(config));
    } catch (error) {
      if (error instanceof LedgerFormatError) {
        return res.status(502).json({ error: 'invalid_sheet', message: error.message });
      }
      console.error('today-shoes: Sheets read failed', error?.response?.status ?? error?.code ?? 'unknown');
      return res.status(502).json({ error: 'sheet_unavailable' });
    }
  }

  const httpsOrigin = `https://${headers.host}`;
  const localOrigin = /^localhost(?::\d+)?$/.test(headers.host ?? '') ? `http://${headers.host}` : null;
  if (headers.origin !== httpsOrigin && (!localOrigin || headers.origin !== localOrigin)) {
    return res.status(403).json({ error: 'invalid_origin' });
  }

  if (method === 'DELETE') {
    res.setHeader('Set-Cookie', cookie('', 0));
    return res.status(200).json({ signedOut: true });
  }

  const credential = req.body?.credential;
  if (typeof credential !== 'string' || !credential || credential.length > 8192) {
    return res.status(400).json({ error: 'invalid_credential' });
  }

  let identity;
  try {
    const ticket = await googleLogin.verifyIdToken({ idToken: credential, audience: config.clientId });
    identity = ticket.getPayload();
  } catch {
    return res.status(401).json({ error: 'invalid_credential' });
  }
  if (!isOwner(identity, config.ownerSub, config.ownerEmail)) {
    return res.status(403).json({ error: 'account_not_allowed' });
  }

  const expires = Math.floor(Date.now() / 1000) + sessionSeconds;
  const signature = sign(`${expires}.${config.owner}`, config.secret);
  res.setHeader('Set-Cookie', cookie(`${expires}.${signature}`, sessionSeconds));
  return res.status(200).json({ signedIn: true });
}

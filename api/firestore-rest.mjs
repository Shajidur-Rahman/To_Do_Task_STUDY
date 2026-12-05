import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIREBASE_CONFIG } from '../shared/chronos-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const AUTH_FILE_PATH = path.join(__dirname, '.chronos-auth.json');
const DEFAULT_SA_PATH = path.join(__dirname, 'service-account.json');

const PROJECT_ID = FIREBASE_CONFIG.projectId;
const API_KEY = FIREBASE_CONFIG.apiKey;
const FIRESTORE_ROOT = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const DOC_PREFIX = `projects/${PROJECT_ID}/databases/(default)/documents/`;

let tokenCache = {
  key: null,
  token: null,
  expiresAt: 0,
  uid: null,
  email: null,
  mode: null,
};

// ============================================================================
// AUTH STORAGE & OFFICIAL TOKEN EXCHANGE
// ============================================================================

export function readAuthConfig() {
  if (!fs.existsSync(AUTH_FILE_PATH)) return null;
  try {
    const raw = fs.readFileSync(AUTH_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearAuthConfig() {
  tokenCache = { key: null, token: null, expiresAt: 0, uid: null, email: null, mode: null };
  if (fs.existsSync(AUTH_FILE_PATH)) {
    fs.unlinkSync(AUTH_FILE_PATH);
    return true;
  }
  return false;
}

async function exchangeRefreshToken(refreshToken) {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });
  const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(API_KEY)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json?.error?.message || `HTTP ${res.status}`;
    throw new Error(`Firebase token refresh failed (${msg}). Re-pair from the PC Web Studio → Antigravity API.`);
  }
  return {
    idToken: json.id_token,
    refreshToken: json.refresh_token || refreshToken,
    uid: json.user_id,
    expiresInSec: Number(json.expires_in || 3600),
  };
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function exchangeServiceAccountToken(saPath) {
  const sa = JSON.parse(fs.readFileSync(saPath, 'utf8'));
  if (!sa.client_email || !sa.private_key) {
    throw new Error(`Invalid service account file at ${saPath}: missing client_email or private_key`);
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      sub: sa.client_email,
      aud: 'https://oauth2.googleapis.com/token',
      scope: 'https://www.googleapis.com/auth/datastore',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const unsigned = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = base64UrlEncode(signer.sign(sa.private_key));
  const assertion = `${unsigned}.${signature}`;

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Service account OAuth exchange failed: ${json.error_description || json.error || res.status}`);
  }
  return {
    accessToken: json.access_token,
    expiresInSec: Number(json.expires_in || 3600),
    clientEmail: sa.client_email,
  };
}

export async function saveAuthConfig({ uid = '', email = '', refreshToken }) {
  if (!refreshToken || !String(refreshToken).trim()) {
    throw new Error('Missing refreshToken. Sign in on the PC Web Studio and click "Antigravity API" to pair.');
  }
  const exchanged = await exchangeRefreshToken(String(refreshToken).trim());
  const finalUid = String(uid || exchanged.uid || '').trim();
  if (!finalUid) {
    throw new Error('Could not resolve Firebase UID from token exchange.');
  }
  const config = {
    uid: finalUid,
    email: String(email || '').trim(),
    refreshToken: exchanged.refreshToken,
    projectId: PROJECT_ID,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(AUTH_FILE_PATH, JSON.stringify(config, null, 2), { mode: 0o600 });
  try {
    fs.chmodSync(AUTH_FILE_PATH, 0o600);
  } catch {
    // Ignore on filesystems that do not support POSIX chmod
  }
  tokenCache = {
    key: `rt:${finalUid}`,
    token: exchanged.idToken,
    expiresAt: Date.now() + Math.max(60, exchanged.expiresInSec - 60) * 1000,
    uid: finalUid,
    email: config.email,
    mode: 'firebase_refresh_token',
  };
  return {
    authenticated: true,
    mode: 'firebase_refresh_token',
    uid: config.uid,
    email: config.email,
    projectId: PROJECT_ID,
    updatedAt: config.updatedAt,
  };
}

export function getAuthStatus() {
  const saved = readAuthConfig();
  const envSa = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  const saPath = envSa && fs.existsSync(envSa) ? envSa : fs.existsSync(DEFAULT_SA_PATH) ? DEFAULT_SA_PATH : null;

  if (saved?.refreshToken && saved?.uid) {
    return {
      authenticated: true,
      mode: 'firebase_refresh_token',
      uid: saved.uid,
      email: saved.email || null,
      projectId: PROJECT_ID,
      updatedAt: saved.updatedAt || null,
      authFile: AUTH_FILE_PATH,
    };
  }
  if (saPath) {
    const uid = process.env.CHRONOS_UID || saved?.uid || null;
    return {
      authenticated: Boolean(uid),
      mode: 'service_account',
      uid,
      email: saved?.email || null,
      projectId: PROJECT_ID,
      serviceAccountPath: saPath,
      note: uid ? null : 'Set CHRONOS_UID env var to target your user document.',
    };
  }
  return {
    authenticated: false,
    mode: null,
    uid: null,
    email: null,
    projectId: PROJECT_ID,
    hint: 'Sign in on https://to-do-task-842bb.web.app -> click "Antigravity API" -> Connect Local Server or run the auth command.',
  };
}

export async function getAccessContext() {
  const saved = readAuthConfig();
  if (saved?.refreshToken && saved?.uid) {
    const key = `rt:${saved.uid}:${saved.refreshToken.slice(-8)}`;
    if (tokenCache.key === key && tokenCache.token && Date.now() < tokenCache.expiresAt) {
      return {
        uid: tokenCache.uid,
        email: tokenCache.email,
        token: tokenCache.token,
        mode: tokenCache.mode,
      };
    }
    const exchanged = await exchangeRefreshToken(saved.refreshToken);
    tokenCache = {
      key,
      token: exchanged.idToken,
      expiresAt: Date.now() + Math.max(60, exchanged.expiresInSec - 60) * 1000,
      uid: saved.uid,
      email: saved.email || '',
      mode: 'firebase_refresh_token',
    };
    return {
      uid: tokenCache.uid,
      email: tokenCache.email,
      token: tokenCache.token,
      mode: tokenCache.mode,
    };
  }

  const envSa = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  const saPath = envSa && fs.existsSync(envSa) ? envSa : fs.existsSync(DEFAULT_SA_PATH) ? DEFAULT_SA_PATH : null;
  if (saPath) {
    const uid = process.env.CHRONOS_UID || saved?.uid;
    if (!uid) {
      throw new Error('Service account found, but CHRONOS_UID is not set. Export CHRONOS_UID=<your-firebase-uid>.');
    }
    const key = `sa:${saPath}:${uid}`;
    if (tokenCache.key === key && tokenCache.token && Date.now() < tokenCache.expiresAt) {
      return {
        uid,
        email: tokenCache.email,
        token: tokenCache.token,
        mode: tokenCache.mode,
      };
    }
    const exchanged = await exchangeServiceAccountToken(saPath);
    tokenCache = {
      key,
      token: exchanged.accessToken,
      expiresAt: Date.now() + Math.max(60, exchanged.expiresInSec - 60) * 1000,
      uid,
      email: saved?.email || exchanged.clientEmail,
      mode: 'service_account',
    };
    return {
      uid,
      email: tokenCache.email,
      token: tokenCache.token,
      mode: tokenCache.mode,
    };
  }

  throw new Error(
    'Not authenticated. Open https://to-do-task-842bb.web.app, sign in with Google, click "Antigravity API", and either click "Connect Local Server" or run the copied CLI auth command.'
  );
}

// ============================================================================
// FIRESTORE REST VALUE CODEC
// ============================================================================

export function encodeFirestoreValue(val) {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { nullValue: null };
    if (Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => encodeFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    return { mapValue: { fields: encodeFirestoreFields(val) } };
  }
  return { stringValue: String(val) };
}

export function encodeFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === undefined) continue;
    fields[k] = encodeFirestoreValue(v);
  }
  return fields;
}

export function decodeFirestoreValue(val) {
  if (!val || typeof val !== 'object') return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return val.stringValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const items = val.arrayValue?.values || [];
    return items.map((item) => decodeFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return null;
}

export function decodeFirestoreDoc(docJson) {
  if (!docJson || typeof docJson !== 'object') return null;
  const data = {};
  for (const [k, v] of Object.entries(docJson.fields || {})) {
    data[k] = decodeFirestoreValue(v);
  }
  const name = String(docJson.name || '');
  const id = name.split('/').pop() || '';
  return { id, data };
}

// ============================================================================
// FIRESTORE REST V1 CLIENT
// ============================================================================

async function firestoreFetch(url, { method = 'GET', body = null, token }) {
  const headers = {
    Authorization: `Bearer ${token}`,
  };
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  if (res.status === 404 && method === 'GET') {
    return { notFound: true, json: null };
  }
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const errMsg = json?.error?.message || json?.raw || `HTTP ${res.status}`;
    const err = new Error(`Firestore ${method} failed (${res.status}): ${errMsg}`);
    err.status = res.status;
    throw err;
  }
  return { notFound: false, json };
}

function cleanRelPath(relPath) {
  return String(relPath).replace(/^\/+|\/+$/g, '');
}

export async function getDoc(relPath) {
  const { token } = await getAccessContext();
  const url = `${FIRESTORE_ROOT}/${cleanRelPath(relPath)}`;
  const { notFound, json } = await firestoreFetch(url, { method: 'GET', token });
  if (notFound || !json) return null;
  return decodeFirestoreDoc(json).data;
}

export async function listCollection(relColPath) {
  const { token } = await getAccessContext();
  const base = `${FIRESTORE_ROOT}/${cleanRelPath(relColPath)}`;
  const results = [];
  let pageToken = null;

  do {
    const params = new URLSearchParams({ pageSize: '300' });
    if (pageToken) params.set('pageToken', pageToken);
    const { notFound, json } = await firestoreFetch(`${base}?${params.toString()}`, { method: 'GET', token });
    if (notFound || !json) break;
    for (const docJson of json.documents || []) {
      results.push(decodeFirestoreDoc(docJson));
    }
    pageToken = json.nextPageToken || null;
  } while (pageToken);

  return results;
}

export async function setDoc(relPath, data, { merge = true } = {}) {
  const { token } = await getAccessContext();
  const clean = cleanRelPath(relPath);
  const fields = encodeFirestoreFields(data);
  const keys = Object.keys(fields);
  const params = new URLSearchParams();
  if (merge && keys.length > 0) {
    for (const k of keys) {
      params.append('updateMask.fieldPaths', k);
    }
  }
  const qs = params.toString();
  const url = `${FIRESTORE_ROOT}/${clean}${qs ? `?${qs}` : ''}`;
  await firestoreFetch(url, { method: 'PATCH', body: { fields }, token });
}

export async function deleteDoc(relPath) {
  const { token } = await getAccessContext();
  const url = `${FIRESTORE_ROOT}/${cleanRelPath(relPath)}`;
  await firestoreFetch(url, { method: 'DELETE', token });
}

export async function commitBatch(ops) {
  if (!ops || ops.length === 0) return;
  const { token } = await getAccessContext();
  const commitUrl = `${FIRESTORE_ROOT}:commit`;
  const CHUNK_SIZE = 400;

  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const writes = [];
    for (const op of chunk) {
      const fullName = `${DOC_PREFIX}${cleanRelPath(op.path)}`;
      if (op.type === 'set') {
        const fields = encodeFirestoreFields(op.data);
        const write = {
          update: {
            name: fullName,
            fields,
          },
        };
        if (op.merge !== false) {
          write.updateMask = { fieldPaths: Object.keys(fields) };
        }
        writes.push(write);
      } else if (op.type === 'delete') {
        writes.push({ delete: fullName });
      }
    }
    if (writes.length > 0) {
      await firestoreFetch(commitUrl, { method: 'POST', body: { writes }, token });
    }
  }
}

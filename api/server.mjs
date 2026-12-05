#!/usr/bin/env node
import http from 'node:http';
import {
  clearAuthConfig,
  getAuthStatus,
  saveAuthConfig,
} from './firestore-rest.mjs';
import {
  addBatchExam,
  addChain,
  addCountdown,
  addCustomSubject,
  adjustProblems,
  catchUpAll,
  createPrepSlicesForBatchExam,
  deleteBatchExam,
  deleteChain,
  deleteCountdown,
  deleteCustomSubject,
  deleteSlice,
  dominoShift,
  editBatchExam,
  editChain,
  editCountdown,
  editCustomSubject,
  editSlice,
  exportBackup,
  getFullState,
  getSummary,
  getSyllabus,
  listBatchExams,
  listChains,
  listCountdowns,
  listSlices,
  listSubjects,
  pinCountdown,
  pushSlicePlusOne,
  spawnEchoes,
  toggleSlice,
  updateBatchExamProgress,
} from './chronos-engine.mjs';

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT || 4789);
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const ALLOWED_EXACT_ORIGINS = new Set([
  'https://to-do-task-842bb.web.app',
  'https://to-do-task-842bb.firebaseapp.com',
]);

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_EXACT_ORIGINS.has(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return false;
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

const API_ENDPOINTS = [
  'GET    /api/health',
  'GET    /api/help',
  'GET    /api/auth',
  'POST   /api/auth                      { uid, email, refreshToken }',
  'DELETE /api/auth',
  'GET    /api/summary',
  'GET    /api/state',
  'GET    /api/syllabus?subject=PHYSICS&paper=FIRST_PAPER',
  'GET    /api/backup',
  'GET    /api/chains?subject=&completed=&search=',
  'POST   /api/chains                    { subject|customSubject, paper, chapterNumber, chapterName, totalDays, startDate, ... }',
  'PATCH  /api/chains/:id',
  'DELETE /api/chains/:id',
  'POST   /api/chains/:id/echoes         { confidenceRating: BRUTAL|MEDIUM|EASY }',
  'GET    /api/slices?date=&today=true&overdue=true&chainId=&completed=',
  'PATCH  /api/slices/:id',
  'DELETE /api/slices/:id',
  'POST   /api/slices/:id/toggle',
  'POST   /api/slices/:id/problems       { delta: 1 } or { set: 5 }',
  'POST   /api/slices/:id/push',
  'POST   /api/actions/domino-shift',
  'POST   /api/actions/catch-up',
  'GET    /api/subjects',
  'POST   /api/subjects                  { name, shortCode, color, cognitiveCategory, isSinglePaperOnly }',
  'PATCH  /api/subjects/:id',
  'DELETE /api/subjects/:id',
  'GET    /api/batch-exams?activeOnly=true',
  'POST   /api/batch-exams',
  'PATCH  /api/batch-exams/:id',
  'POST   /api/batch-exams/:id/progress  { deltaHours, isCompleted }',
  'POST   /api/batch-exams/:id/prep-slices',
  'DELETE /api/batch-exams/:id',
  'GET    /api/countdowns',
  'POST   /api/countdowns                { examTitle, targetDate, isPrimaryPinned }',
  'PATCH  /api/countdowns/:id',
  'POST   /api/countdowns/:id/pin',
  'DELETE /api/countdowns/:id',
];

async function handleRequest(req, res) {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method || 'GET';
  const q = url.searchParams;

  // Health & Help
  if (method === 'GET' && (pathname === '/' || pathname === '/api/health')) {
    return sendJson(res, 200, {
      ok: true,
      service: 'chronos-hsc-antigravity-api',
      host: HOST,
      port: PORT,
      auth: getAuthStatus(),
    });
  }
  if (method === 'GET' && pathname === '/api/help') {
    return sendJson(res, 200, { ok: true, endpoints: API_ENDPOINTS });
  }

  // Auth pairing
  if (pathname === '/api/auth') {
    if (method === 'GET') return sendJson(res, 200, { ok: true, ...getAuthStatus() });
    if (method === 'POST') {
      const body = await readJsonBody(req);
      const result = await saveAuthConfig(body);
      return sendJson(res, 200, { ok: true, ...result });
    }
    if (method === 'DELETE') {
      const removed = clearAuthConfig();
      return sendJson(res, 200, { ok: true, loggedOut: true, removed });
    }
  }

  // Overview / Syllabus / Backup
  if (method === 'GET' && pathname === '/api/summary') {
    return sendJson(res, 200, { ok: true, data: await getSummary() });
  }
  if (method === 'GET' && pathname === '/api/state') {
    return sendJson(res, 200, { ok: true, data: await getFullState() });
  }
  if (method === 'GET' && pathname === '/api/syllabus') {
    return sendJson(res, 200, {
      ok: true,
      data: getSyllabus({ subject: q.get('subject'), paper: q.get('paper') }),
    });
  }
  if (method === 'GET' && pathname === '/api/backup') {
    return sendJson(res, 200, { ok: true, data: await exportBackup() });
  }

  // Chains
  if (pathname === '/api/chains') {
    if (method === 'GET') {
      const comp = q.has('completed') ? q.get('completed') === 'true' : null;
      return sendJson(res, 200, {
        ok: true,
        data: await listChains({ subject: q.get('subject'), completed: comp, search: q.get('search') }),
      });
    }
    if (method === 'POST') {
      const body = await readJsonBody(req);
      return sendJson(res, 201, { ok: true, data: await addChain(body) });
    }
  }
  let m = pathname.match(/^\/api\/chains\/([^/]+)\/echoes$/);
  if (m && method === 'POST') {
    const body = await readJsonBody(req);
    return sendJson(res, 201, { ok: true, data: await spawnEchoes(decodeURIComponent(m[1]), body.confidenceRating || body.confidence) });
  }
  m = pathname.match(/^\/api\/chains\/([^/]+)$/);
  if (m) {
    const id = decodeURIComponent(m[1]);
    if (method === 'PATCH' || method === 'PUT') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, { ok: true, data: await editChain(id, body) });
    }
    if (method === 'DELETE') {
      return sendJson(res, 200, { ok: true, data: await deleteChain(id) });
    }
  }

  // Slices
  if (pathname === '/api/slices' && method === 'GET') {
    const comp = q.has('completed') ? q.get('completed') === 'true' : null;
    return sendJson(res, 200, {
      ok: true,
      data: await listSlices({
        date: q.get('date'),
        todayOnly: q.get('today') === 'true',
        overdueOnly: q.get('overdue') === 'true',
        chainId: q.get('chainId'),
        completed: comp,
      }),
    });
  }
  m = pathname.match(/^\/api\/slices\/([^/]+)\/(toggle|problems|push)$/);
  if (m && method === 'POST') {
    const id = decodeURIComponent(m[1]);
    const action = m[2];
    if (action === 'toggle') return sendJson(res, 200, { ok: true, data: await toggleSlice(id) });
    if (action === 'push') return sendJson(res, 200, { ok: true, data: await pushSlicePlusOne(id) });
    if (action === 'problems') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, { ok: true, data: await adjustProblems(id, body) });
    }
  }
  m = pathname.match(/^\/api\/slices\/([^/]+)$/);
  if (m) {
    const id = decodeURIComponent(m[1]);
    if (method === 'PATCH' || method === 'PUT') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, { ok: true, data: await editSlice(id, body) });
    }
    if (method === 'DELETE') {
      return sendJson(res, 200, { ok: true, data: await deleteSlice(id) });
    }
  }

  // Scheduler Actions
  if (method === 'POST' && pathname === '/api/actions/domino-shift') {
    return sendJson(res, 200, { ok: true, data: await dominoShift() });
  }
  if (method === 'POST' && pathname === '/api/actions/catch-up') {
    return sendJson(res, 200, { ok: true, data: await catchUpAll() });
  }

  // Subjects
  if (pathname === '/api/subjects') {
    if (method === 'GET') return sendJson(res, 200, { ok: true, data: await listSubjects() });
    if (method === 'POST') {
      const body = await readJsonBody(req);
      return sendJson(res, 201, { ok: true, data: await addCustomSubject(body) });
    }
  }
  m = pathname.match(/^\/api\/subjects\/([^/]+)$/);
  if (m) {
    const id = decodeURIComponent(m[1]);
    if (method === 'PATCH' || method === 'PUT') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, {
        ok: true,
        data: await editCustomSubject(id, body, { recreateLinkedChains: body.recreateLinkedChains !== false }),
      });
    }
    if (method === 'DELETE') {
      return sendJson(res, 200, { ok: true, data: await deleteCustomSubject(id) });
    }
  }

  // Batch Exams
  if (pathname === '/api/batch-exams') {
    if (method === 'GET') {
      return sendJson(res, 200, { ok: true, data: await listBatchExams({ includeCompleted: q.get('activeOnly') !== 'true' }) });
    }
    if (method === 'POST') {
      const body = await readJsonBody(req);
      return sendJson(res, 201, { ok: true, data: await addBatchExam(body) });
    }
  }
  m = pathname.match(/^\/api\/batch-exams\/([^/]+)\/(progress|prep-slices)$/);
  if (m && method === 'POST') {
    const id = decodeURIComponent(m[1]);
    if (m[2] === 'progress') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, { ok: true, data: await updateBatchExamProgress(id, body) });
    }
    if (m[2] === 'prep-slices') {
      return sendJson(res, 201, { ok: true, data: await createPrepSlicesForBatchExam(id) });
    }
  }
  m = pathname.match(/^\/api\/batch-exams\/([^/]+)$/);
  if (m) {
    const id = decodeURIComponent(m[1]);
    if (method === 'PATCH' || method === 'PUT') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, { ok: true, data: await editBatchExam(id, body) });
    }
    if (method === 'DELETE') {
      return sendJson(res, 200, { ok: true, data: await deleteBatchExam(id) });
    }
  }

  // Countdowns
  if (pathname === '/api/countdowns') {
    if (method === 'GET') return sendJson(res, 200, { ok: true, data: await listCountdowns() });
    if (method === 'POST') {
      const body = await readJsonBody(req);
      return sendJson(res, 201, { ok: true, data: await addCountdown(body) });
    }
  }
  m = pathname.match(/^\/api\/countdowns\/([^/]+)\/pin$/);
  if (m && method === 'POST') {
    return sendJson(res, 200, { ok: true, data: await pinCountdown(decodeURIComponent(m[1])) });
  }
  m = pathname.match(/^\/api\/countdowns\/([^/]+)$/);
  if (m) {
    const id = decodeURIComponent(m[1]);
    if (method === 'PATCH' || method === 'PUT') {
      const body = await readJsonBody(req);
      return sendJson(res, 200, { ok: true, data: await editCountdown(id, body) });
    }
    if (method === 'DELETE') {
      return sendJson(res, 200, { ok: true, data: await deleteCountdown(id) });
    }
  }

  return sendJson(res, 404, { ok: false, error: `Route not found: ${method} ${pathname}`, help: '/api/help' });
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((err) => {
    const status = err.status || (err.message?.includes('Not authenticated') ? 401 : err.message?.includes('not found') ? 404 : 400);
    sendJson(res, status, { ok: false, error: err.message });
  });
});

server.listen(PORT, HOST, () => {
  const status = getAuthStatus();
  console.log(`Chronos HSC Antigravity API listening on http://${HOST}:${PORT}`);
  console.log(`Auth status: ${status.authenticated ? `paired (${status.email || status.uid})` : 'not paired yet — open PC Web Studio -> Antigravity API'}`);
});

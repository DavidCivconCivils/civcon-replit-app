/**
 * Reads the procurement@civconcivils.co.uk inbox via Microsoft Graph API,
 * finds PO/requisition emails from the last 8 days, and cross-references
 * with the database to identify missing records.
 */

import pg from 'pg';

const { Pool } = pg;

const tenantId   = 'a455b827-244f-4c97-b5b4-ce5d13b4d00c';
const username   = process.env.EMAIL_USER;
const password   = process.env.EMAIL_PASS;
const dvsa_cid   = process.env.DVSA_CLIENT_ID;
// Also try Graph Explorer public client as fallback
const PUBLIC_CID = '14d82eec-204b-4c2f-b7e8-296a70dab67e';

// ─── 1. Get Graph API token ───────────────────────────────────────────────────
async function getToken(clientId) {
  const url  = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    grant_type : 'password',
    client_id  : clientId,
    username,
    password,
    scope      : 'https://graph.microsoft.com/Mail.Read offline_access'
  });
  const res  = await fetch(url, {
    method  : 'POST',
    headers : { 'Content-Type': 'application/x-www-form-urlencoded' },
    body    : body.toString()
  });
  return res.json();
}

async function acquireToken() {
  for (const cid of [dvsa_cid, PUBLIC_CID]) {
    if (!cid) continue;
    console.log(`Trying client_id: ${cid}`);
    const r = await getToken(cid);
    if (r.access_token) {
      console.log('✅  Got token with client_id:', cid);
      return r.access_token;
    }
    console.log(`  ❌  ${r.error}: ${r.error_description?.split('\r\n')[0]}`);
  }
  return null;
}

// ─── 2. Fetch inbox messages ──────────────────────────────────────────────────
async function fetchMessages(token) {
  const since = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
  // Search inbox + sent items together
  const folders = ['inbox', 'sentitems'];
  const messages = [];

  for (const folder of folders) {
    let url = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(username)}/mailFolders/${folder}/messages`
            + `?$top=200`
            + `&$filter=receivedDateTime ge ${since}`
            + `&$select=id,subject,receivedDateTime,from,toRecipients,body,bodyPreview`
            + `&$orderby=receivedDateTime desc`;

    while (url) {
      const res  = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (data.error) { console.log('Graph error:', data.error); break; }
      messages.push(...(data.value || []));
      url = data['@odata.nextLink'] || null;
    }
  }
  return messages;
}

// ─── 3. Parse PO / Requisition numbers from email subjects & bodies ──────────
function extractNumbers(messages) {
  const reqPattern = /REQ[-\s]?(\d{4,6}|\d{2}-\d{4,6})/gi;
  const poPattern  = /PO[-\s]?(\d{4,6}|\d{2}-\d{4,6})|purchase order[:\s#]+([A-Z0-9-]+)/gi;

  const requisitions = new Set();
  const pos          = new Set();

  for (const msg of messages) {
    const text = (msg.subject || '') + ' ' + (msg.bodyPreview || '') + ' ' + (msg.body?.content || '');

    let m;
    while ((m = reqPattern.exec(text)) !== null) requisitions.add(m[1] || m[2]);
    while ((m = poPattern.exec(text))  !== null) pos.add(m[1] || m[2]);
  }
  return { requisitions: [...requisitions], pos: [...pos] };
}

// ─── 4. Cross-reference with the dev database ────────────────────────────────
async function crossReference(emailReqs, emailPos) {
  const dbUrl = process.env.DEV_DATABASE_URL || process.env.DATABASE_URL;
  if (!dbUrl) { console.log('No DB URL'); return; }

  const pool = new Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });

  const { rows: dbReqs } = await pool.query(
    `SELECT id, requisition_number, status, created_at FROM requisitions ORDER BY created_at DESC LIMIT 200`
  );
  const { rows: dbPos } = await pool.query(
    `SELECT id, po_number, status, created_at FROM purchase_orders ORDER BY created_at DESC LIMIT 200`
  );

  await pool.end();

  const dbReqNums = new Set(dbReqs.map(r => r.requisition_number));
  const dbPoNums  = new Set(dbPos.map(p => p.po_number));

  const missingReqs = emailReqs.filter(n => !dbReqNums.has(n) && !dbReqNums.has(`REQ-${n}`));
  const missingPos  = emailPos.filter(n  => !dbPoNums.has(n)  && !dbPoNums.has(`PO-${n}`));

  console.log('\n=== DATABASE: existing requisitions ===');
  dbReqs.slice(0, 20).forEach(r => console.log(`  ${r.requisition_number} | ${r.status} | ${r.created_at}`));

  console.log('\n=== DATABASE: existing POs ===');
  dbPos.slice(0, 20).forEach(p => console.log(`  ${p.po_number} | ${p.status} | ${p.created_at}`));

  console.log('\n=== EMAILS: requisition numbers found ===', emailReqs);
  console.log('\n=== EMAILS: PO numbers found ===',          emailPos);

  console.log('\n=== MISSING from DB (in emails but not in DB) ===');
  console.log('  Requisitions:', missingReqs.length ? missingReqs : 'none');
  console.log('  POs:',          missingPos.length  ? missingPos  : 'none');

  return { missingReqs, missingPos, dbReqs, dbPos };
}

// ─── Main ─────────────────────────────────────────────────────────────────────
console.log('Email user:', username);
console.log('Password set:', !!password);

const token = await acquireToken();
if (!token) {
  console.log('\n❌  Could not get a Graph API token. Need a registered app with Mail.Read + ROPC enabled.');
  process.exit(1);
}

console.log('\nFetching messages from the last 8 days...');
const messages = await fetchMessages(token);
console.log(`Found ${messages.length} messages`);

if (messages.length === 0) {
  console.log('No messages found — check folder names or date range.');
  process.exit(0);
}

console.log('\n--- Recent message subjects ---');
messages.slice(0, 30).forEach(m =>
  console.log(`  [${m.receivedDateTime?.slice(0,10)}] ${m.subject}`)
);

const { requisitions, pos } = extractNumbers(messages);
await crossReference(requisitions, pos);

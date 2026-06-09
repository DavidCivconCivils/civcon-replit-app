'use strict';
/**
 * restore-missing-records.cjs
 * Restores REQ-2026-0356(PO only) + REQ-0358 through REQ-0381 and
 * POs CCE9937 through CCE9961 into both PRODUCTION and DEV databases.
 * Run: node scripts/restore-missing-records.cjs [--dev-only] [--prod-only]
 */

const { Client } = require('pg');

// ──────────────────────────────────────────────────────────────
// REFERENCE DATA (from email parsing + DB lookups)
// ──────────────────────────────────────────────────────────────

const USERS = {
  'adam.mccormick@civconcivils.co.uk': { id: 'e578c07d-5f42-4e4d-ad47-9130a4600964', name: 'Adam McCormick' },
  'david.miguel@civconcivils.co.uk':   { id: 'ad2a5616-aeec-4328-bb3e-6c37b09be356', name: 'David Miguel' },
  'luke.jarvis@civconcivils.co.uk':    { id: '814e5d66-a3f2-41b3-857f-8e86b097b4ff', name: 'Luke Jarvis' },
  'alex.jones@civconcivils.co.uk':     { id: '648b152f-e522-476b-8e9d-77277002d146', name: 'Alex Jones' },
  'chloe.roys@civconcivils.co.uk':     { id: 'e6abeaf4-8384-4774-a90d-2aa346db8437', name: 'Chloe Roys' },
  'niall.bruce@civconcivils.co.uk':    { id: 'f6be3cd1-42ad-43d9-9b00-a3a0d9a48671', name: 'Niall Bruce' },
  'damien.brennan@civconcivils.co.uk': { id: '982b9f9f-4dbe-4dd7-8bac-8d56a3ddec18', name: 'Damien Brennan' },
};

// Known supplier IDs from DB
const SUPPLIERS = {
  'CID Group':                    18,
  'James Burrell':                14,
  'NTS National Trench Safety UK': 30,
  'Rapid Rubber Ltd':             62,
  'AFI Group of Companies':       49,
  'Lancashire Construction and Plant Training Limited': 50,
  'LC Plant Services':            17,
  'Fairfax Plant Hire':           10,
  'Altrad Generation Ltd':        7,
  'Lynx Fuels':                   28,
  'LS1 Print':                    31,
  'Metal Supermarket':            45,
  'Whitelocks':                   35,
  'Galvac':                       55,
  '10577299 - Alistair Flatman Planning Limited': 4,
  'Highway Electrical Association': 85,
};

// Known project IDs from DB
const PROJECTS = {
  '9997': 11,   // Plant Account
  '9996': 31,   // 9996-Misc
  '3096': 2,    // Pontefract Depot Works
  '3117': 13,   // Lawnswood Roundabout
  '3135': 44,   // M11 Juct 14 Girton Interchange
  '6001': 37,   // HTS Intracompany
};

// New projects/suppliers to insert if missing
const NEW_PROJECTS = [
  { name: 'M62 Chain Bar', contract_number: '3137', status: 'active', start_date: '2026-01-01' },
  { name: 'DECON - Pontefract paddle court', contract_number: '3128', status: 'active', start_date: '2026-01-01' },
];

const NEW_SUPPLIERS = [
  { name: 'Electrical Testing', address: 'Unknown', email: 'procurement@civconcivils.co.uk' },
  { name: 'Padel Build UK', address: 'Unknown', email: 'procurement@civconcivils.co.uk' },
];

// Main requisition data from emails
// status: processed = fully approved + PO created | contracts_approved = partial approval, no PO
const REQS_DATA = [
  // REQ-0356 already exists in PROD as "rejected" — update to "processed" + add PO
  { req: 'REQ-2026-0356', projContract: '9996', supplierName: 'CID Group',        requesterEmail: 'david.miguel@civconcivils.co.uk',    reqByName: 'David Miguel',  amount: '86.50',     deliveryDate: '2026-06-04', requestDate: '2026-06-01', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-02T08:00:00Z', po: 'CCE9937', poDate: '2026-06-02', poTotal: '86.50',     _existsInProd: true },
  { req: 'REQ-2026-0358', projContract: '9996', supplierName: 'CID Group',        requesterEmail: 'david.miguel@civconcivils.co.uk',    reqByName: 'David Miguel',  amount: '118.80',    deliveryDate: '2026-06-05', requestDate: '2026-06-02', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-02T08:15:00Z', po: 'CCE9938', poDate: '2026-06-02', poTotal: '118.80',    _existsInProd: false },
  { req: 'REQ-2026-0359', projContract: '3117', supplierName: '10577299 - Alistair Flatman Planning Limited', requesterEmail: 'luke.jarvis@civconcivils.co.uk', reqByName: 'Luke Jarvis', amount: '500.00',  deliveryDate: '2026-06-16', requestDate: '2026-06-02', status: 'contracts_approved', approverName: 'David Miguel',   approvedAt: '2026-06-02T09:00:00Z', po: null,      poDate: null,         poTotal: null,        _existsInProd: false },
  { req: 'REQ-2026-0360', projContract: '3096', supplierName: 'Altrad Generation Ltd', requesterEmail: 'luke.jarvis@civconcivils.co.uk', reqByName: 'Luke Jarvis', amount: '856.13',    deliveryDate: '2026-06-10', requestDate: '2026-06-02', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-02T12:20:00Z', po: 'CCE9939', poDate: '2026-06-02', poTotal: '856.13',    _existsInProd: false },
  { req: 'REQ-2026-0361', projContract: '9996', supplierName: 'Lancashire Construction and Plant Training Limited', requesterEmail: 'adam.mccormick@civconcivils.co.uk', reqByName: 'Adam McCormick', amount: '3000.00', deliveryDate: '2026-06-02', requestDate: '2026-06-02', status: 'processed', approverName: 'Adam McCormick', approvedAt: '2026-06-02T12:30:00Z', po: 'CCE9940', poDate: '2026-06-02', poTotal: '3000.00',   _existsInProd: false },
  { req: 'REQ-2026-0362', projContract: '9997', supplierName: 'LC Plant Services',  requesterEmail: 'alex.jones@civconcivils.co.uk',   reqByName: 'Alex Jones',    amount: '215.45',    deliveryDate: '2026-06-02', requestDate: '2026-06-02', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-02T12:35:00Z', po: 'CCE9941', poDate: '2026-06-02', poTotal: '215.45',    _existsInProd: false },
  { req: 'REQ-2026-0363', projContract: '9997', supplierName: 'Fairfax Plant Hire', requesterEmail: 'alex.jones@civconcivils.co.uk',   reqByName: 'Alex Jones',    amount: '795.00',    deliveryDate: '2026-06-04', requestDate: '2026-06-02', status: 'processed',          approverName: 'David Miguel',  approvedAt: '2026-06-09T06:55:00Z', po: 'CCE9942', poDate: '2026-06-02', poTotal: '795.00',    _existsInProd: false },
  { req: 'REQ-2026-0364', projContract: '3117', supplierName: 'James Burrell',     requesterEmail: 'niall.bruce@civconcivils.co.uk',  reqByName: 'Niall Bruce',   amount: '115.14',    deliveryDate: '2026-06-03', requestDate: '2026-06-02', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-02T13:00:00Z', po: 'CCE9943', poDate: '2026-06-02', poTotal: '115.14',    _existsInProd: false },
  { req: 'REQ-2026-0365', projContract: '9996', supplierName: 'CID Group',        requesterEmail: 'david.miguel@civconcivils.co.uk',  reqByName: 'David Miguel',  amount: '262.10',    deliveryDate: '2026-06-05', requestDate: '2026-06-02', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-02T13:10:00Z', po: 'CCE9944', poDate: '2026-06-02', poTotal: '262.10',    _existsInProd: false },
  { req: 'REQ-2026-0366', projContract: '9996', supplierName: 'CID Group',        requesterEmail: 'david.miguel@civconcivils.co.uk',  reqByName: 'David Miguel',  amount: '70.00',     deliveryDate: '2026-06-08', requestDate: '2026-06-02', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-04T06:49:00Z', po: 'CCE9947', poDate: '2026-06-04', poTotal: '70.00',     _existsInProd: false },
  { req: 'REQ-2026-0367', projContract: '9997', supplierName: 'Lynx Fuels',       requesterEmail: 'adam.mccormick@civconcivils.co.uk', reqByName: 'Adam McCormick', amount: '4260.00', deliveryDate: '2026-06-08', requestDate: '2026-06-02', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-04T06:54:00Z', po: 'CCE9948', poDate: '2026-06-04', poTotal: '4260.00',   _existsInProd: false },
  { req: 'REQ-2026-0368', projContract: '9996', supplierName: 'CID Group',        requesterEmail: 'david.miguel@civconcivils.co.uk',  reqByName: 'David Miguel',  amount: '261.30',    deliveryDate: '2026-06-03', requestDate: '2026-06-02', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-03T13:15:00Z', po: 'CCE9946', poDate: '2026-06-03', poTotal: '261.30',    _existsInProd: false },
  { req: 'REQ-2026-0369', projContract: '3117', supplierName: 'James Burrell',    requesterEmail: 'niall.bruce@civconcivils.co.uk',  reqByName: 'Niall Bruce',   amount: '352.80',    deliveryDate: '2026-06-08', requestDate: '2026-06-02', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-05T06:46:00Z', po: 'CCE9951', poDate: '2026-06-05', poTotal: '352.80',    _existsInProd: false },
  { req: 'REQ-2026-0370', projContract: '3096', supplierName: 'Metal Supermarket', requesterEmail: 'luke.jarvis@civconcivils.co.uk',  reqByName: 'Luke Jarvis',   amount: '694.98',    deliveryDate: '2026-06-10', requestDate: '2026-06-04', status: 'processed',          approverName: 'Luke Jarvis',    approvedAt: '2026-06-04T14:54:00Z', po: 'CCE9950', poDate: '2026-06-04', poTotal: '694.98',    _existsInProd: false },
  { req: 'REQ-2026-0371', projContract: '3117', supplierName: 'James Burrell',    requesterEmail: 'adam.mccormick@civconcivils.co.uk', reqByName: 'Adam McCormick', amount: '97.00',  deliveryDate: '2026-06-08', requestDate: '2026-06-02', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-05T12:10:00Z', po: 'CCE9952', poDate: '2026-06-05', poTotal: '97.00',     _existsInProd: false },
  { req: 'REQ-2026-0372', projContract: '3117', supplierName: 'James Burrell',    requesterEmail: 'adam.mccormick@civconcivils.co.uk', reqByName: 'Adam McCormick', amount: '3575.00', deliveryDate: '2026-06-08', requestDate: '2026-06-02', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-05T12:13:00Z', po: 'CCE9953', poDate: '2026-06-05', poTotal: '3575.00',   _existsInProd: false },
  { req: 'REQ-2026-0373', projContract: '3135', supplierName: 'LS1 Print',        requesterEmail: 'adam.mccormick@civconcivils.co.uk', reqByName: 'Adam McCormick', amount: '216.00', deliveryDate: '2026-06-08', requestDate: '2026-06-08', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-08T10:02:00Z', po: 'CCE9954', poDate: '2026-06-08', poTotal: '216.00',    _existsInProd: false },
  { req: 'REQ-2026-0374', projContract: '3117', supplierName: 'James Burrell',    requesterEmail: 'niall.bruce@civconcivils.co.uk',  reqByName: 'Niall Bruce',   amount: '287.85',    deliveryDate: '2026-06-08', requestDate: '2026-06-08', status: 'processed',          approverName: 'Adam McCormick', approvedAt: '2026-06-08T11:35:00Z', po: 'CCE9955', poDate: '2026-06-08', poTotal: '287.85',    _existsInProd: false },
  { req: 'REQ-2026-0375', projContract: '6001', supplierName: 'Electrical Testing', requesterEmail: 'chloe.roys@civconcivils.co.uk', reqByName: 'Chloe Roys',   amount: '2950.00',   deliveryDate: '2026-06-12', requestDate: '2026-06-08', status: 'processed',          approverName: 'Chloe Roys',    approvedAt: '2026-06-09T06:56:00Z', po: 'CCE9956', poDate: '2026-06-09', poTotal: '2950.00',   _existsInProd: false },
  { req: 'REQ-2026-0376', projContract: '3117', supplierName: 'Whitelocks',       requesterEmail: 'adam.mccormick@civconcivils.co.uk', reqByName: 'Adam McCormick', amount: '4120.00', deliveryDate: '2026-06-10', requestDate: '2026-06-09', status: 'processed',          approverName: 'David Miguel',  approvedAt: '2026-06-09T10:07:00Z', po: 'CCE9957', poDate: '2026-06-09', poTotal: '4120.00',   _existsInProd: false },
  { req: 'REQ-2026-0377', projContract: '3117', supplierName: 'James Burrell',    requesterEmail: 'adam.mccormick@civconcivils.co.uk', reqByName: 'Adam McCormick', amount: '213.44', deliveryDate: '2026-06-09', requestDate: '2026-06-09', status: 'processed',          approverName: 'David Miguel',  approvedAt: '2026-06-09T10:08:00Z', po: 'CCE9958', poDate: '2026-06-09', poTotal: '213.44',    _existsInProd: false },
  { req: 'REQ-2026-0378', projContract: '9996', supplierName: 'CID Group',        requesterEmail: 'david.miguel@civconcivils.co.uk',  reqByName: 'David Miguel',  amount: '65.00',     deliveryDate: '2026-06-12', requestDate: '2026-06-09', status: 'processed',          approverName: 'David Miguel',  approvedAt: '2026-06-09T13:42:00Z', po: 'CCE9959', poDate: '2026-06-09', poTotal: '65.00',     _existsInProd: false },
  { req: 'REQ-2026-0379', projContract: '3117', supplierName: 'Fairfax Plant Hire', requesterEmail: 'niall.bruce@civconcivils.co.uk', reqByName: 'Niall Bruce',  amount: '570.00',    deliveryDate: '2026-06-15', requestDate: '2026-06-09', status: 'processed',          approverName: 'David Miguel',  approvedAt: '2026-06-09T13:45:00Z', po: 'CCE9960', poDate: '2026-06-09', poTotal: '570.00',    _existsInProd: false },
  { req: 'REQ-2026-0380', projContract: '3128', supplierName: 'Padel Build UK',   requesterEmail: 'adam.mccormick@civconcivils.co.uk', reqByName: 'Adam McCormick', amount: '185250.00', deliveryDate: '2026-08-03', requestDate: '2026-06-09', status: 'processed', approverName: 'David Miguel',  approvedAt: '2026-06-09T13:47:00Z', po: 'CCE9961', poDate: '2026-06-09', poTotal: '185250.00', _existsInProd: false },
  { req: 'REQ-2026-0381', projContract: '3117', supplierName: 'James Burrell',    requesterEmail: 'niall.bruce@civconcivils.co.uk',  reqByName: 'Niall Bruce',   amount: '1777.30',   deliveryDate: '2026-06-15', requestDate: '2026-06-09', status: 'contracts_approved', approverName: 'David Miguel',  approvedAt: '2026-06-09T13:49:00Z', po: null,      poDate: null,         poTotal: null,        _existsInProd: false },
  // CCE9949 (M62 Chain Bar/Galvac/£1650) — create project + req
  { req: 'REQ-2026-M62-1', projContract: '3137', supplierName: 'Galvac',          requesterEmail: 'adam.mccormick@civconcivils.co.uk', reqByName: 'Adam McCormick', amount: '1650.00', deliveryDate: '2026-06-07', requestDate: '2026-06-02', status: 'processed',          approverName: 'David Miguel',  approvedAt: '2026-06-04T07:20:00Z', po: 'CCE9949', poDate: '2026-06-04', poTotal: '1650.00',   _existsInProd: false, _synthetic: true },
];

async function restore(dbUrl, label) {
  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();
  console.log(`\n========== RESTORING ${label} ==========`);

  const log = (...a) => console.log(...a);

  try {
    await client.query('BEGIN');

    // ── 1. Ensure missing projects exist ──────────────────────────────
    const projIdMap = { ...PROJECTS };
    for (const p of NEW_PROJECTS) {
      const existing = await client.query(
        `SELECT id FROM projects WHERE contract_number = $1`, [p.contract_number]
      );
      if (existing.rows.length > 0) {
        projIdMap[p.contract_number] = existing.rows[0].id;
        log(`  Project ${p.name} (${p.contract_number}) already exists: id=${existing.rows[0].id}`);
      } else {
        const r = await client.query(
          `INSERT INTO projects (name, contract_number, status, start_date, created_at, updated_at)
           VALUES ($1, $2, $3, $4, NOW(), NOW()) RETURNING id`,
          [p.name, p.contract_number, p.status, p.start_date]
        );
        projIdMap[p.contract_number] = r.rows[0].id;
        log(`  Created project ${p.name} (${p.contract_number}): id=${r.rows[0].id}`);
      }
    }

    // ── 2. Ensure missing suppliers exist ─────────────────────────────
    const supplierIdMap = { ...SUPPLIERS };
    for (const s of NEW_SUPPLIERS) {
      const existing = await client.query(
        `SELECT id FROM suppliers WHERE name = $1`, [s.name]
      );
      if (existing.rows.length > 0) {
        supplierIdMap[s.name] = existing.rows[0].id;
        log(`  Supplier ${s.name} already exists: id=${existing.rows[0].id}`);
      } else {
        const r = await client.query(
          `INSERT INTO suppliers (name, address, email, status, created_at, updated_at)
           VALUES ($1, $2, $3, 'active', NOW(), NOW()) RETURNING id`,
          [s.name, s.address, s.email]
        );
        supplierIdMap[s.name] = r.rows[0].id;
        log(`  Created supplier ${s.name}: id=${r.rows[0].id}`);
      }
    }

    // ── 3. Process each REQ ───────────────────────────────────────────
    let reqsCreated = 0, reqsUpdated = 0, posCreated = 0, skipped = 0;

    for (const r of REQS_DATA) {
      const projectId = projIdMap[r.projContract];
      const supplierId = supplierIdMap[r.supplierName] || null;
      const requester = USERS[r.requesterEmail] || null;
      const approver = Object.values(USERS).find(u => u.name === r.approverName) || null;

      if (!projectId) {
        log(`  WARN: no project for contract ${r.projContract} — skipping ${r.req}`);
        skipped++;
        continue;
      }

      // For synthetic REQ numbers (CCE9949 workaround), generate a safe number
      let reqNumber = r.req;
      if (r._synthetic) {
        // Check if there's already a REQ with a note about M62
        // Use a safe fallback requisition number from the DB sequence
        const maxReq = await client.query(
          `SELECT requisition_number FROM requisitions ORDER BY id DESC LIMIT 1`
        );
        const lastNum = maxReq.rows[0]?.requisition_number?.match(/(\d+)$/)?.[1] || '0381';
        const nextNum = String(parseInt(lastNum) + 1).padStart(4, '0');
        reqNumber = `REQ-2026-${nextNum}`;
        log(`  Synthetic REQ for CCE9949 will use: ${reqNumber}`);
      }

      // Check if this REQ already exists
      const existing = await client.query(
        `SELECT id, status FROM requisitions WHERE requisition_number = $1`, [reqNumber]
      );

      let reqId;

      if (existing.rows.length > 0) {
        // REQ exists — update status if needed
        reqId = existing.rows[0].id;
        if (existing.rows[0].status !== 'processed' && r.status === 'processed') {
          await client.query(
            `UPDATE requisitions SET status = $1,
             contracts_approved_by_name = $2, contracts_approved_at = $3,
             updated_at = NOW()
             WHERE id = $4`,
            [r.status, r.approverName, r.approvedAt, reqId]
          );
          log(`  Updated ${reqNumber}: status → ${r.status}`);
          reqsUpdated++;
        } else {
          log(`  ${reqNumber}: already exists with status=${existing.rows[0].status}, skipping update`);
          skipped++;
        }
      } else {
        // Insert new REQ
        const insertReq = await client.query(
          `INSERT INTO requisitions (
             requisition_number, project_id, supplier_id, requested_by_id, requested_by_name,
             request_date, delivery_date, delivery_method, delivery_address,
             status, contracts_approved_by_name, contracts_approved_at,
             total_amount, created_at, updated_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW(),NOW())
           RETURNING id`,
          [
            reqNumber,
            projectId,
            supplierId,
            requester?.id || null,
            r.reqByName,
            r.requestDate,
            r.deliveryDate,
            'delivered',
            '',
            r.status,
            r.approverName,
            r.approvedAt,
            r.amount,
          ]
        );
        reqId = insertReq.rows[0].id;
        log(`  Created ${reqNumber}: id=${reqId}, status=${r.status}, amount=${r.amount}`);
        reqsCreated++;

        // Insert a single placeholder line item
        await client.query(
          `INSERT INTO requisition_items (requisition_id, description, quantity, unit, unit_price, total_price, created_at, updated_at)
           VALUES ($1, $2, 1, 'lot', $3, $3, NOW(), NOW())`,
          [reqId, 'Items as per original purchase requisition PDF', r.amount]
        );
      }

      // ── 4. Insert PO if applicable ────────────────────────────────
      if (r.po && reqId) {
        const existingPO = await client.query(
          `SELECT id FROM purchase_orders WHERE po_number = $1`, [r.po]
        );
        if (existingPO.rows.length > 0) {
          log(`  PO ${r.po}: already exists, skipping`);
        } else {
          await client.query(
            `INSERT INTO purchase_orders (
               po_number, requisition_id, approved_by_id, approved_by_name,
               issue_date, status, issued_at, total_amount, created_at, updated_at
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW(),NOW())`,
            [
              r.po,
              reqId,
              approver?.id || requester?.id || null,
              r.approverName,
              r.poDate,
              'issued',
              r.poDate ? new Date(r.poDate + 'T12:00:00Z') : null,
              r.poTotal,
            ]
          );
          log(`  Created PO ${r.po}: requisition_id=${reqId}, total=${r.poTotal}`);
          posCreated++;
        }
      }
    }

    await client.query('COMMIT');
    console.log(`\n  ✓ ${label} COMPLETE: ${reqsCreated} REQs created, ${reqsUpdated} updated, ${posCreated} POs created, ${skipped} skipped`);

  } catch (err) {
    await client.query('ROLLBACK');
    console.error(`\n  ✗ ${label} FAILED:`, err.message);
    throw err;
  } finally {
    await client.end();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const devOnly = args.includes('--dev-only');
  const prodOnly = args.includes('--prod-only');

  const devUrl  = process.env.DEV_DATABASE_URL;
  const prodUrl = process.env.DATABASE_URL;

  if (!devUrl)  { console.error('Missing DEV_DATABASE_URL'); }
  if (!prodUrl) { console.error('Missing DATABASE_URL'); }

  if (!prodOnly && devUrl)  await restore(devUrl,  'DEVELOPMENT');
  if (!devOnly  && prodUrl) await restore(prodUrl, 'PRODUCTION');
}

main().catch(e => { console.error('Fatal:', e.message); process.exit(1); });

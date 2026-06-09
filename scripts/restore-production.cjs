#!/usr/bin/env node
'use strict';
const { Client } = require('pg');

const PROD_URL = process.env.DATABASE_URL;
if (!PROD_URL) { console.error('DATABASE_URL not set'); process.exit(1); }

const client = new Client({ connectionString: PROD_URL, ssl: { rejectUnauthorized: false } });

// ── ID maps (verified from production DB) ──────────────────────────────────
// Projects confirmed in prod: 9997→11, 3096→2, 3117→13, 3135→44, 6001→37
// Projects MISSING in prod (will create): 9996, 3137, 3128
// Suppliers confirmed in prod: CID→18, JB→14, Lancs→50, LC→17, Fairfax→10,
//   Altrad→7, Lynx→28, LS1→31, Metal→45, Whitelocks→35, Galvac→55, Alistair→4
// Suppliers MISSING in prod (will create): Electrical Testing, Padel Build UK

const USER = {
  adam:  'e578c07d-5f42-4e4d-ad47-9130a4600964',
  david: 'ad2a5616-aeec-4328-bb3e-6c37b09be356',
  luke:  '814e5d66-a3f2-41b3-857f-8e86b097b4ff',
  alex:  '648b152f-e522-476b-8e9d-77277002d146',
  chloe: 'e6abeaf4-8384-4774-a90d-2aa346db8437',
  niall: 'f6be3cd1-42ad-43d9-9b00-a3a0d9a48671',
};

async function run() {
  await client.connect();
  console.log('Connected to production DB');

  // ── 1. Ensure missing projects exist ────────────────────────────────────
  const projRows = await client.query(
    `INSERT INTO projects (name, contract_number, start_date, status)
     VALUES
       ('Miscellaneous / General',       '9996', '2024-01-01', 'active'),
       ('M62 Chain Bar',                 '3137', '2026-01-01', 'active'),
       ('DECON - Pontefract Paddle Court','3128', '2026-01-01', 'active')
     ON CONFLICT (contract_number) DO UPDATE SET name = EXCLUDED.name
     RETURNING id, contract_number`
  );
  const PROJ = { '9997':11,'3096':2,'3117':13,'3135':44,'6001':37 };
  for (const r of projRows.rows) PROJ[r.contract_number] = r.id;
  console.log('Projects:', JSON.stringify(PROJ));

  // ── 2. Ensure missing suppliers exist ───────────────────────────────────
  const SUPP = { CID:18, JB:14, Lancs:50, LC:17, Fairfax:10, Altrad:7,
                 Lynx:28, LS1:31, Metal:45, Whitelocks:35, Galvac:55, Alistair:4 };

  async function ensureSupplier(name) {
    const chk = await client.query(`SELECT id FROM suppliers WHERE name=$1 LIMIT 1`, [name]);
    if (chk.rows.length > 0) { console.log(`  Supplier "${name}" exists: id=${chk.rows[0].id}`); return chk.rows[0].id; }
    const ins = await client.query(
      `INSERT INTO suppliers (name, address, email, status) VALUES ($1,'Unknown','procurement@civconcivils.co.uk','active') RETURNING id`,
      [name]
    );
    console.log(`  Created supplier "${name}": id=${ins.rows[0].id}`);
    return ins.rows[0].id;
  }

  SUPP.ElecTest = await ensureSupplier('Electrical Testing');
  SUPP.Padel    = await ensureSupplier('Padel Build UK');
  console.log('Suppliers:', JSON.stringify(SUPP));

  // ── 3. Full dataset ──────────────────────────────────────────────────────
  // Columns: reqNum, projKey, suppKey, userKey, reqByName, amount, delivDate,
  //          reqDate, status, approverName, approvedAt, poNum, poDate, poTotal, action
  const RECORDS = [
    // ── UPDATE (exist in prod with wrong status) ──
    ['REQ-2026-0356', '9996', 'CID',      'david','David Miguel',  '86.50',    '2026-06-04','2026-06-01','processed','Adam McCormick','2026-06-02T08:00:00Z','CCE9937','2026-06-02','86.50',    'UPDATE'],
    // ── INSERT (missing from prod) ────────────────
    ['REQ-2026-0358', '9996', 'CID',      'david','David Miguel',  '118.80',   '2026-06-05','2026-06-02','processed','Adam McCormick','2026-06-02T08:15:00Z','CCE9938','2026-06-02','118.80',   'INSERT'],
    ['REQ-2026-0359', '3117', 'Alistair', 'luke', 'Luke Jarvis',   '500.00',   '2026-06-16','2026-06-02','contracts_approved','David Miguel','2026-06-02T09:00:00Z',null,null,null,'INSERT'],
    ['REQ-2026-0360', '3096', 'Altrad',   'luke', 'Luke Jarvis',   '856.13',   '2026-06-10','2026-06-02','processed','Adam McCormick','2026-06-02T12:20:00Z','CCE9939','2026-06-02','856.13',   'INSERT'],
    ['REQ-2026-0361', '9996', 'Lancs',    'adam', 'Adam McCormick','3000.00',  '2026-06-02','2026-06-02','processed','Adam McCormick','2026-06-02T12:30:00Z','CCE9940','2026-06-02','3000.00',  'INSERT'],
    ['REQ-2026-0362', '9997', 'LC',       'alex', 'Alex Jones',    '215.45',   '2026-06-02','2026-06-02','processed','Adam McCormick','2026-06-02T12:35:00Z','CCE9941','2026-06-02','215.45',   'INSERT'],
    ['REQ-2026-0363', '9997', 'Fairfax',  'alex', 'Alex Jones',    '795.00',   '2026-06-04','2026-06-02','processed','Adam McCormick','2026-06-02T12:39:00Z','CCE9942','2026-06-02','795.00',   'INSERT'],
    ['REQ-2026-0364', '3117', 'JB',       'niall','Niall Bruce',   '115.14',   '2026-06-03','2026-06-02','processed','Adam McCormick','2026-06-02T13:06:00Z','CCE9943','2026-06-02','115.14',   'INSERT'],
    ['REQ-2026-0365', '9996', 'CID',      'david','David Miguel',  '262.10',   '2026-06-05','2026-06-02','processed','Adam McCormick','2026-06-02T13:11:00Z','CCE9944','2026-06-02','262.10',   'INSERT'],
    ['REQ-2026-0366', '9996', 'CID',      'david','David Miguel',  '70.00',    '2026-06-08','2026-06-02','processed','Adam McCormick','2026-06-04T06:49:00Z','CCE9947','2026-06-04','70.00',    'INSERT'],
    ['REQ-2026-0367', '9997', 'Lynx',     'adam', 'Adam McCormick','4260.00',  '2026-06-08','2026-06-02','processed','Adam McCormick','2026-06-04T06:54:00Z','CCE9948','2026-06-04','4260.00',  'INSERT'],
    ['REQ-2026-0368', '9996', 'CID',      'david','David Miguel',  '261.30',   '2026-06-03','2026-06-02','processed','Adam McCormick','2026-06-03T13:15:00Z','CCE9946','2026-06-03','261.30',   'INSERT'],
    ['REQ-2026-0369', '3117', 'JB',       'niall','Niall Bruce',   '352.80',   '2026-06-08','2026-06-02','processed','Adam McCormick','2026-06-05T06:46:00Z','CCE9951','2026-06-05','352.80',   'INSERT'],
    ['REQ-2026-0370', '3096', 'Metal',    'luke', 'Luke Jarvis',   '694.98',   '2026-06-10','2026-06-04','processed','Luke Jarvis',   '2026-06-04T14:54:00Z','CCE9950','2026-06-04','694.98',   'INSERT'],
    ['REQ-2026-0371', '3117', 'JB',       'adam', 'Adam McCormick','97.00',    '2026-06-08','2026-06-02','processed','Adam McCormick','2026-06-05T12:10:00Z','CCE9952','2026-06-05','97.00',    'INSERT'],
    ['REQ-2026-0372', '3117', 'JB',       'adam', 'Adam McCormick','3575.00',  '2026-06-08','2026-06-02','processed','Adam McCormick','2026-06-05T12:13:00Z','CCE9953','2026-06-05','3575.00',  'INSERT'],
    ['REQ-2026-0373', '3135', 'LS1',      'adam', 'Adam McCormick','216.00',   '2026-06-08','2026-06-08','processed','Adam McCormick','2026-06-08T10:02:00Z','CCE9954','2026-06-08','216.00',   'INSERT'],
    ['REQ-2026-0374', '3117', 'JB',       'niall','Niall Bruce',   '287.85',   '2026-06-08','2026-06-08','processed','Adam McCormick','2026-06-08T11:35:00Z','CCE9955','2026-06-08','287.85',   'INSERT'],
    ['REQ-2026-0375', '6001', 'ElecTest', 'chloe','Chloe Roys',    '2950.00',  '2026-06-12','2026-06-08','processed','Chloe Roys',    '2026-06-09T06:56:00Z','CCE9956','2026-06-09','2950.00',  'INSERT'],
    ['REQ-2026-0376', '3117', 'Whitelocks','adam','Adam McCormick','4120.00',  '2026-06-10','2026-06-09','processed','David Miguel',  '2026-06-09T10:07:00Z','CCE9957','2026-06-09','4120.00',  'INSERT'],
    ['REQ-2026-0377', '3117', 'JB',       'adam', 'Adam McCormick','213.44',   '2026-06-09','2026-06-09','processed','David Miguel',  '2026-06-09T10:08:00Z','CCE9958','2026-06-09','213.44',   'INSERT'],
    ['REQ-2026-0378', '9996', 'CID',      'david','David Miguel',  '65.00',    '2026-06-12','2026-06-09','processed','David Miguel',  '2026-06-09T13:42:00Z','CCE9959','2026-06-09','65.00',    'INSERT'],
    ['REQ-2026-0379', '3117', 'Fairfax',  'niall','Niall Bruce',   '570.00',   '2026-06-15','2026-06-09','processed','David Miguel',  '2026-06-09T13:45:00Z','CCE9960','2026-06-09','570.00',   'INSERT'],
    ['REQ-2026-0380', '3128', 'Padel',    'adam', 'Adam McCormick','185250.00','2026-08-03','2026-06-09','processed','David Miguel',  '2026-06-09T13:47:00Z','CCE9961','2026-06-09','185250.00','INSERT'],
    ['REQ-2026-0381', '3117', 'JB',       'niall','Niall Bruce',   '1777.30',  '2026-06-15','2026-06-09','contracts_approved','David Miguel','2026-06-09T13:49:00Z',null,null,null,'INSERT'],
    // Synthetic REQ-0382 for CCE9949 (M62 Chain Bar / Galvac / £1650)
    ['REQ-2026-0382', '3137', 'Galvac',   'adam', 'Adam McCormick','1650.00',  '2026-06-07','2026-06-02','processed','David Miguel',  '2026-06-04T07:20:00Z','CCE9949','2026-06-04','1650.00',  'INSERT'],
  ];

  let reqsInserted = 0, reqsUpdated = 0, posInserted = 0, errors = [];

  for (const rec of RECORDS) {
    const [reqNum, projKey, suppKey, userKey, reqByName, amount, delivDate,
           reqDate, status, approverName, approvedAt, poNum, poDate, poTotal, action] = rec;

    const projId = PROJ[projKey];
    const suppId = SUPP[suppKey];
    const userId = USER[userKey];

    if (!projId) { errors.push(`${reqNum}: unknown project key ${projKey}`); continue; }
    if (!suppId) { errors.push(`${reqNum}: unknown supplier key ${suppKey}`); continue; }
    if (!userId) { errors.push(`${reqNum}: unknown user key ${userKey}`); continue; }

    try {
      let reqId;

      if (action === 'UPDATE') {
        const existing = await client.query(
          `SELECT id FROM requisitions WHERE requisition_number = $1`, [reqNum]
        );
        if (existing.rows.length === 0) {
          errors.push(`${reqNum}: not found for UPDATE — inserting instead`);
          action = 'INSERT'; // fall through below
        } else {
          reqId = existing.rows[0].id;
          await client.query(
            `UPDATE requisitions SET
               project_id=$1, supplier_id=$2, requested_by_id=$3, requested_by_name=$4,
               request_date=$5, delivery_date=$6, total_amount=$7, status=$8,
               contracts_approved_by_name=$9, contracts_approved_at=$10,
               delivery_method='delivered', delivery_address='', updated_at=NOW()
             WHERE id=$11`,
            [projId, suppId, userId, reqByName, reqDate, delivDate,
             amount, status, approverName, approvedAt, reqId]
          );
          await client.query(`DELETE FROM requisition_items WHERE requisition_id=$1`, [reqId]);
          await client.query(
            `INSERT INTO requisition_items (requisition_id, description, quantity, unit, unit_price, total_price)
             VALUES ($1, 'Items as per original purchase requisition PDF', 1, 'lot', $2, $2)`,
            [reqId, amount]
          );
          reqsUpdated++;
          console.log(`  UPDATED ${reqNum}: £${amount} → ${status}`);
        }
      }

      if (action === 'INSERT') {
        const existing = await client.query(
          `SELECT id FROM requisitions WHERE requisition_number = $1`, [reqNum]
        );
        if (existing.rows.length > 0) {
          reqId = existing.rows[0].id;
          console.log(`  ${reqNum} already exists (id=${reqId}), skipping insert`);
        } else {
          const ins = await client.query(
            `INSERT INTO requisitions
               (requisition_number, project_id, supplier_id, requested_by_id, requested_by_name,
                request_date, delivery_date, delivery_method, delivery_address,
                status, contracts_approved_by_name, contracts_approved_at, total_amount)
             VALUES ($1,$2,$3,$4,$5,$6,$7,'delivered','',$8,$9,$10,$11)
             RETURNING id`,
            [reqNum, projId, suppId, userId, reqByName,
             reqDate, delivDate, status, approverName, approvedAt, amount]
          );
          reqId = ins.rows[0].id;
          await client.query(
            `INSERT INTO requisition_items (requisition_id, description, quantity, unit, unit_price, total_price)
             VALUES ($1, 'Items as per original purchase requisition PDF', 1, 'lot', $2, $2)`,
            [reqId, amount]
          );
          reqsInserted++;
          console.log(`  INSERTED ${reqNum}: id=${reqId}, £${amount} → ${status}`);
        }
      }

      // Create PO if applicable
      if (poNum && reqId) {
        const poCk = await client.query(
          `SELECT id FROM purchase_orders WHERE po_number = $1`, [poNum]
        );
        if (poCk.rows.length > 0) {
          console.log(`    PO ${poNum} already exists`);
        } else {
          await client.query(
            `INSERT INTO purchase_orders
               (po_number, requisition_id, approved_by_name, issue_date, status, issued_at, total_amount)
             VALUES ($1,$2,$3,$4,'issued',$5,$6)`,
            [poNum, reqId, approverName, poDate, `${poDate}T12:00:00Z`, poTotal]
          );
          posInserted++;
          console.log(`    CREATED PO ${poNum}: £${poTotal}`);
        }
      }
    } catch (e) {
      errors.push(`${reqNum}: ${e.message}`);
      console.error(`  ERROR ${reqNum}: ${e.message}`);
    }
  }

  await client.end();

  console.log('\n════════════════════════════════════════════');
  console.log(`PRODUCTION RESTORATION COMPLETE`);
  console.log(`  REQs inserted : ${reqsInserted}`);
  console.log(`  REQs updated  : ${reqsUpdated}`);
  console.log(`  POs created   : ${posInserted}`);
  if (errors.length) {
    console.log(`  Errors (${errors.length}):`);
    errors.forEach(e => console.log('   -', e));
  } else {
    console.log('  No errors.');
  }
  console.log('════════════════════════════════════════════');
}

run().catch(e => { console.error('Fatal:', e.message); process.exit(1); });

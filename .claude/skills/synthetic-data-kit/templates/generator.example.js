#!/usr/bin/env node
/**
 * Example generator built on the synthetic-data-kit library: customers → orders → daily counts,
 * with deliberate edge cases, a validation report and a manifest. Copy it into a project and
 * replace the domain; keep the structure.
 *
 *   node generator.example.js [--out ./data/example] [--seed 42]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRng } from '../lib/rng.js';
import { addDays, weekdays } from '../lib/time.js';
import { toCsv } from '../lib/csv.js';
import { covers, inRange, oneOf, references, report, unique } from '../lib/integrity.js';
import { recordFiles } from '../lib/manifest.js';
import { exampleEmail, personName } from '../lib/names.js';

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i === -1 ? d : process.argv[i + 1];
};
const OUT = resolve(arg('out', './data/example'));
const SEED = Number(arg('seed', 42));

/** Pure: build every file in memory, so tests can compare against the committed output. */
export function buildDataset(seed = SEED) {
  const rng = createRng(seed);

  // 1. Reference data
  const regions = [
    { region_id: 'R1', name: 'North' },
    { region_id: 'R2', name: 'South' },
  ];
  const products = [
    { sku: 'SKU-1', name: 'Widget', price: 12.5 },
    { sku: 'SKU-2', name: 'Gadget', price: 30 },
  ];

  // 2. Entities
  const pr = rng.fork('customers');
  const customers = Array.from({ length: 50 }, (_, i) => ({
    customer_id: `C-${String(i + 1).padStart(4, '0')}`,
    name: personName(pr),
    email: exampleEmail(pr),
    region_id: pr.weighted([
      ['R1', 3],
      ['R2', 1],
    ]),
    segment: pr.weighted([
      ['retail', 7],
      ['business', 3],
    ]),
  }));

  // 3–4. Decisions and events
  const or = rng.fork('orders');
  const days = weekdays('2027-01-04', '2027-01-29');
  const orders = [];
  for (const c of customers) {
    for (let k = or.int(0, 4); k > 0; k--) {
      const p = or.pick(products);
      orders.push({
        order_id: `O-${String(orders.length + 1).padStart(5, '0')}`,
        customer_id: c.customer_id,
        sku: p.sku,
        quantity: Math.round(or.normal(2, 1, 1, 10)),
        ordered_on: or.pick(days),
        status: 'paid',
      });
    }
  }

  // 5. Edge cases on their own stream, so adding one does not reshuffle the rest
  const ir = rng.fork('issues');
  const refund = ir.pick(orders);
  refund.status = 'refunded';
  orders.push({
    ...refund,
    order_id: `O-${String(orders.length + 1).padStart(5, '0')}`,
    status: 'refunded',
  }); // known issue: duplicate refund

  const daily = days.map((d) => ({
    date: d,
    orders: orders.filter((o) => o.ordered_on === d).length,
    next_day: addDays(d, 1),
  }));

  return {
    'regions.csv': toCsv(regions),
    'products.csv': toCsv(products),
    'customers.csv': toCsv(customers),
    'orders.csv': toCsv(orders),
    'daily_orders.csv': toCsv(daily),
    _rows: { customers, orders, products, regions },
  };
}

function validate({ customers, orders, products, regions }) {
  const refundsPerOrder = orders
    .filter((o) => o.status === 'refunded')
    .reduce(
      (m, o) =>
        m.set(
          `${o.customer_id}|${o.sku}|${o.ordered_on}`,
          (m.get(`${o.customer_id}|${o.sku}|${o.ordered_on}`) ?? 0) + 1,
        ),
      new Map(),
    );
  return report('Example dataset', [
    unique(customers, 'customer_id'),
    unique(orders, 'order_id'),
    references(customers, 'region_id', regions, 'region_id'),
    references(orders, 'customer_id', customers, 'customer_id'),
    references(orders, 'sku', products, 'sku'),
    oneOf(orders, 'status', ['paid', 'refunded']),
    inRange(orders, 'quantity', 1, 10),
    covers(
      'known issue: an order refunded twice',
      [...refundsPerOrder.values()].filter((n) => n > 1).length,
    ),
  ]);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const { _rows, ...files } = buildDataset();
  mkdirSync(OUT, { recursive: true });
  const written = Object.entries(files).map(([name, content]) => {
    writeFileSync(join(OUT, name), content);
    return join(OUT, name);
  });
  recordFiles(OUT, written);
  process.exit(validate(_rows) ? 1 : 0);
}

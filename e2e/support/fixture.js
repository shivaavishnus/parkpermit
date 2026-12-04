// Ground truth from the synthetic UAT fixture (data/fixtures/uat). Only ids and allocation attributes
// are read here. Names are loaded only so tests can prove they never leak into the UI or API.
import fs from 'node:fs';
import path from 'node:path';
import { FIXTURE_DIR } from './env.js';

function csvRows(file) {
  const [header, ...rows] = fs.readFileSync(path.join(FIXTURE_DIR, file), 'utf8').trim().split('\n');
  const keys = header.split(',');
  return rows.map((line) => Object.fromEntries(line.split(',').map((v, i) => [keys[i], v])));
}

export function fixtureApplicants() {
  return csvRows('applications.csv').map((r) => ({
    id: r.id,
    name: r.name,
    vehicle: r.vehicle,
    shift: r.shift,
    accessibility: r.accessibility_permit === 'yes',
    active: r.active_on_campus === 'yes',
    prefs: [r.pref_1, r.pref_2, r.pref_3],
  }));
}

// General capacity = total - accessible - visitor - reserved (car); total - accessible - visitor (bike).
export function fixtureLots() {
  return Object.fromEntries(
    csvRows('lots.csv').map((r) => [
      r.lot_id,
      {
        name: r.name,
        car: Number(r.car_total) - Number(r.car_accessible) - Number(r.car_visitor) - Number(r.car_reserved),
        bike: Number(r.bike_total) - Number(r.bike_accessible) - Number(r.bike_visitor) - Number(r.bike_reserved),
        carAccessible: Number(r.car_accessible),
      },
    ]),
  );
}

export const SHIFT_WINDOWS = { early: ['early'], afternoon: ['afternoon'], night: ['night'], varies: ['early', 'afternoon', 'night'] };

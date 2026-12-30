/** Runs PGlite outside Jest, which does not support the dynamic imports it needs. */
import { parentPort } from 'node:worker_threads';

import { PGlite } from '@electric-sql/pglite';

const database = await PGlite.create();

parentPort.on('message', async ({ sql, parameters }) => {
  try {
    // Only a single statement can have parameters.
    const results = parameters ? [await database.query(sql, parameters)] : await database.exec(sql);
    parentPort.postMessage({ rows: results.at(-1)?.rows ?? [] });
  } catch (error) {
    parentPort.postMessage({ errorMessage: error.message });
  }
});

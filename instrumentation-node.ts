import { startWorker } from './lib/orders/worker';

// Background order/supplier worker. Set WORKER=off to run a web-only server.
if (process.env.WORKER !== 'off') startWorker();

// Každý paralelní proces Playwrightu má vlastní web, databázi i náhradní poštu.
export const STACKS = Math.max(1, Number(process.env.TEST_WORKERS) || 3);
export const HOST = '127.0.0.1';
export const webPort = (i) => 4310 + i;
export const mailPort = (i) => 4340 + i;
// Cron Worker běží jednou a má vlastní poštu.
export const CRON_PORT = 4370;
export const CRON_MAIL_PORT = 4371;

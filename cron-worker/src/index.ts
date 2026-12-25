/// <reference types="@cloudflare/workers-types" />

// Měsíční kontrola platnosti Gmail refresh tokenu.
// Běží samostatně, protože Cloudflare Pages cron triggery nepodporuje.

import { sendAlert, getGmailAccessToken, type AlertEnv, type GmailEnv } from '../../src/server/email.ts';

interface CronEnv extends AlertEnv, GmailEnv {}

export default {
  async scheduled(_controller: ScheduledController, env: CronEnv, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil((async () => {
      let failure: unknown = null;
      try {
        await getGmailAccessToken(env);
      } catch (err) {
        failure = err;
      }
      if (failure) {
        console.error('Monthly token check failed:', failure);
        await sendAlert(
          env,
          'Sokol Kramolna: Gmail token expiroval',
          `Měsíční ověření Gmail refresh tokenu selhalo.\n\nChyba: ${failure}\n\nPostup obnovy viz GMAIL.md.`,
        ).catch(alertErr => console.error('Alert send failed:', alertErr));
      } else {
        await sendAlert(
          env,
          'Sokol Kramolna: Gmail token v pořádku',
          'Měsíční ověření Gmail refresh tokenu proběhlo úspěšně. Odesílání e-mailů funguje.',
        ).catch(alertErr => console.error('Alert send failed:', alertErr));
      }
    })());
  },
} satisfies ExportedHandler<CronEnv>;

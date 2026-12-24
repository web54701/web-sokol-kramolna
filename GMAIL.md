# Nastavení Gmail účtu pro odesílání e-mailů

Tento dokument popisuje, jak nakonfigurovat jiný Gmail účet pro odesílání potvrzovacích e-mailů rezervací.

---

## Krok 1 – Google Cloud projekt a Gmail API

1. Přejděte na [console.cloud.google.com](https://console.cloud.google.com)
2. Nahoře vlevo klikněte na selektor projektu → **New Project**
   - Project name: např. `sokol-kramolna-mail`
   - Klikněte **Create**
3. V levém menu: **APIs & Services → Library**
4. Vyhledejte `Gmail API` → klikněte na výsledek → **Enable**

---

## Krok 2 – Google Auth Platform (OAuth consent screen)

1. V levém menu: **APIs & Services → Google Auth Platform**
2. Klikněte **Get started**
3. Vyplňte:
   - App name: `Sokol Kramolna`
   - User support email: váš Gmail účet
4. **Next** → Audience: zvolte **External** → **Next**
5. Contact information: váš Gmail účet → **Next**
6. Odsouhlaste podmínky → **Continue** → **Create**

### Přidání testovacího uživatele

1. **Google Auth Platform → Audience** → sekce **Test users** → **Add users**
2. Přidejte adresu Gmail účtu, ze kterého chcete odesílat
3. **Save**

### Publikování do Production

1. **Google Auth Platform → Audience** → klikněte **Publish App** → **Confirm**
2. Stav se změní na **In production**

> **Důležité:** Bez publikování do Production vyprší refresh token po 7 dnech.

---

## Krok 3 – OAuth 2.0 credentials

1. **APIs & Services → Credentials → + Create Credentials → OAuth client ID**
2. Application type: **Web application**
3. Name: `sokol-mail`
4. Authorized redirect URIs → **+ Add URI** (používá ji skript z Kroku 4):
   ```
   http://localhost:8765/callback
   ```
   Pro záložní postup přes OAuth Playground přidejte i `https://developers.google.com/oauthplayground`.
5. Klikněte **Create**
6. Zkopírujte a uložte:
   - **Client ID** → hodnota pro `GMAIL_CLIENT_ID`
   - **Client Secret** → hodnota pro `GMAIL_CLIENT_SECRET`

---

## Krok 4 – Refresh token

Do `.dev.vars` nejdřív uložte `GMAIL_CLIENT_ID` a `GMAIL_CLIENT_SECRET` z Kroku 3. Pak spusťte:

```bash
npm run gmail:token
```

1. Otevře se přihlášení Google (pokud ne, zadejte do prohlížeče `http://localhost:8765/`)
2. Přihlaste se účtem, ze kterého chcete odesílat
3. Varování „Google hasn't verified this app“ → **Advanced → Go to Sokol Kramolna**
4. Povolte odesílání e-mailů

Skript nový token ověří a uloží do `.dev.vars`. Do Cloudflare ho pak vložte podle Kroku 5.

Jestli uložený token funguje, zjistíte kdykoli příkazem `npm run gmail:token -- --check`.

### Záložní postup: OAuth Playground

1. Přejděte na [developers.google.com/oauthplayground](https://developers.google.com/oauthplayground)
2. Vpravo nahoře klikněte na **⚙️ Settings**
3. Zaškrtněte **Use your own OAuth credentials**
4. Vložte Client ID a Client Secret z Kroku 3 → zavřete settings
5. V levém panelu rozbalte **Gmail API v1** → zaškrtněte:
   ```
   https://www.googleapis.com/auth/gmail.send
   ```
6. Klikněte **Authorize APIs**
7. Přihlaste se účtem, ze kterého chcete odesílat → odsouhlaste přístup
8. V kroku 2 klikněte **Exchange authorization code for tokens**
9. Zkopírujte token z pole **Refresh token** vlevo → hodnota pro `GMAIL_REFRESH_TOKEN`
   (začíná `1//`; podoba s `%2F` z pravé části stránky je zakódovaná a nefunguje)

---

## Krok 5 – Uložení hodnot

### Lokální vývoj

Otevřete soubor `.dev.vars` v kořeni projektu a vyplňte hodnoty:

```
GMAIL_CLIENT_ID=váš-client-id
GMAIL_CLIENT_SECRET=váš-client-secret
GMAIL_REFRESH_TOKEN=váš-refresh-token
```

Restartujte `npm run dev`.

### Produkce (Cloudflare Pages)

Secrets se u Pages nastavují **v dashboardu**, ne přes wrangler:

**Workers & Pages → web-sokol-kramolna → Settings → Variables and Secrets**

Přidejte (typ **Secret**) pro **obě** prostředí — Production i Preview:

```
GMAIL_CLIENT_ID
GMAIL_CLIENT_SECRET
GMAIL_REFRESH_TOKEN
```

Změna secrets se projeví až na dalším nasazení → v záložce **Deployments** klikněte
u posledního nasazení na **Retry deployment**.

### Cron Worker

Měsíční kontrolu tokenu obstarává samostatný Worker (Pages cron triggery neumí),
který má vlastní secrets — nastavte tytéž tři hodnoty i jemu:

```bash
npx wrangler secret put GMAIL_CLIENT_ID -c cron-worker/wrangler.jsonc
npx wrangler secret put GMAIL_CLIENT_SECRET -c cron-worker/wrangler.jsonc
npx wrangler secret put GMAIL_REFRESH_TOKEN -c cron-worker/wrangler.jsonc
npm run deploy:cron
```

---

## Životnost refresh tokenu

| Situace | Platnost |
|---------|----------|
| App v Production, token se pravidelně používá | Nevyprší |
| Token nepoužit 6 měsíců | Expiruje |
| Změna hesla Google účtu | Expiruje |
| Ruční odebrání přístupu v Google účtu | Expiruje |

Pokud token přestane platit, e-maily zákazníkům nechodí: rezervace se potvrdí automaticky a na
`ALERT_EMAIL` přijde upozornění s chybou `invalid_grant`.
Oprava: spusťte `npm run gmail:token` (Krok 4) a nový token vložte do Cloudflare (Krok 5).

Stav chyb: **Cloudflare Dashboard → Workers & Pages → web-sokol-kramolna → Logs**
(měsíční kontrola tokenu má vlastní logy u Workeru `sokol-kramolna-cron`).

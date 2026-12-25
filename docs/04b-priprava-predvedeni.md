# Krok 04b: Připravit zkušební web na předvedení Sokolu

## Zadání

Dostaň hotovou práci z kroku 04 na zkušební web, zprovozni na něm e-maily a připrav ho k předvedení. Pracuj samostatně. Ptej se jen tam, kde je potřeba můj účet nebo souhlas.

## Co v tomto kroku smíš a nesmíš

- Smíš měnit zkušební databázi, nastavení zkušebního prostředí a odeslat větev `feat/cloudflare-pages` na GitHub.
- Do `main` nic neslučuj, ostrý web nenasazuj a ostrou databázi neměň.
- Skutečné e-maily posílej jen na mou adresu.
- Klíče nevypisuj do konzole, do souborů v repozitáři ani do zprávy.

## Dílčí úkoly

1. **Doložit výsledek kroku 04.** Spusť `npm run lint`, `npm run build` a třikrát po sobě `npm test`.
   Výsledek: počet testů a výsledek každého ze tří běhů a seznam závad, které zůstaly označené jako očekávané. Mají to být jen závady 7 a 29.

2. **Upravit zkušební databázi.** Ověř, že opravdu pracuješ se zkušební, ne s ostrou databází. Zazálohuj ji, zjisti, které migrace už v ní jsou, a proveď jen chybějící.
   Výsledek: název databáze, seznam provedených migrací a návrh, jak je napříště spouštět samočinně před nasazením, aby na ně nebylo nutné myslet.

3. **Nasadit zkušební web.** Odešli větev na GitHub a sleduj běh až do konce. Pokud selže, najdi příčinu a oprav ji.
   Výsledek: odkaz na úspěšný běh a adresa zkušebního webu, na které jde načíst úvod i kalendář.

4. **Zprovoznit odesílání e-mailů.** Zjisti přesnou chybu, kterou vrací Google (například `invalid_grant` nebo `invalid_client`), a zda jsou klíče nastavené i pro zkušební prostředí a pro samostatnou úlohu `cron-worker`. Ověř také, že z odpovědi služby se do záznamu dostane text chyby, ale žádný klíč.
   Výsledek: příčina, provedená oprava a skutečně doručená zpráva na mou adresu. Pokud je nutný nový souhlas u Googlu, připrav vše tak, abych jen potvrdil přihlášení.

5. **Připravit ukázková data.** Ve zkušební databázi ponech jen vymyšlené rezervace. Pokud najdeš údaje skutečných lidí, nemaž je a zeptej se. Sezónu tenisu nastav ve zkušební databázi dočasně tak, aby šlo rezervovat i teď v zimě.
   Výsledek: seznam ukázkových rezervací a postup, jak sezónu vrátit na 1. 4. až 31. 10.

6. **Projít předvedení na zkušebním webu.** Na počítači i v šířce mobilu: rezervace tenisu, e-mail, potvrzení, zrušení, rezervace posilovny, vstup do správy a změna otevírací doby.
   Výsledek: tabulka kroků s výsledkem a krátký scénář předvedení do 10 minut.

## Hotovo, když

- zkušební web běží v nové verzi a e-mail z něj skutečně dorazí,
- tenis i posilovna nabízejí volné termíny,
- mám adresu a scénář předvedení.

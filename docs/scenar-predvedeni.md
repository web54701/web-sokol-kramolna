# Scénář předvedení Sokolu (do 10 minut)

Zkušební web: <https://feat-cloudflare-pages.web-sokol-kramolna.pages.dev>

## Den předem

1. Obnovit ukázková data, termíny se posunou na aktuální týden:
   `npx wrangler d1 execute sokol-kramolna-db-staging --env preview --remote --file=scripts/ukazkova-data.sql`
2. Ověřit poštu: `npm run gmail:token -- --check` a jedna zkušební rezervace na vlastní e-mail.
3. Připravit si otevřenou poštu na telefonu nebo ve druhém okně.

## Průběh

| Čas | Co ukázat | Co říct |
|---|---|---|
| 0:00 | Úvod, dole otevírací doba | Tenis a posilovna mají každý svoje hodiny. |
| 1:00 | Tenis → Rezervace kurtu, šipkou na příští týden | Zelená je volno, oranžová obsazeno, šedá zavřeno nebo údržba. |
| 2:00 | Vybrat hodinu, vyplnit jméno a **vlastní e-mail**, Rezervovat | Bez registrace. Termín je držený 60 minut. |
| 3:30 | E-mail → odkaz na potvrzení → tlačítko „Potvrdit rezervaci“ | Samotné otevření odkazu nic nezmění. |
| 4:30 | Tentýž e-mail → odkaz na zrušení → „Zrušit rezervaci“ | Termín je hned zase volný. |
| 5:15 | Posilovna → Rezervace vstupu, 2 místa, vlastní e-mail | Číslo v kalendáři jsou volná místa z 15. |
| 6:30 | Pět rychlých kliknutí na logo → Posilovna → Správa, příští týden | Vstup je dočasný, před předáním ho nahradí přihlášení. |
| 7:15 | Otevřít právě vytvořenou rezervaci → Smazat | Web se zeptá a zákazníkovi pošle e-mail o zrušení. |
| 8:15 | Tenis → Správa → ozubené kolo: Po – Pá do 20:00, uložit, ukázat Kontakt | Změní se kalendář, úvod i Kontakt. **Potom vrátit na 21:00.** |
| 9:15 | Totéž na telefonu, dotazy | |

Na co si dát pozor:

- Ve formuláři používat jen vlastní e-mail, zprávy se opravdu odesílají.
- Text na stránce Tenis uvádí provoz od dubna do října; kalendář je v zimě otevřený jen kvůli předvedení.
- Kdyby e-mail nedorazil, podívat se do spamu.

## Po předvedení: vrátit sezónu na 1. 4. – 31. 10.

Na zkušebním webu: Tenis → Správa → ozubené kolo → zrušit „Otevřeno celoročně“ → od 1. dubna do 31. října → Uložit otevírací dobu.

Nebo příkazem:

```bash
npx wrangler d1 execute sokol-kramolna-db-staging --env preview --remote --command "UPDATE settings SET season_from='04-01', season_to='10-31' WHERE activity='tenis'"
```

Opětovné spuštění `scripts/ukazkova-data.sql` sezónu zase otevře na celý rok.

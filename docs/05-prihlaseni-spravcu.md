# Krok 05: Nahradit dočasný vstup do správy přihlášením

## Zadání

Zruš vstup do správy rezervací pěti kliknutími na logo a nahraď ho přihlášením e-mailem a heslem. Využij přihlašování, které už existuje pro `/admin`; druhý systém účtů nezaváděj. Krok proveď po předvedení Sokolu a před předáním.

## Rozhodnutí

| Otázka | Rozhodnutí |
|---|---|
| Účet | Stejný pro správu rezervací i pro `/admin`. |
| Délka přihlášení | 365 dní od posledního použití. Při používání se sama prodlužuje. |
| Odhlášení | Tlačítkem na daném zařízení. Změna hesla odhlásí všechna zařízení. |

## Pravidla

- Po každém dílčím úkolu spusť celou sadu testů a změnu ulož do Gitu.
- Testy dočasného vstupu (A10) nahraď testy přihlášení.
- Ostrá data neměň. Úpravy databáze připrav jako migrace.

## Dílčí úkoly

1. **Zavést přihlášení do správy rezervací.** Přidej viditelný, nenápadný odkaz (například v patičce). Po přihlášení se správce dostane rovnou ke správě rezervací a po obnovení stránky v ní zůstane.
   Výsledek: test přihlášení na počítači i na mobilu.

2. **Odstranit dočasný vstup.** Zruš počítání kliknutí na logo, cookie `sk_resv_admin` i adresu, která ji vydává. Všechny akce správy rezervací povol jen přihlášenému: A11 až A19 i ty, které přibyly v kroku 04, zejména změnu otevírací doby a sezóny. Seznam sestav podle kódu, ne podle soupisu.
   Výsledek: závady 7 a 29 opravené, jejich testy projdou bez označení `knownDefect` a stará cookie už přístup nedá.

3. **Prodloužit platnost přihlášení.** Změň ji z 30 na 365 dní na serveru i v cookie. Cookie musí být nedostupná skriptům (`HttpOnly`), posílaná jen šifrovaně (`Secure`) a omezená na vlastní web (`SameSite`).
   Výsledek: testy, že přihlášení vydrží zavření prohlížeče, po 364 dnech platí a prodlouží se a po 366 dnech nepoužívání neplatí.

4. **Omezit hádání hesla.** Po opakovaných chybných pokusech přihlašování dočasně zpomal nebo zablokuj, aniž by šlo cizím zaviněním trvale zablokovat účet správce.
   Výsledek: popis pravidla a test.

5. **Vyřešit zapomenuté heslo.** Ověř, co se stane, když heslo zapomene jediný správce. Navrhni nejjednodušší bezpečnou obnovu.
   Výsledek: návrh a postup pro Sokol. Před naprogramováním se mě zeptej.

6. **Připravit předání.** Sepiš, jak založit účty lidí ze Sokola a jak odstranit předváděcí účty, rezervace a blokace.
   Výsledek: postup v `docs/predani.md`. Nic nemaž bez mého souhlasu.

## Hotovo, když

- do správy rezervací se bez přihlášení nelze dostat žádnou cestou,
- celá sada projde a žádná závada spojená s přihlášením v ní nezůstala označená jako očekávaná,
- dokumentace (`docs/soupis-webu.md`, `docs/pokryti-testy.md`, `CLAUDE.md`) odpovídá novému stavu.

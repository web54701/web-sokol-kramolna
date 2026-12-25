# Soupis stránek a akcí webu Sokol Kramolna

Stav k 24. 12. 2026, větev `feat/cloudflare-pages` (commit `0bd902d`).

Aktualizováno 25. 12. 2026 po kroku 04 (oprava závad). Popis odpovídá opravenému chování. Označení **[T]** znamená, že nové chování ověřují automatické testy; přehled je v [pokryti-testy.md](pokryti-testy.md).

## Jak soupis vznikl

Kód jsem přečetl a web vyzkoušel v oddělené místní kopii mimo projekt. Kopie měla prázdnou databázi naplněnou migracemi 0001–0009, vymyšlené klíče a náhradní poštovní server. Skutečný e-mail neodešel a ostrá data se nezměnila. V kopii se od projektu lišily jen adresy Googlu a Resendu, které vedly na náhradní server.

Označení u každé položky:

- **[V]** vyzkoušeno v místní kopii,
- **[K]** jen vyčteno z kódu,
- **[T]** změněno v kroku 04 a ověřeno automatickým testem.

U akcí platí označení pro celý řádek nebo odrážku, u které stojí.

---

## 1. Stránky

### 1.1 Veřejné stránky

Web nemá pro stránky samostatné cesty. Stránku určuje parametr `?page=`, jinak naposledy otevřená stránka uložená v prohlížeči, jinak úvod. **[V]**

| Adresa | Účel | Přístup | Ověření |
|---|---|---|---|
| `/`, `/?page=home` | Úvod: hlavní obrázek, karty Tenis a Posilovna, informace | všichni | [V] |
| `/?page=onas` | O nás: text, hodnoty, historie | všichni | [V] |
| `/?page=tenis` | Tenis, záložky Přehled, Ceník, Rezervace kurtu | všichni | [V] |
| `/?page=gym` | Posilovna, záložky Přehled, Ceník, Rezervace vstupu | všichni | [V] |
| `/?page=kontakt` | Kontakt: karty, provozní doba, mapa | všichni | [V] |
| jakákoli jiná adresa, např. `/tenis` | Otevře web bez chybové stránky, s odpovědí 200 | všichni | [V] |

Záložky nemají vlastní adresu. Záložka „Správa“ na stránkách Tenis a Posilovna se objeví až po vstupu do správy rezervací (A10).

Rezervace má čtyři obrazovky: 1. Termín, 2. Vaše údaje, 3. Potvrzení, závěrečné „Rezervace přijata“. K nim patří okno s provozním řádem. **[V]**

### 1.2 Stránky z odkazů v e-mailu

| Adresa | Účel | Přístup | Ověření |
|---|---|---|---|
| `/api/reservations/confirm?token=…` | Údaje o rezervaci a tlačítko „Potvrdit rezervaci“, po stisku výsledek | kdo má odkaz | [T] |
| `/api/reservations/cancel?token=…` | Údaje o rezervaci a tlačítko „Zrušit rezervaci“, po stisku výsledek | kdo má odkaz | [T] |

### 1.3 Administrace

| Adresa | Účel | Přístup | Ověření |
|---|---|---|---|
| `/admin` | Přihlášení; po přihlášení správa webu | přihlášení e-mailem a heslem | [V] |
| `/admin/canvas?page=…` | Editační plátno vložené do administrace | zobrazí se **i bez přihlášení**, uložení server odmítne | [V] |

Plátno přijímá `page` = `home`, `onas`, `tenis`, `gym`, `kontakt`, `resv`, dále `focus` = `header`, `footer` a `mode` = `tenis`, `gym`. Začátek cesty rozhoduje: administraci otevře každá adresa začínající `/admin`. **[K]**

Obrazovky uvnitř `/admin` (vlastní adresu nemají), všechny otevřené **[V]**:

- Stránky: Domů, O nás, Tenis, Posilovna, Kontakt (živá editace nebo formulář),
- Globální: Logo a menu, Kontaktní údaje, Patička, E-maily, Rezervace — texty,
- Systém: Knihovna médií, Historie změn, Uživatelé,
- Náhled webu přes celou obrazovku.

### 1.4 Adresy rozhraní (API)

„Správce rezervací“ je ten, kdo má cookie `sk_resv_admin` (A10). „Přihlášený“ je ten, kdo se přihlásil v `/admin`. Všechny řádky jsou **[V]**, včetně odmítnutí 401 bez oprávnění.

| Metoda a adresa | Účel | Přístup | Akce |
|---|---|---|---|
| GET `/api/content` | Obsah webu včetně skrytých prvků a e-mailových šablon | všichni | A01 |
| GET `/api/reservations?activity=&from=&to=` | Obsazené hodiny bez osobních údajů | všichni | A03 |
| POST `/api/reservations` | Nová rezervace | všichni | A04 |
| GET `/api/reservations/confirm` | Stránka s údaji a tlačítkem, nic nemění | token | A07 |
| POST `/api/reservations/confirm` | Potvrzení po stisku tlačítka | token | A07 |
| GET `/api/reservations/cancel` | Stránka s údaji a tlačítkem, nic nemění | token | A08 |
| POST `/api/reservations/cancel` | Zrušení po stisku tlačítka | token | A08 |
| POST `/api/reservations/admin-session` | Vstup do správy rezervací | všichni, bez hesla | A10 |
| GET `/api/reservations/admin` | Rezervace s kontakty | správce rezervací | A11 |
| POST `/api/reservations/admin` | Ruční přidání | správce rezervací | A12 |
| POST `/api/reservations/:id` | Potvrzení | správce rezervací | A13 |
| PATCH `/api/reservations/:id` | Úprava hodin, jména, e-mailu, telefonu | správce rezervací | A14 |
| DELETE `/api/reservations/:id` | Smazání a e-mail o zrušení | správce rezervací | A15 |
| GET `/api/blocked?activity=` | Blokované termíny; neveřejnou poznámku vidí jen správce | všichni | A03 |
| POST `/api/blocked` | Přidání blokace | správce rezervací | A16 |
| PATCH `/api/blocked/:id` | Úprava blokace | správce rezervací | A17 |
| DELETE `/api/blocked/:id` | Smazání blokace | správce rezervací | A18 |
| GET `/api/settings?activity=` | Ověřování e-mailem, sezóna a otevírací doba | všichni | A03 |
| PATCH `/api/settings?activity=` | Změna ověřování, sezóny a otevírací doby | správce rezervací | A19, A36 |
| POST `/api/auth/login` | Přihlášení | všichni | A20 |
| POST `/api/auth/logout` | Odhlášení | všichni | A21 |
| GET `/api/auth/me` | Kdo je přihlášen | přihlášený | A20 |
| POST `/api/admin/content` | Nový prvek obsahu | přihlášený | A23 |
| PATCH `/api/admin/content/:id` | Úprava, skrytí, viditelnost | přihlášený | A22, A24, A25 |
| DELETE `/api/admin/content/:id` | Smazání prvku | přihlášený | A26 |
| PUT `/api/admin/content/reorder` | Pořadí prvků | přihlášený | A27 |
| GET `/api/admin/content/revisions` | Posledních 100 záznamů historie | přihlášený | A28 |
| GET `/api/admin/media` | Seznam obrázků | přihlášený | A29 |
| POST `/api/admin/media` | Nahrání obrázku | přihlášený | A29 |
| DELETE `/api/admin/media/:id` | Smazání obrázku | přihlášený | A31 |
| GET `/media/:key` | Výdej nahraného obrázku | všichni | A29 |
| GET `/api/admin/users` | Seznam uživatelů | přihlášený | A32 |
| POST `/api/admin/users` | Nový uživatel | přihlášený | A32 |
| PATCH `/api/admin/users/:id` | Změna hesla nebo jména | přihlášený | A33 |
| DELETE `/api/admin/users/:id` | Smazání uživatele | přihlášený | A34 |

Nesprávná metoda má vrátit 405 (vyzkoušeno na `PUT /api/reservations`). Neznámá adresa pod `/api/` vrací v sestavené verzi úvodní stránku s kódem 200, ve vývojovém režimu chybu 500. **[V]**

Mimo web běží ještě samostatný cron Worker bez veřejné funkce (A35).

---

## 2. Akce

### Návštěvník

#### A01 Zobrazení webu a přechod mezi stránkami

- **Kdo:** návštěvník.
- **Postup:** 1. otevře web, 2. klikne na položku menu, kartu na úvodu nebo logo.
- **Správně:** zobrazí se zvolená stránka a v menu se zvýrazní. **[V]**
- **Chybně:** když obsah z databáze nepřijde (chyba nebo 3 sekundy čekání), použije se výchozí obsah z kódu. Chyba 500 **[V]**, čekání 3 sekundy **[K]**.
- **Uloží se:** stránka a záložky do prohlížeče (`sk-proto-state`). Nic se neodesílá. **[K]**
- **Pozor:** adresa se po kliknutí nemění. Kdo přijde přes `/?page=tenis`, přejde na Kontakt a obnoví stránku, je zpět na Tenise. **[V]**

#### A02 Mobilní menu

- **Kdo:** návštěvník při šířce do 640 bodů.
- **Postup:** 1. klikne na ikonu menu, 2. vybere stránku, nebo menu zavře křížkem či kliknutím mimo.
- **Správně:** menu se otevře, po výběru se zavře a stránka se změní. **[V]** Zavření křížkem a kliknutím mimo **[K]**.
- **Chybně:** nemá chybové zadání. **Uloží se:** jako A01.

#### A03 Výběr termínu (krok 1)

- **Kdo:** návštěvník.
- **Postup:** 1. otevře záložku rezervace, 2. šipkami vybere týden, 3. u posilovny zvolí počet míst (1–15), 4. klikne na volné hodiny, 5. klikne na Pokračovat.
- **Správně:**
  - Sousední hodiny téhož dne se spojí a souhrn ukáže datum, čas, délku a cenu (3 hodiny = 300 Kč). **[V]**
  - Klik na krajní vybranou hodinu ji odebere **[K]**, klik doprostřed nic nezmění a klik jinam začne nový výběr **[V]**.
  - Cena je 100 Kč za hodinu, u posilovny krát počet míst. **[V]**
  - Kalendář nabízí tento týden a tři další. **[V]**
  - Nabízejí se jen hodiny v sezóně a otevírací době sportoviště (A36), ostatní jsou označené jako Zavřeno. V týdnu mimo sezónu je nad kalendářem uvedeno, kdy sezóna trvá. **[T]**
- **Chybně:**
  - Na obsazenou hodinu nejde kliknout. **[V]** U minulé, blokované a plné hodiny platí totéž. **[K]**
  - Bez výběru je Pokračovat neaktivní. **[V]**
  - Když se obsazenost nenačte, kalendář ukáže chybu a tlačítko „Zkusit znovu“, termín vybrat nejde. **[T]**
  - Opožděná odpověď předchozího týdne nepřepíše týden, který je právě zobrazený. **[T]**
- **Uloží se:** nic.

#### A04 Odeslání rezervace (kroky 2 a 3)

- **Kdo:** návštěvník.
- **Postup:** 1. vyplní jméno, e-mail, případně telefon a poznámku, 2. zvolí platbu Osobně nebo Převodem, 3. klikne na Pokračovat, 4. zkontroluje údaje, 5. klikne na Rezervovat.
- **Správně:** objeví se „Rezervace přijata“ s termínem a cenou. **[V]** Text pod tím závisí na nastavení a poště:

| Ověřování | E-mail | Text | Stav rezervace | Ověření |
|---|---|---|---|---|
| zapnuto | odešel | „Zkontrolujte e-mail a potvrďte rezervaci“ | čeká na potvrzení | [V] |
| zapnuto | selhal | „Rezervace je potvrzena automaticky“ | potvrzena | stav [V], text jen v náhledu |
| vypnuto | odešel | „Potvrzení bylo odesláno na e-mail“ | potvrzena | text [V], stav [K] |
| vypnuto | selhal | „Rezervace je potvrzena“ | potvrzena | odpověď serveru [V], text jen v náhledu |

- **Chybně ve formuláři [V]:**
  - prázdné jméno: „Zadejte jméno (alespoň 2 znaky).“
  - prázdný nebo neplatný e-mail: „Zadejte platný e-mail.“
  - krátký telefon: „Zadejte platné tel. číslo (min. 9 číslic).“
  - ve všech případech i „Vyplňte prosím všechna povinná pole.“ a dál to nepustí.
- **Chybně při odeslání [V]:**
  - termín mezitím obsadil někdo jiný (409): „Vybraný termín byl mezitím obsazen. Vyberte prosím jiný čas.“
  - výpadek spojení: „Nepodařilo se odeslat rezervaci. Zkuste to prosím znovu.“
- **Kontrola na serveru [T]:** stejná pravidla jako formulář platí i při přímém volání API. Server odmítne neplatný e-mail, minulý termín, neznámou aktivitu, nesmyslný počet míst, hodinu mimo provoz i blokovaný termín (400 nebo 409) a cenu spočítá sám.
- **Souběh [T]:** kontrola volného místa a uložení jsou jeden příkaz databáze. Když dva lidé odešlou stejný termín najednou, uspěje jen jeden, druhý dostane 409.
- **Lhůta [T]:** nepotvrzená rezervace drží termín 60 minut od vytvoření, pak se uvolní. Lhůta je uvedená v kroku 3, na závěrečné obrazovce i v e-mailu.
- **Uloží se:** rezervace do databáze (aktivita, datum, hodiny, místa, jméno, e-mail, telefon, poznámka, platba, cena, čas vytvoření, token). Jméno, e-mail a telefon také do prohlížeče (`skp-contact`) pro příští vyplnění. **[K]**
- **Odešle se:** e-mail zákazníkovi. Při zapnutém ověřování se souhrnem a odkazy na potvrzení a zrušení **[V]**, při vypnutém se souhrnem a odkazem na zrušení (odeslání **[V]**, obsah **[K]**). Když pošta selže, odejde upozornění správci, ať je ověřování zapnuté, nebo vypnuté. **[V]**

#### A05 Zobrazení provozního řádu

- **Kdo:** návštěvník v kroku 2.
- **Postup:** 1. klikne na „provozním řádem“, 2. okno zavře tlačítkem, křížkem nebo kliknutím mimo.
- **Správně:** otevře se okno s řádem, zavření tlačítkem funguje. **[V]** Ostatní způsoby zavření **[K]**.
- **Chybně:** nemá. **Uloží se:** nic.

#### A06 Po dokončení rezervace

- **Kdo:** návštěvník.
- **Postup:** klikne na Hotovo, nebo na Nová rezervace.
- **Správně:** Hotovo vrátí na Přehled. Nová rezervace začne od kroku 1, kontakt zůstane, poznámka a termín se vymažou. **[K]**
- **Chybně:** nemá. **Uloží se:** nic.

#### A07 Potvrzení rezervace odkazem z e-mailu

- **Kdo:** zákazník.
- **Postup:** 1. klikne na odkaz v e-mailu, 2. zkontroluje údaje o rezervaci, 3. stiskne „Potvrdit rezervaci“. Pouhé otevření odkazu nic nezmění. **[T]**
- **Správně:** „Rezervace byla úspěšně potvrzena. Děkujeme!“ **[V]**
- **Chybně:** už potvrzená rezervace to oznámí (200) **[V]**, zrušená nebo neznámá „nebyla nalezena“ (404) **[V]**, odkaz bez tokenu je neplatný (400) **[V]**, po uplynutí 60 minut web oznámí, že lhůta vypršela (410) **[T]**.
- **Uloží se:** čas potvrzení.

#### A08 Zrušení rezervace odkazem z e-mailu

- **Kdo:** zákazník.
- **Postup:** 1. klikne na odkaz v e-mailu, 2. zkontroluje údaje, 3. stiskne „Zrušit rezervaci“. Pouhé otevření odkazu nic nezmění. **[T]**
- **Správně:** rezervace se **smaže** z databáze a termín se uvolní. **[V]**
- **Chybně [V]:** znovu použitý nebo neznámý odkaz „Rezervace nebyla nalezena nebo již byla zrušena.“ (404), bez tokenu neplatný odkaz (400).
- **Odešle se:** nic, ani správci. **[K]**

#### A09 Odkazy v patičce

- **Kdo:** návštěvník.
- **Postup:** klikne na „Ochrana osobních údajů“ nebo „Provozní řád areálu“.
- **Dnešní stav:** oba odkazy ve výchozím obsahu nikam nevedou. **[V]** Cíl se doplňuje v administraci (Patička).

### Správce rezervací

#### A10 Vstup do správy rezervací

- **Kdo:** kdokoli, kdo postup zná. Heslo se nevyžaduje; podle komentáře v kódu je to dočasné řešení pro předváděcí provoz.
- **Postup:** 1. pětkrát do 2 sekund klikne na obrázek loga, 2. otevře Tenis nebo Posilovnu, 3. záložku Správa.
- **Správně:** v hlavičce je štítek „Správce“ a přibude záložka Správa. **[V]**
- **Chybně:** méně nebo pomalejší kliknutí nic neudělá, při nedostupném serveru zůstane správa skrytá. **[K]**
- **Uloží se:** cookie `sk_resv_admin` do zavření prohlížeče.
- **Pozor:** po obnovení stránky záložka i štítek zmizí, obsah Správy ale zůstane otevřený. **[V]**

#### A11 Prohlížení rezervací

- **Kdo:** správce rezervací.
- **Postup:** 1. vybere týden (tento a osm dalších), 2. klikne na řádek v seznamu nebo na číslo v kalendáři.
- **Správně:** kalendář a seznam ukážou rezervace, detail ukáže kontakty a stav. **[V]** Víc rezervací v jedné hodině posilovny otevře nejdřív jejich seznam. **[K]**
- **Chybně:** když se načtení nepovede, zobrazí se chyba a tlačítko „Zkusit znovu“. **[T]**
- **Uloží se:** nic.
- **Pozor:** poznámka zákazníka, způsob platby a cena se v detailu nezobrazují. **[K]**

#### A12 Ruční přidání rezervace

- **Kdo:** správce rezervací.
- **Postup:** 1. označí hodiny v kalendáři, 2. Přidat rezervaci, 3. vyplní jméno, případně další údaje, 4. potvrdí.
- **Správně:** rezervace přibude rovnou jako potvrzená. **[V]**
- **Chybně:** bez jména je tlačítko neaktivní **[V]**; obsazený termín vrátí „Vybraný termín je obsazen.“ (409) **[V]**; neplatné údaje, blokovaný termín a hodinu mimo provoz server odmítne stejně jako u zákazníka **[T]**.
- **Uloží se:** rezervace bez tokenu. **Odešle se:** nic. **[K]**
- **Pozor:** formulář nemá počet míst, u posilovny se vždy uloží jedno. **[K]**

#### A13 Potvrzení rezervace správcem

- **Postup:** 1. otevře detail nepotvrzené rezervace, 2. Potvrdit.
- **Správně:** stav se změní na Potvrzeno. **[V]**
- **Chybně:** druhé potvrzení nic nezmění **[V]**; chybu serveru web ukáže; propadlou rezervaci, jejíž termín mezitím obsadil někdo jiný, potvrdit nejde (409) **[T]**.
- **Uloží se:** čas potvrzení. **Odešle se:** nic. **[K]**

#### A14 Úprava rezervace

- **Postup:** 1. otevře detail, 2. tužkou změní jméno, e-mail nebo telefon, případně tlačítky + a − hodiny, 3. uloží.
- **Správně:** změna se projeví v detailu i seznamu. Jméno a hodiny **[V]** v prohlížeči, e-mail **[V]** přes API, telefon **[K]**.
- **Chybně [V]:** kolize hodin „Vybraný termín koliduje s jinou rezervací.“ (409), prázdné jméno „Jméno nesmí být prázdné.“ (400). Neplatný e-mail server odmítne (400). **[T]**
- **Uloží se:** změněné pole. **Odešle se:** nic, cena se nepřepočítá. **[K]**
- **Posilovna:** hodiny lze rozšířit, dokud se rezervace vejde do kapacity 15 míst. **[T]**

#### A15 Smazání rezervace správcem

- **Postup:** 1. otevře detail, 2. Smazat, 3. potvrdí dotaz webu.
- **Správně:** rezervace zmizí. **[V]** Zákazníkovi odejde e-mail o zrušení. **[T]**
- **Chybně:** neexistující číslo vrátí úspěch, neplatné číslo 400. **[V]**
- **Uloží se:** řádek se smaže. **Odešle se:** e-mail o zrušení. U proběhlého termínu a u rezervace bez e-mailu se neposílá nic. **[T]**

#### A16 Přidání blokace

- **Postup:** 1. Přidat blokování, 2. zvolí každý týden nebo konkrétní datum, 3. celý den nebo hodiny, 4. případně poznámku a zda je veřejná, 5. uloží.
- **Správně:** blokace je v seznamu a termín je pro veřejnost šedý. **[V]**
- **Chybně:** bez data je tlačítko neaktivní **[V]**; server bez typu, dne nebo data vrátí 400 **[V]**.
- **Uloží se:** blokace. Na dříve vytvořené rezervace nemá vliv. **[K]**

#### A17 Úprava blokace

- **Postup:** 1. klikne na blokaci, 2. změní údaje, 3. Uložit změny.
- **Správně:** seznam ukáže nové údaje. **[V]**
- **Chybně:** neexistující číslo vrátí přesto úspěch. **[V]**
- **Uloží se:** upravená blokace.

#### A18 Smazání blokace

- **Postup:** křížek v seznamu, nebo Odstranit v detailu. Web se neptá na potvrzení.
- **Správně:** blokace zmizí. **[V]**
- **Chybně:** při chybě „Chyba při mazání.“ **[K]**
- **Uloží se:** řádek se smaže.

#### A19 Zapnutí a vypnutí ověřování e-mailem

- **Postup:** 1. ozubené kolo ve Správě, 2. přepínač. Platí zvlášť pro tenis a posilovnu.
- **Správně:** popis se změní a další rezervace se řídí novým nastavením. **[V]**
- **Chybně:** bez hodnoty vrátí server 400 **[V]**; když server změnu odmítne, přepínač zůstane, jak byl, a objeví se chyba **[T]**.
- **Uloží se:** nastavení aktivity.

#### A36 Nastavení sezóny a otevírací doby

- **Kdo:** správce rezervací.
- **Postup:** 1. ozubené kolo ve Správě, 2. nastaví sezónu (nebo „Otevřeno celoročně“) a hodiny pro Po–Pá a So–Ne, 3. Uložit otevírací dobu. Platí zvlášť pro tenis a posilovnu.
- **Správně:** podle nastavení se řídí kalendář, kontrola na serveru a otevírací doba na úvodu, na Kontaktu i na stránce sportoviště. Tenis a posilovna mají každý svoje hodiny. Dříve přijaté rezervace zůstanou. **[T]**
- **Chybně:** nesmyslné hodiny nebo datum server odmítne (400). **[T]**
- **Uloží se:** nastavení aktivity. Výchozí hodnoty z migrace 0010: tenis 1. 4.–31. 10., Po–Pá 8–21, So–Ne 9–20; posilovna celoročně, Po–Pá 6–22, So–Ne 8–20.
- **Pozor:** hodiny se jinde v administraci neupravují; v Kontaktních údajích zůstala jen poznámka pod nimi.

### Administrátor webu (`/admin`)

#### A20 Přihlášení

- **Postup:** 1. otevře `/admin`, 2. zadá e-mail a heslo, 3. Přihlásit se.
- **Správně:** otevře se správa webu. **[V]**
- **Chybně:** špatné údaje „Nesprávný e-mail nebo heslo.“ (401) **[V]**; prázdná pole zastaví prohlížeč **[K]**, server vrátí 400 **[V]**.
- **Uloží se:** relace na 30 dní, čas posledního přihlášení, cookie `sk_session`. Relace se při používání prodlužuje. **[K]**

#### A21 Odhlášení

- **Postup:** Odhlásit vpravo nahoře.
- **Správně:** objeví se přihlášení a stará relace už neplatí. **[V]**
- **Chybně:** při chybě serveru se přesto zobrazí přihlášení. **[K]**
- **Uloží se:** relace se smaže.

#### A22 Úprava obsahu

- **Postup živě:** 1. vybere stránku, 2. klikne na text, 3. přepíše, 4. Enter nebo klik jinam. Esc změnu zahodí.
- **Postup formulářem:** 1. Formulářové zobrazení, 2. Upravit nebo tužka, 3. změní pole, 4. Uložit.
- **Správně:** změna je hned na webu. Živě hlavní nadpis úvodu, formulářem telefon v kontaktech. **[V]** Ostatní pole používají tentýž postup. **[K]**
- **Chybně:** prázdné hodnoty se uloží bez varování **[V]**; data nad 64 kB server odmítne **[K]**. Formulář chybu ukáže **[K]**, živá editace také a vrátí původní text **[T]**.
- **Uloží se:** nová podoba a předchozí stav do historie (nejvýš 20 na prvek).
- **Rozsah:** logo, menu, kontakty, patička, všech pět stránek, provozní řád, texty rezervace a dvě e-mailové šablony.

#### A23 Přidání prvku

- **Postup:** „+ Přidat“ ve formuláři, nebo čárkované tlačítko při živé editaci.
- **Správně:** prvek se zařadí na konec. Odstavec a karta. **[V]**
- **Chybně:** server bez zóny, typu nebo dat vrátí 400. Prázdný odstavec se uloží. **[V]**
- **Uloží se:** nový prvek a záznam v historii.

#### A24 Skrytí a zobrazení prvku

- **Postup:** ikona oka.
- **Správně:** skrytý prvek je v administraci označený. **[V]** Na webu se nezobrazí. **[K]**
- **Chybně:** neexistující prvek 404. **[V]** **Uloží se:** stav a záznam v historii.

#### A25 Zobrazení jen na počítači nebo mobilu

- **Postup:** ve formuláři výběr Všude, Jen desktop, Jen mobil.
- **Správně [V]:** Jen mobil je vidět při 390, ne při 768 a 1440. Jen desktop opačně. Hranice je 640 bodů.
- **Chybně:** neznámá hodnota 400. **[V]** **Uloží se:** volba, bez záznamu v historii. **[K]**

#### A26 Smazání prvku

- **Postup:** 1. ikona koše, 2. potvrzení dotazu.
- **Správně:** prvek zmizí. **[V]** Lze ho obnovit z historie. **[K]**
- **Chybně:** neexistující prvek 404. **[K]** **Uloží se:** smazání a záznam v historii.

#### A27 Změna pořadí

- **Postup:** šipky u prvku (formulář; živě jen menu a patička).
- **Správně:** pořadí se změní. Menu živě, hodnoty ve formuláři. **[V]**
- **Chybně:** bez zóny nebo čísel 400. **[V]** **Uloží se:** pořadí, bez záznamu v historii. **[K]**

#### A28 Historie a obnovení

- **Postup:** 1. Historie změn, 2. případně filtr, 3. Obnovit, 4. výběr polí, 5. potvrzení.
- **Správně:** web se vrátí k vybrané podobě. **[V]** „Obnovit smazané“, „Znovu skrýt“ a „Znovu zobrazit“ **[K]**.
- **Chybně:** bez vybraného pole je tlačítko neaktivní, chyba se ukáže pod seznamem. **[K]**
- **Uloží se:** obnovená podoba a předchozí stav do historie.

#### A29 Nahrání obrázku do knihovny

- **Postup:** 1. Knihovna médií, 2. Nahrát obrázek, 3. výběr souboru.
- **Správně:** obrázek přibude a je veřejně dostupný na `/media/…`. **[V]** Tlačítko pro zkopírování adresy **[K]**.
- **Chybně [V]:** jiný formát „Nepodporovaný formát. Povolené: WebP, PNG, JPEG, SVG.“, nad 5 MB „Soubor je větší než 5 MB.“
- **Uloží se:** soubor do úložiště, údaje o něm do databáze.

#### A30 Výběr a zmenšení obrázku

- **Postup:** 1. tužka u obrázku nebo karty, 2. výběr či nahrání, 3. úprava velikosti, 4. Použít.
- **Správně:** obrázek se zmenší, převede na WebP a nahraje. Karta: návrh 100 × 49 bodů. **[V]** Hlavní obrázek a logo **[K]**.
- **Chybně:** „Obrázek se nepodařilo načíst.“ **[K]** **Uloží se:** jako A29 a nová adresa do obsahu.

#### A31 Smazání obrázku

- **Postup:** 1. ikona koše, 2. potvrzení.
- **Správně:** obrázek zmizí a jeho adresa vrací 404. **[V]**
- **Chybně:** web jen varuje, že použitý obrázek se přestane zobrazovat. Skutečné použití nekontroluje. **[K]**
- **Uloží se:** soubor i záznam se smažou, bez možnosti obnovy.

#### A32 Přidání uživatele

- **Postup:** 1. Uživatelé, 2. e-mail, jméno, heslo, 3. Přidat.
- **Správně:** účet přibude v seznamu. **[V]**
- **Chybně [V]:** existující e-mail „Uživatel s tímto e-mailem už existuje.“ (409), krátké heslo „Heslo musí mít alespoň 8 znaků.“ (400), e-mail bez zavináče „Zadejte platný e-mail.“ (400).
- **Uloží se:** účet s hashem hesla. **Odešle se:** nic, heslo je nutné předat jinak. **[K]**

#### A33 Změna hesla

- **Postup:** 1. Změnit heslo u účtu, 2. nové heslo, 3. Uložit.
- **Správně:** heslo se změní a uživatel je všude odhlášen. **[V]** Po změně vlastního hesla se ukáže přihlášení s vysvětlením. **[T]**
- **Chybně:** krátké heslo 400. **[V]**
- **Uloží se:** nový hash, relace se smažou.

#### A34 Smazání uživatele

- **Postup:** 1. ikona koše, 2. potvrzení.
- **Správně:** účet zmizí. **[V]**
- **Chybně:** vlastní účet smazat nejde (400) **[V]**, posledního uživatele také ne **[K]**.
- **Uloží se:** účet se smaže.

### Automatická akce

#### A35 Měsíční kontrola poštovního přístupu

- **Kdo:** cron Worker, 1. den v měsíci v 9:00 UTC.
- **Postup:** ověří u Googlu platnost přístupu k odesílání pošty.
- **Správně:** odejde správci zpráva „Gmail token v pořádku“. **[V]**
- **Chybně:** odejde „Gmail token expiroval“ s chybou. **[V]**
- **Uloží se:** nic. Naplánované spuštění v Cloudflare ověřeno není.

---

## 3. Zobrazení

Zlom mezi mobilem a počítačem je na 640 bodech, v administraci na 760. Šířka 768 tedy už dostává rozložení pro počítač. Vodorovné přetékání jsem u obrazovek měřil, snímky většiny z nich prohlédl.

Závady nalezené v tomto oddílu opravil krok 04; obrazovky ve všech třech šířkách hlídá `tests/zobrazeni.spec.ts`. **[T]**

Všude ověřit: stránka nejde posunout do strany, text se neořezává, tlačítka jsou celá vidět a dají se stisknout.

| Obrazovka | 390 | 768 | 1440 | Zjištěno |
|---|---|---|---|---|
| Hlavička a patička | ikona menu, menu přes stránku | menu v řádku, štítek Správce nezakrývá položky | menu v řádku, obsah nejvýš 1200 bodů a uprostřed | opraveno: štítek „Správce“ při 768 nic nezakrývá |
| Úvod | karty pod sebou, informace ve dvou sloupcích | karty vedle sebe, čtyři sloupce čitelné | karty vedle sebe, čtyři sloupce | bez přetékání; 768: časy ve sloupci Provozní doba se lámou |
| O nás | vše pod sebou | text a historie vedle sebe, karty hodnot čitelné | text a historie vedle sebe | bez přetékání; 768: karty hodnot jsou velmi úzké |
| Tenis a Posilovna: Přehled | bloky pod sebou, záložky na řádku | dva sloupce, záložky celé | dva sloupce | bez přetékání |
| Tenis a Posilovna: Ceník | ceník, poznámka a tlačítko pod sebou | dva sloupce, ceny se nelámou | dva sloupce | bez přetékání |
| Rezervace, krok 1 | kalendář se posouvá uvnitř rámečku a začíná dneškem, souhrn pod ním | souhrn s tlačítkem Pokračovat pod kalendářem | kalendář a souhrn vedle sebe | opraveno: do 1100 bodů je souhrn pod kalendářem |
| Rezervace, krok 2 | pole pod sebou, chyby u polí | souhrn pod formulářem | formulář a souhrn vedle sebe | opraveno: souhrn je celý vidět |
| Rezervace, krok 3 a závěr | karty pod sebou, celý e-mail vidět | karty pod sebou | karty vedle sebe | bez přetékání |
| Provozní řád (okno) | okno se vejde a posouvá, jde zavřít | totéž | totéž | opraveno: ani stránka pod oknem nepřetéká |
| Kontakt | karty, provozní doba a mapa pod sebou | karty vlevo, mapa vpravo | totéž | bez přetékání, mapa se načetla ve všech šířkách |
| Správa rezervací a její okna | kalendář i seznam se posouvají uvnitř rámečku, okna se vejdou | totéž | celý týden vidět | bez přetékání |
| Stránky z odkazů v e-mailu | text čitelný, s okraji | text uprostřed | text uprostřed | bez přetékání |
| Administrace: přihlášení | formulář se vejde | uprostřed | uprostřed | bez přetékání |
| Administrace: živá editace | tlačítka lišty celá, plátno dost velké | totéž, menu vlevo | lišta v jednom řádku | opraveno: lišty se zalomí, plátno má na mobilu skoro celou výšku obrazovky |
| Administrace: formuláře, E-maily, Knihovna, Historie | menu nahoře, obsah pod ním, okno se vejde | menu vlevo, řádky se nelámou přes tlačítka | totéž | opraveno: „Vybrat…“ i řádky provozní doby se vejdou |
| Administrace: Uživatelé | pole pod sebou | pole a tlačítko Přidat uvnitř karty | pole v řádku | opraveno: při 768 jsou pole ve dvou sloupcích uvnitř karty |
| Administrace: Náhled | tlačítka celá, jde zavřít | tlačítko Zavřít vidět | web v plné šířce | opraveno: tlačítka jsou celá na obrazovce i na dotykovém zařízení |

---

## 4. Vnější služby

| Služba | K čemu | Nastavení (jen názvy) | Ověření |
|---|---|---|---|
| Cloudflare Pages a Functions | provoz webu a API | `wrangler.jsonc` | místní obdoba [V] |
| Cloudflare D1 | databáze: rezervace, blokace, nastavení, obsah, historie, uživatelé, relace, média | `DB` | místní obdoba [V] |
| Cloudflare R2 | nahrané obrázky | `MEDIA` | místní obdoba [V] |
| Cloudflare Workers (cron) | měsíční kontrola pošty | `cron-worker/wrangler.jsonc` | místní obdoba [V] |
| Google OAuth a Gmail API | e-maily zákazníkům | `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | jen náhradní server |
| Resend | upozornění správci | `RESEND_API_KEY`, `ALERT_EMAIL` | jen náhradní server |
| Mapy.com | mapa na Kontaktu | bez klíče, adresa v obsahu webu | [V] |
| Google Fonts | písma | bez klíče | [K] |

- Pages i cron Worker potřebují každý vlastní sadu klíčů.
- Adresa odesílatele je pevně v kódu (`src/server/email.ts`), nestačí tedy vyměnit klíče.
- Vložená mapa načítá i měřicí službu Gemius. **[V]**
- Místní `.dev.vars` obsahuje vyplněné poštovní klíče. **Rezervace přes `npm run dev` proto může odeslat skutečný e-mail.**

---

## 5. Co není ověřeno

| Co | Proč |
|---|---|
| Ostrý web na `sokol.kramolna.cz` | Adresa zatím nemá záznam v DNS |
| Web na `web-sokol-kramolna.pages.dev` | Vrací 404; jestli projekt existuje pod jinou adresou, nevím |
| Starší verze na `web-sokol-kramolna.web54701.workers.dev` | Stránka se načte, ale `/api/content` a `/api/auth/me` vracejí chybu 500. Příčinu jsem nezjišťoval a rezervace jsem záměrně nečetl, mohly by obsahovat osobní údaje |
| Skutečné doručení e-mailů, jejich vzhled a spam | V testu se nesmělo nic odeslat; platnost klíčů jsem nezkoušel |
| Klíče, databáze a cron v Cloudflare | Do účtu jsem nevstupoval |
| Data v ostré a zkušební databázi | Nečetl jsem je; test běžel na výchozím obsahu z migrací |
| Vypršení relace po 30 dnech a její prodloužení | Vyžaduje čas; jen z kódu |
| Skutečné telefony, tablety a jiné prohlížeče | Zkoušeno jen v Chromiu s nastavenou šířkou |
| Čtečky obrazovky, ovládání klávesnicí, rychlost | Není součástí zadání |
| Živá editace každého jednotlivého pole | Vyzkoušen byl nadpis úvodu, karta a menu; ostatní jen z kódu |
| Editor provozního řádu, úprava e-mailových šablon | Obrazovky jsem otevřel, změny neukládal |

---

## Příloha: zjištěné nesrovnalosti

Seznam zachycuje stav před krokem 04. Přeškrtnuté položky jsou opravené, ostatní zůstávají. **[T]**

- ~~Server přijme, co formulář odmítne (neplatný e-mail, minulé datum, neznámá aktivita, cena 0 Kč, záporný počet míst, blokovaný termín).~~
- ~~Nečitelná data vrátí chybu 500 místo 400.~~

**Chování**

- ~~Nepotvrzená rezervace drží termín bez omezení, kód ji nikdy neuvolní. **[K]**~~
- ~~Odkazy v e-mailu potvrzují a ruší už pouhým otevřením. Mohl by je spustit i program, který odkazy v poště kontroluje. **[K]**~~
- ~~Živá editace bez platného přihlášení ukáže nový text jako uložený, i když ho server odmítl. **[V]**~~
- ~~Na plátně „Rezervace — texty“ zakryje otevřený provozní řád přepínač kroků; nejdřív je nutné řád zavřít. **[V]**~~

**Texty, které neodpovídají chování**

- Pravidla tenisu uvádějí rezervaci až 21 dní dopředu. Kalendář končí nedělí třetího dalšího týdne, tedy 21 až 27 dní podle dne v týdnu. **[V]**
- ~~Tenis má být v provozu od dubna do října, kalendář ale nabízí i prosinec a leden. **[V]**~~
- ~~Kalendář nabízí každý den 8:00–21:00. O víkendu má být kurt otevřený 9:00–20:00, posilovna má jiné hodiny než kalendář každý den. **[V]**~~
- Posilovna ukazuje provozní řád tenisového kurtu. **[V]**
- Posilovna uvádí storno nejpozději 24 hodin předem, odkaz v e-mailu ruší kdykoli. **[K]**
- Ceník slibuje „potvrzovací kód“ na e-mail, chodí ale odkaz. **[V]**

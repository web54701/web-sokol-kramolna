# Přehled pokrytí testy

Akce A01–A36 odpovídají [soupisu webu](soupis-webu.md). Celou sadu (389 testů) spustí `npm test`.

**✘** označuje test známé závady: popisuje správné chování, web ho zatím nesplňuje. Sada kvůli němu neselže; ohlásí se, až závada zmizí.

## Akce ze soupisu

Všech 36 akcí má alespoň jeden test.

| Akce | Soubor | Testy |
|---|---|---|
| **A01** Zobrazení webu a přechod mezi stránkami | `web.spec.ts` | bez parametru se otevře úvod<br>menu otevře a zvýrazní stránku O nás<br>menu otevře a zvýrazní stránku Tenis<br>menu otevře a zvýrazní stránku Posilovna<br>menu otevře a zvýrazní stránku Kontakt<br>karta Tenis na úvodu otevře stránku<br>karta Posilovna na úvodu otevře stránku<br>logo vrátí na úvod<br>web si pamatuje naposledy otevřenou stránku a záložku<br>záložky Přehled, Ceník a Rezervace ukazují svůj obsah<br>Kontakt ukazuje kontakty, zvýrazněný dnešní řádek a mapu<br>neznámá adresa otevře web s odpovědí 200<br>při chybě serveru se použije výchozí obsah<br>když server neodpovídá, po 3 sekundách se použije výchozí obsah |
| **A02** Mobilní menu | `web.spec.ts` | výběr stránky menu zavře a stránku změní<br>menu zavře křížek i kliknutí mimo, stránka se nezmění |
| **A03** Výběr termínu (krok 1) | `rezervace-server.spec.ts`, `rezervace.spec.ts`, `opravneni.spec.ts` | server vydá jen obsazené časy bez osobních údajů<br>server hlídá období, aktivitu a povinné parametry<br>otevření rezervace tlačítkem na Přehledu<br>sousední hodiny se spojí a souhrn ukáže datum, čas, délku a cenu<br>krajní hodina se odebere, prostřední zůstane, klik jinam začne nový výběr<br>bez výběru je Pokračovat neaktivní<br>kalendář nabízí tento týden a tři další<br>rezervaci lze založit i v dalším týdnu<br>na obsazenou, minulou a blokovanou hodinu nejde kliknout<br>opožděná odpověď předchozího týdne neuvolní obsazený termín<br>posilovna: počet míst 1–15 násobí cenu<br>posilovna: kalendář ukáže volná místa a plnou hodinu nenabídne<br>veřejné adresy nevydají osobní údaje ani neveřejné poznámky<br>kalendář nabízí jen otevírací dobu, zavřenou hodinu nejde vybrat<br>mimo sezónu je kalendář zavřený a řekne proč<br>nepotvrzená rezervace drží termín 60 minut, potvrzená trvale |
| **A04** Odeslání rezervace (kroky 2 a 3) | `rezervace-server.spec.ts`, `rezervace.spec.ts`, `provoz.spec.ts` | server odmítne rezervaci bez pole activity<br>server odmítne rezervaci bez pole date<br>server odmítne rezervaci bez pole hours<br>server odmítne rezervaci bez pole name<br>server odmítne rezervaci bez pole email<br>server odmítne rezervaci bez pole payment<br>server odmítne i částečně obsazený termín, sousední přijme<br>posilovna: server nepustí víc než 15 míst v žádné hodině<br>souběžně odeslaný stejný termín získá jen jeden zákazník<br>posilovna: souběžné rezervace nepřekročí 15 míst<br>server odmítne neplatný e-mail<br>server odmítne datum v minulosti<br>server odmítne hodinu mimo kalendář (3:00)<br>server odmítne neznámou aktivitu<br>server odmítne záporný počet míst<br>server odmítne nula míst<br>server odmítne necelý počet míst<br>server odmítne dvě místa na kurtu<br>server odmítne neexistující datum<br>server odmítne opakovanou hodinu<br>server odmítne hodinu, která není číslo<br>server odmítne neznámý způsob platby<br>server odmítne e-mail s vloženou hlavičkou<br>server odmítne jméno z mezer<br>server odmítne hodinu mimo otevírací dobu, krajní hodiny přijme<br>server odmítne termín mimo sezónu, změna sezóny platí hned<br>server odmítne rezervaci na blokovaný termín<br>server neuloží cenu podvrženou prohlížečem<br>nečitelná data vrátí 400<br>zapnuté ověřování: e-mail má souhrn a oba odkazy<br>vypnuté ověřování: e-mail má souhrn a jen odkaz na zrušení<br>zapnuté ověřování: selhání služby oauth upozorní správce<br>zapnuté ověřování: selhání služby gmail upozorní správce<br>upozornění správci je bez překlepu<br>vypnuté ověřování: selhání pošty upozorní správce<br>odmítnutá rezervace žádný e-mail neodešle<br>vyplněná rezervace se uloží se všemi údaji<br>posilovna: uloží se počet míst a cena za všechna místa<br>ověřování zapnuto, e-mail odešel: správný text i stav<br>ověřování zapnuto, e-mail selhal: správný text i stav<br>ověřování vypnuto, e-mail odešel: správný text i stav<br>ověřování vypnuto, e-mail selhal: správný text i stav<br>formulář nepustí dál: prázdné jméno<br>formulář nepustí dál: jednopísmenné jméno<br>formulář nepustí dál: prázdný e-mail<br>formulář nepustí dál: neplatný e-mail<br>formulář nepustí dál: krátký telefon<br>telefon a poznámka jsou nepovinné<br>termín mezitím obsadil někdo jiný<br>při výpadku spojení se ukáže chyba a odeslání jde zopakovat<br>kontakt se předvyplní při příští návštěvě, poznámka ne<br>ze souhrnu se lze vrátit a údaje změnit<br>lhůtu 60 minut uvádí souhrn před odesláním, závěr i e-mail<br>důvod odmítnutí serverem se zákazníkovi ukáže |
| **A05** Zobrazení provozního řádu | `rezervace.spec.ts` | okno zavře tlačítko, křížek i kliknutí mimo |
| **A06** Po dokončení rezervace | `rezervace.spec.ts` | Hotovo vrátí na Přehled<br>Nová rezervace začne od začátku a ponechá jen kontakt |
| **A07** Potvrzení rezervace odkazem z e-mailu | `rezervace-server.spec.ts` | neznámý odkaz 404, odkaz bez tokenu 400, nic se nepotvrdí<br>zrušenou rezervaci už potvrdit nejde<br>odkaz z doručené zprávy ukáže rezervaci, potvrdí ji až tlačítko<br>po 60 minutách potvrdit nejde a termín je volný |
| **A08** Zrušení rezervace odkazem z e-mailu | `rezervace-server.spec.ts` | zrušit jde i potvrzenou rezervaci<br>neznámý odkaz 404, odkaz bez tokenu 400, nic se nesmaže<br>odkaz z doručené zprávy ukáže rezervaci, smaže ji až tlačítko a termín se uvolní |
| **A09** Odkazy v patičce | `web.spec.ts` | patička ukazuje oba odkazy a letošní rok<br>odkaz s cílem doplněným v administraci na něj vede<br>*Cíle odkazů ve výchozím obsahu chybí; co je správně, je otázka 2.* |
| **A10** Vstup do správy rezervací | `sprava-rezervaci.spec.ts` | pět kliknutí na logo ukáže štítek a záložku Správa<br>čtyři nebo pomalá kliknutí nic neudělají<br>při nedostupném serveru zůstane správa skrytá<br>✘ po obnovení stránky obsah Správy odpovídá záložkám<br>✘ bez přihlášení nelze přístup do správy rezervací získat žádnou cestou (`opravneni.spec.ts`)<br>*Vstup bez hesla je záměr pro předvedení Sokolu, před ostrým provozem ho nahradí krok 05.* |
| **A11** Prohlížení rezervací | `sprava-rezervaci.spec.ts` | kalendář, seznam a detail ukážou rezervaci s kontakty a stavem<br>lze listovat tímto a osmi dalšími týdny<br>opožděná odpověď předchozího týdne nepřepíše zobrazený týden<br>posilovna: víc rezervací v hodině otevře nejdřív seznam<br>nepovedené načtení se odliší od prázdného týdne<br>+ oprávnění (viz níže) |
| **A12** Ruční přidání rezervace | `sprava-rezervaci.spec.ts`, `rezervace-server.spec.ts` | přidaná rezervace je rovnou potvrzená a nic se neodešle<br>obsazený termín se odmítne s hláškou<br>server hlídá povinná pole a kapacitu posilovny<br>souběžná rezervace zákazníka, ruční přidání a úprava hodin se nepřekryjí<br>+ oprávnění (viz níže) |
| **A13** Potvrzení rezervace správcem | `sprava-rezervaci.spec.ts` | potvrzení změní stav, druhé už nic nezmění<br>chyba serveru se správci ukáže<br>po lhůtě ve správě není; potvrdit ji jde, jen když je termín pořád volný<br>+ oprávnění (viz níže) |
| **A14** Úprava rezervace | `sprava-rezervaci.spec.ts`, `rezervace-server.spec.ts` | jméno, e-mail a telefon se změní v detailu, seznamu i databázi<br>zrušená úprava nic nezmění<br>hodiny lze prodloužit i zkrátit<br>kolize hodin se odmítne s hláškou<br>server odmítne prázdné jméno, prázdné hodiny, prázdnou změnu i neznámou rezervaci<br>neplatný e-mail se neuloží<br>hodiny nejdou rozšířit mimo otevírací dobu ani do blokace, zkrátit ano<br>posilovna: hodiny jdou rozšířit, dokud je volná kapacita<br>posilovna: rozšíření nad kapacitu se odmítne<br>souběžná úprava hodin dvou rezervací neobsadí stejnou hodinu dvakrát<br>posilovna: souběžná úprava hodin nepřekročí 15 míst<br>+ oprávnění (viz níže) |
| **A15** Smazání rezervace správcem | `sprava-rezervaci.spec.ts` | neznámé nebo neplatné číslo nesmaže nic jiného<br>po potvrzení dotazu rezervace zmizí, termín se uvolní a zákazník dostane e-mail o zrušení<br>zamítnutý dotaz nic nesmaže ani neodešle<br>bez e-mailu a u proběhlého termínu se nic neposílá a dotaz to řekne<br>když e-mail o zrušení neodejde, správce se to dozví na místě i upozorněním<br>chyba serveru se ukáže a rezervace zůstane<br>+ oprávnění (viz níže)<br>*Úspěšná odpověď u neexistujícího čísla je otázka 17.* |
| **A16** Přidání blokace | `sprava-rezervaci.spec.ts` | blokace každý týden celý den: seznam i šedý termín pro veřejnost<br>blokace na datum a hodiny s veřejnou poznámkou<br>výběr v kalendáři předvyplní datum a hodiny<br>neveřejnou poznámku vidí jen správce<br>server odmítne blokaci bez typu, dne nebo data<br>blokace nesmaže dřívější rezervaci a platí jen pro svou aktivitu<br>+ oprávnění (viz níže) |
| **A17** Úprava blokace | `sprava-rezervaci.spec.ts` | seznam i databáze ukážou nové údaje<br>úprava neexistující blokace nezmění ostatní, bez typu a s neplatným číslem 400<br>+ oprávnění (viz níže)<br>*Úspěšná odpověď u neexistujícího čísla je otázka 17.* |
| **A18** Smazání blokace | `sprava-rezervaci.spec.ts` | křížek v seznamu i Odstranit v detailu blokaci smažou<br>při chybě se ukáže hláška a blokace zůstane<br>neplatné číslo vrátí 400 a nic nesmaže<br>+ oprávnění (viz níže) |
| **A19** Zapnutí a vypnutí ověřování e-mailem | `sprava-rezervaci.spec.ts` | vypnutí se projeví v popisu i u další rezervace, jen pro danou aktivitu<br>server bez hodnoty nebo aktivity vrátí 400<br>když server změnu odmítne, přepínač zůstane, jak byl, a správce se to dozví<br>+ oprávnění (viz níže) |
| **A20** Přihlášení | `admin-ucty.spec.ts`, `opravneni.spec.ts` | správné údaje otevřou správu webu i po obnovení stránky<br>špatné heslo i neznámý e-mail dají stejnou hlášku<br>prázdná pole zastaví formulář, server vrátí 400<br>relace se při používání prodlouží, čerstvá se nepřepisuje<br>/admin bez přihlášení ukáže jen přihlašovací formulář |
| **A21** Odhlášení | `admin-ucty.spec.ts` | objeví se přihlášení a stará relace už neplatí<br>při chybě serveru se přesto ukáže přihlášení |
| **A22** Úprava obsahu | `admin-obsah.spec.ts`, `opravneni.spec.ts` | živě: Enter i klik jinam uloží, Esc zahodí<br>formulářem: telefon v kontaktech se změní na úvodu i na Kontaktu<br>formulář Domů: každou sekci lze upravit a uložit<br>formulář O nás: každou sekci lze upravit a uložit<br>formulář Tenis: každou sekci lze upravit a uložit<br>formulář Posilovna: každou sekci lze upravit a uložit<br>formulář Kontakt: každou sekci lze upravit a uložit<br>formulář Logo a menu: každou sekci lze upravit a uložit<br>formulář Kontaktní údaje: každou sekci lze upravit a uložit<br>formulář Patička: každou sekci lze upravit a uložit<br>formulář E-maily: každou sekci lze upravit a uložit<br>formulář Rezervace — texty: každou sekci lze upravit a uložit<br>upravený provozní řád a text průvodce uvidí zákazník<br>upravená e-mailová šablona se použije v další zprávě<br>data nad 64 kB server odmítne a formulář to ukáže<br>text se značkami se nespustí jako kód<br>živá editace bez platného přihlášení neukáže změnu jako uloženou<br>plátno rezervace: přepínač kroků projde všechny obrazovky a nic neodešle<br>plátno rezervace: při otevřeném řádu jde přepnout krok<br>menu na plátně přepne upravovanou stránku<br>náhled ukáže upravovanou stránku a jde zavřít<br>plátno bez přihlášení nic neuloží<br>živá editace po odmítnutí ukáže původní stav i důvod a další pokus se uloží<br>+ oprávnění (viz níže) |
| **A23** Přidání prvku | `admin-obsah.spec.ts` | formulářem: nová hodnota se zařadí na konec<br>živě: odstavec a karta<br>server bez zóny, typu nebo dat vrátí 400<br>+ oprávnění (viz níže) |
| **A24** Skrytí a zobrazení prvku | `admin-obsah.spec.ts` | skrytá karta je v administraci označená a na webu není, pak se vrátí<br>živě: skrytá položka menu na webu není<br>živě: tlačítka položky menu nezakrývá sousední položka<br>neexistující prvek vrátí 404, neplatné číslo 400<br>+ oprávnění (viz níže) |
| **A25** Zobrazení jen na počítači nebo mobilu | `admin-obsah.spec.ts` | volba platí podle šířky, hranice je 640 bodů<br>neznámá hodnota vrátí 400 a nic nezmění<br>+ oprávnění (viz níže) |
| **A26** Smazání prvku | `admin-obsah.spec.ts` | smaže se až po potvrzení dotazu<br>živě: karta se smaže po potvrzení<br>neexistující prvek 404, neplatné číslo 400<br>+ oprávnění (viz níže) |
| **A27** Změna pořadí | `admin-obsah.spec.ts` | formulářem: šipky přesunou hodnotu, krajní jsou neaktivní<br>živě: položka menu<br>server bez zóny nebo čísel vrátí 400 a cizí zónu nepřerovná<br>+ oprávnění (viz níže) |
| **A28** Historie a obnovení | `admin-obsah.spec.ts` | web se vrátí k původní podobě a předchozí stav zůstane v historii<br>lze obnovit jen vybraná pole, bez výběru je tlačítko neaktivní<br>filtr ukáže jen vybranou stránku<br>smazaný prvek lze obnovit<br>skrytí lze vzít zpět a zopakovat<br>chyba při obnovení se ukáže pod seznamem<br>drží se 20 záznamů na prvek a uložení beze změny záznam nevytvoří<br>+ oprávnění (viz níže) |
| **A29** Nahrání obrázku do knihovny | `admin-media.spec.ts` | obrázek přibude v knihovně a je veřejně dostupný<br>jiný formát se odmítne s hláškou<br>soubor nad 5 MB se odmítne s hláškou<br>server bez souboru vrátí 400, neznámý obrázek 404<br>+ oprávnění (viz níže) |
| **A30** Výběr a zmenšení obrázku | `admin-media.spec.ts` | karta: návrh šířky 100 bodů, převod na WebP a použití na webu<br>poměr stran je uzamčený<br>hlavní obrázek: velký obrázek se zmenší na 1200 bodů<br>logo: velký obrázek se zmenší na 96 bodů<br>poškozený soubor ukáže chybu a nic nenahraje<br>formulář nabídne obrázek z knihovny<br>+ oprávnění (viz níže)<br>*Soupis uvádí návrh 100 × 49; výška ale plyne z poměru stran, pro zkušební obrázek je to 128.* |
| **A31** Smazání obrázku | `admin-media.spec.ts` | po varování obrázek zmizí a adresa vrací 404<br>neexistující obrázek 404, neplatné číslo 400<br>+ oprávnění (viz níže) |
| **A32** Přidání uživatele | `admin-ucty.spec.ts` | účet přibude v seznamu a lze se jím přihlásit<br>existující e-mail se odmítne s hláškou<br>server odmítne krátké heslo a neplatný e-mail<br>seznam uživatelů nevydá hash hesla<br>+ oprávnění (viz níže) |
| **A33** Změna hesla | `admin-ucty.spec.ts` | nové heslo platí, staré ne a uživatel je všude odhlášen<br>server odmítne krátké heslo a neplatné číslo, staré heslo platí dál<br>změna jména heslo ani přihlášení nezmění<br>po změně vlastního hesla se ukáže přihlášení<br>+ oprávnění (viz níže) |
| **A34** Smazání uživatele | `admin-ucty.spec.ts` | po potvrzení účet zmizí a už se nepřihlásí<br>vlastní (a tedy ani poslední) účet smazat nejde<br>+ oprávnění (viz níže) |
| **A35** Měsíční kontrola poštovního přístupu | `cron.spec.ts` | platný přístup: správci odejde „v pořádku“<br>neplatný přístup: správci odejde „expiroval“ s chybou<br>spouští se 1. den v měsíci v 9:00 UTC<br>*Skutečné spuštění v Cloudflare test neověří, jen zápis v nastavení a kód úlohy.* |
| **A36** Sezóna a otevírací doba | `sprava-rezervaci.spec.ts`, `provoz.spec.ts` | změna se projeví v kalendáři správce i zákazníka, na Přehledu a na serveru<br>sezónu lze zapnout, změnit i zrušit<br>neplatné hodnoty server odmítne, chyba se ukáže a nic se nezmění<br>rezervace přijatá před zkrácením otevírací doby zůstane ve správě vidět<br>úvod, Kontakt i Přehled ukazují stejné hodiny, tenis a posilovna mají každý svoje |

## Oprávnění

Soubor `opravneni.spec.ts` projde každou chráněnou adresu, čeká odmítnutí a porovná obsah tabulek (rezervace, blokace, nastavení, obsah, historie, média, uživatelé) před pokusem a po něm.

- Nesprávná metoda vrátí 405
- A11–A19 správa rezervací bez cookie vrátí 401
- A11–A19 správa rezervací s neplatnou cookie vrátí 401
- A11–A19 správa rezervací s cookie podobného názvu vrátí 401
- ✘ A10 bez přihlášení nelze přístup do správy rezervací získat žádnou cestou
- A20–A34 administrace bez cookie vrátí 401
- A20–A34 administrace s vymyšlenou relací vrátí 401
- A20–A34 administrace s prošlou relací vrátí 401
- A20–A34 administrace jen jako správce rezervací vrátí 401
- A22–A34 změny z cizího webu se odmítnou i s platným přihlášením
- A03 veřejné adresy nevydají osobní údaje ani neveřejné poznámky
- A20 /admin bez přihlášení ukáže jen přihlašovací formulář
- A22 plátno bez přihlášení nic neuloží

## Pravidla provozu

Soubor `provoz.spec.ts` ověřuje společná pravidla kalendáře a serveru: sezóna včetně krajních dnů a přes Nový rok, hodiny ve všední den a o víkendu, český čas v zimě i v létě, poznání neplatných dat a e-mailů, hodnoty nastavené migrací a doplnění textů do staršího obsahu bez přepsání úprav správce. Většina ostatních testů má kurt otevřený celoročně, aby výsledek nezávisel na ročním období.

## Rozhodnutí a testy, které je ověřují

| Rozhodnutí | Testy |
|---|---|
| Do správy se zatím vstupuje pěti kliknutími na logo | A10 pět kliknutí na logo ukáže štítek a záložku Správa; A10 bez přihlášení nelze přístup do správy rezervací získat žádnou cestou (✘ do kroku 05) |
| Nepotvrzená rezervace drží termín 60 minut, lhůta je na webu i v e-mailu | A03 nepotvrzená rezervace drží termín 60 minut, potvrzená trvale; A07 po 60 minutách potvrdit nejde a termín je volný; A13 po lhůtě ve správě není; potvrdit ji jde, jen když je termín pořád volný; A04 lhůtu 60 minut uvádí souhrn před odesláním, závěr i e-mail |
| Odkaz v e-mailu ukáže rezervaci, potvrdí nebo zruší ji až tlačítko | A07 odkaz z doručené zprávy ukáže rezervaci, potvrdí ji až tlačítko; A08 odkaz z doručené zprávy ukáže rezervaci, smaže ji až tlačítko a termín se uvolní |
| Kalendář i server se řídí sezónou a otevírací dobou | A03 kalendář nabízí jen otevírací dobu, zavřenou hodinu nejde vybrat; A03 mimo sezónu je kalendář zavřený a řekne proč; A04 server odmítne hodinu mimo otevírací dobu, krajní hodiny přijme; A04 server odmítne termín mimo sezónu, změna sezóny platí hned; A36 změna se projeví v kalendáři správce i zákazníka, na Přehledu a na serveru; A36 úvod, Kontakt i Přehled ukazují stejné hodiny, tenis a posilovna mají každý svoje |
| Smazání správcem se nejdřív zeptá, potom zákazníkovi odejde e-mail | A15 po potvrzení dotazu rezervace zmizí, termín se uvolní a zákazník dostane e-mail o zrušení; A15 zamítnutý dotaz nic nesmaže ani neodešle; A15 když e-mail o zrušení neodejde, správce se to dozví na místě i upozorněním |

## Zobrazení

Soubor `zobrazeni.spec.ts` (146 testů) otevře každou obrazovku při šířce 390, 768 a 1440 bodů. Hlídá vodorovné přetékání, dosažitelnost a zakrytí tlačítek, odkazů a polí, uříznuté texty a popisky mimo rámeček. Obrazovky:

Úvod, O nás, Kontakt, Tenis: Přehled, Posilovna: Přehled, Tenis: Ceník, Posilovna: Ceník, Mobilní menu, Hlavička správce, Rezervace tenis, krok 1, Rezervace posilovna, krok 1, Rezervace, krok 2, Rezervace, krok 2 s chybami, Provozní řád (okno), Rezervace, krok 3, Rezervace, závěr, Rezervace mimo sezónu, Stránka z e-mailu: potvrzení, Stránka z e-mailu: potvrzení, neznámý odkaz, Stránka z e-mailu: zrušení, Stránka z e-mailu: zrušení, neznámý odkaz, Správa rezervací: tenis, Správa rezervací: posilovna, Správa: detail rezervace, Správa: úprava údajů, Správa: víc rezervací v hodině, Správa: přidání rezervace, Správa: blokování, Správa: nastavení, Administrace: přihlášení, Administrace: živá editace, Administrace: živá editace rezervace, Administrace: formulář Domů, Administrace: formulář O nás, Administrace: formulář Tenis, Administrace: formulář Posilovna, Administrace: formulář Kontakt, Administrace: formulář Logo a menu, Administrace: formulář Kontaktní údaje, Administrace: formulář Patička, Administrace: formulář E-maily, Administrace: formulář Rezervace — texty, Administrace: okno úpravy s obrázkem, Administrace: okno kontaktních údajů, Administrace: Knihovna médií, Administrace: Historie změn, Administrace: okno obnovení, Administrace: Uživatelé, Administrace: Náhled. Mobilní menu se zkouší jen při 390, jinde není.

## Co testy neověřují

| Co | Proč |
|---|---|
| Skutečné doručení e-mailu, vzhled ve schránce, spam | Testy smí používat jen náhradní poštu. |
| Ostrý web, klíče a naplánované spuštění v Cloudflare | Na ostrý web se nesmí nic posílat. |
| Mapa od Mapy.com | Vnější služba je nahrazená, ověřuje se jen vložená adresa. |
| Firefox, Safari a skutečné telefony | Sada běží v Chromiu, dotyk jen napodobuje. |
| Živá editace každého jednotlivého pole | Živě se zkouší nadpis, podtitulek, odstavec, karta, menu a obrázky; přes formulář jedno pole v každé sekci. |
| Čtečky obrazovky, klávesnice, rychlost | Není v zadání ani v soupisu. |

## Nalezené závady

Opravené jsou přeškrtnuté, čísla zůstávají. Ostatní drží test označený ✘, u zobrazení by to byl řádek v seznamu `DEFECTS` (teď je prázdný). **Nové** = není v soupisu.

### Rezervace a data

1. ~~Dva současné požadavky obsadí tentýž termín vícekrát; stejně lze překročit 15 míst v posilovně. **Nové** (soupis to jen předpokládal.)~~ Opraveno.
2. ~~Server přijme, co formulář odmítne: neplatný e-mail, datum v minulosti, hodinu 3:00, neznámou aktivitu, záporný počet míst.~~ Opraveno.
3. ~~Server přijme rezervaci na blokovaný termín.~~ Opraveno.
4. ~~Cenu určuje prohlížeč, projde i 0 Kč.~~ Opraveno.
5. ~~Nečitelná data skončí chybou 500 místo 400.~~ Opraveno.
6. ~~Upozornění správci obsahuje „Reservace“.~~ Opraveno.

### Správa rezervací

7. Po obnovení stránky zůstane otevřený obsah Správy bez záložky a štítku. Neopraveno: souvisí s dočasným vstupem, který krok 04 podle zadání nemění; vyřeší krok 05.
8. ~~Nepovedené načtení vypadá jako prázdný týden.~~ Opraveno.
9. ~~Nepovedené potvrzení správce nijak neupozorní.~~ Opraveno.
10. ~~Úprava uloží neplatný e-mail.~~ Opraveno.
11. ~~V posilovně nejde rozšířit hodiny do hodiny s jinou rezervací, i když je místo.~~ Opraveno.
12. ~~Přepínač ověřování se přepne, i když server změnu odmítl.~~ Opraveno.
29. **Před ostrým provozem nutné:** do správy rezervací se dostane kdokoli bez přihlášení (pět kliknutí na logo, nebo cookie `sk_resv_admin=1`). Dočasné řešení pro předvedení, vyřeší krok 05.

### Administrace webu

13. ~~Živá editace ukáže text jako uložený, i když ho server odmítl.~~ Opraveno.
14. ~~Po změně vlastního hesla se místo přihlášení ukáže „Unauthorized“.~~ Opraveno.
15. ~~Otevřený provozní řád zakryje na plátně přepínač kroků.~~ Opraveno.
16. ~~Při živé editaci menu leží nad „Skrýt“ a „Smazat“ neviditelná tlačítka sousední položky; klik může spustit jinou akci. **Nové**~~ Opraveno.

### Oba kalendáře

17. ~~Při rychlém listování může opožděná odpověď jiného týdne přepsat zobrazený týden: obsazený termín pak vypadá jako volný a správci zmizí rezervace. **Nové**~~ Opraveno.

### Zobrazení

18. ~~768: souhrn a „Pokračovat“ jsou v kroku 1 (šířka 1100) i v kroku 2 (876) mimo obrazovku.~~ Opraveno.
19. ~~768: štítek „Správce“ zakrývá „O nás“.~~ Opraveno.
20. ~~Dlouhý e-mail v detailu rezervace vytlačí tlačítko úpravy; při 390 mimo okno. **Nové**~~ Opraveno.
21. ~~Řádky provozní doby přesahují okno úpravy, „Víkend“ a mazání nejsou vidět, a to při všech šířkách. **Nové**~~ Opraveno.
22. ~~Popisky tlačítek lišty živé editace vytékají z rámečků při 390 a 768; u textů rezervace i při 1440 (to je **nové**).~~ Opraveno.
23. ~~390: „Rezervace — texty“ má šířku 548 bodů a „Formulářové zobrazení“ je mimo obrazovku; při 768 vyčnívá z lišty.~~ Opraveno.
24. ~~390: plátno textů rezervace je vysoké jen 150 bodů a panel kroků se do něj nevejde; při 768 panel zakrývá „Pokračovat“. **Nové**~~ Opraveno.
25. ~~390: nadpis v horní liště administrace je uříznutý.~~ Opraveno.
26. ~~390: „Vybrat…“ vyčnívá za ostatní pole.~~ Opraveno.
27. ~~768: Uživatelé mají šířku 979 bodů, heslo a „Přidat“ jsou mimo kartu; na dotykovém zařízení je pak mimo obrazovku i „Zavřít náhled“.~~ Opraveno.
28. ~~390: popisky tlačítek náhledu vytékají z rámečků.~~ Opraveno.

## Otevřené otázky

Tady není jasné, co je správné chování. Testy ho proto neposuzují, nebo ověřují jen to, co je jisté.

**Web a pravidla**

1. Má se po kliknutí v menu změnit adresa? Dnes `?page=tenis` po přechodu a obnovení vrátí Tenis.
2. Kam mají vést odkazy v patičce?
3. Jak daleko dopředu lze rezervovat? Pravidla uvádějí 21 dní, kalendář nabízí 21 až 27.
4. ~~Má kalendář nabízet tenis mimo sezónu duben–říjen?~~ Rozhodnuto: ne, řídí se sezónou a hlídá ji i server.
5. ~~Má se kalendář řídit otevírací dobou?~~ Rozhodnuto: ano, hlídá ji i server. Nastavuje se ve Správě rezervací.
6. Má mít posilovna vlastní provozní řád? Dnes ukazuje řád kurtu.
7. Platí v posilovně storno 24 hodin předem? Odkaz v e-mailu ruší kdykoli.
8. Má chodit „potvrzovací kód“, jak slibuje ceník, nebo odkaz?
9. ~~Lze při vypnutém ověřování zrušit rezervaci odkazem?~~ Rozhodnuto: ano, web na odkaz v e-mailu odkazuje.

**Rezervace**

10. ~~Jak dlouho má nepotvrzená rezervace držet termín?~~ Rozhodnuto: 60 minut od vytvoření.
11. ~~Má odkaz z e-mailu rovnou potvrdit a zrušit, nebo se nejdřív zeptat?~~ Rozhodnuto: ukáže rezervaci a čeká na tlačítko.
12. Co má kalendář ukázat, když se obsazenost nenačte? Dnes je vše volné.
13. ~~Má správce dostat upozornění na selhání pošty i při vypnutém ověřování?~~ Rozhodnuto: ano.
14. Má se při změně hodin přepočítat cena a při ručním přidání zadat počet míst?
15. Má detail ukazovat poznámku, platbu a cenu?
16. ~~Má se zákazník dozvědět, že správce rezervaci smazal? Má se web před smazáním ptát?~~ Rozhodnuto: ano, obojí.
17. Má úprava či smazání neexistující rezervace nebo blokace vrátit chybu? Dnes většinou vrátí úspěch.
18. Smí jít zablokovat termín, kde už je rezervace?
19. Smí číslo v buňce kalendáře správce zakrývat konec jména?

**Administrace a přístup**

20. Smí jít uložit prázdný nadpis nebo odstavec?
21. Smí být editační plátno vidět bez přihlášení? Uložit nic nejde.
22. Smí veřejné `/api/content` vydávat i skryté prvky a e-mailové šablony?
23. Má neznámá adresa pod `/api/` vracet 404? Dnes vrací úvodní stránku s kódem 200.
24. Má web před smazáním zjistit, zda je obrázek použitý?

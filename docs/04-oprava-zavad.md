# Krok 04: Opravit nalezené závady

## Zadání

Oprav závady z oddílu „Nalezené závady“ v `docs/pokryti-testy.md` a zapracuj rozhodnutí níže. Pracuj samostatně, po dílčích úkolech a v uvedeném pořadí.

## Rozhodnutí

| Otázka | Rozhodnutí |
|---|---|
| Kdo smí do správy rezervací | Pro předvedení Sokolu zatím zůstává vstup pěti kliknutími na logo. Přihlášení řeší krok 05, tady vstup neměň. |
| Jak dlouho drží termín nepotvrzená rezervace | 60 minut od vytvoření, pak se termín uvolní. Lhůta bude uvedena na webu i v e-mailu. |
| Co udělá odkaz v e-mailu | Otevře stránku s údaji o rezervaci. Potvrzení i zrušení proběhne až po stisku tlačítka. |
| Čím se řídí kalendář | Sezónou a otevírací dobou daného sportoviště. Stejná pravidla kontroluje i server. |
| Co se stane, když správce rezervaci smaže | Web se správce nejdřív zeptá, potom zákazníkovi odešle e-mail o zrušení. |

Ostatní otevřené otázky neřeš a ponech je v seznamu.

## Pravidla

- U každé závady nejdřív ověř, že ji test zachytí. Po opravě odstraň její označení (`knownDefect` nebo řádek v `DEFECTS`).
- Testy, kterým rozhodnutí výše mění správné chování, uprav. Jiné testy neoslabuj.
- Po každém dílčím úkolu spusť celou sadu a změnu ulož do Gitu samostatně.
- Do `main` nic neslučuj a ostrá data neměň. Úpravy databáze připrav jako migrace.

## Dílčí úkoly

1. **Pojistit, aby se dočasný vstup nedostal na ostrý web.** Přidej test, že bez přihlášení nelze přístup do správy rezervací získat žádnou cestou, a označ ho jako známou závadu (`knownDefect`) s odkazem na krok 05.
   Výsledek: test v sadě a řádek v přehledu závad.

2. **Zabránit dvojí rezervaci.** Kontrola volného místa a uložení musí proběhnout v databázi jako jeden nedělitelný krok. Totéž platí pro 15 míst v posilovně a pro úpravu hodin správcem.
   Výsledek: popis řešení a úspěšné testy souběžných požadavků.

3. **Kontrolovat údaje na serveru.** Odmítni neplatný e-mail, minulé datum, čas mimo provoz, neznámou aktivitu, chybný počet míst a blokovaný termín. Cenu počítej na serveru.
   Výsledek: závady 2 až 5 a 10 opravené.

4. **Zapracovat ostatní rozhodnutí z tabulky.** Pokud otevírací dobu nebo sezónu nelze spolehlivě přečíst ze současného obsahu webu, navrhni jedno místo, kde se bude nastavovat.
   Výsledek: ke každému rozhodnutí název testu, který ho ověřuje.

5. **Opravit kalendáře a správu.**
   Výsledek: závady 6, 8, 9 a 11 až 17 opravené. Závada 7 souvisí s dočasným vstupem a vyřeší ji krok 05.

6. **Opravit zobrazení.**
   Výsledek: závady 18 až 28 opravené a snímky opravených obrazovek při šířce 390, 768 a 1440 bodů.

7. **Aktualizovat dokumentaci.**
   Výsledek: `docs/soupis-webu.md` a `docs/pokryti-testy.md` odpovídají novému chování.

## Hotovo, když

- jako očekávané zůstaly v sadě jen závady odložené do kroku 05; u každé další je napsáno, proč ji nešlo opravit,
- celá sada projde třikrát po sobě,
- na konci je seznam migrací a kroků, které je nutné provést před spuštěním ostrého webu.

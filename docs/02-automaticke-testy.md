# Krok 02: Napsat automatické testy webu Sokola

## Zadání

Napiš testy v Playwright Test podle souboru `docs/soupis-webu.md` (pokud je soupis uložen jinde, najdi ho). Pracuj samostatně: testy spouštěj, chyby v nich opravuj a ptej se jen tehdy, když bez mého rozhodnutí nelze pokračovat.

## Bezpečnost

- Testuj jen místní kopii s vlastní testovací databází.
- Nepoužívej skutečné klíče ze souboru `.dev.vars`. Použij vymyšlené klíče a náhradní poštovní server.
- Na ostrý web nic neposílej a ostrá data neměň.
- Kód webu uprav jen tam, kde to testy nezbytně potřebují (například nastavitelná adresa poštovní služby). Chování v provozu se nesmí změnit. Chyby webu v tomto kroku neopravuj.

## Dílčí úkoly

Po každém úkolu napiš krátce výsledek a pokračuj dalším.

1. **Připravit prostředí.** Výsledek: jeden příkaz, který založí databázi, spustí web i náhradní poštu a pustí testy.
2. **Otestovat rezervace a odkazy z e-mailu.** Výsledek: testy správných i chybných zadání, včetně souběžné rezervace stejného termínu a obsahu odeslaných zpráv.
3. **Otestovat správu rezervací a administraci.** Výsledek: testy všech akcí ze soupisu, včetně toho, že nepřihlášený nic nepřečte ani nezmění.
4. **Otestovat zobrazení.** Výsledek: každá stránka při šířce 390, 768 a 1440 bodů, bez vodorovného přetékání a se všemi tlačítky dosažitelnými.
5. **Zavést pravidlo do `CLAUDE.md`.** Výsledek: každá nová funkce nebo změna přidá či upraví testy; hotovo se hlásí až po průchodu celé sady.
6. **Sepsat přehled pokrytí.** Výsledek: tabulka, kde je u každé akce ze soupisu (A01 a dál) název testu, nebo důvod, proč test chybí.

## Pravidla pro testy

- Test ověřuje správné chování, ne současné. Pro známou závadu použij `test.fail` s popisem závady.
- Kde není jasné, co je správné chování, nerozhoduj sám a uveď to v seznamu otázek na konci.
- Test neoslabuj ani nepřeskakuj jen proto, aby prošel.

## Hotovo, když

- celá sada proběhne jedním příkazem a třikrát po sobě se stejným výsledkem,
- přehled pokrytí obsahuje všechny akce ze soupisu,
- na konci je seznam nalezených závad a otevřených otázek.

# Krok 03: Spouštět testy při každé změně a bez nich nic nenasadit

## Zadání

Nastav GitHub Actions tak, aby se po každém odeslání změn spustila celá sada testů a web se nasadil jen tehdy, když projde. Pracuj samostatně. Co nejde udělat bez mého účtu nebo souhlasu, připrav a na konci mi napiš přesný postup.

## Výchozí stav

Cloudflare Pages dnes podle `CLAUDE.md` sestavuje web při každém odeslání do Gitu sám. Na výsledek testů nečeká. Samotné přidání testů do GitHub Actions by proto nasazení chybné verze nezabránilo.

## Omezení

- Pracuj ve stávající větvi. Do `main` nic neslučuj a ostrý web nenasazuj, dokud není hotový krok 05 (přihlášení správců).
- Klíče nevypisuj a neukládej do repozitáře. Testy v GitHub Actions poběží jen s vymyšlenými klíči.
- V Cloudflare ani na GitHubu nic nemaž.

## Dílčí úkoly

1. **Uložit hotovou práci.** Zkontroluj, že se do repozitáře nedostane `.dev.vars` ani jiné klíče a že nejsou ani v historii. Pak ulož testy a dokumentaci do Gitu a odešli je.
   Výsledek: označení uložené změny a výsledek kontroly klíčů.

2. **Zjistit skutečný stav nasazení.** Ověř, zda je repozitář na GitHubu, zda projekt v Cloudflare Pages existuje, na jaké adrese běží a která větev je ostrá.
   Výsledek: krátká tabulka. Pokud repozitář na GitHubu není, zastav se a zeptej se.

3. **Spouštět kontrolu při každém odeslání změn.** Spusť `npm run lint`, `npm run build` a `npm test`. Při chybě ulož zprávu Playwright se snímky obrazovky.
   Výsledek: odkaz na úspěšný běh a doba jeho trvání.

4. **Nasazovat až po úspěšné kontrole.** Nasazení na Pages proveď z GitHub Actions jako úlohu závislou na úspěchu testů: `main` na ostrý web, ostatní větve na zkušební adresu. Automatické nasazování v Cloudflare vypni pro ostrou i zkušební větev, aby kontrolu neobcházelo.
   Výsledek: popis, kde se co nastavilo, a seznam toho, co musím udělat já (například vytvořit přístupový klíč s nejmenším potřebným oprávněním).

5. **Dokázat, že pojistka funguje.** Ve zkušební větvi schválně rozbij jeden test, ověř, že se nic nenasadilo, a změnu vrať.
   Výsledek: odkaz na neúspěšný běh a potvrzení, že na zkušební adrese zůstala předchozí verze.

6. **Prověřit starou verzi na Workers.** Na `web-sokol-kramolna.web54701.workers.dev` stále běží dřívější web. Zjisti, zda je k němu připojená databáze s osobními údaji a zda ho ještě něco potřebuje.
   Výsledek: doporučení, co s ním. Nic nemaž bez mého souhlasu.

7. **Upravit `CLAUDE.md`.** Popiš nový způsob nasazení a oprav větu, že web nasazuje Cloudflare po `git push`.
   Výsledek: upravený soubor uložený v Gitu.

## Hotovo, když

- každé odeslání změn spustí celou sadu,
- je předvedeno, že neúspěšný test zabrání nasazení,
- neexistuje druhá cesta, kterou by se web nasadil bez testů.

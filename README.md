# Seznam produktů pro kalkulátor spotřeby (barvy-na-drevo.cz)

Každou noc projde kategorie e-shopu a uloží `povolene-produkty.json`:
produkty, které **jsou** v `/kategorie/exterier/` a **nejsou** v
`/kategorie/naradi/`, `/kategorie/lepidla-a-tmely/` ani `/kategorie/chemie/`
(vč. podkategorií). Widget kalkulačky si soubor stahuje přes GitHub Pages.

- Změna kategorií: pole `ZAHRNOUT` a `VYLOUCIT` v `generuj-seznam.mjs`.
- Ruční spuštění: Actions → „Aktualizace seznamu produktů…“ → Run workflow.
- Pojistky: když se kategorie nestáhne celá nebo počet produktů spadne pod
  polovinu, běh skončí chybou a starý seznam zůstane (GitHub pošle e-mail).

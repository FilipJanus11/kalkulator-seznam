// Projde kategorie na barvy-na-drevo.cz a uloží seznam ID produktů,
// u kterých se má zobrazit kalkulátor spotřeby:
//   produkt JE v některé z kategorií ZAHRNOUT (vč. podkategorií)
//   a NENÍ v žádné z kategorií VYLOUCIT (vč. podkategorií).
// Výstup: povolene-produkty.json (čte ho widget na webu).

import * as cheerio from 'cheerio';
import { readFile, writeFile } from 'node:fs/promises';

const WEB = 'https://www.barvy-na-drevo.cz';
const ZAHRNOUT = ['/kategorie/exterier/'];
const VYLOUCIT = ['/kategorie/naradi/', '/kategorie/lepidla-a-tmely/', '/kategorie/chemie/'];
const PROCHAZET_PODKATEGORIE = true;
const PAUZA_MS = 400;          // šetrnost k e-shopu
const VYSTUP = 'povolene-produkty.json';

const pauza = (ms) => new Promise((r) => setTimeout(r, ms));

function cistaUrl(href, zaklad = WEB) {
  const u = new URL(href, zaklad);
  u.hash = '';
  return u.href;
}

async function stahnout(url, pokus = 1) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'barvy-na-drevo-kalkulator-seznam/1.0' },
      redirect: 'follow',
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.text();
  } catch (e) {
    if (pokus >= 3) throw new Error(`Nelze stáhnout ${url}: ${e.message}`);
    await pauza(3000 * pokus);
    return stahnout(url, pokus + 1);
  }
}

// Vrátí Set ID produktů v kategorii (všechny stránky, volitelně podkategorie)
async function idsZKategorie(start) {
  const ids = new Set();
  const navstivene = new Set();
  const fronta = [cistaUrl(start)];
  let uvedenoNaWebu = null;

  while (fronta.length) {
    const url = fronta.shift();
    if (navstivene.has(url)) continue;
    navstivene.add(url);

    const $ = cheerio.load(await stahnout(url));

    if (uvedenoNaWebu === null) {
      const n = parseInt($('.listItemsTotal strong').first().text().replace(/\D/g, ''), 10);
      uvedenoNaWebu = Number.isFinite(n) ? n : 0;
    }

    // Prázdná kategorie (nebo jen s podkategoriemi) výpis nemá – přeskočit.
    // Neúplné stažení hlídá kontrola počtu na konci.
    const vypis = $('#products');
    vypis.find('[data-micro-product-id]').each((_, el) => {
      ids.add(String($(el).attr('data-micro-product-id')));
    });

    if (navstivene.size % 200 === 0) {
      console.log(`  … ${start}: ${navstivene.size} stránek, ${ids.size} produktů`);
    }

    const dalsi = $('[data-testid="linkNextPage"], .pagination__link--next').first().attr('href');
    if (dalsi) fronta.push(cistaUrl(dalsi, url));

    if (PROCHAZET_PODKATEGORIE) {
      $('.subcategories a[href*="/kategorie/"]').each((_, a) => {
        fronta.push(cistaUrl($(a).attr('href'), url));
      });
    }

    await pauza(PAUZA_MS);
  }

  console.log(`${start}: nalezeno ${ids.size} produktů (web uvádí ${uvedenoNaWebu}), stránek ${navstivene.size}`);

  // Pojistka proti neúplnému stažení (změna šablony, výpadek)
  if (ids.size === 0 || ids.size < uvedenoNaWebu * 0.95) {
    throw new Error(`Kategorie ${start} se nestáhla celá – seznam se neukládá.`);
  }
  return ids;
}

const zahrnute = new Set();
for (const k of ZAHRNOUT) for (const id of await idsZKategorie(k)) zahrnute.add(id);

const vyloucene = new Set();
for (const k of VYLOUCIT) for (const id of await idsZKategorie(k)) vyloucene.add(id);

const produkty = [...zahrnute]
  .filter((id) => !vyloucene.has(id))
  .map(Number)
  .sort((a, b) => a - b);

// Pojistka: výrazný propad proti minulému běhu = spíš chyba než změna sortimentu
try {
  const minule = JSON.parse(await readFile(VYSTUP, 'utf8'));
  if (minule.produkty?.length > 100 && produkty.length < minule.produkty.length * 0.5) {
    throw new Error(`Počet produktů klesl z ${minule.produkty.length} na ${produkty.length} – seznam se neukládá.`);
  }
} catch (e) {
  if (e.code !== 'ENOENT' && !(e instanceof SyntaxError)) throw e;
}

const vystup = {
  zkontrolovano: new Date().toISOString().slice(0, 10),
  zahrnuto: ZAHRNOUT,
  vylouceno: VYLOUCIT,
  pocet: produkty.length,
  produkty,
};
await writeFile(VYSTUP, JSON.stringify(vystup) + '\n');
console.log(`Uloženo ${produkty.length} produktů do ${VYSTUP} (exteriér ${zahrnute.size}, vyloučeno ${vyloucene.size}).`);

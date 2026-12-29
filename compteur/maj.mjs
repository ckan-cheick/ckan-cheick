// Writes the number of profile views on the milestone of both banners.
//   node compteur/maj.mjs            reads the online counter
//   node compteur/maj.mjs --nombre 128   forces a number, for testing
import { readFile, writeFile } from "node:fs/promises";

const UTILISATEUR = process.env.PROFIL ?? "ckan-cheick";
const racine = new URL("../", import.meta.url);
const bannieres = ["assets/banniere-jour.svg", "assets/banniere-nuit.svg"];
const repere = /<!--vues(?::(\d+))?-->[\s\S]*?<!--\/vues-->/;

async function lireVues() {
  const force = process.argv.indexOf("--nombre");
  if (force > -1) return Number(process.argv[force + 1]);
  const url = `https://komarev.com/ghpvc/?username=${encodeURIComponent(UTILISATEUR)}`;
  const reponse = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!reponse.ok) throw new Error(`response ${reponse.status}`);
  const nombres = [...(await reponse.text()).matchAll(/<text[^>]*>\s*([\d,]+)\s*<\/text>/g)];
  if (!nombres.length) throw new Error("no number in the response");
  return Number(nombres.at(-1)[1].replaceAll(",", ""));
}

function dessiner(vues, { centre, corps, largeurMax, chiffres }) {
  const espace = 16; // between thousands, for a font size of 100
  const texte = String(vues);
  let x = 0;
  let traces = "";
  [...texte].forEach((c, i) => {
    if (i && (texte.length - i) % 3 === 0) x += espace;
    traces += `<path transform="translate(${x.toFixed(1)})" d="${chiffres[c].trace}"/>`;
    x += chiffres[c].largeur;
  });
  const echelle = Math.min(corps / 100, largeurMax / x);
  const [cx, base] = centre;
  // a long number is scaled down: raise its baseline to keep it centred on the stone
  const y = base - (corps / 100 - echelle) * 35;
  return `<g transform="translate(${(cx - (x * echelle) / 2).toFixed(1)} ${y.toFixed(1)}) scale(${echelle.toFixed(4)})">${traces}</g>`;
}

let vues;
try {
  vues = await lireVues();
  if (!Number.isSafeInteger(vues) || vues < 0) throw new Error(`invalid number: ${vues}`);
} catch (erreur) {
  // Service unavailable: keep the last known number.
  console.log(`::warning::Counter unreadable (${erreur.message}), banner unchanged.`);
  process.exit(0);
}

const modele = JSON.parse(await readFile(new URL("compteur/chiffres.json", racine), "utf8"));
for (const chemin of bannieres) {
  const fichier = new URL(chemin, racine);
  const svg = await readFile(fichier, "utf8");
  const actuel = svg.match(repere);
  if (!actuel) throw new Error(`marker missing from ${chemin}`);
  if (Number(actuel[1] ?? -1) === vues) continue;
  await writeFile(fichier, svg.replace(repere, () => `<!--vues:${vues}-->${dessiner(vues, modele)}<!--/vues-->`));
}
console.log(`${vues} views`);

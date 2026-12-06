// Sauvegarde de la progression dans localStorage + export / import JSON.
const CLE = "verbe.v1";
export const OBJECTIF_JOUR = 30;

function etatVide() {
  return {
    version: 1,
    xpTotal: 0,
    jours: {},          // "AAAA-MM-JJ": XP gagnés ce jour-là
    unites: {},         // id d'unité: { terminee: bool, meilleur: % , fois: n }
    revisions: {},      // id de question: { echeance: "AAAA-MM-JJ", palier: 0..3 }  (étape 3)
    reponses: { bonnes: 0, total: 0 },
    reglages: { theme: "auto", parcours: "rhetorique" },
  };
}

let etat = charger();

function charger() {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return etatVide();
    return fusion(etatVide(), JSON.parse(brut));
  } catch {
    return etatVide();
  }
}

// Complète une sauvegarde ancienne ou partielle avec les champs par défaut.
function fusion(base, donnees) {
  for (const k of Object.keys(base)) {
    if (donnees[k] === undefined) continue;
    base[k] = (base[k] && typeof base[k] === "object" && !Array.isArray(base[k]))
      ? { ...base[k], ...donnees[k] }
      : donnees[k];
  }
  return base;
}

export function sauver() {
  try {
    localStorage.setItem(CLE, JSON.stringify(etat));
  } catch {
    /* stockage plein ou navigation privée : on continue sans sauvegarde */
  }
}

export const lire = () => etat;

export function reglage(nom, valeur) {
  if (valeur === undefined) return etat.reglages[nom];
  etat.reglages[nom] = valeur;
  sauver();
}

// ----- Dates (heure locale) -----
export function cleJour(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const xpDuJour = () => etat.jours[cleJour()] || 0;

// Série : jours consécutifs avec au moins 1 XP, jusqu'à aujourd'hui
// (ou jusqu'à hier si rien n'a encore été fait aujourd'hui).
export function serie() {
  const d = new Date();
  if (!etat.jours[cleJour(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (etat.jours[cleJour(d)] > 0) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function uniteTerminee(id) {
  return !!(etat.unites[id] && etat.unites[id].terminee);
}

// ----- Leçons et révision espacée -----
// Une question ratée revient à J+1. Réussie en révision : J+3, puis J+7, puis elle sort.
const INTERVALLES = [1, 3, 7];

function dansNJours(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return cleJour(d);
}

export function noterReponse(idQuestion, juste, enRevision) {
  etat.reponses.total++;
  if (juste) etat.reponses.bonnes++;
  const r = etat.revisions[idQuestion];
  if (!juste) {
    etat.revisions[idQuestion] = { echeance: dansNJours(INTERVALLES[0]), palier: 0 };
  } else if (r && enRevision) {
    const palier = r.palier + 1;
    if (palier >= INTERVALLES.length) delete etat.revisions[idQuestion];
    else etat.revisions[idQuestion] = { echeance: dansNJours(INTERVALLES[palier]), palier };
  }
  sauver();
}

export function finirLecon({ uniteId, xp, score }) {
  etat.xpTotal += xp;
  const j = cleJour();
  etat.jours[j] = (etat.jours[j] || 0) + xp;
  if (uniteId) {
    const u = etat.unites[uniteId] || { terminee: false, meilleur: 0, fois: 0 };
    etat.unites[uniteId] = { terminee: true, meilleur: Math.max(u.meilleur, score), fois: u.fois + 1 };
  }
  sauver();
}

// Ids des questions à réviser aujourd'hui (échéance passée ou du jour).
export function revisionsDues() {
  const aujourdhui = cleJour();
  return Object.entries(etat.revisions)
    .filter(([, r]) => r.echeance <= aujourdhui)
    .sort((a, b) => a[1].echeance.localeCompare(b[1].echeance))
    .map(([id]) => id);
}

// ----- Export / import / remise à zéro -----
export function exporter() {
  const texte = JSON.stringify({ app: "verbe", exporteLe: new Date().toISOString(), ...etat }, null, 2);
  const blob = new Blob([texte], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `verbe-progression-${cleJour()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function importer(fichier) {
  const donnees = JSON.parse(await fichier.text());
  if (donnees.app !== "verbe" || typeof donnees.version !== "number") {
    throw new Error("Ce fichier n'est pas une sauvegarde de Verbe.");
  }
  delete donnees.app;
  delete donnees.exporteLe;
  etat = fusion(etatVide(), donnees);
  sauver();
}

export function remettreAZero() {
  const theme = etat.reglages.theme;
  etat = etatVide();
  etat.reglages.theme = theme;
  sauver();
}

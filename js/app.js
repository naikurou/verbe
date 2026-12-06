// Point d'entrée : navigation entre les onglets et rendu des vues.
import { chargerParcours } from "./donnees.js";
import { dessinerChemin, statuts, echapper, svg } from "./chemin.js";
import * as S from "./stockage.js";
import { lancerLecon } from "./lecon.js";

const vue = document.getElementById("vue");
const feuille = document.getElementById("feuille");
const boiteFeuille = feuille.querySelector(".feuille-boite");
const ONGLETS = ["apprendre", "nego", "coach", "progres"];
let donnees = null;
let confirmationRaz = false;

// ===== Couleurs =====
function couleurTexteSur(hex) {
  // Texte sombre sur les couleurs claires (safran), blanc sinon.
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#3b2a00" : "#ffffff";
}
function definirAccent(hex) {
  document.documentElement.style.setProperty("--accent", hex);
  document.documentElement.style.setProperty("--sur-accent", couleurTexteSur(hex));
}
const couleur = (id) => donnees?.parId[id]?.couleur || "#f2542d";

// ===== Thème =====
function appliquerTheme() {
  const t = S.reglage("theme");
  if (t === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", t);
}

// ===== Barre du haut =====
function majBarreHaut() {
  const xpJour = S.xpDuJour();
  document.getElementById("h-serie").textContent = S.serie();
  document.getElementById("h-xp").textContent = S.lire().xpTotal;
  document.getElementById("h-objectif").textContent = `${Math.min(xpJour, S.OBJECTIF_JOUR)}/${S.OBJECTIF_JOUR} XP`;
  document.getElementById("h-objectif-fill").style.width = `${Math.min(100, (xpJour / S.OBJECTIF_JOUR) * 100)}%`;
}

// ===== Toast =====
let minuteurToast;
function toast(message, type = "") {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.className = `toast ${type}`;
  el.hidden = false;
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(() => (el.hidden = true), 2600);
}

// ===== Feuille (panneau d'unité) =====
function ouvrirFeuille(html) {
  boiteFeuille.innerHTML = html;
  feuille.hidden = false;
  boiteFeuille.querySelector("button")?.focus();
}
function fermerFeuille() {
  feuille.hidden = true;
}
feuille.addEventListener("click", (e) => {
  if (e.target.closest("[data-fermer]")) fermerFeuille();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !feuille.hidden) fermerFeuille();
});

function ouvrirUnite(idUnite) {
  const parcours = donnees.liste.find((p) => p.unites.some((u) => u.id === idUnite));
  const i = parcours.unites.findIndex((u) => u.id === idUnite);
  const u = parcours.unites[i];
  const statut = statuts(parcours)[i];
  if (statut === "verrouillee") {
    toast("Termine d'abord l'unité précédente.");
    return;
  }
  const nbCartes = (u.cartes || []).length;
  const nbQuestions = (u.questions || []).length;
  const vide = nbCartes + nbQuestions === 0;
  const meilleur = S.lire().unites[u.id]?.meilleur;
  ouvrirFeuille(`
    <div class="entete">
      <span class="pastille">${svg(statut === "terminee" ? "fait" : "ouvert")}</span>
      <div>
        <p class="muet" style="margin:0;font-weight:800">${echapper(parcours.titre)} · Unité ${i + 1}</p>
        <h2 id="feuille-titre" style="margin:0">${echapper(u.titre)}</h2>
      </div>
    </div>
    ${u.resume ? `<p>${echapper(u.resume)}</p>` : ""}
    ${vide
      ? `<p class="muet">Le contenu de cette unité arrive à l'étape 2.</p>`
      : `<ul>
          <li>${nbCartes} carte${nbCartes > 1 ? "s" : ""} de leçon</li>
          <li>${nbQuestions} question${nbQuestions > 1 ? "s" : ""}</li>
          ${meilleur !== undefined ? `<li>Meilleur score : ${meilleur} %</li>` : ""}
        </ul>`}
    <div class="actions">
      <button class="btn" data-action="commencer" data-id="${echapper(u.id)}" ${vide ? "disabled" : ""}>${statut === "terminee" ? "Refaire" : "Commencer"}</button>
      <button class="btn secondaire" data-fermer>Fermer</button>
    </div>
  `);
}

boiteFeuille.addEventListener("click", (e) => {
  const b = e.target.closest('[data-action="commencer"]');
  if (!b) return;
  fermerFeuille();
  const parcours = donnees.liste.find((p) => p.unites.some((u) => u.id === b.dataset.id));
  const u = parcours.unites.find((x) => x.id === b.dataset.id);
  lancerLecon(
    { titre: u.titre, couleur: parcours.couleur, cartes: u.cartes, questions: u.questions, uniteId: u.id },
    () => afficher({ garderDefilement: true })
  );
});

// ===== Révision espacée =====
function questionsDues() {
  const index = {};
  for (const p of donnees.liste) for (const u of p.unites) for (const q of u.questions || []) index[q.id] = { q, p };
  return S.revisionsDues().map((id) => index[id]).filter(Boolean);
}

function encartRevision() {
  const dues = questionsDues();
  if (!dues.length) return "";
  return `
    <div class="carte encart-revision">
      <div>
        <h3>Révision du jour</h3>
        <p class="muet">${dues.length} question${dues.length > 1 ? "s" : ""} à revoir pour bien les retenir.</p>
      </div>
      <button class="btn" data-action="reviser">Réviser</button>
    </div>`;
}

// Mot du jour : le même toute la journée, change chaque jour.
function encartMot() {
  const mots = donnees.mots;
  if (!mots?.length) return "";
  const d = new Date();
  const n = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  const m = mots[n % mots.length];
  return `
    <details class="carte mot-du-jour">
      <summary><span class="muet">Mot du jour</span> <strong>${echapper(m.mot)}</strong></summary>
      <p>${echapper(m.definition)}</p>
      <p class="muet"><em>« ${echapper(m.exemple)} »</em></p>
    </details>`;
}

function lancerRevision() {
  const dues = questionsDues().slice(0, 10);
  if (!dues.length) return;
  lancerLecon(
    { titre: "Révision", couleur: dues[0].p.couleur, questions: dues.map((d) => d.q), revision: true },
    () => afficher({ garderDefilement: true })
  );
}

// ===== Vues =====
function vueApprendre() {
  const apprendre = donnees.liste.filter((p) => p.onglet === "apprendre");
  let actif = S.reglage("parcours");
  if (!apprendre.some((p) => p.id === actif)) actif = apprendre[0].id;
  const p = donnees.parId[actif];
  definirAccent(p.couleur);
  const faites = p.unites.filter((u) => S.uniteTerminee(u.id)).length;
  return `
    <h1 class="sr">Apprendre</h1>
    ${encartRevision()}
    ${encartMot()}
    <div class="parcours-choix" role="group" aria-label="Choisir un parcours">
      ${apprendre.map((q) => `
        <button data-parcours="${q.id}" aria-pressed="${q.id === actif}" style="--c:${q.couleur}">${echapper(q.titreCourt || q.titre)}</button>
      `).join("")}
    </div>
    <div class="bandeau">
      <div>
        <h2>${echapper(p.titre)}</h2>
        <p>${echapper(p.description)}</p>
      </div>
      <p>${faites}/${p.unites.length}</p>
    </div>
    ${dessinerChemin(p)}
  `;
}

function vueNego() {
  const p = donnees.parId.negociation;
  definirAccent(p.couleur);
  const faites = p.unites.filter((u) => S.uniteTerminee(u.id)).length;
  return `
    <div class="bandeau">
      <div>
        <h2>${echapper(p.titre)}</h2>
        <p>${echapper(p.description)}</p>
      </div>
      <p>${faites}/${p.unites.length}</p>
    </div>
    ${dessinerChemin(p)}
    <h2 class="section-titre">Outils</h2>
    <div class="carte"><h3>Prépare ta prochaine négo <span class="a-venir">Étape 4</span></h3>
      <p class="muet">Objectif, prix plancher, BATNA, intérêts de l'autre, monnaies d'échange, première offre.</p></div>
    <div class="carte"><h3>Biais et tactiques <span class="a-venir">Étape 4</span></h3>
      <p class="muet">Les biais cognitifs et les tactiques adverses, avec la parade pour chacun.</p></div>
    <div class="carte"><h3>Mode Flash <span class="a-venir">Étape 4</span></h3>
      <p class="muet">10 cartes au hasard pour réviser les biais en 2 minutes.</p></div>
  `;
}

function vueCoach() {
  definirAccent(couleur("registre"));
  return `
    <h1>Coach</h1>
    <p class="muet">Des exercices qui préparent un prompt à copier dans l'appli Claude. Tout reste sur ton téléphone.</p>
    <div class="carte"><h3>Défi du jour <span class="a-venir">Étape 4</span></h3>
      <p class="muet">Une phrase familière à reformuler en registre pro.</p></div>
    <div class="carte"><h3>Élève mon registre <span class="a-venir">Étape 4</span></h3>
      <p class="muet">Ta phrase en version courante, pro et soutenue, avec les corrections.</p></div>
    <div class="carte"><h3>Critique mon pitch <span class="a-venir">Étape 4</span></h3>
      <p class="muet">Structure, ethos, pathos, logos, tics de langage, version réécrite.</p></div>
    <div class="carte"><h3>Jeu de rôle de négociation <span class="a-venir">Étape 4</span></h3>
      <p class="muet">Claude joue un acheteur exigeant, puis te fait un débrief.</p></div>
  `;
}

function vueProgres() {
  definirAccent(couleur("quotidien"));
  const e = S.lire();
  const toutes = donnees.liste.flatMap((p) => p.unites);
  const terminees = toutes.filter((u) => S.uniteTerminee(u.id)).length;
  const precision = e.reponses.total ? Math.round((e.reponses.bonnes / e.reponses.total) * 100) + " %" : "–";

  const aujourdHui = new Date();
  const cases = [];
  for (let k = 27; k >= 0; k--) {
    const d = new Date(aujourdHui);
    d.setDate(d.getDate() - k);
    const xp = e.jours[S.cleJour(d)] || 0;
    const niveau = xp >= S.OBJECTIF_JOUR ? 2 : xp > 0 ? 1 : 0;
    const etiquette = `${d.toLocaleDateString("fr-FR")} : ${xp} XP`;
    cases.push(`<div data-niveau="${niveau}" class="${k === 0 ? "aujourdhui" : ""}" title="${etiquette}" aria-label="${etiquette}"></div>`);
  }

  const theme = S.reglage("theme");
  return `
    <h1>Progrès</h1>
    <div class="grille-stats">
      <div class="carte"><strong>${S.serie()}</strong><span>jours de série</span></div>
      <div class="carte"><strong>${e.xpTotal}</strong><span>XP au total</span></div>
      <div class="carte"><strong>${terminees}/${toutes.length}</strong><span>leçons terminées</span></div>
      <div class="carte"><strong>${precision}</strong><span>précision moyenne</span></div>
    </div>

    <h2 class="section-titre">Par parcours</h2>
    ${donnees.liste.map((p) => {
      const f = p.unites.filter((u) => S.uniteTerminee(u.id)).length;
      const pct = p.unites.length ? Math.round((f / p.unites.length) * 100) : 0;
      return `<div class="barre-parcours" style="--c:${p.couleur}">
        <div class="libelle"><span>${echapper(p.titre)}</span><span>${f}/${p.unites.length}</span></div>
        <div class="piste"><span style="width:${pct}%"></span></div>
      </div>`;
    }).join("")}

    <h2 class="section-titre">28 derniers jours</h2>
    <div class="jours" aria-label="Activité des 28 derniers jours">${cases.join("")}</div>

    <h2 class="section-titre">Affichage</h2>
    <div class="segment" role="group" aria-label="Thème">
      ${[["auto", "Auto"], ["light", "Clair"], ["dark", "Sombre"]].map(([v, l]) =>
        `<button data-theme-choix="${v}" aria-pressed="${theme === v}">${l}</button>`).join("")}
    </div>

    <h2 class="section-titre">Sauvegarde</h2>
    <p class="muet">Ta progression reste dans ce navigateur. Pour passer du PC à l'iPhone : Exporter d'un côté, Importer de l'autre.</p>
    <div class="actions">
      <button class="btn" data-action="exporter">Exporter</button>
      <button class="btn secondaire" data-action="importer">Importer</button>
      <input type="file" id="fichier-import" accept="application/json,.json" hidden>
    </div>
    <div class="actions" style="margin-top:16px">
      <button class="btn secondaire" data-action="raz">Remettre à zéro</button>
    </div>
    ${confirmationRaz ? `
      <div class="confirmation">
        <p>Effacer toute ta progression ? Exporte-la d'abord si tu veux la garder.</p>
        <div class="actions">
          <button class="btn danger" data-action="raz-ok">Oui, tout effacer</button>
          <button class="btn secondaire" data-action="raz-annuler">Annuler</button>
        </div>
      </div>` : ""}
  `;
}

const VUES = { apprendre: vueApprendre, nego: vueNego, coach: vueCoach, progres: vueProgres };

function ongletCourant() {
  const h = location.hash.slice(1);
  return ONGLETS.includes(h) ? h : "apprendre";
}

function afficher({ garderDefilement = false } = {}) {
  const onglet = ongletCourant();
  document.querySelectorAll(".onglets a").forEach((a) => {
    if (a.dataset.onglet === onglet) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  const y = window.scrollY;
  try {
    vue.innerHTML = VUES[onglet]();
  } catch (err) {
    console.error(err);
    vue.innerHTML = `<p class="etat erreur">Cette page n'a pas pu s'afficher.</p>`;
  }
  majBarreHaut();
  window.scrollTo(0, garderDefilement ? y : 0);
}

// ===== Interactions dans la vue =====
vue.addEventListener("click", (e) => {
  const cible = e.target.closest("button");
  if (!cible) return;

  if (cible.dataset.parcours) {
    S.reglage("parcours", cible.dataset.parcours);
    afficher({ garderDefilement: true });
  } else if (cible.dataset.unite) {
    ouvrirUnite(cible.dataset.unite);
  } else if (cible.dataset.themeChoix) {
    S.reglage("theme", cible.dataset.themeChoix);
    appliquerTheme();
    afficher({ garderDefilement: true });
  } else if (cible.dataset.action === "reviser") {
    lancerRevision();
  } else if (cible.dataset.action === "exporter") {
    S.exporter();
    toast("Fichier de sauvegarde créé.", "succes");
  } else if (cible.dataset.action === "importer") {
    document.getElementById("fichier-import").click();
  } else if (cible.dataset.action === "raz") {
    confirmationRaz = true;
    afficher({ garderDefilement: true });
  } else if (cible.dataset.action === "raz-annuler") {
    confirmationRaz = false;
    afficher({ garderDefilement: true });
  } else if (cible.dataset.action === "raz-ok") {
    S.remettreAZero();
    confirmationRaz = false;
    afficher({ garderDefilement: true });
    toast("Progression remise à zéro.", "succes");
  }
});

vue.addEventListener("change", async (e) => {
  if (e.target.id !== "fichier-import" || !e.target.files[0]) return;
  try {
    await S.importer(e.target.files[0]);
    afficher({ garderDefilement: true });
    toast("Progression importée.", "succes");
  } catch (err) {
    toast(err.message.startsWith("Ce fichier") ? err.message : "Fichier illisible.", "erreur");
  }
});

window.addEventListener("hashchange", () => {
  confirmationRaz = false;
  fermerFeuille();
  afficher();
});

// ===== Mode hors ligne =====
// Le service worker n'est actif qu'en HTTPS (ou sur localhost) : c'est le cas une fois l'appli en ligne.
if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Mode hors ligne indisponible :", err));
}

// ===== Démarrage =====
async function demarrer() {
  appliquerTheme();
  majBarreHaut();
  try {
    donnees = await chargerParcours();
  } catch (err) {
    console.error(err);
    const fichierLocal = location.protocol === "file:";
    vue.innerHTML = `<p class="etat erreur">${fichierLocal
      ? "Ouvre Verbe avec lancer.bat, pas en double-cliquant sur index.html."
      : "Le contenu n'a pas pu être chargé. Vérifie que la fenêtre de Verbe est toujours ouverte sur le PC, puis recharge la page."}</p>`;
    return;
  }
  afficher();
}

demarrer();

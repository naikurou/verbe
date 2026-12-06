// Moteur de leçon : cartes, puis questions une par une, puis écran de fin.
// Utilisé pour les unités et pour les sessions « Réviser ».
import * as S from "./stockage.js";
import { echapper } from "./chemin.js";

const XP_BONNE = 10;
const XP_BONUS = 5;

const ecran = document.getElementById("lecon");
let session = null;      // état de la leçon en cours
let surFin = null;       // rappel quand la leçon se ferme

function melanger(t) {
  const a = [...t];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Prépare une question : options mélangées, index de la bonne réponse recalculé.
function preparer(q) {
  if (q.type === "qcm") {
    const ordre = melanger(q.options.map((_, i) => i));
    return { ...q, choix: ordre.map((i) => q.options[i]), bonneIdx: ordre.indexOf(q.bonne) };
  }
  if (q.type === "vrai-faux") {
    return { ...q, choix: ["Vrai", "Faux"], bonneIdx: q.reponse ? 0 : 1 };
  }
  return { ...q };
}

/**
 * options : { titre, couleur, cartes, questions, uniteId (absent en révision), revision: bool }
 */
export function lancerLecon(options, rappel) {
  surFin = rappel;
  const etapes = [
    ...(options.cartes || []).map((c) => ({ genre: "carte", c })),
    ...(options.questions || []).map((q) => ({ genre: "question", q: preparer(q) })),
  ];
  session = {
    ...options,
    etapes,
    i: 0,
    total: etapes.length,
    choix: null,
    verifie: false,
    bonnes: 0,
    repondues: 0,
    ratees: [],         // ids des questions ratées
    deuxiemeTour: new Set(), // questions remises en fin de leçon (ne comptent pas au score)
    quitter: false,
  };
  document.documentElement.style.setProperty("--lecon", options.couleur);
  ecran.hidden = false;
  document.body.classList.add("en-lecon");
  rendre();
}

function fermer() {
  ecran.hidden = true;
  ecran.innerHTML = "";
  document.body.classList.remove("en-lecon");
  session = null;
  if (surFin) surFin();
}

// ===== Rendu =====
function rendre() {
  const s = session;
  const fini = s.i >= s.etapes.length;
  const avancement = Math.min(100, Math.round((Math.min(s.i, s.total) / s.total) * 100));

  if (fini) return rendreFin();

  const e = s.etapes[s.i];
  ecran.innerHTML = `
    <div class="lecon-haut">
      <button class="lecon-fermer" data-l="fermer" aria-label="Quitter la leçon">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
      <div class="lecon-barre" role="progressbar" aria-valuenow="${avancement}" aria-valuemin="0" aria-valuemax="100"><span style="width:${avancement}%"></span></div>
    </div>
    <div class="lecon-corps">${e.genre === "carte" ? corpsCarte(e.c) : corpsQuestion(e.q)}</div>
    <div class="lecon-pied ${s.verifie ? (s.dernierJuste ? "juste" : "faux") : ""}">${pied(e)}</div>
    ${s.quitter ? `
      <div class="lecon-quitter">
        <div class="carte">
          <h3>Quitter la leçon ?</h3>
          <p class="muet">Ce que tu as fait dans cette leçon ne sera pas compté.</p>
          <div class="actions">
            <button class="btn" data-l="rester">Continuer</button>
            <button class="btn secondaire" data-l="quitter-ok">Quitter</button>
          </div>
        </div>
      </div>` : ""}
  `;
  const zone = ecran.querySelector("textarea");
  if (zone && !s.libreRevele) zone.focus({ preventScroll: true });
}

function corpsCarte(c) {
  return `
    <p class="lecon-etiquette">À retenir</p>
    <h2>${echapper(c.titre)}</h2>
    <p class="lecon-texte">${echapper(c.texte)}</p>
    ${c.exemple ? `<div class="lecon-exemple"><strong>Exemple</strong><p>${echapper(c.exemple)}</p></div>` : ""}
  `;
}

function corpsQuestion(q) {
  const s = session;
  const enRevision = s.deuxiemeTour.has(q.id) && s.i >= s.total;
  const etiquette = q.type === "qcm" ? "Choisis la bonne réponse" : q.type === "vrai-faux" ? "Vrai ou faux ?" : "À toi d'écrire";
  let html = `
    <p class="lecon-etiquette">${enRevision ? "On y revient" : etiquette}</p>
    <h2 class="lecon-enonce">${echapper(q.enonce)}</h2>`;

  if (q.type === "libre") {
    html += `<textarea class="lecon-zone" rows="5" placeholder="Écris ta réponse ici…" ${s.libreRevele ? "readonly" : ""}>${echapper(s.texteLibre || "")}</textarea>`;
    if (s.libreRevele) {
      html += `
        <div class="lecon-modele">
          <strong>Réponse modèle</strong>
          <p>${echapper(q.modele)}</p>
          ${q.criteres?.length ? `<strong>Ce qu'il fallait</strong><ul>${q.criteres.map((c) => `<li>${echapper(c)}</li>`).join("")}</ul>` : ""}
        </div>`;
    }
    return html;
  }

  html += `<div class="lecon-choix ${q.type === "vrai-faux" ? "deux" : ""}">` +
    q.choix.map((txt, i) => {
      let classe = "";
      if (s.verifie) {
        if (i === q.bonneIdx) classe = "bonne";
        else if (i === s.choix) classe = "mauvaise";
      } else if (i === s.choix) classe = "choisie";
      return `<button class="option ${classe}" data-choix="${i}" ${s.verifie ? "disabled" : ""} aria-pressed="${i === s.choix}">
        <span class="touche" aria-hidden="true">${i + 1}</span><span>${echapper(txt)}</span></button>`;
    }).join("") + `</div>`;
  return html;
}

function pied(e) {
  const s = session;
  if (e.genre === "carte") {
    return `<button class="btn plein lecon-btn" data-l="suivant">Continuer</button>`;
  }
  const q = e.q;
  if (q.type === "libre") {
    if (!s.libreRevele) {
      return `<button class="btn plein lecon-btn" data-l="reveler">Voir la réponse modèle</button>`;
    }
    if (!s.verifie) {
      return `
        <p class="lecon-auto">Compare avec la réponse modèle. Honnêtement :</p>
        <div class="actions">
          <button class="btn lecon-vert" data-l="auto-bon">J'avais bon</button>
          <button class="btn secondaire" data-l="auto-revoir">À revoir</button>
        </div>`;
    }
    return bandeau(s.dernierJuste ? "Bien joué !" : "Elle reviendra en révision.", "");
  }
  if (!s.verifie) {
    return `<button class="btn plein lecon-btn" data-l="verifier" ${s.choix === null ? "disabled" : ""}>Vérifier</button>`;
  }
  return bandeau(s.dernierJuste ? "Bonne réponse !" : `Réponse : ${q.choix[q.bonneIdx]}`, q.explication);
}

function bandeau(titre, explication) {
  const juste = session.dernierJuste;
  return `
    <div class="lecon-retour" role="status">
      <h3>${juste ? icone("ok") : icone("ko")} ${echapper(titre)}</h3>
      ${explication ? `<p>${echapper(explication)}</p>` : ""}
    </div>
    <button class="btn plein lecon-btn ${juste ? "lecon-vert" : "lecon-rouge"}" data-l="suivant">Continuer</button>`;
}

const icone = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${n === "ok" ? '<path d="M5 12.5l4.5 4.5L19 7.5"/>' : '<path d="M6 6l12 12M18 6 6 18"/>'}</svg>`;

// ===== Logique =====
function enregistrerReponse(juste) {
  const s = session;
  const q = s.etapes[s.i].q;
  s.verifie = true;
  s.dernierJuste = juste;
  const premierPassage = s.i < s.total;
  if (premierPassage) {
    s.repondues++;
    if (juste) s.bonnes++;
    else {
      s.ratees.push(q.id);
      // Une question ratée revient une fois en fin de leçon (pas en révision, pas pour la réponse libre).
      if (!s.revision && q.type !== "libre") {
        s.deuxiemeTour.add(q.id);
        s.etapes.push({ genre: "question", q: preparer(s.etapes[s.i].q) });
      }
    }
    S.noterReponse(q.id, juste, s.revision);
  }
}

function suivant() {
  const s = session;
  s.i++;
  s.choix = null;
  s.verifie = false;
  s.libreRevele = false;
  s.texteLibre = "";
  if (s.i >= s.etapes.length) terminer();
  rendre();
  ecran.querySelector(".lecon-corps")?.scrollTo(0, 0);
}

function terminer() {
  const s = session;
  const xp = s.bonnes * XP_BONNE + XP_BONUS;
  const score = s.repondues ? Math.round((s.bonnes / s.repondues) * 100) : 100;
  const avantObjectif = S.xpDuJour();
  S.finirLecon({ uniteId: s.uniteId, xp, score });
  s.resultat = { xp, score, objectifAtteint: avantObjectif < S.OBJECTIF_JOUR && S.xpDuJour() >= S.OBJECTIF_JOUR };
}

function rendreFin() {
  const s = session;
  const r = s.resultat;
  const serie = S.serie();
  const message = r.score === 100 ? "Sans faute !" : r.score >= 70 ? "Bien joué !" : "Leçon terminée";
  ecran.innerHTML = `
    <div class="lecon-fin">
      <h1>${message}</h1>
      <p class="muet">${echapper(s.titre)}</p>
      <div class="fin-tuiles">
        <div class="fin-tuile xp"><span>XP gagnés</span><strong>+${r.xp}</strong></div>
        <div class="fin-tuile score"><span>Précision</span><strong>${r.score} %</strong></div>
        <div class="fin-tuile serie"><span>Série</span><strong>${serie} j</strong></div>
      </div>
      ${r.objectifAtteint ? `<p class="fin-objectif">Objectif du jour atteint : ${S.OBJECTIF_JOUR} XP.</p>` : ""}
      ${s.ratees.length ? `<p class="muet">${s.ratees.length} question${s.ratees.length > 1 ? "s reviendront" : " reviendra"} en révision demain.</p>` : ""}
    </div>
    <div class="lecon-pied"><button class="btn plein lecon-btn" data-l="fin">Continuer</button></div>
  `;
  ecran.querySelector("[data-l=fin]").focus();
}

// ===== Événements =====
ecran.addEventListener("click", (e) => {
  if (!session) return;
  const s = session;
  const opt = e.target.closest("[data-choix]");
  if (opt && !s.verifie) {
    s.choix = Number(opt.dataset.choix);
    rendre();
    return;
  }
  const b = e.target.closest("[data-l]");
  if (!b) return;
  const action = b.dataset.l;
  const q = s.etapes[s.i]?.q;
  if (action === "suivant") suivant();
  else if (action === "verifier" && s.choix !== null) { enregistrerReponse(s.choix === q.bonneIdx); rendre(); }
  else if (action === "reveler") { s.texteLibre = ecran.querySelector("textarea").value; s.libreRevele = true; rendre(); }
  else if (action === "auto-bon") { enregistrerReponse(true); rendre(); }
  else if (action === "auto-revoir") { enregistrerReponse(false); rendre(); }
  else if (action === "fermer") { if (s.i === 0 || s.i >= s.etapes.length) fermer(); else { s.quitter = true; rendre(); } }
  else if (action === "rester") { s.quitter = false; rendre(); }
  else if (action === "quitter-ok") fermer();
  else if (action === "fin") fermer();
});

ecran.addEventListener("input", (e) => {
  if (session && e.target.tagName === "TEXTAREA") session.texteLibre = e.target.value;
});

// Clavier sur PC : 1 à 4 pour choisir, Entrée pour valider / continuer, Échap pour quitter.
document.addEventListener("keydown", (e) => {
  if (!session || ecran.hidden) return;
  const dansZone = e.target.tagName === "TEXTAREA";
  if (e.key === "Escape") {
    e.preventDefault();
    ecran.querySelector("[data-l=fermer]")?.click();
    return;
  }
  if (!dansZone && /^[1-4]$/.test(e.key)) {
    const opt = ecran.querySelector(`[data-choix="${Number(e.key) - 1}"]`);
    if (opt && !opt.disabled) { e.preventDefault(); opt.click(); }
    return;
  }
  if (e.key === "Enter" && (!dansZone || e.ctrlKey || e.metaKey)) {
    // Entrée déclenche le bouton principal du pied de page.
    const btn = ecran.querySelector(".lecon-quitter [data-l=rester]") || ecran.querySelector(".lecon-pied .lecon-btn:not([disabled])");
    if (btn) {
      e.preventDefault(); // évite le double clic natif si un bouton a le focus
      btn.click();
    }
  }
});

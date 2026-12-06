// Dessin du chemin sinueux de leçons d'un parcours.
// Déblocage dans l'ordre : l'unité suivante s'ouvre quand la précédente est terminée.
import { uniteTerminee } from "./stockage.js";

export const ICONES = {
  fait: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  actuel: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z"/>',
  verrou: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  ouvert: '<path d="M8 5v14l11-7z"/>',
};

export const svg = (nom) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[nom]}</svg>`;

// Statut de chaque unité : "terminee" | "actuelle" | "verrouillee".
export function statuts(parcours) {
  let actuelleTrouvee = false;
  return parcours.unites.map((u) => {
    if (uniteTerminee(u.id)) return "terminee";
    if (!actuelleTrouvee) {
      actuelleTrouvee = true;
      return "actuelle";
    }
    return "verrouillee";
  });
}

export function echapper(t) {
  return String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function dessinerChemin(parcours) {
  if (!parcours.unites.length) {
    return `<p class="etat">Aucune unité dans ce parcours pour l'instant.</p>`;
  }
  const st = statuts(parcours);
  const noeuds = parcours.unites.map((u, i) => {
    // Décalage sinueux : 0, +, ++, +, 0, -, --, -, 0…
    const x = Math.round(Math.sin(i * Math.PI / 4) * 72);
    const icone = st[i] === "terminee" ? "fait" : st[i] === "actuelle" ? "actuel" : "verrou";
    const libelle = `Unité ${i + 1} : ${u.titre}${st[i] === "verrouillee" ? " (verrouillée)" : st[i] === "terminee" ? " (terminée)" : ""}`;
    return `
      <div class="noeud ${st[i]}" style="--x:${x}px">
        ${st[i] === "actuelle" ? `<span class="bulle">${i === 0 && !st.includes("terminee") ? "Commencer" : "Continuer"}</span>` : ""}
        <button class="pastille" data-unite="${echapper(u.id)}" aria-label="${echapper(libelle)}">${svg(icone)}</button>
        <span class="legende">${echapper(u.titre)}</span>
      </div>`;
  });
  return `<div class="chemin">${noeuds.join("")}</div>`;
}

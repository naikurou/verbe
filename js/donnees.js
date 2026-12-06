// Chargement du contenu pédagogique (fichiers JSON de data/).
let cache = null;

async function lireJSON(chemin) {
  const rep = await fetch(chemin, { cache: "no-cache" });
  if (!rep.ok) throw new Error(`${chemin} introuvable (${rep.status})`);
  return rep.json();
}

// Renvoie { liste: [parcours…], parId: { id: parcours } }.
// Chaque parcours = infos de data/parcours.json + ses unités.
export async function chargerParcours() {
  if (cache) return cache;
  const index = await lireJSON("data/parcours.json");
  const liste = await Promise.all(
    index.parcours.map(async (p) => {
      const contenu = await lireJSON(`data/${p.fichier}`);
      return { ...p, unites: contenu.unites || [] };
    })
  );
  // Contenus annexes : facultatifs, l'appli fonctionne sans eux.
  const [mots, biais] = await Promise.all([
    lireJSON("data/mots-du-jour.json").then((d) => d.mots).catch(() => []),
    lireJSON("data/biais.json").then((d) => d.entrees).catch(() => []),
  ]);
  cache = { liste, parId: Object.fromEntries(liste.map((p) => [p.id, p])), mots, biais };
  return cache;
}

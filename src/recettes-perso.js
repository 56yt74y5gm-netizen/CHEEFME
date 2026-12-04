/* =========================================================
   CHEEFME : MES RECETTES (recettes perso)
   ---------------------------------------------------------
   Module autonome, chargé après le script principal de index.html.
   Il réutilise les fonctions globales de l'appli : etat, sauver, BASE,
   ouvrirModale, fermerModale, toast, esc, id, afficher, versGrammes, norm.

   Données (incluses dans l'export / import JSON, car elles vivent dans `etat`) :
   - etat.recettesPerso    : recettes au même format que BASE.recettes, avec "perso": true
   - etat.ingredientsPerso : ingrédients au même format que BASE.ingredients
        ids "ciq-<code Ciqual>" (table ANSES) ou "off-<code-barres>" (produit scanné)

   Table des aliments : aliments.json (Ciqual 2025), chargée au premier usage.

   API publique : window.CheefPerso = { ouvrir(id?), recettes(), ingredients(), supprimer(id) }
   ========================================================= */
(function () {
  "use strict";

  const NUT = ["kcal", "proteines", "glucides", "sucres", "lipides", "fibres", "sel"];
  const ND = "non disponible";
  const TYPES = { plat: "🍽️ Plat", entree: "🥗 Entrée", dessert: "🍰 Dessert", petit_dej: "🥣 Petit-déj", collation: "🍎 Collation" };
  const MOMENT = { plat: "repas", entree: "repas", dessert: "dessert", petit_dej: "petit_dej", collation: "collation" };
  const CATS = { proteine: "💪 Protéiné", equilibre: "⚖️ Équilibré", leger: "🪶 Léger" };
  const SAISONS = { printemps: "🌱 Printemps", ete: "☀️ Été", automne: "🍂 Automne", hiver: "❄️ Hiver" };
  const EQUIP = { plaques: "🔥 Plaques", four: "♨️ Four", airfryer: "🍟 Airfryer", micro_ondes: "📡 Micro-ondes", mixeur: "🌀 Mixeur" };
  const UNITES_P = ["g", "kg", "ml", "cl", "L", "pièce"];
  const EMOJIS = ["🍲", "🍝", "🍛", "🥘", "🍗", "🥩", "🐟", "🥗", "🍳", "🥞", "🍰", "🍪", "🥣", "🌯", "🍕", "🥙"];

  // Rayon et rangement probables d'un aliment Ciqual, d'après son sous-groupe.
  function rayonCiqual(sg) {
    const g = String(sg || "");
    if (/^02(01|04)/.test(g)) return ["fruits_legumes", "frigo"];
    if (g === "0202") return ["fruits_legumes", "placard"];
    if (g === "0302") return ["boulangerie", "placard"];
    if (/^040[1-4]/.test(g)) return ["boucherie", "frigo"];
    if (/^040[5-9]/.test(g)) return ["poissonnerie", "frigo"];
    if (g === "0410" || /^05/.test(g) || g === "0901" || g === "0903") return ["cremerie", "frigo"];
    if (/^08/.test(g)) return ["surgeles", "congelateur"];
    return ["epicerie", "placard"];
  }
  const RAYON_INV = { "fruits-legumes": "fruits_legumes", "viande-poisson": "boucherie", frais: "cremerie", surgele: "surgeles", boulangerie: "boulangerie" };

  const normaliser = s => (typeof norm === "function" ? norm(s) :
    String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim());

  /* ---------- Table Ciqual ---------- */
  let ALIMENTS = null, chargement = null;
  function chargerAliments() {
    if (ALIMENTS) return Promise.resolve(ALIMENTS);
    if (!chargement) chargement = fetch("aliments.json").then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(j => {
        ALIMENTS = j.aliments.map(a => ({ code: a[0], nom: a[1], sg: a[2], n: Object.fromEntries(NUT.map((k, i) => [k, a[3 + i]])), cle: normaliser(a[1]) }));
        return ALIMENTS;
      }).catch(e => { chargement = null; throw e; });
    return chargement;
  }

  /* ---------- Accès aux données ---------- */
  function donnees() {
    etat.recettesPerso = etat.recettesPerso || [];
    etat.ingredientsPerso = etat.ingredientsPerso || {};
    return etat;
  }
  /** Infos d'un ingrédient, qu'il vienne de la base de l'appli ou d'une recette perso. */
  const infoIng = idIng => (BASE.ingredients && BASE.ingredients[idIng]) || donnees().ingredientsPerso[idIng] || null;

  /* ---------- Recherche d'ingrédients ---------- */
  /** Score simple : tous les mots tapés doivent apparaître ; bonus si le nom commence par la recherche. */
  function score(cle, mots, brut) {
    let s = 0;
    for (const m of mots) { const i = cle.indexOf(m); if (i < 0) return -1; s += i === 0 ? 30 : (cle[i - 1] === " " ? 15 : 3); }
    if (cle.startsWith(brut)) s += 40;
    if (/\bcru(e|s|es)?\b/.test(cle)) s += 4;          // un aliment cru est en général ce qu'on achète
    return s - cle.length / 20;
  }
  async function chercher(q) {
    const brut = normaliser(q), mots = brut.split(" ").filter(Boolean);
    if (!mots.length) return [];
    const res = [];
    // 1) Ingrédients de l'appli (liés à l'inventaire et aux prix)
    for (const [cleIng, i] of Object.entries(BASE.ingredients || {})) {
      const s = score(normaliser(i.nom), mots, brut);
      if (s >= 0) res.push({ src: "base", id: cleIng, nom: i.nom, detail: "Ingrédient CHEEFME", s: s + 60, info: i });
    }
    // 2) Produits de l'inventaire scannés (valeurs Open Food Facts ou saisies)
    for (const p of etat.inventaire || []) {
      if (!p.nutrition_100g || p.ingId) continue;
      const s = score(normaliser(p.nom + " " + (p.marque || "")), mots, brut);
      if (s >= 0) res.push({ src: "inv", id: p.id, nom: p.nom, detail: "📷 Produit scanné" + (p.marque ? " · " + p.marque : ""), s: s + 50, p });
    }
    // 3) Ingrédients perso déjà utilisés
    for (const [cleIng, i] of Object.entries(donnees().ingredientsPerso)) {
      const s = score(normaliser(i.nom), mots, brut);
      if (s >= 0) res.push({ src: "perso", id: cleIng, nom: i.nom, detail: "Déjà utilisé dans tes recettes", s: s + 45, info: i });
    }
    // 4) Table Ciqual
    try {
      await chargerAliments();
      const vus = new Set(res.filter(r => r.info && r.info.ciqual_code).map(r => String(r.info.ciqual_code)));
      for (const a of ALIMENTS) {
        if (vus.has(String(a.code))) continue;
        const s = score(a.cle, mots, brut);
        if (s >= 0) res.push({ src: "ciq", id: a.code, nom: a.nom, detail: "Table Ciqual (ANSES)", s, a });
      }
    } catch (e) { res.push({ src: "erreur", nom: "📴 Table des aliments indisponible hors ligne (ouvre l'appli une fois avec du réseau).", s: -999 }); }
    return res.sort((x, y) => y.s - x.s).slice(0, 25);
  }

  /** Transforme un résultat de recherche en ingrédient utilisable (crée l'entrée perso si besoin). */
  function adopter(r) {
    const d = donnees();
    if (r.src === "base" || r.src === "perso") return r.id;
    if (r.src === "ciq") {
      const cleIng = "ciq-" + r.a.code;
      if (!d.ingredientsPerso[cleIng]) {
        const [rayon, stockage] = rayonCiqual(r.a.sg);
        d.ingredientsPerso[cleIng] = {
          nom: nomCourt(r.a.nom), rayon, stockage, unite: "g", basique: false,
          ciqual_code: String(r.a.code), ciqual_nom: r.a.nom,
          nutrition_100g: Object.fromEntries(NUT.map(k => [k, r.a.n[k] === null ? ND : r.a.n[k]]))
        };
      }
      return cleIng;
    }
    if (r.src === "inv") {
      const p = r.p, cleIng = p.codeBarres ? "off-" + p.codeBarres : "inv-" + p.id;
      const u = String(p.unite || "g");
      d.ingredientsPerso[cleIng] = {
        nom: p.nom + (p.marque ? " (" + p.marque + ")" : ""), rayon: RAYON_INV[p.categorie] || "epicerie", stockage: p.lieu || "placard",
        unite: /ml|cl|^l$/i.test(u) ? "ml" : "g", densite: /ml|cl|^l$/i.test(u) ? 1 : undefined, basique: false,
        code_barres: p.codeBarres || "", source: "Open Food Facts ou étiquette",
        nutrition_100g: Object.fromEntries(NUT.map(k => [k, typeof p.nutrition_100g[k] === "number" ? p.nutrition_100g[k] : ND]))
      };
      return cleIng;
    }
    return null;
  }
  /** « Poulet, filet sans peau cru » → « Poulet, filet sans peau » (plus lisible dans une liste de courses). */
  const nomCourt = n => n.replace(/,?\s*(cru|crue|crus|crues)\b/i, "").replace(/\s+,/g, ",").trim();

  /* ---------- Calcul nutritionnel ---------- */
  function grammes(ri) {
    const info = infoIng(ri.id);
    const u = ri.unite === "pièce" ? "piece" : ri.unite;
    if (typeof versGrammes === "function") return versGrammes(ri.quantite, u, info);
    const q = Number(ri.quantite), dens = (info && Number(info.densite)) || 1;
    return { g: q, kg: q * 1000, ml: q * dens, cl: q * 10 * dens, L: q * 1000 * dens, l: q * 1000 * dens, piece: info && info.g_par_piece ? q * info.g_par_piece : null }[u] ?? null;
  }
  /** Nutrition par portion. Une valeur manquante sur un ingrédient de 5 g ou plus rend le total « non disponible ». */
  function calculer(ingredients, portions) {
    const tot = Object.fromEntries(NUT.map(k => [k, 0])), inconnu = new Set();
    let sansPoids = 0;
    for (const ri of ingredients) {
      if (ri.optionnel) continue;
      const info = infoIng(ri.id), g = grammes(ri);
      if (!info || g === null || !isFinite(g)) { sansPoids++; NUT.forEach(k => inconnu.add(k)); continue; }
      for (const k of NUT) {
        const v = info.nutrition_100g ? info.nutrition_100g[k] : ND;
        if (typeof v !== "number") { if (g >= 5) inconnu.add(k); }
        else tot[k] += g * v / 100;
      }
    }
    const p = Math.max(1, Number(portions) || 1), out = {};
    const noms = { kcal: "kcal", proteines: "proteines_g", glucides: "glucides_g", sucres: "sucres_g", lipides: "lipides_g", fibres: "fibres_g", sel: "sel_g" };
    for (const k of NUT) out[noms[k]] = inconnu.has(k) ? ND : k === "kcal" ? Math.round(tot[k] / p) : k === "sel" ? Math.round(tot[k] / p * 100) / 100 : Math.round(tot[k] / p * 10) / 10;
    return { nutrition: out, sansPoids };
  }
  /** Catégorie proposée : léger sous 450 kcal, protéiné si plus de 30 g de protéines et 25 % des kcal. */
  function categorieAuto(n) {
    if (typeof n.kcal !== "number") return "equilibre";
    if (n.kcal < 450) return "leger";
    if (typeof n.proteines_g === "number" && n.proteines_g >= 30 && n.proteines_g * 4 >= n.kcal * 0.25) return "proteine";
    return "equilibre";
  }

  /* ---------- Formulaire ---------- */
  let F = null;          // brouillon en cours
  let minuteur = null;   // recherche différée

  function nouveauBrouillon() {
    return { id: null, nom: "", emoji: "🍲", type: "plat", categorie: "auto", portions: 2, prep: 15, cuisson: 15, difficulte: 1,
      equipement: [], saisons: Object.keys(SAISONS), ingredients: [], etapes: [""], tags: "" };
  }
  function depuisRecette(r) {
    return { id: r.id, nom: r.nom, emoji: r.emoji || "🍲", type: r.type || "plat", categorie: r.categorie_choisie || "auto",
      portions: r.portions, prep: r.temps_preparation, cuisson: r.temps_cuisson, difficulte: r.difficulte || 1,
      equipement: [...(r.equipement || [])], saisons: [...(r.saisons || Object.keys(SAISONS))],
      ingredients: r.ingredients.map(i => ({ id: i.id, quantite: i.quantite, unite: i.unite === "piece" ? "pièce" : i.unite, optionnel: !!i.optionnel })),
      etapes: r.etapes.length ? [...r.etapes] : [""], tags: (r.tags || []).join(", ") };
  }

  function ouvrir(idRecette) {
    const r = idRecette && donnees().recettesPerso.find(x => x.id === idRecette);
    F = r ? depuisRecette(r) : nouveauBrouillon();
    rendre();
    chargerAliments().catch(() => { });  // préchargement silencieux
  }

  const puces = (obj, choisis, champ) => Object.entries(obj).map(([k, v]) =>
    `<button type="button" class="puce ${choisis.includes(k) ? "on" : ""}" data-perso="basculer" data-champ="${champ}" data-val="${k}">${v}</button>`).join("");
  const radio = (obj, val, champ) => Object.entries(obj).map(([k, v]) =>
    `<button type="button" class="puce ${val === k ? "on" : ""}" data-perso="choisir" data-champ="${champ}" data-val="${k}">${v}</button>`).join("");

  function htmlIngredients() {
    if (!F.ingredients.length) return `<p class="petit">Aucun ingrédient pour l'instant. Cherche-les ci-dessus 👆</p>`;
    return F.ingredients.map((ri, i) => {
      const info = infoIng(ri.id) || { nom: ri.id };
      const pieceSansPoids = ri.unite === "pièce" && !(info.g_par_piece > 0);
      return `<div class="carte" style="padding:10px 12px;margin-bottom:8px">
        <div class="rangee" style="flex-wrap:nowrap;align-items:center;gap:8px">
          <b style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(info.nom)}</b>
          <button type="button" class="croix" data-perso="retirer-ing" data-i="${i}" aria-label="Retirer">✕</button></div>
        <div class="rangee" style="flex-wrap:nowrap;gap:8px;margin-top:6px">
          <input class="champ" style="flex:1" type="number" inputmode="decimal" min="0" step="any" value="${esc(ri.quantite)}" data-perso-ing="quantite" data-i="${i}" aria-label="Quantité">
          <select class="champ" style="width:96px" data-perso-ing="unite" data-i="${i}" aria-label="Unité">${UNITES_P.map(u => `<option ${u === ri.unite ? "selected" : ""}>${u}</option>`).join("")}</select></div>
        ${pieceSansPoids ? `<div class="rangee" style="flex-wrap:nowrap;gap:8px;margin-top:6px;align-items:center"><span class="petit" style="flex:1">Poids d'une pièce (g) :</span>
          <input class="champ" style="width:110px" type="number" inputmode="decimal" min="1" step="any" data-perso-ing="g_par_piece" data-i="${i}" placeholder="ex. 120"></div>` : ""}
      </div>`;
    }).join("");
  }
  function htmlNutrition() {
    const { nutrition: n, sansPoids } = calculer(F.ingredients.map(x => ({ ...x, unite: x.unite })), F.portions);
    const fmt = (v, u) => typeof v === "number" ? `${String(v).replace(".", ",")} ${u}` : `<span class="petit">non disponible</span>`;
    const cat = F.categorie === "auto" ? categorieAuto(n) : F.categorie;
    return `<div class="carte" style="background:var(--vert-clair)">
      <b>📊 Par portion (estimation Ciqual)</b>
      <div class="grille2" style="margin-top:8px">
        <div>Énergie : <b>${fmt(n.kcal, "kcal")}</b></div><div>Protéines : <b>${fmt(n.proteines_g, "g")}</b></div>
        <div>Glucides : <b>${fmt(n.glucides_g, "g")}</b></div><div>dont sucres : <b>${fmt(n.sucres_g, "g")}</b></div>
        <div>Lipides : <b>${fmt(n.lipides_g, "g")}</b></div><div>Fibres : <b>${fmt(n.fibres_g, "g")}</b></div>
        <div>Sel : <b>${fmt(n.sel_g, "g")}</b></div><div>Profil : <b>${CATS[cat]}</b>${F.categorie === "auto" ? ' <span class="petit">(auto)</span>' : ""}</div>
      </div>
      ${sansPoids ? `<p class="petit" style="margin:8px 0 0">⚠️ ${sansPoids} ingrédient(s) sans poids connu : indique le poids d'une pièce pour compléter le calcul.</p>` : ""}
    </div>`;
  }

  function rendre() {
    ouvrirModale(`
      <div class="entete"><h2>${F.id ? "✏️ Modifier ma recette" : "➕ Ma recette"}</h2><button class="croix" data-action="fermer">✕</button></div>
      <label class="lib">Nom</label>
      <div class="rangee" style="flex-wrap:nowrap;gap:8px">
        <select class="champ" style="width:76px;font-size:22px;padding:8px" data-perso-champ="emoji" aria-label="Illustration">${EMOJIS.map(e => `<option ${e === F.emoji ? "selected" : ""}>${e}</option>`).join("")}</select>
        <input class="champ" style="flex:1" data-perso-champ="nom" value="${esc(F.nom)}" placeholder="ex. Gratin de mamie" maxlength="80"></div>
      <label class="lib">Type</label><div class="rangee">${radio(TYPES, F.type, "type")}</div>
      <div class="grille2">
        <div><label class="lib">Portions</label><input class="champ" type="number" inputmode="numeric" min="1" max="20" value="${esc(F.portions)}" data-perso-champ="portions"></div>
        <div><label class="lib">Difficulté</label><select class="champ" data-perso-champ="difficulte">${[1, 2, 3].map(d => `<option value="${d}" ${d == F.difficulte ? "selected" : ""}>${"⭐".repeat(d)}</option>`).join("")}</select></div>
        <div><label class="lib">Préparation (min)</label><input class="champ" type="number" inputmode="numeric" min="0" value="${esc(F.prep)}" data-perso-champ="prep"></div>
        <div><label class="lib">Cuisson (min)</label><input class="champ" type="number" inputmode="numeric" min="0" value="${esc(F.cuisson)}" data-perso-champ="cuisson"></div>
      </div>

      <label class="lib">🧺 Ingrédients <span class="petit">(quantités pour ${esc(F.portions)} portion${F.portions > 1 ? "s" : ""})</span></label>
      <div class="champ-recherche"><span class="loupe">🔎</span>
        <input type="search" class="champ" id="perso-recherche" placeholder="Cherche un aliment : poulet, riz, crème…" autocomplete="off" enterkeyhint="search"></div>
      <div id="perso-resultats"></div>
      <div id="perso-ings" style="margin-top:8px">${htmlIngredients()}</div>

      <label class="lib">👩‍🍳 Étapes</label>
      <div id="perso-etapes">${F.etapes.map((e, i) => `<div class="rangee" style="flex-wrap:nowrap;gap:8px;margin-bottom:6px;align-items:flex-start">
        <b style="padding-top:12px;width:22px">${i + 1}.</b>
        <textarea class="champ" rows="2" style="flex:1;resize:vertical" data-perso-etape="${i}" placeholder="Décris l'étape…">${esc(e)}</textarea>
        ${F.etapes.length > 1 ? `<button type="button" class="croix" style="padding-top:10px" data-perso="retirer-etape" data-i="${i}" aria-label="Retirer l'étape">✕</button>` : ""}</div>`).join("")}</div>
      <button type="button" class="btn mini" data-perso="ajouter-etape">➕ Ajouter une étape</button>

      <label class="lib">Équipement nécessaire</label><div class="rangee">${puces(EQUIP, F.equipement, "equipement")}</div>
      <label class="lib">Saisons</label><div class="rangee">${puces(SAISONS, F.saisons, "saisons")}</div>
      <label class="lib">Profil</label><div class="rangee">${radio({ auto: "🤖 Automatique", ...CATS }, F.categorie, "categorie")}</div>

      <div id="perso-nutrition" style="margin-top:14px">${htmlNutrition()}</div>

      <div class="rangee" style="margin-top:18px">
        <button type="button" class="btn primaire" style="flex:1" data-perso="enregistrer">💾 Enregistrer</button>
        ${F.id ? `<button type="button" class="btn" data-perso="supprimer" aria-label="Supprimer">🗑️</button>` : ""}
      </div>`);
  }
  /** Rafraîchit seulement les blocs qui changent (garde le clavier ouvert sur iPhone). */
  function rafraichir(quoi) {
    if (!F || !document.getElementById("perso-ings")) return;
    if (quoi !== "nutrition") document.getElementById("perso-ings").innerHTML = htmlIngredients();
    document.getElementById("perso-nutrition").innerHTML = htmlNutrition();
  }

  async function afficherResultats(q) {
    const zone = document.getElementById("perso-resultats");
    if (!zone) return;
    if (normaliser(q).length < 2) { zone.innerHTML = ""; return; }
    zone.innerHTML = `<p class="petit">⏳ Recherche…</p>`;
    const res = await chercher(q);
    if (normaliser(document.getElementById("perso-recherche")?.value || "") !== normaliser(q)) return; // tapé autre chose entre-temps
    zone._res = res;
    zone.innerHTML = res.length ? `<div class="carte" style="padding:4px 0;max-height:280px;overflow:auto">${res.map((r, i) => r.src === "erreur"
      ? `<p class="petit" style="padding:8px 12px">${esc(r.nom)}</p>`
      : `<button type="button" data-perso="prendre" data-i="${i}" style="display:block;width:100%;text-align:left;border:0;background:none;padding:9px 14px;border-bottom:1px solid var(--trait)">
          <b>${esc(r.nom)}</b><br><span class="petit">${esc(r.detail)}${r.a && typeof r.a.n.kcal === "number" ? " · " + String(r.a.n.kcal).replace(".", ",") + " kcal/100 g" : ""}</span></button>`).join("")}</div>`
      : `<p class="petit">Aucun aliment trouvé. Essaie un mot plus simple (ex. « poulet » plutôt que « suprême de volaille »).</p>`;
  }

  /* ---------- Enregistrement ---------- */
  async function enregistrer() {
    lireChamps();
    const nom = F.nom.trim();
    const ings = F.ingredients.filter(x => Number(x.quantite) > 0);
    if (!nom) return toast("Donne un nom à ta recette 🙂");
    if (!ings.length) return toast("Ajoute au moins un ingrédient avec sa quantité 🧺");
    const etapes = F.etapes.map(e => e.trim()).filter(Boolean);
    const portions = Math.max(1, Math.round(Number(F.portions) || 1));
    const ingredients = ings.map(x => ({ id: x.id, quantite: Number(x.quantite), unite: x.unite === "pièce" ? "piece" : x.unite,
      optionnel: !!x.optionnel, basique: !!(infoIng(x.id) || {}).basique }));
    const { nutrition } = calculer(ingredients.map(x => ({ ...x, unite: x.unite === "piece" ? "pièce" : x.unite })), portions);
    const d = donnees();
    const rec = {
      id: F.id || "perso-" + id(), perso: true, nom, emoji: F.emoji, type: F.type, moment: MOMENT[F.type] || "repas",
      categorie: F.categorie === "auto" ? categorieAuto(nutrition) : F.categorie, categorie_choisie: F.categorie,
      portions, temps_preparation: Math.max(0, Number(F.prep) || 0), temps_cuisson: Math.max(0, Number(F.cuisson) || 0),
      temps_total: Math.max(0, Number(F.prep) || 0) + Math.max(0, Number(F.cuisson) || 0), difficulte: Number(F.difficulte) || 1,
      equipement: F.equipement, ingredients, etapes: etapes.length ? etapes : ["Prépare et assemble les ingrédients."],
      nutrition_portion: nutrition, saisons: F.saisons.length ? F.saisons : Object.keys(SAISONS), evenements: [],
      tags: F.tags ? F.tags.split(",").map(t => t.trim()).filter(Boolean) : [], prix: null, cout_portion_eur: null,
      cree_le: (d.recettesPerso.find(r => r.id === F.id) || {}).cree_le || new Date().toISOString(), modifie_le: new Date().toISOString()
    };
    const i = d.recettesPerso.findIndex(r => r.id === rec.id);
    if (i >= 0) d.recettesPerso[i] = rec; else d.recettesPerso.push(rec);
    nettoyerIngredients();
    sauver(); fermerModale(); F = null;
    toast(i >= 0 ? "✏️ Recette modifiée" : "✅ « " + nom + " » ajoutée à tes recettes");
    if (typeof afficher === "function") afficher();
  }
  /** Retire les ingrédients perso qui ne servent plus dans aucune recette. */
  function nettoyerIngredients() {
    const d = donnees(), utilises = new Set(d.recettesPerso.flatMap(r => r.ingredients.map(i => i.id)));
    for (const k of Object.keys(d.ingredientsPerso)) if (!utilises.has(k)) delete d.ingredientsPerso[k];
  }
  async function supprimer(idRecette) {
    const d = donnees(), r = d.recettesPerso.find(x => x.id === idRecette);
    if (!r) return false;
    const ok = typeof confirmer === "function" ? await confirmer(`Supprimer ta recette « ${esc(r.nom)} » ?`, "Oui, supprimer") : true;
    if (!ok) return false;
    d.recettesPerso = d.recettesPerso.filter(x => x.id !== idRecette);
    nettoyerIngredients(); sauver(); F = null; fermerModale();
    toast("🗑️ Recette supprimée");
    if (typeof afficher === "function") afficher();
    return true;
  }

  /** Recopie les champs simples du formulaire dans le brouillon. */
  function lireChamps() {
    document.querySelectorAll("[data-perso-champ]").forEach(el => { F[el.dataset.persoChamp] = el.value; });
    document.querySelectorAll("[data-perso-etape]").forEach(el => { F.etapes[Number(el.dataset.persoEtape)] = el.value; });
    F.portions = Math.max(1, Number(F.portions) || 1);
  }

  /* ---------- Événements (délégués, n'interfèrent pas avec ceux de l'appli) ---------- */
  document.addEventListener("click", e => {
    const el = e.target.closest("[data-perso]");
    if (!el || !F) return;
    e.preventDefault();
    const act = el.dataset.perso, i = Number(el.dataset.i);
    lireChamps();
    switch (act) {
      case "prendre": {
        const res = document.getElementById("perso-resultats")._res || [], r = res[i];
        const cleIng = r && adopter(r);
        if (!cleIng) return;
        const info = infoIng(cleIng);
        const u = info && info.unite === "piece" ? "pièce" : info && info.unite === "ml" ? "ml" : "g";
        F.ingredients.push({ id: cleIng, quantite: u === "pièce" ? 1 : 100, unite: u, optionnel: false });
        document.getElementById("perso-recherche").value = "";
        document.getElementById("perso-resultats").innerHTML = "";
        rafraichir();
        const champs = document.querySelectorAll('[data-perso-ing="quantite"]');
        if (champs.length) { champs[champs.length - 1].focus(); champs[champs.length - 1].select(); }
        break;
      }
      case "retirer-ing": F.ingredients.splice(i, 1); rafraichir(); break;
      case "ajouter-etape": F.etapes.push(""); rendre(); setTimeout(() => { const t = document.querySelectorAll("[data-perso-etape]"); t[t.length - 1]?.focus(); }, 0); break;
      case "retirer-etape": F.etapes.splice(i, 1); rendre(); break;
      case "basculer": {
        const liste = F[el.dataset.champ], v = el.dataset.val, k = liste.indexOf(v);
        if (k >= 0) liste.splice(k, 1); else liste.push(v);
        el.classList.toggle("on");
        break;
      }
      case "choisir":
        F[el.dataset.champ] = el.dataset.val;
        el.parentElement.querySelectorAll(".puce").forEach(b => b.classList.toggle("on", b === el));
        rafraichir("nutrition");
        break;
      case "enregistrer": enregistrer(); break;
      case "supprimer": supprimer(F.id); break;
    }
  });
  document.addEventListener("input", e => {
    if (!F) return;
    const el = e.target;
    if (el.id === "perso-recherche") {
      clearTimeout(minuteur);
      minuteur = setTimeout(() => afficherResultats(el.value), 180);
      return;
    }
    if (el.dataset.persoIng) {
      const ri = F.ingredients[Number(el.dataset.i)];
      if (!ri) return;
      if (el.dataset.persoIng === "g_par_piece") {
        const g = Number(el.value), info = donnees().ingredientsPerso[ri.id];
        if (info && g > 0) { info.g_par_piece = g; rafraichir("nutrition"); }
        return;
      }
      ri[el.dataset.persoIng] = el.dataset.persoIng === "quantite" ? el.value : el.value;
      if (el.dataset.persoIng === "unite") rafraichir(); else rafraichir("nutrition");
      return;
    }
    if (el.dataset.persoChamp === "portions") { F.portions = Math.max(1, Number(el.value) || 1); rafraichir("nutrition"); }
  });
  document.addEventListener("change", e => {
    if (F && e.target.dataset && e.target.dataset.persoIng === "unite") {
      const ri = F.ingredients[Number(e.target.dataset.i)];
      if (ri) { ri.unite = e.target.value; rafraichir(); }
    }
  });

  /* ---------- API ---------- */
  window.CheefPerso = {
    ouvrir,
    supprimer,
    /** Recettes perso, au même format que BASE.recettes (à fusionner avec elles). */
    recettes: () => donnees().recettesPerso,
    /** Ingrédients perso, au même format que BASE.ingredients (à fusionner avec eux). */
    ingredients: () => donnees().ingredientsPerso,
    /** Pour les tests et le débogage. */
    _calculer: calculer, _chercher: chercher
  };
})();

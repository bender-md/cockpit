/* Section « Claude » du Cockpit (#claude, #claude:<conversation>).
   Claude Code tourne sur le serveur (rotation entre tes comptes Claude s'il y en a plusieurs) avec la consigne du dossier de
   travail (COCKPIT_ESPACE/CLAUDE.md). Côté serveur : claude_cockpit.py et claude/lancer.py.
   Sous le message : le mode (comme dans Claude Code : Auto, Manuel, Accepter les modifications, Plan, Ignorer les
   permissions), le modèle et le compte (rotation, ou un compte forcé). /model, /mode et /compte ouvrent ces choix.
   En mode Manuel, ce qui est refusé s'affiche avec « Autoriser et continuer » (outils permis pour un message).
   Pièces jointes : images (réduites ici avant l'envoi, 2000 px) et fichiers (50 Mo au plus) ; coller ou glisser marche aussi.
   Chargé par index.html (<script src="claude.js" defer>) ; s'enregistre avec CK.enregistrer("claude", …). */
(() => {
"use strict";
const CK = window.CK;
if(!CK) return;
const esc = s => CK.esc(s);
const ic = (nom, t = 18, c = "currentColor", e = 1.7) => CK.svg(nom, t, c, e);
const MES_IC = {
  copier: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
  retour: '<path d="m14.5 6-6 6 6 6"/>', envoyer: '<path d="M12 19V5M6 11l6-6 6 6"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', cle: '<circle cx="8" cy="15" r="3.5"/><path d="m10.5 12.5 8-8M16 7l2.5 2.5M14 9l2 2"/>',
  bas: '<path d="m7 10 5 5 5-5"/>', bouclier: '<path d="M12 3.5 19 6v5.5c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6z"/>',
  puce: '<rect x="6" y="6" width="12" height="12" rx="2.5"/><path d="M9.5 3v3M14.5 3v3M9.5 18v3M14.5 18v3M3 9.5h3M3 14.5h3M18 9.5h3M18 14.5h3"/>',
  personne: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  coche: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m20.5 16-4.5-4.5L6 19.5"/>',
  croix: '<path d="M7 7l10 10M17 7 7 17"/>',
  jauge: '<path d="M4.5 16a7.5 7.5 0 1 1 15 0"/><path d="M12 16l3.5-5"/>',
  recharger: '<path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4.5h-4.5"/>',
  epingle: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 16v4.5"/>', loupe: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
  points: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
  poubelle: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5"/>', crayon: '<path d="M15 5.5 18.5 9 9 18.5H5.5V15z"/>',
  outil: '<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5a4 4 0 0 1-2-2z"/>',
  lecture: '<path d="M8 5.5v13l10.5-6.5z"/>', pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
  note: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  sortie: '<path d="M14 4.5h5.5V10M19.5 4.5 11 13M18 14v5.5H4.5V6H10"/>',
  micro: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  carre: '<rect x="7" y="7" width="10" height="10" rx="2"/>',
  trombone: '<path d="m20.5 11.3-8.6 8.6a5.6 5.6 0 0 1-7.9-7.9l8.6-8.6a3.7 3.7 0 0 1 5.3 5.3l-8.6 8.6a1.9 1.9 0 0 1-2.6-2.6l7.9-7.9"/>',
};
const ic2 = (nom, t = 18, c = "currentColor", e = 1.8) => !MES_IC[nom] ? "" : `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${e}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MES_IC[nom]}</svg>`;

/* ---------- les choix (mêmes mots que Claude Code) ---------- */
const MODES = [
  ["auto", "Auto", "Claude gère les décisions d'autorisation"],
  ["manuel", "Manuel", "Claude s'arrête avant chaque action qui change quelque chose, et tu autorises"],
  ["modifs", "Accepter les modifications", "Accepte toutes les modifications de fichiers, y compris créer, déplacer ou supprimer par commande"],
  ["plan", "Plan", "Créer un plan avant d'apporter des modifications"],
  ["ignorer", "Ignorer les permissions", "Accepte toutes les autorisations : Claude fait tout sans demander, en administrateur du serveur", "Par défaut"],
];
// le choix du modèle et de l'effort, comme dans l'appli Claude (27/10) : 4 modèles, « Effort › », « Plus de modèles › »
const MODELES = [
  ["opus", "Opus 5.6", "Pour le travail complexe et les tâches quotidiennes"],
  ["fable", "Fable 5.2", "Pour tes défis les plus difficiles"],
  ["sonnet", "Sonnet 5.6", "Le plus efficace pour les tâches plus simples"],
  ["haiku", "Haiku 5.5", "Le plus rapide pour des réponses rapides"],
];
const AUTRES_MODELES = ["claude-fable-5-1", "claude-opus-5", "claude-sonnet-5", "claude-fable-5", "claude-opus-4-8", "claude-opus-4-7", "claude-sonnet-4-6", "claude-opus-4-6", "claude-haiku-4-5"];
const NOMS_MODELES = {};
// 10/11 : la liste suit les sorties d'Anthropic. modeles.py relit la
// liste officielle toutes les 3 h et écrit /modeles.json : le plus récent de chaque famille devient un des 4 choix, les autres
// vont dans « Plus de modèles ». Les listes ci-dessus ne servent que si ce fichier ne se charge pas.
fetch("modeles.json", {cache: "no-cache"}).then(r => r.ok ? r.json() : null).then(d => {
  if(!d || !(d.principaux || []).length) return;
  MODELES.splice(0, MODELES.length, ...d.principaux.map(p => [p.alias, p.nom, p.desc]));
  AUTRES_MODELES.splice(0, AUTRES_MODELES.length, ...(d.autres || []).map(a => a.id));
  for(const m of [...d.principaux, ...(d.autres || [])]) NOMS_MODELES[m.id] = m.nom;
  if(typeof majPuces === "function") majPuces();
}).catch(() => {});
const EFFORTS = [["low", "Faible"], ["medium", "Moyen", "Recommandé"], ["high", "Élevé"], ["xhigh", "Extra"], ["max", "Max", "Utilisation 3,5× ou plus"]];
const nomEffort = k => (EFFORTS.find(x => x[0] === k) || [])[1] || "";
const nomModele = id => {
  const a = MODELES.find(x => x[0] === id); if(a) return a[1];
  if(NOMS_MODELES[id]) return NOMS_MODELES[id];
  const m = /(opus|sonnet|haiku|fable)(?:-(\d+)(?:-(\d+))?)?/.exec(id || ""); if(!m) return id || "";
  return m[2] ? m[1][0].toUpperCase() + m[1].slice(1) + " " + m[2] + (m[3] && m[3].length < 3 ? "." + m[3] : "") : MODELES.find(x => x[0] === m[1])[1];
};
const nomMode = k => (MODES.find(x => x[0] === k) || MODES[0])[1];
const COURT = {modifs: "Modifs", ignorer: "Ignorer"};  // sur téléphone, pour que les trois choix tiennent sur la ligne
const deux = (long, court) => court && court !== long ? `<span class="lg">${esc(long)}</span><span class="ct">${esc(court)}</span>` : esc(long);

/* ---------- état ---------- */
const lireLocal = k => { try{ return localStorage.getItem(k); }catch(e){ return null; } };
const ecrireLocal = (k, v) => { try{ v ? localStorage.setItem(k, v) : localStorage.removeItem(k); }catch(e){} };
// abonnement Claude (index.html, data-forfait rempli par le serveur) : tout ce qui n'est pas « max » a un petit quota → Sonnet par défaut
const ECONOME = document.documentElement.dataset.forfait !== "max";
const DEFAUT = {mode: "ignorer", modele: ECONOME ? "sonnet" : "opus", effort: "medium", compte: ""};
// 17/11 : sur ordi, un bouton en haut de la
// conversation masque la liste des conversations ; le choix est gardé sur l'appareil (ck-claude-liste)
const listeCachee = () => lireLocal("ck-claude-liste") === "cachee";
document.documentElement.classList.toggle("cl-sans-liste", listeCachee());
let REGLAGES = (() => { try{ return {...DEFAUT, ...JSON.parse(lireLocal("ck-claude-reglages") || "{}")}; }catch(e){ return {...DEFAUT}; } })();
if(lireLocal("ck-claude-defaut") !== "ignorer"){  // une fois : on passe au nouveau mode de base, ensuite le choix retenu est gardé
  REGLAGES.mode = "ignorer"; ecrireLocal("ck-claude-reglages", JSON.stringify(REGLAGES)); ecrireLocal("ck-claude-defaut", "ignorer");
}
if(ECONOME && lireLocal("ck-econome") !== "1"){  // petit abonnement : une seule fois par appareil, on ramène le modèle à Sonnet ; ensuite tes choix sont gardés
  REGLAGES.modele = DEFAUT.modele;
  ecrireLocal("ck-claude-reglages", JSON.stringify(REGLAGES)); ecrireLocal("ck-econome", "1");
}
// ligne courte de la fenêtre de choix quand le modèle ou l'effort choisi vide plus vite un petit quota
const noteEconome = () => {
  if(!ECONOME) return "";
  const cher = /opus|fable/.test(REGLAGES.modele || DEFAUT.modele), fort = ["high", "xhigh", "max"].includes(REGLAGES.effort);
  if(!cher && !fort) return "";
  const quoi = [cher ? nomModele(REGLAGES.modele || DEFAUT.modele) : "", fort ? `l'effort ${nomEffort(REGLAGES.effort).toLowerCase()}` : ""].filter(Boolean).join(" et ");
  return `<p class="petit" style="margin:0;color:var(--t-ambre)">${esc(quoi[0].toUpperCase() + quoi.slice(1))} vide${cher && fort ? "nt" : ""} plus vite ton quota. Sonnet en effort moyen suffit le plus souvent.</p>`;
};
// téléphone (P15, 28/10) : l'écran Claude s'ouvre sur la liste des conversations ; « Nouvelle conversation » ouvre un écran à part
// (zone de saisie en bas), qui a sa propre étape dans l'historique ({clNouv: 1}) : le retour ramène à la liste
const TEL = () => matchMedia("(max-width: 899px)").matches;
// 20/12 : une fenêtre « Nouvelle
// conversation » (fenetres.js, ?fenetre=nouvelle) s'ouvre directement vide, sans passer par la dernière conversation lue
const NOUV_FEN = new URLSearchParams(location.search).get("fenetre") === "nouvelle" && location.hash === "#claude";
if(NOUV_FEN && !history.state?.clNouv) history.replaceState({clNouv: 1}, "", location.href);
let NOUVELLE = location.hash === "#claude" && !!history.state?.clNouv && (TEL() || NOUV_FEN);
let SUIT = true, GESTE = 0;  // le fil suit la fin tant que l'utilisateur ne remonte pas lui-même
let EN_ENVOI = null;  // message envoyé, affiché avant la réponse du serveur
let CONVS = null, ETAT = null, COURANTE = NOUV_FEN ? "" : lireLocal("ck-claude-conv") || "", META = null, EVTS = [], ERREUR = "";
let FILE = [];  // messages envoyés pendant que Claude travaille : ils attendent leur tour sur le serveur (file.json)
let NOUV_F = false, NOUV_CHOIX = false, NOUV_GARDE = null, NOUV_BROUILLON = "";  // fenêtre « Nouvelle conversation » (plus bas)
let PIECES = [];  // ce qui part avec le message : images {type, data (base64), apercu} et fichiers {fichier: true, nom, type, data}
/* 04/12 : dans « Plusieurs fenêtres », chaque fenêtre garde son brouillon à part (clé + adresse) et l'écrit en partant :
   le Recharger du haut recharge aussi les fenêtres sans perdre ce qu'on y tapait. */
const CLE_BROUILLON = "ck-claude-brouillon" + (document.documentElement.classList.contains("fenetre") ? ":" + location.hash : "");
let BROUILLON = lireLocal(CLE_BROUILLON) || ""; ecrireLocal(CLE_BROUILLON, "");
if(document.documentElement.classList.contains("fenetre")) addEventListener("pagehide", () => { const b = brouillonAGarder(); if(b.trim()) ecrireLocal("ck-claude-brouillon:" + location.hash, b); });
const GROUPES = new Set();  // suites d'actions dépliées (par l'id de leur première action)
// quelques sorties d'outils en anglais, dites en français
// « ↓ » apparaît dès qu'on a remonté dans une conversation
// 29/10 : sur téléphone, dans une conversation, la page ne défile plus : seul le fil défile, dans #cl-defile, entre l'en-tête et la
// zone de saisie (avant, toute la page glissait sous l'en-tête et la saisie fixés, recalés après coup : en-tête coupé ou au milieu
// de l'écran, trous sous la saisie pendant un glissement sur iPhone). DEF() = ce cadre s'il défile, sinon null (ordinateur : la page).
// (29/10, perf) le style du cadre n'est lu qu'une fois par image (avant : getComputedStyle à chaque appel, des centaines de fois
// pendant un défilement → recalcul de la mise en page, ralentissements quand plusieurs Claude tournent)
// les listes de conversations visibles seulement (la colonne d'ordinateur est cachée sur téléphone, et inversement) : une seule fois
function majListesVisibles(){ const z = [...document.querySelectorAll(".cl-liste")].filter(x => x.offsetParent !== null); if(!z.length) return; const h = blocListe(); z.forEach(x => majDouce(x, h)); }
const MQ_TEL = matchMedia("(max-width: 899px)");
let DEF_C = null, DEF_T = -1;
const DEF = () => { const t = Math.floor(performance.now() / 16); if(t === DEF_T) return DEF_C; DEF_T = t;
  const d = document.getElementById("cl-defile"); return (DEF_C = d && MQ_TEL.matches && /(auto|scroll)/.test(getComputedStyle(d).overflowY) ? d : null); };
const resteEnBas = () => { const d = DEF(); return d ? d.scrollHeight - d.clientHeight - d.scrollTop : document.body.scrollHeight - innerHeight - scrollY; };
const basTotal = () => { const d = DEF(); if(d) d.scrollTop = d.scrollHeight; else scrollTo(0, document.body.scrollHeight); };
let BAS_RQ = 0;  // une seule mesure par image, même si le défilement envoie des dizaines d'événements
document.addEventListener("scroll", () => { if(BAS_RQ) return; BAS_RQ = requestAnimationFrame(() => { BAS_RQ = 0; const b = document.querySelector("[data-cl-bas]"); if(b){ const h = resteEnBas() <= 320; if(b.hidden !== h) b.hidden = h; } }); }, {passive: true, capture: true});
const traduire = t => String(t || "").replace(/\((Bash )?completed with no output\)/gi, "(terminé, rien à afficher)").replace(/^Tool ran without output.*$/i, "Terminé, rien à afficher");
let FOCUS_POUR = "";  // la conversation où le curseur a déjà été posé (ordinateur), une fois par ouverture
let ENVOI = false, MINUTEUR = null, BOUCLE = 0, LISTE_LUE = 0, OUVERTS = new Set(), CHARGEMENT = false, LECTURE = null;
function ouvrir(id){
  marquerVue(COURANTE); marquerVue(id);
  SUIT = true; GESTE = 0; TOURS_VUS = 12;  // une conversation s'ouvre toujours sur sa fin (le défilement de la liste ne compte pas)
  EN_ENVOI = null; FOCUS_POUR = ""; COURANTE = id || ""; ecrireLocal("ck-claude-conv", COURANTE); META = null; EVTS = []; FILE = []; OUVERTS = new Set(); NOUVELLE = false;
  if(!COURANTE && ECONOME) REGLAGES = reglagesGardes();
}
// petit abonnement : une nouvelle conversation part de tes réglages gardés, pas de ceux de la conversation qu'on vient de lire (souvent
// une ancienne en Opus) ; et changer un réglage dans une conversation ne garde que ce réglage-là
const reglagesGardes = () => { try{ return {...DEFAUT, ...JSON.parse(lireLocal("ck-claude-reglages") || "{}")}; }catch(e){ return {...DEFAUT}; } };
function regler(cle, val){
  REGLAGES = {...REGLAGES, [cle]: val};
  ecrireLocal("ck-claude-reglages", JSON.stringify(ECONOME ? {...reglagesGardes(), [cle]: val} : REGLAGES));  // gardé pour la prochaine conversation aussi
}

/* ---------- serveur ---------- */
async function lireListe(){
  try{
    const [l, e] = await Promise.all([fetch("claude/conversations", {cache: "no-store"}).then(r => r.json()), fetch("claude/etat", {cache: "no-store"}).then(r => r.json())]);
    CONVS = l.conversations || []; ETAT = e; ERREUR = ""; fusionnerVus(l.vus);
  }catch(e){ ERREUR = "Le serveur ne répond pas."; CONVS = CONVS || []; }
  LISTE_LUE = Date.now();
  if(COURANTE && surClaude()) marquerVue(COURANTE);
  if(CK.majPastilles) CK.majPastilles();
}
CK.convsClaude = () => CONVS;
// pastilles du menu (28/10) : ce qui attend l'utilisateur dans Claude, même quand il est sur une autre page
const surClaude = () => CK.$("#vue")?.dataset.vue === "claude" && !document.hidden;
CK.claudeAttention = () => CONVS ? {attend: CONVS.filter(c => ["attend", "erreur"].includes(etatConv(c))).length, nouveau: CONVS.filter(c => ["nouveau", "question"].includes(etatConv(c))).length} : null;
setTimeout(() => { if(!CONVS) lireListe(); }, 1200);
setInterval(() => { if(!surClaude() && !document.hidden) lireListe(); }, 30000);
// en quittant l'écran Claude (autre page, autre appli), la conversation ouverte compte comme lue jusque-là
addEventListener("hashchange", e => { if(/#claude/.test(e.oldURL) && !/^#claude/.test(location.hash) && COURANTE){ marquerVue(COURANTE); if(CK.majPastilles) CK.majPastilles(); } });
document.addEventListener("visibilitychange", () => { if(document.hidden && COURANTE && CK.$("#vue")?.dataset.vue === "claude") marquerVue(COURANTE); else if(!document.hidden) lireListe(); });
function lireConv(){  // une seule lecture à la fois : deux lectures en parallèle ajouteraient deux fois les mêmes messages
  if(!COURANTE) return Promise.resolve(false);
  if(LECTURE) return LECTURE;
  const conv = COURANTE, depuis = EVTS.length;
  LECTURE = (async () => {
    try{
      const r = await fetch(`claude/conversation?id=${encodeURIComponent(conv)}&depuis=${depuis}`, {cache: "no-store"});
      if(conv !== COURANTE || depuis !== EVTS.length) return false;
      if(r.status === 404){
        ouvrir(""); return true;
      }
      const d = await r.json();
      // 04/11 : les réponses proposées (meta.choix, écrites par Haiku quelques secondes APRÈS la fin du tour) et « attend ta
      // réponse » (meta.question) redessinent aussi le fil : avant, les boutons n'arrivaient qu'au prochain redessin
      const avant = META?.statut, premier = !META, choixAvant = JSON.stringify([META?.choix, !!META?.question]);
      const fileAvant = JSON.stringify(FILE); FILE = d.file || [];
      META = d.meta; EVTS = EVTS.concat(d.evenements || []);
      if(premier && META.reglages) REGLAGES = {...REGLAGES, ...Object.fromEntries(Object.entries(META.reglages).filter(([k, v]) => v || k === "compte"))};  // un modèle vide = celui par défaut  // on reprend les choix de cette conversation
      return d.evenements.length > 0 || avant !== META.statut || fileAvant !== JSON.stringify(FILE) || choixAvant !== JSON.stringify([META?.choix, !!META?.question]);
    }catch(e){ return false; }
    finally{ LECTURE = null; }
  })();
  return LECTURE;
}

/* ---------- affichage ---------- */
const VERBES = {Bash: "Commande", Read: "Lecture", Edit: "Modifie", Write: "Écrit", MultiEdit: "Modifie", NotebookEdit: "Modifie", Grep: "Cherche",
  Glob: "Liste", WebFetch: "Ouvre la page", WebSearch: "Cherche sur le web", Agent: "Lance un agent", Task: "Lance un agent",
  TodoWrite: "Met à jour sa liste", Skill: "Utilise la compétence", ToolSearch: "Charge un outil", ExitPlanMode: "Propose son plan"};
// dans la ligne « Claude travaille · … » : une petite phrase (01/11, demande : « c'est quoi Lit, c'est bed ?? »)
const EN_COURS = {Bash: "lance une commande", Read: "lit un fichier", Edit: "modifie un fichier", MultiEdit: "modifie un fichier",
  Write: "écrit un fichier", NotebookEdit: "modifie un fichier", Grep: "cherche dans les fichiers", Glob: "cherche des fichiers",
  WebFetch: "ouvre une page web", WebSearch: "cherche sur le web", Agent: "lance un agent", Task: "lance un agent",
  TodoWrite: "met à jour sa liste", TaskCreate: "prépare ses étapes", TaskUpdate: "coche une étape", Skill: "utilise une compétence",
  ToolSearch: "prépare un outil", ExitPlanMode: "propose son plan"};
const enCoursDe = nom => EN_COURS[nom] || verbe(nom);
function verbe(nom){
  if(VERBES[nom]) return VERBES[nom];
  const m = /^mcp__(.+?)__(.+)$/.exec(nom || "");
  return m ? `${m[1].replace(/^claude_ai_/, "").replace(/_/g, " ")} · ${m[2].replace(/_/g, " ")}` : nom;
}
const FMT_HEURE = new Intl.DateTimeFormat("fr-FR", {hour: "2-digit", minute: "2-digit"});  // créé une fois (perf, 29/10)
const heure = t => FMT_HEURE.format(new Date(t * 1000));
function quand(t){
  if(!t) return "";
  const d = new Date(t * 1000), n = new Date();
  return d.toDateString() === n.toDateString() ? heure(t) : d.toLocaleDateString("fr-FR", {day: "numeric", month: "short"});
}
const enCours = () => META?.statut === "en_cours" || META?.statut === "attente_place";  // en attente de place = déjà parti, il démarrera tout seul
const MODE_APRES_PLAN = () => lireLocal("ck-claude-apres-plan") || "auto";

// longues conversations (29/10) : seuls les TOURS_VUS derniers échanges sont dessinés (avant : tout le fil, 1 385 événements,
// redessiné à chaque mise à jour → blocages d'un quart de seconde sur iPhone quand plusieurs Claude tournent) ; le reste au toucher
let TOURS_VUS = 12;
const RAPIDES = ["Go", "Ok", "Oui", "Non", "Continue"];  // 02/11 : « Ok » ajouté
/* 02/11 : la phrase de Claude qui dit quoi répondre
   (« réponds « envoie » », « tape « 2 » », « dis-moi « oui » ou « non » ») donne ses mots en premiers boutons ; Go, Oui… suivent */
const RE_DIRE = /(r[ée]pon[ds]\w*|tape[sz]?|[ée]cri[st]\w*|dis\b|dites|envoie[- ]moi|choisis)/i;
// 03/11 : la ligne « 👉 À toi : » est lue en entier (avant, « par ex. »
// la coupait et les choix entre guillemets étaient perdus) ; liste numérotée → « Tout » + les numéros conseillés (★) ; dès qu'il y a
// des choix précis, plus de Go/Ok/Oui/Non génériques à côté
function rapidesAdaptes(texte, evt){
  const bloc = choixDuTexte(texte); if(bloc.length) return bloc.slice(0, 4);
  if(evt && META?.choix?.t === evt.t && (META.choix.liste || []).length) return META.choix.liste.slice(0, 4);
  const t = String(texte || "").replace(RE_CHOIX, ""), vus = new Set(), mots = [];
  const ajoute = x => { let m = String(x || "").trim().replace(/[.,;:]+$/, ""); if(!m || m.length > 30 || /[`/\\]/.test(m)) return;
    m = m[0].toUpperCase() + m.slice(1); const k = m.toLowerCase(); if(!vus.has(k)){ vus.add(k); mots.push(m); } };
  const atoi = t.match(/👉\s*À toi\s*:\s*([^\n]*)/i);
  const zones = atoi ? [atoi[1]] : t.split(/\n+/).filter(p => RE_DIRE.test(p)).map(p => p.slice(p.search(RE_DIRE)));
  // seulement ce que l'utilisateur peut répondre : les guillemets juste après « dis », « réponds », « tape », « écris », « ou », « par ex. »
  // (pas les noms de boutons cités : « touche « Coller » », « tu vois « En cours » »)
  const AVANT = /(?:\bdis|r[ée]ponds?|\btape[sz]?|[ée]cris|\bou|,|\bet|par ex(?:emple|\.)?|\()\s*(?:-?moi\s*)?(?::\s*)?$/i;
  const guillemets = zones.flatMap(z => [...z.matchAll(/[«"“]\s*([^»"”\n]{1,30}?)\s*[»"”]/g)].filter(m => AVANT.test(z.slice(Math.max(0, m.index - 25), m.index))).map(m => m[1].trim()));
  // choix numérotés (« réponds avec les numéros… ») : « Tout », puis les ★ conseillés s'il y en a
  if(zones.some(z => /num[ée]ros?|chiffres?/i.test(z))){
    const items = [...t.matchAll(/^\s*(\d{1,2})[.)]\s+(.*)$/gm)], etoiles = items.filter(x => /[★⭐]/.test(x[2])).map(x => x[1]);
    if(guillemets.some(g => /^tout$/i.test(g)) || items.length > 2) ajoute("Tout");
    if(etoiles.length && etoiles.length < items.length) ajoute(etoiles.join(" "));
  }
  guillemets.forEach(ajoute);
  // « tu veux répondre ou laisser tomber ? » → « Répondre », « Laisser tomber » (choix courts, 4 mots au plus)
  const q = !mots.length && (atoi ? atoi[1] : t).trim().match(/(?:tu veux|tu préfères|on|je)\s+([^?.!,;:\n]{2,40}?)\s+ou\s+([^?.!,;:\n]{2,40}?)\s*\?\s*$/i);
  if(q && !/[()]/.test(q[1] + q[2])) for(const x of [q[1], q[2]]){ const mot = x.trim().replace(/^(le |la |les |l'|d'|de )/i, ""); if(mot.split(/\s+/).length <= 4) ajoute(mot); }
  if(mots.length === 1 && /^oui\b/i.test(mots[0])) ajoute("Non");
  // pas de choix écrit : on devine le genre de réponse attendue d'après la ligne « 👉 À toi »
  if(!mots.length && atoi){
    const z = atoi[1].trim().toLowerCase(), action = /^(?:demain, |ce soir, )?(?:sur ton \S+, )?(?:r[eé])?(?:charge|actualise|ouvre|touche|installe|scanne|va\b|essaie|teste|active|connecte|mets|copie|colle|envoie|lance|remplis|vérifie|regarde|appuie|glisse|ferme|supprime|ajoute|choisis|prends|fais)/.test(z);
    if(action) [/dis[- ]moi si/.test(z) ? "C'est bon" : "C'est fait", "Ça ne marche pas"].forEach(ajoute);
    else if(/dis[- ]moi si|confirme/.test(z)) ["Oui", "Non"].forEach(ajoute);
  }
  return mots.slice(0, 5);  // 03/11 : rien plutôt que Go/Ok/Oui/Non
}
/* 30/10 : un lien vers une image du Cockpit (captures/…png)
   dans une réponse de Claude s'affiche aussi en image, sous le lien ; un toucher l'ouvre en grand (liens.js). Seulement les images
   servies par le Cockpit (pas d'image d'ailleurs chargée dans la conversation). */
const RE_IMAGE = /\.(png|jpe?g|webp|gif)(\?[^"]*)?$/i;
function imagesDuChat(html){
  return html.replace(/!?(<a [^>]*href="([^"]+)"[^>]*>[\s\S]*?<\/a>)/g, (tout, lien, href) => {
    let u; try{ u = new URL(href.replace(/&amp;/g, "&"), location.href); }catch(err){ return tout; }
    if(u.origin !== location.origin || !RE_IMAGE.test(u.pathname)) return tout;
    return `${lien}<a class="cl-apercu" href="${esc(u.href)}" title="Ouvrir en grand"><img src="${esc(u.href)}" alt="Capture" loading="lazy"></a>`;
  });
}
const mdc = t => imagesDuChat(avecCopier(CK.md(t)));
// 31/10 : ce que Claude donne à copier (code, adresse, valeur entre `…`) a un bouton « deux pages » : un toucher le copie
function avecCopier(html){
  const b = `<button type="button" class="cl-copier" data-cl-copier aria-label="Copier" title="Copier">${ic2("copier", 16)}</button>`;
  const blocs = [];
  html = html.replace(/<pre><code>([\s\S]*?)<\/code><\/pre>/g, (t, c) => { blocs.push(`<div class="cl-bloc"><pre><code>${c}</code></pre>${b}</div>`); return `\u0000${blocs.length - 1}\u0000`; });
  html = html.replace(/<code>([^<]{2,})<\/code>/g, (t, c) => `<span class="cl-code" data-cl-copier role="button" tabindex="0" title="Copier"><code>${c}</code>${ic2("copier", 13)}</span>`);
  return html.replace(/\u0000(\d+)\u0000/g, (t, i) => blocs[+i]);
}
async function copierTexte(txt){
  let ok = false;
  try{ await navigator.clipboard.writeText(txt); ok = true; }
  catch(err){  // ancien Safari ou page pas au premier plan : la vieille méthode
    const z = document.createElement("textarea"); z.value = txt; z.setAttribute("readonly", ""); z.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(z); z.select(); z.setSelectionRange(0, txt.length); try{ ok = document.execCommand("copy"); }catch(e2){} z.remove();
  }
  return ok;
}
async function copier(el){
  const cible = el.closest(".cl-bloc, .cl-code"), code = cible?.querySelector("code"); if(!code) return;
  const ok = await copierTexte(code.textContent);
  if(ok){ cible.classList.add("copie"); setTimeout(() => cible.classList.remove("copie"), 1500); }
  CK.toast(ok ? "Copié" : "Copie impossible : appuie longuement sur le texte");
}
document.addEventListener("click", e => { const c = e.target.closest(".cl-lui [data-cl-copier]"); if(c){ e.preventDefault(); copier(c); } });
/* 04/11 (audit ordinateur, validé) : « Copier » sous chaque réponse de Claude (au survol sur ordinateur, toujours là,
   discret, sur téléphone) : copie le texte de la réponse sans la mise en forme (ni **, ni `, ni le bloc ```choix ; un lien
   garde son adresse entre parenthèses) */
function texteACopier(t){
  return String(t || "").replace(RE_CHOIX, "")
    .replace(/```[^\n]*\n([\s\S]*?)(?:```|$)/g, "$1")
    .replace(/!?\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, (x, txt, u) => !txt || txt === u ? u : `${txt} (${u})`)
    .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (x, a, b) => a || b).replace(/`([^`\n]+)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "").replace(/^>\s?/gm, "").replace(/^\s*\|?\s*:?-{3,}.*$/gm, "")
    .replace(/\n{3,}/g, "\n\n").trim();
}
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-cl-copier-rep]"); if(!b) return;
  e.preventDefault();
  const ev = EVTS[+b.dataset.clCopierRep]; if(!ev) return;
  const ok = await copierTexte(texteACopier(ev.texte));
  if(ok){ b.classList.add("copie"); b.setAttribute("aria-label", "Copié"); setTimeout(() => { b.classList.remove("copie"); b.setAttribute("aria-label", "Copier la réponse"); }, 1500); }
  CK.toast(ok ? "Réponse copiée" : "Copie impossible : appuie longuement sur le texte");
});
document.addEventListener("keydown", e => { if((e.key === "Enter" || e.key === " ") && e.target.matches?.(".cl-lui .cl-code")){ e.preventDefault(); copier(e.target); } });
// le texte de Claude, avec chaque bloc ```etapes remplacé sur place par sa carte
function texteEtapes(e){
  return texteEtapesSeul(e);
}
// 03/11 : le bloc ```choix (réponses proposées par Claude) devient les boutons sous la réponse, il n'est pas affiché dans le texte
const RE_CHOIX = /```[ \t]*choix[^\n]*\n([\s\S]*?)(?:```|$)/gi;
const choixDuTexte = t => [...String(t || "").matchAll(RE_CHOIX)].flatMap(m => m[1].split("\n")).map(l => l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim().replace(/^[«"“]\s*|\s*[»"”]$/g, "")).filter(l => l && l.length <= 40);
function texteEtapesSeul(e){
  return `<div class="cl-lui">${mdc(String(e.texte || "").replace(RE_CHOIX, ""))}</div>`;
}
function rendreEvts(){
  const res = {};
  for(const e of EVTS) if(e.k === "resultat") res[e.id] = e;
  const mois = []; EVTS.forEach((e, i) => { if(e.k === "moi") mois.push(i); });
  const debutVue = mois.length > TOURS_VUS ? mois[mois.length - TOURS_VUS] : 0;
  const EVTS_VUS = debutVue ? EVTS.slice(debutVue) : EVTS;
  const debutTour = EVTS.map(e => e.k === "moi" && !e.glisse ? "moi" : "").lastIndexOf("moi");  // 31/10 : un message glissé ne commence pas de tour  // une action sans résultat d'un tour passé (interrompu) ne tourne plus
  let html = debutVue ? `<button class="cl-anciens" data-cl-anciens>${ic2("bas", 15)} Afficher les échanges précédents (${mois.length - TOURS_VUS})</button>` : "", derniereFin = null, dernierMoi = null, modele = "", compte = null, serie = [];
  // une suite d'actions : repliée au-delà de 3 (on voit la dernière), dépliable d'un toucher
  const vider = () => {
    if(serie.length > 3 && !GROUPES.has(serie[0].id)) html += `<button class="cl-actions" data-cl-groupe="${esc(serie[0].id)}" aria-expanded="false">${ic2("outil", 15)}${serie.length} actions <i class="chev" aria-hidden="true">›</i></button>${serie[serie.length - 1].html}`;
    else if(serie.length > 3) html += `<button class="cl-actions" data-cl-groupe="${esc(serie[0].id)}" aria-expanded="true">${ic2("outil", 15)}Replier les ${serie.length} actions <i class="chev" aria-hidden="true">›</i></button>${serie.map(x => x.html).join("")}`;
    else html += serie.map(x => x.html).join("");
    serie = [];
  };
  // la réponse d'un tour = son dernier texte avant « fin » : c'est elle qui porte « Copier »
  const reponses = new Set(); { let der = -1; EVTS.forEach((e, i) => { if(e.k === "texte") der = i; else if(e.k === "moi" && !e.glisse) der = -1; else if(e.k === "fin" && der >= 0){ reponses.add(der); der = -1; } }); }
  const derniereRep = Math.max(-1, ...reponses);
  for(const [j, e] of EVTS_VUS.entries()){
    if(e.k !== "outil" && e.k !== "resultat") vider();
    const i = debutVue + j;
    if(e.k === "moi"){
      dernierMoi = e;
      if(e.relance) continue;  // 01/11 : message renvoyé après « Arrêter et envoyer maintenant » : déjà affiché plus haut (glissé)
      const ims = (e.images || []).map(n => `claude/image?id=${encodeURIComponent(COURANTE)}&f=${encodeURIComponent(n)}`);
      if(ims.length) html += `<div class="cl-ims">${ims.map(u => `<a href="${esc(u)}"><img src="${esc(u)}" alt="Image jointe" loading="lazy"></a>`).join("")}</div>`;
      if((e.fichiers || []).length) html += `<div class="cl-ims">${e.fichiers.map(n => `<a class="cl-fichier" href="claude/fichier?id=${encodeURIComponent(COURANTE)}&f=${encodeURIComponent(n)}" download>${ic("dossier", 15)}${esc(n.replace(/^\d+-\d+-/, ""))}</a>`).join("")}</div>`;
      html += `<div class="cl-moi">${CK.md(e.texte)}${e.glisse ? `<small>${ic2("envoyer", 12)} glissé pendant son travail</small>${enCours() && EVTS.indexOf(e) > debutTour ? `<button type="button" class="cl-interrompre" data-cl-interrompre="${EVTS.indexOf(e)}">${ic2("stop", 13)} Arrêter et envoyer maintenant</button>` : ""}` : ""}${(e.autoriser || []).length ? `<small>${ic2("cle", 12)} autorisé pour ce message : ${esc(e.autoriser.join(", "))}</small>` : ""}</div>`;
    }
    else if(e.k === "compte") compte = e;
    else if(e.k === "debut"){  // ce qui répond à ce message : modèle · compte · mode
      modele = nomModele(e.modele);
      html += `<div class="cl-sep"><span>${[modele, compte ? compte.nom + (compte.connexions ? "" : " (sans connecteurs claude.ai)") : "", dernierMoi?.mode ? nomMode(dernierMoi.mode) : ""].filter(Boolean).map(esc).join(" · ")}</span></div>`;
    }
    else if(e.k === "texte") html += reponses.has(i) && texteACopier(e.texte) ? `<div class="cl-rep${i === derniereRep ? " derniere" : ""}">${texteEtapes(e)}<div class="cl-rep-act"><button type="button" class="cl-copier-rep" data-cl-copier-rep="${i}" aria-label="Copier la réponse" title="Copier la réponse">${ic2("copier", 15)}${ic2("coche", 15, "currentColor", 2.4)}<span>Copier</span></button></div></div>` : texteEtapes(e);
    else if(e.k === "outil"){
      const r = res[e.id], ouvert = OUVERTS.has(e.id); let html = "";
      const etat = !r ? (enCours() && EVTS.indexOf(e) > debutTour ? `<i class="cl-tourne" aria-label="en cours"></i>` : `<b class="cl-ko">coupé</b>`) : r.erreur ? `<b class="cl-ko">${/permission|denied|refus|not allowed|bloqu/i.test(r.extrait || "") ? "refusé" : "erreur"}</b>` : `<b class="cl-ok">${ic2("coche", 14, "currentColor", 2.4)}</b>`;
      html += `<button class="cl-outil ${e.agent ? "agent" : ""}" data-cl-outil="${esc(e.id)}" aria-expanded="${ouvert}"><span class="v">${esc(verbe(e.nom))}</span><code>${esc(e.resume || "")}</code>${etat}<i class="chev" aria-hidden="true">›</i></button>`;
      if(ouvert && r) html += `<pre class="cl-extrait">${esc(traduire(r.extrait) || "(rien)")}</pre>`;
      serie.push({id: e.id, html});
    }
    else if(e.k === "info") html += `<div class="cl-info">${esc(e.texte)}</div>`;
    // 17/11 (piste C « pastille vivante », propositions/points/) : le point écrit par le Cockpit toutes les 3 min pendant
    // qu'un assistant travaille ; le point vert respire tant que c'est le dernier point d'un tour en cours
    else if(e.k === "point"){
      const as = e.assistants || [], i = EVTS.indexOf(e), vivant = enCours() && i > debutTour && !EVTS.slice(i + 1).some(x => x.k === "point");
      const seul = as.length === 1 ? as[0] : null, nb = n => `${n} action${n > 1 ? "s" : ""}`;
      html += `<div class="cl-point${vivant ? " vivant" : ""}"><div class="cl-pt-h"><i aria-hidden="true"></i><b>${esc(seul ? seul.titre : `${as.length} assistants`)}</b><small>· ${esc(e.duree || "")}${seul ? " · " + nb(seul.actions) : ""}</small></div>`
        + (seul ? (seul.detail ? `<p>${esc(seul.detail)}</p>` : "") : as.map(a => `<p><b>${esc(a.titre)}</b> · ${nb(a.actions)}${a.detail ? " · " + esc(a.detail) : ""}</p>`).join("")) + `</div>`;
    }
    else if(e.k === "fin"){
      derniereFin = e;
      if(!e.ok && e.erreur) html += `<div class="cl-info rouge">Ça n'a pas marché : ${esc(e.erreur)}</div>`;
      html += `<div class="cl-pied">${[e.duree ? `${Math.max(1, Math.round(e.duree / 1000))} s` : "", e.ok ? "" : "arrêté", dernierMoi ? heure(dernierMoi.t) : ""].filter(Boolean).map(esc).join(" · ")}</div>`;
    }
  }
  vider();
  const finale = !enCours() && derniereFin && EVTS[EVTS.length - 1] === derniereFin ? derniereFin : null;
  // ce qui a été refusé (mode Manuel surtout), à permettre pour un message
  if(finale && (finale.refus || []).length) html += `<div class="cl-carte"><b>${ic2("cle", 18)} Claude a besoin de ta permission</b>
      ${finale.refus.map((x, i) => { const k = "refus:" + i, o = OUVERTS.has(k);  // le détail technique replié (P6) : un toucher l'affiche
        return `<button class="cl-refus" data-cl-outil="${k}" aria-expanded="${o}"><em>${esc(verbe(x.outil))}</em><small>${o ? "masquer le détail" : "voir le détail"}</small><i class="chev" aria-hidden="true">›</i></button>${o ? `<code>${esc(x.resume)}</code>` : ""}`; }).join("")}
      <button class="cl-oui" data-cl-autoriser>Autoriser et continuer</button><small>Seulement pour le prochain message.</small></div>`;
  // mode Plan : le plan est écrit, on peut le lancer
  else if(finale && finale.ok && dernierMoi?.mode === "plan") html += `<div class="cl-carte"><b>${ic("cible", 18)} Le plan est prêt</b>
      <small>Relis-le, puis lance-le : Claude repasse en mode ${esc(nomMode(MODE_APRES_PLAN()))}.</small>
      <button class="cl-oui" data-cl-plan>Appliquer le plan</button></div>`;
  // 30/10 (n° 1 validé) : Claude attend une réponse → un toucher suffit ; écrire reste possible
  else if(finale && finale.ok && (() => { const e = [...EVTS].reverse().find(x => x.k === "texte"); return META?.question || choixDuTexte(e?.texte).length || (e && META?.choix?.t === e.t && (META.choix.liste || []).length); })()){  // un bloc ```choix (ou les choix de Haiku) suffit
    const e = [...EVTS].reverse().find(x => x.k === "texte"), l = rapidesAdaptes(e?.texte, e);
    if(l.length) html += `<div class="cl-rapides" role="group" aria-label="Réponses rapides">${l.map(x => `<button data-cl-rapide="${esc(x)}">${esc(x)}</button>`).join("")}</div>`; }
  // déjà relu par la boucle de suivi pendant l'envoi : le vrai message est dans le fil, pas de doublon
  if(EN_ENVOI && (EVTS.some(e => e.k === "moi" && e.texte === EN_ENVOI.texte && (e.t || 0) >= EN_ENVOI.le - 30) || Date.now() / 1000 - EN_ENVOI.le > 90)) EN_ENVOI = null;
  if(EN_ENVOI) html += `${EN_ENVOI.ims.length ? `<div class="cl-ims">${EN_ENVOI.ims.map(u => `<img src="${esc(u)}" alt="Image jointe">`).join("")}</div>` : ""}<div class="cl-moi cl-part">${CK.md(EN_ENVOI.texte)}</div>`;
  if(enCours()){
    html += ligneTravail();
  }
  if(FILE.length) html += `<div class="cl-file"><small>${FILE.length > 1 ? `${FILE.length} messages en attente` : "1 message en attente"} · ${enCours() ? "ils partent un par un quand Claude a fini" : "Claude est arrêté : envoie-les quand tu veux"}</small>
    ${FILE.map(x => `<div class="cl-attente"><p>${esc(x.texte)}</p>${x.images.length + (x.fichiers || []).length ? `<em>${ic2("image", 14)} ${x.images.length + (x.fichiers || []).length} pièce${x.images.length + (x.fichiers || []).length > 1 ? "s" : ""} jointe${x.images.length + (x.fichiers || []).length > 1 ? "s" : ""}</em>` : ""}
      <span><button data-cl-file="retirer" data-fid="${esc(x.fid)}">Retirer</button><button class="fort" data-cl-file="maintenant" data-fid="${esc(x.fid)}">${enCours() ? "Envoyer maintenant" : "Envoyer"}</button></span></div>`).join("")}</div>`;
  if(!html && META?.indispo) return `<div class="cl-indispo"><i class="cl-tourne" aria-hidden="true"></i><span><b>Le serveur est très occupé</b><small>Ta conversation est bien là : je la recharge toute seule dans quelques secondes.</small></span></div>`;
  return html || `<p class="vide">Écris ton premier message.</p>`;
}

let SELECTION = false, RECHERCHE = "", FILTRE = "toutes", CHERCHE = false;  // CHERCHE : champ de recherche ouvert (téléphone)
const chercheOuverte = () => CHERCHE || !!RECHERCHE.trim();
const FERMES = new Set((() => { try{ return JSON.parse(lireLocal("ck-claude-fermes") || "[]"); }catch(e){ return []; } })());  // catégories repliées
// 12/11 : les Archives sont repliées tant que l'utilisateur ne les a pas ouvertes (« archives:ouvert » dans FERMES = ouvertes)
const FERMES_DEFAUT = new Set(["archives"]);
const estFerme = k => FERMES_DEFAUT.has(k) ? !FERMES.has(k + ":ouvert") : FERMES.has(k);
function plier(k, ferme){
  const cle = FERMES_DEFAUT.has(k) ? k + ":ouvert" : k, dans = FERMES_DEFAUT.has(k) ? !ferme : ferme;
  dans ? FERMES.add(cle) : FERMES.delete(cle); ecrireLocal("ck-claude-fermes", JSON.stringify([...FERMES]));
}
let CLES_PLIABLES = [];  // les groupes dessinés dans la liste (pour « Replier toutes les catégories »)
const CHOISIES = new Set();  // mode « Sélectionner » : les conversations cochées
// lues : l'heure où l'utilisateur a vu chaque conversation pour la dernière fois (une réponse arrivée depuis = « Nouvelle réponse »)
// 02/11 : aussi gardé sur le serveur (POST claude/vu), le plus récent l'emporte
const VUS = (() => { try{ return JSON.parse(lireLocal("ck-claude-vus") || "{}"); }catch(e){ return {}; } })();
const envoyerVus = vus => fetch("claude/vu", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({vus}), keepalive: true}).catch(() => {});
function marquerVue(id){
  if(!id) return;
  const avant = VUS[id], c = (CONVS || []).find(x => x.id === id);
  VUS[id] = Date.now() / 1000; ecrireLocal("ck-claude-vus", JSON.stringify(VUS));
  if(avant === undefined || !c || c.maj_le > avant + 2) envoyerVus({[id]: VUS[id]});  // seulement quand ça change quelque chose
}
function fusionnerVus(serveur){
  for(const [id, t] of Object.entries(serveur || {})) if(!(VUS[id] >= t)) VUS[id] = t;
  ecrireLocal("ck-claude-vus", JSON.stringify(VUS));
  if(lireLocal("ck-claude-vus-envoyes") !== "1"){ envoyerVus(VUS); ecrireLocal("ck-claude-vus-envoyes", "1"); }  // une fois par appareil : ce qu'il avait déjà lu
}
// l'état d'une conversation, comme dans Claude Code : attend ta réponse · en cours · nouvelle réponse · terminée
function etatConv(c){
  if(c.statut === "en_cours") return "cours";
  if(c.statut === "attente_place") return "place";  // file d'attente du serveur (29/10) : trop de Claude en même temps
  if((c.refus || []).length) return "attend";
  if(c.statut === "erreur" && c.fin !== "arrêté" && c.fin !== "interrompu") return "erreur";
  // 29/10 : Claude t'a posé une question (lancer.py : meta.question) : le badge bleu reste, même conversation ouverte, jusqu'à ta réponse
  if(c.question && c.statut === "pret") return "question";
  if(!(c.id === COURANTE && surClaude()) && !c.sans_interet && c.maj_le && VUS[c.id] !== undefined && (c.texte_le || c.maj_le) > VUS[c.id] + 2) return "nouveau";  // 25/12 : sans_interet, texte_le = lancer.py
  return "fini";
}
const ETATS = {attend: ["Attend ta réponse", "orange"], cours: ["Claude travaille…", "vert"], place: ["En attente de place…", "orange"], nouveau: ["Nouvelle réponse", "bleu"], question: ["À toi de répondre", "bleu"], erreur: ["En erreur", "rouge"], fini: ["", ""]};
// 12/11 (maquette validée) : « Terminées » devient « Archives » : plus de 7 jours sans nouvelle
const FILTRES = [["toutes", "Toutes"], ["attend", "À toi"], ["cours", "En cours"], ["fini", "Archives"]];  // la clé « fini » est gardée (tests regression.mjs)
const SEMAINE = 7 * 86400;
const archivee = c => !c.epingle && !["attend", "erreur", "question", "cours", "place", "nouveau"].includes(etatConv(c)) && Date.now() / 1000 - (c.maj_le || 0) >= SEMAINE;
const dansFiltre = (c, f) => f === "toutes" || (f === "attend" ? ["attend", "nouveau", "question", "erreur"].includes(etatConv(c)) : f === "cours" ? ["cours", "place"].includes(etatConv(c)) : archivee(c));

// la liste, organisée comme la dernière version de Claude Code (oct. 2026) : épinglées, puis ce qui demande l'utilisateur
// (attend ta réponse, en cours, nouvelles réponses), puis le reste rangé par « projet » (projet, sujets, outils, autres) ;
// recherche et filtres par état en haut ; chaque groupe en entier (02/11 : plus de « Voir les autres »)
function blocListe(){
  if(!CONVS) return chargeur("Chargement", "Tes conversations arrivent");
  const n = CHOISIES.size;
  const haut = SELECTION
    ? `<div class="cl-selbarre"><button class="cl-sel-b" data-cl-sel-fin>Annuler</button>
        <button class="cl-sel-b" data-cl-sel-tout>${n === CONVS.length ? "Tout décocher" : "Tout cocher"}</button><span></span>
        <button class="cl-sel-b danger" data-cl-sel-suppr ${n ? "" : "disabled"} aria-label="${n ? `Supprimer ${n} conversation${n > 1 ? "s" : ""}` : "Supprimer"}">${ic2("poubelle", 18)}${n ? `<b class="cl-sel-n">${n}</b>` : ""}</button></div>
      <p class="cl-sel-aide">${n ? `${n} cochée${n > 1 ? "s" : ""} : touche la corbeille pour supprimer.` : "Touche les conversations à supprimer, puis la corbeille."}</p>`
    // 04/11 (audit : la 1re conversation n'arrivait qu'à 340 px sur iPhone) : titre, chercher, ⋯ (Sélectionner…) et « Nouvelle »
    // sur une seule ligne ; sur téléphone le champ de recherche s'ouvre d'un toucher sur la loupe (toujours là sur ordinateur)
    : `<div class="cl-haut"><h2 class="cl-haut-t">Claude</h2>${CONVS.length ? `<button type="button" class="cl-rond cl-loupe-b" data-cl-loupe aria-label="Chercher une conversation" aria-expanded="${chercheOuverte()}">${ic2("loupe", 19)}</button>
      <button type="button" class="cl-rond" data-cl-liste-menu aria-label="Plus d'options (sélectionner, replier)" title="Plus d'options">${ic2("points", 20, "currentColor", 2.2)}</button>` : ""}
      <button class="cl-nouvelle" data-cl-nouvelle>${ic2("plus", 18)}<span>Nouvelle<span class="cl-nv-lg"> conversation</span></span></button></div>`;
  if(!CONVS.length) return haut + '<p class="petit" style="margin:4px">Aucune conversation pour l\'instant.</p>';
  const compte = f => CONVS.filter(c => dansFiltre(c, f)).length;
  const outils = `<label class="cl-cherche"${chercheOuverte() ? "" : " data-ferme"}>${ic2("loupe", 16)}<input type="search" data-cl-cherche value="${esc(RECHERCHE)}" placeholder="Chercher une conversation" aria-label="Chercher une conversation" autocomplete="off" name="cl-search-conv" data-form-type="other"><button type="button" class="cl-effacer" data-cl-effacer aria-label="Effacer la recherche" ${RECHERCHE ? "" : "hidden"}>${ic2("croix", 17, "currentColor", 2)}</button></label>
    <div class="cl-filtres" role="group" aria-label="Filtrer">${FILTRES.map(([k, nom]) => { const x = k === "toutes" ? 0 : compte(k);
      return `<button data-cl-filtre="${k}" aria-pressed="${FILTRE === k}">${nom}${x ? ` <em>${x}</em>` : ""}</button>`; }).join("")}</div>`;
  return `${haut}${outils}<div class="cl-res">${resultats()}</div>`;
}
// deux titres identiques ou presque (« Cockpit » et « Cockpit_ ») : on ajoute « créée le 27 oct. » pour les distinguer (P15)
const cleTitre = t => String(t || "Conversation").toLowerCase().replace(/[\s_\-–—.]+/g, " ").trim();
let PRECISIONS = {};
function calculerPrecisions(){
  const par = {}, P = {};
  for(const c of CONVS || []) (par[cleTitre(c.titre)] = par[cleTitre(c.titre)] || []).push(c);
  const cree = c => c.cree_le || (/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)/.exec(c.id) ? new Date(c.id.replace(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d).*/, "$1-$2-$3T$4:$5")).getTime() / 1000 : 0);
  const jour = t => new Date(t * 1000).toLocaleDateString("fr-FR", {day: "numeric", month: "short"});
  for(const l of Object.values(par)) if(l.length > 1){
    const jours = l.map(c => cree(c) ? jour(cree(c)) : "");
    l.forEach((c, i) => { const j = jours[i]; if(j) P[c.id] = "créée le " + j + (jours.filter(x => x === j).length > 1 ? " à " + heure(cree(c)) : ""); });
  }
  PRECISIONS = P;
}
/* contexte (29/10, demandé) : combien la conversation occupe la mémoire de travail de Claude, et quand elle sera
   compressée (Claude Code résume tout seul le début de la conversation près de la limite : vers la taille max moins ~33 k jetons) */
function ctxInfo(m){
  const c = m?.contexte; if(!c?.tokens) return null;
  // sans taille max (avant le premier résultat d'un tour) : d'après le modèle ; jamais plus petite que ce qui est déjà utilisé
  const mod = String(m.modele || ""), devine = /\[1m\]|opus-5|sonnet-5|fable-5/.test(mod) || c.tokens > 200000 ? 1000000 : 200000;
  const max = c.max || devine, pct = Math.min(100, Math.round(100 * c.tokens / max)), seuil = max - 33000;
  return {tokens: c.tokens, max, pct, seuil, seuilPct: Math.round(100 * seuil / max), reste: Math.max(0, seuil - c.tokens),
    compressions: c.compressions || [], ton: pct >= 80 ? "rouge" : pct >= 55 ? "orange" : "gris"};
}
const kTok = n => n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 2 : 0).replace(".", ",") + " M" : Math.round(n / 1000) + " k";
// 25/12 : un anneau à côté du micro (avant : petite pastille sous le titre, vite oubliée et
// absente d'une conversation neuve). Toujours dans la barre, caché tant qu'il n'y a pas de mesure : majCtx le fait apparaître.
function ctxAnneau(){
  const x = COURANTE ? ctxInfo(META) : null; if(!x) return '<button type="button" class="cl-anneau" data-cl-ctx hidden></button>';
  const tour = 100.53;  // 2 × pi × 16
  return `<button type="button" class="cl-anneau ${x.ton}" data-cl-ctx title="Contexte de la conversation : ${x.pct} % (${kTok(x.tokens)} sur ${kTok(x.max)})" aria-label="Contexte de la conversation : ${x.pct} %"><svg viewBox="0 0 36 36" fill="none" stroke-width="3" aria-hidden="true"><circle class="f" cx="18" cy="18" r="16"></circle><circle class="p" cx="18" cy="18" r="16" stroke-linecap="round" stroke-dasharray="${(tour * x.pct / 100).toFixed(1)} ${tour}"></circle></svg><span>${x.pct}</span></button>`;
}
// 31/10 (n° 6 validé) : conversation trop chargée → session neuve qui relit la fin et la résume ; l'historique reste ici
async function repartir(){
  const id = COURANTE; if(!id) return;
  const r = await CK.poster("claude/repartir", {id});
  if(!r.ok) return CK.toast(r.erreur || "Impossible pour l'instant");
  CK.fermerFeuille && CK.fermerFeuille();
  envoyer(`Repars à neuf : la conversation était trop chargée. Relis la fin de $COCKPIT_DATA/convs/${id}/evenements.jsonl (par défaut /var/lib/cockpit) (mes derniers messages et tes réponses), puis résume en 5 lignes au plus ce qui est fait et ce qui reste. Si un travail était en cours, continue-le ; sinon, attends ma suite.`, [], undefined, true);
}
// 25/12 : une petite bulle au-dessus de l'anneau ; elle se ferme en touchant
// l'anneau ou n'importe où ailleurs. Posée dans la barre de saisie : elle la suit quand le clavier s'ouvre.
function fermerBulleCtx(){ document.querySelector(".cl-bulle-ctx")?.remove(); document.removeEventListener("pointerdown", dehorsBulleCtx, true); document.removeEventListener("keydown", echapBulleCtx, true); }
function dehorsBulleCtx(e){ if(!e.target.closest?.(".cl-bulle-ctx,.cl-anneau")) fermerBulleCtx(); }
function echapBulleCtx(e){ if(e.key === "Escape"){ e.stopPropagation(); fermerBulleCtx(); } }
function bulleContexte(){
  if(document.querySelector(".cl-bulle-ctx")) return fermerBulleCtx();
  const x = ctxInfo(META), a = document.querySelector(".cl-anneau"), barre = a?.closest(".cl-barre"); if(!x || !barre) return;
  const n = x.compressions.length, b = document.createElement("div"); b.className = "cl-bulle-ctx"; b.setAttribute("role", "status");
  b.innerHTML = `<b>${kTok(x.tokens)} sur ${kTok(x.max)}</b><small>${n ? `Déjà résumée ${n} fois` : `Résumé automatique vers ${x.seuilPct} %`}</small><button type="button" ${enCours() ? "disabled" : ""}>${enCours() ? "Repartir à neuf : après sa réponse" : "Repartir à neuf"}</button>`;  // toujours là ; grisé pendant que Claude travaille
  barre.append(b);
  const ra = a.getBoundingClientRect(), rb = barre.getBoundingClientRect(), centre = rb.right - (ra.left + ra.width / 2);
  const droite = Math.max(0, centre - b.offsetWidth / 2); b.style.right = droite + "px"; b.style.setProperty("--pointe", centre - droite + "px");
  const r = b.querySelector("button"); if(r) r.onclick = () => { fermerBulleCtx(); repartir(); };
  document.addEventListener("pointerdown", dehorsBulleCtx, true); document.addEventListener("keydown", echapBulleCtx, true);
}
function majCtx(){ const b = document.querySelector("[data-cl-ctx]"), n = ctxAnneau(); if(b && b.outerHTML !== n){ b.outerHTML = n; brancherCtx(); } }
function brancherCtx(){ document.querySelectorAll("[data-cl-ctx]").forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); bulleContexte(); }); }
// 30/10 (n° 3 validé) : l'heure de fin annoncée par Claude (sa ligne « ⏱️ ≈ 20 min · … », lue par lancer.py) ; dépassée → on le dit
function finPrevue(c){
  const e = c?.estimation; if(!e?.fin || !["en_cours", "attente_place"].includes(c.statut)) return null;
  const r = Math.round((Date.now() / 1000 - e.fin) / 60);
  return r > 2 ? {txt: `en retard de ${r < 60 ? r + " min" : Math.floor(r / 60) + " h " + String(r % 60).padStart(2, "0")}`, retard: true} : {txt: `fini vers ${heure(e.fin)}`, retard: false};
}
// 05/11 : la conversation qui pèse le plus sur le serveur (mémoire de tout ce qu'elle a lancé), dès que 2 travaillent
function plusLourde(){
  const l = CONVS.filter(x => x.statut === "en_cours" && x.conso && x.conso.mo);
  if(l.length < 2) return null;
  return l.reduce((a, b) => (b.conso.mo + 8 * (b.conso.cpu || 0) > a.conso.mo + 8 * (a.conso.cpu || 0) ? b : a));
}
const moLisible = mo => mo >= 1024 ? (mo / 1024).toFixed(1).replace(".", ",") + " Go" : mo + " Mo";
function ligneConv(c, range){  // range : dans la vue rangée par thème et projet (le nom du thème est déjà au-dessus)
  const sous = "";
  const choisie = CHOISIES.has(c.id), e = etatConv(c), [mot, couleur] = ETATS[e];
  // 04/11 : une conversation qui travaille dit où elle en est (« Étape 2/4 · … », « Travaille depuis 6 min · lit un fichier »)
  const av = e === "cours" ? (c.id === COURANTE && META?.statut === c.statut ? avancement(META, EVTS) : avancement(c)) : null;
  const pastille = e === "cours" ? '<i class="cl-tourne cl-pt-roue" aria-hidden="true"></i>' : `<span class="pt ${couleur}"></span>`;
  const lourde = e === "cours" && plusLourde()?.id === c.id && c.conso;
  const badge = lourde ? `<span class="cl-lourd" title="La conversation qui pèse le plus sur le serveur en ce moment : mémoire vive utilisée, puis part du processeur de tout le serveur">${ic2("jauge", 12, "currentColor", 2)}${esc(moLisible(c.conso.mo))}${c.conso.cpu_srv != null ? `<span class="cl-lourd-cpu"> · processeur ${c.conso.cpu_srv} %</span>` : ""}</span>` : "";
  return `<div class="cl-ligne ${SELECTION ? "sel" : ""}"><button class="cl-conv ${c.id === COURANTE && !SELECTION ? "on" : ""} ${choisie ? "choisie" : ""}" data-cl-conv="${esc(c.id)}" title="${esc((brut(c.titre) || "Conversation") + (PRECISIONS[c.id] ? " · " + PRECISIONS[c.id] : ""))}" ${c.id === COURANTE && !SELECTION ? 'aria-current="true"' : ""} ${SELECTION ? `aria-pressed="${choisie}"` : ""}>
    ${SELECTION ? `<span class="cl-case">${choisie ? ic2("coche", 14, "currentColor", 2.6) : ""}</span>` : pastille}
    <span class="txt"><b>${c.epingle ? `<span class="cl-epingle" aria-label="épinglée">${ic2("epingle", 12, "currentColor", 2)}</span>` : ""}${esc(brut(c.titre) || "Conversation")}${PRECISIONS[c.id] ? `<span class="cl-prec"> · ${esc(PRECISIONS[c.id])}</span>` : ""}</b><small>${badge}${av ? `<span class="cl-mot vert">${esc(av.titre)}</span>${av.quoi ? " · " + esc(coupe(av.quoi, 44)) : ""}${(() => { const f = finPrevue(c); return f ? ` · <span class="cl-mot ${f.retard ? "orange" : ""}">${esc(f.txt)}</span>` : ""; })()}`
      : `${mot ? `<span class="cl-mot ${couleur}">${esc(mot)}</span> · ` : ""}${(() => { const f = finPrevue(c); return f ? `<span class="cl-mot ${f.retard ? "orange" : ""}">${esc(f.txt)}</span> · ` : ""; })()}${esc(quand(c.maj_le))}${sous ? " · " + esc(sous) : ""}`}${(() => { const x = ctxInfo(c); return x && x.pct >= 70 ? ` · <span class="cl-mot ${x.ton === "rouge" ? "rouge" : "orange"}">contexte ${x.pct} %</span>` : ""; })()}</small></span></button>
    ${SELECTION ? "" : `<button class="cl-menu" data-cl-menu="${esc(c.id)}" aria-label="Options de « ${esc(c.titre || "Conversation")} »">${ic2("points", 20, "currentColor", 2.2)}</button>`}</div>`;
}
let TXT_CL = {q: "", res: [], t: 0};  // recherche dans le texte des conversations (GET claude/chercher), pour le dernier mot tapé
function chercherTexte(){
  clearTimeout(TXT_CL.t); const v = RECHERCHE.trim();
  if(v.length < 2) return;
  TXT_CL.t = setTimeout(async () => {
    const r = await fetch("claude/chercher?q=" + encodeURIComponent(v), {cache: "no-store"}).then(x => x.json()).catch(() => null);
    if(RECHERCHE.trim() !== v) return;
    TXT_CL = {q: v, res: (r && r.resultats) || [], t: 0};
    document.querySelectorAll(".cl-res").forEach(z => majDouce(z, resultats())); brancherFil();
  }, 250);
}
// les conversations lues des 7 derniers jours (et les Archives) : une simple liste, la plus récente en haut
function rangement(l, p){
  return l.slice().sort((a, b) => (b.maj_le || 0) - (a.maj_le || 0)).map(c => ligneConv(c, true)).join("");
}
function resultats(){
  calculerPrecisions();
  CLES_PLIABLES = [];
  const q = RECHERCHE.trim().toLowerCase();
  const bloc = (k, nom, icone, l) => {
    if(!l.length) return "";
    // 02/11 : pas de bouton « Voir les autres » ici : chaque groupe montre tout,
    // et se ferme ou s'ouvre d'un toucher sur son titre (« permets-moi de fermer ou ouvrir les catégories », gardé sur l'appareil)
    // 12/11 : « Attend ta réponse » et « En cours » aussi ;
    // dans un groupe fermé restent la conversation ouverte et, sauf dans ces deux-là, ce qui attend l'utilisateur ou travaille
    // 14/11 : ces deux-là restent toujours ouverts
    const pliable = !["res", "attend", "cours"].includes(k), ferme = pliable && !SELECTION && estFerme(k);
    if(pliable) CLES_PLIABLES.push(k);
    const vus = !ferme ? l : ["attend", "cours", "nouveau"].includes(k) ? l.filter(c => c.id === COURANTE) : l.filter(c => c.id === COURANTE || ["attend", "question", "erreur", "nouveau", "cours", "place"].includes(etatConv(c)));
    const titre = `${ic2(icone, 14) || ic(icone, 14)}${esc(nom)} <em>${l.length}</em>`;
    return `<div class="cl-groupe${ferme ? " ferme" : ""}">${!pliable ? `<span class="cl-groupe-t">${titre}</span>`
      : `<button class="cl-groupe-t cl-plier" data-cl-plier="${k}" aria-expanded="${!ferme}">${titre}<span class="cl-chev">${ic2("bas", 16)}</span></button>`}${vus.map(c => ligneConv(c)).join("")}</div>`;
  };
  if(q || FILTRE !== "toutes"){
    const l = CONVS.filter(c => dansFiltre(c, FILTRE) && (!q || (c.titre || "").toLowerCase().includes(q)));
    // 04/11 : un mot cherché se retrouve aussi dans le texte des messages (serveur)
    const v = RECHERCHE.trim(), parTitre = new Set(l.map(c => c.id));
    const txt = q && TXT_CL.q === v ? TXT_CL.res.filter(r => !parTitre.has(r.id) && CONVS.some(c => c.id === r.id && dansFiltre(c, FILTRE))) : [];
    const cours = q && v.length >= 2 && TXT_CL.q !== v;
    const blocTxt = txt.length ? `<div class="cl-groupe"><span class="cl-groupe-t">${ic2("loupe", 14) || ic("loupe", 14)}Dans les messages <em>${txt.length}</em></span>${txt.map(r => {
      const c = CONVS.find(x => x.id === r.id) || {id: r.id, titre: r.titre}, e = etatConv(c), couleur = (ETATS[e] || [])[1] || "";
      return `<div class="cl-ligne"><button class="cl-conv ${c.id === COURANTE ? "on" : ""}" data-cl-conv="${esc(c.id)}" title="${esc(brut(c.titre) || "Conversation")}"><span class="pt ${couleur}"></span><span class="txt"><b>${esc(brut(c.titre) || "Conversation")}</b><small class="cl-mot-trouve">${esc(r.extrait || "")}</small></span></button></div>`; }).join("")}</div>` : "";
    if(!l.length && !txt.length) return cours ? `<p class="petit cl-txt-cours">Je cherche aussi dans le texte des conversations…</p>`
      : `<p class="vide">${q ? `Aucune conversation ne contient « ${esc(v)} », ni dans son titre ni dans ses messages.` : "Rien ici pour l'instant."}</p>`;
    // le filtre « Archives » : rangées par thème et projet, comme dans la liste
    if(!q && FILTRE === "fini") return `<div class="cl-groupe"><span class="cl-groupe-t">${ic("archive", 14)}Archives <em>${l.length}</em></span><p class="cl-proj-note">Sans nouvelle depuis 7 jours</p></div>` + rangement(l, "a:");
    return (l.length ? bloc("res", q ? "Dans le titre" : FILTRES.find(f => f[0] === FILTRE)[1], q ? "loupe" : "bulle", l) : "") + blocTxt
      + (cours ? `<p class="petit cl-txt-cours">Je cherche aussi dans le texte des conversations…</p>` : "");
  }
  const deja = new Set(), prendre = f => CONVS.filter(c => !deja.has(c.id) && f(c)).map(c => (deja.add(c.id), c));
  const epinglees = prendre(c => c.epingle).sort((a, b) => b.epingle - a.epingle);
  // 02/11 : « À toi de répondre » se range avec ce qui attend ta réponse, pas avec les simples nouvelles réponses
  // 12/11 : une réponse pas encore lue reste dans
  // « Nouvelles réponses » ; lue, la conversation rejoint son thème et son projet (ou les Archives), qui n'ont donc que des lues
  const attend = prendre(c => ["attend", "erreur", "question"].includes(etatConv(c))), cours = prendre(c => ["cours", "place"].includes(etatConv(c))), nouv = prendre(c => etatConv(c) === "nouveau");
  const archives = prendre(archivee), recentes = prendre(() => true);
  const oA = SELECTION || !estFerme("archives"); CLES_PLIABLES.push("archives");
  const garde = c => c.id === COURANTE;
  return bloc("epingle", "Épinglées", "epingle", epinglees) + bloc("attend", "Attend ta réponse", "cle", attend) + bloc("cours", "En cours", "outil", cours)
    + bloc("nouveau", "Nouvelles réponses", "bulle", nouv)
    + (recentes.length ? `<div class="cl-parprojet"><span class="cl-groupe-t">${ic2("bulle", 14) || ic("bulle", 14)}Récentes <em>${recentes.length}</em></span><p class="cl-proj-note">Les 7 derniers jours.</p></div>${rangement(recentes, "")}` : "")
    + (archives.length ? `<div class="cl-groupe cl-archives"><button class="cl-archives-t cl-plier" data-cl-plier="archives" aria-expanded="${oA}">${ic("archive", 17)}<span>Archives</span> <em>${archives.length}</em><small>sans nouvelle depuis 7 jours</small><span class="cl-chev">${ic2("bas", 16)}</span></button>${oA ? rangement(archives, "a:") : archives.filter(garde).map(c => ligneConv(c)).join("")}</div>` : "");
}

// barre de réglages sous le message : mode · modèle · compte
// en rotation : le compte de cette conversation (celui qui travaille ou a répondu en dernier), sinon le prochain choisi
const compteActuel = () => (COURANTE && META?.compte) || ETAT?.prochain || "Rotation";
function puces(){
  const risque = REGLAGES.mode === "ignorer" ? "danger" : REGLAGES.mode === "modifs" ? "prudence" : "";
  // 05/11 (piste C) : mode, modèle et compte dans une seule pastille en trois parties ; chaque partie ouvre son choix
  return `<div class="cl-puces"><div class="cl-pz" role="group" aria-label="Réglages du message">
    <button type="button" class="cl-puce cl-puce-mode ${risque}" data-cl-choix="mode" aria-label="Mode : ${esc(nomMode(REGLAGES.mode))}">${ic2("bouclier", 15)}${deux(nomMode(REGLAGES.mode), COURT[REGLAGES.mode])}${ic2("bas", 14)}</button>
    <button type="button" class="cl-puce" data-cl-choix="modele">${deux(nomModele(REGLAGES.modele || "opus"), nomModele(REGLAGES.modele || "opus").replace(/ [\d.]+$/, ""))}${REGLAGES.effort ? `<em class="cl-effort">${esc(nomEffort(REGLAGES.effort))}</em>` : ""}${ic2("bas", 14)}</button>
    <button type="button" class="cl-puce" data-cl-choix="compte" title="${REGLAGES.compte ? "Compte forcé" : "Rotation des comptes"}">${REGLAGES.compte ? ic2("personne", 14) + deux(REGLAGES.compte, REGLAGES.compte.replace(/^l'utilisateur /, ""))
      : `<span class="cl-ic-rot">${ic("boucle", 14)}</span>` + deux(compteActuel(), compteActuel()) + `<em class="cl-effort cl-rot-mot">Rotation</em>`}${ic2("bas", 14)}</button></div></div>`;
}
/* ---------- où on en est (29/10) : barre au-dessus de la zone de saisie ----------
   Les étapes que Claude tient pendant un long travail (META.plan.etapes, écrites par lancer.py) : « 3/7 · ce qu'il fait » et une
   barre qui se remplit ; sans étapes, une barre qui défile tant qu'il travaille. Ses agents en parallèle : « 2 agents ».
   Toucher la barre ouvre le détail (chaque étape cochée ou non, chaque agent et sa dernière action). */
// la ligne « Claude travaille » avec l'avancement ; sans étapes ni agents, la ligne reste simple
function ligneTravail(){
  if(META?.statut === "attente_place")  // file d'attente du serveur : on dit pourquoi ça ne démarre pas encore
    return `<div class="cl-travaille"><div class="cl-tr-l"><i class="cl-tourne cl-place"></i><span>En attente de place<small>${META.attente_raison ? esc(META.attente_raison.charAt(0).toUpperCase() + META.attente_raison.slice(1)) + " : il" : "Il"} démarre tout seul dès que le serveur a de la place</small></span><button type="button" data-cl-arreter>Annuler</button></div></div>`;
  const p = META?.plan || {}, et = p.etapes || [], ag = p.agents || [];
  const dernier = [...EVTS].reverse().find(e => e.k === "outil");
  const qui = [...EVTS].reverse().find(e => e.k === "compte"), deb = [...EVTS].reverse().find(e => e.k === "debut");
  const detail = [deb ? nomModele(deb.modele) : "", qui ? qui.nom : "choix du compte…"].filter(Boolean).join(" · ");
  const faits = et.filter(x => x.statut === "completed").length, part = et.length ? Math.round(100 * faits / et.length) : 0;
  const cour = et.find(x => x.statut === "in_progress") || et.find(x => x.statut === "pending");
  // 05/11 : l'étape, ce que fait Claude, sa barre et l'heure de fin sont dans
  // le bandeau du haut (ligneAvanceHaut, toujours là pendant le travail) ; ici seulement le modèle, le compte, Arrêter et les agents
  const avance = ag.length ? `<button type="button" class="cl-av" data-cl-avance aria-label="Où on en est : voir le détail">
      ${ag.map(a => `<span class="cl-av-ag${a.fini ? " fini" : ""}"><span class="cl-av-ag-t"><b>${esc(a.titre)}</b><small>${a.fini ? "fini" : esc(a.action || "démarre")}</small></span><span class="cl-av-rail mini"><i></i></span></span>`).join("")}
    </button>` : "";
  return `<div class="cl-travaille${avance ? " avec-av" : ""}"><div class="cl-tr-l"><i class="sphere" aria-hidden="true"></i><span><b class="cl-tr-t">Claude travaille</b><small>${esc(detail)}</small></span><button data-cl-arreter>${ic2("stop", 14)} Arrêter</button></div>${avance}</div>`;
}
/* 04/11 (audit, l'utilisateur demande souvent « t'en es où ? ») : l'avancement en une ligne courte, pour l'en-tête d'une conversation qui
   travaille et pour sa ligne dans la liste. Avec une liste d'étapes (TaskCreate/TaskUpdate/TodoWrite → meta.plan, lancer.py) :
   « Étape 2/4 » + l'étape en cours ; sinon « Travaille depuis 6 min » + ce qu'il fait (libellés EN_COURS). m = meta de la
   conversation ; evts = ses événements si elle est ouverte (sinon m.travail, lu par claude_cockpit.py dans la liste). */
const brut = t => CK.texteBrut ? CK.texteBrut(t) : String(t || "");
const coupe = (t, n) => { t = brut(t); return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t; };
function dureeDepuis(t){
  const s = Math.max(0, Date.now() / 1000 - t), mn = Math.floor(s / 60);
  return mn < 1 ? "moins d'1 min" : mn < 60 ? mn + " min" : Math.floor(mn / 60) + " h " + String(mn % 60).padStart(2, "0");
}
function avancement(m, evts){
  if(!m || !["en_cours", "attente_place"].includes(m.statut)) return null;
  if(m.statut === "attente_place") return {titre: "En attente de place", quoi: "démarre dès que le serveur a de la place", part: null};
  const p = m.plan || {}, et = p.etapes || [], ag = (p.agents || []).filter(a => !a.fini);
  const faits = et.filter(x => x.statut === "completed").length;
  if(et.length && faits < et.length){
    const cour = et.find(x => x.statut === "in_progress") || et.find(x => x.statut !== "completed");
    return {titre: `Étape ${Math.min(et.length, faits + 1)}/${et.length}`, quoi: cour ? cour.titre : "", part: Math.round(100 * faits / et.length)};
  }
  let depuis = 0, outil = null;
  if(evts){
    for(let i = evts.length - 1; i >= 0; i--){ const e = evts[i];
      if(outil === null && e.k === "outil" && !e.agent) outil = e.nom;
      else if(outil === null && e.k === "texte") outil = "";
      if(e.k === "moi" && !e.glisse){ depuis = e.t || 0; break; } }
  } else { depuis = m.travail?.depuis || 0; outil = m.travail?.outil ?? null; }
  const quoi = ag.length ? (ag.length > 1 ? `${ag.length} agents travaillent` : "un agent travaille") : outil ? enCoursDe(outil) : outil === "" ? "écrit sa réponse" : "réfléchit";
  if(et.length) return {titre: `${et.length}/${et.length} fait`, quoi, part: 100};
  return {titre: depuis ? `Travaille depuis ${dureeDepuis(depuis)}` : "Claude travaille", quoi, part: null};
}
// la ligne fixe en haut d'une conversation qui travaille (un toucher : le détail « Où on en est ») ; vide sinon
function ligneAvanceHaut(){
  const a = avancement(META, EVTS); if(!a) return "";
  const f = finPrevue(META);
  return `<button type="button" class="cl-avh" data-cl-avance-haut aria-label="Où on en est : ${esc(a.titre)}${a.quoi ? " · " + esc(brut(a.quoi)) : ""}. Voir le détail">
    <i class="cl-tourne cl-pt-roue" aria-hidden="true"></i><span class="cl-avh-t"><b>${esc(a.titre)}</b>${a.quoi ? ` · ${esc(brut(a.quoi))}` : ""}</span>${f ? `<small class="${f.retard ? "cl-mot orange" : ""}">${esc(f.txt)}</small>` : ""}<i class="chev" aria-hidden="true">›</i>
    ${a.part !== null ? `<span class="cl-avh-rail" aria-hidden="true"><i style="width:${a.part}%"></i></span>` : ""}</button>`;
}
function majAvanceHaut(){
  const z = document.getElementById("cl-avh"); if(!z) return;
  majDouce(z, ligneAvanceHaut()); brancherAvance();
}
function brancherAvance(){ document.querySelectorAll("[data-cl-avance],[data-cl-avance-haut]").forEach(b => b.onclick = feuilleAvance); }
function feuilleAvance(){
  const p = META?.plan || {}, et = p.etapes || [], ag = p.agents || [];
  const ic3 = st => st === "completed" ? ic2("coche", 16, "currentColor", 2.4) : st === "in_progress" ? '<i class="cl-tourne"></i>' : '<i class="cl-av-rond"></i>';
  const faits = et.filter(x => x.statut === "completed").length;
  CK.ouvrirFeuille(`<h3>Où on en est</h3>
    ${et.length ? `<p class="petit" style="margin:0">${faits} étape${faits > 1 ? "s" : ""} faite${faits > 1 ? "s" : ""} sur ${et.length}.</p>
      <div class="cl-av-liste">${et.map(x => `<div class="cl-av-e s-${esc(x.statut)}">${ic3(x.statut)}<span><b>${esc(brut(x.titre))}</b>${x.statut === "in_progress" && x.actif ? `<small>${esc(x.actif)}</small>` : ""}</span></div>`).join("")}</div>`
      : `<p class="petit" style="margin:0">${(() => { const a = avancement(META, EVTS); return a ? `${esc(a.titre)}${a.quoi ? " · " + esc(brut(a.quoi)) : ""}. Claude n'a pas fait de liste d'étapes pour ce travail.` : "Pas de travail en cours."; })()}</p>`}
    ${ag.length ? `<h4 style="margin:6px 0 0">Agents</h4><div class="cl-av-liste">${ag.map(a => `<div class="cl-av-e">${a.fini ? ic2("coche", 16, "currentColor", 2.4) : '<i class="cl-tourne"></i>'}<span><b>${esc(a.titre)}</b><small>${a.fini ? "fini" : a.fond ? "en fond" + (a.action ? " · " + esc(a.action) : "") : a.action ? esc(a.action) : "démarre"}</small></span></div>`).join("")}</div>` : ""}
    <button class="btn" id="f-fermer">Fermer</button>`, "cl:avance");
  document.getElementById("f-fermer").onclick = CK.fermerFeuille;
}

/* Dictée vocale façon les applis de dictée. Le micro enregistre, le service de dictée (dictee/, servi par le Cockpit : Groq ou Gemini,
   avec un dictionnaire) rend un texte propre, ajouté au brouillon. À l'envoi, le texte final repart au service : ce que tu as
   corrigé à la main enrichit le dictionnaire (POST dictee/correction). */
const DICTEE_URL = "dictee";
const DICTEE = {etat: "repos", attend: false, pretA: 0, ouvertures: 0, vites: [], verifs: 0, reco: null, directOn: false, directBase: "", directSess: "", rec: null, flux: null, morceaux: [], debut: 0, minuteur: 0, ids: [], veille: 0, annule: false, ctrl: null, envoi: false};
// 05/11 : sur l'iPhone (appli d'accueil), chaque nouvel accès au micro après un changement
// de # redemande la permission. Le micro reste donc en veille 3 min après une dictée et sert à la suivante, puis il est coupé
// (tout de suite si l'appli passe en arrière-plan). Reste la demande à chaque relance de l'appli (bug WebKit, pas de solution).
const VEILLE_MICRO = 3 * 60 * 1000;
function couperMicro(){ clearTimeout(DICTEE.veille); DICTEE.flux?.getTracks().forEach(x => x.stop()); DICTEE.flux = null; fermerSon(); }
// 10/11 : sur iPhone, le moteur de son
// réutilisé d'une dictée à l'autre restait en pause une fois le micro rendu (relancé hors du toucher) → bille figée.
// Un moteur neuf à chaque dictée, créé et lancé dans le toucher lui-même, puis fermé avec le micro.
function preparerSon(){
  fermerSon();
  try{ DICTEE.ac = new (window.AudioContext || window.webkitAudioContext)(); DICTEE.ac.resume?.().catch(() => {}); }catch(e){ DICTEE.ac = null; }
}
function fermerSon(){ try{ DICTEE.ac?.close(); }catch(e){} DICTEE.ac = null; DICTEE.analyseur = null; }
function boutonMicro(){
  if(DICTEE.etat === "ecoute") return ic2("crayon", 19, "currentColor", 2.1);  // relire = finir et transcrire dans la saisie
  if(DICTEE.etat === "transcrit") return '<i class="cl-tourne"></i>';
  return ic2("micro", 20, "currentColor", 1.9);
}
// pendant l'écoute, le temps s'affiche dans la zone de saisie (05/11, demande : un bouton plus large mangeait les puces)
function chronoMicro(){
  const t = document.getElementById("cl-texte"); if(!t) return;
  if(!t.dataset.ph) t.dataset.ph = t.placeholder;
  t.placeholder = DICTEE.etat === "ecoute" ? "J'écoute… parle normalement" : DICTEE.etat === "transcrit" ? "J'écris ce que tu as dit…" : t.dataset.ph;
  t.classList.toggle("cl-dicte", DICTEE.etat !== "repos");
  const c = document.querySelector("#cl-onde .cl-onde-t");
  if(c) c.textContent = DICTEE.etat === "transcrit" ? "J'écris…" : attenteMicro() ? "Patiente…" : DICTEE.etat === "ecoute" && Date.now() - DICTEE.pretA < 1500 ? "Parle !" : dureeMicro();
}
// le micro est vraiment prêt quand du son arrive (l'iPhone ne livre que du silence pur au début) : « Patiente… », puis « Parle ! », puis le temps
function attenteMicro(){ return DICTEE.etat === "ecoute" && !!(DICTEE.ouvre || DICTEE.attend); }
function guetterSon(jeton){
  const t0 = Date.now(); DICTEE.attend = true;
  const guet = setInterval(() => {
    if(jeton !== DICTEE.ouvertures || DICTEE.etat !== "ecoute"){ DICTEE.attend = false; return clearInterval(guet); }
    if(!DICTEE.sonEntendu && Date.now() - t0 < 1500) return;  // pièce très calme ou son illisible : on n'attend pas plus
    clearInterval(guet); DICTEE.attend = false; DICTEE.pretA = Date.now(); majOuvre(); setTimeout(chronoMicro, 1550);
  }, 40);
}
function majOuvre(){ document.getElementById("cl-form")?.classList.toggle("cl-ouvre", attenteMicro()); chronoMicro(); }
function dureeMicro(){ const s = Math.floor((Date.now() - DICTEE.debut) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }
function majMicro(){
  const b = document.getElementById("cl-micro"); if(!b) return;
  b.className = "cl-micro" + (DICTEE.etat !== "repos" ? " " + DICTEE.etat : "");
  b.setAttribute("aria-label", DICTEE.etat === "ecoute" ? "Transcrire pour relire" : DICTEE.etat === "transcrit" ? "Transcription en cours" : "Dicter");
  b.innerHTML = boutonMicro(); b.title = DICTEE.etat === "ecoute" ? "Relire avant d'envoyer" : "";
  const env = document.querySelector("#cl-form .cl-envoyer");
  if(env){ env.setAttribute("aria-label", DICTEE.etat === "ecoute" ? "Transcrire et envoyer" : "Envoyer"); env.title = DICTEE.etat === "ecoute" ? "Envoyer dès que c'est transcrit" : ""; }
  chronoMicro();
  // 06/11 : pendant la dictée,
  // la zone de saisie ne montre plus que la croix à gauche, la modulation de la voix et le temps au milieu, la coche à droite
  const x = document.getElementById("cl-annuler"), j = document.querySelector(".cl-joindre"), o = document.getElementById("cl-onde");
  if(x) x.hidden = DICTEE.etat === "repos";
  if(j) j.hidden = DICTEE.etat !== "repos";
  if(o) o.hidden = DICTEE.etat === "repos";
  document.querySelector(".cl-barre")?.setAttribute("data-dictee", DICTEE.etat);
  document.getElementById("cl-form")?.setAttribute("data-dictee", DICTEE.etat);
  if(DICTEE.etat === "ecoute") ondeDemarrer(); else if(DICTEE.etat === "transcrit") ondeEcrire(); else ondeArreter();
  majDirect();  // en « J'écris… », plus de mots en bleu : le reflet passe sur tout le texte
  majOuvre();
}
// 26/12 : de petites barres défilent et montent avec la voix (AnalyserNode).
// Montée 0,35, descente 0,14, barres de 3 px tous les 6 px. Remplace la bille du 06/11.
let ONDE = {passe: [], niv: 0, pour: 0};
function ondeDessiner(){
  const k = document.querySelector("#cl-onde .cl-modul"); if(!k) return;
  const w = k.clientWidth, h = k.clientHeight, z = window.devicePixelRatio || 1, x = k.getContext("2d"); if(!w || !h) return;
  if(k.width !== Math.round(w * z) || k.height !== Math.round(h * z)){ k.width = Math.round(w * z); k.height = Math.round(h * z); }
  x.setTransform(z, 0, 0, z, 0, 0); x.clearRect(0, 0, w, h); x.fillStyle = getComputedStyle(k).color; x.beginPath();
  const n = Math.floor((w + 3) / 6), marge = (w - n * 6 + 3) / 2, p = ONDE.passe;
  for(let i = 0; i < n; i++){
    const v = p[p.length - 1 - (n - 1 - i) * 2] || 0, b = Math.max(3, v * (h - 4) * (0.72 + 0.28 * Math.sin(i * 1.9))), g = marge + i * 6;
    if(x.roundRect) x.roundRect(g, (h - b) / 2, 3, b, 1.5); else x.rect(g, (h - b) / 2, 3, b);
  }
  x.fill();
}
function ondeAvancer(cible){
  ONDE.niv += (cible - ONDE.niv) * (cible > ONDE.niv ? 0.35 : 0.14);
  ONDE.passe.push(ONDE.niv); if(ONDE.passe.length > 400) ONDE.passe.shift();
  ondeDessiner();
}
const ondeCalme = ts => 0.16 + 0.12 * Math.sin(ts / 1000 * 6);  // petite vague régulière : transcription en cours, ou son illisible
function ondeDemarrer(){
  ondeArreter();
  if(!document.querySelector("#cl-onde .cl-modul")) return;
  if(ONDE.pour !== DICTEE.debut) ONDE = {passe: [], niv: 0, pour: DICTEE.debut};
  let lisible = true;
  try{
    if(!DICTEE.ac || DICTEE.ac.state === "closed") preparerSon();
    DICTEE.ac.resume?.().catch(() => {});
    DICTEE.analyseur = DICTEE.ac.createAnalyser(); DICTEE.analyseur.fftSize = 512;
    DICTEE.ac.createMediaStreamSource(DICTEE.flux).connect(DICTEE.analyseur);
  }catch(e){ lisible = false; }
  const octets = new Uint8Array(512), fins = new Float32Array(512);
  let dernier = 0;
  const depart = performance.now();
  const tour = ts => {
    DICTEE.anim = requestAnimationFrame(tour);
    if(ts - dernier < 15) return; dernier = ts;
    if(!lisible) return ondeAvancer(ondeCalme(ts));
    // moteur de son toujours en pause (iPhone qui refuse, appel entrant…) : une vague calme au lieu de rester figée
    if(DICTEE.ac?.state !== "running"){ DICTEE.ac?.resume?.().catch(() => {}); ondeAvancer(ts - depart > 400 ? ondeCalme(ts) : 0); return; }
    if(DICTEE.analyseur.getFloatTimeDomainData) DICTEE.analyseur.getFloatTimeDomainData(fins);
    else { DICTEE.analyseur.getByteTimeDomainData(octets); octets.forEach((v, i) => { fins[i] = (v - 128) / 128; }); }
    let s = 0; for(const v of fins) s += v * v;
    // 17/12 : un micro muet donne des zéros parfaits ; le moindre souffle prouve qu'il marche (garde-fou surveillerMicro)
    if(s > 0) DICTEE.sonEntendu = true;
    ondeAvancer(Math.min(1, Math.sqrt(Math.max(0, Math.sqrt(s / fins.length) - 0.004)) * 2.1));
  };
  DICTEE.anim = requestAnimationFrame(tour);
}
function ondeEcrire(){  // pendant la transcription : la vague calme continue (immobile si l'appareil demande moins d'animations)
  ondeArreter();
  if(matchMedia("(prefers-reduced-motion:reduce)").matches) return ondeDessiner();
  let dernier = 0;
  const tour = ts => { if(DICTEE.etat !== "transcrit") return; DICTEE.anim = requestAnimationFrame(tour); if(ts - dernier < 15) return; dernier = ts; ondeAvancer(ondeCalme(ts)); };
  DICTEE.anim = requestAnimationFrame(tour);
}
function ondeArreter(){ cancelAnimationFrame(DICTEE.anim); }
// 05/11 : la croix (ou Échap) jette l'enregistrement, rien n'est écrit ni transcrit
function annulerDictee(){
  if(DICTEE.etat === "repos") return;
  DICTEE.annule = true; DICTEE.envoi = false;
  if(DICTEE.etat === "ecoute") arreterEcoute("croix");
  else{ DICTEE.ctrl?.abort(); DICTEE.etat = "repos"; directVider(); majMicro(); CK.toast("Dictée annulée"); }
}
document.addEventListener("keydown", e => {
  if(e.key === "Escape" && DICTEE.etat !== "repos"){ e.preventDefault(); e.stopPropagation(); annulerDictee(); }
  // 06/12 : Entrée pendant l'écoute = transcrire et envoyer tout de suite ; Fn Fn (ou le crayon) = relire avant d'envoyer
  else if(e.key === "Enter" && DICTEE.etat === "ecoute"){ e.preventDefault(); e.stopPropagation(); envoiApresDictee(); arreterEcoute("entree"); }
  // 20/12 : dictée lancée dans une des « Plusieurs fenêtres », puis un
  // clic sur le Cockpit autour (titre, pastilles) : le clavier n'est plus dans la fenêtre → Entrée et Échap lui sont renvoyés
  else if((e.key === "Enter" || e.key === "Escape") && DICTEE.etat === "repos" && window === top){
    const f = fenetreQuiDicte(); if(f && f.contentWindow.CK_dicteeTouche(e.key)){ e.preventDefault(); e.stopPropagation(); }
  }
}, true);
window.CK_dicteeEtat = () => DICTEE.etat;
window.CK_dicteeTouche = k => { if(k === "Escape" && DICTEE.etat !== "repos"){ annulerDictee(); return true; }
  if(k === "Enter" && DICTEE.etat === "ecoute"){ envoiApresDictee(); arreterEcoute("entree"); return true; } return false; };
function fenetreQuiDicte(){
  for(const f of document.querySelectorAll("iframe")){ try{ if(f.contentWindow.CK_dicteeEtat && f.contentWindow.CK_dicteeEtat() !== "repos") return f; }catch(x){} }
  return null;
}
/* 14/12 :
   pendant l'écoute, la reconnaissance vocale du navigateur (Apple sur iPhone, Google dans Chrome) écrit les mots en direct, les
   3 derniers en bleu (encore en train d'être compris). Le texte propre vient toujours du serveur de dictée et remplace le direct.
   Si le direct échoue, l'enregistrement continue comme avant. */
// 18/12 : plus de direct sur iPhone/iPad. Safari y fait tourner mal l'enregistrement et la reconnaissance d'Apple
// ensemble : la dictée suivante sortait muette jusqu'à la relance de l'appli (bug connu, altitude #698). Le Mac garde le direct.
const SUR_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const RECO = SUR_IOS ? null : window.SpeechRecognition || window.webkitSpeechRecognition;
function htmlDirect(){
  const mots = (DICTEE.directBase + " " + DICTEE.directSess).trim().split(/\s+/).filter(Boolean);
  if(!mots.length) return '<div class="cl-direct-vide">J\'écoute…</div>';
  const n = mots.length, prov = DICTEE.etat === "ecoute" ? 3 : 0;
  return "<div>" + mots.map((m, i) => i >= n - prov ? `<span class="p">${esc(m)}</span>` : esc(m)).join(" ") + "</div>";
}
function majDirect(){
  const z = document.getElementById("cl-direct"); if(!z) return;
  z.hidden = !DICTEE.directOn; if(DICTEE.directOn) z.innerHTML = htmlDirect();
}
function directDemarrer(){
  DICTEE.directBase = ""; DICTEE.directSess = ""; DICTEE.directOn = false;
  if(!RECO || DICTEE.cible) return majDirect();  // dictée vers une autre zone (double Fn) : pas de direct dans la saisie
  let r;
  try{ r = new RECO(); r.lang = "fr-FR"; r.continuous = true; r.interimResults = true; }catch(e){ return; }
  DICTEE.reco = r; DICTEE.directOn = true; majDirect();
  r.onstart = () => noteDictee("direct démarré");
  r.onresult = e => { if(DICTEE.reco !== r) return; if(!DICTEE.directSess && !DICTEE.directBase) noteDictee("direct : 1ers mots"); let t = ""; for(const x of e.results) t += x[0].transcript + (x.isFinal ? " " : "");
    DICTEE.directSess = t; majDirect(); };
  r.onerror = e => { if(e.error !== "aborted" && e.error !== "no-speech") noteDictee("direct : erreur " + e.error); if(DICTEE.reco !== r || e.error === "no-speech" || e.error === "aborted") return;
    DICTEE.reco = null; if(!DICTEE.directBase && !DICTEE.directSess){ DICTEE.directOn = false; majDirect(); } };
  // Safari s'arrête parfois seul en pleine dictée : on relance, en gardant ce qui est déjà écrit
  r.onend = () => { if(DICTEE.reco !== r || DICTEE.etat !== "ecoute") return;
    DICTEE.directBase = (DICTEE.directBase + " " + DICTEE.directSess).trim(); DICTEE.directSess = ""; try{ r.start(); }catch(e){} };
  try{ r.start(); }catch(e){ DICTEE.reco = null; DICTEE.directOn = false; majDirect(); }
}
function directArreter(){
  const r = DICTEE.reco; DICTEE.reco = null;
  // 17/12 : la dictée suivante attend que celle-ci ait vraiment rendu le micro (fin signalée, 0,8 s au plus)
  if(r) DICTEE.recoLibre = new Promise(ok => { const t = setTimeout(ok, 800); r.addEventListener("end", () => { clearTimeout(t); setTimeout(ok, 150); }, {once: true}); });
  try{ r?.abort(); }catch(e){} majDirect();
}
function directVider(){ directArreter(); DICTEE.directOn = false; DICTEE.directBase = DICTEE.directSess = ""; majDirect(); }
async function basculerMicro(){
  if(DICTEE.etat === "transcrit") return;
  if(DICTEE.etat === "ecoute") return arreterEcoute("micro");
  if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return CK.toast("Ce navigateur ne permet pas d'enregistrer");
  clearTimeout(DICTEE.veille);
  preparerSon();  // avant toute attente : iPhone ne lance le son que pendant le toucher
  // 15/12 : l'écoute
  // s'affiche au toucher, pendant que le navigateur ouvre le micro (≈ 0,2 à 0,8 s, la bille respire) ; le son est pris dès qu'il arrive
  const partait = !!DOUTE?.attend; finirDoute();  // nouvelle dictée : la question d'avant se ferme avec la meilleure version (un message en attente part)
  const jeton = ++DICTEE.ouvertures;
  DICTEE.rec = null; DICTEE.annule = false; DICTEE.morceaux = [];
  // 15/12 : tant que le
  // navigateur ouvre le micro (≈ 1 s sur un Mac), la bille reste grise avec « Un instant… » ; bleue + chrono = il écoute
  DICTEE.debut = Date.now(); DICTEE.journal = []; DICTEE.etat = "ecoute"; DICTEE.envoi = false; DICTEE.depart = partait ? {...ouJeSuis(), brouillon: "", pieces: []} : ouJeSuis();
  if(DICTEE.finPrec) noteDictee(`précédente finie il y a ${Math.round((Date.now() - DICTEE.finPrec) / 1000)} s`);
  DICTEE.ouvre = !DICTEE.flux?.getAudioTracks().some(x => x.readyState === "live"); majMicro();
  clearInterval(DICTEE.minuteur); DICTEE.minuteur = setInterval(chronoMicro, 500);
  // 17/12 : sur l'iPhone, la
  // reconnaissance vocale de la dictée d'avant met un instant à rendre le micro ; ouvert trop tôt, le nouveau micro reste muet
  await DICTEE.recoLibre;
  if(jeton !== DICTEE.ouvertures || DICTEE.etat !== "ecoute") return;
  if(!await brancherMicro(jeton)) return;
  // 06/11 : le serveur prépare son relais (Claude Haiku) pendant qu'on parle, s'il en aura besoin : ≈ 2 s gagnées
  fetch(DICTEE_URL + "/prechauffer", {method: "POST"}).catch(() => {});
  directDemarrer(); majMicro();  // la bille suit maintenant la voix
  surveillerMicro(jeton);
}
const nouvelleRef = () => (Date.now().toString(36) + Math.random().toString(36).slice(2, 12)).padEnd(12, "0");
/* 25/12 : pendant qu'il parle, le son part par paquets d'environ 5 s ; le serveur écrit les passages finis
   et il ne reste que la fin à l'arrêt. Un paquet perdu ne gêne rien : le son complet part toujours à la fin (transcrireSur). */
async function envoyerAvance(av){
  if(av.vol || av.recu < 0 || DICTEE.avance !== av || DICTEE.etat !== "ecoute" || Date.now() - (av.le || DICTEE.debut) < 5000) return;
  const suite = new Blob(DICTEE.morceaux).slice(av.recu); if(!suite.size) return;
  av.vol = true; av.le = Date.now();
  try{
    const r = await fetch(`${DICTEE_URL}/avance?ref=${av.ref}&de=${av.recu}`, {method: "POST", body: suite, headers: {"Content-Type": "application/octet-stream"}, signal: av.ctrl.signal}).then(x => x.json());
    av.recu = r.ok ? r.recu : -1;
  }catch(e){}  // réseau : on réessaie au paquet suivant, le serveur dit où il en est
  av.vol = false;
}
// ouvre le micro (s'il ne l'est pas) et lance l'enregistrement ; false si l'ouverture a échoué ou ne sert plus
async function brancherMicro(jeton){
  DICTEE.sonEntendu = false;
  if(!DICTEE.flux?.getAudioTracks().some(x => x.readyState === "live")){
    let flux = null;
    try{ flux = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}}); }
    catch(e){
      if(jeton !== DICTEE.ouvertures) return false;
      clearInterval(DICTEE.minuteur); DICTEE.flux = null; fermerSon(); DICTEE.ouvre = false; DICTEE.etat = "repos"; majMicro();
      CK.toast(e.name === "NotAllowedError" ? "Micro refusé : autorise-le pour le Cockpit dans les réglages" : "Micro introuvable"); return false;
    }
    // arrêtée (croix, Échap, 2e toucher) ou relancée pendant l'ouverture : ce micro-là ne sert plus
    if(jeton !== DICTEE.ouvertures || DICTEE.etat !== "ecoute"){ flux.getTracks().forEach(x => x.stop()); return false; }
    DICTEE.flux = flux; noteDictee("micro ouvert"); DICTEE.ouvre = false; DICTEE.debut = Date.now(); guetterSon(jeton); majOuvre();
  } else noteDictee("micro déjà ouvert");
  // l'iPhone peut couper le micro de l'enregistrement (ex. quand sa reconnaissance vocale le prend) : on le note, et on rend
  // le micro à l'enregistrement en arrêtant le direct (le texte propre compte plus que l'aperçu)
  DICTEE.flux.getAudioTracks().forEach(tr => { tr.onmute = () => { noteDictee("micro coupé (mute)"); if(DICTEE.reco){ noteDictee("direct arrêté pour rendre le micro"); directVider(); } };
    tr.onunmute = () => noteDictee("micro rendu"); tr.onended = () => noteDictee("micro fermé (ended)"); if(tr.muted) noteDictee("micro déjà coupé à l'ouverture"); });
  const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find(x => MediaRecorder.isTypeSupported(x)) || "";
  DICTEE.rec = new MediaRecorder(DICTEE.flux, type ? {mimeType: type} : undefined);
  DICTEE.morceaux = [];
  const av = DICTEE.avance = {ref: nouvelleRef(), recu: 0, vol: false, ctrl: new AbortController()};
  DICTEE.rec.ondataavailable = e => { if(e.data.size) DICTEE.morceaux.push(e.data); envoyerAvance(av); };
  DICTEE.rec.onstop = transcrireMicro;
  DICTEE.rec.start(1000);
  return true;
}
/* 17/12. Bug connu de Safari iPhone quand l'enregistrement et la
   reconnaissance d'Apple tournent ensemble. Garde-fou : 2 s après l'ouverture, ni son (bille) ni enregistrement → arrêt + message. */
function surveillerMicro(jeton, essai = 0){
  clearTimeout(DICTEE.garde);
  const vivant = () => jeton === DICTEE.ouvertures && DICTEE.etat === "ecoute" && DICTEE.rec;
  DICTEE.garde = setTimeout(() => {
    if(!vivant()) return;
    try{ DICTEE.rec.requestData(); }catch(e){}
    DICTEE.garde = setTimeout(async () => {
      if(!vivant()) return;
      const octets = DICTEE.morceaux.reduce((s, b) => s + b.size, 0);
      const tr = DICTEE.flux?.getAudioTracks()[0];
      noteDictee(`contrôle ${essai}: ${octets} o, son ${DICTEE.sonEntendu ? "oui" : "non"}, moteur ${DICTEE.ac?.state || "aucun"}, piste ${tr?.readyState || "?"}${tr?.muted ? " muette" : ""}`);
      if(octets >= 1000 || DICTEE.sonEntendu) return;  // le micro marche
      noteDictee(`micro muet (${octets} o)`);
      // rouvrir ne sert à rien (essai du 17/12 sur l'iPhone : 2 réouvertures, toujours muet) : seule la relance de l'appli répare
      const r = DICTEE.rec; r.onstop = null; r.ondataavailable = null; try{ r.stop(); }catch(e){}
      DICTEE.rec = null; directVider(); couperMicro();
      envoyerDiag("micro muet, arrêtée");
      clearInterval(DICTEE.minuteur); DICTEE.etat = "repos"; DICTEE.envoi = false; DICTEE.ptt = false; DICTEE.cible = null; DICTEE.ouvre = false;
      majMicro(); CK.toast(SUR_IOS ? "L'iPhone a bloqué le micro : ferme l'appli puis rouvre-la" : "Le micro n'envoie aucun son : vérifie lequel est choisi dans les réglages de l'ordinateur");
    }, 300);
  }, 2000);
}
/* Journal de la dictée : chaque étape est notée (ouverture du micro, micro coupé par l'iPhone, erreurs du direct, raison de
   l'arrêt). Si la dictée rate, la liste sort dans la console du navigateur ; rien ne part sur le serveur. */
function noteDictee(x){ if(DICTEE.journal) DICTEE.journal.push(`${Date.now() - DICTEE.debut} ${x}`); }
function envoyerDiag(issue, plus){
  const j = DICTEE.journal || []; DICTEE.journal = null;
  console.debug("dictée :", issue, plus || "", j.slice(-25));
}
// fin de l'écoute : transcrire ; si le micro n'était pas encore ouvert, rien n'a été enregistré → annulée
function arreterEcoute(pourquoi){
  clearTimeout(DICTEE.garde); noteDictee("fin:" + pourquoi);
  if(DICTEE.rec && DICTEE.rec.state !== "inactive") return DICTEE.rec.stop();
  envoyerDiag("arrêtée avant l'ouverture du micro");
  if(DICTEE.etat !== "ecoute") return;
  clearInterval(DICTEE.minuteur); DICTEE.annule = false; DICTEE.envoi = false; DICTEE.ptt = false; DICTEE.cible = null; DICTEE.ouvre = false;
  DICTEE.etat = "repos"; directVider(); majMicro(); CK.toast("Dictée annulée");
}
/* 16/12 : la flèche (ou Entrée) pendant l'écoute note la conversation affichée À CE MOMENT-LÀ.
   Avant, le message partait vers celle affichée à la fin de la transcription : passé sur la liste ou une autre conversation entre-temps,
   il atterrissait ailleurs (ou dans une conversation neuve). */
function envoiApresDictee(){
  DICTEE.envoi = true;
  // 25/12 : la conversation où le micro a été
  // touché l'emporte, même s'il a changé d'écran en parlant
  const ici = ouJeSuis(), d = DICTEE.depart;
  DICTEE.pour = d && (d.conv !== ici.conv || d.nouv !== ici.nouv) ? d : ici;
}
function ouJeSuis(){
  return {conv: COURANTE, nouv: NOUV_F, lien: !NOUV_F && META?.statut === "neuf" && META.lien ? META.lien : null, brouillon: BROUILLON, pieces: PIECES};
}
/* 25/12 : le serveur avait écrit le texte, mais
   la liaison était coupée (page rechargée, fenêtre fermée, appli mise de côté). Chaque vocal a un numéro (ref) et reste noté sur
   l'appareil jusqu'à son arrivée : liaison coupée → on redemande le résultat ; page disparue → la suivante le reprend et l'envoie
   dans la conversation où il a été dicté. Un verrou du navigateur dit quelle page s'en occupe (rendu tout seul si elle disparaît). */
const CLE_ATTENTE = "ck-dictee-attente", ATTENTE_MAX = 2 * 3600e3;
function lireAttentes(){ try{ return JSON.parse(lireLocal(CLE_ATTENTE) || "{}"); }catch(e){ return {}; } }
const cacheSon = f => window.caches ? caches.open("ck-dictee").then(f).catch(() => null) : Promise.resolve(null);
function noterAttente(ref, d, audio){
  ecrireLocal(CLE_ATTENTE, JSON.stringify({...lireAttentes(), [ref]: d}));
  cacheSon(c => c.put("/dictee-son/" + ref, new Response(audio)));
}
function retirerAttente(ref){
  const a = lireAttentes(); delete a[ref]; ecrireLocal(CLE_ATTENTE, Object.keys(a).length ? JSON.stringify(a) : "");
  cacheSon(c => c.delete("/dictee-son/" + ref));
}
// rend la fonction qui libère le vocal, ou null si une autre page s'en occupe déjà
function prendreAttente(ref){
  return new Promise(ok => {
    if(!navigator.locks) return ok(() => {});
    navigator.locks.request("ck-dictee-" + ref, {ifAvailable: true}, v => v ? new Promise(fin => ok(fin)) : ok(null)).catch(() => ok(() => {}));
  });
}
async function transcrireSur(audio, ref, signal){
  let envoyer = !!audio;
  for(let n = 0; n < 80; n++){
    if(signal?.aborted) return {ok: false, annulee: true};
    try{
      if(envoyer){
        envoyer = false;
        return await fetch(`${DICTEE_URL}/transcrire?source=cockpit&ref=${ref}`, {method: "POST", body: audio, headers: {"Content-Type": audio.type}, signal}).then(x => x.json());
      }
      const x = await fetch(`${DICTEE_URL}/resultat?ref=${ref}`, {cache: "no-store", signal}).then(x => x.json());
      if(x.etat === "pret" || x.etat === "rate") return x;
      if(x.etat === "inconnu"){  // le son n'est jamais arrivé au serveur : on le renvoie
        audio = audio || await cacheSon(c => c.match("/dictee-son/" + ref).then(y => y && y.blob()));
        if(!audio) return {ok: false, erreur: "le son n'est pas arrivé"};
        envoyer = true;
      }
    }catch(e){}
    await new Promise(ok => setTimeout(ok, n < 3 ? 700 : 1500));
  }
  return {ok: false, injoignable: true, erreur: "serveur de dictée injoignable"};
}
// envoi d'un message ; un vocal (ref) est retenté si le réseau lâche : le serveur reconnaît son numéro et ne l'écrit pas deux fois
async function posterMessage(corps){
  for(let n = 0; ; n++){
    try{ return await CK.poster("claude/message", corps); }
    catch(e){ if(!corps.ref || n >= 5) return {ok: false, erreur: "Pas de réseau"}; await new Promise(ok => setTimeout(ok, 1500)); }
  }
}
let REPRISE = false;
async function reprendreAttentes(){
  if(REPRISE || document.hidden) return;
  const refs = Object.keys(lireAttentes()); if(!refs.length) return;
  REPRISE = true;
  try{
    for(const ref of refs){
      const lacher = await prendreAttente(ref); if(!lacher) continue;
      try{
        const d = lireAttentes()[ref]; if(!d) continue;
        if(Date.now() - d.le > ATTENTE_MAX){ retirerAttente(ref); continue; }  // trop vieux : le bandeau « Remettre » prend le relais
        const r = await transcrireSur(null, ref);
        if(r.injoignable) continue;  // on réessaiera
        if(r.ok && r.texte && r.vu !== "remise" && r.vu !== "ignoree") await livrerAttente(d, r, ref);
        retirerAttente(ref);
      } finally{ lacher(); }
    }
  } finally{ REPRISE = false; rendreOubliees(); }
}
async function livrerAttente(d, r, ref){
  const ici = document.getElementById("cl-texte") && d.pour.conv === COURANTE && !NOUV_F;
  if(!d.envoi && !ici) return;  // dicté pour relire, dans un écran qui n'est plus là : le bandeau « Remettre » le propose
  DICTEE.ids.push(r.id); dicteeVue(r.id, "recue");
  // pas de « Tu voulais dire… ? » après une coupure : le vocal part avec la version la plus probable, sans rien attendre
  if(!d.envoi || d.pieces){ poserTexte(r.texte); return CK.toast(d.pieces ? "Vocal remis dans la saisie : vérifie la pièce jointe" : "Dicté"); }
  await envoyerAilleurs({...d.pour, pieces: []}, r.texte, ref);
  if(d.pour.conv && d.pour.conv === COURANTE) lireConv();
}
setInterval(reprendreAttentes, 5000);
setTimeout(reprendreAttentes, 1500);
document.addEventListener("visibilitychange", reprendreAttentes);
// la transcription est finie mais on a changé d'écran : le message part quand même vers la conversation de départ, sans toucher à l'écran ouvert
async function envoyerAilleurs(pour, dicte, ref){
  const texte = [pour.brouillon.trim(), dicte.trim()].filter(Boolean).join(" ");
  if(!texte) return;
  const images = pour.pieces.filter(p => !p.fichier).map(p => ({type: p.type, data: p.data}));
  const fichiers = pour.pieces.filter(p => p.fichier).map(p => p.partage ? {nom: p.nom, type: p.type, partage: p.partage} : {nom: p.nom, type: p.type, data: p.data});
  const cible = pour.lien || (pour.conv && !pour.nouv ? {id: pour.conv} : {});
  const r = await posterMessage({...cible, ref, texte, images, fichiers, mode: REGLAGES.mode, modele: REGLAGES.modele, effort: REGLAGES.effort, compte: REGLAGES.compte});
  const t = document.getElementById("cl-texte");
  if(!r.ok){  // rien de perdu : le texte revient dans la saisie
    BROUILLON = (BROUILLON.trim() && BROUILLON !== pour.brouillon ? BROUILLON.trimEnd() + "\n\n" : "") + texte;
    if(t){ t.value = BROUILLON; t.dispatchEvent(new Event("input")); }
    return CK.toast((r.erreur || "Envoi impossible") + " : ton vocal est remis dans la saisie");
  }
  apprendreDictee(texte);
  // le brouillon et les pièces de la conversation de départ sont partis avec : ils ne restent pas dans l'écran ouvert
  if(BROUILLON === pour.brouillon && pour.brouillon){ BROUILLON = ""; if(t){ t.value = ""; t.dispatchEvent(new Event("input")); } }
  if(PIECES === pour.pieces && PIECES.length){ PIECES = []; majApercus(); }
  LISTE_LUE = 0;
  const titre = (CONVS || []).find(c => c.id === r.id)?.titre;
  CK.toast(titre ? `Vocal envoyé dans « ${titre.length > 40 ? titre.slice(0, 39) + "…" : titre} »` : "Vocal envoyé dans la conversation où tu l'as dicté");
}
async function transcrireMicro(){
  clearTimeout(DICTEE.garde); clearInterval(DICTEE.minuteur); DICTEE.finPrec = Date.now(); directArreter();
  // 06/11 : le micro est rendu tout de suite après chaque dictée, quitte à redemander l'accès la fois suivante :
  // gardé 3 min en veille, il privait le raccourci iPhone « Dictée » du micro (enregistrements silencieux)
  couperMicro();
  const envoi = DICTEE.envoi, pour = envoi ? DICTEE.pour : null; DICTEE.envoi = false; DICTEE.pour = null;
  if(DICTEE.annule){ DICTEE.annule = false; DICTEE.cible = null; DICTEE.ptt = false; DICTEE.morceaux = []; DICTEE.etat = "repos"; majMicro(); directVider(); return CK.toast("Dictée annulée"); }
  const audio = new Blob(DICTEE.morceaux, {type: DICTEE.rec.mimeType || "audio/webm"});
  if(Date.now() - DICTEE.debut < 700 || audio.size < 500){
    envoyerDiag("trop court", {ms: Date.now() - DICTEE.debut, octets: audio.size, morceaux: DICTEE.morceaux.length, type: audio.type});
    DICTEE.etat = "repos"; directVider(); majMicro(); return CK.toast("Trop court : touche le micro, parle, puis touche à nouveau"); }
  if((DICTEE.journal || []).some(x => /coupé|erreur|fermé|muet/.test(x))) envoyerDiag("réussie mais avec un souci", {ms: Date.now() - DICTEE.debut, octets: audio.size});
  else DICTEE.journal = null;
  // 15/12 : avec le crayon, le texte du direct est posé tout de suite dans la
  // saisie ; la version corrigée du serveur le remplace en arrivant (avec « Tu voulais dire… ? ») s'il n'y a pas touché.
  // La flèche / Entrée attend toujours la version corrigée : un message parti ne se corrige plus.
  const direct = (DICTEE.directBase + " " + DICTEE.directSess).trim();
  const vite = !envoi && !DICTEE.cible && direct.split(/\s+/).length >= 2 ? poserTexte(direct) : null;
  if(vite){ DICTEE.etat = "repos"; directVider(); majMicro(); verifEnCours(1); DICTEE.vites.push(vite); }
  else{ DICTEE.etat = "transcrit"; majMicro(); }
  // 25/12 : noté sur l'appareil jusqu'à son arrivée (sauf dictée vers une autre zone, ou texte du direct déjà posé)
  const ref = DICTEE.avance?.ref || nouvelleRef(); DICTEE.avance?.ctrl.abort(); DICTEE.avance = null;
  const lacher = vite || DICTEE.cible ? null : await prendreAttente(ref);
  if(lacher){
    const p = pour || {conv: COURANTE, nouv: NOUV_F, lien: null, brouillon: ""};
    noterAttente(ref, {le: Date.now(), envoi, pieces: p.pieces?.length || 0, pour: {conv: p.conv, nouv: p.nouv, lien: p.lien, brouillon: p.brouillon}}, audio);
  }
  let garder = false;
  try{ garder = await finirDictee({audio, ref, envoi, pour, vite}); }
  finally{ if(lacher){ if(!garder) retirerAttente(ref); lacher(); } }
}
// renvoie true si le vocal doit rester noté (pas de réseau : il sera repris)
async function finirDictee({audio, ref, envoi, pour, vite}){
  const ctrl = new AbortController(); if(!vite) DICTEE.ctrl = ctrl;  // une dictée suivante annulée ne coupe pas cette vérification
  const r = await transcrireSur(audio, ref, ctrl.signal);
  if(vite){ finirVite(vite, r); return false; }
  if(ctrl.signal.aborted) return false;  // annulée pendant la transcription : le texte est jeté
  DICTEE.etat = "repos"; directVider(); majMicro();
  if(r.injoignable && !DICTEE.cible){ CK.toast(envoi ? "Pas de réseau : ton vocal partira dès que ça revient" : "Pas de réseau : ton vocal reviendra dès que possible"); return true; }
  if(!r.ok) return CK.toast("Dictée ratée : " + (r.erreur || "erreur"));
  if(!r.texte) return CK.toast(r.moteur === "silence" ? "Aucun son reçu : le micro n'a rien capté" : "Je n'ai rien entendu");
  DICTEE.ids.push(r.id); if(r.id) dicteeVue(r.id, "recue");
  // 06/12 : dictée lancée par double Fn dans une autre zone de texte du Cockpit → le texte va dans cette zone
  const cible = DICTEE.cible; DICTEE.cible = null;
  const t0 = document.getElementById("cl-texte"), pos0 = t0 && document.activeElement === t0 ? t0.selectionStart : null;
  // 08/12 : un mot douteux → les choix avant d'envoyer, même avec Entrée ; 25/12 : dans un bandeau, texte déjà posé
  if(envoi && pour && !cible && (pour.conv !== COURANTE || pour.nouv !== NOUV_F)) { await envoyerAilleurs(pour, r.texte, ref); return false; }
  if(cible && cible.isConnected && cible.id !== "cl-texte"){
    if(!r.doutes?.length || cible.isContentEditable) return ecrireDans(cible, r.texte, r.ms, envoi);
    const debut = ecrireDans(cible, r.texte, r.ms, false, true);
    const {issue} = await poserDoutes(r, debut, {zone: cible, attend: envoi});
    if(envoi && issue === "fini") validerZone(cible);
    return false;
  }
  const pose = poserTexte(r.texte, pos0);
  if(r.doutes?.length){
    const a = poserDoutes(r, pose.debut, envoi ? {attend: true, pour} : {});
    if(!envoi) return false;
    const {issue, texte} = await a;
    if(issue === "ailleurs") await envoyerAilleurs(pour, texte, ref);
    if(issue !== "fini") return false;
  }
  // 04/12 : le bouton envoyer pendant l'écoute = transcrire puis envoyer tout de suite, sans relecture
  if(envoi){ await (NOUV_F ? envoyerNouvelle(BROUILLON, ref) : envoyer(BROUILLON, undefined, undefined, undefined, ref)); return false; }
  CK.toast(`Dicté (${(r.ms / 1000).toFixed(1)} s)`);
}
// écrit le texte dicté au curseur s'il est dans la zone de saisie, sinon à la fin ; renvoie où il a été posé
function poserTexte(texte, pos0){
  const t = document.getElementById("cl-texte");
  if(pos0 === undefined) pos0 = t && document.activeElement === t ? t.selectionStart : null;
  const avant = t ? t.value : BROUILLON;
  const pos = t && pos0 !== null && pos0 <= avant.length ? pos0 : avant.length;
  const g = avant.slice(0, pos), d = avant.slice(pos);
  const ajout = (g && !/\s$/.test(g) ? " " : "") + texte + (d && !/^\s/.test(d) ? " " : "");
  BROUILLON = g + ajout + d;
  if(t){ t.value = BROUILLON; t.dispatchEvent(new Event("input")); try{ t.setSelectionRange(pos + ajout.length, pos + ajout.length); }catch(e){} }
  return {debut: pos + ajout.indexOf(texte), texte, valeur: BROUILLON, envoye: null};
}
function verifEnCours(plus){
  DICTEE.verifs = Math.max(0, (DICTEE.verifs || 0) + plus);
  document.getElementById("cl-form")?.classList.toggle("cl-verif", DICTEE.verifs > 0);
}
// la version corrigée arrive après le texte du direct (crayon)
async function finirVite(v, r){
  verifEnCours(-1);
  if(r.id) dicteeVue(r.id, "recue");
  const fin = () => DICTEE.vites.splice(DICTEE.vites.indexOf(v), 1);
  if(!r.ok || !r.texte){ fin(); return CK.toast("Correction impossible : je garde le texte du direct"); }
  // déjà envoyé : le dictionnaire apprend de ce qui est vraiment parti
  if(v.envoye !== null){ fin(); return fetch(DICTEE_URL + "/correction", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({id: r.id, final: v.envoye})}).catch(() => {}); }
  fin(); DICTEE.ids.push(r.id);
  const t = document.getElementById("cl-texte"), val = () => t?.isConnected ? t.value : BROUILLON;
  if(val() !== v.valeur) return CK.toast("Tu as retouché : je garde ton texte");
  const x = val(); BROUILLON = x.slice(0, v.debut) + r.texte + x.slice(v.debut + v.texte.length);
  const t2 = document.getElementById("cl-texte");
  if(t2){ t2.value = BROUILLON; t2.dispatchEvent(new Event("input")); try{ t2.setSelectionRange(v.debut + r.texte.length, v.debut + r.texte.length); }catch(e){} }
  if(r.doutes?.length) return poserDoutes(r, v.debut);
  CK.toast(r.texte === v.texte ? "Vérifié : rien à corriger" : "Texte corrigé");
}
/* 08/12 : le serveur de dictée renvoie au plus
   2 mots douteux {debut, fin, choix, avant, apres}. Un toucher choisit ; la fenêtre fermée garde la meilleure version.
   Chaque réponse part au dictionnaire (/doute) : le même mot n'est plus demandé ensuite. */
/* 25/12 :
   plus de fenêtre. Le texte est posé tout de suite avec la meilleure version, le mot douteux est surligné, et le bandeau en haut de
   la zone de saisie propose les choix, un crayon (autre mot) et × (garder). Il ne bloque rien.
   debut = place du texte dicté dans la zone ; o = {zone : autre zone de texte que la saisie Claude, pour : message qui attend le choix}.
   Promesse : {issue: "fini"} (choisi ou ×), "annule" (texte retouché ou envoyé à la main), "ailleurs" + texte (on a changé d'écran). */
let DOUTE = null;
// page rechargée pendant qu'un message attend le choix : il repart tout seul (reprendreAttentes), donc pas en double dans la saisie
function brouillonAGarder(){ return DOUTE?.pour ? DOUTE.pour.brouillon : BROUILLON; }
const zoneDoute = () => DOUTE?.zone || document.getElementById("cl-texte");
function poserDoutes(r, debut, o = {}){
  finirDoute();
  const z = o.zone || document.getElementById("cl-texte"), val = z ? z.value : BROUILLON;
  const l = r.doutes.slice(0, 2).map(d => ({choix: d.choix, pos: debut + d.debut, mot: r.texte.slice(d.debut, d.fin)})).filter(d => d.mot && val.substr(d.pos, d.mot.length) === d.mot);
  if(!l.length) return Promise.resolve({issue: "fini"});
  return new Promise(res => {
    DOUTE = {id: r.id, l, i: 0, val, debut, long: r.texte.length, pour: o.pour || null, attend: !!o.attend, zone: o.zone || null, crayon: false, res};
    DOUTE.garde = setInterval(gardeDoute, 700);
    if(o.zone) o.zone.addEventListener("input", suivreDoute);
    majDoute();
  });
}
function finirDoute(issue = "fini"){
  const D = DOUTE; if(!D) return;
  DOUTE = null; clearInterval(D.garde); D.zone?.removeEventListener("input", suivreDoute);
  document.getElementById("cl-dt-vol")?.remove();
  D.res({issue, texte: D.val.substr(D.debut, D.long)});
  majDoute();
}
// message en attente et on part ailleurs : il part avec la meilleure version vers la conversation de départ
function gardeDoute(){
  const D = DOUTE; if(!D) return;
  if(D.zone) return D.zone.isConnected && D.zone.offsetParent ? placerDoute() : finirDoute("annule");
  const f = document.getElementById("cl-form");
  if(D.pour && (D.pour.conv !== COURANTE || D.pour.nouv !== NOUV_F || (!f && !NOUV_F))){
    D.moi = true;  // la saisie est vidée par nous, pas retouchée par lui
    if(D.pour.nouv){ if(NOUV_BROUILLON === D.val) NOUV_BROUILLON = D.pour.brouillon; }
    else if(BROUILLON === D.val){ BROUILLON = D.pour.brouillon; const t = document.getElementById("cl-texte"); if(t){ t.value = BROUILLON; t.dispatchEvent(new Event("input")); } }
    return finirDoute("ailleurs");
  }
  if(f && !f.querySelector(".cl-dt")) majDoute(); else placerDoute();
}
// on écrit dans la zone : le surlignage suit le mot ; mot effacé = plus de question ; message en attente = à envoyer à la main
function suivreDoute(){
  const D = DOUTE, z = zoneDoute(); if(!D || !z || D.moi) return;
  const n = z.value, v = D.val; if(n === v) return placerDoute();
  let p = 0; while(p < n.length && p < v.length && n[p] === v[p]) p++;
  D.l.forEach((d, k) => { if(k < D.i) return;
    const vise = p <= d.pos ? d.pos + n.length - v.length : d.pos;
    const a = n.lastIndexOf(d.mot, vise), b = n.indexOf(d.mot, Math.max(0, vise));
    d.pos = a < 0 ? b : b < 0 ? a : vise - a <= b - vise ? a : b; });
  D.val = n;
  const attendait = D.attend || D.pour; D.attend = false; D.pour = null;
  if(attendait) D.res({issue: "annule"});
  while(D.i < D.l.length && D.l[D.i].pos < 0) D.i++;
  if(D.i >= D.l.length) return finirDoute("annule");
  majDoute();
}
function choisirDoute(c){
  const D = DOUTE, z = zoneDoute(); c = (c || "").trim(); if(!D || !c) return;
  const d = D.l[D.i], ecart = c.length - d.mot.length;
  fetch(DICTEE_URL + "/doute", {method: "POST", headers: {"Content-Type": "application/json"},
    body: JSON.stringify({id: D.id, choisi: c, autres: d.choix.filter(x => x !== c)})}).catch(() => {});
  D.val = D.val.slice(0, d.pos) + c + D.val.slice(d.pos + d.mot.length); D.long += ecart;
  D.l.forEach(x => { if(x.pos > d.pos) x.pos += ecart; });
  if(z){
    const cur = z.selectionStart, au = cur === null ? null : cur > d.pos ? Math.max(d.pos, cur + ecart) : cur, champ = document.activeElement?.closest?.(".cl-dt");
    D.moi = true; z.value = D.val; z.dispatchEvent(new Event("input", {bubbles: true}));
    try{ if(champ) z.focus({preventScroll: true}); if(au !== null) z.setSelectionRange(au, au); }catch(e){}
    D.moi = false;
  }
  if(!D.zone) BROUILLON = D.val;
  D.crayon = false; D.i++;
  if(D.i >= D.l.length) finirDoute(); else majDoute();
}
function htmlDoute(){
  const D = DOUTE; if(!D) return "";
  const d = D.l[D.i], croix = (quoi, dit) => `<button type="button" class="cl-dt-ic" data-dt="${quoi}" aria-label="${dit}" title="${dit}">${ic2("croix", 18)}</button>`;
  const note = D.attend ? `<small class="cl-dt-note">Pas encore envoyé : choisis le bon mot</small>` : "";
  if(D.crayon) return `${note}<div class="cl-dt-l"><input type="text" class="cl-dt-mot" enterkeyhint="done" autocapitalize="off" autocomplete="off" placeholder="Le bon mot" aria-label="Écrire le bon mot à la place de ${esc(d.mot)}"><button type="button" class="cl-dt-ok" data-dt="ok">Remplacer</button>${croix("retour", "Revenir aux choix")}</div>`;
  return `${note}<div class="cl-dt-l">${d.choix.slice(0, 3).map((c, k) => `<button type="button" class="cl-dt-c${k ? "" : " ok"}" data-dt="${k}" title="${esc(c)}"><span>${esc(c)}</span></button>`).join("")}<button type="button" class="cl-dt-ic" data-dt="crayon" aria-label="Écrire un autre mot" title="Écrire un autre mot"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/></svg></button>${croix("garder", `Garder « ${d.mot} »`)}</div>`;
}
function majDoute(){
  const D = DOUTE, t = document.getElementById("cl-texte"), f = document.getElementById("cl-form");
  f?.querySelectorAll(".cl-dt,.cl-dt-miroir").forEach(e => e.remove());
  f?.classList.toggle("cl-doute", !!D && !D.zone);
  if(!D){ CK.socle?.(); return; }
  let b;
  if(D.zone){
    b = document.getElementById("cl-dt-vol");
    if(!b){ b = document.createElement("div"); b.id = "cl-dt-vol"; b.className = "cl-dt cl-dt-vol"; document.body.append(b); }
  }else{
    if(!f || !t) return;
    b = document.createElement("div"); b.className = "cl-dt"; t.before(b);
    const m = document.createElement("div"); m.className = "cl-dt-miroir"; m.setAttribute("aria-hidden", "true"); t.after(m);
    if(!t.dataset.doute){ t.dataset.doute = "1"; t.addEventListener("input", suivreDoute); t.addEventListener("scroll", placerDoute, {passive: true});
      f.addEventListener("focusin", () => setTimeout(placerDoute)); f.addEventListener("focusout", () => setTimeout(placerDoute)); if(window.ResizeObserver) new ResizeObserver(placerDoute).observe(t); }
  }
  b.setAttribute("role", "group"); b.setAttribute("aria-label", "Mot à vérifier"); b.innerHTML = htmlDoute();
  b.onclick = e => {
    e.stopPropagation(); const x = e.target.closest("[data-dt]")?.dataset.dt; if(!x || !DOUTE) return;
    if(x === "garder"){ DOUTE.i++; return DOUTE.i < DOUTE.l.length ? majDoute() : finirDoute(); }
    if(x === "ok") return b.querySelector("input").value.trim() ? choisirDoute(b.querySelector("input").value) : b.querySelector("input").focus();
    if(x === "crayon" || x === "retour"){ DOUTE.crayon = x === "crayon"; majDoute();
      return DOUTE.crayon ? document.querySelector(".cl-dt-mot")?.focus({preventScroll: true}) : zoneDoute()?.focus({preventScroll: true}); }
    choisirDoute(DOUTE.l[DOUTE.i].choix[+x]);
  };
  b.onkeydown = e => {
    if(e.target.tagName !== "INPUT") return; e.stopPropagation();
    if(e.key === "Enter" && !e.isComposing){ e.preventDefault(); choisirDoute(e.target.value); }
    else if(e.key === "Escape"){ e.preventDefault(); b.querySelector('[data-dt="retour"]').click(); }
  };
  // toucher le bandeau ne ferme ni n'ouvre le clavier
  ["pointerdown", "mousedown"].forEach(k => b.addEventListener(k, e => { if(e.target.tagName !== "INPUT") e.preventDefault(); }));
  placerDoute(); CK.socle?.();
}
// le mot surligné : une copie du texte posée exactement sur la zone (qui rend son propre texte transparent) ; bandeau volant : au-dessus de sa zone
function placerDoute(){
  const D = DOUTE, z = zoneDoute(); if(!D || !z) return;
  if(D.zone){
    const b = document.getElementById("cl-dt-vol"), r = z.getBoundingClientRect(); if(!b) return;
    b.style.width = Math.min(420, Math.max(280, r.width), innerWidth - 16) + "px";
    b.style.left = Math.max(8, Math.min(r.left, innerWidth - b.offsetWidth - 8)) + "px";
    b.style.top = (r.top - b.offsetHeight - 8 > 8 ? r.top - b.offsetHeight - 8 : r.bottom + 8) + "px"; return;
  }
  const m = document.querySelector(".cl-dt-miroir"); if(!m) return;
  const d = D.l[D.i], s = getComputedStyle(z), ios = /iP(hone|ad|od)/.test(navigator.userAgent) ? 3 : 0;  // iPhone : 3 px de marge cachée dans les zones de texte
  Object.assign(m.style, {left: z.offsetLeft + "px", top: z.offsetTop + "px", width: z.clientWidth + "px", height: z.clientHeight + "px", font: s.font, lineHeight: s.lineHeight, letterSpacing: s.letterSpacing,
    paddingTop: s.paddingTop, paddingBottom: s.paddingBottom, paddingLeft: parseFloat(s.paddingLeft) + ios + "px", paddingRight: parseFloat(s.paddingRight) + ios + "px"});
  const h = `${esc(D.val.slice(0, d.pos))}<mark>${esc(d.mot)}</mark>${esc(D.val.slice(d.pos + d.mot.length))}\n`;
  if(m.dataset.h !== h){ m.innerHTML = h; m.dataset.h = h; }
  m.scrollTop = z.scrollTop;
}
function ecrireDans(z, texte, ms, envoi, muet){
  let debut = 0;
  try{ z.focus({preventScroll: true}); }catch(e){}
  if(z.isContentEditable){ document.execCommand("insertText", false, texte); }
  else{
    const v = z.value || "", a = z.selectionStart ?? v.length, b = z.selectionEnd ?? a;
    const g = v.slice(0, a), d = v.slice(b);
    const ajout = (g && !/\s$/.test(g) ? " " : "") + texte + (d && !/^\s/.test(d) ? " " : "");
    z.value = g + ajout + d; debut = a + ajout.indexOf(texte);
    try{ z.setSelectionRange(a + ajout.length, a + ajout.length); }catch(e){}
    z.dispatchEvent(new Event("input", {bubbles: true}));
  }
  if(envoi) return validerZone(z);
  if(!muet) CK.toast(`Dicté (${(ms / 1000).toFixed(1)} s)`);
  return debut;
}
// Entrée pendant l'écoute : on valide la zone comme si l'utilisateur tapait Entrée (formulaire envoyé, sinon touche Entrée simulée)
function validerZone(z){
  if(z.form && z.tagName === "INPUT") return z.form.requestSubmit();
  const o = {key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true};
  if(z.dispatchEvent(new KeyboardEvent("keydown", o)) && z.form) z.form.requestSubmit();
  z.dispatchEvent(new KeyboardEvent("keyup", o));
}
/* 06/12 :
   sur le Mac, un petit programme facultatif guette la touche Fn (Chrome ne la transmet pas aux pages) et appelle
   CK_fnDictee() dans l'onglet du Cockpit. 1er double Fn = j'écoute, 2e = j'écris le texte là où est le curseur, Échap = annuler. */
function zoneTexte(z){
  return z && (z.tagName === "TEXTAREA" || z.isContentEditable || (z.tagName === "INPUT" && /^(text|search|email|url|)$/i.test(z.type || ""))) && !z.disabled && !z.readOnly;
}
// 06/12 (comme les applis de dictée) : Fn tenu = push to talk (« ptt-debut » au bout de 0,25 s, « ptt-fin » au lâcher = j'écris pour relire,
// « ptt-annule » si une autre touche a servi avec Fn) ; Fn Fn = écoute verrouillée (sans action).
window.CK_fnDictee = function(action){
  const a = document.activeElement;
  if(a && a.tagName === "IFRAME"){ try{ if(a.contentWindow.CK_fnDictee) return a.contentWindow.CK_fnDictee(action); }catch(e){} }
  // 20/12 : le clavier a quitté la fenêtre qui écoute (clic autour) : Fn s'adresse à elle, pas au Cockpit caché derrière
  if(DICTEE.etat === "repos" && window === top){ const f = fenetreQuiDicte(); if(f) return f.contentWindow.CK_fnDictee(action); }
  if(action === "ptt-fin" || action === "ptt-annule"){
    if(!DICTEE.ptt) return "rien";
    if(DICTEE.etat !== "ecoute"){ DICTEE.pttFin = action; return "attente"; }  // Fn lâché avant que le micro soit prêt
    DICTEE.ptt = false;
    if(action === "ptt-annule"){ annulerDictee(); return "annule"; }
    arreterEcoute("fn-lache"); return "fin";
  }
  if(DICTEE.etat === "ecoute"){ if(action === "ptt-debut") return "deja"; arreterEcoute("fn-fn"); return "fin"; }
  if(DICTEE.etat === "transcrit") return "occupe";
  let z = zoneTexte(a) ? a : null;
  if(!z) z = document.getElementById("cl-texte");
  if(!z){ CK.toast("Mets le curseur dans une zone de texte, puis Fn"); return "aucune"; }
  DICTEE.cible = z.id === "cl-texte" ? null : z;
  DICTEE.ptt = action === "ptt-debut"; DICTEE.pttFin = "";
  basculerMicro().then(() => {
    if(DICTEE.etat !== "ecoute"){ DICTEE.ptt = false; return; }
    const fin = DICTEE.pttFin; DICTEE.pttFin = "";
    if(fin){ DICTEE.ptt = false; return fin === "ptt-annule" ? annulerDictee() : arreterEcoute("fn-lache-tot"); }
    if(!DICTEE.ptt) return CK.toast("J'écoute… Entrée envoie, Fn Fn pour relire, Échap annule");
    CK.toast("J'écoute… lâche Fn pour écrire");
  });
  return "ecoute";
};
// le Mac (AppleScript « execute javascript ») tourne dans un monde à part qui ne voit pas window.CK_fnDictee :
// il envoie un événement « ck-fn-dictee » sur document (visible des deux côtés) et lit la réponse dans data-fn-dictee
document.addEventListener("ck-fn-dictee", () => {
  const d = document.documentElement.dataset, action = d.fnAction || ""; delete d.fnAction;
  d.fnDictee = window.CK_fnDictee(action) || "";
});
// au cas où le navigateur transmet quand même la touche Fn : même geste, sans le programme du Mac
let FN_DERNIER = 0;
document.addEventListener("keyup", e => {
  if(e.key !== "Fn") return;
  const t = Date.now(); if(t - FN_DERNIER < 450){ FN_DERNIER = 0; window.CK_fnDictee(); } else FN_DERNIER = t;
}, true);
// l'appli passe en arrière-plan : on arrête et on transcrit si on parlait, et le micro en veille est coupé
document.addEventListener("visibilitychange", () => { if(!document.hidden) return; if(DICTEE.etat === "ecoute") arreterEcoute("page-cachee"); else couperMicro(); });
function apprendreDictee(texte){
  DICTEE.vites.forEach(v => { if(v.envoye === null) v.envoye = texte || ""; });
  const ids = DICTEE.ids.splice(0); if(!texte) return;
  ids.forEach(id => fetch(DICTEE_URL + "/correction", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({id, final: texte})}).catch(() => {}));
}

function composer(){
  const bloque = ENVOI;
  return `<form class="cl-composer${attenteMicro() ? " cl-ouvre" : ""}" id="cl-form" data-dictee="${DICTEE.etat}">
    <div class="cl-partages" id="cl-partages">${blocPartages()}</div>
    <div class="cl-partages cl-oubliees" id="cl-oubliees">${blocOubliees()}</div>
    <div class="cl-pieces" id="cl-pieces">${apercus()}</div>
    <div class="cl-direct" id="cl-direct" aria-live="polite" ${DICTEE.directOn ? "" : "hidden"}>${htmlDirect()}</div>
    <textarea id="cl-texte" name="cl-search-message" rows="1" autocomplete="off" autocorrect="on" spellcheck="true" data-form-type="other" data-lpignore="true" enterkeyhint="enter" autocapitalize="sentences" placeholder="${enCours() ? "Écris : Claude le lira à sa prochaine étape" : COURANTE && META?.statut !== "neuf" ? "Réponds à Claude…" : "Demande quelque chose à Claude…"}" aria-label="Message pour Claude">${esc(BROUILLON)}</textarea>
    <div class="cl-barre" data-dictee="${DICTEE.etat}"><button type="button" class="cl-annuler-dictee" id="cl-annuler" aria-label="Annuler la dictée" title="Annuler la dictée" ${DICTEE.etat === "repos" ? "hidden" : ""}>${ic2("croix", 20, "currentColor", 2.2)}</button><label class="cl-joindre" title="Joindre une image ou un fichier" aria-label="Joindre une image ou un fichier" ${DICTEE.etat !== "repos" ? "hidden" : ""}>${ic2("trombone", 20, "currentColor", 1.9)}<input type="file" id="cl-fichier" multiple hidden></label>${puces()}<div class="cl-onde" id="cl-onde" ${DICTEE.etat === "repos" ? "hidden" : ""} aria-live="polite"><canvas class="cl-modul" aria-hidden="true"></canvas><b class="cl-onde-t">0:00</b></div>${ctxAnneau()}<button type="button" class="cl-micro${DICTEE.etat !== "repos" ? " " + DICTEE.etat : ""}" id="cl-micro" aria-label="${DICTEE.etat === "ecoute" ? "Transcrire pour relire" : "Dicter"}">${boutonMicro()}</button><button type="submit" class="cl-envoyer" ${bloque ? "disabled" : ""} aria-label="${DICTEE.etat === "ecoute" ? "Transcrire et envoyer" : "Envoyer"}">${ic2("envoyer", 20, "currentColor", 2.2)}</button></div></form>`;
}

function apercus(){
  return PIECES.map((p, i) => p.fichier
    ? `<span class="cl-piece fichier">${ic("dossier", 16)}<span>${esc(p.nom)}</span><button type="button" data-cl-retirer="${i}" aria-label="Retirer le fichier">${ic2("croix", 14, "#fff", 2.4)}</button></span>`
    : `<span class="cl-piece"><img src="${p.apercu}" alt="Image ${i + 1}"><button type="button" data-cl-retirer="${i}" aria-label="Retirer l'image">${ic2("croix", 14, "#fff", 2.4)}</button></span>`).join("");
}
/* « AirDrop maison » : ce qu'on envoie depuis l'iPhone ou le Mac (raccourci « Envoyer au Cockpit ») attend sur le serveur
   (images, PDF, vidéos courtes, textes…). Un bandeau au-dessus de la saisie propose de le joindre au message, dans la conversation ouverte. */
let PARTAGES = [], PARTAGES_LU = 0;
const IC_DOC = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3.5V8h4.5M9 13h6M9 16.5h4"/></svg>';
function blocPartages(){
  if(!PARTAGES.length) return "";
  const n = PARTAGES.length, images = PARTAGES.every(p => p.image), titre = p => p.titre || p.nom;
  const vignettes = PARTAGES.slice(0, 3).map(p => p.image ? `<img src="claude/partage?f=${encodeURIComponent(p.nom)}" alt="">` : `<i class="doc" title="${esc(titre(p))}">${IC_DOC}</i>`).join("");
  const quoi = images ? (n > 1 ? `${n} images` : "Image reçue") : n > 1 ? `${n} fichiers` : `${titre(PARTAGES[0])}`;
  return `<div class="cl-partage"><span class="ims">${vignettes}</span>
    <span class="t"><b>${esc(quoi)}</b><small>Reçu${n > 1 ? "s" : ""} de ton iPhone ou Mac</small></span>
    <button type="button" class="cl-partage-oui" data-cl-partage="joindre">Joindre</button><button type="button" class="cl-partage-non" data-cl-partage="ecarter" aria-label="Écarter">${ic2("croix", 16)}</button></div>`;
}
async function majPartages(force){
  if(!force && Date.now() - PARTAGES_LU < 8000) return;
  PARTAGES_LU = Date.now();
  try{ const r = await fetch("claude/partages", {cache: "no-store"}).then(x => x.json()); PARTAGES = r.partages || []; }catch(e){ return; }
  const z = document.getElementById("cl-partages"); if(!z) return;
  const h = blocPartages(); if(z.innerHTML !== h){ z.innerHTML = h; brancherPartages(); }
}
function brancherPartages(){
  document.querySelectorAll("[data-cl-partage]").forEach(b => b.onclick = async () => {
    const noms = PARTAGES.map(p => p.nom);
    if(b.dataset.clPartage === "joindre"){
      b.disabled = true; b.textContent = "…";
      const fichiers = []; let n2 = 0;
      for(const p of PARTAGES){
        if(!p.image){ PIECES.push({fichier: true, nom: p.titre || p.nom, type: p.type || "application/octet-stream", partage: p.nom}); n2++; continue; }  // 16/12 : reste sur le serveur, rien à retélécharger
        try{ const r = await fetch("claude/partage?f=" + encodeURIComponent(p.nom)); if(!r.ok) continue; const bl = await r.blob();
        fichiers.push(new File([bl], p.titre || p.nom, {type: p.type || bl.type || "application/octet-stream"})); }catch(e){} }
      await ajouterPieces(fichiers); majApercus();
      const nj = fichiers.length + n2; CK.toast(nj > 1 ? `${nj} pièces jointes` : nj ? "Pièce jointe" : "Rien n'a pu être joint");
    } else CK.toast(noms.length > 1 ? "Écartés" : "Écarté");
    PARTAGES = []; const z = document.getElementById("cl-partages"); if(z) z.innerHTML = "";
    CK.poster("claude/partages/pris", {noms});
  });
}
setInterval(() => { if(document.getElementById("cl-partages") && !document.hidden){ majPartages(); majOubliees(); } }, 10000);
document.addEventListener("visibilitychange", () => { if(!document.hidden && document.getElementById("cl-partages")){ majPartages(true); majOubliees(true); } });
/* 08/12 (demande : dictée de 4 min écrite par le serveur en 43 s, jamais arrivée dans la saisie, sans doute l'iPhone mis de côté
   pendant l'attente) : le serveur liste les dictées d'au moins 20 s que le Cockpit n'a jamais reçues (GET /oubliees) ;
   un bandeau propose de la remettre dans la saisie. Chaque dictée reçue, remise ou écartée est signalée (POST /vue). */
let OUBLIEES = [], OUBLIEES_LU = 0;
const DICTEE_VUES = new Set();
function dicteeVue(id, comment){
  DICTEE_VUES.add(id);
  fetch(DICTEE_URL + "/vue", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({id, comment})}).catch(() => {});
}
function dureeDictee(s){ s = Math.round(s); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? " " + String(s % 60).padStart(2, "0") : ""}`; }
function blocOubliees(){
  const attente = lireAttentes();  // en cours de reprise : pas de bandeau, il part tout seul
  const d = OUBLIEES.filter(x => !attente[x.ref] && !DICTEE_VUES.has(x.id) && !DICTEE.ids.includes(x.id)).pop();
  if(!d) return "";
  const h = new Date(d.le * 1000).toLocaleTimeString("fr-FR", {hour: "2-digit", minute: "2-digit"});
  const debut = d.texte.length > 70 ? d.texte.slice(0, 70).replace(/\s+\S*$/, "") + "…" : d.texte;
  return `<div class="cl-partage cl-oubliee" data-id="${esc(d.id)}"><span class="ic">${ic2("micro", 20, "currentColor", 1.9)}</span>
    <span class="t"><b>Dictée de ${dureeDictee(d.secondes)} pas arrivée</b><small>${h} · « ${esc(debut)} »</small></span>
    <button type="button" class="cl-partage-oui" data-cl-oubliee="remettre">Remettre</button><button type="button" class="cl-partage-non" data-cl-oubliee="ecarter" aria-label="Écarter cette dictée">${ic2("croix", 16)}</button></div>`;
}
async function majOubliees(force){
  if(!force && Date.now() - OUBLIEES_LU < 8000) return;
  OUBLIEES_LU = Date.now();
  try{ const r = await fetch(DICTEE_URL + "/oubliees", {cache: "no-store"}).then(x => x.json()); OUBLIEES = r.dictees || []; }catch(e){ return; }
  rendreOubliees();
}
function rendreOubliees(){
  const z = document.getElementById("cl-oubliees"); if(!z) return;
  const h = blocOubliees(); if(z.innerHTML !== h){ z.innerHTML = h; brancherOubliees(); }
}
function brancherOubliees(){
  document.querySelectorAll("[data-cl-oubliee]").forEach(b => b.onclick = () => {
    const id = b.closest(".cl-oubliee").dataset.id, d = OUBLIEES.find(x => x.id === id); if(!d) return;
    if(b.dataset.clOubliee === "remettre"){
      dicteeVue(id, "remise"); DICTEE.ids.push(id);  // envoyée ensuite → le dictionnaire apprend comme pour une dictée normale
      BROUILLON = (BROUILLON.trim() ? BROUILLON.trimEnd() + "\n\n" : "") + d.texte;
      const t = document.getElementById("cl-texte");
      if(t){ t.value = BROUILLON; t.dispatchEvent(new Event("input")); try{ t.focus({preventScroll: true}); t.setSelectionRange(t.value.length, t.value.length); }catch(e){} }
      CK.toast("Dictée remise");
    } else {
      DICTEE_VUES.add(id);
      const remettre = () => { DICTEE_VUES.delete(id); rendreOubliees(); };
      if(CK.annulable) CK.annulable("Dictée écartée", remettre); else CK.toast("Dictée écartée");
      // écartée pour de bon seulement si le bandeau n'est pas rappelé dans les 8 s
      setTimeout(() => { if(DICTEE_VUES.has(id)) dicteeVue(id, "ignoree"); }, 8000);
    }
    rendreOubliees();
  });
}
function majApercus(){
  const z = document.getElementById("cl-pieces"); if(!z) return;
  z.innerHTML = apercus();
  z.querySelectorAll("[data-cl-retirer]").forEach(b => b.onclick = () => { PIECES.splice(+b.dataset.clRetirer, 1); majApercus(); });
}
// réduit une image avant l'envoi : une capture PNG légère reste telle quelle (texte net), le reste part en JPEG 2000 px au plus
function preparer(fichier){
  return new Promise(resolve => {
    if(!/^image\//.test(fichier.type)) return resolve(null);
    const url = URL.createObjectURL(fichier), img = new Image();
    img.onload = () => {
      const max = Math.max(img.naturalWidth, img.naturalHeight), k = Math.min(1, 2000 / max);
      const garder = fichier.type === "image/png" && fichier.size < 2e6 && k === 1;
      const fin = dataUrl => { URL.revokeObjectURL(url); const [tete, data] = dataUrl.split(","); resolve({type: tete.slice(5, tete.indexOf(";")), data, apercu: dataUrl}); };
      if(garder){ const r = new FileReader(); r.onload = () => fin(r.result); r.readAsDataURL(fichier); return; }
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
      fin(c.toDataURL("image/jpeg", .86));
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}
// un fichier qui n'est pas une image part tel quel (14/12 : 20 → 150 Mo ; 16/12 : sans limite, au-delà de 20 Mo envoyé à part) : Claude le lit sur le serveur
const lireFichier = f => new Promise(resolve => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1] || ""); r.onerror = () => resolve(null); r.readAsDataURL(f); });
async function ajouterPieces(fichiers){
  const l = [...fichiers];
  if(!l.length) return;
  if(PIECES.length + l.length > 50) CK.toast("50 pièces jointes au plus par message");   // 06/11 : 6 → 50
  for(const f of l.slice(0, Math.max(0, 50 - PIECES.length))){
    if(/^image\/(jpeg|png|webp|gif|heic|heif)/.test(f.type) || (/^image\//.test(f.type) && f.type !== "image/svg+xml")){
      const p = await preparer(f);
      if(!p) CK.toast("Cette image ne s'ouvre pas : essaie en JPEG ou PNG");
      else if(p.data.length * .75 > 5e6) CK.toast("Image trop lourde, même réduite");
      else PIECES.push(p);
    } else {
      if(f.size > 20 * 1024 * 1024){  // 16/12 : gros fichier envoyé tel quel au serveur, sans base64 ni taille maximale
        CK.toast(`Envoi de ${f.name}…`);
        try{
          const r = await fetch("claude/partage?pris=1&nom=" + encodeURIComponent(f.name), {method: "POST", body: f}).then(x => x.json());
          if(!r.ok) throw new Error(r.erreur || "refusé");
          PIECES.push({fichier: true, nom: f.name, type: f.type || "application/octet-stream", partage: r.nom});
        }catch(e){ CK.toast(`${f.name} : pas envoyé (${e.message})`); }
        continue;
      }
      const data = await lireFichier(f);
      if(data === null) CK.toast(`${f.name} ne se lit pas`);
      else PIECES.push({fichier: true, nom: f.name, type: f.type || "application/octet-stream", data});
    }
  }
  majApercus();
}

// sous le titre : une conversation libre (ou lancée par un agent)
function lienTete(){
  const m = META || {};
  if(m.agent) return `<span class="cl-vers-ch">${ic2("personne", 13)}Agent · ${esc(m.agent)}</span>`;
  return `<span class="cl-vers-ch">${ic("bulle", 13)}Conversation libre</span>`;
}
function rendre(){
  const nouv = !COURANTE && NOUVELLE;
  const titre = COURANTE ? (META?.titre || "Conversation") : nouv ? "Nouvelle conversation" : "Claude";
  return `<div class="cl" id="cl" data-mode="${COURANTE ? "conv" : "liste"}"${nouv ? " data-nouv" : ""}>
    <aside class="cl-cote verre"><div class="cl-cote-tete"><h2>Claude</h2><span class="petit">sur le serveur</span></div><div class="cl-liste">${blocListe()}</div></aside>
    <section class="cl-principal">
      ${COURANTE ? "" : `<div class="cl-salut">${ic("etincelle", 34, "currentColor", 1.6)}<span>${new Date().getHours() < 18 && new Date().getHours() >= 5 ? "Bonjour" : "Bonsoir"}${CK.PRENOM ? " " + esc(CK.PRENOM) : ""}, on fait quoi ?</span></div>`}
      <div class="cl-tete">
        <button class="cl-plie-liste" data-cl-plie-liste type="button" aria-label="${listeCachee() ? "Afficher" : "Masquer"} la liste des conversations" title="${listeCachee() ? "Afficher" : "Masquer"} la liste des conversations" aria-pressed="${listeCachee()}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M9.5 4.5v15"/></svg></button>
        <button class="cl-retour" data-cl-retour aria-label="Toutes les conversations">${ic2("retour", 20)}</button>
        <div class="cl-tete-txt"><h1>${esc(titre)}</h1>${COURANTE ? `<span class="cl-sous-l">${lienTete()}</span>` : `<p class="cl-sous">Claude Code sur ton serveur.</p>`}</div>
        <button class="cl-recharger" data-cl-recharger aria-label="Recharger le Cockpit" title="Recharger le Cockpit (dernière version)">${ic2("recharger", 19)}</button>
      </div>
      ${ERREUR ? `<div class="cl-info rouge">${esc(ERREUR)}</div>` : ""}
      ${COURANTE ? `<div class="cl-avh-zone" id="cl-avh">${ligneAvanceHaut()}</div>` : ""}
      ${COURANTE ? `<div class="cl-defile" id="cl-defile"><div class="cl-fil" id="cl-fil">${rendreEvts()}</div></div><button class="cl-vers-bas" data-cl-bas hidden aria-label="Aller au dernier message">${ic2("bas", 22, "currentColor", 2.2)}</button>` : `<div class="cl-idees">${["Qu'est-ce qui a planté sur le serveur cette nuit ?", "Combien de place reste-t-il sur le disque ?", "Explique-moi ce qui tourne sur ce serveur"].map(t => `<button data-cl-idee>${esc(t)}</button>`).join("")}</div>`}
      <div class="cl-socle" id="cl-socle">${NOUV_F ? "" : composer()}</div>
      ${COURANTE ? "" : `<div class="cl-liste-tel cl-liste">${blocListe()}</div>`}
    </section></div>`;
}

/* ---------- feuilles de choix (comme le menu des modes de Claude Code) ---------- */
function feuilleModele(page = "modeles"){
  const ligne = (k, nom, d, on, extra = "") => `<button data-cl-m="${esc(k)}" aria-pressed="${on}"><span><b>${esc(nom)}${extra}</b>${d ? `<small>${esc(d)}</small>` : ""}</span><i>${on ? ic2("coche", 20, "currentColor", 2.4) : ""}</i></button>`;
  const actuel = REGLAGES.modele || DEFAUT.modele, fleche = '<i class="chev" aria-hidden="true">›</i>';
  const tete = (titre, retour) => `<div class="cl-f-tete">${retour ? `<button class="cl-f-retour" data-cl-m-page="modeles" aria-label="Retour">${ic2("retour", 20)}</button>` : ""}<h3>${titre}</h3></div>`;
  let html;
  if(page === "effort") html = tete("Effort", true) + `<div class="cl-choix cl-groupe-f">${EFFORTS.map(([k, n, note]) => ligne("e:" + k, n, "", REGLAGES.effort === k,
      note ? ` <em class="${k === "max" ? "cl-alerte" : ""}">${k === "max" ? "⚠ " : ""}${esc(note)}</em>` : "")).join("")}</div>
    <p class="petit" style="margin:0">Un effort plus élevé donne des réponses plus approfondies, mais prend plus de temps et consomme tes limites plus vite.</p>`;
  else if(page === "plus") html = tete("Plus de modèles", true) + `<div class="cl-choix cl-groupe-f">${AUTRES_MODELES.map(k => ligne(k, nomModele(k), "", actuel === k)).join("")}</div>`;
  else html = tete("Sélectionner un modèle") + `<div class="cl-choix cl-groupe-f">${MODELES.map(([k, n, d]) => ligne(k, n, d, actuel === k)).join("")}</div>
    <div class="cl-choix cl-groupe-f"><button data-cl-m-page="effort"><span><b>Effort</b></span><span class="cl-val">${esc(nomEffort(REGLAGES.effort) || "Par défaut")}</span>${fleche}</button></div>
    <div class="cl-choix cl-groupe-f"><button data-cl-m-page="plus"><span><b>Plus de modèles</b>${AUTRES_MODELES.includes(actuel) ? `<small>En ce moment : ${esc(nomModele(actuel))}</small>` : ""}</span>${fleche}</button></div>`;
  html += noteEconome();
  CK.ouvrirFeuille(html, "cl:modele");
  document.querySelectorAll("[data-cl-m-page]").forEach(b => b.onclick = () => feuilleModele(b.dataset.clMPage));
  document.querySelectorAll("[data-cl-m]").forEach(b => b.onclick = () => {
    const v = b.dataset.clM;
    if(v.startsWith("e:")){ regler("effort", v.slice(2)); majPuces(); CK.toast("Effort : " + nomEffort(v.slice(2))); return feuilleModele("modeles"); }
    regler("modele", v); majPuces(); CK.fermerFeuille(); CK.toast(nomModele(v) + " choisi");
  });
}
/* 31/10 (proposition B validée) : la fenêtre « Compte » = la réserve qui reste sur tous les comptes, une case par compte
   (remplie de ce qui reste), le compte utilisé entouré ; en dessous, forcer un compte d'un toucher (ou revenir à la rotation) */
function feuilleCompte(){
  const comptes = (ETAT?.comptes || []).filter(c => c.statut !== "non_connecte");
  const reste = c => c.statut === "dispo" ? Math.max(0, 100 - Math.max(c.session ?? 0, c.semaine ?? 0)) : 0;
  const total = comptes.length ? Math.round(comptes.reduce((s, c) => s + reste(c), 0) / comptes.length) : null;
  const court = n => n;
  const utilise = REGLAGES.compte || ETAT?.prochain || "";
  const etiquette = c => c.statut === "epuise" ? "plein" : c.statut === "en_panne" ? `pause ${heure(c.panne_jusqua)}` : `${reste(c)} %`;
  CK.ouvrirFeuille(`<h3>Compte</h3>
    ${total === null ? `<p class="petit" style="margin:0">Réserve inconnue pour l'instant : elle s'affiche dès que les quotas sont relus.</p>` : `<p class="cl-cpt-total"><b>${total} %</b><span>de réserve sur tes ${comptes.length} comptes</span></p>
    <div class="cl-cpt-cases">${comptes.map(c => `<button type="button" class="cl-cpt-case ${c.nom === utilise ? "on" : ""}" data-cl-val="${esc(c.nom)}" aria-label="${esc(c.nom)} : ${esc(etiquette(c))}, toucher pour le forcer">
      <span class="cuve"><i style="height:${reste(c)}%"></i></span><b>${esc(court(c.nom))}</b><small>${esc(etiquette(c))}</small></button>`).join("")}</div>`}
    <p class="petit" style="margin:0">${REGLAGES.compte ? `Forcé sur <b>${esc(court(REGLAGES.compte))}</b> pour cette conversation : s'il est plein, Claude s'arrête au lieu de changer de compte.`
      : `Rotation : Claude prend <b>${esc(court(ETAT?.prochain || "le premier libre"))}</b> maintenant, puis le suivant quand il est plein. Rien à faire de ton côté.`}</p>
    <p class="cl-cpt-sec">Forcer un compte pour cette conversation</p>
    <div class="cl-cpt-puces"><button type="button" data-cl-val="" aria-pressed="${!REGLAGES.compte}">${ic2("recharger", 15)} Rotation</button>${(ETAT?.comptes || []).map(c => `<button type="button" data-cl-val="${esc(c.nom)}" aria-pressed="${REGLAGES.compte === c.nom}" ${c.statut === "non_connecte" ? "disabled" : ""}>${esc(court(c.nom))}</button>`).join("")}</div>
    <button class="btn" id="f-fermer">Fermer</button>`, "cl:compte");
  document.getElementById("f-fermer").onclick = CK.fermerFeuille;
  document.querySelectorAll("[data-cl-val]").forEach(b => b.onclick = () => {
    regler("compte", b.dataset.clVal);
    CK.toast(b.dataset.clVal ? `${court(b.dataset.clVal)} forcé pour cette conversation` : "Rotation automatique");
    CK.fermerFeuille(); majPuces();
  });
}
function feuilleChoix(quoi){
  if(quoi === "modele") return feuilleModele();
  if(quoi === "compte") return feuilleCompte();
  let titre, options, actuel;
  if(quoi === "mode"){ titre = "Mode"; actuel = REGLAGES.mode; options = MODES.map(([k, n, d, r]) => ({k, n, d, r, danger: k === "ignorer"})); }
  else if(quoi === "modele"){ titre = "Modèle"; actuel = REGLAGES.modele; options = MODELES.map(([k, n, d, r]) => ({k, n, d, r})); }
  else{
    titre = "Compte"; actuel = REGLAGES.compte;
    const etat = c => c.statut === "dispo" ? `disponible · session ${Math.round(c.session ?? 0)} %` : c.statut === "epuise" ? "à court de quota"
      : c.statut === "en_panne" ? `mis de côté jusqu'à ${heure(c.panne_jusqua)}` : "pas connecté";
    options = [{k: "", n: "Rotation", d: `Le premier compte disponible, à chaque message${ETAT?.prochain ? ` · en ce moment : ${ETAT.prochain}` : ""}`, r: true},
      ...(ETAT?.comptes || []).map(c => ({k: c.nom, n: c.nom, d: etat(c), off: c.statut === "non_connecte"}))];
  }
  CK.ouvrirFeuille(`<h3>${titre}</h3><div class="cl-choix">${options.map((o, i) => `<button class="${o.danger ? "danger" : ""}" data-cl-val="${esc(o.k)}" aria-pressed="${o.k === actuel}" ${o.off ? "disabled" : ""}>
      <span><b>${esc(o.n)}${o.r ? ` <em>${o.r === true ? "Recommandé" : esc(o.r)}</em>` : ""}</b><small>${esc(o.d)}</small></span><i>${o.k === actuel ? ic2("coche", 20, "currentColor", 2.4) : ""}</i></button>`).join("")}</div>
    <p class="petit" style="margin:0">Gardé pour les prochains messages, jusqu'à ce que tu changes.</p><button class="btn" id="f-fermer">Fermer</button>`);
  document.getElementById("f-fermer").onclick = CK.fermerFeuille;
  document.querySelectorAll("[data-cl-val]").forEach(b => b.onclick = () => {
    regler(quoi, b.dataset.clVal);
    if(quoi === "mode" && b.dataset.clVal !== "plan") ecrireLocal("ck-claude-apres-plan", b.dataset.clVal);
    CK.fermerFeuille(); majPuces();
  });
}
function majPuces(){ const p = document.querySelector(".cl-puces"); if(p){ const n = puces(); if(p.outerHTML !== n){ p.outerHTML = n; brancherPuces(); } } }
function brancherPuces(){ document.querySelectorAll("[data-cl-choix]").forEach(b => b.onclick = () => feuilleChoix(b.dataset.clChoix)); }

/* ---------- fenêtre « Nouvelle conversation » (11/12, demande : « le bouton plus en bas, que ça ouvre un pop-up pour commencer
   une nouvelle conversation ») : le + rond (toutes les pages) et « Nouvelle » de la liste (téléphone) ouvrent une fenêtre
   CK.ouvrirFeuille (poignée + ×) avec la même zone de saisie que l'écran Claude (composer + brancherSaisie : trombone, micro,
   modèle/effort/compte, envoyer). Pendant ce temps, l'écran Claude n'a pas de zone de saisie (NOUV_F : une seule, mêmes id) ;
   le brouillon de la conversation ouverte est mis de côté puis rendu. Envoyer = POST claude/message sans id, puis #claude:<id>. */
function ouvrirNouvelle(reprise){
  if(!reprise){ NOUV_GARDE = {brouillon: BROUILLON, pieces: PIECES, reglages: REGLAGES}; if(ECONOME) REGLAGES = reglagesGardes(); BROUILLON = NOUV_BROUILLON; PIECES = []; }
  NOUV_F = true; NOUV_CHOIX = false;
  const socle = document.getElementById("cl-socle"); if(socle) socle.innerHTML = "";  // l'écran Claude rend sa zone de saisie à la fenêtre
  CK.ouvrirFeuille(`<h3 class="cl-nf-titre">Nouvelle conversation</h3><div class="cl-nf">${composer()}</div>`, "cl:nouvelle");
  const t = document.getElementById("cl-texte");
  t.placeholder = "Demande quelque chose à Claude…";
  brancherSaisie(envoyerNouvelle);
  // une puce (modèle, effort, compte, mode) ouvre sa propre fenêtre : à sa fermeture, on revient ici avec le brouillon
  CK.$("#feuille").querySelectorAll("[data-cl-choix]").forEach(b => b.onclick = () => { NOUV_CHOIX = true; feuilleChoix(b.dataset.clChoix); });
  // le curseur dedans tout de suite (dans le même toucher : sur iPhone, le clavier s'ouvre seulement ainsi)
  try{ t.focus({preventScroll: true}); const n = t.value.length; t.setSelectionRange(n, n); }catch(e){}
}
function finNouvelle(){  // la fenêtre est fermée (×, tirée vers le bas, retour, envoyée) : le brouillon de la conversation revient
  NOUV_F = false;
  if(NOUV_GARDE){ BROUILLON = NOUV_GARDE.brouillon; PIECES = NOUV_GARDE.pieces; if(ECONOME) REGLAGES = NOUV_GARDE.reglages; NOUV_GARDE = null; }
  if(document.getElementById("cl")) CK.rendre();
}
{
  const obs = new MutationObserver(() => {
    if(!NOUV_F) return;
    const v = CK.$("#voile"), cle = CK.$("#feuille").dataset.cle;
    if(!v.hidden && cle !== "cl:nouvelle") NOUV_CHOIX = true;  // une autre fenêtre par-dessus (modèle, mot douteux…) : on reviendra
    if(!v.hidden) return;
    if(NOUV_CHOIX) return setTimeout(() => { if(NOUV_F && CK.$("#voile").hidden) ouvrirNouvelle(true); }, 380);  // après le retour de l'historique
    NOUV_BROUILLON = BROUILLON; finNouvelle();
  });
  obs.observe(document.getElementById("voile"), {attributes: true, attributeFilter: ["hidden"]});
  obs.observe(document.getElementById("feuille"), {attributes: true, attributeFilter: ["data-cle"]});
}
async function envoyerNouvelle(texte, ref){
  texte = (texte || "").trim();
  if((!texte && !PIECES.length) || ENVOI) return;
  ENVOI = true;
  const b = document.querySelector("#feuille .cl-envoyer"); if(b) b.disabled = true;
  const images = PIECES.filter(p => !p.fichier).map(p => ({type: p.type, data: p.data}));
  const fichiers = PIECES.filter(p => p.fichier).map(p => p.partage ? {nom: p.nom, type: p.type, partage: p.partage} : {nom: p.nom, type: p.type, data: p.data});
  if(images.length + fichiers.length) CK.toast(images.length + fichiers.length > 1 ? `Envoi de ${images.length + fichiers.length} pièces jointes…` : "Envoi de la pièce jointe…");
  const r = await posterMessage({ref, texte, images, fichiers, mode: REGLAGES.mode, modele: REGLAGES.modele, effort: REGLAGES.effort, compte: REGLAGES.compte});
  ENVOI = false;
  if(!r.ok || !r.id){ CK.toast(r.erreur || "Envoi impossible"); if(b) b.disabled = false; return; }
  apprendreDictee(texte);
  BROUILLON = ""; PIECES = []; NOUV_BROUILLON = ""; NOUV_GARDE = null; LISTE_LUE = 0;
  const t = document.getElementById("cl-texte"); if(t) t.blur();
  CK.allerVers("#claude:" + r.id);  // ferme la fenêtre puis ouvre la conversation créée (retour = la liste)
}
CK.nouvelleConv = ouvrirNouvelle;

/* ---------- mise à jour sans tout redessiner (le brouillon et le défilement restent) ---------- */
// met à jour un bloc sans le redessiner : seuls les morceaux qui ont changé sont remplacés
// (avant : tout le fil était refait toutes les 1,5 s, la roue repartait de zéro et l'écran scintillait)
function majDouce(zone, html){
  const t = document.createElement("template"); t.innerHTML = html; fusion(zone, t.content);
}
function fusion(vieux, neuf){
  const a = [...vieux.childNodes], b = [...neuf.childNodes];
  b.forEach((n, i) => {
    const o = a[i];
    if(!o) return vieux.appendChild(n);
    if(o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || o.nodeType !== 1 && o.nodeType !== 3) return vieux.replaceChild(n, o);
    if(o.nodeType === 3){ if(o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    if(o.isEqualNode(n)) return;
    for(const at of [...o.attributes]) if(!n.hasAttribute(at.name)) o.removeAttribute(at.name);
    for(const at of [...n.attributes]) if(o.getAttribute(at.name) !== at.value) o.setAttribute(at.name, at.value);
    fusion(o, n);
  });
  for(let i = a.length - 1; i >= b.length; i--) a[i].remove();
}
// le fil suit la réponse tant que l'utilisateur ne remonte pas lui-même (geste du doigt ou molette)
// (SUIT et GESTE sont déclarés plus haut, avec l'état)
// le fil grandit après coup (images, polices, réponse qui arrive) : s'il suit la fin, il y reste
// 29/10 : on ne force le défilement que si on n'est PAS déjà tout en bas (avant : 3 défilements forcés toutes les 6 s, même
// sans rien de nouveau ; sur iPhone, pendant un geste ou l'ouverture du clavier, ça faisait trembler l'écran)
const versLeBas = () => { if(resteEnBas() > 2) basTotal(); };
const RO_FIL = window.ResizeObserver ? new ResizeObserver(() => { if(SUIT && document.getElementById("cl-fil")) versLeBas(); }) : null;
// le cadre du fil aussi : quand le clavier s'ouvre, il rapetisse, et la fin doit rester juste au-dessus de la saisie
const suivreFil = () => { const f = document.getElementById("cl-fil"), d = document.getElementById("cl-defile"); if(RO_FIL){ RO_FIL.disconnect(); if(f) RO_FIL.observe(f); if(d) RO_FIL.observe(d); } };
const presDuBas = () => resteEnBas() <= 220;
["touchmove", "wheel"].forEach(t => addEventListener(t, () => { GESTE = Date.now(); }, {passive: true}));
document.addEventListener("scroll", () => { if(presDuBas()) SUIT = true; else if(Date.now() - GESTE < 1200) SUIT = false; }, {passive: true, capture: true});
function rafraichirFil(){
  const fil = document.getElementById("cl-fil");
  if(!fil){  // écran « nouvelle conversation » : seulement la liste, la zone de saisie reste (le clavier ne se ferme pas)
    if(COURANTE) return CK.rendre();
    majListesVisibles(); majPuces(); return brancherFil();
  }
  const enBas = SUIT || presDuBas();
  majDouce(fil, rendreEvts());
  majListesVisibles(); majCtx(); majAvanceHaut();
  const b = !NOUV_F && document.querySelector(".cl-envoyer"); if(b) b.disabled = ENVOI;
  const t = !NOUV_F && document.getElementById("cl-texte"); if(t) t.placeholder = enCours() ? "Écris : Claude le lira à sa prochaine étape" : "Réponds à Claude…";
  majPuces(); brancherFil();
  if(enBas){ versLeBas(); requestAnimationFrame(versLeBas); }
}
async function suivre(){  // une seule boucle à la fois : chaque appel remplace la précédente
  clearTimeout(MINUTEUR);
  const g = ++BOUCLE;
  if(!document.getElementById("cl")) return;  // on a quitté l'écran
  const avant = META?.statut;
  if(COURANTE && await lireConv() && g === BOUCLE){ if(avant !== META?.statut) LISTE_LUE = 0; rafraichirFil(); }  // fini : la liste aussi
  else if(g === BOUCLE) majAvanceHaut();  // « Travaille depuis 6 min » avance même sans nouvel événement
  if(g === BOUCLE && Date.now() - LISTE_LUE > (enCours() ? 6000 : 20000)){ await lireListe(); if(g === BOUCLE) rafraichirFil(); }
  if(g === BOUCLE) MINUTEUR = setTimeout(suivre, enCours() ? 1500 : 8000);
}

// /model, /mode, /compte, /nouveau : comme dans Claude Code, sans envoyer de message
const COMMANDES = {model: "modele", modele: "modele", "modèle": "modele", mode: "mode", permissions: "mode", compte: "compte", account: "compte"};
async function envoyer(texte, autoriser, mode, rapide, ref){  // rapide : bouton de réponse rapide (ton brouillon et tes pièces restent)
  texte = (texte || "").trim();
  const cmd = /^\/(\S+)\s*$/.exec(texte), quoi = cmd && COMMANDES[cmd[1].toLowerCase()];
  if(quoi || (cmd && /^(nouveau|new|clear)$/i.test(cmd[1]))){
    BROUILLON = ""; const t = document.getElementById("cl-texte"); if(t) t.value = "";
    if(quoi) return feuilleChoix(quoi);
    ouvrir(""); history.replaceState(null, "", "#claude"); return CK.rendre();
  }
  if((!texte && !PIECES.length) || ENVOI) return;
  ENVOI = true;
  const b = document.querySelector(".cl-envoyer"); if(b) b.disabled = true;
  const images = autoriser || rapide ? [] : PIECES.filter(p => !p.fichier).map(p => ({type: p.type, data: p.data}));
  const fichiers = autoriser || rapide ? [] : PIECES.filter(p => p.fichier).map(p => p.partage ? {nom: p.nom, type: p.type, partage: p.partage} : {nom: p.nom, type: p.type, data: p.data});
  if(images.length + fichiers.length) CK.toast(images.length + fichiers.length > 1 ? `Envoi de ${images.length + fichiers.length} pièces jointes…` : "Envoi de la pièce jointe…");
  const cible = META?.statut === "neuf" && META.lien ? META.lien : {id: COURANTE || undefined};
  // 15/12 : dans une conversation
  // ouverte où Claude ne travaille pas, le message s'affiche dans le fil et la saisie se vide AU TOUCHER, pendant les deux allers-
  // retours avec le serveur (lancer le tour, relire la conversation) ; en cas d'échec, le texte revient dans la saisie
  const t0 = document.getElementById("cl-texte");
  const tot = COURANTE && document.getElementById("cl-fil") && !enCours() && !FILE.length && META?.statut !== "neuf" && !autoriser;
  if(tot){
    // 25/12 : sans texte, le serveur écrit « Regarde l'image jointe. » (claude_cockpit.py) : même phrase ici, sinon la bulle
    // provisoire n'est pas reconnue et les pièces s'affichent en double pendant 90 s
    const vu = texte || (images.length ? (images.length > 1 ? "Regarde les images jointes." : "Regarde l'image jointe.") : fichiers.length > 1 ? "Regarde les fichiers joints." : "Regarde le fichier joint.");
    EN_ENVOI = {texte: vu, le: Date.now() / 1000, ims: images.length ? PIECES.filter(p => !p.fichier).map(p => p.apercu) : [], n: fichiers.length};
    if(t0 && !rapide){ t0.value = ""; t0.dispatchEvent(new Event("input")); }
    rafraichirFil(); auBas();
  }
  const r = await posterMessage({...cible, ref, texte, images, fichiers, autoriser, mode: mode || REGLAGES.mode, modele: REGLAGES.modele, effort: REGLAGES.effort, compte: REGLAGES.compte});
  ENVOI = false;
  if(!r.ok){
    if(tot){ EN_ENVOI = null; const t = document.getElementById("cl-texte"); if(t && !rapide && !t.value){ t.value = texte; t.dispatchEvent(new Event("input")); } rafraichirFil(); }
    CK.toast(r.erreur || "Envoi impossible"); if(b) b.disabled = false; return;
  }
  if(!rapide) apprendreDictee(texte);
  if(!rapide){ BROUILLON = ""; if(!autoriser) PIECES = []; }
  const nouvelle = r.id !== COURANTE;
  if(nouvelle){ ouvrir(r.id); history.state?.clNouv ? history.replaceState({cl: 1}, "", "#claude:" + r.id) : history.pushState({cl: 1}, "", "#claude:" + r.id); }  // « retour » : la liste
  if(r.glisse) CK.toast("Claude le lira à sa prochaine étape, sans s'arrêter");
  if(r.en_file) CK.toast(r.en_file > 1 ? `En attente : il partira après les ${r.en_file - 1} autres` : "En attente : il partira quand Claude aura fini");
  // 15/12 : le serveur n'écrit le message dans la conversation qu'au démarrage de Claude (≈ 1 à 2 s après) : la bulle reste
  // affichée jusque-là (rendreEvts la retire quand le vrai message est dans le fil), sinon « Claude travaille » arrivait seul
  if(EN_ENVOI) EN_ENVOI.ok = true;
  await lireConv(); LISTE_LUE = 0;
  const t = document.getElementById("cl-texte");
  if(nouvelle || !t) CK.rendre();
  else{ if(!autoriser && !rapide){ t.value = ""; t.dispatchEvent(new Event("input")); majApercus(); } rafraichirFil(); }
  auBas();
}
// tout en bas du fil, puis encore une fois quand le clavier s'est refermé (la page change de hauteur)
function auBas(){ SUIT = true; basTotal(); setTimeout(basTotal, 450); }

function brancherFil(){
  brancherAvance();
  suivreFil();
  // 01/11 : message glissé → « Arrêter et envoyer maintenant » : Claude s'arrête et repart tout de suite sur ce message
  document.querySelectorAll("[data-cl-interrompre]").forEach(b => b.onclick = async () => {
    const e = EVTS[+b.dataset.clInterrompre]; if(!e || b.disabled) return;
    b.disabled = true; b.lastChild.textContent = " J'arrête Claude…";
    const r = await CK.poster("claude/message", {id: COURANTE, texte: e.texte, interrompre: true, mode: e.mode || REGLAGES.mode, modele: REGLAGES.modele, effort: REGLAGES.effort, compte: REGLAGES.compte});
    if(!r.ok){ b.disabled = false; b.lastChild.textContent = " Arrêter et envoyer maintenant"; return CK.toast(r.erreur || "Impossible d'arrêter Claude"); }
    if(r.assistant){ b.remove(); return CK.toast("Un assistant travaille : Claude lira ton message à sa prochaine étape, sans rien couper"); }  // 16/12
    CK.toast(r.glisse ? "Claude venait de finir : il le lit maintenant" : "Claude repart sur ton message"); await lireConv(); rafraichirFil(); auBas();
  });
  document.querySelectorAll("[data-cl-groupe]").forEach(b => b.onclick = () => { const k = b.dataset.clGroupe; GROUPES.has(k) ? GROUPES.delete(k) : GROUPES.add(k); rafraichirFil(); });
  const bas = document.querySelector("[data-cl-bas]"); if(bas) bas.onclick = auBas;
  document.querySelectorAll("[data-cl-outil]").forEach(b => b.onclick = () => { const id = b.dataset.clOutil; OUVERTS.has(id) ? OUVERTS.delete(id) : OUVERTS.add(id); rafraichirFil(); });
  const a = document.querySelector("[data-cl-autoriser]");
  if(a) a.onclick = () => { const fin = [...EVTS].reverse().find(e => e.k === "fin"); envoyer("C'est autorisé : continue ce que tu voulais faire.", [...new Set((fin?.refus || []).map(x => x.outil))]); };
  document.querySelectorAll("[data-cl-repartir]").forEach(b => b.onclick = () => { b.disabled = true; b.textContent = "Un instant…"; repartir(); });
  document.querySelectorAll("[data-cl-rapide]").forEach(b => b.onclick = () => { b.classList.add("envoye"); envoyer(b.dataset.clRapide, [], undefined, true); });
  const p = document.querySelector("[data-cl-plan]");
  if(p) p.onclick = () => { regler("mode", MODE_APRES_PLAN()); envoyer("Le plan me va : applique-le.", [], MODE_APRES_PLAN()); };
  document.querySelectorAll("[data-cl-file]").forEach(b => b.onclick = async () => {
    b.disabled = true;
    const r = await CK.poster("claude/file", {id: COURANTE, fid: b.dataset.fid, action: b.dataset.clFile});
    if(!r.ok) CK.toast(r.erreur || "Impossible");
    else if(r.assistant) CK.toast(r.glisse ? "Un assistant travaille : Claude lira ton message à sa prochaine étape, sans rien couper"
      : "Un assistant travaille : ton message part dès qu'il a fini, sans rien couper");  // 16/12 : plus d'arrêt en plein travail
    else if(r.texte !== undefined){  // retiré : le texte revient dans la zone de saisie
      const t = document.getElementById("cl-texte");
      BROUILLON = (BROUILLON.trim() ? BROUILLON.trimEnd() + "\n\n" : "") + r.texte;
      if(t){ t.value = BROUILLON; t.dispatchEvent(new Event("input")); }
    }
    await lireConv(); rafraichirFil(); if(b.dataset.clFile === "maintenant") auBas();
  });
  const s = document.querySelector("[data-cl-arreter]");
  if(s) s.onclick = async () => { s.disabled = true; await CK.poster("claude/arreter", {id: COURANTE}); await lireConv(); rafraichirFil(); };
  document.querySelectorAll("[data-cl-conv]").forEach(b => b.onclick = async () => {
    if(SELECTION){ const k = b.dataset.clConv; CHOISIES.has(k) ? CHOISIES.delete(k) : CHOISIES.add(k); return majListe(); }
    location.hash = "#claude:" + b.dataset.clConv; });  // une étape dans l'historique : « retour » revient à la liste
  document.querySelectorAll("[data-cl-filtre]").forEach(b => b.onclick = () => { FILTRE = b.dataset.clFiltre; majListe(); });
  document.querySelectorAll("[data-cl-cherche]").forEach(t => t.oninput = () => {  // seuls les résultats changent : le clavier reste ouvert
    RECHERCHE = t.value; document.querySelectorAll("[data-cl-cherche]").forEach(x => { if(x !== t) x.value = t.value; });
    document.querySelectorAll("[data-cl-effacer]").forEach(x => x.hidden = !RECHERCHE);
    document.querySelectorAll(".cl-res").forEach(z => majDouce(z, resultats())); brancherFil(); chercherTexte();
  });
  // 03/11 : une croix dans le champ efface la recherche d'un toucher ; le clavier reste ouvert
  document.querySelectorAll("[data-cl-effacer]").forEach(b => {
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => { const t = b.parentElement.querySelector("[data-cl-cherche]"); if(!t) return;
      t.value = ""; t.dispatchEvent(new Event("input")); t.focus({preventScroll: true}); };
  });
  document.querySelectorAll("[data-cl-nouvelle]").forEach(b => b.onclick = () => {
    if(TEL() && !/[?&]fenetre=/.test(location.search)) return ouvrirNouvelle();  // dans une des « Plusieurs fenêtres » : la page vide, jamais une fenêtre par-dessus
     // 11/12 : téléphone → la fenêtre « Nouvelle conversation » (comme le + rond)
    ouvrir("");
    if(TEL()){ NOUVELLE = true; if(!history.state?.clNouv) history.pushState({clNouv: 1}, "", "#claude"); }  // téléphone : l'écran « nouvelle conversation », retour = la liste
    else history.replaceState(null, "", "#claude");
    CK.rendre(); scrollTo(0, 0);
    if(ORDI()) try{ document.getElementById("cl-texte")?.focus({preventScroll: true}); }catch(x){} });
  document.querySelectorAll("[data-cl-menu]").forEach(b => b.onclick = () => feuilleConv(b.dataset.clMenu));
  brancherGlisse(); brancherCtx();
  document.querySelectorAll("[data-cl-anciens]").forEach(b => b.onclick = () => {  // on garde la même vue : le fil s'allonge vers le haut
    const h0 = document.documentElement.scrollHeight, y0 = scrollY; SUIT = false; TOURS_VUS += 12;
    const fil = document.getElementById("cl-fil"); if(fil) majDouce(fil, rendreEvts());
    scrollTo(0, y0 + document.documentElement.scrollHeight - h0); brancherFil(); });
  document.querySelectorAll("[data-cl-plier]").forEach(b => b.onclick = () => { const k = b.dataset.clPlier; plier(k, !estFerme(k)); majListe(); });
  document.querySelectorAll("[data-cl-sel]").forEach(b => b.onclick = () => { SELECTION = true; CHOISIES.clear(); majListe(); CK.toast("Touche les conversations à choisir"); });
  // la loupe ouvre le champ tout de suite (focus dans le même toucher : le clavier de l'iPhone s'ouvre) ; retouchée, elle le referme
  document.querySelectorAll("[data-cl-loupe]").forEach(b => b.onclick = () => {
    const z = b.closest(".cl-liste"), champ = z?.querySelector(".cl-cherche"), t = champ?.querySelector("[data-cl-cherche]"); if(!champ) return;
    if(chercheOuverte()){ CHERCHE = false; if(RECHERCHE){ RECHERCHE = ""; t.value = ""; } majListe(); return; }
    CHERCHE = true; champ.removeAttribute("data-ferme"); b.setAttribute("aria-expanded", "true");
    try{ t.focus({preventScroll: true}); }catch(e){ t.focus(); }
  });
  // champ vide quitté : il se replie (téléphone) ; la liste ne bouge que s'il était ouvert
  document.querySelectorAll("[data-cl-cherche]").forEach(t => t.onblur = () => setTimeout(() => {
    if(!CHERCHE || RECHERCHE.trim() || document.activeElement?.matches?.("[data-cl-cherche]")) return;
    CHERCHE = false; document.querySelectorAll(".cl-cherche").forEach(c => c.setAttribute("data-ferme", ""));
    document.querySelectorAll("[data-cl-loupe]").forEach(x => x.setAttribute("aria-expanded", "false"));
  }, 250));
  document.querySelectorAll("[data-cl-liste-menu]").forEach(b => b.onclick = feuilleListe);
  document.querySelectorAll("[data-cl-sel-fin]").forEach(b => b.onclick = () => { SELECTION = false; CHOISIES.clear(); majListe(); });
  document.querySelectorAll("[data-cl-sel-tout]").forEach(b => b.onclick = () => { if(CHOISIES.size === CONVS.length) CHOISIES.clear(); else CONVS.forEach(c => CHOISIES.add(c.id)); majListe(); });
  document.querySelectorAll("[data-cl-sel-suppr]").forEach(b => b.onclick = () => confirmerSuppression([...CHOISIES]));
}
/* glisser une conversation de la liste (téléphone, 29/10, demandé) : comme Mail ou Messages sur iPhone
   vers la gauche = Supprimer (avec « Annuler » 5 s), vers la droite = Épingler / Ne plus épingler */
async function epinglerConv(id){
  const c = (CONVS || []).find(x => x.id === id); if(!c) return;
  const oui = !c.epingle; c.epingle = oui ? Date.now() / 1000 : undefined; majListe(); CK.toast(oui ? "Épinglée en haut ✓" : "N'est plus épinglée");
  const r = await CK.poster("claude/epingler", {id, oui});
  if(!r.ok){ c.epingle = oui ? undefined : Date.now() / 1000; majListe(); CK.toast((r.erreur || "Pas possible") + " : rien n'a changé"); }
}
const GLISSE_BRANCHEE = new WeakSet();
function brancherGlisse(){
  if(SELECTION || !("ontouchstart" in window || matchMedia("(pointer: coarse)").matches)) return;
  const SEUIL_G = 88;
  document.querySelectorAll(".cl-liste .cl-ligne").forEach(l => {
    if(GLISSE_BRANCHEE.has(l)) return; GLISSE_BRANCHEE.add(l);  // pas un attribut : la mise à jour douce de la liste l'effacerait (gestes en double)
    const b = l.querySelector("[data-cl-conv]"); if(!b) return;
    let x0 = 0, y0 = 0, dx = 0, mode = null, fond = null;
    l.addEventListener("touchstart", e => { if(e.touches.length !== 1) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; mode = null; }, {passive: true});
    l.addEventListener("touchmove", e => {
      const x = e.touches[0].clientX - x0, y = e.touches[0].clientY - y0;
      if(!mode){ if(Math.abs(x) > 12 && Math.abs(x) > Math.abs(y) * 1.4) mode = "glisse"; else if(Math.abs(y) > 10) mode = "defile"; }
      if(mode !== "glisse") return;
      dx = Math.max(-150, Math.min(150, x));
      const c = (CONVS || []).find(z => z.id === b.dataset.clConv);
      if(!fond){ fond = document.createElement("div"); l.prepend(fond); l.classList.add("cl-glisse"); }
      fond.className = "cl-glisse-fond " + (dx > 0 ? "d" : "g") + (Math.abs(dx) >= SEUIL_G ? " pret" : "");
      fond.textContent = dx > 0 ? (c?.epingle ? "Ne plus épingler" : "Épingler") : "Supprimer";
      l.style.setProperty("--dx", dx + "px");
    }, {passive: true});
    l.addEventListener("touchend", () => {
      if(mode === "glisse"){
        const id = b.dataset.clConv;
        l.addEventListener("click", e => { e.stopPropagation(); e.preventDefault(); }, {capture: true, once: true});
        setTimeout(() => { l.style.removeProperty("--dx"); l.classList.remove("cl-glisse"); fond?.remove(); fond = null; }, 30);
        if(dx <= -SEUIL_G) supprimer([id]);
        else if(dx >= SEUIL_G) epinglerConv(id);
      }
      mode = null;
    });
  });
}
/* retour par le geste (29/10) : dans l'app iPhone installée, il n'y a pas le glissement depuis le bord gauche de Safari ;
   dans une conversation, glisser depuis le bord gauche vers la droite ramène à la liste (comme ‹), la page suit le doigt */
{
  let x0 = null, y0 = 0, dx = 0, actif = false;
  const prin = () => document.querySelector('.cl[data-mode="conv"] .cl-fil');  // le fil seul : l'en-tête et la saisie (fixés) ne bougent pas
  const installe = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  addEventListener("touchstart", e => { x0 = null; if(e.touches.length !== 1 || !installe() || !prin() || !CK.$("#voile").hidden) return;
    if(e.touches[0].clientX <= 28){ x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; actif = false; } }, {passive: true});
  addEventListener("touchmove", e => { if(x0 === null) return; const x = e.touches[0].clientX - x0, y = e.touches[0].clientY - y0;
    if(!actif){ if(x > 14 && x > Math.abs(y) * 1.5) actif = true; else if(Math.abs(y) > 12){ x0 = null; return; } }
    if(actif){ dx = Math.max(0, x); const z = prin(); if(z){ z.style.transition = "none"; z.style.transform = `translateX(${dx * .6}px)`; z.style.opacity = String(1 - Math.min(.35, dx / 900)); } } }, {passive: true});
  addEventListener("touchend", () => { if(x0 === null) return; x0 = null; const z = prin();
    if(z){ z.style.transition = "transform .18s, opacity .18s"; z.style.transform = ""; z.style.opacity = ""; }
    if(actif && dx > 90) document.querySelector("[data-cl-retour]")?.click(); actif = false; });
}
function majListe(){ document.querySelectorAll(".cl-liste").forEach(z => z.innerHTML = blocListe()); brancherFil(); }
// 04/11 : le menu ⋯ de la liste (« Sélectionner » y est rangé pour gagner une ligne sur téléphone)
function feuilleListe(){
  const PLIABLES = CLES_PLIABLES.slice(), tout = PLIABLES.length > 0 && PLIABLES.every(estFerme);
  CK.ouvrirFeuille(`<h3>Conversations</h3><div class="cl-choix">
      <button data-cl-lm="choisir"><span><b>${ic2("coche", 16)} Sélectionner plusieurs</b><small>Pour en supprimer plusieurs d'un coup</small></span></button>
      <button data-cl-lm="plier"><span><b>${ic2("bas", 16)} ${tout ? "Déplier toutes les catégories" : "Replier toutes les catégories"}</b><small>${tout ? "Chaque catégorie montre toutes ses conversations" : "Un toucher sur une flèche rouvre la catégorie"}</small></span></button>
    </div>`, "cl:liste");
  const F = document.querySelector("[data-cl-lm]").closest(".cl-choix");
  F.querySelector('[data-cl-lm="choisir"]').onclick = () => { CK.fermerFeuille(); SELECTION = true; CHOISIES.clear(); majListe(); CK.toast("Touche les conversations à choisir"); };
  F.querySelector('[data-cl-lm="plier"]').onclick = () => {
    PLIABLES.forEach(k => plier(k, !tout));
    CK.fermerFeuille(); majListe(); CK.toast(tout ? "Catégories dépliées" : "Catégories repliées");
  };
}

/* ---------- supprimer, renommer (comme le menu « ⋯ » des sessions de Claude Code) ---------- */
const recharger = () => { ecrireLocal("ck-claude-brouillon", brouillonAGarder()); location.reload(); };
CK.rechargerPage = recharger;  // la pastille « Nouvelle version » (index.html) garde aussi le brouillon de Claude
function feuilleConv(id, tete){
  const c = (CONVS || []).find(x => x.id === id) || (tete && META ? {...META, id} : null); if(!c) return;
  const neuve = c.statut === "neuf";  // pas encore créée sur le serveur : rien à renommer ni à supprimer
  CK.ouvrirFeuille(`<h3>${esc(c.titre || "Conversation")}</h3>
    <div class="cl-choix">
      ${neuve || tete ? "" : `<button data-cl-act="epingler"><span><b>${ic2("epingle", 16)} ${c.epingle ? "Ne plus épingler" : "Épingler en haut"}</b></span></button>`}
      ${neuve ? "" : `<button data-cl-act="renommer"><span><b>${ic2("crayon", 16)} Renommer</b></span></button>`}
      ${tete ? `<button data-cl-act="recharger"><span><b>${ic2("recharger", 16)} Recharger le Cockpit</b><small>Pour avoir la dernière version (ton brouillon est gardé)</small></span></button>` : ""}
      ${tete ? "" : `<button data-cl-act="choisir"><span><b>${ic2("coche", 16)} Sélectionner plusieurs</b><small>Pour en supprimer plusieurs d'un coup</small></span></button>`}
      ${neuve ? "" : `<button class="danger" data-cl-act="supprimer"><span><b>${ic2("poubelle", 16)} Supprimer</b>${c.statut === "en_cours" ? "<small>Claude y travaille : il sera arrêté</small>" : ""}</span></button>`}
    </div>`, "cl:" + id);
  const F = document.querySelector("[data-cl-act]").closest(".cl-choix");
  const act = (k, f) => { const b = F.querySelector(`[data-cl-act="${k}"]`); if(b) b.onclick = f; };
  act("choisir", () => { CK.fermerFeuille(); SELECTION = true; CHOISIES.clear(); CHOISIES.add(id); majListe(); });
  act("supprimer", () => { CK.fermerFeuille(); supprimer([id]); });
  act("recharger", recharger);
  act("epingler", async () => {
    const oui = !c.epingle, r = await CK.poster("claude/epingler", {id, oui});
    if(!r.ok) return CK.toast(r.erreur || "Pas possible");
    c.epingle = oui ? Date.now() / 1000 : undefined; CK.fermerFeuille(); majListe(); CK.toast(oui ? "Épinglée en haut ✓" : "N'est plus épinglée");
  });
  act("renommer", () => {
    F.innerHTML = `<input class="cl-renom" id="cl-renom" maxlength="100" value="${esc(c.titre || "")}" autocomplete="off" aria-label="Nouveau titre">
      <button class="btn plein" id="cl-renom-ok">Enregistrer</button>`;
    const t = document.getElementById("cl-renom"); t.focus(); t.select();
    const ok = async () => {
      const v = t.value.trim(); if(!v) return;
      const r = await CK.poster("claude/renommer", {id, titre: v});
      if(!r.ok) return CK.toast(r.erreur || "Pas possible");
      c.titre = v; if(id === COURANTE && META) META.titre = v;
      CK.fermerFeuille(); CK.toast("Renommée ✓"); CK.rendre();
    };
    document.getElementById("cl-renom-ok").onclick = ok; t.onkeydown = e => { if(e.key === "Enter") ok(); };
  });
}
function confirmerSuppression(ids){
  if(!ids.length) return;
  if(ids.length === 1) return supprimer(ids);
  const titres = ids.map(i => (CONVS.find(c => c.id === i) || {}).titre || "Conversation");
  CK.ouvrirFeuille(`<h3>Supprimer ${ids.length} conversations ?</h3>
    <p class="petit" style="margin:0">${titres.slice(0, 4).map(esc).join(" · ")}${titres.length > 4 ? ` · et ${titres.length - 4} autres` : ""}</p>
    <p class="petit" style="margin:0">Elles vont à la corbeille du serveur : « Annuler » les remet juste après.</p>
    <button class="btn plein cl-rouge" id="cl-suppr-ok">${ic2("poubelle", 17)} Supprimer les ${ids.length}</button>`);
  document.getElementById("cl-suppr-ok").onclick = () => { CK.fermerFeuille(); supprimer(ids); };
}
async function supprimer(ids){
  const r = await CK.poster("claude/supprimer", {ids});
  if(!r.ok) return CK.toast(r.erreur || "Pas possible");
  const partis = r.ids || [];
  CONVS = CONVS.filter(c => !partis.includes(c.id));
  SELECTION = false; CHOISIES.clear();
  if(partis.includes(COURANTE)){ ouvrir(""); history.replaceState(null, "", "#claude"); }
  CK.rendre();
  const texte = partis.length > 1 ? `${partis.length} conversations supprimées` : "Conversation supprimée";
  if(CK.annulable) CK.annulable(texte, async () => { await CK.poster("claude/restaurer", {ids: partis}); await lireListe(); CK.rendre(); });
  else CK.toast(texte);
}

function brancher(){
  const att = CK.EN_ATTENTE;
  if(att.claude !== undefined){ if(att.claude !== COURANTE) ouvrir(att.claude); delete att.claude; }
  brancherFil(); brancherPuces(); brancherPartages(); majPartages(); brancherOubliees(); majOubliees();
  if(!NOUV_F) brancherSaisie(envoyer);
  const t = document.getElementById("cl-texte"), ajuster = () => { if(t){ t.style.height = "auto"; t.style.height = Math.min(220, t.scrollHeight) + "px"; } };
  brancherTete(t, ajuster);
  if(!CONVS || (COURANTE && !META)){
    if(!CHARGEMENT){ CHARGEMENT = true; (async () => {
      if(!CONVS) await lireListe();
      // 29/10 : le serveur n'a pas répondu (très occupé) : on ne montre pas une conversation vide (« Écris ton premier message »
      // faisait croire que tout était perdu) ; un message clair, et un nouvel essai tout seul toutes les 5 s
      if(COURANTE && !META && !(await lireConv()) && !META){
        const conv = COURANTE, c = (CONVS || []).find(x => x.id === conv);
        META = {titre: c?.titre || "Conversation", statut: "?", indispo: true, lien: c?.lien}; ERREUR = "";
        setTimeout(() => { if(COURANTE === conv && META?.indispo){ META = null; CK.rendre(); } }, 5000);
      }
      CHARGEMENT = false; CK.rendre(); if(COURANTE) basTotal(); })(); }
    return;
  }
  // 04/11 (ordinateur) : à l'ouverture d'une conversation, le curseur est déjà dans la zone de saisie ; pas sur téléphone (le
  // clavier s'ouvrirait et cacherait la moitié de la réponse), ni si une fenêtre est ouverte ou qu'un autre champ est actif
  if(ORDI() && COURANTE && META && !META.indispo && FOCUS_POUR !== COURANTE){
    FOCUS_POUR = COURANTE;
    const a = document.activeElement;
    if(CK.$("#voile").hidden && !(a && a !== t && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) try{ t.focus({preventScroll: true}); }catch(x){}
  }
  suivre();
}

// la zone de saisie (texte, trombone, micro, puces, envoyer) : celle de l'écran Claude, ou celle de la fenêtre « Nouvelle conversation »
// (une seule à la fois dans la page : mêmes id) ; envoi = envoyer (conversation ouverte) ou envoyerNouvelle (fenêtre)
function brancherSaisie(envoyerMsg){
  const envoi = x => { finirDoute("annule"); envoyerMsg(x); };  // il envoie sans choisir : le message part tel quel
  const t = document.getElementById("cl-texte"), f = document.getElementById("cl-form"); if(!t || !f) return;

  const ajuster = () => { t.style.height = "auto"; t.style.height = Math.min(220, t.scrollHeight) + "px"; };
  t.oninput = () => { BROUILLON = t.value; ajuster(); };
  t.onkeydown = e => {
    if(e.key === "Enter" && !e.isComposing && (e.metaKey || e.ctrlKey || (!e.shiftKey && ORDI()))){ e.preventDefault(); envoi(t.value); }
    // 04/11 (ordinateur) : Échap dans la saisie vide = on la quitte (comme les champs de l'appli Claude) ; avec un brouillon, rien
    // ne se passe (pas de brouillon perdu ni de conversation fermée par mégarde)
    else if(e.key === "Escape" && !e.isComposing && !t.value.trim() && !PIECES.length){ e.preventDefault(); t.blur(); }
  };
  f.onsubmit = e => { e.preventDefault(); if(DICTEE.etat === "ecoute"){ envoiApresDictee(); return arreterEcoute("fleche"); } if(DICTEE.etat === "transcrit") return;
    if(document.activeElement?.classList.contains("cl-dt-mot")) return choisirDoute(document.activeElement.value);  // « OK » du clavier iPhone
    envoi(t.value); };
  f.onclick = e => { if(e.target === f || e.target.closest(".cl-pieces:empty")) t.focus(); };  // toucher le bord de la zone de saisie l'active aussi
  document.getElementById("cl-fichier").onchange = e => { ajouterPieces(e.target.files); e.target.value = ""; try{ t.focus({preventScroll: true}); }catch(x){} };
  // toucher le trombone ne doit pas fermer le clavier (29/10) : on garde le focus dans la zone de saisie, et on ouvre le choix
  // de fichier à la main ; même chose pour les puces (mode, modèle, compte) et le bouton envoyer
  const joindre = document.querySelector(".cl-joindre");
  if(joindre){
    ["pointerdown", "mousedown"].forEach(k => joindre.addEventListener(k, e => { if(document.activeElement === t) e.preventDefault(); }));
    joindre.addEventListener("click", e => { if(e.target.id === "cl-fichier") return; e.preventDefault(); document.getElementById("cl-fichier").click(); });
  }
  const micro = document.getElementById("cl-micro");
  if(micro){
    ["pointerdown", "mousedown"].forEach(k => micro.addEventListener(k, e => { if(document.activeElement === t || !micro.closest(".cl-composer")?.matches(":focus-within")) e.preventDefault(); }));
    micro.onclick = basculerMicro;
    const annuler = document.getElementById("cl-annuler");
    ["pointerdown", "mousedown"].forEach(k => annuler.addEventListener(k, e => { if(document.activeElement === t) e.preventDefault(); }));
    annuler.onclick = annulerDictee;
  }
  // (les puces ouvrent une fenêtre de choix : là, le clavier doit se fermer ; seul « envoyer » garde aussi le clavier)
  document.querySelectorAll(".cl-envoyer").forEach(b => ["pointerdown", "mousedown"].forEach(k => b.addEventListener(k, e => { if(document.activeElement === t || !b.closest(".cl-composer")?.matches(":focus-within")) e.preventDefault(); })));  // 02/12 : zone réduite d'une fenêtre, le clic n'ouvre pas la zone avant d'envoyer
  // 17/11 :
  // un collage de plus de 3 000 caractères ou 50 lignes part en fichier « texte-colle-HHMM.md » au lieu de remplir la saisie
  t.onpaste = e => {
    const l = [...(e.clipboardData?.files || [])]; if(l.length){ e.preventDefault(); ajouterPieces(l); return; }
    const txt = e.clipboardData?.getData("text/plain") || "";
    if(txt.length > 3000 || txt.split("\n").length > 50){
      e.preventDefault();
      const d = new Date(), hm = String(d.getHours()).padStart(2, "0") + String(d.getMinutes()).padStart(2, "0");
      const n = PIECES.filter(p => /^texte-colle-/.test(p.nom || "")).length, nom = `texte-colle-${hm}${n ? "-" + (n + 1) : ""}.md`;
      ajouterPieces([new File([txt], nom, {type: "text/markdown"})]);
      CK.toast(`Texte long joint en fichier (${txt.split("\n").length} lignes)`);
    }
  };
  f.ondragover = e => { e.preventDefault(); f.classList.add("depose"); };
  f.ondragleave = () => f.classList.remove("depose");
  f.ondrop = e => { e.preventDefault(); f.classList.remove("depose"); ajouterPieces(e.dataTransfer.files); };
  majApercus();
  ajuster(); CK.socle();
  if(DOUTE) majDoute();
}
function brancherTete(t, ajuster){
  // ‹ : revient à l'écran d'où on venait (liste, fiche d'un projet, Journée…) ; sinon à la liste des conversations
  // ‹ : toujours la liste des conversations Claude (l'étape « liste » est mise juste avant chaque conversation dans l'historique)
  const plie = document.querySelector("[data-cl-plie-liste]");
  if(plie) plie.onclick = e => { e.stopPropagation(); const c = !listeCachee(); ecrireLocal("ck-claude-liste", c ? "cachee" : "");
    document.documentElement.classList.toggle("cl-sans-liste", c); const t = (c ? "Afficher" : "Masquer") + " la liste des conversations";
    plie.title = t; plie.setAttribute("aria-label", t); plie.setAttribute("aria-pressed", String(c)); };
  document.querySelector("[data-cl-retour]").onclick = () => { if(history.state?.cl || history.state?.clNouv) return history.back(); ouvrir(""); history.replaceState(null, "", "#claude"); CK.rendre(); scrollTo(0, 0); };
  const tete = document.querySelector('.cl[data-mode="conv"] .cl-tete');
  if(tete) tete.onclick = e => { if(!e.target.closest("[data-cl-retour],[data-cl-recharger],[data-cl-menu-tete]")) (DEF() || window).scrollTo({top: 0, behavior: "smooth"}); };
  // recharge toute la page : récupère la dernière version du Cockpit (le brouillon est gardé)
  const rech = document.querySelector("[data-cl-recharger]"); if(rech) rech.onclick = recharger;
  const mt = document.querySelector("[data-cl-menu-tete]"); if(mt) mt.onclick = () => feuilleConv(COURANTE, true);
  document.querySelectorAll("[data-cl-idee]").forEach(b => b.onclick = () => { if(!t) return; BROUILLON = b.textContent.replace(/…$/, " "); t.value = BROUILLON; t.focus(); ajuster(); });
}

/* ---------- style de la section ---------- */
{
  const st = document.createElement("style");
  st.textContent = `
.cl{display:flex;gap:22px;align-items:flex-start}
.cl-cote{flex:0 0 290px;border-radius:26px;padding:14px;display:flex;flex-direction:column;gap:6px;position:sticky;top:20px;max-height:calc(100vh - 40px);overflow:auto}
.cl-cote .cl-liste{display:flex;flex-direction:column;gap:4px}
.cl-cote-tete{display:flex;align-items:baseline;gap:8px;padding:4px 6px 8px}.cl-cote-tete h2{margin:0;font-size:22px;font-weight:500}
.cl-principal{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:14px;max-width:820px;margin:0 auto}
.cl-tete{display:flex;align-items:center;gap:12px}
.cl-tete-txt{min-width:0;flex:1}
.cl[data-mode="conv"] .cl-tete-txt{text-align:center;display:flex;flex-direction:column;align-items:center}
.cl[data-mode="conv"] .cl-tete h1{-webkit-line-clamp:1;font-size:18px!important;font-weight:600;max-width:100%}
.cl[data-mode="conv"] .cl-vers-ch{border:0;background:none;padding:2px 4px;margin-top:0;font-size:13px;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;display:inline-block}
.cl[data-mode="conv"] .cl-vers-ch svg{vertical-align:-2px;margin-right:5px}
.cl[data-mode="conv"] button.cl-vers-ch{text-decoration:underline;text-decoration-color:var(--trait);text-underline-offset:3px}
.cl-effort{font-style:normal;color:var(--gris);margin-left:5px}
.cl-f-tete{display:flex;align-items:center;gap:10px}.cl-f-tete h3{margin:0}
.cl-f-retour{flex:none;width:42px;height:42px;border-radius:50%;border:1px solid var(--trait);background:var(--blanc);color:var(--encre);display:grid;place-items:center}
.cl-groupe-f{background:var(--blanc);border-radius:20px;padding:4px;gap:0!important}
.cl-groupe-f button[aria-pressed="true"]{background:none!important;box-shadow:none!important}
.cl-groupe-f button[aria-pressed="true"] i{color:var(--t-bleu)}
.cl-groupe-f button+button{border-top:1px solid var(--trait);border-radius:0}
.cl-groupe-f .cl-val{flex:none;color:var(--gris);font-size:16px}.cl-groupe-f .chev{font-style:normal;color:var(--gris);font-size:22px}
.cl-choix em.cl-alerte{background:var(--ambre-pale);border-color:var(--bord-ambre);color:var(--t-ambre)}
html.panneau .cl-cote,html.panneau .cl-retour,html.panneau .cl-recharger,html.panneau .cl-vers-ch{display:none!important}
html.panneau .cl[data-mode="conv"] .cl-socle{padding-bottom:calc(10px + env(safe-area-inset-bottom))!important}
html.panneau body:has(.cl[data-mode="conv"]) .wrap{padding-bottom:calc(var(--cl-socle,150px) + 10px)!important}
/* 29/11 (« Plusieurs fenêtres » : « la zone de texte n'est pas fixe ») : dans une fenêtre, même large, la zone de texte reste
   collée en bas comme sur téléphone (avant : collante seulement dans la page, elle partait en défilant et un long message la
   faisait dépasser du bas) ; un long texte défile dans la zone au lieu de l'agrandir sans fin */
html.fenetre .cl[data-mode="conv"] .cl-socle,html.fenetre .cl[data-nouv] .cl-socle{position:fixed!important;left:0;right:0;bottom:0;z-index:6;padding:0 12px 10px!important;background:linear-gradient(to bottom,transparent 0,var(--fond) 28px)}
html.panneau.fenetre body:has(.cl[data-mode="conv"]) .wrap,html.panneau.fenetre body:has(.cl[data-nouv]) .wrap{padding-bottom:calc(var(--cl-socle,150px) + 14px)!important}  /* plus précis que la règle « panneau » d'ordi (padding-bottom:0) écrite juste après */
html.fenetre .cl-composer textarea{max-height:min(220px,32vh);overflow-y:auto}
/* 29/11 (proposition « zone réduite » acceptée) : dans une fenêtre, la zone de texte tient sur une ligne tant qu'on n'écrit pas
   dedans ; ses boutons (pièce jointe, mode, modèle, compte, micro, envoyer) reviennent dès qu'on clique dedans ou pendant une dictée */
html.fenetre .cl-composer[data-dictee="repos"]:not(:focus-within) .cl-barre>:not(.cl-envoyer):not(.cl-micro):not(.cl-anneau):not(.cl-bulle-ctx){display:none}
/* 02/12 : micro et envoyer restent, à droite de la ligne */
html.fenetre .cl-composer[data-dictee="repos"]:not(:focus-within) .cl-barre{position:absolute;right:8px;top:50%;transform:translateY(-50%)}
html.fenetre .cl-composer[data-dictee="repos"]:not(:focus-within) .cl-envoyer,html.fenetre .cl-composer[data-dictee="repos"]:not(:focus-within) .cl-micro{width:34px;min-width:34px;height:34px}
html.fenetre .cl-composer[data-dictee="repos"]:not(:focus-within) textarea{padding-right:86px}html.fenetre .cl-composer[data-dictee="repos"]:not(:focus-within):has(.cl-anneau:not([hidden])) textarea{padding-right:128px}
html.fenetre .cl-composer[data-dictee="repos"]:not(:focus-within){cursor:text}
@media(min-width:900px){html.panneau body:has(.cl[data-mode="conv"]) .wrap{padding-bottom:0!important}}
@media(max-width:419px){html.panneau .cl-puce .cl-effort:not(.cl-rot-mot){display:none}}  /* cadre étroit (360-390 px) : le nom du compte n'est plus mangé par le micro */  /* 07/11 : grand cadre (cadre étroit sur ordi) : la saisie (sticky) touche le bas */
html.panneau .cl-tete h1{font-size:18px!important}
.cl-vers-ch{display:inline-flex;align-items:center;gap:6px;margin-top:4px;border:1px solid var(--trait);background:var(--blanc);color:var(--gris);border-radius:999px;padding:4px 11px;font:inherit;font-size:12px}
/* 02/11 : le bouton recharger de l'en-tête fait doublon avec le message « Nouvelle version » ; il reste dans le menu du titre */
.cl-recharger{display:none!important}
.cl-recharger-ancien{margin-left:auto;flex:none;width:40px;height:40px;border-radius:50%;border:1px solid var(--trait);background:var(--blanc);display:grid;place-items:center;color:var(--encre)}
.cl-tete h1{font-size:24px!important;font-weight:500;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.cl[data-mode="liste"] .cl-tete h1{font-size:34px!important}
.cl[data-mode="conv"] .cl-tete{position:sticky;top:0;z-index:6;background:color-mix(in srgb,var(--fond) 70%,transparent);-webkit-backdrop-filter:blur(20px) saturate(170%);backdrop-filter:blur(20px) saturate(170%);margin:0 -8px;padding:max(8px,env(safe-area-inset-top)) 8px 8px;cursor:pointer}
.cl-sous{margin:4px 0 0;font-size:15px;color:var(--gris)}
.cl-retour{display:none;flex:none;width:42px;height:42px;border-radius:50%;border:1px solid var(--trait);background:var(--blanc);place-items:center}
.cl-nouvelle{display:flex;align-items:center;gap:8px;border:0;background:var(--noir);color:#fff;border-radius:999px;padding:11px 16px;font:inherit;font-size:15px;margin-bottom:6px}
.cl-nouvelle svg{stroke:var(--citron)}
.cl-cherche{display:flex;align-items:center;gap:8px;border:1px solid var(--trait);background:var(--blanc);border-radius:999px;padding:0 14px;min-height:40px;color:var(--gris);margin-bottom:6px}
.cl-cherche input{flex:1;min-width:0;border:0;background:none;font:inherit;font-size:16px;color:var(--encre);outline:none;padding:8px 0}
.cl-cherche input::-webkit-search-cancel-button{display:none;-webkit-appearance:none}
.cl-effacer{flex:none;width:40px;height:40px;margin-right:-12px;border:0;background:none;border-radius:50%;display:grid;place-items:center;color:var(--gris);padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
.cl-effacer:hover{color:var(--encre);background:color-mix(in srgb,var(--encre) 6%,transparent)}.cl-effacer[hidden]{display:none}
.cl-lourd{display:inline-flex;align-items:center;gap:4px;margin-right:6px;vertical-align:1px;padding:1px 7px 1px 6px;border-radius:999px;font-size:11px;font-weight:500;white-space:nowrap;background:var(--ambre-pale);color:var(--t-ambre)}
@media(max-width:899px){.cl-lourd-cpu{display:none}.cl-lourd{padding:0 6px 0 5px;gap:3px;margin-right:5px}}  /* téléphone : l'icône et la mémoire seulement */
html.sombre .cl-lourd{background:color-mix(in srgb,var(--t-orange) 22%,transparent);color:var(--t-orange)}
.cl-conv .txt small.cl-mot-trouve{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cl-txt-cours{margin:6px 4px}
.cl-filtres{display:flex;flex-wrap:wrap;gap:8px 6px;margin-bottom:4px}
.cl-filtres button{min-height:36px;border:1px solid var(--trait);background:var(--blanc);color:var(--encre);border-radius:999px;padding:0 13px;font:inherit;font-size:13px;position:relative}
.cl-filtres button::after{content:"";position:absolute;inset:-4px 0}  /* zone de toucher de 44 px (P7) */
.cl-filtres button[aria-pressed="true"]{background:var(--encre);color:var(--fond);border-color:var(--encre)}
.cl-filtres em{font-style:normal;opacity:.6;margin-left:2px}
.cl-conv .pt.orange{background:#D97706}.cl-conv .pt.bleu{background:#2E6FD1}
.cl-mot{font-weight:500}.cl-mot.orange{color:var(--t-ambre)}.cl-mot.vert{color:var(--t-vert)}.cl-mot.bleu{color:var(--t-bleu)}.cl-mot.rouge{color:var(--t-rouge)}
.cl-pt-roue{width:12px!important;height:12px!important;border-width:2px!important;border-top-color:var(--t-vert)!important}
.cl-prec{font-weight:400;color:var(--gris)}
.cl-epingle{display:inline-flex;vertical-align:-1px;margin-right:4px;color:var(--gris)}
.cl-haut{display:flex;gap:8px;align-items:center;margin-bottom:6px}.cl-haut .cl-nouvelle{flex:1;margin:0;min-width:0}
.cl-sel-b{flex:none;min-height:42px;min-width:42px;border:1px solid var(--trait);background:var(--blanc);color:var(--encre);border-radius:999px;padding:0 14px;font:inherit;font-size:14px;display:grid;place-items:center}
.cl-sel-b.danger{color:var(--t-rouge)}.cl-sel-b .ic{display:none}.cl-nouvelle{white-space:nowrap}
.cl-cote .cl-sel-b{padding:0 10px}.cl-cote .cl-sel-b .ic{display:block}.cl-cote .cl-sel-b .ic+*,.cl-cote .cl-sel-b .tx{display:none}.cl-cote .cl-selbarre{gap:4px}.cl-sel-b:disabled{opacity:.4}
.cl-selbarre{display:flex;align-items:center;gap:8px;margin-bottom:6px;position:sticky;top:6px;z-index:5;background:var(--fond);border-radius:999px;padding:4px}
.cl-selbarre span{flex:1;min-width:0}.cl-sel-b.danger:has(.cl-sel-n){display:inline-flex;flex-direction:row;align-items:center;gap:4px;width:auto;padding:0 14px}.cl-sel-n{font-weight:600}.cl-moi .cl-interrompre{display:inline-flex;align-items:center;gap:6px;margin-top:8px;min-height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--trait);background:var(--blanc);color:var(--encre);font:inherit;font-size:13px;font-weight:500}.cl-moi .cl-interrompre:disabled{opacity:.6}.cl-sel-aide{margin:0 8px 8px;font-size:13px;color:var(--gris)}
.cl-ligne{display:flex;align-items:center;gap:2px}.cl-ligne .cl-conv{flex:1;min-width:0}
/* une conversation ne bouge que de haut en bas (29/10, demandé) : les actions d'un sous-agent, décalées de 22 px,
   dépassaient de 6 px et laissaient glisser toute la page sur le côté ; plus rien ne peut dépasser, le code passe à la ligne */

html:has(.cl[data-mode="conv"]),html:has(.cl[data-mode="conv"]) body{overflow-x:hidden;overscroll-behavior-x:none}
.cl[data-mode="conv"] .cl-principal{overflow-x:clip;max-width:100%}
.cl[data-mode="conv"] .cl-fil{touch-action:pan-y;min-width:0}
.cl[data-mode="conv"] .cl-fil > *{max-width:100%;min-width:0}.cl[data-mode="conv"] .cl-fil > .cl-outil.agent{max-width:calc(100% - 22px)}
@media(max-width:899px){.cl-lui pre,.cl-extrait{white-space:pre-wrap;overflow-wrap:anywhere;overflow-x:hidden}.cl-lui table{display:block;max-width:100%;overflow-x:hidden}}
.cl-tourne.cl-place{border-top-color:var(--t-ambre);animation-duration:2.4s}
.cl-indispo{display:flex;align-items:center;gap:12px;margin:30px auto;max-width:420px;border:1px solid var(--trait);background:var(--blanc);border-radius:18px;padding:14px 16px}
.cl-indispo span{display:flex;flex-direction:column;gap:2px}.cl-indispo b{font-weight:500}.cl-indispo small{font-size:13px;color:var(--gris)}
/* contexte (29/10) */
.cl-sous-l{display:inline-flex;align-items:center;gap:8px;max-width:100%;min-width:0}
.cl-anneau{position:relative;flex:none;width:36px;height:36px;padding:0;border:0;background:none;display:grid;place-items:center;font:inherit;font-size:12px;font-weight:600;color:var(--encre);cursor:pointer}
.cl-anneau[hidden],.cl-barre:not([data-dictee="repos"]) .cl-anneau{display:none!important}
.cl-anneau::after{content:"";position:absolute;inset:-4px -3px}  /* zone de toucher de 42 x 44 px */
.cl-anneau svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}.cl-anneau .f{stroke:var(--trait)}.cl-anneau .p{stroke:currentColor}
.cl-anneau.orange{color:var(--t-ambre)}.cl-anneau.rouge{color:var(--t-rouge)}
/* téléphone : l'anneau prend la place du niveau d'effort (toujours lisible en touchant le modèle), le nom du compte reste entier */
@media(max-width:480px){.cl-barre:has(.cl-anneau:not([hidden])) .cl-effort{display:none}}
@media(max-width:419px){.cl-barre:has(.cl-anneau:not([hidden])) .cl-ic-rot{display:none}.cl-barre:has(.cl-anneau:not([hidden])) .cl-puce:not(.cl-puce-mode){padding:0 7px!important}}
@media(max-width:379px){.cl-barre:has(.cl-anneau:not([hidden])) .cl-puce:not(.cl-puce-mode){padding:0 5px!important}.cl-barre .cl-anneau{width:32px;height:32px}}
.cl-barre{position:relative}
.cl-bulle-ctx{position:absolute;bottom:calc(100% + 8px);z-index:8;display:flex;flex-direction:column;gap:2px;padding:10px 14px;border-radius:14px;background:var(--encre);color:var(--fond);white-space:nowrap;text-align:left}
.cl-bulle-ctx::after{content:"";position:absolute;top:100%;right:calc(var(--pointe) - 6px);border:6px solid transparent;border-top-color:var(--encre);border-bottom:0}
.cl-bulle-ctx b{font-size:14px;font-weight:600}.cl-bulle-ctx small{font-size:13px;opacity:.8}
.cl-bulle-ctx button{margin:6px -6px -2px;min-height:40px;padding:0 12px;border:0;border-radius:10px;background:color-mix(in srgb,var(--fond) 16%,transparent);color:inherit;font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.cl-bulle-ctx button:disabled{font-weight:400;opacity:.75;cursor:default}
.cl-anciens{align-self:center;display:inline-flex;align-items:center;gap:6px;min-height:40px;border:1px solid var(--trait);background:var(--blanc);color:var(--gris);border-radius:999px;padding:0 16px;font:inherit;font-size:13.5px}
.cl-anciens svg{transform:rotate(180deg)}
.cl-ligne{position:relative}.cl-ligne.cl-glisse{overflow:hidden;border-radius:12px}.cl-ligne.cl-glisse > :not(.cl-glisse-fond){transform:translateX(var(--dx,0))}
.cl-ligne > :not(.cl-glisse-fond){transition:transform .2s}.cl-ligne.cl-glisse > :not(.cl-glisse-fond){transition:none}
.cl-glisse-fond{position:absolute;inset:0;display:flex;align-items:center;padding:0 16px;font-size:14px;font-weight:500;border-radius:12px;background:var(--blanc2);color:var(--gris);pointer-events:none}
.cl-glisse-fond.g{justify-content:flex-end}.cl-glisse-fond.g.pret{background:#C2410C;color:#fff}.cl-glisse-fond.d.pret{background:var(--citron);color:var(--sur-citron)}
.cl-menu{flex:none;width:40px;height:40px;border:0;background:none;border-radius:50%;color:var(--gris);display:grid;place-items:center}
.cl-menu:hover{background:rgba(127,127,127,.12)}
/* 04/11 (ordinateur) : le « … » d'une conversation apparaît au survol de sa ligne (ou au clavier), toujours là pour celle ouverte */
/* posé par-dessus la fin de la ligne (il ne prend plus 40 px à tous les titres, qui se coupaient plus tôt) */
@media(hover:hover){.cl-cote .cl-menu{opacity:0;transition:opacity .12s;position:absolute;right:4px;top:50%;transform:translateY(-50%);width:36px;height:36px;background:var(--blanc);box-shadow:0 1px 4px rgba(0,0,0,.12)}
  .cl-cote .cl-ligne:hover .cl-menu,.cl-cote .cl-ligne:focus-within .cl-menu,.cl-cote .cl-ligne:has(.cl-conv.on) .cl-menu{opacity:1}
  .cl-cote .cl-menu:hover{background:var(--blanc2)}.cl-cote .cl-conv.on{padding-right:44px}}
.cl-conv:focus-visible,.cl-menu:focus-visible,.cl-copier-rep:focus-visible{outline:2px solid var(--t-bleu);outline-offset:-2px}
.cl-case{width:22px;height:22px;flex:none;border-radius:50%;border:1.6px solid var(--gris);display:grid;place-items:center;margin:0 -4px 0 -2px}
.cl-conv.choisie .cl-case{background:var(--citron);border-color:var(--citron);color:var(--sur-citron)}
.cl-conv.choisie{background:var(--blanc)}
.cl-choix .danger b,.cl-choix .danger svg{color:var(--t-rouge)}
.cl-choix b svg{vertical-align:-3px;margin-right:6px}
.cl-renom{width:100%;box-sizing:border-box;border:1px solid var(--trait);background:var(--blanc);color:var(--encre);border-radius:14px;padding:12px 14px;font:inherit;font-size:16px}
.btn.plein.cl-rouge,html .btn.plein.cl-rouge{background:#C2410C!important;border-color:#C2410C!important;color:#fff!important;justify-content:center}
.cl-conv{display:flex;align-items:center;gap:10px;text-align:left;border:0;background:none;border-radius:16px;padding:10px;font:inherit;color:inherit;width:100%}
.cl-conv:hover{background:rgba(0,0,0,.04)}
/* 02/11 : fond teinté de l'accent + barre à gauche */
.cl-conv.on{position:relative;background:color-mix(in srgb,var(--t-bleu) 16%,var(--blanc));box-shadow:inset 3px 0 0 var(--t-bleu),0 4px 14px rgba(0,0,0,.06)}
.cl-conv.on b{font-weight:600}
.cl-conv .pt{width:9px;height:9px;border-radius:50%;background:var(--neutre);flex:none}.cl-conv .pt.vert{background:#7FA61E}.cl-conv .pt.rouge{background:#C2410C}
.cl-conv .txt{min-width:0;display:flex;flex-direction:column}.cl-conv b{font-weight:500;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cl-conv small{font-size:12px;color:var(--gris)}
.cl-fil{display:flex;flex-direction:column;gap:12px;padding-bottom:6px}
.cl-moi{align-self:flex-end;max-width:85%;background:var(--noir);color:#fff;border-radius:22px;border-bottom-right-radius:6px;padding:11px 16px;font-size:15px;line-height:1.5;overflow-wrap:anywhere}
.cl-moi small{display:flex;gap:5px;align-items:center;justify-content:flex-end;opacity:.65;font-size:11px;margin-top:4px}
.cl-lui{font-size:16px;line-height:1.6;overflow-wrap:anywhere;padding:0 2px}
.cl-moi p,.cl-lui p{margin:0 0 10px}.cl-moi p:last-child,.cl-lui p:last-child{margin-bottom:0}
.cl-lui ul,.cl-lui ol{margin:4px 0 10px;padding-left:22px}.cl-lui li{margin:2px 0}
.cl-lui code,.cl-moi code{font-family:ui-monospace,Menlo,monospace;font-size:13px;background:rgba(0,0,0,.06);border-radius:6px;padding:1px 5px}
.cl-moi code{background:rgba(255,255,255,.16)}
.cl-partages:empty{display:none}
.cl-partage{display:flex;align-items:center;gap:10px;padding:8px 8px 8px 10px;margin-bottom:8px;border-radius:16px;background:var(--blanc2);border:1px solid var(--trait)}
.cl-partage .ims{display:flex;flex:none}.cl-partage i.doc{width:40px;height:40px;display:grid;place-items:center;flex:none;border-radius:10px;background:var(--blanc);color:var(--encre);border:1px solid var(--trait)}.cl-partage .ims>*+*{margin-left:-18px}.cl-partage .t b,.cl-partage .t small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cl-partage img{width:40px;height:40px;object-fit:cover;border-radius:10px;border:2px solid var(--blanc)}.cl-partage img+img{margin-left:-18px}
.cl-partage .t{flex:1;min-width:0;display:flex;flex-direction:column}.cl-partage b{font-weight:500;font-size:14px}.cl-partage small{font-size:12px;color:var(--gris)}
.cl-partage-oui{flex:none;min-height:40px;padding:0 16px;border:0;border-radius:999px;background:var(--citron);color:var(--sur-citron);font:inherit;font-size:14px;font-weight:500}
.cl-partage-non{flex:none;width:40px;height:40px;display:grid;place-items:center;border:0;border-radius:50%;background:none;color:var(--gris)}
.cl-cpt-total{margin:0;display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.cl-cpt-total b{font-size:44px;font-weight:300;line-height:1}.cl-cpt-total span{color:var(--gris);font-size:15px}
.cl-cpt-cases{display:grid;grid-template-columns:repeat(auto-fit,minmax(52px,1fr));gap:8px}
.cl-cpt-case{display:flex;flex-direction:column;align-items:center;gap:4px;border:0;background:none;padding:4px 0;font:inherit;color:inherit;min-height:44px}
.cl-cpt-case .cuve{width:100%;height:56px;border-radius:12px;background:var(--blanc2);border:1px solid var(--trait);position:relative;overflow:hidden}
.cl-cpt-case .cuve i{position:absolute;left:0;right:0;bottom:0;background:var(--noir);transition:height .3s}
.cl-cpt-case.on .cuve{outline:2px solid var(--encre);outline-offset:2px}
.cl-cpt-case b{font-size:13px;font-weight:500}.cl-cpt-case small{font-size:11.5px;color:var(--gris)}
.cl-cpt-sec{margin:6px 0 0;font-size:13px;color:var(--gris)}
.cl-cpt-puces{display:flex;flex-wrap:wrap;gap:8px}
.cl-cpt-puces button{display:inline-flex;align-items:center;gap:6px;min-height:42px;padding:0 16px;border-radius:999px;border:1px solid var(--trait);background:var(--blanc);color:var(--encre);font:inherit;font-size:14px}
.cl-cpt-puces button[aria-pressed="true"]{background:var(--noir);color:var(--blanc);border-color:var(--noir)}
.cl-cpt-puces button:disabled{opacity:.4}
.cl-bloc{position:relative;margin:10px 0}.cl-bloc pre{padding-right:52px!important;margin:0}
.cl-copier{position:absolute;top:4px;right:4px;width:40px;height:40px;display:grid;place-items:center;border:0;border-radius:10px;background:rgba(255,255,255,.1);color:#EDEDED;cursor:pointer}
.cl-copier:hover{background:rgba(255,255,255,.18)}
.cl-code{cursor:pointer;position:relative;-webkit-tap-highlight-color:transparent}
.cl-code svg{display:inline-block;vertical-align:-2px;margin-left:3px;color:var(--gris)}
.cl-code::after{content:"";position:absolute;inset:-9px -3px}
.cl-code:hover code{background:rgba(0,0,0,.1)}.cl-code.copie code{background:var(--citron);color:var(--sur-citron)}
.cl-bloc.copie .cl-copier{background:var(--citron);color:var(--sur-citron)}
.cl-lui pre{background:var(--noir);color:#EDEDED;border-radius:14px;padding:12px 14px;overflow:auto;font-size:12.5px;white-space:pre-wrap;overflow-wrap:anywhere;overflow-x:hidden}.cl-lui pre code{background:none;padding:0}
.cl-sep{display:flex;align-items:center;gap:10px;font-size:12px;color:var(--gris2)}.cl-sep::before,.cl-sep::after{content:"";flex:1;height:1px;background:var(--trait)}
.cl-pied{font-size:12px;color:var(--gris2);padding:0 2px}
.cl-outil{align-self:flex-start;max-width:100%;display:flex;align-items:center;gap:8px;border:0;background:rgba(255,255,255,.65);border-radius:12px;padding:7px 12px;font:inherit;font-size:13px;color:inherit;text-align:left}
.cl-outil:hover{background:var(--blanc)}.cl-outil.agent{margin-left:22px;opacity:.85;max-width:calc(100% - 22px)}
.cl-outil .v{flex:none;font-weight:500}
.cl-outil code{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:ui-monospace,Menlo,monospace;font-size:12px;color:var(--gris)}
.cl-outil b{flex:none;font-weight:500;font-size:12px;display:inline-flex}.cl-ok{color:var(--t-vert)}.cl-ko{color:var(--t-orange)}
.cl-extrait{margin:-6px 0 0;align-self:stretch;background:var(--noir);color:#E8E8E4;border-radius:12px;padding:10px 12px;font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:260px;overflow:auto}
.cl-info{border-radius:16px;padding:10px 14px;font-size:14px;background:var(--ambre-pale);color:var(--t-ambre)}.cl-point{border:1px solid var(--trait);background:var(--blanc2);border-radius:14px;padding:10px 12px;margin:2px 0}
.cl-pt-h{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--encre);flex-wrap:wrap}
.cl-pt-h b{font-weight:600}
.cl-pt-h small{color:var(--gris);font-size:13px}
.cl-pt-h i{width:8px;height:8px;border-radius:50%;flex:none;background:var(--gris);opacity:.6}
.cl-point.vivant .cl-pt-h i{background:var(--t-vert);opacity:1;animation:cl-pt-souffle 1.6s ease-in-out infinite}
@keyframes cl-pt-souffle{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb,var(--t-vert) 35%,transparent)}50%{box-shadow:0 0 0 5px transparent}}
@media(prefers-reduced-motion:reduce){.cl-point.vivant .cl-pt-h i{animation:none;box-shadow:0 0 0 4px color-mix(in srgb,var(--t-vert) 20%,transparent)}}
.cl-point p{margin:4px 0 0 16px;font-size:13px;line-height:1.4;color:var(--gris);overflow-wrap:anywhere}
.cl-point p b{color:var(--encre);font-weight:600}
.cl-info.rouge{background:var(--rouge-pale);color:var(--t-rouge)}
.cl-musique{display:flex;flex-direction:column;gap:2px;background:var(--blanc);border-radius:22px;padding:14px 12px 12px 14px;box-shadow:0 1px 0 var(--trait)}
.cl-musique>b{display:flex;align-items:center;gap:8px;font-weight:500;font-size:16px;margin-bottom:6px}
.cl-musique>small{font-size:12px;color:var(--gris);display:block;margin-top:6px;line-height:1.5}.cl-musique>small svg{vertical-align:-2px}
.cl-son{display:flex;align-items:center;gap:4px;min-width:0;border-radius:14px}.cl-son.actif{background:var(--blanc2)}
.cl-son-jouer{flex:1;min-width:0;display:flex;align-items:center;gap:12px;border:0;background:none;padding:6px 4px;font:inherit;color:inherit;text-align:left;min-height:56px}
.cl-son-jouer .pochette{flex:none;position:relative;width:46px;height:46px;border-radius:10px;overflow:hidden;background:var(--blanc2);display:grid;place-items:center}
.cl-son-jouer .pochette img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.cl-son-jouer .pochette em{position:relative;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:var(--citron);color:var(--sur-citron);font-style:normal}
.cl-son-jouer .pochette .cl-tourne{width:14px;height:14px}
.cl-son-jouer>span{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.cl-son-jouer strong{font-weight:500;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cl-son-jouer small{font-size:12.5px;color:var(--gris);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cl-son-jouer .barre{display:block;height:3px;border-radius:2px;background:var(--trait);margin-top:4px;overflow:hidden}
.cl-son-jouer .barre i{display:block;height:100%;background:var(--encre);transition:width .25s linear}
.cl-son-yt{flex:none;width:44px;height:44px;display:grid;place-items:center;border-radius:12px;color:var(--gris)}
.cl-son-yt:hover,.cl-son-jouer:hover .pochette{filter:brightness(.97)}
.cl-carte{display:flex;flex-direction:column;gap:8px;background:var(--blanc);border:2px solid var(--encre);border-radius:22px;padding:14px 16px}
.cl-carte b{display:flex;align-items:center;gap:8px;font-weight:500;font-size:16px}
.cl-carte span{display:flex;gap:8px;align-items:baseline;font-size:13px;min-width:0}.cl-carte em{font-style:normal;font-weight:500;flex:none}
.cl-refus{display:flex;align-items:center;gap:8px;min-height:40px;border:0;background:none;padding:0;font:inherit;font-size:13px;color:inherit;text-align:left}
.cl-refus small{color:var(--gris)}.cl-refus .chev{font-style:normal;color:var(--gris2);transition:transform .15s}.cl-refus[aria-expanded="true"] .chev{transform:rotate(90deg)}
.cl-carte code{font-family:ui-monospace,Menlo,monospace;font-size:12px;color:var(--gris);overflow-wrap:anywhere}
.cl-carte small{font-size:12px;color:var(--gris)}
.cl-rapides{display:flex;flex-wrap:wrap;gap:8px}
.cl-rapides button{min-height:44px;min-width:64px;padding:0 18px;border-radius:999px;border:1px solid var(--trait);background:var(--blanc);color:var(--encre);font:inherit;font-size:15px;font-weight:500}
.cl-rapides button:first-child{background:var(--citron);border-color:var(--citron);color:var(--sur-citron)}.cl-rapides button.envoye{opacity:.5}
.cl-etape{display:flex;align-items:center;gap:10px;min-height:44px;border:0;background:none;padding:2px 0;font:inherit;font-size:14px;color:inherit;text-align:left}
.cl-etape span{flex:1;min-width:0;overflow-wrap:anywhere}.cl-etape small{flex:none}
.cl-etape .case{flex:none;width:22px;height:22px;border-radius:7px;border:1.5px solid var(--gris2);display:grid;place-items:center}
.cl-etape[aria-pressed="true"] .case{background:var(--noir);border-color:var(--noir);color:var(--blanc)}
.cl-etape:disabled{opacity:1;color:var(--gris)}.cl-etape:disabled .case{background:var(--trait);border-color:var(--trait);color:var(--gris)}
.cl-oui:disabled{opacity:.5}
.cl-oui{align-self:flex-start;border:0;background:var(--citron);color:var(--sur-citron);border-radius:999px;padding:12px 20px;font:inherit;font-size:15px;font-weight:500}
.cl-travaille{display:flex;align-items:center;gap:10px;font-size:14px;color:var(--gris)}
.cl-apercu{display:block;margin:8px 0 4px;width:fit-content;max-width:100%}
.cl-apercu img{display:block;max-width:min(100%,420px);max-height:360px;width:auto;height:auto;border-radius:14px;border:1px solid var(--trait);background:var(--blanc)}
.cl-travaille.avec-av{flex-direction:column;align-items:stretch;gap:8px}.cl-tr-l{display:flex;align-items:center;gap:10px;min-width:0}
.cl-tr-l > span{flex:1;min-width:0}.cl-tr-l > span{overflow:hidden;text-overflow:ellipsis}
.cl-travaille .cl-av{display:flex;flex-direction:column;align-items:stretch;gap:8px;width:100%;min-height:40px;margin:0;border:0;border-radius:0;background:none;color:var(--encre);padding:4px 0 2px 40px;font:inherit;text-align:left}
.cl-travaille .cl-av-rail{display:block}.cl-travaille .cl-av-ag-t{flex-direction:row}.cl-travaille .cl-av-ag{display:flex;flex-direction:column}
.cl-av-ag{display:flex;flex-direction:column;gap:4px}.cl-av-ag-t{display:flex;align-items:baseline;gap:8px;min-width:0;font-size:13px}
.cl-av-ag-t b{font-weight:500;flex:none;max-width:60%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cl-av-ag-t small{color:var(--gris);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cl-av-rail.mini{height:3px}.cl-av-rail.mini i{width:30%;position:absolute;left:-30%;animation:cl-av-defile 1.8s ease-in-out infinite}
.cl-av-ag.fini .cl-av-rail.mini i{animation:none;left:0;width:100%}.cl-av-ag.fini b{color:var(--gris)}
.cl-av-rail{display:block;height:5px;border-radius:3px;background:var(--trait);overflow:hidden;position:relative}
.cl-av-rail i{display:block;height:100%;border-radius:3px;background:var(--encre);transition:width .4s}
@keyframes cl-av-defile{to{left:100%}}
@media(prefers-reduced-motion:reduce){.cl-av-rail.mini i{animation:none;left:0;width:100%;opacity:.4}}
html.sombre .cl-av-rail i{background:var(--citron)}
.cl-av-liste{display:flex;flex-direction:column;gap:2px}
.cl-av-e{display:flex;align-items:flex-start;gap:10px;padding:8px 2px;border-bottom:1px solid var(--trait)}.cl-av-e:last-child{border-bottom:0}
.cl-av-e > svg,.cl-av-e > i{flex:none;margin-top:3px}.cl-av-e span{display:flex;flex-direction:column;min-width:0}.cl-av-e b{font-weight:500}.cl-av-e small{color:var(--gris);font-size:13px}
.cl-av-e.s-completed b{color:var(--gris)}
.cl-av-rond{width:14px;height:14px;border-radius:50%;border:2px solid var(--trait);display:inline-block}
.cl-travaille span{display:flex;flex-direction:column;min-width:0}.cl-tr-t{font-weight:600;color:var(--t-bleu);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cl-travaille small{font-size:12px;color:var(--gris2)}
.cl-file{display:flex;flex-direction:column;gap:8px}.cl-file>small{font-size:12px;color:var(--gris)}
.cl-attente{align-self:flex-end;max-width:85%;border:1.5px dashed var(--trait);border-radius:20px;padding:10px 14px;display:flex;flex-direction:column;gap:6px;background:rgba(255,255,255,.5)}
.cl-attente p{margin:0;white-space:pre-wrap;overflow:hidden;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical}
.cl-attente em{font-style:normal;font-size:12px;color:var(--gris);display:inline-flex;align-items:center;gap:4px}
.cl-attente span{display:flex;gap:6px;justify-content:flex-end}
.cl-attente button{border:1px solid var(--trait);background:var(--blanc);border-radius:999px;padding:6px 12px;font:inherit;font-size:13px;color:var(--encre)}
.cl-attente button.fort{background:var(--noir);color:#fff;border-color:var(--encre)}
.cl-travaille button{margin-left:auto;display:inline-flex;align-items:center;gap:6px;border:1px solid var(--trait);background:var(--blanc);border-radius:999px;padding:7px 13px;font:inherit;font-size:13px;color:var(--encre)}
.cl-travaille button,.cl-attente button{position:relative;min-height:36px}.cl-travaille button::after,.cl-attente button::after{content:"";position:absolute;inset:-4px 0}
.cl-tourne{width:14px;height:14px;border-radius:50%;border:2px solid var(--trait);border-top-color:var(--encre);display:inline-block;flex:none;animation:cl-tour .8s linear infinite}
@keyframes cl-tour{to{transform:rotate(360deg)}}
.cl-idees{display:flex;flex-wrap:wrap;gap:8px}.cl-idees button{border:1px solid var(--trait);background:var(--blanc);border-radius:999px;padding:9px 14px;font:inherit;font-size:14px;color:inherit;text-align:left}
.cl-liste-tel{display:none;flex-direction:column;gap:4px;margin-top:8px}
.cl-socle{position:sticky;bottom:0;z-index:5;padding-bottom:20px;background:linear-gradient(to bottom,transparent 0,var(--fond) 34px)}
.cl[data-mode="liste"] .cl-socle{position:static;padding:0;background:none}
.cl-composer{position:relative;background:var(--blanc);border:1px solid var(--trait);border-radius:26px;padding:12px 12px 10px 16px;box-shadow:0 14px 34px rgba(40,40,30,.12);display:flex;flex-direction:column;gap:8px}
.cl-composer textarea{border:0;background:none;font:inherit;font-size:16px;line-height:1.45;resize:none;padding:2px 0;outline:none;max-height:220px;width:100%}
.cl-barre{display:flex;align-items:center;gap:8px}
/* fenêtre « Nouvelle conversation » (11/12) : la même zone de saisie, plus haute, posée dans la fenêtre */
.feuille .cl-nf .cl-composer{box-shadow:none}
.feuille .cl-nf .cl-composer textarea{border:0;border-radius:0;padding:2px 0;background:none;resize:none;min-height:132px;max-height:40vh;overflow-y:auto}
html.ck-clavier .feuille .cl-nf .cl-composer textarea{min-height:84px;max-height:calc(var(--ck-vv-h,100vh) - 230px)}
.feuille .cl-nf-titre{margin-top:-6px!important}
.cl-puces{flex:1;min-width:0;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}.cl-puces::-webkit-scrollbar{display:none}
.cl-puce{flex:none;display:inline-flex;align-items:center;gap:5px;border:1px solid var(--trait);background:var(--blanc2);border-radius:999px;padding:6px 10px;font:inherit;font-size:13px;color:var(--encre);white-space:nowrap}
.cl-puce svg:last-child{opacity:.5}.cl-puce .ct{display:none}
.cl-puce{position:relative;min-height:36px}.cl-puce::after{content:"";position:absolute;inset:-4px 0}  /* pastille de 36 px, zone de toucher de 44 px (P7, 28/10) */
.cl-ic-rot{display:inline-flex;color:var(--t-vert)}
/* 05/11 (piste C) : une pastille en trois parties, séparées par un filet ; seul le mode prend la couleur d'alerte */
.cl-pz{display:inline-flex;align-items:stretch;flex:none;border:1px solid var(--trait);border-radius:999px;background:var(--blanc2)}
.cl-pz .cl-puce{border:0;border-radius:0;background:none}.cl-pz .cl-puce+.cl-puce{border-left:1px solid var(--trait)}
.cl-pz .cl-puce:first-child{border-radius:999px 0 0 999px}.cl-pz .cl-puce:last-child{border-radius:0 999px 999px 0}
.cl-pz .cl-puce:not(:last-child) > svg:last-child{display:none}
.cl-pz .cl-puce.danger{background:var(--rouge-pale)}.cl-pz .cl-puce.prudence{background:var(--ambre-pale)}
.cl-puce.prudence{background:var(--ambre-pale);border-color:var(--bord-ambre);color:var(--t-ambre)}.cl-puce.danger{background:var(--rouge-pale);border-color:var(--bord-rouge);color:var(--t-rouge)}
.cl-joindre{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;color:var(--gris);cursor:pointer}
.cl-joindre:hover{background:var(--blanc2);color:var(--encre)}
.cl-joindre{border:1px solid var(--trait);background:var(--blanc)}
.cl-piece.fichier{width:auto;height:auto;display:inline-flex;align-items:center;gap:6px;border:1px solid var(--trait);border-radius:12px;padding:8px 30px 8px 10px;font-size:13px;max-width:220px}
.cl-piece.fichier span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cl-fichier{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--trait);background:var(--blanc);border-radius:12px;padding:8px 12px;font-size:13px;text-decoration:none;color:inherit}
.cl-groupe{display:flex;flex-direction:column;gap:2px;margin-top:6px}
.cl-groupe-t{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--gris);text-transform:uppercase;letter-spacing:.06em;padding:6px 10px 2px}
.cl-groupe-t em{font-style:normal;background:var(--blanc2);border-radius:999px;padding:0 7px;letter-spacing:0}
.cl-plier{border:0;background:none;font-family:inherit;width:100%;text-align:left;cursor:pointer;min-height:40px;padding:6px 10px;border-radius:12px;-webkit-tap-highlight-color:transparent}
.cl-plier:active{background:var(--blanc2)}
.cl-chev{margin-left:auto;display:flex;color:var(--gris);transition:transform .2s}
.cl-plier[aria-expanded="false"] .cl-chev{transform:rotate(-90deg)}
/* 12/11 : thèmes, projets et archives (maquette validée) */
.cl-theme{margin-top:10px}
.cl-parprojet{margin-top:14px}.cl-parprojet .cl-groupe-t{color:var(--encre)}
.cl-proj-note{margin:0;padding:0 10px 2px;font-size:12px;color:var(--gris)}
.cl-sousgr{display:flex;flex-direction:column;gap:2px}
.cl-proj{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:500;color:var(--encre);text-transform:none;letter-spacing:0;padding:6px 10px 0;min-width:0}
.cl-proj .cl-proj-n{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cl-proj small{font-weight:400;color:var(--gris);font-size:11.5px;white-space:nowrap}
.cl-proj em{font-style:normal;background:var(--blanc2);border-radius:999px;padding:0 7px;font-size:11.5px;font-weight:400;color:var(--gris)}
.cl-archives{border-top:1px solid var(--trait);margin-top:16px;padding-top:4px}
.cl-archives-t{display:flex;align-items:center;gap:8px;font-size:14px;color:var(--encre);min-width:0}
.cl-archives-t>svg:first-child{color:var(--gris);flex:none}
.cl-archives-t em{font-style:normal;background:var(--blanc2);border-radius:999px;padding:0 7px;font-size:12px;color:var(--gris)}
.cl-archives-t small{color:var(--gris);font-size:12px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cl-ranger button{padding:9px 12px;min-height:44px}.cl-ranger b{font-size:15px}
.cl-ranger-t{display:flex;align-items:center;gap:6px;margin:10px 0 0;padding:0 12px;font-size:12px;color:var(--gris);text-transform:uppercase;letter-spacing:.06em}
.cl-pieces{display:flex;gap:8px;flex-wrap:wrap}.cl-pieces:empty{display:none}
.cl-piece{position:relative;width:64px;height:64px}.cl-piece img{width:100%;height:100%;object-fit:cover;border-radius:12px;border:1px solid var(--trait)}
.cl-piece button{position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:2px solid #fff;background:var(--noir);display:grid;place-items:center;padding:0}
.cl-composer.depose{outline:2px dashed var(--encre);outline-offset:3px}
.cl-ims{align-self:flex-end;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;max-width:85%}
.cl-ims img{display:block;max-width:220px;max-height:220px;border-radius:16px;border:1px solid var(--trait);object-fit:cover}
.cl-dt{margin:-6px -4px 0 -8px;border-bottom:1px solid var(--trait);padding-bottom:4px;color:var(--encre)}
.cl-dt-l{display:flex;align-items:center}
.cl-dt button{font:inherit;font-size:16px;color:inherit;background:none;border:0;min-height:40px;cursor:pointer;-webkit-tap-highlight-color:transparent}
.cl-dt-c{flex:1 1 0;min-width:0;padding:0 8px;position:relative;border-radius:10px}
.cl-dt-c span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cl-dt-c.ok{font-weight:600}
.cl-dt-c+.cl-dt-c::before{content:"";position:absolute;left:0;top:8px;bottom:8px;width:1px;background:var(--trait)}
.cl-dt-ic{width:40px;flex:none;display:grid;place-items:center;padding:0;border-radius:10px;color:var(--gris)!important}
.cl-dt button:active{background:color-mix(in srgb,var(--citron) 18%,transparent)}
@media (hover:hover){.cl-dt button:hover{background:color-mix(in srgb,var(--encre) 6%,transparent)}}
.cl-dt-note{display:block;padding:2px 8px;font-size:13px;color:var(--gris)}
.cl-dt-mot{flex:1;min-width:0;height:40px;border:0;background:none;color:var(--encre);padding:0 8px;font:inherit;font-size:16px;outline:none}
.cl-dt-ok{font-weight:600!important;padding:0 12px;border-radius:10px}
.cl-dt-vol{position:fixed;z-index:400;margin:0;padding:4px;background:var(--blanc);border:1px solid var(--trait);border-radius:16px;box-shadow:0 8px 24px rgba(20,20,15,.18)}
.cl-composer.cl-doute textarea{-webkit-text-fill-color:transparent;caret-color:var(--encre)}
.cl-dt-miroir{position:absolute;box-sizing:border-box;pointer-events:none;overflow:hidden;color:var(--encre);white-space:pre-wrap;overflow-wrap:break-word}
.cl-dt-miroir mark{background:color-mix(in srgb,var(--citron) 22%,transparent);color:inherit;box-shadow:inset 0 -2px 0 var(--citron);border-radius:4px}
.cl-composer[data-dictee="ecoute"] .cl-dt,.cl-composer[data-dictee="transcrit"] .cl-dt,.cl-composer[data-dictee="ecoute"] .cl-dt-miroir,.cl-composer[data-dictee="transcrit"] .cl-dt-miroir{display:none}
html.fenetre .cl-composer.cl-doute[data-dictee="repos"]:not(:focus-within) .cl-barre{top:auto;bottom:10px;transform:none}
.cl-micro{flex:none;min-width:40px;height:40px;border-radius:999px;border:1px solid var(--trait);background:var(--blanc);color:var(--gris);display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0;cursor:pointer;font:inherit}
.cl-micro:hover{background:var(--blanc2);color:var(--encre)}
.cl-micro.ecoute{border-color:var(--bord-rouge);background:var(--rouge-pale);color:var(--t-rouge)}
.cl-composer textarea.cl-dicte::placeholder{color:var(--t-rouge);opacity:1}
.cl-micro.ecoute svg{animation:cl-pouls 1.2s ease-in-out infinite}
@keyframes cl-pouls{50%{opacity:.35}}
.cl-micro.transcrit{color:var(--encre)}
.cl-annuler-dictee{flex:none;width:40px;height:40px;border-radius:50%;border:1px solid var(--trait);background:var(--blanc);color:var(--encre);display:grid;place-items:center;padding:0;cursor:pointer}
.cl-annuler-dictee:hover{background:var(--blanc2)}
.cl-annuler-dictee[hidden],.cl-joindre[hidden],.cl-onde[hidden]{display:none}
.cl-barre[data-dictee="ecoute"] .cl-puces,.cl-barre[data-dictee="transcrit"] .cl-puces,
.cl-barre[data-dictee="transcrit"] .cl-envoyer{display:none}
.cl-composer[data-dictee="ecoute"] textarea,.cl-composer[data-dictee="transcrit"] textarea,
.cl-composer[data-dictee="ecoute"] .cl-pieces,.cl-composer[data-dictee="transcrit"] .cl-pieces,
.cl-composer[data-dictee="ecoute"] .cl-partages,.cl-composer[data-dictee="transcrit"] .cl-partages{display:none}
.cl-composer[data-dictee="ecoute"],.cl-composer[data-dictee="transcrit"]{box-shadow:0 0 0 1.5px color-mix(in srgb,var(--citron) 70%,transparent),0 0 22px 2px color-mix(in srgb,var(--citron) 30%,transparent);animation:cl-lueur 2.4s ease-in-out infinite}
@keyframes cl-lueur{50%{box-shadow:0 0 0 1.5px color-mix(in srgb,var(--citron) 45%,transparent),0 0 32px 6px color-mix(in srgb,var(--citron) 18%,transparent)}}
.cl-direct{display:none;flex-direction:column;justify-content:flex-end;max-height:7.4em;overflow:hidden;padding:12px 14px 2px;font-size:17px;line-height:1.45;color:var(--encre);overflow-wrap:anywhere}
.cl-composer[data-dictee="ecoute"] .cl-direct:not([hidden]),.cl-composer[data-dictee="transcrit"] .cl-direct:not([hidden]){display:flex}
.cl-direct .p{color:var(--t-bleu);transition:color .5s ease}.cl-direct-vide{color:var(--gris)}
.cl-composer[data-dictee="transcrit"] .cl-direct>div{background:linear-gradient(90deg,var(--encre) 0 40%,color-mix(in srgb,var(--encre) 35%,transparent) 50%,var(--encre) 60% 100%) 0 0/250% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:cl-reflet 1.3s linear infinite}
@keyframes cl-reflet{to{background-position:-150% 0}}
.cl-composer.cl-ouvre{animation:none;box-shadow:none}
.cl-composer.cl-ouvre .cl-modul{color:var(--gris);opacity:.45}
.cl-composer.cl-ouvre .cl-onde-t{color:var(--gris);font-weight:500}
.cl-composer.cl-verif{box-shadow:0 0 0 1.5px color-mix(in srgb,var(--citron) 55%,transparent),0 0 18px 2px color-mix(in srgb,var(--citron) 22%,transparent);animation:cl-lueur 1.2s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.cl-composer[data-dictee]{animation:none}.cl-composer[data-dictee="transcrit"] .cl-direct>div{animation:none;color:var(--gris);background:none}}
.cl-oubliee .ic{flex:none;width:40px;height:40px;display:grid;place-items:center;border-radius:12px;background:var(--blanc);color:var(--encre)}
.cl-oubliee small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media(max-width:400px){.cl-partage .ims>*:nth-child(3){display:none}.cl-oubliee .ic{display:none}.cl-oubliee .cl-partage-oui{padding:0 14px}}
.cl-onde{flex:1;min-width:0;height:64px;display:flex;align-items:center;justify-content:center;gap:12px}
.cl-modul{flex:1;min-width:0;width:0;max-width:320px;height:44px;color:var(--citron);transition:opacity .25s ease}
.cl-onde-t{flex:none;font-size:15px;font-weight:600;font-variant-numeric:tabular-nums;min-width:38px;color:var(--encre)}
.cl-barre[data-dictee="transcrit"] .cl-onde-t{color:var(--gris);font-weight:500}
.cl-barre[data-dictee="ecoute"] .cl-micro.ecoute{background:var(--blanc);border-color:var(--trait);color:var(--encre)}
.cl-barre[data-dictee="ecoute"] .cl-micro.ecoute svg{animation:none}
.cl-envoyer{flex:none;width:40px;height:40px;border-radius:50%;border:0;background:var(--citron);color:var(--sur-citron);display:grid;place-items:center}
.cl-envoyer:disabled{opacity:.35}
.cl-choix{display:flex;flex-direction:column;gap:2px}
.cl-choix button{display:flex;align-items:center;gap:12px;text-align:left;border:0;background:none;border-radius:16px;padding:12px;font:inherit;color:inherit}
.cl-choix button:hover{background:rgba(0,0,0,.04)}.cl-choix button[aria-pressed="true"]{background:var(--blanc);box-shadow:inset 0 0 0 1px var(--trait)}
.cl-choix button:disabled{opacity:.4}
.cl-choix span{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.cl-choix b{font-weight:500;font-size:17px}
.cl-choix em{font-style:normal;font-size:12px;font-weight:500;background:var(--blanc);border:1px solid var(--trait);white-space:nowrap;border-radius:6px;padding:2px 7px;margin-left:6px;vertical-align:2px}
.cl-choix small{font-size:13px;color:var(--gris)}
.cl-choix i{flex:none;font-style:normal;color:var(--gris2);min-width:20px;text-align:right}.cl-choix [aria-pressed="true"] i{color:var(--t-bleu)}
.cl-choix .danger b{color:var(--t-rouge)}
/* le bouton + (noter une idée) reste visible sur l'écran Claude aussi (demandé) */
.cl[data-mode="liste"] .cl-recharger{display:none}
html.panneau .cl-tete{display:none!important}
html.panneau.panneau-tete .cl-tete{display:flex!important;background:var(--fond)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
html.panneau.panneau-tete .wrap{padding-top:calc(var(--cl-tete-h,61px) + 10px)!important}html.panneau.panneau-tete .cl-vers-ch{display:inline-block!important;pointer-events:none;text-decoration:none!important}
.cl-outil{min-height:40px}.cl-outil .chev,.cl-actions .chev{font-style:normal;color:var(--gris2);transition:transform .15s;margin-left:2px}
.cl-outil[aria-expanded="true"] .chev,.cl-actions[aria-expanded="true"] .chev{transform:rotate(90deg)}
.cl-actions{align-self:flex-start;display:inline-flex;align-items:center;gap:8px;min-height:40px;border:1px dashed var(--trait);background:none;border-radius:12px;padding:7px 12px;font:inherit;font-size:13px;color:var(--gris)}
.cl-vers-bas{position:fixed;right:16px;bottom:calc(var(--cl-socle,160px) + 18px);z-index:7;width:44px;height:44px;border-radius:50%;border:1px solid var(--trait);background:var(--blanc);color:var(--encre);display:grid;place-items:center;box-shadow:0 8px 20px rgba(0,0,0,.15)}
@media(min-width:900px){.cl-vers-bas{right:calc(50% - 410px)}}
@media(max-width:899px){
  .cl{display:block}.cl-cote{display:none}
  .cl[data-mode="conv"] .cl-retour{display:grid}
  .cl[data-mode="liste"] .cl-liste-tel{display:flex}
  .cl-tete h1{font-size:20px!important}.cl[data-mode="liste"] .cl-tete h1{font-size:30px!important}
  .cl-moi{max-width:92%}
  .cl-lui{font-size:15.5px}
  .cl-composer{border-radius:22px}
  /* conversation : le socle est fixé en bas de l'écran, au-dessus de la barre du bas, ou collé au clavier quand il est ouvert ;
     son fond couvre tout ce qui est dessous (rien ne défile sous la zone de saisie) */
  .cl[data-mode="conv"] .cl-tete{position:fixed;top:var(--cl-vv-haut,0px);left:0;right:0;margin:0;padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) 8px max(12px,env(safe-area-inset-left))}
  .cl[data-mode="conv"] .cl-principal{padding-top:var(--cl-tete,64px)}
  .cl[data-mode="conv"] .cl-socle{position:fixed;left:0;right:0;bottom:var(--cl-clavier,0px);padding:0 max(12px,env(safe-area-inset-right)) calc(92px + env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))}
  body.saisie .cl[data-mode="conv"] .cl-socle{padding-bottom:3px}  /* au plus près de la barre de Safari, sans la toucher */
  /* 29/10 20 h : plus de place réservée pour la barre ⌃ ⌄ ✓ d'iOS : la partie visible (visualViewport) s'arrête déjà au-dessus
     d'elle (capture d'écran : l'écart sous la saisie faisait exactement cette réserve, 55 px). La saisie est collée à 3 px. */
  /* clavier ouvert : la page ne rétrécit pas sur iPhone, on laisse aussi la place du clavier pour que la fin du fil reste visible */
  body:has(.cl[data-mode="conv"]) .wrap{padding-bottom:calc(var(--cl-socle,190px) + 12px)}
  .cl[data-mode="conv"] .cl-socle::after{content:"";position:absolute;left:0;right:0;top:100%;height:120px;background:var(--fond)}  /* rien ne se voit entre la saisie et le clavier */
  body:has(#cl){overflow-x:clip}
  .cl-puce svg:last-child{display:none}.cl-puce .lg{display:none}
  .cl-barre{gap:6px}.cl-puces{gap:5px;padding:5px 0;margin:-5px 0}.cl-puce{padding:0 10px;min-height:36px;font-size:13px}.cl-puce:not(.danger):not(.prudence) svg:first-child{display:none}.cl-puce .cl-ic-rot svg{display:inline!important}.cl-joindre{width:40px;height:40px}.cl-puce .ct{display:inline}
  .cl-puce-mode{min-width:36px!important;padding:0!important}
  .cl-envoyer{width:40px;height:40px}
  .cl-puce .cl-effort{margin-left:3px}.cl-rot-mot{display:none}.cl-puce .cl-ic-rot{margin-right:-1px}
  .cl-puce-mode .ct,.cl-puce-mode .lg{display:none!important}.cl-puce-mode{min-width:40px;justify-content:center}.cl-puce-mode::after{inset:-4px -2px}.cl-puce-mode svg:first-child{display:inline!important}
  .cl-ims img{max-width:180px;max-height:180px}
  .cl[data-mode="liste"] .cl-composer{position:static}
  /* P15 (28/10) : la liste des conversations d'abord, sous un titre court ; pas d'idées toutes faites ; la zone de saisie
     seulement dans l'écran « Nouvelle conversation » (data-nouv), posée en bas comme dans une conversation */
  .cl[data-mode="liste"] .cl-idees,.cl[data-mode="liste"]:not([data-nouv]) .cl-socle,.cl[data-mode="liste"]:not([data-nouv]) .cl-sous{display:none}
  .cl[data-mode="liste"] .cl-liste-tel{margin-top:0}
  .cl[data-nouv] .cl-liste-tel{display:none!important}
  .cl[data-nouv] .cl-retour{display:grid}
  .cl[data-nouv] .cl-tete h1{font-size:22px!important;-webkit-line-clamp:1}
  .cl[data-nouv] .cl-sous{display:none}
  .cl[data-nouv] .cl-salut{order:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;font-size:24px;font-weight:300;padding:14vh 16px 0}
  .cl[data-nouv] .cl-salut svg{color:var(--sur-citron);background:var(--citron);border-radius:14px;padding:6px;width:44px;height:44px}
  .cl[data-nouv] .cl-socle{position:fixed;left:0;right:0;bottom:var(--cl-clavier,0px);z-index:5;padding:0 max(12px,env(safe-area-inset-right)) calc(92px + env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));background:linear-gradient(to bottom,transparent 0,var(--fond) 34px)}
  body.saisie .cl[data-nouv] .cl-socle{padding-bottom:3px}
  .cl[data-nouv] .cl-socle::after{content:"";position:absolute;left:0;right:0;top:100%;height:120px;background:var(--fond)}
  .cl[data-nouv] .cl-composer textarea{min-height:46px}
  body:has(.cl[data-nouv]) .wrap{padding-bottom:calc(var(--cl-socle,190px) + 12px)}
  /* le + « Noter » reste visible partout sur l'écran Claude (demandé, redit le 29/10) */
}

/* ====== ORDINATEUR (28/10) : comme l'appli Claude sur Mac ======
   la liste des conversations en colonne fixe à gauche, la conversation au centre (780 px), son titre dans l'en-tête fixe du
   Cockpit, la zone de saisie posée en bas ; « nouvelle conversation » : une salutation et la zone de saisie au milieu. */
.cl-salut{display:none}
@media(min-width:900px){
  html[data-vue="claude"]:not(.panneau) .wrap{padding:var(--tete-h) 0 0}
  html[data-vue="claude"]:not(.panneau) #vue{max-width:none}
  html:not(.panneau) .cl{display:block;--cl-l:320px}
  html:not(.panneau) .cl-cote{position:fixed;top:var(--tete-h);left:var(--cote);bottom:0;width:var(--cl-l);max-height:none;border-radius:0;padding:14px 12px 24px;z-index:20;gap:4px;
    background:color-mix(in srgb,var(--blanc) 20%,var(--fond));border:0;border-right:1px solid var(--trait);box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none;scrollbar-width:thin}
  html:not(.panneau) .cl-cote-tete{display:none}
  html:not(.panneau) .cl-cote .cl-nouvelle{border-radius:12px;font-size:14.5px;padding:10px 14px}
  html:not(.panneau) .cl-cote .cl-sel-b{border-radius:12px}
  html:not(.panneau) .cl-cote .cl-cherche{border-radius:12px;min-height:40px}.cl-cote .cl-cherche input{font-size:14px}
  html:not(.panneau) .cl-cote .cl-filtres{flex-wrap:nowrap;gap:8px 4px}
  html:not(.panneau) .cl-cote .cl-filtres button{min-height:36px;padding:0 9px;font-size:12.5px;border-radius:9px;white-space:nowrap}
  html:not(.panneau) .cl-cote .cl-conv{border-radius:12px;padding:8px 10px}
  html:not(.panneau) .cl-principal{margin-left:var(--cl-l);max-width:none;padding:0 40px;gap:16px}
  html:not(.panneau) .cl-fil,html:not(.panneau) .cl-composer,html:not(.panneau) .cl-info,html:not(.panneau) .cl-idees{width:100%;max-width:780px;margin-left:auto;margin-right:auto}
  html:not(.panneau) .cl-retour{display:none!important}
  /* une conversation : son titre dans l'en-tête fixe, à droite de la colonne des conversations */
  /* 29/11 : 4 boutons ronds à droite depuis « Plusieurs fenêtres » (fenetres.js) : la barre de titre ne doit pas les recouvrir */
  html:not(.panneau) .cl[data-mode="conv"] .cl-tete{position:fixed;top:0;left:calc(var(--cote) + var(--cl-l));right:calc(18px + var(--ch-l,300px) + 8px + 4 * 44px);height:var(--tete-h);
    z-index:26;margin:0;padding:0 16px 0 28px;background:none;-webkit-backdrop-filter:none;backdrop-filter:none;border-left:1px solid var(--trait);cursor:default}
  html:not(.panneau) .cl[data-mode="conv"] .cl-tete-txt{text-align:left;align-items:flex-start}
  html:not(.panneau) .cl[data-mode="conv"] .cl-tete h1{font-size:16px!important;font-weight:500}
  html:not(.panneau) .cl[data-mode="conv"] .cl-vers-ch{padding:0;font-size:12.5px;color:var(--gris)}
  /* 29/10 : sur ordinateur, un seul ↻ en haut (celui du Cockpit, « tout remettre à jour ») ; recharger la page : Cmd+R */
  html:not(.panneau) .cl[data-mode="conv"] .cl-recharger{display:none}
  html:not(.panneau) .cl[data-mode="conv"] .cl-recharger:hover{background:color-mix(in srgb,var(--encre) 7%,transparent);color:var(--encre)}
  html:not(.panneau) .cl[data-mode="conv"] .cl-fil{padding-top:30px;gap:16px}
  html:not(.panneau) .cl[data-mode="conv"] .cl-socle{position:fixed;left:calc(var(--cote) + var(--cl-l));right:0;bottom:0;padding:0 40px 22px;background:linear-gradient(to bottom,transparent 0,var(--fond) 30px)}
  html:not(.panneau) body:has(.cl[data-mode="conv"]) .wrap{padding-bottom:calc(var(--cl-socle,160px) + 18px)}
  html:not(.panneau) .cl-vers-bas{right:auto;left:calc(var(--cote) + var(--cl-l) + (100vw - var(--cote) - var(--cl-l)) / 2 - 22px)}
  /* messages : ta bulle claire à droite, la réponse de Claude en texte libre (comme l'appli) */
  html:not(.panneau) .cl-moi{background:var(--blanc);color:var(--encre);border:1px solid var(--trait);border-radius:20px;padding:12px 18px;max-width:78%;box-shadow:0 2px 8px rgba(40,40,30,.04)}
  html:not(.panneau) .cl-moi small{opacity:.55}
  html:not(.panneau) .cl-moi code{background:rgba(127,127,127,.14)}
  html:not(.panneau) .cl-lui{font-size:16px;line-height:1.7}
  html:not(.panneau) .cl-outil{border-radius:10px}
  html:not(.panneau) .cl-composer{border-radius:22px;padding:14px 14px 10px 18px}
  html:not(.panneau) .cl-composer textarea{min-height:48px}
  /* nouvelle conversation : salutation, zone de saisie, idées, au milieu de l'écran */
  html:not(.panneau) .cl[data-mode="liste"] .cl-principal{min-height:calc(100vh - var(--tete-h));justify-content:center;padding-bottom:12vh}
  html:not(.panneau) .cl[data-mode="liste"] .cl-tete{display:none}
  html:not(.panneau) .cl-salut{display:flex;align-items:center;justify-content:center;gap:14px;font-size:36px;font-weight:300;letter-spacing:-.01em;text-align:center;margin-bottom:10px}
  html:not(.panneau) .cl-salut svg{flex:none;color:var(--sur-citron);background:var(--citron);border-radius:14px;padding:6px;width:46px;height:46px}
  html:not(.panneau) .cl[data-mode="liste"] .cl-socle{order:2}
  html:not(.panneau) .cl[data-mode="liste"] .cl-idees{order:3;justify-content:center}
  html:not(.panneau) .cl[data-mode="liste"] .cl-composer textarea{min-height:76px}
  html:not(.panneau) .cl-idees button:hover{border-color:var(--neutre)}
}
@media(min-width:900px) and (max-width:1299px){html:not(.panneau) .cl{--cl-l:280px}html:not(.panneau) .cl-cote .cl-filtres{flex-wrap:wrap}html:not(.panneau) .cl-principal{padding:0 28px}html:not(.panneau) .cl[data-mode="conv"] .cl-socle{padding:0 28px 18px}}
/* 04/11 (audit) : en-tête de la liste sur une ligne, ligne d'avancement en haut d'une conversation qui travaille */
.cl-haut-t{display:none;margin:0;flex:1;min-width:0;font-size:28px;font-weight:500;line-height:1.1;letter-spacing:-.01em}
.cl-rond{flex:none;width:42px;height:42px;border-radius:50%;border:1px solid var(--trait);background:var(--blanc);color:var(--encre);display:grid;place-items:center;padding:0;cursor:pointer}
.cl-loupe-b{display:none}.cl-loupe-b[aria-expanded="true"]{background:var(--encre);color:var(--fond);border-color:var(--encre)}
.cl-cote .cl-nouvelle{order:-1}.cl-cote .cl-rond{border-radius:12px}
html.panneau .cl-haut-t{display:none!important}
.cl-avh-zone:empty{display:none}
.cl-avh{position:relative;display:flex;align-items:center;gap:8px;width:100%;min-height:40px;border:1px solid var(--trait);background:var(--blanc);color:var(--encre);border-radius:14px;padding:6px 10px 6px 12px;font:inherit;font-size:13.5px;line-height:1.3;text-align:left;overflow:hidden;cursor:pointer;box-shadow:0 2px 10px rgba(40,40,30,.06)}
.cl-avh-t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cl-avh-t b{font-weight:600;color:var(--t-vert)}
.cl-avh small{flex:none;font-size:12px;color:var(--gris)}.cl-avh .chev{flex:none;font-style:normal;color:var(--gris2);font-size:18px;line-height:1}
.cl-avh-rail{position:absolute;left:0;right:0;bottom:0;height:3px;background:var(--trait)}.cl-avh-rail i{display:block;height:100%;background:var(--encre);transition:width .4s}
html.sombre .cl-avh-rail i{background:var(--citron)}
html.panneau .cl-avh-zone{margin-bottom:4px}
@media(max-width:899px){
  .cl[data-mode="liste"]:not([data-nouv]) .cl-tete{display:none}
  .cl-liste-tel .cl-haut{gap:6px;margin-bottom:10px}
  .cl-liste-tel .cl-haut-t{display:block}.cl-liste-tel .cl-loupe-b{display:grid}
  .cl-liste-tel .cl-haut .cl-nouvelle{flex:none;min-height:42px;padding:0 16px 0 13px;gap:6px}.cl-liste-tel .cl-nv-lg{display:none}
  .cl-liste-tel .cl-cherche[data-ferme]{display:none}
  .cl-liste-tel .cl-filtres{flex-wrap:nowrap;gap:6px}.cl-liste-tel .cl-filtres button{flex:1 1 auto;padding:0 8px;white-space:nowrap}
  .cl-liste-tel .cl-conv{padding:8px 10px}
  html:not(.panneau) .cl[data-mode="conv"] .cl-avh-zone{flex:none;padding:2px max(12px,env(safe-area-inset-right)) 4px max(12px,env(safe-area-inset-left))}
}
@media(min-width:900px){
  html:not(.panneau) .cl-avh-zone{position:fixed;top:var(--tete-h);left:calc(var(--cote) + var(--cl-l));right:0;z-index:19;padding:8px 40px 10px;background:linear-gradient(to bottom,var(--fond) 75%,transparent)}
  html:not(.panneau) .cl-avh{max-width:780px;margin:0 auto}
  html:not(.panneau) .cl[data-mode="conv"] .cl-principal:has(.cl-avh) .cl-fil{padding-top:78px}
}
/* 04/11 (audit ordinateur) : « Copier » sous chaque réponse de Claude ; au survol sur ordinateur (toujours là sous la dernière),
   une petite icône toujours visible sur téléphone */
.cl-rep{display:flex;flex-direction:column;gap:12px;min-width:0}
.cl-rep-act{display:flex;margin:-8px 0 -4px -8px}
.cl-copier-rep{position:relative;display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 10px 0 8px;border:0;border-radius:10px;background:none;color:var(--gris);font:inherit;font-size:12.5px;cursor:pointer;-webkit-tap-highlight-color:transparent}
.cl-copier-rep::after{content:"";position:absolute;inset:-4px 0}
.cl-copier-rep:hover{background:color-mix(in srgb,var(--encre) 7%,transparent);color:var(--encre)}
.cl-copier-rep svg+svg{display:none}.cl-copier-rep.copie svg:first-child{display:none}.cl-copier-rep.copie svg+svg{display:inline}.cl-copier-rep.copie{color:var(--t-vert)}
@media(hover:hover) and (pointer:fine){.cl-rep:not(.derniere) .cl-copier-rep{opacity:0;transition:opacity .15s}.cl-rep:hover .cl-copier-rep,.cl-copier-rep:focus-visible,.cl-copier-rep.copie{opacity:1}}
@media(max-width:899px){.cl-copier-rep span{display:none}.cl-copier-rep{width:40px;min-height:36px;justify-content:center;padding:0}}
/* 04/11 (audit ordinateur) : sur grand écran, la colonne des conversations un peu plus large et des lignes plus serrées */
@media(min-width:1440px){html:not(.panneau) .cl{--cl-l:360px}
  html:not(.panneau) .cl-cote .cl-conv{padding:6px 10px}html:not(.panneau) .cl-cote .cl-conv .txt{line-height:1.3}
  html:not(.panneau) .cl-cote .cl-groupe{gap:0}}
/* 04/11 : à 1200-1299 px (portable), les 4 filtres tiennent sur une ligne : colonne un peu plus large, filtres plus serrés */
@media(min-width:1200px) and (max-width:1299px){html:not(.panneau) .cl{--cl-l:304px}
  html:not(.panneau) .cl-cote .cl-filtres{flex-wrap:nowrap;gap:4px}html:not(.panneau) .cl-cote .cl-filtres button{flex:1 1 auto;padding:0 6px;font-size:12px}}
@media(max-width:379px){.cl-puces{gap:4px}.cl-puce{padding:0 7px;font-size:12.5px}.cl-barre{gap:5px}}
.cl-plie-liste{display:none}
@media(min-width:900px){
  html:not(.panneau) .cl[data-mode="conv"] .cl-plie-liste{display:grid;place-items:center;flex:none;width:36px;height:36px;margin:0 10px 0 -12px;padding:0;border:0;border-radius:10px;background:none;color:var(--gris);cursor:pointer}
  html:not(.panneau) .cl[data-mode="conv"] .cl-plie-liste:hover{background:color-mix(in srgb,var(--encre) 7%,transparent);color:var(--encre)}
  html:not(.panneau) .cl[data-mode="conv"] .cl-plie-liste[aria-pressed="true"]{color:var(--encre)}
  html.cl-sans-liste:not(.panneau) .cl[data-mode="conv"]{--cl-l:0px}
  html.cl-sans-liste:not(.panneau) .cl[data-mode="conv"] .cl-cote{display:none}
  html.cl-sans-liste:not(.panneau) .cl[data-mode="conv"] .cl-tete{border-left:0}
  html.cl-sans-liste:not(.panneau):has(.cl[data-mode="conv"]) #tete-titre{display:none}  /* le titre « Claude » du haut de page était sous celui de la conversation */
}`;
  document.head.appendChild(st);
}

/* 29/10 : téléphone, conversation : un écran d'appli qui ne bouge pas. La conversation occupe exactement la partie visible
   (--cl-app-haut, --cl-app-h : tout l'écran, ou au-dessus du clavier) ; en-tête et zone de saisie à leur place, seul le fil défile. */
{
  const st = document.createElement("style");
  st.textContent = `@media(max-width:899px){
  html:not(.panneau):has(.cl[data-mode="conv"]),html:not(.panneau):has(.cl[data-mode="conv"]) body{overflow:hidden;overscroll-behavior:none}
  html:not(.panneau) .cl[data-mode="conv"] .cl-principal{position:fixed;left:0;right:0;top:var(--cl-app-haut,0px);height:var(--cl-app-h,100dvh);max-width:none;margin:0;padding:0;display:flex;flex-direction:column;gap:0;z-index:26;background:var(--fond)}
  html:not(.panneau) .cl[data-mode="conv"] .cl-tete{position:relative;top:auto;flex:none;touch-action:none}
  html:not(.panneau) .cl[data-mode="conv"] .cl-info{flex:none;margin:6px 16px 0}
  html:not(.panneau) .cl[data-mode="conv"] .cl-defile{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:10px max(16px,env(safe-area-inset-right)) 12px max(16px,env(safe-area-inset-left))}
  html:not(.panneau) .cl[data-mode="conv"] .cl-socle{position:relative;bottom:auto;left:auto;right:auto;flex:none}
  html:not(.panneau) .cl[data-mode="conv"] .cl-socle::after{display:none}
  html:not(.panneau) body:has(.cl[data-mode="conv"]) .wrap{padding-bottom:0}
  html:not(.panneau) .cl-vers-bas{bottom:calc(var(--cl-vv-bas,0px) + var(--cl-socle,160px) + 14px)}
}`;
  document.head.appendChild(st);
}

/* ---------- clavier du téléphone : la zone de saisie suit le haut du clavier ----------
   Sur iPhone la page ne rétrécit pas quand le clavier s'ouvre : seule la partie visible (visualViewport) change.
   --cl-clavier = la hauteur cachée sous le clavier ; --cl-socle = la hauteur du socle, pour que le fil ne passe pas dessous. */
{
  const vv = window.visualViewport, racine = document.documentElement;
  const maj = () => {
    const kb = vv ? Math.max(0, Math.round(racine.clientHeight - vv.height - vv.offsetTop)) : 0;
    racine.style.setProperty("--cl-clavier", kb + "px");
    // clavier ouvert = la partie visible est nettement plus petite que la page (iPhone peut aussi faire glisser la page de toute
    // la hauteur du clavier : alors kb vaut 0 mais offsetTop, lui, la vaut ; avant le 29/10 on ne regardait que kb)
    const ouvert = !!vv && racine.clientHeight - vv.height > 80;
    const s = document.getElementById("cl-socle"); if(s) racine.style.setProperty("--cl-socle", Math.round(s.offsetHeight) + "px");
    // l'en-tête reste en haut de la partie visible, même clavier ouvert (iPhone fait glisser la page vers le haut)
    // seulement clavier ouvert : sinon un rebond ou un zoom laissait l'en-tête au milieu de l'écran (27/10)
    racine.style.setProperty("--cl-vv-haut", (ouvert ? Math.max(0, Math.round(vv.offsetTop)) : 0) + "px");
    // les fenêtres (feuilles) se posent juste sur le clavier, sans vide entre les deux (27/10)
    racine.classList.toggle("ck-clavier", ouvert); if(vv) racine.style.setProperty("--ck-vv-h", Math.round(vv.height) + "px");
    // la conversation (téléphone) occupe exactement la partie visible : tout l'écran, ou ce qui reste au-dessus du clavier
    racine.style.setProperty("--cl-vv-bas", kb + "px");
    racine.style.setProperty("--cl-app-haut", (ouvert ? Math.max(0, Math.round(vv.offsetTop)) : 0) + "px");
    racine.style.setProperty("--cl-app-h", (ouvert ? Math.round(vv.height) : racine.clientHeight) + "px");
    const te = document.querySelector('.cl[data-mode="conv"] .cl-tete'); if(te) racine.style.setProperty("--cl-tete", Math.round(te.offsetHeight) + "px");
  };
  let rq = 0; const plusTard = () => { cancelAnimationFrame(rq); rq = requestAnimationFrame(maj); };
  if(vv){ vv.addEventListener("resize", plusTard); vv.addEventListener("scroll", plusTard); }
  addEventListener("resize", plusTard); document.addEventListener("focusin", plusTard); document.addEventListener("focusout", () => [80, 350, 800].forEach(t => setTimeout(plusTard, t)));  // iPhone : le clavier met du temps à partir
  const ro = window.ResizeObserver ? new ResizeObserver(plusTard) : null;
  CK.socle = () => { const s = document.getElementById("cl-socle"), te = document.querySelector(".cl-tete"); if(ro){ ro.disconnect(); if(s) ro.observe(s); if(te) ro.observe(te); } maj(); };
}

// en revenant sur l'écran Claude depuis une autre page : tout en bas de la conversation (le Cockpit remonte en haut juste avant)
// retour en arrière vers « #claude » : la liste (avant le dessin de la page, d'où capture: true)
// l'onglet Claude (barre du bas, pastilles) depuis une autre page rouvre la conversation en cours, tout en bas ; depuis une conversation
// sur téléphone, il ramène à la liste (30/10)
document.addEventListener("click", e => {
  const a = e.target.closest('a[href="#claude"]'); if(!a || !COURANTE || a.closest(".cl")) return;
  e.preventDefault();
  // 30/10 : téléphone, déjà dans une conversation → la barre du bas ramène à la liste (comme un onglet iPhone retouché)
  if(TEL() && /^#claude:/.test(location.hash)){
    if(history.state?.cl) return history.back();  // la liste est juste avant dans l'historique
    ouvrir(""); history.replaceState(null, "", "#claude"); CK.rendre(); scrollTo(0, 0); return;
  }
  if(location.hash === "#claude:" + COURANTE){ SUIT = true; auBas(); }
  else location.hash = "#claude:" + COURANTE;
}, true);
// une conversation a toujours la liste juste avant elle dans l'historique : le geste retour comme ‹ y ramènent (27/10)
function listeAvant(h, depuisListe){
  if(depuisListe) history.replaceState({cl: 1}, "", h);
  else { history.replaceState(null, "", "#claude"); history.pushState({cl: 1}, "", h); }
}
if(/^#claude:/.test(location.hash) && !history.state?.cl) listeAvant(location.hash, false);  // ouverte directement (lien, rechargement)
addEventListener("hashchange", e => {
  const h = location.hash, avant = new URL(e.oldURL).hash;
  if(/^#claude:/.test(h) && !history.state?.cl) listeAvant(h, avant === "#claude");
  if(h === "#claude" && /^#claude:/.test(avant) && COURANTE){ ouvrir(""); NOUVELLE = !!history.state?.clNouv && TEL(); requestAnimationFrame(() => { CK.rendre(); scrollTo(0, 0); }); }  // l'onglet Claude, lui, rouvre la dernière conversation
}, {capture: true});
// téléphone : retour (ou avance) entre la liste et l'écran « nouvelle conversation » : même adresse, seul l'état change
addEventListener("popstate", () => {
  if(location.hash !== "#claude") return;
  const n = !!history.state?.clNouv && TEL();
  if(n === NOUVELLE || COURANTE) return;
  NOUVELLE = n;
  if(document.getElementById("cl")){ CK.rendre(); scrollTo(0, 0); }
});
addEventListener("hashchange", () => { if(!/^#claude/.test(location.hash)) NOUVELLE = false; });
addEventListener("hashchange", () => { if(/^#claude/.test(location.hash) && COURANTE) requestAnimationFrame(() => { if(document.getElementById("cl-fil")) auBas(); }); });
const ORDI = () => matchMedia("(min-width: 900px) and (pointer: fine)").matches;
addEventListener("keydown", e => {
  if(!/^#claude/.test(location.hash) && CK.$("#vue").dataset.vue !== "claude") return;
  if((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "o"){ e.preventDefault(); ouvrir(""); history.replaceState(null, "", "#claude"); CK.rendre(); scrollTo(0, 0); document.getElementById("cl-texte")?.focus(); }
});
/* 04/11 (audit ordinateur) : au clavier dans la liste des conversations, comme une liste de Mail : ↓ depuis la recherche passe
   sur la première conversation, ↑ ↓ d'une conversation à l'autre (↑ depuis la première revient à la recherche), Entrée l'ouvre
   (Entrée dans la recherche ouvre la première trouvée) ; Échap dans la recherche l'efface */
document.addEventListener("keydown", e => {
  const el = e.target; if(!el?.closest || e.altKey || e.metaKey || e.ctrlKey) return;
  const liste = el.closest(".cl-liste"); if(!liste) return;
  const champ = el.matches("[data-cl-cherche]"), conv = el.matches("[data-cl-conv]");
  if(!champ && !conv) return;
  const convs = [...liste.querySelectorAll("[data-cl-conv]")].filter(b => b.offsetParent !== null);
  const aller = b => { if(!b) return; e.preventDefault(); b.focus({preventScroll: true}); b.scrollIntoView({block: "nearest"}); };
  if(e.key === "ArrowDown") aller(champ ? convs[0] : convs[convs.indexOf(el) + 1]);
  else if(e.key === "ArrowUp" && conv){ const i = convs.indexOf(el); if(i > 0) aller(convs[i - 1]); else { const c = liste.querySelector(".cl-cherche:not([data-ferme]) [data-cl-cherche]"); if(c){ e.preventDefault(); c.focus(); } } }
  else if(e.key === "Enter" && champ && !e.isComposing && RECHERCHE.trim() && convs[0]){ e.preventDefault(); convs[0].click(); }
  else if(e.key === "Escape" && champ && el.value){ e.preventDefault(); e.stopPropagation(); el.value = ""; el.dispatchEvent(new Event("input")); }
});
CK.enregistrer("claude", {rendre, brancher, autonome: true});  // autonome : le Cockpit ne redessine pas cet écran tout seul
})();

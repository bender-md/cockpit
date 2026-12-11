/* Cockpit · la recherche partout (loupe de l'en-tête, ⌘K ou « / ») : pages du Cockpit, conversations avec Claude (titre ET texte
   des messages, GET claude/chercher), et sur demande les fichiers du serveur (GET fichiers/chercher, page Serveur).
   Copie allégée de suite.js du Cockpit d'origine (même fenêtre, mêmes touches : ↑ ↓ choisissent, Entrée ouvre).
   Chargé par index.html (<script src="recherche.js" defer>). */
(() => {
"use strict";
const CK = window.CK;
if(!CK || document.documentElement.classList.contains("panneau")) return;
const esc = s => CK.esc(s), svg = (...a) => CK.svg(...a);
const sansAccents = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
CK.IC_AJOUT({
  loupe: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  chevron: '<path d="m9.5 6 6 6-6 6"/>',
  dossier2: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  bulle2: '<path d="M5 18.5V7a2.5 2.5 0 0 1 2.5-2.5h9A2.5 2.5 0 0 1 19 7v6.5a2.5 2.5 0 0 1-2.5 2.5H8.5z"/>',
  plus2: '<path d="M12 5v14M5 12h14"/>',
  ecran: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
});
const PAGES = [["claude", "Claude", "Tes conversations avec Claude"], ["serveur", "VPS", "Ton serveur : processeur, mémoire, disque, services, fichiers"], ["jetons", "Jetons", "Ce qui reste sur tes comptes Claude"]];
let CONVS_CLAUDE = null, CL_TXT = {q: "", res: [], t: 0}, FICHIERS = {q: "", res: [], ctl: null, cours: ""}, RC_CLE = null;

const accueilRecherche = () => `<div class="rc-g"><span class="lettres">Aller à</span>
    <button class="rc-l" data-rc="nv:">${svg("plus2", 18)}<span><b>Nouvelle conversation Claude</b><small>Une page blanche</small></span></button>
    ${PAGES.map(([k, t, d]) => `<button class="rc-l" data-rc="pg:${k}">${svg(k === "claude" ? "bulle2" : "ecran", 18)}<span><b>${esc(t)}</b><small>${esc(d)}</small></span></button>`).join("")}</div>
  <p class="petit" style="margin:0">Tape pour chercher dans tes conversations avec Claude (titres et messages) et dans les fichiers du serveur.</p>`;

async function chercherPartout(){
  RC_CLE = null;
  CK.ouvrirFeuille(`<div class="rc-haut"><div class="rc-champ">${svg("loupe", 20)}<input type="search" id="rc-q" placeholder="Chercher partout" aria-label="Chercher partout" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" role="combobox" aria-expanded="true" aria-controls="rc-res" aria-autocomplete="list"></div></div>
    <div id="rc-res" role="listbox" aria-label="Résultats">${accueilRecherche()}</div>`, "chercher");
  brancherResultats();
  const q = document.getElementById("rc-q");
  setTimeout(() => q.focus(), 60);
  q.oninput = () => { RC_CLE = null; dessinerResultats(q.value); };
  // au clavier comme Spotlight : ↑ ↓ déplacent la ligne choisie (toujours en vue), Entrée l'ouvre
  q.onkeydown = e => {
    if(e.isComposing) return;
    const l = rcLignes(), i = l.findIndex(x => x.classList.contains("rc-sel"));
    if(e.key === "ArrowDown" || e.key === "ArrowUp"){
      if(!l.length) return; e.preventDefault();
      rcChoisir(l[e.key === "ArrowDown" ? Math.min(l.length - 1, i + 1) : Math.max(0, i - 1)], true);
    } else if(e.key === "Enter"){ const a = l[i] || l[0]; if(a){ e.preventDefault(); a.click(); } }
  };
  fetch("claude/conversations", {cache: "no-store"}).then(r => r.json()).then(j => { CONVS_CLAUDE = j.conversations || []; if(q.value) dessinerResultats(q.value); }).catch(() => {});
}
function trouve(q){
  const m = sansAccents(q).trim().split(/\s+/).filter(Boolean);
  if(!m.length) return null;
  const note = (titre, reste) => { const t = sansAccents(titre), r = sansAccents(reste);
    if(!m.every(x => t.includes(x) || r.includes(x))) return 0;
    return m.every(x => t.includes(x)) ? (t.startsWith(m[0]) ? 3 : 2) : 1; };
  const groupes = [], brut = t => CK.texteBrut ? CK.texteBrut(t) : String(t || "");
  const pages = PAGES.map(([k, t, d]) => ({n: note(t, d), t, d, a: "pg:" + k, ic: k === "claude" ? "bulle2" : "ecran"})).filter(x => x.n);
  if(pages.length) groupes.push(["Pages", pages]);
  // les conversations dont le TEXTE contient le mot (serveur, claude/chercher), après celles trouvées par leur titre
  const cl = (CONVS_CLAUDE || []).map(c => ({n: note(c.titre || "", c.dernier || ""), t: brut(c.titre) || "Conversation", d: brut(c.dernier || "").slice(0, 120), a: `cl:${c.id}`, ic: "bulle2"})).filter(x => x.n).sort((a, b) => b.n - a.n);
  if(CL_TXT.q === q.trim()) for(const r of CL_TXT.res) if(!cl.some(x => x.a === `cl:${r.id}`)) cl.push({n: 0.5, t: brut(r.titre), d: brut(r.extrait || ""), a: `cl:${r.id}`, ic: "bulle2"});
  if(cl.length) groupes.push(["Conversations avec Claude", cl.slice(0, 12)]);
  return groupes;
}
function dessinerResultats(q){
  const z = document.getElementById("rc-res"); if(!z) return;
  const v = q.trim();
  if(v.length >= 2 && CL_TXT.q !== v){ clearTimeout(CL_TXT.t); CL_TXT.t = setTimeout(async () => {
    const r = await fetch("claude/chercher?q=" + encodeURIComponent(v), {cache: "no-store"}).then(x => x.json()).catch(() => null);
    const champ = document.getElementById("rc-q"); if(!champ || champ.value.trim() !== v) return;
    CL_TXT = {q: v, res: (r && r.resultats) || [], t: 0}; dessinerResultats(champ.value); }, 250); }
  const g = trouve(q), qq = q.trim();
  if(!g){ z.innerHTML = accueilRecherche(); return brancherResultats(); }
  const f = FICHIERS.q === qq ? FICHIERS.res : null;
  if(f && f.length) g.push(["Fichiers du serveur", f.slice(0, 8).map(x => ({t: x.nom, d: x.chemin, a: `fi:${x.chemin}`, ic: "dossier2"}))]);
  // fichiers : seulement si on le demande (bouton), jamais lancés tout seuls
  const fic = qq.length < 3 ? "" : FICHIERS.cours === qq ? `<p class="petit rc-fic-etat">Je cherche dans les fichiers du serveur…</p>`
    : f ? (f.length ? "" : `<p class="petit rc-fic-etat">Aucun fichier du serveur pour « ${esc(qq)} ».</p>`)
    : `<button class="btn rc-fichiers" type="button" data-rc-fichiers>${svg("dossier2", 16)} Voir aussi les fichiers du serveur</button>`;
  z.innerHTML = (g.length ? g.map(([titre, l]) => `<div class="rc-g"><span class="lettres">${esc(titre)}</span>${l.map(x => `<button class="rc-l" data-rc="${esc(x.a)}">${svg(x.ic, 18)}<span><b>${esc(x.t)}</b>${x.d ? `<small>${esc(x.d)}</small>` : ""}</span></button>`).join("")}</div>`).join("")
    : `<p class="vide">Rien pour « ${esc(qq)} » dans tes pages et tes conversations.</p>`) + fic;
  brancherResultats();
}
// la ligne choisie au clavier : la 1re d'office ; gardée quand la liste se redessine seule (conversations trouvées un peu après)
const rcLignes = () => [...document.querySelectorAll("#rc-res [data-rc]")];
function rcChoisir(b, voir){
  rcLignes().forEach((x, n) => { const on = x === b; x.id = "rc-o" + n; x.classList.toggle("rc-sel", on); x.setAttribute("aria-selected", on); });
  RC_CLE = b ? b.dataset.rc : null;
  const q = document.getElementById("rc-q"); if(q) b ? q.setAttribute("aria-activedescendant", b.id) : q.removeAttribute("aria-activedescendant");
  if(!b || !voir) return;
  const fe = document.getElementById("feuille"), haut = document.querySelector(".rc-haut"), barre = fe.querySelector(".fe-barre");
  const plafond = Math.max(haut && getComputedStyle(haut).position === "sticky" ? haut.getBoundingClientRect().bottom : 0, barre ? barre.getBoundingClientRect().bottom : 0, fe.getBoundingClientRect().top) + 6;
  const r = b.getBoundingClientRect(), premier = b.parentElement.querySelector("[data-rc]") === b, h = premier ? b.parentElement.getBoundingClientRect().top : r.top;
  const plancher = fe.getBoundingClientRect().bottom - 12;
  if(rcLignes()[0] === b) fe.scrollTop = 0;
  else if(h < plafond) fe.scrollTop -= plafond - h;
  else if(r.bottom > plancher) fe.scrollTop += r.bottom - plancher;
}
function brancherResultats(){
  const z = document.getElementById("rc-res"); if(!z) return;
  z.querySelectorAll("[data-rc]").forEach(b => { b.onclick = () => aller(b.dataset.rc); b.setAttribute("role", "option"); b.tabIndex = -1; });
  const l = rcLignes(); rcChoisir(l.find(x => x.dataset.rc === RC_CLE) || l[0] || null, false);
  const bf = z.querySelector("[data-rc-fichiers]"), champ = document.getElementById("rc-q");
  if(bf) bf.onclick = () => fichiers(champ ? champ.value : "");
}
async function fichiers(q){
  q = q.trim(); if(q.length < 3) return;
  if(FICHIERS.ctl) FICHIERS.ctl.abort();
  const ctl = new AbortController();
  FICHIERS = {q: "", res: [], ctl, cours: q};
  dessinerResultats(q);
  const r = await fetch("fichiers/chercher?" + new URLSearchParams({chemin: "/root", q, type: "f", partout: "1"}), {signal: ctl.signal}).then(x => x.json()).catch(() => null);
  if(ctl !== FICHIERS.ctl) return;
  // pas de bruit : caches, sauvegardes, copies « .avant », dépendances
  const bruit = /\/(cache|caches|backups|sauvegardes[\w-]*|node_modules|\.git|__pycache__)\/|\.(avant|bak|tmp)\b|\.cache\./i;
  FICHIERS = {q, res: (r?.elements || []).filter(e => !e.secret && !bruit.test(e.chemin)), ctl: null, cours: ""};
  const champ = document.getElementById("rc-q"); if(champ && champ.value.trim() === q) dessinerResultats(champ.value);
}
function aller(a){
  const [k, ...v] = a.split(":"), id = v.join(":");
  CK.fermerFeuille();
  if(k === "fi") return window.open("fichiers/voir?chemin=" + encodeURIComponent(id), "_blank", "noopener");
  if(k === "nv"){ const go = () => document.querySelector("[data-cl-nouvelle]")?.click(); if(/^#claude$/.test(location.hash)) return go(); CK.allerVers("#claude"); return setTimeout(go, 150); }
  CK.allerVers(k === "cl" ? "#claude:" + id : "#" + id);
}
CK.chercherPartout = chercherPartout;
const bouton = document.getElementById("btn-chercher"); if(bouton) bouton.onclick = chercherPartout;
addEventListener("keydown", e => {
  if((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"){ e.preventDefault(); chercherPartout(); return; }
  // « / » ouvre aussi la recherche (comme GitHub, YouTube…), sauf pendant qu'on écrit
  const a = document.activeElement, saisie = a && (/^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName) || a.isContentEditable);
  if(e.key === "/" && !saisie && !e.metaKey && !e.ctrlKey && !e.altKey && !e.isComposing){ e.preventDefault(); chercherPartout(); }
});

const st = document.createElement("style");
st.textContent = `
.rc-champ{display:flex;align-items:center;gap:10px;border:1.5px solid var(--encre);border-radius:999px;padding:0 16px;background:var(--blanc);min-height:52px}
.rc-champ input{flex:1;min-width:0;border:0;background:none;font:inherit;font-size:17px;color:var(--encre);outline:none;padding:12px 0}
#rc-res{display:flex;flex-direction:column;gap:14px}
.rc-g{display:flex;flex-direction:column;gap:2px}.rc-g .lettres{font-size:11px;color:var(--gris);padding:0 4px 4px}
.rc-l{display:flex;align-items:flex-start;gap:12px;border:0;background:var(--blanc);border-radius:16px;padding:12px 14px;text-align:left;color:inherit;min-height:48px;width:100%}
.rc-l + .rc-l{margin-top:4px}.rc-l svg{flex:none;margin-top:1px;color:var(--gris)}
.rc-l span{min-width:0;display:flex;flex-direction:column;gap:2px}.rc-l b{font-weight:500;font-size:15px}
.rc-l small{font-size:12.5px;color:var(--gris);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rc-fichiers{align-self:flex-start;min-height:44px}.rc-fic-etat{margin:0}
.rc-l{cursor:pointer}
@media(hover:hover) and (pointer:fine){
  .rc-l:hover{background:color-mix(in srgb,var(--encre) 5%,var(--blanc))}
  .rc-l.rc-sel{background:color-mix(in srgb,var(--encre) 8%,var(--blanc));box-shadow:inset 0 0 0 1.5px var(--encre)}
  html.sombre .rc-l:hover{background:color-mix(in srgb,var(--encre) 6%,#2A2A30)}
  html.sombre .rc-l.rc-sel{background:color-mix(in srgb,var(--encre) 10%,#2A2A30)}
  .feuille .rc-haut{position:sticky;top:34px;z-index:3;background:inherit;margin:-14px -20px -14px;padding:14px 20px}
}
@media(hover:hover) and (pointer:fine) and (min-width:900px){html:not(.panneau) .feuille .rc-haut{top:26px}}
html.sombre .rc-l{background:#2A2A30}html.sombre .rc-champ{background:#2A2A30;border-color:#EDEDEB}`;
document.head.appendChild(st);
})();

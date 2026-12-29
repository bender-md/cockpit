/* Section « Jetons » du Cockpit (#jetons) : le Token Tracker (quotas des comptes Claude), comme une page du Cockpit.
   Le Token Tracker (module jetons/) est servi par le Cockpit sous /jetons/ (serveur.py, même adresse) : on l'affiche
   dans un cadre sans bordure, à sa pleine hauteur (c'est la page du Cockpit qui défile), avec le fond et le titre du Cockpit.
   Le cadre vit dans #jt-hote, juste après #vue, créé une seule fois et montré seulement sur la page Jetons (pas rechargé à
   chaque redessin). Chargé par index.html (<script src="jetons.js" defer>) ; s'enregistre avec CK.enregistrer("jetons", …). */
(() => {
"use strict";
const CK = window.CK;
if(!CK) return;
const ADRESSE = "jetons/";

// ce que le Cockpit change dans Token Tracker : son fond, ses marges et son titre (le Cockpit a les siens)
const STYLE_DEDANS = `html,body{background:transparent!important;padding:0!important;overflow:hidden!important}
.wrap{max-width:none!important;padding:0 0 8px!important}
header .marque{display:none!important}header{margin:0!important;min-height:0!important}
.tt-verdict{margin-top:0!important}
#actualiser{display:none!important}
.ligne-filtre{grid-template-columns:1fr!important}
.filtres{margin:12px 0 14px!important;justify-content:flex-start!important}
#periodes{display:flex!important;flex-wrap:nowrap!important;overflow:visible!important;gap:2px}
#periodes button{white-space:nowrap}
@media(max-width:760px){
  .filtres{margin:12px 0 14px!important;padding:0!important;background:none!important;border:0!important;position:static!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
  #periodes{justify-content:space-between}
  .filtres{grid-template-columns:minmax(0,1fr)!important}
  #periodes button{flex:1 1 auto;min-width:0;padding:9px 6px!important;font-size:14px!important;min-height:40px}
}
@media(max-width:345px){#periodes button{padding:9px 3px!important;font-size:13px!important}}`;
// thème sombre du Cockpit (sombre.css) : Token Tracker prend les mêmes couleurs quand <html> du Cockpit porte .sombre
const STYLE_SOMBRE = `:root{color-scheme:dark!important;--bg:#111113;--card:rgba(30,30,34,.9);--card-2:#19191C;--line:#2C2C31;--line-2:#3A3A40;
--text:#EDEDEB;--text-2:#C9C6C2;--text-3:#A3A09C;--empty:#2C2C31;--accent:#EDEDEB;--good:#BCE36A;--warning:#F2C45A;--serious:#FF9F70;--critical:#FF8F80}
.kpis,.etat-bloc,.bloc,details.carte,.feuille{background:linear-gradient(135deg,rgba(40,40,45,.9),rgba(27,27,31,.72))!important;border-color:rgba(255,255,255,.07)!important;box-shadow:0 1px 0 rgba(255,255,255,.05) inset,0 12px 34px rgba(0,0,0,.45)!important}
.seg button.on,.btn-act.btn-recharge,.feuille .principal{background:#EDEDEB!important;border-color:#EDEDEB!important;color:#141414!important}
.btn-act,select{background:rgba(40,40,45,.9)!important;border-color:rgba(255,255,255,.08)!important;color:var(--text)!important}
.etat,#bulle,.aide code{background:#1E1E22!important;color:var(--text)!important;border-color:var(--line)!important}
.voir-tout,.plus{background:rgba(40,40,45,.7)!important}
.jauge .rail,.jg .rail,.ea .rail,.liste .barre{background:#2C2C31!important}
.filtres{background:rgba(17,17,19,.88)!important}
.marque-ic,.logo{background:#2E2E34!important}
.tt-alerte{background:#3A2E12!important;border-color:#5A4718!important}.tt-alerte small{color:#F2C45A!important}
.tt-tag.actif{background:#EDEDEB!important;color:#141414!important;border-color:#EDEDEB!important}
.tt-cpt-s .rail,.tt-ch .rail{background:#2C2C31!important}
:root{--remplir:#5B8CFF}`;

function rendre(){
  return `<div class="jt-tete"><div style="flex:1;min-width:0"><h1>Jetons</h1></div></div>`;
}

let SUIVI = null;
function themeDedans(d){
  let st = d.getElementById("ck-sombre");
  if(!st){ st = d.createElement("style"); st.id = "ck-sombre"; st.textContent = STYLE_SOMBRE; d.head.appendChild(st); }
  st.disabled = !document.documentElement.classList.contains("sombre");
}
// le bouton lune (ou l'appareil) change le thème : on suit, sans recharger le cadre
new MutationObserver(() => { try{ const d = document.getElementById("jt-cadre")?.contentDocument; if(d && d.head) themeDedans(d); }catch(e){} })
  .observe(document.documentElement, {attributes: true, attributeFilter: ["class"]});

// le cadre à sa pleine hauteur (seulement quand il est visible : caché, il mesurerait 0)
function ajuster(){
  const f = document.getElementById("jt-cadre");
  try{
    const d = f?.contentDocument;
    if(!d || !d.body || !f.offsetParent) return;
    if(!d.getElementById("ck-style")){ const st = d.createElement("style"); st.id = "ck-style"; st.textContent = STYLE_DEDANS; d.head.appendChild(st); }
    else if(d.getElementById("ck-style").textContent !== STYLE_DEDANS) d.getElementById("ck-style").textContent = STYLE_DEDANS;
    themeDedans(d);
    f.style.height = Math.max(400, d.querySelector(".wrap")?.scrollHeight || d.body.scrollHeight) + "px";
  }catch(e){}
}
// le cadre, créé une seule fois (même adresse = on le garde) et posé juste après #vue
function cadre(){
  let h = document.getElementById("jt-hote"), f = document.getElementById("jt-cadre");
  if(h && f && f.getAttribute("src") === ADRESSE) return f;
  const vue = document.getElementById("vue");
  if(!vue) return null;
  if(!h){ h = document.createElement("div"); h.id = "jt-hote"; h.className = "jt-hote"; }
  h.innerHTML = `<iframe class="jt-cadre" id="jt-cadre" src="${ADRESSE}" title="Token Tracker" scrolling="no"></iframe>`;
  if(h.previousElementSibling !== vue) vue.after(h);
  f = h.firstElementChild;
  f.onload = () => {
    ajuster();
    try{
      if(SUIVI) SUIVI.disconnect();
      SUIVI = new ResizeObserver(ajuster);
      SUIVI.observe(f.contentDocument.body);
      // les liens de Token Tracker vers ailleurs s'ouvrent à côté, pas dans la page
      f.contentDocument.addEventListener("click", e => { const a = e.target.closest("a[href]"); if(a && a.host !== location.host) a.target = "_blank"; }, true);
    }catch(e){}
  };
  return f;
}
function brancher(){
  if(cadre()) requestAnimationFrame(ajuster);
}
// le bouton « Tout remettre à jour » de l'en-tête relance aussi le Token Tracker (son propre bouton #actualiser est masqué)
document.getElementById("btn-actu")?.addEventListener("click", () => {
  if(document.documentElement.dataset.vue !== "jetons") return;
  try{ document.getElementById("jt-cadre")?.contentDocument?.getElementById("actualiser")?.click(); }catch(e){}
});
// de retour sur Jetons après une autre page : remettre la hauteur
addEventListener("hashchange", () => requestAnimationFrame(ajuster));

const st = document.createElement("style");
st.textContent = `.jt-tete{margin-bottom:18px;display:flex;align-items:flex-start;gap:12px}
.jt-hote{display:none}
html[data-vue="jetons"]:not(.panneau) .jt-hote{display:block}
@media(min-width:900px){html:not(.panneau) .jt-hote{max-width:1320px;margin:0 auto}}
.jt-cadre{display:block;width:100%;height:80vh;border:0;background:transparent}`;
document.head.appendChild(st);

CK.enregistrer("jetons", {rendre, brancher, autonome: true});  // autonome : le Cockpit ne redessine pas cette page tout seul
})();

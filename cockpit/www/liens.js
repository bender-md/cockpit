/* Ouverture des liens du Cockpit (29/10, demande : « jamais ça doit écraser la page du Cockpit »).
   Une seule règle pour tous les liens vers une adresse web (http, https), où qu'ils soient (accueil, fiches, conversations…) :
   - un fichier à télécharger : sur téléphone, il s'ouvre à part (aperçu, Partager pour l'enregistrer) ; sur ordinateur, il se
     télécharge comme d'habitude ;
   - un PDF (lien direct) : affiché, jamais téléchargé : sur ordinateur dans la fenêtre du Cockpit, sur téléphone à part ;
   - un aperçu du serveur (/fichiers/voir : PDF, texte, image) : sur ordinateur, dans la fenêtre du Cockpit ; sur téléphone, à part ;
   - un site : dans une fenêtre au milieu du Cockpit (CK.ouvrirFeuille, avec ×, ↻ et « Ouvrir à part »), s'il accepte d'y être
     affiché ; sinon dans une page à part (window.open), par-dessus le Cockpit, jamais à sa place. La réponse du site (accepte ou
     non) vient du serveur (/lien/cadre, serveur.py) et est gardée ici par site (localStorage ck-cadre:<origine>).
   Les liens « #page » du Cockpit, mailto: et tel: ne changent pas. Un gestionnaire qui a déjà traité le clic (preventDefault) est respecté.
   Chargé par index.html (<script src="liens.js" defer>). */
(() => {
"use strict";
const CK = window.CK;
if(!CK) return;
const esc = s => CK.esc(s);
// icônes de la fenêtre (celles du Cockpit n'ont ni flèche ni ↻)
const IC = {plus: '<path d="M12 5v14M5 12h14"/>', moins: '<path d="M5 12h14"/>', fleche: '<path d="M8 16 16 8M9.5 8H16v6.5"/>', recharger: '<path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4.5h-4.5"/>',
  horloge: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'};
const svg = (nom, t = 18, c = "currentColor", e = 1.8) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${e}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[nom]}</svg>`;
const lire = k => { try{ return localStorage.getItem(k); }catch(e){ return null; } };
const ecrire = (k, v) => { try{ localStorage.setItem(k, v); }catch(e){} };
const IMAGE = /\.(png|jpe?g|webp|gif)$|\/claude\/(image|partage)$/i;  // une image : ajustée à la largeur de la fenêtre (30/10) ; 31/10 : aussi les images jointes à une conversation (adresse sans extension)
const TEL = () => matchMedia("(pointer: coarse)").matches;
const FICHIER = /\.(pdf|zip|csv|tsv|xlsx?|docx?|pptx?|odt|ods|png|jpe?g|gif|webp|heic|svg|mp4|mov|webm|mp3|m4a|wav|json|txt|md|tar|gz|tgz|7z|apk|ics|vcf)$/i;
const estFichier = (a, u) => a.hasAttribute("download") || FICHIER.test(u.pathname)
  || (u.origin === location.origin && /\/(telecharger|claude\/fichier|claude\/image)\b/.test(u.pathname));
const estApercu = (a, u) => !a.hasAttribute("download") && u.origin === location.origin && /\/fichiers\/voir$/.test(u.pathname);
const estPdf = (a, u) => !a.hasAttribute("download") && /\.pdf$/i.test(u.pathname);
// sites connus pour refuser d'être affichés dans une autre page : page à part tout de suite
const REFUSENT = /(^|\.)(google\.[a-z.]+|youtube\.com|youtu\.be|x\.com|twitter\.com|instagram\.com|facebook\.com|tiktok\.com|linkedin\.com|github\.com|whatsapp\.com|apple\.com|amazon\.[a-z.]+|claude\.ai|anthropic\.com|notion\.so|reddit\.com|paypal\.com|stripe\.com)$/i;
const verdict = u => u.origin === location.origin || u.hostname === location.hostname ? "oui"
  : u.protocol !== "https:" || REFUSENT.test(u.hostname) ? "non" : lire("ck-cadre:" + u.origin);

// App installée sur iPhone : window.open ouvre un Safari intégré, plein écran mais toujours dans le Cockpit (30/10, on veut
// le vrai Safari). Le lien x-safari-https:// (iOS 17 et plus) ouvre la page dans Safari ; sinon on retombe sur l'ancienne façon.
const APP_IPHONE = () => navigator.standalone === true || (TEL() && matchMedia("(display-mode: standalone)").matches && /iPhone|iPad|iPod/.test(navigator.userAgent));
function versSafari(url){
  const t = document.createElement("a"); t.href = "x-safari-" + url; t.dataset.ckDirect = "1";
  document.body.appendChild(t); t.click(); t.remove();
}
function aPart(url, fichier){
  if(!fichier && APP_IPHONE() && /^https:/.test(url)){
    versSafari(url);
    setTimeout(() => { if(!document.hidden) window.open(url, "_blank", "noopener"); }, 1200);  // iOS trop ancien : rien ne s'est passé
    return;
  }
  const w = window.open(url, "_blank", "noopener");
  if(!w && !TEL()) CK.toast("Ton navigateur a bloqué la nouvelle page : autorise les fenêtres du Cockpit");
}
function telecharger(a, u){
  if(TEL()) return aPart(u.href, true);  // iPhone : un téléchargement dans l'app installée remplaçait le Cockpit
  const t = document.createElement("a"); t.href = u.href; t.download = a.getAttribute("download") || ""; t.dataset.ckDirect = "1";
  t.rel = "noopener"; document.body.appendChild(t); t.click(); t.remove();
}

// la fenêtre « site » au milieu du Cockpit
function fenetre(u, titre){
  const nom = u.origin === location.origin ? (titre || "Cockpit") : u.hostname.replace(/^www\./, "");
  CK.ouvrirFeuille(`<div class="web-tete"><span class="web-nom"><b>${esc(nom)}</b>${titre && titre !== nom ? `<small>${esc(titre)}</small>` : ""}</span>
      ${IMAGE.test(u.pathname) ? `<button class="web-b" data-web-zoom="-1" aria-label="Dézoomer" title="Dézoomer">${svg("moins", 18)}</button><button class="web-b" data-web-zoom="1" aria-label="Zoomer" title="Zoomer">${svg("plus", 18)}</button>`
        : `<button class="web-b" data-web-recharger aria-label="Recharger la page" title="Recharger">${svg("recharger", 18)}</button>`}
      <button class="web-b plein" data-web-dehors aria-label="Ouvrir dans une page à part" title="Ouvrir à part">${svg("fleche", 17, "currentColor", 1.9)}</button></div>
    <div class="web-corps">${IMAGE.test(u.pathname) ? `<div class="web-image"><img src="${esc(u.href)}" alt="${esc(nom)}"></div>` : `<iframe class="web-cadre" src="${esc(u.href)}" title="${esc(nom)}" allow="clipboard-write; fullscreen" referrerpolicy="no-referrer-when-downgrade"></iframe>`}
      <div class="web-attente" id="web-attente">${svg("horloge", 18)} Ouverture…</div></div>`, "web:" + u.href);
  const F = document.getElementById("feuille"), f = F.querySelector(".web-cadre, .web-image img");
  f.onload = () => { const w = document.getElementById("web-attente"); if(w) w.hidden = true; };
  const rech = F.querySelector("[data-web-recharger]"); if(rech) rech.onclick = () => { const src = f.src; f.src = "about:blank"; setTimeout(() => { f.src = src; }, 60); };
  if(IMAGE.test(u.pathname)) zoomImage(F.querySelector(".web-image"), f, F);
  F.querySelector("[data-web-dehors]").onclick = () => aPart(u.href);
}
/* zoom sur une image (30/10, demande) : pincer à deux doigts, toucher deux fois (ou double-clic) pour zoomer / revenir,
   boutons − et +, Ctrl + molette sur ordinateur. L'app bloque le zoom de la page entière (viewport) : on agrandit l'image dans
   son cadre, qui défile. De 1× (largeur de la fenêtre) à 5×. */
function zoomImage(c, img, F){
  let z = 1;
  const regler = (nz, cx = c.clientWidth / 2, cy = c.clientHeight / 2) => {
    nz = Math.max(1, Math.min(5, nz)); const r = nz / z;
    const sx = (c.scrollLeft + cx) * r - cx, sy = (c.scrollTop + cy) * r - cy;
    img.style.width = nz * 100 + "%"; z = nz; c.scrollLeft = sx; c.scrollTop = sy;
    c.classList.toggle("zoome", z > 1);
  };
  const point = (x, y) => { const r = c.getBoundingClientRect(); return [x - r.left, y - r.top]; };
  F.querySelectorAll("[data-web-zoom]").forEach(b => b.onclick = () => regler(z * (+b.dataset.webZoom > 0 ? 1.6 : 1 / 1.6)));
  c.addEventListener("dblclick", e => { e.preventDefault(); regler(z > 1 ? 1 : 2.5, ...point(e.clientX, e.clientY)); });
  let d0 = 0, z0 = 1, dernierTap = 0;
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  c.addEventListener("touchstart", e => {
    if(e.touches.length === 2){ d0 = dist(e.touches); z0 = z; }
    else if(e.touches.length === 1){ const n = Date.now(); if(n - dernierTap < 300){ e.preventDefault(); regler(z > 1 ? 1 : 2.5, ...point(e.touches[0].clientX, e.touches[0].clientY)); n && (dernierTap = 0); } else dernierTap = n; }
  }, {passive: false});
  c.addEventListener("touchmove", e => {
    if(e.touches.length !== 2 || !d0) return; e.preventDefault();
    const [a, b] = e.touches; regler(z0 * dist(e.touches) / d0, ...point((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2));
  }, {passive: false});
  c.addEventListener("touchend", e => { if(e.touches.length < 2) d0 = 0; });
  c.addEventListener("wheel", e => { if(!e.ctrlKey) return; e.preventDefault(); regler(z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), ...point(e.clientX, e.clientY)); }, {passive: false});
}
// site jamais vu : la fenêtre s'ouvre tout de suite ; si le serveur dit qu'il refuse, elle propose la page à part (un toucher)
async function essayer(u, titre){
  fenetre(u, titre);
  const r = await fetch("lien/cadre?u=" + encodeURIComponent(u.href), {cache: "no-store"}).then(x => x.json()).catch(() => null);
  if(!r) return;
  ecrire("ck-cadre:" + u.origin, r.cadre ? "oui" : "non");
  const F = document.getElementById("feuille");
  if(r.cadre || F.dataset.cle !== "web:" + u.href) return;
  F.querySelector(".web-corps").innerHTML = `<div class="web-refus"><b>${esc(u.hostname.replace(/^www\./, ""))} ne s'affiche pas dans le Cockpit.</b>
    <span class="petit">Ce site l'interdit. Il s'ouvre dans une page à part, par-dessus le Cockpit : tu reviens ici en la fermant. La prochaine fois, ce sera direct.</span>
    <button class="btn plein" data-web-go>${svg("fleche", 16, "currentColor", 1.9)} Ouvrir ${esc(u.hostname.replace(/^www\./, ""))}</button></div>`;
  F.querySelector("[data-web-go]").onclick = () => { aPart(u.href); CK.fermerFeuille(); };
}

// 02/12 : dans une des « Plusieurs fenêtres » (?fenetre, fenetres.js), c'est le Cockpit autour qui l'ouvre, par-dessus tout
const COCKPIT_AUTOUR = () => { try{ return document.documentElement.classList.contains("fenetre") && window.parent !== window && window.parent.CK && window.parent.CK.ouvrirLien ? window.parent.CK : null; }catch(e){ return null; } };
function ouvrir(a, u){
  const autour = COCKPIT_AUTOUR();
  if(autour){ const t = a.getAttribute("title"); return autour.ouvrirLien(u.href, (t && t !== "Ouvrir en grand" ? t : a.textContent || "").trim().slice(0, 80)); }
  // une image du Cockpit (capture montrée par Claude) : en grand dans la fenêtre, pas un téléchargement (30/10)
  if(u.origin === location.origin && !a.hasAttribute("download") && IMAGE.test(u.pathname)) return fenetre(u, (a.getAttribute("title") === "Ouvrir en grand" ? "" : a.textContent || "").trim().slice(0, 80) || (/\/claude\/image$/.test(u.pathname) ? "Image jointe" : "Capture"));
  // « voir » un fichier du serveur ne le télécharge jamais.
  // Téléphone : page à part, car un iPhone ne montre que la 1re page d'un PDF placé dans une fenêtre
  if(estApercu(a, u)) return TEL() ? aPart(u.href, true) : fenetre(u, (u.searchParams.get("chemin") || "").split("/").pop() || "Aperçu");
  // un lien direct vers un PDF s'affiche toujours, il ne se télécharge
  // que si le lien le demande (attribut download). PDF d'un autre site : page à part
  if(estPdf(a, u)) return TEL() || u.hostname !== location.hostname ? aPart(u.href, true) : fenetre(u, (a.getAttribute("title") || a.textContent || "").trim().slice(0, 80) || "PDF");
  if(estFichier(a, u)) return telecharger(a, u);
  const v = verdict(u), titre = (a.getAttribute("title") || a.textContent || "").trim().slice(0, 80);
  if(v === "non") return aPart(u.href);
  if(v === "oui") return fenetre(u, titre);
  essayer(u, titre);
}
CK.ouvrirLien = (url, titre = "") => { try{ const u = new URL(url, location.href); const a = document.createElement("a"); a.href = u.href; if(titre) a.title = titre; ouvrir(a, u); }catch(e){} };

document.addEventListener("click", e => {
  const a = e.target.closest("a[href]");
  if(!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.dataset.ckDirect) return;
  const h = a.getAttribute("href") || "";
  if(!h || h.startsWith("#") || /^(mailto|tel|sms|javascript):/i.test(h)) return;
  let u; try{ u = new URL(a.href); }catch(err){ return; }
  if(!/^https?:$/.test(u.protocol)) return;
  if(u.origin === location.origin && u.pathname === location.pathname && u.search === location.search) return;  // une page du Cockpit (#…)
  e.preventDefault();
  ouvrir(a, u);
});

const st = document.createElement("style");
st.textContent = `.feuille.fe-web{max-width:min(1180px,94vw);width:100%;height:88vh;max-height:88vh;padding:0 0 env(safe-area-inset-bottom);gap:0;overflow:hidden}
.feuille.fe-web .fe-barre{margin:0;top:0}
.web-tete{display:flex;align-items:center;gap:8px;padding:0 14px 10px;flex:none;min-width:0}
.web-nom{flex:1;min-width:0;display:flex;flex-direction:column}.web-nom b{font-weight:500;font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.web-nom small{font-size:12.5px;color:var(--gris);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.web-b{flex:none;width:42px;height:42px;border-radius:50%;border:1px solid var(--trait);background:var(--blanc);color:var(--encre);display:grid;place-items:center}
.web-b.plein{background:var(--noir);border-color:var(--noir);color:var(--fond)}
html.sombre .web-b.plein{background:var(--encre);border-color:var(--encre);color:var(--fond)}
.web-corps{flex:1;min-height:0;position:relative;border-top:1px solid var(--trait)}
.web-cadre{display:block;width:100%;height:100%;border:0;background:var(--blanc)}
.web-image{position:absolute;inset:0;overflow:auto;background:var(--fond);padding:10px;touch-action:pan-x pan-y;-webkit-user-select:none;user-select:none}.web-image img{display:block;width:100%;max-width:none;height:auto;border-radius:10px;-webkit-user-drag:none}
.web-image.zoome{cursor:zoom-out}.web-image:not(.zoome){cursor:zoom-in}
.web-attente{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:8px;color:var(--gris);font-size:14px;pointer-events:none}
.web-refus{display:flex;flex-direction:column;gap:12px;align-items:flex-start;padding:24px 20px;max-width:520px}
@media(min-width:700px){.feuille.fe-web{height:86vh;max-height:86vh}}`;
document.head.appendChild(st);
})();

/* Cockpit · section « Serveur » : comment va le serveur (onglet Santé) et ses fichiers en lecture seule (onglet Fichiers).
   Données : data.json (collecte.py, toutes les 5 min) ; adresses du serveur (vps.py) : /fichiers, /fichiers/tailles, /fichiers/chercher,
   /fichiers/voir, /fichiers/telecharger ; POST /vitesse, /sauvegarde (si activée), /redemarrer.
   Chargé par index.html (<script src="serveur.js" defer>), s'enregistre avec CK.enregistrer("serveur", …). */
(() => {
const CK = window.CK;
if(!CK) return;
const esc = s => CK.esc(s);

/* ---------- styles de la section ---------- */
if(!document.getElementById("style-serveur")){
  const st = document.createElement("style");
  st.id = "style-serveur";
  st.textContent = `
#srv{display:flex;flex-direction:column;gap:20px}
.srv-entete{display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px 20px}
.srv-entete .petit{margin:0 0 4px auto}
.srv-tabs{margin-top:-4px}
.srv-tabs button{min-height:40px}
.srv-tabs em.alerte{background:#C2410C;color:#fff}
.srv-mini:disabled,.btn:disabled{opacity:.45;cursor:default}
/* 12/11 : verdict en haut (rien à faire, ou les actions avec leur bouton) */
.srv-verdict{display:flex;align-items:center;gap:14px;padding:18px 20px}
.srv-verdict>.pt{width:12px;height:12px}
.srv-verdict .txt{flex:1;min-width:0}
.srv-verdict>.txt>b{display:block;font-size:22px;font-weight:400;line-height:1.2}
.srv-verdict>.txt>small{display:block;font-size:13.5px;color:var(--gris);margin-top:4px;line-height:1.4}
.srv-verdict.a-faire{flex-direction:column;align-items:stretch;gap:10px}
.srv-v-tete{margin:0 0 2px;font-size:13.5px;color:var(--gris)}.srv-v-tete b{font-size:17px;font-weight:500;color:var(--encre)}
.srv-action{display:flex;align-items:center;gap:12px;padding:10px 10px 10px 16px;border-radius:20px;background:var(--ambre-pale);border:1px solid var(--bord-ambre)}
.srv-action.rouge{background:var(--rouge-pale);border-color:var(--bord-rouge)}
.srv-action .pt{width:9px;height:9px}
.srv-action b{display:block;font-size:15px;font-weight:500;line-height:1.3;overflow-wrap:anywhere}
.srv-action small{display:block;font-size:13px;color:var(--t-ambre);line-height:1.35;overflow-wrap:anywhere}
.srv-action.rouge small{color:var(--t-rouge)}
#srv .btn[data-srv-act],#srv #srv-vitesse{flex:none;min-height:42px;padding:8px 14px;font-size:13.5px;display:inline-flex;align-items:center;gap:7px;white-space:nowrap}
.srv-action .btn{background:var(--noir);color:#fff;border-color:var(--noir)}
html.sombre .srv-action .btn{background:#EDEDEB;color:#141414;border-color:#EDEDEB}
#srv .btn .court{display:none}
@media(max-width:600px){#srv .srv-action .btn .long{display:none}#srv .srv-action .btn .court{display:inline}.srv-verdict{padding:16px}.srv-verdict>.txt>b{font-size:20px}}
/* deux colonnes sur grand écran */
.srv-grille{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,420px);gap:20px;align-items:start}
.srv-col{display:flex;flex-direction:column;gap:20px;min-width:0}
@media(max-width:1099px){.srv-grille{grid-template-columns:minmax(0,1fr)}}
/* 4 petits chiffres */
.srv-chiffres{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
.srv-ch{min-width:0;padding:2px 12px 2px 0;border-right:1px solid var(--trait)}
.srv-ch+.srv-ch{padding-left:12px}
.srv-ch:last-child{border-right:0}
.srv-ch span{display:block;font-size:12.5px;color:var(--gris)}
.srv-ch b{display:block;font-size:30px;font-weight:300;letter-spacing:-.02em;line-height:1.1;font-variant-numeric:tabular-nums;white-space:nowrap}
.srv-ch b small{font-size:13px;color:var(--gris);letter-spacing:0;margin-left:2px}
.srv-ch .barre{margin:6px 0}
.srv-ch .barre.vide-b{visibility:hidden}
.srv-ch em{display:block;font-style:normal;font-size:12px;line-height:1.3;color:var(--gris);overflow-wrap:anywhere}
@media(max-width:560px){.srv-ch .srv-pc{display:none}}
.srv-ch em.ambre{color:var(--t-ambre);font-weight:500}
@media(max-width:560px){.srv-ch{padding-right:7px}.srv-ch+.srv-ch{padding-left:8px}.srv-ch b{font-size:23px}.srv-ch b small{font-size:11px}.srv-ch span{font-size:11.5px}.srv-ch em{font-size:11px}}
@media(max-width:374px){.srv-ch b{font-size:20px}.srv-ch b small{font-size:10px}.srv-ch{padding-right:5px}.srv-ch+.srv-ch{padding-left:6px}}
/* petites courbes 7 jours */
.srv-sp{display:grid;grid-template-columns:92px minmax(0,1fr) 112px;gap:12px;align-items:center;padding:8px 0;border-top:1px solid var(--trait)}
.bloc-tete+.srv-sp{border-top:0;padding-top:0}
.srv-sp>span{font-size:14px}
.srv-sp svg{display:block;width:100%;height:40px;overflow:visible}
.srv-sp>small{font-size:12px;color:var(--gris);text-align:right;line-height:1.3}
.srv-sp>small b{display:block;font-size:14px;font-weight:400;color:var(--encre)}
@media(max-width:560px){.srv-sp{grid-template-columns:72px minmax(0,1fr) 92px;gap:10px}}
/* lignes repliables (Le reste, Qui consomme, Courbes en détail) */
.srv-pl{border-top:1px solid var(--trait)}
.bloc-tete+.srv-pl{border-top:0}
.srv-pl>summary{list-style:none;display:flex;align-items:center;gap:12px;min-height:52px;padding:6px 0;cursor:pointer;-webkit-tap-highlight-color:transparent}
.srv-pl>summary::-webkit-details-marker{display:none}
.srv-pl>summary:focus-visible{outline:2px solid var(--encre);outline-offset:2px;border-radius:8px}
.srv-pl>summary .txt{flex:1;min-width:0}
.srv-pl>summary b{display:block;font-size:15px;font-weight:500;line-height:1.25}
.srv-pl>summary .val{display:block;font-size:13px;color:var(--gris);line-height:1.35;overflow-wrap:anywhere}
.srv-pl>summary .chev{flex:none;display:grid;color:var(--gris2);transition:transform .2s}
.srv-pl[open]>summary .chev{transform:rotate(90deg)}
@media(hover:hover){.srv-pl>summary:hover b{text-decoration:underline;text-underline-offset:3px}}
.srv-pl .corps{padding:0 0 14px;display:flex;flex-direction:column;gap:8px;font-size:13.5px;color:var(--gris);line-height:1.45;min-width:0}
.srv-pl.avec-pt .corps{padding-left:20px}
.srv-pl .corps p{margin:0}
.srv-pl .corps>.btn{align-self:flex-start}
.srv-pl .corps .srv-note{margin:2px 0 0}
.srv-fort{font-weight:500;color:var(--encre)}
.srv-pl .corps .srv-seg{margin:0 0 6px;align-self:flex-start}
.srv-pl .corps .srv-courbes{color:var(--encre)}
.srv-place{display:flex;flex-direction:column}
.srv-place .srv-hb:first-child{border-top:0;padding-top:0}
.srv-pl .corps .srv-net{color:var(--encre)}
/* internet */
.srv-net{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.srv-net span{display:block;font-size:12px;color:var(--gris)}
.srv-net b{display:block;font-size:34px;font-weight:300;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1.1;margin-top:2px}
.srv-net b small{display:block;font-size:12px;color:var(--gris);letter-spacing:0}
/* barres horizontales */
.srv-hb{display:flex;flex-direction:column;gap:6px;min-height:40px;padding:9px 0;border:0;border-top:1px solid var(--trait);background:none;width:100%;text-align:left}
.bloc-tete+.srv-hb{border-top:0;padding-top:0}
button.srv-hb{cursor:pointer}
button.srv-hb:hover .srv-hb-l span{text-decoration:underline}
.srv-hb-l{display:flex;align-items:baseline;gap:10px;font-size:14px}
.srv-services{display:flex;flex-direction:column;gap:8px;margin:4px 0 10px}.srv-services .srv-hb-l{align-items:center;min-height:28px}.srv-services .srv-hb-l span{flex:1;min-width:0;overflow-wrap:anywhere}.srv-services .pt{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px;vertical-align:middle}
.srv-hb-l span{min-width:0;overflow-wrap:anywhere}
.srv-hb-l span small{color:var(--gris);font-size:12px;margin-left:6px}
.srv-hb-l b{margin-left:auto;font-weight:400;white-space:nowrap;font-variant-numeric:tabular-nums}
.srv-note{margin:10px 0 0;font-size:12.5px;color:var(--gris);line-height:1.45}
/* courbes */
.srv-seg{margin-left:auto;display:flex;gap:4px;background:var(--blanc);border:1px solid var(--trait);border-radius:999px;padding:3px}
.srv-seg button{min-height:40px;border:0;background:none;border-radius:999px;padding:10px 16px;font-size:14px;color:var(--gris)}
.srv-seg button[aria-pressed="true"]{background:var(--noir);color:#fff}
.srv-courbes{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:22px 18px}
.srv-courbe{min-width:0;container-type:inline-size}
.srv-c-tete{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 10px;margin-bottom:8px}
.srv-c-tete b{font-size:15px;font-weight:500}
.srv-c-tete span{font-size:12px;color:var(--gris)}
.srv-c-cadre{display:grid;grid-template-columns:34px minmax(0,1fr)}
.srv-c-y{position:relative;height:130px}
.srv-c-y span,.srv-c-x span{position:absolute;font-size:10.5px;color:var(--gris);white-space:nowrap;font-variant-numeric:tabular-nums}
.srv-c-y span{right:6px;transform:translateY(-50%)}
.srv-c-zone{position:relative;height:130px;touch-action:pan-y;cursor:crosshair}
.srv-c-zone svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.srv-c-x{position:relative;height:18px;margin-left:34px}
.srv-c-x span{top:4px;transform:translateX(-50%)}
@container (max-width:420px){.srv-c-x span.alt{display:none}}
.srv-c-fin,.srv-c-pt{position:absolute;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;border-radius:50%;background:var(--noir);border:2px solid #fff;box-sizing:content-box;pointer-events:none}
.srv-c-cur{position:absolute;top:0;bottom:0;width:1px;background:var(--noir);opacity:.35;display:none;pointer-events:none}
.srv-c-pt{display:none}
.srv-c-bulle{position:absolute;top:6px;transform:none;background:var(--noir);color:#fff;border-radius:10px;padding:5px 9px;font-size:12px;white-space:nowrap;display:none;pointer-events:none;z-index:2}
.srv-c-bulle b{font-weight:500;color:var(--citron);margin-right:5px}
/* fichiers */
.srv-fich{display:flex;flex-direction:column;gap:14px}
.srv-racines{display:flex;gap:6px;flex-wrap:wrap}
.srv-racines button{min-height:40px;border:1px solid var(--trait);background:var(--blanc);border-radius:999px;padding:8px 15px;font-size:14px}
.srv-racines button[aria-pressed="true"]{background:var(--noir);color:#fff;border-color:var(--encre)}
.srv-ariane{display:flex;align-items:center;gap:2px;overflow-x:auto;white-space:nowrap;scrollbar-width:none;font-size:16px;min-height:40px}
.srv-ariane::-webkit-scrollbar{display:none}
.srv-ariane button{flex:none;min-height:40px;border:0;background:none;padding:6px 5px;border-radius:9px}
.srv-ariane button:hover{background:var(--blanc)}
.srv-ariane button:last-child{font-weight:500}
.srv-ariane .retour{width:40px;height:40px;padding:0;border-radius:50%;background:var(--blanc);border:1px solid var(--trait);display:grid;place-items:center;margin-right:6px}
.srv-ariane i{flex:none;color:var(--gris2);font-style:normal}
.srv-barre{display:flex;gap:8px}
.srv-cherche{flex:1;min-width:0;position:relative;display:flex;align-items:center}
.srv-cherche>svg{position:absolute;left:16px;pointer-events:none;color:var(--gris)}
.srv-cherche input{width:100%;min-width:0;border:1px solid var(--trait);background:var(--blanc);border-radius:999px;padding:12px 46px;font-size:16px;-webkit-appearance:none;appearance:none}
.srv-cherche input:focus{outline:2px solid var(--encre);outline-offset:0}
.srv-cherche input::-webkit-search-cancel-button{display:none}
.srv-cherche .eff{position:absolute;right:4px;width:40px;height:40px;border-radius:50%;border:0;background:var(--fond);display:grid;place-items:center;padding:0}
.srv-btn-f{flex:none;display:flex;align-items:center;gap:8px;border:1px solid var(--trait);background:var(--blanc);border-radius:999px;padding:0 16px;font-size:15px}
.srv-btn-f[aria-pressed="true"]{background:var(--noir);color:#fff;border-color:var(--encre)}
.srv-btn-f em{font-style:normal;background:var(--citron);color:var(--sur-citron);border-radius:999px;font-size:11px;padding:1px 7px}
.srv-btn-f em:empty{display:none}
@media(max-width:480px){.srv-btn-f .lib{display:none}.srv-btn-f{padding:0 14px}}
.srv-panneau .ligne{display:flex;flex-direction:column;gap:6px}
.srv-panneau .ligne>span{font-size:13px;color:var(--gris)}
@media(min-width:900px){.srv-panneau .ligne{display:grid;grid-template-columns:120px minmax(0,1fr);align-items:center;gap:12px}}
.srv-panneau .choix button{padding:10px 14px;font-size:14px;min-height:40px}
.srv-pied{display:flex;justify-content:space-between;align-items:center;gap:8px}
.srv-lien{min-height:40px;border:0;background:none;padding:6px 2px;color:var(--gris);font-size:13px;text-decoration:underline;text-underline-offset:3px}
.srv-puces{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.srv-puces button:not(.srv-lien){min-height:36px;position:relative;border:0;background:var(--noir);color:#fff;border-radius:999px;padding:6px 8px 6px 13px;font-size:13px;display:inline-flex;align-items:center;gap:6px}
.srv-puces button:not(.srv-lien)::after{content:"";position:absolute;inset:-4px 0}
.srv-puces button:not(.srv-lien) span{width:18px;height:18px;border-radius:50%;background:rgba(255,255,255,.18);display:grid;place-items:center;font-size:10px}
.srv-meta{display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap;font-size:13px;color:var(--gris)}
.srv-meta .droite{min-height:40px;margin-left:auto;display:inline-flex;align-items:center;gap:6px;color:var(--encre);text-decoration:none;border:1px solid var(--trait);background:var(--blanc);border-radius:999px;padding:7px 13px}
.srv-tri-tel{display:none}
.srv-court{display:none}
.srv-chev{font-style:normal;color:var(--gris2);margin-left:4px}
@media(max-width:699px){.srv-fich > .petit{display:none}}  /* téléphone : la recherche des fichiers remonte (l'explication est dans l'aperçu) */
@media(max-width:699px){.srv-court{display:inline}}
@media(max-width:699px){.srv-meta .droite .lib{display:none}}
@media(max-width:699px){.srv-tri-tel{display:inline-flex}}
.srv-liste{background:var(--blanc);border:1px solid var(--trait);border-radius:22px;overflow:hidden}
.srv-liste.en-cours{opacity:.55}
.srv-l{display:grid;grid-template-columns:36px minmax(0,1fr) 92px 104px 104px;gap:12px;align-items:center;padding:9px 16px;border:0;border-top:1px solid var(--trait);background:none;width:100%;text-align:left;color:inherit}
.srv-l:first-child{border-top:0}
button.srv-l:hover{background:var(--blanc2)}
.srv-tete-l{background:var(--blanc2);padding:0 16px;font-size:12px;color:var(--gris)}
.srv-tete-l button{min-height:40px;border:0;background:none;padding:2px 0;font-size:12px;color:var(--gris);text-align:left;display:flex;align-items:center;gap:4px}
.srv-tete-l button[aria-pressed="true"]{color:var(--encre);font-weight:500}
.srv-tete-l .tai{justify-content:flex-end}
.srv-l .ic{width:36px;height:36px;border-radius:12px;background:var(--fond);display:grid;place-items:center}
.srv-l.dos .ic{background:var(--noir)}
.srv-l.secret .ic{background:var(--blanc2)}
.srv-l .nom{display:block;font-size:15px;line-height:1.3;overflow-wrap:anywhere}
.srv-l.secret .nom{color:var(--gris2)}
.srv-l .ou{display:block;font-size:12px;color:var(--gris);overflow-wrap:anywhere;direction:ltr}
.srv-l .srv-sous{display:none;font-size:12px;color:var(--gris)}
.srv-l .tai,.srv-l .dat{font-size:13px;color:var(--gris);font-variant-numeric:tabular-nums;white-space:nowrap}
.srv-l .tai{text-align:right;color:var(--encre)}
.srv-l .dat{padding-left:14px}
.srv-tete-l button:nth-child(4),.srv-tete-l button:nth-child(5){padding-left:14px}
.srv-attente{color:var(--gris2)}
@media(max-width:699px){
  .srv-l{grid-template-columns:36px minmax(0,1fr) auto;padding:9px 12px}
  .srv-l .dat,.srv-tete-l{display:none}
  .srv-l .srv-sous{display:block}
}
.srv-err{margin:0;color:var(--t-orange);font-size:14px}
/* aperçu et fenêtres */
.srv-ap-tete{display:flex;gap:12px;align-items:center}
.srv-ap-tete .ic{flex:none;width:50px;height:50px;border-radius:17px;background:var(--noir);display:grid;place-items:center}
.srv-ap-tete h3{font-size:19px;overflow-wrap:anywhere;line-height:1.2}
.srv-ap-tete p{margin:3px 0 0;font-size:12px;color:var(--gris);overflow-wrap:anywhere}
.srv-pre{margin:0;max-height:52vh;overflow:auto;background:var(--blanc);border:1px solid var(--trait);border-radius:16px;padding:12px 14px;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
.srv-img{display:block;max-width:100%;max-height:58vh;margin:0 auto;border-radius:16px;background:var(--blanc);border:1px solid var(--trait)}
.srv-pdf{width:100%;height:56vh;border:1px solid var(--trait);border-radius:16px;background:var(--blanc)}
.srv-avert{margin:0;display:flex;gap:9px;font-size:14px;line-height:1.4}
.srv-avert svg{flex:none;margin-top:1px}
.btn.srv-danger{background:#C2410C;color:#fff;border-color:#C2410C}
.srv-boutons{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
.srv-boutons .btn{display:inline-flex;align-items:center;gap:7px;text-decoration:none}
.srv-roue{flex:none;width:58px;height:58px;border-radius:50%;border:4px solid var(--trait);border-top-color:var(--encre);animation:tourne 1s linear infinite}
`;
  document.head.appendChild(st);
}

/* ---------- petites aides ---------- */
const P = {  // icônes propres à la section (trait 24×24, comme CK.IC)
  puce: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3"/>',
  memoire: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 10.5v3M11 10.5v3M15 10.5v3M6 17v2.5M18 17v2.5"/>',
  disque: '<ellipse cx="12" cy="6.5" rx="7.5" ry="3"/><path d="M4.5 6.5v11c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-11M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3"/>',
  reseau: '<path d="M8 4v15M4.5 15.5 8 19l3.5-3.5M16 20V5M12.5 8.5 16 5l3.5 3.5"/>',
  dossier: '<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
  fichier: '<path d="M6.5 3.5h7l4 4v12a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z"/><path d="M13.5 3.5v4h4M8.5 12.5h7M8.5 16h5"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17.5 5-4.5 4 3.5 3-2.5 4 3.5"/>',
  cadenas: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2.5"/>',
  loupe: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  filtres: '<path d="M4 6.5h16M7 12h10M10 17.5h4"/>',
  croix: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  retour: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  telecharger: '<path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14"/>',
  attention: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2h.01"/>',
  ouvrir: '<path d="M7 17 17 7M9 7h8v8"/>',
  lien: '<path d="M9 7H6.5A2.5 2.5 0 0 0 4 9.5v8A2.5 2.5 0 0 0 6.5 20h8a2.5 2.5 0 0 0 2.5-2.5V15M13 4h7v7M20 4l-9 9"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  balai: '<path d="M14 4 9.5 12.5M6 13h8l1 7H5z"/><path d="M8 16.5v3.5M11 16.5v3.5"/>',
  vitesse: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="m12 16 4-5"/>',
};
const ic = (nom, taille = 20, couleur = "currentColor", epais = 1.7) => P[nom]
  ? `<svg width="${taille}" height="${taille}" viewBox="0 0 24 24" fill="none" stroke="${couleur}" stroke-width="${epais}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[nom]}</svg>`
  : CK.svg(nom, taille, couleur, epais);
const virgule = x => String(x).replace(".", ",");
const go = o => virgule((o / 1e9).toFixed(o >= 1e10 ? 0 : 1)) + " Go";
const mo = o => o == null ? "—" : o >= 1e9 ? virgule((o / 1e9).toFixed(1)) + " Go" : o >= 1e6 ? Math.round(o / 1e6) + " Mo" : o >= 1e3 ? Math.round(o / 1e3) + " ko" : o + " o";
function duree(s){
  const j = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), mn = Math.floor(s % 3600 / 60);
  return j ? `${j} j ${h} h` : h ? `${h} h ${mn} min` : `${mn} min`;
}
const heure = t => { const d = new Date(t * 1000); return d.getHours() + "h" + String(d.getMinutes()).padStart(2, "0"); };
const jourCourt = t => new Date(t * 1000).toLocaleDateString("fr-FR", {weekday: "short", day: "numeric"}).replace(".", "");
// date courte d'un fichier : « auj. 20h12 », « hier 9h05 », « 18/10 », « 18/10/25 » (autre année)
function fDate(t){
  if(!t) return "—";
  const d = new Date(t * 1000), n = new Date(), hier = new Date(n.getTime() - 864e5);
  if(d.toDateString() === n.toDateString()) return "auj. " + heure(t);
  if(d.toDateString() === hier.toDateString()) return "hier " + heure(t);
  const jm = d.getDate() + "/" + String(d.getMonth() + 1).padStart(2, "0");
  return d.getFullYear() === n.getFullYear() ? jm : jm + "/" + String(d.getFullYear()).slice(2);
}
// « redémarrer », « Redemarrer », « REDÉMARRER » : pareil (accents et majuscules ignorés, comme le serveur)
const normNom = s => String(s).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().split(/\s+/).join(" ");
// débit : [« 12,4 », « Mbit/s »] ou [« 820 », « kbit/s »]
const debit = b => b == null ? ["—", ""] : b >= 1e6 ? [virgule((b / 1e6).toFixed(b >= 1e7 ? 0 : 1)), "Mbit/s"] : [String(Math.round(b / 1e3)), "kbit/s"];
const niveau = p => p >= 90 ? "#C2410C" : p >= 75 ? "#D69E2E" : "";  // en alerte seulement ; sinon la couleur des barres (citron en sombre, P7)
const TONS = {vert: "#7FA61E", gris: "#9C9893", ambre: "#D69E2E", rouge: "#C2410C"};
const lienF = (route, c) => "fichiers" + route + "?chemin=" + encodeURIComponent(c);
const lireLS = (k, d) => { try{ return localStorage.getItem(k) || d; }catch(e){ return d; } };
const ecrireLS = (k, v) => { try{ localStorage.setItem(k, v); }catch(e){} };

/* ---------- état de la section (gardé quand le Cockpit se redessine toutes les minutes) ---------- */
let ONGLET = "sante", PERIODE = "jour", FOCUS = null;
const EN_COURS = {vitesse: 0, sauvegarde: 0};  // boutons occupés jusqu'à…
const FILTRE_VIDE = {q: "", type: "", taille: "", modif: "", acces: "", partout: false};
const F = {chemin: lireLS("fich-chemin", "/root"), liste: null, tailles: {}, filtre: {...FILTRE_VIDE}, tri: "nom", sens: "asc",
  panneau: false, menuTri: false, res: null, cherche: false, erreurRech: "", erreur: "", charge: false, demande: null, attente: 0};
// choix du panneau Filtres : [clé, libellé, puis valeurs envoyées au serveur]
const CHOIX = {
  partout: {titre: "Chercher dans", choix: [[false, "Ce dossier"], [true, "Tout le serveur"]]},
  type: {titre: "Type", choix: [["", "Tout"], ["f", "Fichiers"], ["d", "Dossiers"]]},
  taille: {titre: "Taille", choix: [["", "Toutes"], ["-100k", "< 100 ko", null, 1e5], ["+1M", "> 1 Mo", 1e6], ["+10M", "> 10 Mo", 1e7], ["+100M", "> 100 Mo", 1e8], ["+1G", "> 1 Go", 1e9]]},
  // [clé, libellé, il y a plus de N jours, il y a moins de N jours]
  modif: {titre: "Modifié", choix: [["", "Peu importe"], ["1", "Aujourd'hui", null, 1], ["7", "7 derniers jours", null, 7], ["30", "30 derniers jours", null, 30],
    ["365", "Moins d'un an", null, 365], ["+30", "Plus d'un mois", 30], ["+365", "Plus d'un an", 365]]},
};
CHOIX.acces = {titre: "Utilisé", choix: CHOIX.modif.choix};
const CLES_F = ["partout", "type", "taille", "modif", "acces"];
const COLONNES = [["nom", "Nom"], ["taille", "Taille"], ["modif", "Modifié"], ["acces", "Utilisé"]];
const choixF = k => CHOIX[k].choix.find(c => c[0] === F.filtre[k]) || CHOIX[k].choix[0];
const filtresActifs = () => CLES_F.filter(k => F.filtre[k]);
const rechercheActive = () => !!(F.filtre.q.trim() || ["type", "taille", "modif", "acces"].some(k => F.filtre[k]));
const fleche = () => F.sens === "asc" ? "↑" : "↓";

/* ---------- vue ---------- */
function rendre(){
  // garde le champ actif (la recherche) quand le Cockpit redessine la page
  const a = document.activeElement;
  if(a && a.id && a.closest && a.closest("#srv")) FOCUS = {id: a.id, s: a.selectionStart, e: a.selectionEnd};
  const D = CK.DATA, m = D?.machine;
  const alertes = m ? aFaire(m).length : 0;
  const onglets = [["sante", "Santé", "coeur", alertes], ["fichiers", "Fichiers", "dossier", 0]];
  return `<div id="srv">
    <div class="srv-entete"><h1>Ton VPS</h1></div>
    <div class="tabs srv-tabs" role="tablist" aria-label="VPS">${onglets.map(([k, l, i, n]) =>
      `<button role="tab" data-srv-onglet="${k}" aria-selected="${ONGLET === k}">${ic(i, 16)}${l}${n ? ` <em class="alerte" title="${n} chose${n > 1 ? "s" : ""} à faire">${n}</em>` : ""}</button>`).join("")}</div>
    ${ONGLET === "fichiers" ? vueFichiers() : vueEtat(m, D)}
  </div>`;
}

/* ---------- état du serveur ----------
   12/11 (maquette validée, « d'abord ce qu'il y a à faire ») : en haut une seule ligne, « Rien à faire »
   ou les actions à faire avec leur bouton ; puis 4 petits chiffres, « Qui consomme », les 7 derniers jours, et « Le reste » :
   une ligne d'une phrase par élément, qui s'ouvre au toucher sur le détail d'avant (rien n'a disparu, boutons compris). */
const OUVERTS = new Set();  // lignes dépliées, gardées quand le Cockpit redessine la page (toutes les minutes)
const memPctDe = m => m.mem_total ? 100 * (1 - m.mem_dispo / m.mem_total) : null;
const dqPctDe = m => m.disque_total ? 100 * m.disque_utilise / m.disque_total : null;
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
// ce qui se recrée tout seul (caches, restes Docker) : lignes lisibles et total en octets
function recuperable(m){
  const d = m.dossiers || {};
  const caches = (d.caches || []).filter(x => x[1] > 50e6), docker = (d.docker || []).filter(x => /^[\d.]+\s*[kMG]?B/.test(x.recuperable || "") && !/^0B/.test(x.recuperable));
  const fr = x => String(x).replace(/(\d)\.(\d)/g, "$1,$2").replace(/\s*([kMG]?)B\b/g, (_, u) => " " + ({k: "ko", M: "Mo", G: "Go"}[u] || "o")).replace(/%/g, " %");
  const octets = x => { const r = /^([\d.]+)\s*([kMG]?)B/.exec(x || ""); return r ? r[1] * ({k: 1e3, M: 1e6, G: 1e9}[r[2]] || 1) : 0; };
  return {lignes: [...caches.map(([c, t]) => esc(c) + " " + go(t)), ...docker.map(x => "Docker " + esc(String(x.type).toLowerCase()) + " " + esc(fr(x.recuperable)))],
    total: caches.reduce((a, x) => a + x[1], 0) + docker.reduce((a, x) => a + octets(x.recuperable), 0)};
}
// bouton d'action (data-srv-act : panne, menage, redem, sauve, claude) ; plusieurs boutons peuvent faire la même chose
function boutonAct(act, cle){
  const B = {panne: ["etincelle", "Demander à Claude", "Claude"], claude: ["etincelle", "Demander à Claude", "Claude"], menage: ["balai", "Faire le ménage", "Ménage"],
    redem: ["boucle", "Redémarrer…", "Redémarrer…"], sauve: ["nuage", "Sauvegarder maintenant", "Sauvegarder"]}[act];
  const occ = act === "sauve" && Date.now() < EN_COURS.sauvegarde;
  return `<button class="btn" data-srv-act="${act}"${cle ? ` data-srv-cle="${cle}"` : ""} ${occ ? "disabled" : ""}>${ic(B[0], 15)}<span class="long">${occ ? "Sauvegarde…" : B[1]}</span><span class="court">${occ ? "…" : B[2]}</span></button>`;
}
// une mise à jour de sécurité programmée (installation automatique du matin) n'est pas « à faire »
const majAFaire = mj => mj.a_faire ?? mj.securite ?? 0;
const majPrevue = mj => mj.prevue ? `prévue ${new Date(mj.prevue * 1000).toDateString() === new Date().toDateString() ? "aujourd'hui" : "demain"} vers ${heure(mj.prevue)}` : "";
// tout ce qui demande une action, du plus urgent au moins urgent : {ton, titre, sous, act, cle}
function aFaire(m){
  const r = [], now = Date.now() / 1000, ech = m.echecs || [], mj = m.maj || {};
  const memP = memPctDe(m), dqP = dqPctDe(m), j = m.disque_plein_jours;
  if(ech.length) r.push({ton: "rouge", titre: (ech.length > 1 ? "Services en panne : " : "Service en panne : ") + ech.map(esc).join(", "), sous: "arrêté : Claude peut regarder pourquoi et le relancer", act: "panne"});
  if(memP != null && memP >= 90) r.push({ton: "rouge", titre: `Mémoire saturée (${Math.round(memP)} %)`, sous: m.conso?.[0] ? `${esc(m.conso[0][0])} en tête (${mo(m.conso[0][1])})` : "", act: "claude", cle: "memoire"});
  if((dqP != null && dqP >= 85) || (j != null && j < 14)){
    // 29/12 : la ligne dit ce qui compte (place libre, quand ce sera plein) ; les caches jetables sont dans la consigne du bouton Ménage
    r.push({ton: dqP >= 85 ? "rouge" : "ambre", titre: dqP >= 85 ? `Disque presque plein (${Math.round(dqP)} %)` : `Disque plein dans ~${j} j`,
      sous: `${go(m.disque_libre)} libres${dqP >= 85 && j != null && j <= 730 ? ` · plein dans ~${j > 60 ? Math.round(j / 30) + " mois" : j + " j"}` : ""}`, act: "menage"});
  }
  const ko = (m.services || []).filter(x => !x.ok && !ech.includes(x.nom) && !ech.includes(x.nom + ".service"));
  if(ko.length) r.push({ton: "rouge", titre: (ko.length > 1 ? "Services arrêtés : " : "Service arrêté : ") + ko.map(x => esc(x.nom)).join(", "), sous: "Claude peut regarder pourquoi et le relancer", act: "claude", cle: "services"});
  if(m.redemarrage) r.push({ton: "ambre", titre: "Redémarrage nécessaire", sous: "après une mise à jour · tout est coupé ~1 min", act: "redem"});
  if(majAFaire(mj)) r.push({ton: "ambre", titre: pluriel(majAFaire(mj), "mise") + " à jour de sécurité", sous: mj.a_faire != null ? "l'installation automatique ne l'a pas faite" : `${mj.total} en attente en tout`, act: "claude", cle: "maj"});
  // sauvegarde (seulement si elle a été activée) : ratée, ou plus de 30 h sans réussite
  const sv = m.sauvegarde_option;
  if(sv?.active && (sv.erreur || !sv.le || now - sv.le >= 30 * 3600))
    r.push({ton: sv.erreur ? "rouge" : "ambre", titre: sv.erreur ? "Sauvegarde ratée" : "Sauvegarde en retard",
      sous: sv.erreur ? esc(sv.erreur) : sv.le ? "dernière " + CK.depuis(sv.le) : "jamais faite", act: "sauve"});
  if(m.conteneurs && m.conteneurs.en_marche < m.conteneurs.total){
    const n = m.conteneurs.total - m.conteneurs.en_marche;
    r.push({ton: "ambre", titre: `Docker : ${pluriel(n, "conteneur")} ${n > 1 ? "arrêtés" : "arrêté"}`, sous: `${m.conteneurs.en_marche} / ${m.conteneurs.total} en marche`, act: "claude", cle: "docker"});
  }
  return r;
}
function vueEtat(m, D){
  if(!D) return `<p class="vide">Chargement…</p>`;
  if(!m) return `<section class="bloc verre"><p class="vide" style="margin:0">Premières mesures dans 5 minutes.</p></section>`;
  return `${verdict(m, D)}
    <div class="srv-grille">
      <div class="srv-col">${blocChiffres(m)}${blocMemoire(m)}${blocSemaine(m)}</div>
      <div class="srv-col">${blocReste(m)}</div>
    </div>`;
}
// la seule chose à lire en arrivant : « Rien à faire », ou les actions avec leur bouton
function verdict(m, D){
  const l = aFaire(m), quand = "vérifié " + CK.depuis(D.genere);
  if(!l.length){
    const mj = m.maj || {}, j = m.disque_plein_jours, sv = m.services || [];
    const c = m.conteneurs, so = m.sauvegarde_option;
    const ok = ["aucune panne", sv.length ? `services ${sv.filter(x => x.ok).length}/${sv.length}` : "", c ? `Docker ${c.en_marche}/${c.total}` : "",
      so?.active && so.le ? "sauvegarde faite" : "",
      mj.total ? `${pluriel(mj.total, "mise")} à jour ${majPrevue(mj) || "sans urgence"}` : mj.total === 0 ? "système à jour" : "",
      j == null ? "" : j > 730 ? "disque stable" : `disque plein dans ~${j > 60 ? Math.round(j / 30) + " mois" : j + " j"}`].filter(Boolean).join(" · ");
    return `<section class="bloc verre srv-verdict" aria-label="État du serveur"><span class="pt" style="background:${TONS.vert}"></span>
      <span class="txt"><b>Rien à faire · tout va bien</b><small>${esc(quand)} · ${esc(ok)}</small></span></section>`;
  }
  return `<section class="bloc verre srv-verdict a-faire" aria-label="À faire sur le serveur">
    <p class="srv-v-tete"><b>${l.length > 1 ? l.length + " choses à faire" : "Une chose à faire"}</b> · ${esc(quand)}</p>
    ${l.map(a => `<div class="srv-action ${a.ton}"><span class="pt" style="background:${TONS[a.ton]}"></span>
      <span class="txt"><b>${a.titre}</b>${a.sous ? `<small>${a.sous}</small>` : ""}</span>${boutonAct(a.act, a.cle)}</div>`).join("")}
  </section>`;
}
// 4 petits chiffres : processeur, mémoire, disque (+ plein dans ~N j), réseau
function blocChiffres(m){
  const memP = memPctDe(m), ch = m.charge || [], j = m.disque_plein_jours;
  const dqTotal = m.disque_total || 0, dqLibre = m.disque_libre || 0;
  const dqT = dqTotal ? 100 * (m.disque_utilise || 0) / dqTotal : null;
  const net = m.reseau || {}, [dIn, uIn] = debit(net.entrant_bits), [dOut, uOut] = debit(net.sortant_bits);
  const barre = p => `<div class="barre" role="img" aria-label="${Math.round(p)} %"><div style="width:${Math.min(100, Math.max(1, p))}%${niveau(p) ? ";background:" + niveau(p) : ""}"></div></div>`;
  const plein = j == null ? "" : j > 730 ? "<em>stable</em>" : `<em class="${j < 30 ? "ambre" : ""}">plein dans ~${j > 60 ? Math.round(j / 30) + " mois" : j + " j"}</em>`;
  const ch1 = (lib, val, unite, pct, notes) => `<div class="srv-ch"><span>${lib}</span><b>${val}<small>${unite}</small></b>${pct == null ? '<div class="barre vide-b"></div>' : barre(pct)}${notes}</div>`;
  return `<section class="bloc verre" aria-label="En chiffres"><div class="bloc-tete"><h2>En chiffres</h2><span class="petit">maintenant</span></div>
    <div class="srv-chiffres">
      ${ch1("Processeur", m.cpu == null ? "—" : Math.round(m.cpu), "%", m.cpu, `<em>${m.coeurs || "?"} cœurs${ch.length ? " · charge " + virgule(Number(ch[0]).toFixed(2)) : ""}</em>`)}
      ${ch1("Mémoire", memP == null ? "—" : Math.round(memP), "%", memP, `<em>${go(m.mem_dispo)} libres<span class="srv-pc"> sur ${go(m.mem_total)}</span></em>`)}
      ${ch1("Disque", dqT == null ? "—" : Math.round(dqT), "%", dqT, `${plein}<em>${go(dqLibre)} libres<span class="srv-pc"> sur ${go(dqTotal)}</span></em>`)}
      ${ch1("Réseau", dIn, uIn, null, `<em>reçus · ↑ ${dOut} ${uOut}<span class="srv-pc"> envoyés</span></em><em class="srv-pc">moyenne sur 5 min</em>`)}
    </div></section>`;
}
// qui consomme la mémoire : les 5 premiers, le reste replié
function blocMemoire(m){
  const conso = m.conso || [], tot = m.mem_total || conso[0]?.[1] || 1;
  const ligne = ([n, v]) => `<div class="srv-hb"><div class="srv-hb-l"><span>${esc(n)}</span><b>${mo(v)}</b></div><div class="barre"><div style="width:${Math.max(1, 100 * v / tot)}%"></div></div></div>`;
  const note = `<p class="srv-note">Barres à l'échelle de toute la mémoire (${go(m.mem_total)}).</p>`;
  return `<section class="bloc verre" aria-label="Qui consomme la mémoire"><div class="bloc-tete"><h2>Qui consomme</h2><span class="petit">mémoire, sur ${go(m.mem_total)}</span></div>
    ${!conso.length ? `<p class="vide" style="margin:0">Pas encore mesuré.</p>` : conso.slice(0, 5).map(ligne).join("")
      + (conso.length > 5 ? pliable("conso", null, conso.length - 5 > 1 ? `${conso.length - 5} autres` : "1 autre", conso.slice(5).map(([n, v]) => esc(n) + " " + mo(v)).join(" · "),
        conso.slice(5).map(ligne).join("") + note) : note)}
  </section>`;
}
// 7 derniers jours en petites courbes (si les mesures existent) ; les grandes courbes d'avant, repliées dessous
function blocSemaine(m){
  const sem = m.semaine || [];
  const spark = cle => {
    const pts = sem.filter(p => p[cle] != null && p.t);
    if(pts.length < 2) return null;
    const W = 300, H = 40, t0 = pts[0].t, dt = Math.max(1, pts[pts.length - 1].t - t0);
    const d = pts.map((p, i) => (i ? "L" : "M") + ((p.t - t0) / dt * W).toFixed(1) + " " + (H - Math.max(0, Math.min(100, p[cle])) / 100 * H).toFixed(1)).join("");
    return {svg: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${W}" y1="${H}" y2="${H}" stroke="var(--trait)" vector-effect="non-scaling-stroke"/>
      <path d="${d} L${W} ${H} L0 ${H}Z" fill="var(--citron)" fill-opacity=".14"/><path d="${d}" fill="none" stroke="var(--citron)" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`,
      v: pts.map(p => p[cle])};
  };
  const moy = v => Math.round(v.reduce((a, b) => a + b, 0) / v.length);
  const lignes = [["cpu", "Processeur"], ["mem", "Mémoire"], ["disque", "Disque"]].map(([k, lib]) => {
    const s = spark(k); if(!s) return "";
    const droite = k === "disque" ? `<b>${Math.round(s.v[0])} → ${Math.round(s.v[s.v.length - 1])} %</b>${(d => (d >= 0 ? "+" : "") + d)(Math.round(s.v[s.v.length - 1] - s.v[0]))} pts en 7 j`
      : `<b>moy. ${moy(s.v)} %</b>max ${Math.round(Math.max(...s.v))} %`;
    return `<div class="srv-sp" role="img" aria-label="${lib} sur 7 jours"><span>${lib}</span>${s.svg}<small>${droite}</small></div>`;
  }).join("");
  const detail = `<div class="srv-seg" role="group" aria-label="Période">${[["jour", "24 h"], ["semaine", "7 jours"]].map(([k, l]) => `<button data-srv-periode="${k}" aria-pressed="${PERIODE === k}">${l}</button>`).join("")}</div>
    <div class="srv-courbes">${[["cpu", "Processeur"], ["mem", "Mémoire"], ["disque", "Disque"]].map(([k, t]) => courbe(PERIODE === "jour" ? m.jour : m.semaine, k, t)).join("")}</div>
    <p class="srv-note">Touche ou survole une courbe pour lire la valeur à une heure donnée.</p>`;
  const debut = sem.find(p => p.t)?.t;
  return `<section class="bloc verre" aria-label="7 derniers jours"><div class="bloc-tete"><h2>${lignes ? "7 derniers jours" : "Évolution"}</h2>${lignes && debut ? `<span class="petit">${new Date(debut * 1000).toLocaleDateString("fr-FR", {day: "2-digit", month: "2-digit"})} → aujourd'hui</span>` : ""}</div>
    ${lignes}${pliable("courbes", null, "Courbes en détail", "24 h ou 7 jours, valeur à l'heure près au toucher", detail)}</section>`;
}
// une ligne repliable : point de couleur (ou rien), titre, une phrase ; le détail s'ouvre au toucher
function pliable(cle, ton, titre, phrase, corps){
  return `<details class="srv-pl${ton ? " avec-pt" : ""}" data-srv-pl="${cle}"${OUVERTS.has(cle) ? " open" : ""}><summary>${ton ? `<span class="pt" style="background:${TONS[ton]}" title="${ton}"></span>` : ""}
    <span class="txt"><b>${titre}</b>${phrase ? `<span class="val">${phrase}</span>` : ""}</span><span class="chev" aria-hidden="true">${ic("chev", 18)}</span></summary>
    <div class="corps">${corps}</div></details>`;
}
// « Le reste » : mises à jour, redémarrage, pannes, services du Cockpit, trafic, la machine
function blocReste(m){
  const mj = m.maj || {}, ech = m.echecs || [], now = Date.now() / 1000, L = [];
  if(mj.total != null) L.push(pliable("maj", majAFaire(mj) ? "ambre" : mj.total ? "gris" : "vert", "Mises à jour du système",
    (mj.total ? `${mj.total} en attente${majPrevue(mj) ? ", " + majPrevue(mj) : mj.securite ? `, dont ${mj.securite} de sécurité` : ", sans urgence"}` : "tout est à jour") + (mj.t ? " · vérifié à " + heure(mj.t) : ""),
    `<p>${mj.total ? `${pluriel(mj.total, "mise")} à jour en attente${mj.securite ? `, dont ${mj.securite} de sécurité` : " (aucune de sécurité)"}.${majPrevue(mj) ? ` Installation automatique ${majPrevue(mj)}, rien à faire.` : ""}` : "Rien en attente, aucune mise à jour de sécurité."}${mj.t ? ` Vérifié ${esc(CK.depuis(mj.t))}.` : ""}</p>
     ${majAFaire(mj) ? boutonAct("claude", "maj") : ""}`));
  L.push(pliable("redem", m.redemarrage ? "ambre" : "vert", "Redémarrage", m.redemarrage ? "nécessaire (après une mise à jour)" : "pas nécessaire",
    `<p>${m.redemarrage ? "Une mise à jour demande de redémarrer le serveur." : "À faire seulement si quelque chose est bloqué."} Il faut taper « redémarrer » pour confirmer ; tout est coupé environ 1 minute.</p>${boutonAct("redem")}`));
  L.push(pliable("pannes", ech.length ? "rouge" : "vert", "Services en panne", ech.length ? ech.map(esc).join(", ") : "aucun",
    ech.length ? `<p>${ech.length > 1 ? "Ces services sont arrêtés" : "Ce service est arrêté"} : ${ech.map(esc).join(", ")}. Claude peut lire son journal, le réparer et le relancer.</p>${boutonAct("panne")}`
      : `<p>Aucun service en échec. Si un service tombe, il remonte tout en haut de la page avec « Demander à Claude ».</p>`));
  const sv = m.services || [];
  if(sv.length) L.push(pliable("services", sv.some(x => !x.ok) ? "rouge" : "vert", "Services du Cockpit", `${sv.filter(x => x.ok).length} / ${sv.length} en marche`,
    `<div class="srv-services">${sv.map(x => `<div class="srv-hb-l"><span><i class="pt" style="background:${TONS[x.ok ? "vert" : "rouge"]}" aria-hidden="true"></i> ${esc(x.nom)}</span><b>${esc(x.ok ? (x.memoire ? mo(x.memoire) : "en marche") : x.etat || "arrêté")}</b></div>`).join("")}</div>
     ${sv.some(x => !x.ok) ? boutonAct("claude", "services") : ""}`));
  if(m.conteneurs){
    const c = m.conteneurs, p = c.ponctuels || [], s = p.length > 1 ? "s" : "";
    L.push(pliable("docker", c.en_marche < c.total ? "ambre" : "vert", "Conteneurs Docker", `${c.en_marche} / ${c.total} en marche`,
      `<p>${c.en_marche} / ${c.total} en marche${p.length ? ` · + ${p.length} tâche${s} ponctuelle${s} terminée${s} normalement (${p.map(esc).join(", ")})` : ""}.</p>
       ${c.en_marche < c.total ? boutonAct("claude", "docker") : ""}`));
  }
  L.push(blocSauvegarde(m, now));
  const v = m.vitesse || [], dv = v[v.length - 1];
  L.push(pliable("internet", "gris", "Internet", dv ? `↓ ${dv.descendant_mbits ?? "—"} · ↑ ${dv.montant_mbits ?? "—"} Mbit/s · ${dv.latence_ms == null ? "—" : virgule(dv.latence_ms)} ms` : "pas encore mesuré", blocInternet(m)));
  if(m.trafic) L.push(pliable("trafic", "gris", "Trafic Internet", `aujourd'hui ↓ ${go(m.trafic.jour[0])} ↑ ${go(m.trafic.jour[1])}`,
    `<p>Aujourd'hui : ↓ ${go(m.trafic.jour[0])} reçus · ↑ ${go(m.trafic.jour[1])} envoyés.</p><p>Ce mois : ↓ ${go(m.trafic.mois[0])} · ↑ ${go(m.trafic.mois[1])}.</p>`));
  const d = m.dossiers, tete = d ? [...(d.root || []), ...(d.opt || [])].sort((a, b) => b[1] - a[1])[0] : null, rec = d ? recuperable(m) : null;
  L.push(pliable("place", "gris", "Ce qui prend de la place", !d ? "premier calcul cette nuit" : (tete ? `${esc(tete[0])} en tête (${go(tete[1])})` : "") + (rec.total ? ` · ${go(rec.total)} récupérables` : ""), blocPlace(m)));
  if(m.coeurs) L.push(pliable("offre", "gris", "Ton serveur", [m.coeurs + " cœurs", m.mem_total ? go(m.mem_total) : ""].filter(Boolean).join(" · "), bandeau(m)));
  return `<section class="bloc verre" aria-label="Le reste"><div class="bloc-tete"><h2>Le reste</h2><span class="petit">touche une ligne</span></div>${L.join("")}</section>`;
}
// détail de « Ton serveur » : la machine et depuis quand elle tourne
function bandeau(m){
  const enLigne = m.demarre ? duree(Date.now() / 1000 - m.demarre) : null;
  return `<p>${[m.coeurs ? m.coeurs + " cœurs" : "", m.mem_total ? go(m.mem_total) + " de mémoire" : "", m.disque_total ? go(m.disque_total) + " de disque" : ""].filter(Boolean).join(" · ")}</p>
    ${enLigne ? `<p>En ligne depuis ${enLigne}.</p>` : ""}`;
}
function blocInternet(m){
  const v = m.vitesse || [], dv = v[v.length - 1], sem = v.filter(x => x.t > Date.now() / 1000 - 7 * 86400);
  const moy = k => { const l = sem.map(x => x[k]).filter(x => x != null); return l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : "—"; };
  const occ = Date.now() < EN_COURS.vitesse;
  const corps = dv ? `<div class="srv-net">
      <div><span>Téléchargement</span><b>${dv.descendant_mbits ?? "—"}<small>Mbit/s</small></b></div>
      <div><span>Envoi</span><b>${dv.montant_mbits ?? "—"}<small>Mbit/s</small></b></div>
      <div><span>Latence</span><b>${dv.latence_ms == null ? "—" : virgule(dv.latence_ms)}<small>ms</small></b></div></div>
    <p>Mesuré ${esc(CK.depuis(dv.t))} (toutes les 6 h)${sem.length > 1 ? `. Moyenne sur 7 jours : ↓ ${moy("descendant_mbits")} · ↑ ${moy("montant_mbits")} Mbit/s · ${moy("latence_ms")} ms` : ""}.</p>`
    : `<p>Pas encore mesuré.</p>`;
  return corps + `<button class="btn" id="srv-vitesse" ${occ ? "disabled" : ""}>${ic("vitesse", 15)}<span>${occ ? "Mesure en cours…" : "Mesurer maintenant"}</span></button>`;
}
function blocPlace(m){
  const d = m.dossiers;
  if(!d) return `<p>Premier calcul cette nuit (vers 5 h 15).</p>`;
  const lignes = [...(d.root || []), ...(d.opt || [])].sort((a, b) => b[1] - a[1]).slice(0, 12), max = lignes[0]?.[1] || 1;
  const recup = recuperable(m).lignes;
  return `<div class="srv-place">${lignes.map(([c, t]) => `<button class="srv-hb" data-srv-dossier="${esc(c)}" title="Ouvrir ${esc(c)} dans Fichiers">
      <div class="srv-hb-l"><span>${esc(c)}</span><b>${go(t)} <i class="srv-chev" aria-hidden="true">›</i></b></div>
      <div class="barre"><div style="width:${Math.max(1, 100 * t / max)}%"></div></div></button>`).join("")}</div>
    ${recup.length ? `<p><b class="srv-fort">Récupérable sans rien perdre</b> (se recrée tout seul) : ${recup.join(" · ")}.</p>` : ""}
    <p>Les 12 plus gros dossiers de /root et /opt, calculés ${esc(CK.depuis(d.le))} (une fois par jour). Touche une ligne pour l'ouvrir dans Fichiers.</p>`;
}
// sauvegarde chiffrée vers Google Drive : option, activée par cockpit/sauvegarde/activer.sh (Claude le lance à la demande)
function blocSauvegarde(m, now){
  const s = m.sauvegarde_option || {};
  if(!s.active) return pliable("sauve", "gris", "Sauvegarde", "pas activée",
    `<p>Pas activée. Elle envoie chaque nuit une copie chiffrée du serveur dans ton Google Drive (seul ce qui a changé part ; 14 jours, 8 semaines et 6 mois gardés).</p>
     <p>Pour l'activer, demande à Claude de lancer <b class="srv-fort">cockpit/sauvegarde/activer.sh</b> : il te guide pas à pas (environ 10 minutes, compte Google à toi).</p>
     <button class="btn" data-srv-act="activer"><span>${ic("etincelle", 15)}</span><span class="long">Activer avec Claude</span><span class="court">Activer</span></button>`);
  const ton = s.erreur ? "rouge" : s.le && now - s.le < 30 * 3600 ? "vert" : "ambre";
  const quand = t => new Date(t * 1000).toLocaleString("fr-FR", {weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit"});
  return pliable("sauve", ton, "Sauvegarde vers Google Drive", (s.le ? "faite " + CK.depuis(s.le) : "jamais faite") + (s.erreur ? " · dernier essai raté" : ""),
    `<p>Chaque nuit vers 3 h 30, chiffrée.${s.le ? ` Dernière : ${esc(CK.depuis(s.le))} (${quand(s.le)})${s.taille ? `, ${esc(s.taille)} sur le Drive` : ""}.` : ""}</p>
     ${s.erreur ? `<p class="srv-err">Dernier essai raté : ${esc(s.erreur)}</p>` : ""}${boutonAct("sauve")}`);
}
// une courbe 0-100 % à l'échelle : axe des % à gauche, heures (24 h) ou jours (7 jours) en bas, valeur au toucher
function courbe(pts, cle, titre){
  const ok = (pts || []).filter(p => p[cle] != null && p.t);
  if(ok.length < 2) return `<div class="srv-courbe"><div class="srv-c-tete"><b>${titre}</b></div><p class="vide" style="margin:0">Pas encore assez de mesures.</p></div>`;
  const W = 600, H = 130, t0 = ok[0].t, t1 = ok[ok.length - 1].t, dt = Math.max(1, t1 - t0);
  const x = t => (t - t0) / dt * W, y = v => H - Math.max(0, Math.min(100, v)) / 100 * H;
  const ligne = ok.map((p, i) => (i ? "L" : "M") + x(p.t).toFixed(1) + " " + y(p[cle]).toFixed(1)).join("");
  const dernier = ok[ok.length - 1][cle], maxi = Math.max(...ok.map(p => p[cle]));
  // repères du bas : toutes les 6 h (24 h) ou chaque minuit (7 jours)
  const reperes = [], d = new Date(t0 * 1000);
  d.setMinutes(0, 0, 0);
  if(PERIODE === "jour"){ do d.setHours(d.getHours() + 1); while(d.getHours() % 6); }
  else d.setHours(24, 0, 0, 0);
  for(let i = 0; d.getTime() / 1000 < t1 && i < 40; i++){
    const t = d.getTime() / 1000, pc = (t - t0) / dt * 100;
    if(pc > 4 && pc < 96) reperes.push([pc, PERIODE === "jour" ? d.getHours() + "h" : jourCourt(t)]);
    if(PERIODE === "jour") d.setHours(d.getHours() + 6); else d.setDate(d.getDate() + 1);
  }
  const id = "srv-g-" + cle;
  return `<div class="srv-courbe" data-srv-pts="${esc(JSON.stringify(ok.map(p => [p.t, Math.round(p[cle] * 10) / 10])))}">
    <div class="srv-c-tete"><b>${titre}</b><span>maintenant ${Math.round(dernier)} % · au plus haut ${Math.round(maxi)} %</span></div>
    <div class="srv-c-cadre">
      <div class="srv-c-y" aria-hidden="true"><span style="top:0">100 %</span><span style="top:50%">50 %</span><span style="top:100%">0 %</span></div>
      <div class="srv-c-zone" role="img" aria-label="${titre} : maintenant ${Math.round(dernier)} %, au plus haut ${Math.round(maxi)} %">
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--citron)" stop-opacity=".95"/><stop offset="1" style="stop-color:var(--citron)" stop-opacity=".12"/></linearGradient></defs>
          ${[0, 25, 50, 75, 100].map(v => `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? "rgba(128,128,128,.5)" : "rgba(128,128,128,.28)"}" stroke-width="1" ${v % 50 ? 'stroke-dasharray="3 4"' : ""} vector-effect="non-scaling-stroke"/>`).join("")}
          ${reperes.map(([pc]) => `<line x1="${pc * W / 100}" x2="${pc * W / 100}" y1="0" y2="${H}" stroke="rgba(128,128,128,.2)" stroke-width="1" vector-effect="non-scaling-stroke"/>`).join("")}
          <path d="${ligne} L${W} ${H} L0 ${H}Z" fill="url(#${id})"/>
          <path d="${ligne}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
        </svg>
        <i class="srv-c-fin" style="left:100%;top:${y(dernier) / H * 100}%"></i>
        <i class="srv-c-cur"></i><i class="srv-c-pt"></i><span class="srv-c-bulle"></span>
      </div>
    </div>
    <div class="srv-c-x" aria-hidden="true">${reperes.map(([pc, l], i) => `<span style="left:${pc}%" ${i % 2 ? 'class="alt"' : ""}>${l}</span>`).join("")}</div>
  </div>`;
}
function brancherCourbes(){
  document.querySelectorAll("#srv .srv-courbe[data-srv-pts]").forEach(c => {
    const pts = JSON.parse(c.dataset.srvPts), zone = c.querySelector(".srv-c-zone");
    const cur = zone.querySelector(".srv-c-cur"), pt = zone.querySelector(".srv-c-pt"), bulle = zone.querySelector(".srv-c-bulle");
    const t0 = pts[0][0], t1 = pts[pts.length - 1][0], dt = Math.max(1, t1 - t0);
    const montrer = ev => {
      const r = zone.getBoundingClientRect(), px = Math.min(r.width, Math.max(0, ev.clientX - r.left));
      const t = t0 + px / r.width * dt;
      const p = pts.reduce((a, b) => Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a);
      const xp = (p[0] - t0) / dt * r.width;
      cur.style.display = pt.style.display = bulle.style.display = "block";
      cur.style.left = xp + "px"; pt.style.left = xp + "px"; pt.style.top = (100 - Math.max(0, Math.min(100, p[1]))) + "%";
      bulle.innerHTML = `<b>${Math.round(p[1])} %</b>${PERIODE === "jour" ? heure(p[0]) : jourCourt(p[0]) + " à " + heure(p[0])}`;
      bulle.style.left = Math.min(r.width - bulle.offsetWidth, Math.max(0, xp - bulle.offsetWidth / 2)) + "px";
    };
    const cacher = () => { cur.style.display = pt.style.display = bulle.style.display = "none"; };
    zone.addEventListener("pointermove", montrer); zone.addEventListener("pointerdown", montrer);
    zone.addEventListener("pointerleave", cacher); zone.addEventListener("pointercancel", cacher);
  });
}

/* ---------- actions de l'onglet Santé (POST : vitesse, sauvegarde, redémarrage) ---------- */
async function mesurerVitesse(){
  const b = document.getElementById("srv-vitesse"), t = b?.querySelector("span"); if(b){ b.disabled = true; t.textContent = "Mesure en cours…"; }
  let r = null; try{ r = await CK.poster("vitesse", {}); }catch(e){}
  if(!r || !r.ok){ EN_COURS.vitesse = 0; if(b){ b.disabled = false; t.textContent = "Mesurer maintenant"; }
    return CK.toast(r && r.code === 429 ? "Déjà mesuré il y a moins de 10 min" : "Mesure impossible"); }
  EN_COURS.vitesse = Date.now() + 35000;
  CK.toast("Mesure lancée : résultat dans ~30 s");
  setTimeout(() => { EN_COURS.vitesse = 0; CK.charger(); }, 35000);
}
async function sauvegarder(){
  const bs = [...document.querySelectorAll('#srv [data-srv-act="sauve"]')];
  const lib = (l, c) => bs.forEach(b => { b.querySelector(".long").textContent = l; b.querySelector(".court").textContent = c; });
  bs.forEach(b => b.disabled = true); lib("Sauvegarde…", "…");
  let r = null; try{ r = await CK.poster("sauvegarde", {}); }catch(e){}
  if(!r || !r.ok){ EN_COURS.sauvegarde = 0; bs.forEach(b => b.disabled = false); lib("Sauvegarder maintenant", "Sauvegarder");
    return CK.toast(r && r.code === 429 ? "Déjà lancée il y a moins de 2 min" : r?.erreur || "Sauvegarde impossible"); }
  EN_COURS.sauvegarde = Date.now() + 60000;
  CK.toast("Sauvegarde lancée vers ton Google Drive…");
  setTimeout(async () => { EN_COURS.sauvegarde = 0; await CK.charger(); const s = CK.DATA?.machine?.sauvegarde_option || {};
    CK.toast(s.erreur ? "La sauvegarde a échoué" : s.le && Date.now() / 1000 - s.le < 300 ? "Sauvegarde faite ✓" : "Sauvegarde en cours : le résultat s'affichera ici"); }, 60000);
}

// redémarrer : fenêtre de sécurité, il faut taper « redémarrer » ; puis attente du retour du serveur
function ouvrirRedemarrage(){
  CK.ouvrirFeuille(`<div class="bravo"><span class="coche" style="background:var(--rouge-pale);box-shadow:none" aria-hidden="true">${ic("attention", 26, "#C2410C", 2)}</span>
      <div><h3>Redémarrer le serveur ?</h3><p>À faire seulement si quelque chose est bloqué, ou si « Redémarrage » le demande.</p></div></div>
    <div class="bloc-f"><h4>Pendant environ 1 minute</h4>
      <p class="srv-avert">${ic("attention", 17, "#C2410C", 2)}<span>Le Cockpit et tous les outils du serveur sont coupés.</span></p>
      <p class="srv-avert">${ic("attention", 17, "#C2410C", 2)}<span>Si Claude est en train de travailler dans une conversation, ce travail est interrompu.</span></p>
      <p class="petit" style="margin:0">Tout redémarre tout seul ensuite, en général en moins d'une minute.</p></div>
    <label for="srv-conf">Pour confirmer, tape « redémarrer »</label>
    <input type="text" id="srv-conf" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Tape le mot ici" style="font-size:16px">
    <div class="srv-boutons"><button class="btn" id="srv-annuler">Annuler</button><button class="btn srv-danger" id="srv-go" disabled>Redémarrer</button></div>`);
  const conf = document.getElementById("srv-conf"), go_ = document.getElementById("srv-go");
  document.getElementById("srv-annuler").onclick = CK.fermerFeuille;
  conf.oninput = () => { go_.disabled = normNom(conf.value) !== "redemarrer"; };
  conf.onkeydown = e => { if(e.key === "Enter" && !go_.disabled) go_.click(); };
  go_.onclick = async () => {
    if(normNom(conf.value) !== "redemarrer") return;  // double sécurité : rien ne part sans le mot tapé
    go_.disabled = true; go_.textContent = "…";
    let r = null; try{ r = await CK.poster("redemarrer", {confirmation: conf.value}); }catch(e){}
    if(!r || !r.ok){ go_.textContent = "Redémarrer"; go_.disabled = false; return CK.toast("Redémarrage refusé"); }
    attendreRetour();
  };
}
// le serveur s'arrête dans 5 s : on attend qu'il réponde à nouveau, puis on recharge la page
function attendreRetour(){
  const debut = Date.now();
  CK.ouvrirFeuille(`<div class="bravo"><span class="srv-roue" aria-hidden="true"></span>
    <div><h3>Redémarrage en cours…</h3><p id="srv-redem-etat" role="status">Le serveur s'arrête. Ne ferme pas cette page : elle se recharge toute seule quand il est revenu.</p></div></div>`);
  let coupe = false;
  const etat = t => { const e = document.getElementById("srv-redem-etat"); if(e) e.textContent = t; };
  const essai = async () => {
    const s = Math.round((Date.now() - debut) / 1000);
    try{
      const r = await fetch("version?t=" + Date.now(), {cache: "no-store"});
      if(r.ok && (coupe || s > 90)){ etat(`Revenu ✓ (${s} s). Rechargement…`); return setTimeout(() => location.reload(), 1500); }
    }catch(e){ coupe = true; }
    if(coupe) etat(`Le serveur redémarre… ${s} s`);
    setTimeout(essai, 3000);
  };
  setTimeout(essai, 6000);
}

/* ---------- événements ---------- */
function redessiner(){
  const z = document.getElementById("srv"); if(!z) return;
  z.outerHTML = rendre(); brancher();
}
/* ---------- onglet Fichiers (lecture seule) ---------- */
function vueFichiers(){
  return `<section class="bloc verre srv-fich" aria-label="Fichiers du serveur">
    <p class="petit" style="margin:0">Tous les fichiers du serveur, en lecture seule : rien ne peut être modifié ni effacé d'ici. ${ic("cadenas", 13)} = secret (mot de passe, clé) : ni aperçu ni téléchargement.</p>
    <div id="srv-fich-haut">${hautFichiers()}</div>
    <div id="srv-fich-bas" class="srv-fich">${basFichiers()}</div>
  </section>`;
}
function hautFichiers(){
  const r = F.liste, chemin = r?.chemin || F.chemin, morceaux = chemin.split("/").filter(Boolean);
  const racines = r?.racines || ["/root", "/opt", "/etc"];
  const nb = filtresActifs().length;
  return `<div class="srv-fich">
    <div class="srv-racines" role="group" aria-label="Racines">${racines.map(x => `<button data-srv-aller="${esc(x)}" aria-pressed="${chemin === x || chemin.startsWith(x + "/")}">${esc(x)}</button>`).join("")}</div>
    <nav class="srv-ariane" aria-label="Dossier ouvert">${r?.parent ? `<button class="retour" data-srv-aller="${esc(r.parent)}" title="Dossier parent" aria-label="Dossier parent">${ic("retour", 18)}</button>` : ""}<i>/</i>${morceaux.map((x, i) =>
      `<button data-srv-aller="${esc("/" + morceaux.slice(0, i + 1).join("/"))}">${esc(x)}</button>`).join("<i>/</i>")}</nav>
    <div class="srv-barre">
      <label class="srv-cherche">${ic("loupe", 17)}
        <input id="srv-q" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"
          placeholder="Chercher un fichier…" aria-label="Chercher un fichier (plusieurs mots possibles ; *.pdf = tous les PDF)" title="Plusieurs mots possibles ; *.pdf = tous les PDF" value="${esc(F.filtre.q)}">
        <button type="button" class="eff" id="srv-eff-q" title="Effacer le texte" aria-label="Effacer le texte" ${F.filtre.q ? "" : "hidden"}>${ic("croix", 14, "currentColor", 2)}</button></label>
      <button class="srv-btn-f" id="srv-btn-f" aria-pressed="${F.panneau || nb > 0}" aria-expanded="${F.panneau}">${ic("filtres", 17)}<span class="lib">Filtres</span><em id="srv-nb-f">${nb || ""}</em></button>
    </div></div>`;
}
function basFichiers(){
  const actifs = filtresActifs(), r = F.liste;
  const puce = k => (k === "modif" || k === "acces") ? CHOIX[k].titre.toLowerCase() + " : " + choixF(k)[1].toLowerCase() : choixF(k)[1];
  const panneau = F.panneau ? `<div class="bloc-f srv-panneau">${CLES_F.map(k => `<div class="ligne"><span>${CHOIX[k].titre}</span><div class="choix">${
      CHOIX[k].choix.map((c, i) => `<button data-srv-f="${k}" data-srv-i="${i}" aria-pressed="${choixF(k) === c}">${esc(c[1])}</button>`).join("")}</div></div>`).join("")}
      <div class="srv-pied"><button class="srv-lien" data-srv-retirer="*">Réinitialiser</button><button class="btn plein" id="srv-f-ok" style="padding:9px 22px">OK</button></div></div>`
    : actifs.length ? `<div class="srv-puces">${actifs.map(k => `<button data-srv-retirer="${k}" aria-label="Retirer le filtre ${esc(puce(k))}">${esc(puce(k))}<span aria-hidden="true">✕</span></button>`).join("")}
      <button class="srv-lien" data-srv-retirer="*">Tout effacer</button></div>` : "";
  const lib = COLONNES.find(c => c[0] === F.tri)[1].toLowerCase();
  const menuTri = F.menuTri ? `<div class="choix" role="group" aria-label="Trier par">${COLONNES.map(([k, l]) => `<button data-srv-tri="${k}" aria-pressed="${F.tri === k}">${l}${F.tri === k ? " " + fleche() : ""}</button>`).join("")}</div>` : "";
  const meta = `<div class="srv-meta"><span id="srv-compte" role="status">${esc(compte())}</span>
      <button class="srv-lien srv-tri-tel" id="srv-tri-tel" aria-expanded="${F.menuTri}">Tri : ${lib} ${fleche()}</button>
      ${r && !rechercheActive() ? `<a class="droite" href="${esc(lienF("/telecharger", r.chemin))}" download title="Télécharger ce dossier en une archive (sans les fichiers secrets, 500 Mo au plus)">${ic("telecharger", 15)}<span class="lib">Télécharger le dossier</span><span class="srv-court">Tout télécharger</span></a>` : ""}</div>`;
  return panneau + meta + menuTri + corpsFichiers();
}
function compte(){
  if(F.erreur || !F.liste) return F.charge ? "Lecture…" : "";
  if(!rechercheActive()) return `${F.liste.elements.length} élément${F.liste.elements.length > 1 ? "s" : ""}`;
  if(F.cherche && !F.res) return "Recherche…";
  if(!F.res) return "";
  const n = F.res.total ?? F.res.elements.length, montres = F.res.elements.length, total = n.toLocaleString("fr-FR") + (F.res.partiel ? "+" : "");
  return (F.cherche ? "Recherche… · " : "") + (montres < n ? `${montres} sur ${total} résultats` : `${total} résultat${n > 1 ? "s" : ""}`);
}
function enTete(){
  return `<div class="srv-l srv-tete-l"><span></span>${COLONNES.map(([k, l]) => `<button data-srv-tri="${k}" aria-pressed="${F.tri === k}" class="${k === "taille" ? "tai" : ""}" title="Trier (recliquer : sens inverse)">${l}${F.tri === k ? " " + fleche() : ""}</button>`).join("")}</div>`;
}
// une ligne : contenu du dossier, ou résultat de recherche (`ou` = dossier où il se trouve)
function ligne(e, c, ou){
  const calc = ou == null && e.dossier && !e.lien, t = calc ? F.tailles[e.nom] : null, attente = calc && !t;
  const taille = attente ? `<span class="srv-attente">…</span>` : t ? mo(t.taille) : e.dossier ? "—" : mo(e.taille);
  const md = t ? t.modif : e.date, ac = t ? t.acces : e.acces;
  const image = !e.dossier && /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(e.nom);
  const icone = e.secret ? ic("cadenas", 18, "#8C8884") : e.dossier ? ic("dossier", 18, "#5B8CFF") : ic(image ? "image" : "fichier", 18);
  const quoi = e.secret ? (e.dossier ? "Dossier secret" : "Fichier secret") : e.dossier ? "Ouvrir le dossier" : "Aperçu de";
  return `<button class="srv-l ${e.dossier ? "dos" : ""} ${e.secret ? "secret" : ""}" ${e.dossier && !e.secret ? `data-srv-aller="${esc(c)}"` : `data-srv-voir="${esc(c)}" ${e.secret ? "data-srv-secret" : ""} ${e.secret && e.dossier ? "data-srv-dos" : ""}`} title="${quoi} ${esc(e.nom)}">
    <span class="ic">${icone}</span>
    <span style="min-width:0"><span class="nom">${esc(e.nom)}${e.lien ? ` <span title="Raccourci (lien symbolique)">↪</span>` : ""}</span>
      ${ou != null ? `<span class="ou">${esc(ou)}</span>` : ""}
      <span class="srv-sous">${attente ? `<span class="srv-attente">calcul…</span>` : `modifié ${fDate(md)} · utilisé ${fDate(ac)}`}</span></span>
    <span class="tai">${taille}</span><span class="dat">${attente ? "" : fDate(md)}</span><span class="dat">${attente ? "" : fDate(ac)}</span></button>`;
}
// contenu du dossier, trié ici ; les dossiers restent en tête pour le tri par nom
function trier(liste){
  const v = e => { const t = F.tailles[e.nom]; return {taille: t ? t.taille || 0 : e.taille || 0, modif: t ? t.modif || 0 : e.date || 0, acces: t ? t.acces || 0 : e.acces || 0}; };
  const nom = e => e.nom.toLowerCase(), s = F.sens === "asc" ? 1 : -1;
  const cmp = F.tri === "nom" ? (a, b) => (b.dossier - a.dossier) || s * nom(a).localeCompare(nom(b), "fr")
    : (a, b) => s * (v(a)[F.tri] - v(b)[F.tri]);
  return [...liste].sort(cmp);
}
function corpsFichiers(){
  if(F.erreur) return `<p class="srv-err">${esc(F.erreur)}</p>`;
  const r = F.liste;
  if(!r) return `<p class="vide">Lecture…</p>`;
  if(!rechercheActive()){
    const base = r.chemin === "/" ? "" : r.chemin;
    return `<div class="srv-liste ${F.charge ? "en-cours" : ""}">${r.elements.length ? enTete() : ""}${trier(r.elements).map(e => ligne(e, base + "/" + e.nom)).join("") || `<p class="vide" style="padding:12px 16px;margin:0">Dossier vide.</p>`}</div>
      ${r.elements.length ? `<p class="srv-note" style="margin:0">Taille d'un dossier = tout ce qu'il contient. « Utilisé » = dernière fois qu'un fichier a été ouvert ou lu : date approximative (le serveur ne la note qu'une fois par jour au plus), et rien n'est connu avant le 21/10 vers 18 h, jour du déménagement du serveur.</p>` : ""}`;
  }
  const f = F.filtre;
  if(F.erreurRech) return `<p class="srv-err">${esc(F.erreurRech)}</p>`;
  if(!F.res) return `<p class="vide">Recherche ${f.partout ? "dans tout le serveur" : "dans " + esc(r.chemin)}…</p>`;
  const res = F.res, dans = res.dans === "tout le VPS" ? "" : res.dans;
  // dossier qui contient le résultat, raccourci par rapport au dossier où l'on cherche
  const ou = c => { const parent = c.slice(0, c.lastIndexOf("/")) || "/";
    return !dans || !parent.startsWith(dans) ? parent : parent === dans ? "ici" : "…" + parent.slice(dans.length); };
  return `${res.partiel ? `<p class="srv-note" style="margin:0;color:var(--t-ambre)">Recherche arrêtée avant la fin (trop de fichiers ou plus de 15 s) : précise le nom ou cherche dans un sous-dossier.</p>` : ""}
    <div class="srv-liste ${F.cherche ? "en-cours" : ""}">${res.elements.length ? enTete() : ""}${res.elements.slice(0, F.voirN || 50).map(e => ligne(e, e.chemin, ou(e.chemin))).join("")
      || `<p class="vide" style="padding:12px 16px;margin:0">Rien trouvé${f.partout ? "" : " dans " + esc(r.chemin) + " : essaie « Tout le serveur » dans les filtres"}.</p>`}</div>
    ${res.elements.length > (F.voirN || 50) ? `<button class="btn" data-srv-plus style="align-self:center">Voir ${Math.min(50, res.elements.length - (F.voirN || 50))} de plus</button>` : ""}
    ${f.taille ? `<p class="srv-note" style="margin:0">Avec un filtre de taille, seuls les fichiers sont cherchés (pas les dossiers).</p>` : ""}`;
}
// redessine le bas (filtres, compte, liste) sans toucher au champ de recherche
function majBas(){
  const z = document.getElementById("srv-fich-bas"); if(!z) return;
  z.innerHTML = basFichiers();
  const nb = filtresActifs().length, b = document.getElementById("srv-btn-f");
  if(b){ b.setAttribute("aria-pressed", F.panneau || nb > 0); b.setAttribute("aria-expanded", F.panneau); document.getElementById("srv-nb-f").textContent = nb || ""; }
  brancherBas();
}
function majFichiers(){
  const h = document.getElementById("srv-fich-haut"); if(!h) return;
  h.innerHTML = hautFichiers(); brancherHaut(); majBas();
}
async function allerA(chemin, remonter){
  F.charge = true; F.erreur = ""; if(!F.liste) F.chemin = chemin;
  const n = F.nAller = (F.nAller || 0) + 1;  // 15/12 : seule la dernière demande compte (un dossier lent ne doit pas être écrasé par un plus rapide demandé avant)
  majFichiers();
  let r;
  try{ r = await fetch(lienF("", chemin), {cache: "no-store"}).then(x => x.json()); }catch(e){ r = {erreur: "lecture impossible (réseau)"}; }
  if(n !== F.nAller) return;
  F.charge = false;
  if(!r.ok){
    if(chemin !== "/root"){ CK.toast(`${chemin} : ${r.erreur || "lecture impossible"}`); return allerA("/root", remonter); }
    F.erreur = r.erreur || "Lecture impossible"; return majFichiers();
  }
  if(F.liste && F.liste.chemin !== r.chemin){  // nouveau dossier : la recherche est effacée
    if(F.demande){ F.demande.abort(); F.demande = null; }
    clearTimeout(F.attente); F.filtre = {...FILTRE_VIDE, partout: F.filtre.partout}; F.res = null; F.cherche = false; F.erreurRech = "";
  }
  F.chemin = r.chemin; F.liste = r; F.tailles = {}; ecrireLS("fich-chemin", r.chemin);
  majFichiers();
  if(remonter){ const z = document.getElementById("srv"); if(z && z.getBoundingClientRect().top < 0) scrollTo(0, 0); }
  if(r.elements.some(e => e.dossier && !e.lien)) calculerTailles(r.chemin);
}
async function calculerTailles(chemin){
  let r;
  try{ r = await fetch(lienF("/tailles", chemin), {cache: "no-store"}).then(x => x.json()); }catch(e){ r = {}; }
  if(F.chemin !== chemin || !F.liste) return;  // on est déjà parti dans un autre dossier
  // si le calcul n'a pas pu se faire : dates du dossier lui-même, taille inconnue
  for(const e of F.liste.elements) if(e.dossier && !e.lien)
    F.tailles[e.nom] = (r.ok ? r.dossiers[e.nom] : null) || {taille: null, modif: e.date || null, acces: e.acces || null};
  if(!rechercheActive()) majBas();
}
function relancer(ms){ clearTimeout(F.attente); F.attente = setTimeout(chercher, ms); }
async function chercher(){
  if(F.demande){ F.demande.abort(); F.demande = null; }
  if(!F.liste) return;
  F.voirN = 50;  // une nouvelle recherche repart des 50 premiers résultats
  if(!rechercheActive()){ F.res = null; F.cherche = false; F.erreurRech = ""; return majBas(); }
  const f = F.filtre, t = choixF("taille"), m = choixF("modif"), a = choixF("acces");
  const p = new URLSearchParams({chemin: F.liste.chemin, q: f.q.trim(), type: f.type, tri: F.tri, sens: F.sens});
  if(f.partout) p.set("partout", "1");
  [["min", t[2]], ["max", t[3]], ["plus_de", m[2]], ["moins_de", m[3]], ["u_plus_de", a[2]], ["u_moins_de", a[3]]].forEach(([k, v]) => { if(v != null) p.set(k, v); });
  const ctl = F.demande = new AbortController();
  F.cherche = true; F.erreurRech = ""; majBas();
  let res;
  try{ res = await fetch("fichiers/chercher?" + p, {cache: "no-store", signal: ctl.signal}).then(x => x.json()); }
  catch(e){ if(e.name === "AbortError") return; res = {erreur: "recherche impossible (réseau)"}; }
  if(ctl !== F.demande) return;  // une autre recherche a été lancée entre-temps
  F.demande = null; F.cherche = false;
  if(!res.ok){ F.res = null; F.erreurRech = res.erreur || "Recherche impossible"; } else F.res = res;
  majBas();
}
// 1er choix d'une colonne : A→Z pour le nom, plus gros / plus récent d'abord sinon ; même colonne : sens inverse
function trierPar(k){
  if(F.tri === k) F.sens = F.sens === "asc" ? "desc" : "asc";
  else { F.tri = k; F.sens = k === "nom" ? "asc" : "desc"; }
  if(rechercheActive()) chercher(); else majBas();
}
async function voirFichier(c, secret, dossier){
  const nom = c.split("/").pop();
  const image = /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(nom), pdf = /\.pdf$/i.test(nom);
  CK.ouvrirFeuille(`<div class="srv-ap-tete"><span class="ic" id="srv-ap-ic">${ic(secret ? "cadenas" : image ? "image" : "fichier", 22, "#5B8CFF")}</span>
      <div style="min-width:0"><h3>${esc(nom)}</h3><p>${esc(c)}</p></div></div>
    <div id="srv-apercu">${secret ? `<div class="bloc-f"><p style="margin:0">${ic("cadenas", 16)} ${dossier ? "Dossier secret (il contient des mots de passe, clés ou jetons)" : "Fichier secret (mot de passe, clé ou jeton)"} : le Cockpit ne l'ouvre pas et ne le télécharge pas.</p></div>` : `<p class="vide">Lecture…</p>`}</div>
    <div class="srv-boutons"><button class="btn" id="srv-fermer">Fermer</button>${secret ? "" : `<a class="btn plein" id="srv-dl" href="${esc(lienF("/telecharger", c))}" download>${ic("telecharger", 16)}Télécharger</a>`}</div>`);
  document.getElementById("srv-fermer").onclick = CK.fermerFeuille;
  if(secret) return;
  const z = () => document.getElementById("srv-apercu");
  const src = lienF("/voir", c);
  if(image){ z().innerHTML = `<img class="srv-img" src="${esc(src)}" alt="${esc(nom)}">`;
    z().querySelector("img").onerror = () => { if(z()) z().innerHTML = `<p class="vide">Pas d'aperçu possible (fichier secret, trop gros ou illisible).</p>`; }; return; }
  if(pdf){ z().innerHTML = `${matchMedia("(min-width:700px)").matches ? `<iframe class="srv-pdf" src="${esc(src)}" title="${esc(nom)}"></iframe>` : ""}
    <a class="btn" href="${esc(src)}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:7px;text-decoration:none;margin-top:8px">${ic("ouvrir", 16)}Ouvrir le PDF</a>`; return; }
  let r;
  try{ r = await fetch(src, {cache: "no-store"}); }catch(e){ r = null; }
  const zone = z(); if(!zone) return;  // fenêtre déjà fermée
  if(!r || !r.ok){
    const j = r ? await r.json().catch(() => ({})) : {};
    if(r && r.status === 403){  // le serveur a trouvé une clé dans le contenu : traité comme un secret
      document.getElementById("srv-dl")?.remove();
      const i = document.getElementById("srv-ap-ic"); if(i) i.innerHTML = ic("cadenas", 22, "#5B8CFF");
      zone.innerHTML = `<div class="bloc-f"><p style="margin:0">${ic("cadenas", 16)} Fichier secret : son contenu cache un mot de passe, une clé ou un jeton. Le Cockpit ne l'ouvre pas et ne le télécharge pas.</p></div>`;
      return;
    }
    zone.innerHTML = `<p class="vide">${esc(j.erreur ? j.erreur[0].toUpperCase() + j.erreur.slice(1) + "." : "Pas d'aperçu possible.")}</p>`; return; }
  const txt = await r.text();
  if(!z()) return;
  z().innerHTML = `${r.headers.get("X-Tronque") === "1" ? `<p class="petit" style="margin:0 0 8px">Aperçu du premier Mo seulement.</p>` : ""}${txt.length ? `<pre class="srv-pre">${esc(txt)}</pre>` : `<p class="vide">Fichier vide.</p>`}`;
}

/* ---------- événements ---------- */
function brancherHaut(){
  const z = document.getElementById("srv-fich-haut"); if(!z) return;
  z.querySelectorAll("[data-srv-aller]").forEach(b => b.onclick = () => allerA(b.dataset.srvAller, true));
  const q = document.getElementById("srv-q"), eff = document.getElementById("srv-eff-q");
  q.oninput = () => { F.filtre.q = q.value; eff.hidden = !q.value; relancer(350); };
  q.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); q.blur(); relancer(0); } };
  eff.onclick = e => { e.preventDefault(); q.value = F.filtre.q = ""; eff.hidden = true; relancer(0); q.focus(); };
  document.getElementById("srv-btn-f").onclick = () => { F.panneau = !F.panneau; F.menuTri = false; majBas();
    if(F.panneau) setTimeout(() => document.querySelector(".srv-panneau")?.scrollIntoView({block: "start", behavior: "smooth"}), 30); };
}
function brancherBas(){
  const plus = document.querySelector("[data-srv-plus]"); if(plus) plus.onclick = () => { F.voirN = (F.voirN || 50) + 50; majBas(); };
  // tout télécharger : on demande d'abord (jusqu'à 500 Mo)
  const tout = document.querySelector(".srv-meta a.droite");
  if(tout) tout.onclick = e => { if(!confirm("Télécharger tout ce dossier en une archive ? Jusqu'à 500 Mo, sans les fichiers secrets.")) e.preventDefault(); };
  const z = document.getElementById("srv-fich-bas"); if(!z) return;
  z.querySelectorAll("[data-srv-aller]").forEach(b => b.onclick = () => allerA(b.dataset.srvAller, true));
  z.querySelectorAll("[data-srv-voir]").forEach(b => b.onclick = () => voirFichier(b.dataset.srvVoir, b.hasAttribute("data-srv-secret"), b.hasAttribute("data-srv-dos")));
  z.querySelectorAll("[data-srv-tri]").forEach(b => b.onclick = () => { F.menuTri = false; trierPar(b.dataset.srvTri); });
  z.querySelectorAll("[data-srv-f]").forEach(b => b.onclick = () => { F.filtre[b.dataset.srvF] = CHOIX[b.dataset.srvF].choix[+b.dataset.srvI][0]; majBas(); relancer(0); });
  z.querySelectorAll("[data-srv-retirer]").forEach(b => b.onclick = () => {
    const k = b.dataset.srvRetirer;
    if(k === "*") F.filtre = {...FILTRE_VIDE, q: F.filtre.q}; else F.filtre[k] = FILTRE_VIDE[k];
    majBas(); relancer(0); });
  const ok = document.getElementById("srv-f-ok"); if(ok) ok.onclick = () => { F.panneau = false; majBas(); };
  const tt = document.getElementById("srv-tri-tel"); if(tt) tt.onclick = () => { F.menuTri = !F.menuTri; F.panneau = false; majBas(); };
}
function redessiner(){
  const z = document.getElementById("srv"); if(!z) return;
  z.outerHTML = rendre(); brancher();
}
// lance une conversation Claude sur le serveur et l'ouvre (02/11 l'utilisateur : « Demander à Claude » démarre tout de suite)
async function lancerClaude(bouton, texte, titre){
  const bs = bouton ? [bouton] : [];
  const avant = bs.map(b => b.innerHTML);
  bs.forEach(b => { b.disabled = true; b.innerHTML = `${ic("etincelle", 15)}<span>Lancement…</span>`; });
  let o = {}; try{ o = JSON.parse(localStorage.getItem("ck-claude-reglages") || "{}") || {}; }catch(e){}
  const r = await CK.poster("claude/message", {texte, mode: o.mode, modele: o.modele, effort: o.effort, compte: o.compte});
  if(!r || !r.ok){ bs.forEach((b, i) => { b.disabled = false; b.innerHTML = avant[i]; }); return CK.toast(r?.erreur || "Envoi impossible"); }
  await CK.poster("claude/renommer", {id: r.id, titre});
  CK.toast(r.attente_place ? "Claude attend sa place : il démarre dès qu'un autre a fini" : "Claude s'en occupe ✓");
  location.hash = "claude:" + r.id;
}
const sansHtml = t => String(t).replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
function demanderClaude(b){
  const ech = CK.DATA?.machine?.echecs || [];
  if(!ech.length) return;
  // 19/11 : la réparation automatique a déjà ouvert une conversation pour ces pannes → on l'ouvre, pas de deuxième Claude
  lancerClaude(b, `Sur la page Serveur du Cockpit, ${ech.length > 1 ? "ces services sont en panne" : "ce service est en panne"} : ${ech.join(", ")}.\n\nRegarde pourquoi (journal du service), répare-le si c'est sans risque, relance-le et vérifie qu'il marche. Dis-moi en court ce qui s'est passé et ce que tu as changé.`,
    "Panne : " + ech.join(", "));
}
// 05/11 : « Demander à Claude » pour un point à faire (mises à jour de sécurité, mémoire, Docker…)
function demanderClaudePoint(b, cle){
  const m = CK.DATA?.machine, pts = m ? aFaire(m).filter(x => !cle || x.cle === cle) : [];
  if(!pts.length) return;
  lancerClaude(b, `Sur la page Serveur du Cockpit, ${pts.length > 1 ? "ces points sont à faire" : "ce point est à faire"} :\n`
    + pts.map(x => `- ${sansHtml(x.titre)}${x.sous ? " : " + sansHtml(x.sous) : ""}`).join("\n")
    + `\n\nRegarde de quoi il s'agit, explique-moi en court si c'est important et ce que tu proposes. Fais ce qui est sans risque et réversible ; demande-moi avant un redémarrage du serveur, une suppression ou un changement qui peut couper un service.`,
    "Serveur : " + pts.map(x => sansHtml(x.titre)).join(", "));
}
// la sauvegarde n'est pas activée : Claude la met en place avec l'utilisateur, une étape à la fois
function activerSauvegarde(b){
  lancerClaude(b, `Sur la page Serveur du Cockpit, la sauvegarde vers Google Drive n'est pas activée. Je veux l'activer.\n\nSuis le mode d'emploi en tête de cockpit/sauvegarde/activer.sh (dans le dossier du Cockpit, $COCKPIT_HOME, par défaut /opt/cockpit) : lance d'abord « activer.sh etat », puis guide-moi une étape à la fois (identifiant client Google, rclone authorize sur mon ordinateur). N'affiche jamais la clé, l'ID secret ni le jeton dans la conversation.`,
    "Activer la sauvegarde");
}
// 12/11 : « Faire le ménage » (disque bientôt plein) : Claude propose la liste, rien n'est supprimé sans que l'utilisateur l'ait vue
function faireMenage(b){
  const m = CK.DATA?.machine; if(!m) return;
  const j = m.disque_plein_jours, dq = dqPctDe(m);
  lancerClaude(b, `Sur la page Serveur du Cockpit : le disque du serveur est à ${Math.round(dq)} %${j != null ? `, plein dans ~${j} jours à ce rythme` : ""} (${go(m.disque_libre)} libres).\n`
    + (() => { const d = m.dossiers || {}, rec = recuperable(m), gros = [...(d.root || []), ...(d.opt || [])].sort((x, y) => y[1] - x[1]).slice(0, 8);
      return (rec.lignes.length ? `Récupérable sans rien perdre (se recrée tout seul) : ${sansHtml(rec.lignes.join(", "))}.\n` : "")
        + (gros.length ? `Plus gros dossiers : ${gros.map(([c, t]) => c + " " + go(t)).join(", ")}.\n` : ""); })()
    + `\nCherche ce qui prend le plus de place (du -xh --max-depth=2 / | sort -h) puis fais le ménage : vide seulement ce qui se recrée tout seul (caches, restes Docker inutiles, vieux journaux) et dis-moi la place gagnée. Pour tout le reste, montre-moi d'abord la liste avec la place de chaque élément : ne supprime rien d'autre sans mon accord.`,
    "Ménage du disque");
}
function brancher(){
  const z = document.getElementById("srv"); if(!z) return;
  z.querySelectorAll("[data-srv-onglet]").forEach(b => b.onclick = () => { if(ONGLET !== b.dataset.srvOnglet){ ONGLET = b.dataset.srvOnglet; F.panneau = F.menuTri = false; redessiner(); } });
  z.querySelectorAll("[data-srv-periode]").forEach(b => b.onclick = () => { PERIODE = b.dataset.srvPeriode; redessiner(); });
  z.querySelectorAll("[data-srv-dossier]").forEach(b => b.onclick = () => { ONGLET = "fichiers"; if(!F.liste) F.chemin = b.dataset.srvDossier; redessiner(); allerA(b.dataset.srvDossier, true); scrollTo(0, 0); });
  // lignes repliables : on garde lesquelles sont ouvertes
  z.querySelectorAll("details[data-srv-pl]").forEach(d => d.addEventListener("toggle", () => { d.open ? OUVERTS.add(d.dataset.srvPl) : OUVERTS.delete(d.dataset.srvPl); }));
  const ACTS = {panne: b => demanderClaude(b), claude: b => demanderClaudePoint(b, b.dataset.srvCle), menage: b => faireMenage(b), redem: () => ouvrirRedemarrage(), sauve: () => sauvegarder(), activer: b => activerSauvegarde(b)};
  z.querySelectorAll("[data-srv-act]").forEach(b => b.onclick = () => ACTS[b.dataset.srvAct]?.(b));
  const on = (id, f) => { const e = document.getElementById(id); if(e) e.onclick = f; };
  on("srv-vitesse", mesurerVitesse);
  if(ONGLET === "sante") brancherCourbes();
  if(ONGLET === "fichiers"){
    brancherHaut(); brancherBas();
    if(!F.liste && !F.charge && !F.erreur) allerA(F.chemin);
  }
  if(FOCUS){ const e = document.getElementById(FOCUS.id); if(e){ e.focus({preventScroll: true}); try{ if(FOCUS.s != null) e.setSelectionRange(FOCUS.s, FOCUS.e); }catch(x){} } FOCUS = null; }
}

CK.enregistrer("serveur", {rendre, brancher});
})();

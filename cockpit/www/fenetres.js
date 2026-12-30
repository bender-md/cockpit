/* « Plusieurs fenêtres » (29/11, maquette propositions/multitache/i.html, choisie après les pistes A à H) :
   sur ordi, une option qu'on active soi-même avec le bouton en haut. 1 à 4 fenêtres ; une fenêtre = un écran du
   Cockpit ou une conversation Claude, choisi en touchant son titre ; « + Fenêtre » en ajoute une ; le × la ferme.
   Pas d'onglets ni de « fenêtre choisie » entourée (refusés : « pas clair », « pas classe »).
   v2 (29/11 au soir : « inspire-toi du multitâche des terminaux ») : le menu du Cockpit à gauche et la barre du haut restent
   visibles ; une fenêtre se déplace en glissant son titre sur une autre (tmux swap-pane) ; ⤢ ou double-clic l'agrandit puis la
   remet en place (tmux zoom, iTerm2 ⌘⇧↩) ; dispositions toutes faites (tmux select-layout) ; pastille verte quand Claude travaille,
   orange quand il t'attend (tmux monitor-activity) ; ⌥1 à ⌥4 pour passer d'une fenêtre à l'autre ; « Nouvelle conversation » dans
   le menu ⌄. Réservé à Claude (29/11) : conversations et leur liste seulement.
   Chaque fenêtre est le Cockpit lui-même en mode ?panneau&fenetre (index.html). Rien ne se recharge quand on déplace : l'ordre à
   l'écran est fait par CSS (order), les cadres ne bougent pas dans la page. Disposition gardée sur l'appareil (ck-fenetres). */
(() => {
  if(window.top !== window || document.documentElement.classList.contains("panneau")) return;  // jamais dans une fenêtre elle-même
  // 29/11 au soir : seulement des conversations Claude (et leur liste) ; les fenêtres
  // sont l'écran Claude : ailleurs dans le Cockpit (menu de gauche), elles se cachent sans se fermer et reviennent sur Claude
  const ECRANS = {claude: {nom: "Conversations Claude", h: "claude", liste: true}};
  const DEFAUT = ["e:claude"];
  // dispositions toutes faites selon le nombre de fenêtres (tmux : even-horizontal, main-vertical, tiled…)
  const DISPOS = {2: [["cote", "Côte à côte"], ["pile", "L'une sur l'autre"], ["principale", "1 grande + 1"]], 3: [["colonnes", "3 colonnes"], ["principale", "1 grande + 2"]],
    4: [["grille", "Grille"], ["principale", "1 grande + 3"], ["colonnes", "4 colonnes"]]};
  // 30/11 : jusqu'à 8 fenêtres,
  // en 2 rangées (colonnes = la moitié, arrondie au-dessus) ou 1 grande + les autres en 2 colonnes à droite
  const MAX = 8;
  for(let n = 5; n <= MAX; n++) DISPOS[n] = [["rangees", `2 rangées : ${Math.ceil(n / 2)} en haut, ${Math.floor(n / 2)} en bas`], ["principale", `1 grande + ${n - 1}`]];
  const ICONES_D = {cote: '<path d="M12 4.5v15"/>', pile: '<path d="M3.5 12h17"/>', colonnes: '<path d="M9 4.5v15M15 4.5v15"/>', principale: '<path d="M13 4.5v15M13 12h7.5"/>', grille: '<path d="M12 4.5v15M3.5 12h17"/>', rangees: '<path d="M7.6 4.5v15M12 4.5v15M16.4 4.5v15M3.5 12h17"/>'};
  let ETAT = (() => { try{ const e = JSON.parse(localStorage.getItem("ck-fenetres") || "null"); if(e && Array.isArray(e.W) && e.W.length) return e; }catch(e){} return {actif: false, W: DEFAUT.slice()}; })();
  ETAT.dispo = ETAT.dispo || {}; delete ETAT.extra;
  ETAT.W = ETAT.W.filter(k => k.startsWith("c:") || k.startsWith("n:") || k === "e:claude"); if(!ETAT.W.length) ETAT.W = DEFAUT.slice();
  let CONVS = [], AGRANDIE = null, TEMPORAIRE = null;  // TEMPORAIRE : agrandie le temps d'un volet ouvert dedans
  const garder = () => { try{ localStorage.setItem("ck-fenetres", JSON.stringify(ETAT)); }catch(e){} };
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"})[c]);
  const ordi = () => matchMedia("(min-width: 900px)").matches;
  const ouvert = () => document.documentElement.classList.contains("fen-ouvert");
  const surClaude = () => /^#claude(:|$)/.test(location.hash);
  const ICONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M12 4.5v15M3.5 12h8.5"/></svg>';
  const CHEVRON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const AGRANDIR = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>';
  // 29/11 : disposition « 1 grande + les autres à côté »
  const EN_GRAND = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M14.5 4.5v15M14.5 9.5h6M14.5 14.5h6"/></svg>';
  const REDUIRE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 10h-6V4M4 14h6v6M14 10l7-7M10 14l-7 7"/></svg>';

  const conv = id => CONVS.find(c => c.id === id);
  const nom = k => k.startsWith("c:") ? (conv(k.slice(2))?.titre || "Conversation") : k.startsWith("n:") ? "Nouvelle conversation" : (ECRANS[k.slice(2)]?.nom || "Écran");
  // sous le titre : « Conversation libre », ou « Pas encore lancée » pour une nouvelle
  const lien = k => { const c = k.startsWith("c:") && conv(k.slice(2)); if(!c) return k.startsWith("n:") ? "Pas encore lancée" : "";
    return c.epingle ? "Épinglée" : "Conversation libre"; };
  // pastille : verte si Claude travaille, orange s'il t'attend (question ou autorisation refusée), grise sinon
  const etat = k => { const c = k.startsWith("c:") && conv(k.slice(2)); if(!c) return "";
    if(c.statut === "en_cours" || c.statut === "attente_place") return "vert";
    if(c.statut === "pret" && (c.question || (c.refus || []).length)) return "orange"; return ""; };
  // 30/11 (choix retenu : piste E2 + résumé en haut, propositions/fenetres-anim/) : une vague dans le titre qui monte avec les
  // étapes du plan de Claude (vert), pleine et orange avec des ondes quand il t'attend ; une pastille animée par fenêtre en haut
  const detail = k => { const c = k.startsWith("c:") && conv(k.slice(2)), e = etat(k); if(!c || !e) return {e};
    const et = (c.plan && c.plan.etapes) || [], f = et.filter(x => x.statut === "completed").length;
    const dep = c.travail && c.travail.depuis, min = dep ? Math.max(0, Math.round((Date.now() / 1000 - dep) / 60)) : null;
    return {e, niv: e === "orange" ? 100 : et.length ? Math.max(14, Math.round(f / et.length * 100)) : 40,
      etape: et.length ? `${Math.min(f + 1, et.length)}/${et.length}` : "", min}; };
  const SVG_VAGUE = h => `<div class="fen-vague" aria-hidden="true"><svg viewBox="0 0 800 ${h}" preserveAspectRatio="none"><path fill="currentColor" opacity=".24" d="M0 ${h*.3} Q50 ${h*.08} 100 ${h*.3} T200 ${h*.3} T300 ${h*.3} T400 ${h*.3} T500 ${h*.3} T600 ${h*.3} T700 ${h*.3} T800 ${h*.3} V${h} H0Z"/></svg><svg viewBox="0 0 800 ${h}" preserveAspectRatio="none"><path fill="currentColor" opacity=".15" d="M0 ${h*.22} Q50 ${h*.46} 100 ${h*.22} T200 ${h*.22} T300 ${h*.22} T400 ${h*.22} T500 ${h*.22} T600 ${h*.22} T700 ${h*.22} T800 ${h*.22} V${h} H0Z"/></svg></div>`;
  const adresse = k => {
    if(k.startsWith("c:")) return `./?panneau=1&fenetre=1#claude:${encodeURIComponent(k.slice(2))}`;
    if(k.startsWith("n:")) return "./?panneau=1&fenetre=nouvelle#claude";  // 20/12 : directement vide (claude.js, NOUV_FEN)
    const e = ECRANS[k.slice(2)] || ECRANS.claude;
    return e.url || `./?panneau=1&fenetre=${e.liste ? "liste" : "1"}#${e.h}`;
  };

  const st = document.createElement("style");
  st.textContent = `
  #fen{position:fixed;left:var(--cote,0px);top:var(--tete-h,0px);right:0;bottom:0;z-index:24;background:var(--fond);display:none;flex-direction:column}
  html.fen-ouvert,html.fen-ouvert body{overflow:hidden}
  html.fen-ouvert #fen{display:flex}
  html.fen-ouvert #vue,html.fen-ouvert #btn-idee,html.fen-ouvert #tirer{visibility:hidden}
  html.fen-ouvert #tete-titre{display:none}
  #btn-fenetres[aria-pressed="true"]{background:var(--encre);color:var(--fond)}
  .fen-barre{height:48px;flex:none;display:flex;align-items:center;gap:8px;padding:0 12px;border-bottom:1px solid var(--trait)}
  .fen-barre .fen-t{font-size:14.5px;font-weight:500;color:var(--encre);margin-right:6px}
  .fen-groupe{display:flex;align-items:center;gap:2px;color:var(--gris);font-size:13px}
  .fen-groupe + .fen-groupe{margin-left:10px;padding-left:12px;border-left:1px solid var(--trait)}
  .fen-groupe span{min-width:42px;text-align:center;font-variant-numeric:tabular-nums}
  .fen-espace{margin-left:auto}
  .fen-b{height:34px;padding:0 12px;border:1px solid var(--trait);border-radius:9px;background:var(--blanc);color:var(--encre);font:inherit;font-size:13.5px;cursor:pointer;display:flex;align-items:center;gap:7px}
  .fen-b:hover{background:var(--blanc2)}.fen-b:disabled{opacity:.4;cursor:default}
  .fen-b.leger{background:none;border-color:transparent;color:var(--gris)}.fen-b.leger:hover{color:var(--encre);background:var(--blanc2)}
  .fen-b.carre{width:36px;padding:0;justify-content:center}
  .fen-b [data-fen-actives-n]:empty{display:none}
  .fen-b [data-fen-actives-n]:not(:empty){min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:var(--t-orange,#e8890c);color:var(--blanc);font-size:12px;font-weight:600;display:inline-flex;align-items:center;justify-content:center}
  .fen-b.on{background:var(--blanc2);border-color:var(--trait);color:var(--encre)}
  .fen-b svg{display:block}
  .fen-zone{flex:1;min-height:0;display:grid;gap:10px;padding:10px;grid-template-rows:minmax(0,1fr);position:relative}
  .fen-zone[data-d="un"]{grid-template-columns:minmax(0,1fr)}
  .fen-zone[data-d="cote"]{grid-template-columns:minmax(0,var(--c1,1fr)) minmax(0,var(--c2,1fr))}
  .fen-zone[data-d="pile"]{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) minmax(0,1fr)}
  .fen-zone[data-d="colonnes"][data-n="3"]{grid-template-columns:minmax(0,var(--c1,1fr)) minmax(0,var(--c2,1fr)) minmax(0,var(--c3,1fr))}
  .fen-zone[data-d="colonnes"][data-n="4"]{grid-template-columns:repeat(4,minmax(0,1fr))}
  .fen-zone[data-d="grille"]{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:minmax(0,1fr) minmax(0,1fr)}
  .fen-zone[data-d="principale"]{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);grid-auto-rows:minmax(0,1fr)}
  .fen-zone[data-d="principale"][data-n="3"]{grid-template-rows:repeat(2,minmax(0,1fr))}
  .fen-zone[data-d="principale"][data-n="4"]{grid-template-rows:repeat(3,minmax(0,1fr))}
  .fen-zone[data-d="principale"] .fen-f[data-pos="0"]{grid-row:1 / -1}
  .fen-zone[data-d="rangees"]{grid-template-columns:repeat(var(--fc,4),minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}
  .fen-zone[data-d="principale"][data-beaucoup]{grid-template-columns:minmax(0,1.3fr) repeat(2,minmax(0,1fr));grid-template-rows:repeat(var(--fr,2),minmax(0,1fr))}
  .fen-zone.agrandie{grid-template-columns:minmax(0,1fr)!important;grid-template-rows:minmax(0,1fr)!important}
  .fen-zone.agrandie .fen-f:not(.agrandie){display:none}
  .fen-zone.agrandie .fen-f.agrandie{grid-row:auto!important;grid-column:auto!important}
  .fen-f{display:flex;flex-direction:column;min-width:0;min-height:0;background:var(--blanc);border:1px solid var(--trait);border-radius:14px;overflow:hidden;transition:opacity .15s}
  .fen-tete{height:46px;flex:none;display:flex;align-items:center;gap:4px;padding:0 6px 0 8px;border-bottom:1px solid var(--trait);cursor:grab;user-select:none}
  .fen-no{flex:none;width:22px;text-align:center;font-size:12px;color:var(--gris);font-variant-numeric:tabular-nums}
  .fen-choix{display:flex;align-items:center;gap:9px;min-width:0;flex:0 1 auto;min-width:0;height:38px;padding:0 12px 0 10px;border:1px solid var(--trait);border-radius:10px;background:var(--blanc2);color:var(--encre);font:inherit;font-size:14px;font-weight:500;cursor:pointer}
  .fen-choix:hover{border-color:var(--gris2,var(--gris))}
  .fen-choix span.n{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.2}
  .fen-noms{display:flex;flex-direction:column;align-items:flex-start;min-width:0;text-align:left}
  .fen-lien{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;font-weight:400;line-height:1.2;color:var(--gris)}
  .fen-choix svg{flex:none;color:var(--gris)}
  .fen-pt{width:8px;height:8px;border-radius:50%;flex:none;background:var(--neutre,var(--gris))}.fen-pt.vert{background:var(--t-vert)}.fen-pt.orange{background:var(--t-orange,#e8890c)}
  .fen-bt{margin-left:auto;display:flex;gap:2px;flex:none}
  .fen-bt button{width:34px;height:34px;flex:none;border:0;border-radius:9px;background:none;color:var(--gris);font-size:20px;line-height:1;cursor:pointer;display:grid;place-items:center}
  .fen-bt button:hover{background:var(--blanc2);color:var(--encre)}
  .fen-bt button.on{background:var(--blanc2);color:var(--encre)}
  .fen-corps{flex:1;position:relative;min-height:0}.fen-corps iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:var(--fond)}
  /* glisser une fenêtre sur une autre pour les échanger */
  html.fen-glisse .fen-corps iframe{pointer-events:none}
  html.fen-glisse .fen-f.depart{opacity:.45}
  html.fen-glisse .fen-f.cible{background:var(--blanc2)}
  html.fen-glisse .fen-f.cible .fen-corps{opacity:.55}
  .fen-fantome{position:fixed;z-index:95;pointer-events:none;padding:8px 14px;border-radius:10px;background:var(--encre);color:var(--fond);font-size:13.5px;font-weight:500;box-shadow:0 10px 30px color-mix(in srgb,var(--encre) 30%,transparent);white-space:nowrap}
  .fen-menu{position:fixed;z-index:90;width:330px;max-height:min(70vh,580px);display:flex;flex-direction:column;background:var(--blanc);border:1px solid var(--trait);border-radius:12px;padding:6px 6px 4px;box-shadow:0 18px 50px color-mix(in srgb,var(--encre) 25%,transparent)}
  .fen-menu .t{font-size:12px;color:var(--gris);padding:6px 10px 4px}
  .fen-menu .t em{font-style:normal;margin-left:2px}
  .fen-cherche{flex:none;height:38px;margin:0 0 6px;padding:0 12px;border:1px solid var(--trait);border-radius:9px;background:var(--blanc2);color:var(--encre);font:inherit;font-size:14px;outline:none}
  .fen-cherche:focus{border-color:var(--gris2,var(--gris))}
  .fen-liste{overflow:auto;min-height:0}
  .fen-menu button{display:flex;align-items:center;gap:9px;width:100%;min-height:40px;padding:0 10px;border:0;border-radius:8px;background:none;color:var(--encre);font:inherit;font-size:14px;cursor:pointer;text-align:left}
  .fen-menu button:hover,.fen-menu button.on{background:var(--blanc2)}
  
  .fen-menu button.nouvelle{font-weight:500}
  .fen-menu button.nouvelle i{width:8px;text-align:center;font-style:normal;color:var(--gris)}
  .fen-menu button span.n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .fen-menu button small{flex:none;color:var(--gris);font-size:12px}
  .fen-menu button.avec-ext{align-items:flex-start;padding-top:8px;padding-bottom:8px}.fen-menu button.avec-ext .fen-pt{margin-top:6px}
  .fen-menu button.avec-ext span.n{display:flex;flex-direction:column;gap:2px;white-space:normal}
  .fen-menu button.avec-ext span.n>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .fen-menu button small.ext{flex:none;font-size:12px;line-height:1.35;color:var(--gris);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .fen-menu hr{border:0;border-top:1px solid var(--trait);margin:5px 4px}
  .fen-aide{position:fixed;z-index:90;width:310px;background:var(--blanc);border:1px solid var(--trait);border-radius:12px;padding:12px 14px;font-size:13.5px;color:var(--encre);box-shadow:0 18px 50px color-mix(in srgb,var(--encre) 25%,transparent)}
  .fen-aide p{margin:0 0 8px;display:flex;gap:10px}.fen-aide p:last-child{margin:0}.fen-aide kbd{flex:none;min-width:74px;font:inherit;font-size:12.5px;color:var(--gris)}
  .fen-poignee{position:fixed;width:12px;margin-left:-6px;cursor:col-resize;z-index:30;border-radius:4px}
  .fen-poignee:hover,.fen-poignee.tire{background:color-mix(in srgb,var(--encre) 18%,transparent)}
  html.fen-tire .fen-corps iframe{pointer-events:none}
  /* vague + ondes (piste E2) */
  .fen-f{--fv:var(--t-vert);--fo:var(--t-orange,#e8890c);transition:opacity .15s,box-shadow .6s,border-color .6s}
  .fen-tete{position:relative;overflow:hidden;isolation:isolate}
  .fen-tete>*:not(.fen-vague){position:relative;z-index:1}
  .fen-vague{position:absolute;left:0;right:0;bottom:0;height:var(--niv,0%);z-index:0;pointer-events:none;color:var(--fv);opacity:0;transition:opacity .6s,color .9s,height 1s cubic-bezier(.3,1.2,.5,1)}
  .fen-vague svg{position:absolute;left:0;bottom:0;width:200%;height:100%;}
  /* vague fixe, qui monte avec les étapes ; animée, elle occupait un cœur entier du Mac */
  .fen-f.travaille .fen-vague,.fen-f.attend .fen-vague{opacity:1}
  .fen-f.attend .fen-vague{color:var(--fo)}
  .fen-f.attend{border-color:color-mix(in srgb,var(--fo) 55%,var(--trait));box-shadow:0 12px 34px -12px color-mix(in srgb,var(--fo) 60%,transparent)}
  .fen-pt{position:relative}
  .fen-pt.orange::before,.fen-pt.orange::after{content:"";position:absolute;inset:-2px;border-radius:50%;border:2px solid var(--t-orange,#e8890c);animation:fen-onde 2s ease-out 3 both;pointer-events:none}
  .fen-pt.orange::after{animation-delay:1s}
  @keyframes fen-onde{to{transform:scale(6);opacity:0}}
  .fen-puce .fen-pt.orange::before,.fen-puce .fen-pt.orange::after{animation-name:fen-onde-p}
  @keyframes fen-onde-p{to{transform:scale(3.2);opacity:0}}
  .fen-etape{flex:none;font-size:12px;color:var(--gris);white-space:nowrap;padding:0 4px}
  .fen-f.travaille .fen-etape{color:var(--t-vert)}.fen-f.attend .fen-etape{color:var(--t-orange,#e8890c)}
  /* résumé en haut : une pastille par fenêtre */
  .fen-resume{display:flex;gap:6px;min-width:0;overflow:hidden;margin-left:auto}
  .fen-barre>*:not(.fen-resume){flex:none;white-space:nowrap}
  #fen.beaucoup .fen-t{display:none}
  #fen.beaucoup .fen-puce{max-width:190px;padding:0 9px 0 8px;gap:6px}
  #fen.beaucoup .fen-puce:not(.travaille):not(.attend){flex-shrink:2}
  .fen-puce{position:relative;overflow:hidden;isolation:isolate;flex:0 1 auto;min-width:48px;max-width:230px;height:32px;display:flex;align-items:center;gap:7px;padding:0 11px 0 10px;border:1px solid var(--trait);border-radius:16px;background:var(--blanc);color:var(--encre);font:inherit;font-size:12.5px;cursor:pointer;--fv:var(--t-vert);--fo:var(--t-orange,#e8890c);transition:border-color .5s,background .5s,transform .35s cubic-bezier(.3,1.6,.5,1)}
  .fen-puce>*:not(.fen-vague){position:relative;z-index:1}
  .fen-puce .fen-vague{--niv:100%}
  .fen-puce.travaille .fen-vague{opacity:.8}
  .fen-puce i{flex:none;font-style:normal;font-weight:500}
  .fen-puce b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
  .fen-puce small{flex:none;font-size:12px;color:var(--gris)}
  .fen-puce.travaille small{color:var(--t-vert)}
  .fen-puce.attend{border-color:var(--fo);background:color-mix(in srgb,var(--fo) 14%,var(--blanc))}
  .fen-puce.attend small{color:var(--fo)}
  .fen-puce.attend .fen-vague{opacity:0}
  .fen-puce.neuf{transform:scale(1.1)}
  .fen-f.appel{animation:fen-appel .9s ease-out}
  @keyframes fen-appel{30%{box-shadow:0 0 0 4px color-mix(in srgb,var(--encre) 30%,transparent)}100%{box-shadow:0 0 0 12px transparent}}
  @media (prefers-reduced-motion: reduce){.fen-pt.orange::before,.fen-pt.orange::after,.fen-f.appel{animation:none}}`;
  document.head.appendChild(st);

  const racine = document.createElement("div"); racine.id = "fen"; racine.setAttribute("aria-label", "Plusieurs fenêtres");
  racine.innerHTML = `<div class="fen-barre"><span class="fen-t">Plusieurs fenêtres</span>
    <span class="fen-groupe" data-fen-dispos title="Disposition des fenêtres"></span>
    <span class="fen-groupe" title="Taille du texte dans les fenêtres"><button class="fen-b leger carre" type="button" data-fen-zoom="-" aria-label="Texte plus petit">A−</button><span data-fen-zoom-v>75 %</span><button class="fen-b leger carre" type="button" data-fen-zoom="+" aria-label="Texte plus grand">A+</button></span>
    <span class="fen-resume" data-fen-resume aria-label="Où en est chaque fenêtre"></span>
    <button class="fen-b leger carre" type="button" data-fen-aide title="Raccourcis" aria-label="Raccourcis">?</button>
    <button class="fen-b" type="button" data-fen-actives title="Ouvrir toutes les conversations où Claude travaille ou t'attend">Actives<b data-fen-actives-n></b></button>
    <button class="fen-b" type="button" data-fen-ajout title="Ajouter une fenêtre">+ Fenêtre</button>
    <button class="fen-b leger" type="button" data-fen-quitter title="Revenir au Cockpit normal">Une seule fenêtre</button></div><div class="fen-zone"></div>`;
  document.body.appendChild(racine);
  const zone = racine.querySelector(".fen-zone");
  const cadres = {};  // un cadre par fenêtre ouverte, gardé tant qu'elle affiche la même chose (rien ne se recharge pour rien)
  const section = k => [...zone.children].find(s => s.dataset.k === k);

  // la taille du texte des fenêtres, réglable en haut (A− / A+)
  const zoom = () => ETAT.zoom || 0.75;
  function appliquerZoom(f){ try{ const d = f.contentDocument; if(d && d.documentElement) d.documentElement.style.zoom = zoom(); }catch(e){} }
  function changerZoom(pas){ ETAT.zoom = Math.round(Math.min(1, Math.max(0.6, zoom() + pas)) * 100) / 100; garder(); Object.values(cadres).forEach(appliquerZoom); majBarre(); }

  function cadre(k){
    if(cadres[k]) return cadres[k];
    const f = document.createElement("iframe"); f.src = adresse(k); f.title = nom(k); cadres[k] = f;
    f.addEventListener("load", () => {
      appliquerZoom(f);
      try{
        const w = f.contentWindow;
        // 04/12 : un clic dans une fenêtre ne remonte pas au Cockpit, il ferme la liste ⌄ ici
        w.addEventListener("pointerdown", () => { if(document.querySelector(".fen-menu,.fen-aide")){ fermerMenu(); MENU_DE = null; ANCRE = null; } }, true);
        // une nouvelle conversation : elle s'ouvre déjà vide (?fenetre=nouvelle) ; le curseur va dans sa saisie
        if(k.startsWith("n:") && cadres[k] === f){ let n = 0; const go = () => { const t = w.document.getElementById("cl-texte"), ici = document.activeElement;  // reposé pendant ≈ 1,5 s : la page se redessine en se chargeant
          if(t && w.document.activeElement !== t && (!ici || ici === document.body || ici === f || ici.tagName === "BUTTON")) t.focus({preventScroll: true}); if(++n < 10) setTimeout(go, 150); }; go(); }
        // 02/12 : un volet ouvert dans une fenêtre
        // (options, contexte, choix du modèle…) l'agrandit le temps qu'il reste ouvert ; elle reprend sa place à sa fermeture.
        // Les liens, images et sites, eux, s'ouvrent par-dessus tout le Cockpit (liens.js)
        const voile = w.document.getElementById("voile");
        if(voile) new w.MutationObserver(() => { const cle = Object.keys(cadres).find(x => cadres[x] === f); if(!cle) return;
          if(!voile.hidden && ETAT.W.length > 1 && !AGRANDIE){ AGRANDIE = cle; TEMPORAIRE = cle; placer(); }
          else if(voile.hidden && TEMPORAIRE === cle){ TEMPORAIRE = null; if(AGRANDIE === cle){ AGRANDIE = null; placer(); } } }).observe(voile, {attributes: true, attributeFilter: ["hidden"]});
        // la conversation créée (ou ouverte depuis la liste d'une nouvelle) donne son nom à la fenêtre
        // 04/12 : claude.js change l'adresse par
        // pushState/replaceState à l'envoi du 1er message, sans hashchange ; on écoute aussi ces deux-là (et suivre() toutes les 10 s)
        const suit = () => setTimeout(() => suivre(f), 0);
        w.addEventListener("hashchange", suit); w.addEventListener("popstate", suit);
        ["pushState", "replaceState"].forEach(n => { const o = w.history[n]; w.history[n] = function(){ const r = o.apply(this, arguments); suit(); return r; }; });
      }catch(e){}
    });
    return f;
  }
  // la conversation affichée dans le cadre donne son nom à la fenêtre (nouvelle conversation lancée, ou une autre ouverte depuis la liste)
  function suivre(f){ try{ const m = /^#claude:(.+)$/.exec(f.contentWindow.location.hash), cle = Object.keys(cadres).find(x => cadres[x] === f);
    if(m && cle && !cle.startsWith("e:") && cle !== "c:" + decodeURIComponent(m[1])) renommer(cle, "c:" + decodeURIComponent(m[1])); }catch(e){} }
  function renommer(ancien, neuf){
    const i = ETAT.W.indexOf(ancien); if(i < 0 || ETAT.W.includes(neuf)) return;
    ETAT.W[i] = neuf; cadres[neuf] = cadres[ancien]; delete cadres[ancien]; garder();
    const s = section(ancien); if(s){ s.dataset.k = neuf; titre(s); }
    lireConvs();
  }
  function titre(s){ const k = s.dataset.k, d = detail(k); { const n = s.querySelector(".fen-choix .n"); n.textContent = n.title = nom(k); }
    const sl = s.querySelector(".fen-lien"), tl = lien(k); sl.textContent = tl; sl.title = tl; sl.hidden = !tl; s.querySelector(".fen-choix .fen-pt").className = "fen-pt " + d.e;
    s.classList.toggle("travaille", d.e === "vert"); s.classList.toggle("attend", d.e === "orange"); if(d.niv != null) s.style.setProperty("--niv", d.niv + "%");
    s.querySelector(".fen-etape").textContent = d.e === "vert" ? (d.etape ? "étape " + d.etape : d.min != null ? d.min + " min" : "") : d.e === "orange" ? "t'attend" : "";
    majResume(); }
  // pastilles du haut : numéro, nom court, état ; un toucher amène à la fenêtre (la remet en place si une autre est agrandie)
  const AVANT = {};
  function majResume(){
    const r = racine.querySelector("[data-fen-resume]"); if(!r) return;
    const n = ETAT.W.length; if(r.children.length !== n) r.innerHTML = ETAT.W.map(() => `<button type="button" class="fen-puce">${SVG_VAGUE(32)}<span class="fen-pt"></span><i></i><b></b><small></small></button>`).join("");
    ETAT.W.forEach((k, i) => { const b = r.children[i], d = detail(k), cl = d.e === "vert" ? "travaille" : d.e === "orange" ? "attend" : "";
      b.classList.toggle("travaille", cl === "travaille"); b.classList.toggle("attend", cl === "attend"); b.querySelector(".fen-pt").className = "fen-pt " + d.e;
      b.querySelector("i").textContent = n > 1 ? i + 1 : ""; b.querySelector("b").textContent = nom(k);
      b.querySelector("small").textContent = cl === "travaille" ? (d.etape || (d.min != null ? d.min + " min" : "")) : cl === "attend" ? "t'attend" : "";
      b.title = nom(k) + (cl === "travaille" ? " : Claude travaille" : cl === "attend" ? " : Claude t'attend" : "");
      if(AVANT[k] !== undefined && AVANT[k] !== cl && cl){ b.classList.add("neuf"); setTimeout(() => b.classList.remove("neuf"), 380); } AVANT[k] = cl;
      b.onclick = () => { if(AGRANDIE && AGRANDIE !== k) agrandir(AGRANDIE); const s = section(k); if(!s) return;
        s.classList.remove("appel"); void s.offsetWidth; s.classList.add("appel"); setTimeout(() => s.classList.remove("appel"), 900);
        const f = cadres[k]; try{ const t = f.contentDocument.getElementById("cl-texte"); if(t) t.focus(); else f.contentWindow.focus(); }catch(x){} }; });
  }

  function fenetre(k){
    const s = document.createElement("section"); s.className = "fen-f"; s.dataset.k = k;
    s.innerHTML = `<div class="fen-tete" title="Glisse le titre sur une autre fenêtre pour les échanger">${SVG_VAGUE(46)}<span class="fen-no"></span><button class="fen-choix" type="button" title="Choisir ce qu'affiche cette fenêtre"><span class="fen-pt ${etat(k)}"></span><span class="fen-noms"><span class="n">${esc(nom(k))}</span><small class="fen-lien">${esc(lien(k))}</small></span>${CHEVRON}</button><span class="fen-etape"></span><span class="fen-bt"><button type="button" data-grande title="Mettre en grand, les autres en petit à côté" aria-label="Mettre en grand, les autres en petit à côté">${EN_GRAND}</button><button type="button" data-agrandir title="Agrandir (double-clic sur le titre)" aria-label="Agrandir">${AGRANDIR}</button><button type="button" data-fermer title="Fermer cette fenêtre" aria-label="Fermer cette fenêtre">×</button></span></div><div class="fen-corps"></div>`;
    s.querySelector(".fen-corps").appendChild(cadre(k));
    // 02/12 : un 2e clic sur le titre ferme la liste
    s.querySelector(".fen-choix").onclick = e => { e.stopPropagation(); if(MENU_DE === e.currentTarget){ MENU_DE = null; return; } menu(e.currentTarget, s.dataset.k); };
    s.querySelector("[data-agrandir]").onclick = () => agrandir(s.dataset.k);
    s.querySelector("[data-grande]").onclick = () => enGrand(s.dataset.k);
    s.querySelector("[data-fermer]").onclick = () => fermerFenetre(s.dataset.k);
    const t = s.querySelector(".fen-tete");
    t.ondblclick = e => { if(!e.target.closest("button")) agrandir(s.dataset.k); };
    t.onpointerdown = e => glisser(e, s);
    return s;
  }
  // place de chaque fenêtre à l'écran (CSS order) : le contenu ne bouge pas, rien ne se recharge
  function placer(){
    const n = ETAT.W.length; zone.dataset.n = n;
    const choix = DISPOS[n]; const d = n === 1 ? "un" : (choix.find(x => x[0] === ETAT.dispo[n]) || choix[0])[0];
    if(zone.dataset.d !== d){ ["--c1", "--c2", "--c3"].forEach(v => zone.style.removeProperty(v)); zone.dataset.d = d; }
    // 02/12 : en 2 rangées, chaque rangée prend toute la largeur
    // (5 = 3 en haut + 2 plus larges en bas, sur une grille de 6 colonnes) ; en « 1 grande + les autres », si les autres sont en
    // nombre impair, la dernière prend les 2 colonnes
    const haut = Math.ceil(n / 2), bas = Math.floor(n / 2), L = haut === bas ? haut : haut * bas;
    zone.style.setProperty("--fc", L);
    [...zone.children].forEach(s => { const p = ETAT.W.indexOf(s.dataset.k);
      s.style.gridColumn = d === "rangees" ? `span ${p < haut ? L / haut : L / bas}` : d === "principale" && n > 4 && n % 2 === 0 && p === n - 1 ? "span 2" : ""; }); zone.style.setProperty("--fr", Math.ceil((n - 1) / 2)); zone.toggleAttribute("data-beaucoup", n > 4); racine.classList.toggle("beaucoup", n > 4);
    [...zone.children].forEach(s => { const p = ETAT.W.indexOf(s.dataset.k); s.style.order = p; s.dataset.pos = p; s.querySelector(".fen-no").textContent = n > 1 ? p + 1 : "";
      s.querySelector("[data-fermer]").hidden = n < 2; s.querySelector("[data-agrandir]").hidden = n < 2; s.querySelector("[data-grande]").hidden = n < 2;
      const g = d === "principale" && p === 0, bg = s.querySelector("[data-grande]"); bg.classList.toggle("on", g);
      bg.title = g ? "Remettre la disposition de base" : "Mettre en grand, les autres en petit à côté"; bg.setAttribute("aria-pressed", String(g)); });
    if(AGRANDIE && !ETAT.W.includes(AGRANDIE)) AGRANDIE = null;
    zone.classList.toggle("agrandie", !!AGRANDIE);
    [...zone.children].forEach(s => { const a = s.dataset.k === AGRANDIE; s.classList.toggle("agrandie", a); s.querySelector("[data-agrandir]").innerHTML = a ? REDUIRE : AGRANDIR;
      s.querySelector("[data-agrandir]").title = a ? "Remettre en place (Échap)" : "Agrandir (double-clic sur le titre)"; });
    majBarre(); majResume(); poignees();
  }
  function majBarre(){
    const n = ETAT.W.length, g = racine.querySelector("[data-fen-dispos]");
    g.innerHTML = n > 1 ? DISPOS[n].map(([c, l]) => `<button class="fen-b leger carre ${zone.dataset.d === c ? "on" : ""}" type="button" data-d="${c}" title="${l}" aria-label="${l}"><svg width="20" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/>${c === "colonnes" && n === 4 ? '<path d="M7.6 4.5v15M12 4.5v15M16.4 4.5v15"/>' : c === "principale" && n === 4 ? '<path d="M13 4.5v15M13 9.5h7.5M13 14.5h7.5"/>' : c === "principale" && n > 4 ? '<path d="M10.5 4.5v15M15.5 4.5v15M10.5 12h10"/>' : c === "principale" && n === 2 ? '<path d="M14 4.5v15"/>' : ICONES_D[c]}</svg></button>`).join("") : "";
    g.style.display = n > 1 ? "" : "none";
    g.querySelectorAll("[data-d]").forEach(b => b.onclick = () => { ETAT.dispo[n] = b.dataset.d; garder(); AGRANDIE = null; placer(); });
    const t = racine.querySelector("[data-fen-zoom-v]"); t.textContent = Math.round(zoom() * 100) + " %";
    racine.querySelector("[data-fen-zoom='-']").disabled = zoom() <= 0.6; racine.querySelector("[data-fen-zoom='+']").disabled = zoom() >= 1;
    majActives();
    const a = racine.querySelector("[data-fen-ajout]"); a.disabled = n >= MAX; a.title = n >= MAX ? MAX + " fenêtres au plus" : "Ajouter une fenêtre";
  }
  // 08/12 : à l'ouverture et au bouton « Actives »,
  // chaque conversation verte ou orange qui n'est pas déjà ouverte arrive dans une fenêtre (celles qui t'attendent d'abord) ;
  // au-delà de 8, elles prennent la place de la liste puis des fenêtres calmes (jamais d'une nouvelle conversation pas lancée)
  const actives = () => CONVS.map(c => "c:" + c.id).filter(k => etat(k)).sort((a, b) => (etat(b) === "orange") - (etat(a) === "orange"));
  function majActives(){ const n = actives().filter(k => !ETAT.W.includes(k)).length, b = racine.querySelector("[data-fen-actives]");
    b.querySelector("[data-fen-actives-n]").textContent = n || ""; b.setAttribute("aria-label", n ? `Actives : ${n} pas encore ouverte${n > 1 ? "s" : ""}` : "Actives : toutes déjà ouvertes"); }
  async function rassembler(retour){
    await lireConvs();
    const manque = actives().filter(k => !ETAT.W.includes(k));
    for(const k of manque){
      if(ETAT.W.length < MAX){ ajouter(k); continue; }
      const calme = ETAT.W.find(x => x === "e:claude") || ETAT.W.find(x => x.startsWith("c:") && !etat(x));
      if(!calme) break; changer(calme, k);
    }
    const ouvertes = manque.filter(k => ETAT.W.includes(k)).length, total = actives().length;
    if(retour && window.CK && CK.toast) CK.toast(!total ? "Aucune conversation en cours ni en attente" : ouvertes ? `${ouvertes} fenêtre${ouvertes > 1 ? "s" : ""} ouverte${ouvertes > 1 ? "s" : ""}` + (ouvertes < manque.length ? ` (8 au plus, ${manque.length - ouvertes} pas affichée${manque.length - ouvertes > 1 ? "s" : ""})` : "") : "Elles sont déjà toutes ouvertes");
    majActives();
  }
  function rendre(){
    ETAT.W = ETAT.W.filter((k, i, a) => a.indexOf(k) === i).slice(0, MAX); if(!ETAT.W.length) ETAT.W = DEFAUT.slice();
    for(const k of Object.keys(cadres)) if(!ETAT.W.includes(k)) delete cadres[k];
    zone.replaceChildren(...ETAT.W.map(fenetre)); placer();
  }
  function ajouter(k){
    if(ETAT.W.length >= MAX) return null;
    ETAT.W.push(k); garder(); AGRANDIE = null; zone.appendChild(fenetre(k)); placer(); return section(k);
  }
  function fermerFenetre(k){
    if(ETAT.W.length < 2) return;
    delete cadres[k]; ETAT.W = ETAT.W.filter(x => x !== k); garder(); section(k)?.remove(); placer();
  }
  // changer ce qu'affiche une fenêtre : seule celle-là change
  function changer(ancien, k){
    if(ancien === k) return;
    if(ETAT.W.includes(k)){ echanger(ancien, k); return; }  // déjà ouvert ailleurs : les deux fenêtres échangent leur place
    const i = ETAT.W.indexOf(ancien); if(i < 0) return;
    delete cadres[ancien]; ETAT.W[i] = k; garder();
    if(AGRANDIE === ancien) AGRANDIE = k;
    section(ancien).replaceWith(fenetre(k)); placer();
  }
  function echanger(a, b){ const i = ETAT.W.indexOf(a), j = ETAT.W.indexOf(b); if(i < 0 || j < 0 || i === j) return; [ETAT.W[i], ETAT.W[j]] = [ETAT.W[j], ETAT.W[i]]; garder(); placer(); }
  function agrandir(k){ AGRANDIE = AGRANDIE === k ? null : k; TEMPORAIRE = null; placer(); }
  // la fenêtre passe en 1re place, en grand, les autres en colonne à droite ; un 2e toucher remet la disposition de base
  function enGrand(k){
    const n = ETAT.W.length; if(n < 2) return; AGRANDIE = null;
    if(zone.dataset.d === "principale" && ETAT.W[0] === k){ ETAT.dispo[n] = DISPOS[n][0][0]; garder(); placer(); return; }
    const i = ETAT.W.indexOf(k); if(i > 0){ ETAT.W[i] = ETAT.W[0]; ETAT.W[0] = k; }
    ETAT.dispo[n] = "principale"; garder(); placer();
  }

  // glisser le titre d'une fenêtre sur une autre : elles échangent leur place (tmux swap-pane)
  function glisser(e, s){
    if(e.button !== 0 || e.target.closest("button") || ETAT.W.length < 2 || AGRANDIE) return;
    const x0 = e.clientX, y0 = e.clientY; let parti = false, fantome = null, cible = null;
    const bouge = ev => {
      if(!parti){ if(Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return; parti = true;
        document.documentElement.classList.add("fen-glisse"); s.classList.add("depart");
        fantome = document.createElement("div"); fantome.className = "fen-fantome"; fantome.textContent = nom(s.dataset.k); document.body.appendChild(fantome); }
      fantome.style.left = ev.clientX + 14 + "px"; fantome.style.top = ev.clientY + 10 + "px";
      const sous = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".fen-f");
      const c = sous && sous !== s ? sous : null;
      if(c !== cible){ cible?.classList.remove("cible"); cible = c; cible?.classList.add("cible"); }
    };
    const fin = () => { removeEventListener("pointermove", bouge); removeEventListener("pointerup", fin);
      document.documentElement.classList.remove("fen-glisse"); s.classList.remove("depart"); fantome?.remove(); cible?.classList.remove("cible");
      if(parti && cible) echanger(s.dataset.k, cible.dataset.k); };
    addEventListener("pointermove", bouge); addEventListener("pointerup", fin);
  }

  // le menu ⌄ d'une fenêtre : nouvelle conversation, recherche, écrans, conversations
  const sansAccent = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // toutes les conversations, rangées comme la liste de l'écran Claude (claude.js, resultats) ; « lue » d'après ck-claude-vus, relu à chaque ouverture
  const lues = () => { try{ return JSON.parse(localStorage.getItem("ck-claude-vus") || "{}"); }catch(e){ return {}; } };
  function groupes(){
    const VUS = lues(), deja = new Set(), prendre = f => CONVS.filter(c => !deja.has(c.id) && f(c)).map(c => (deja.add(c.id), c));
    const st = c => c.statut === "en_cours" || c.statut === "attente_place" ? "cours"
      : (c.refus || []).length || (c.statut === "erreur" && c.fin !== "arrêté" && c.fin !== "interrompu") || (c.question && c.statut === "pret") ? "attend"
      : !c.sans_interet && c.maj_le && VUS[c.id] !== undefined && (c.texte_le || c.maj_le) > VUS[c.id] + 2 ? "nouveau" : "";
    const parDate = l => l.sort((a, b) => (b.maj_le || 0) - (a.maj_le || 0));
    return [["Épinglées", prendre(c => c.epingle).sort((a, b) => b.epingle - a.epingle)], ["Attend ta réponse", parDate(prendre(c => st(c) === "attend"))],
      ["En cours", parDate(prendre(c => st(c) === "cours"))], ["Nouvelles réponses", parDate(prendre(c => st(c) === "nouveau"))],
      ["Les autres", parDate(prendre(() => true))]].filter(([, l]) => l.length);
  }
  function menu(ancre, k0){
    fermerMenu();
    const r = ancre.getBoundingClientRect(), m = document.createElement("div"); m.className = "fen-menu"; ANCRE = ancre; MENU_DE = null;
    m.style.left = Math.max(8, Math.min(r.left, innerWidth - 338)) + "px"; m.style.top = r.bottom + 6 + "px";
    const ligne = k => { const ici = k === k0, ailleurs = !ici && ETAT.W.includes(k); return `<button type="button" data-k="${esc(k)}" class="${ici ? "on" : ""}"><span class="fen-pt ${etat(k)}"></span><span class="n">${esc(nom(k))}</span>${ici ? "<small>ici</small>" : ailleurs ? `<small>fenêtre ${ETAT.W.indexOf(k) + 1}</small>` : ""}</button>`; };
    m.innerHTML = `<input class="fen-cherche" type="search" placeholder="Chercher un écran ou une conversation" aria-label="Chercher" autocomplete="off"><div class="fen-liste"></div>`;
    const liste = m.querySelector(".fen-liste"), champ = m.querySelector(".fen-cherche");
    let TXT = {q: "", res: []}, minuterie = 0;
    const ligneTxt = r => { const k = "c:" + r.id, ici = k === k0; return `<button type="button" class="avec-ext ${ici ? "on" : ""}" data-k="${esc(k)}"><span class="fen-pt ${etat(k)}"></span><span class="n"><span>${esc(conv(r.id)?.titre || r.titre || "Conversation")}</span><small class="ext">${esc(r.extrait || "")}</small></span>${ici ? "<small>ici</small>" : ETAT.W.includes(k) ? `<small>fenêtre ${ETAT.W.indexOf(k) + 1}</small>` : ""}</button>`; };
    const chercherTexte = () => { clearTimeout(minuterie); const v = champ.value.trim(); if(v.length < 2 || TXT.q === v) return;
      minuterie = setTimeout(async () => { const r = await fetch("claude/chercher?q=" + encodeURIComponent(v), {cache: "no-store"}).then(x => x.json()).catch(() => null);
        if(champ.value.trim() !== v || !m.isConnected) return; TXT = {q: v, res: (r && r.resultats) || []}; dessiner(); }, 250); };
    const dessiner = () => {
      const q = sansAccent(champ.value.trim()), v = champ.value.trim();
      const ecrans = Object.keys(ECRANS).map(e => "e:" + e).filter(k => !q || sansAccent(nom(k)).includes(q));
      // 02/12 :
      // le titre de la conversation (tous les mots tapés), puis le texte des messages (GET claude/chercher, comme
      // l'écran Claude) avec l'extrait où le mot apparaît
      const mots = q.split(/\s+/).filter(Boolean), va = c => mots.every(w => sansAccent(c.titre || "").includes(w));
      const convs = q ? CONVS.filter(va).sort((a, b) => (b.maj_le || 0) - (a.maj_le || 0)).slice(0, 30) : [];
      const parTitre = new Set(convs.map(c => c.id)), txt = q && TXT.q === v ? TXT.res.filter(r => !parTitre.has(r.id)).slice(0, 30) : [];
      const cours = q && v.length >= 2 && TXT.q !== v;
      liste.innerHTML = (!q ? `<button type="button" class="nouvelle" data-nouvelle><i>+</i><span class="n">Nouvelle conversation Claude</span></button><hr>` : "")
        + (ecrans.length ? `<div class="t">${q ? "Écrans" : "Afficher dans cette fenêtre"}</div>${ecrans.map(ligne).join("")}` : "")
        + (!q ? groupes().map(([t, l]) => `<hr><div class="t">${t} <em>${l.length}</em></div>${l.map(c => ligne("c:" + c.id)).join("")}`).join("") : "")
        + (convs.length ? `${ecrans.length ? "<hr>" : ""}<div class="t">Conversations Claude</div>${convs.map(c => ligne("c:" + c.id)).join("")}` : "")
        + (txt.length ? `${ecrans.length || convs.length ? "<hr>" : ""}<div class="t">Dans les messages</div>${txt.map(r => ligneTxt(r)).join("")}` : "")
        + (cours ? `<div class="t">Je cherche aussi dans le texte des conversations…</div>` : "")
        + (!ecrans.length && !convs.length && !txt.length && !cours ? `<div class="t">Aucune conversation ne contient « ${esc(champ.value.trim())} », ni dans son titre ni dans ses messages</div>` : "");
      liste.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { fermerMenu(); changer(k0, b.dataset.k); });
      const nv = liste.querySelector("[data-nouvelle]"); if(nv) nv.onclick = () => { fermerMenu(); changer(k0, "n:" + Date.now()); };
    };
    champ.oninput = () => { dessiner(); chercherTexte(); };
    champ.onkeydown = e => { if(e.key === "Enter"){ const b = liste.querySelector("[data-k],[data-nouvelle]"); if(b) b.click(); } };
    dessiner(); document.body.appendChild(m);
    m.style.top = Math.max(8, Math.min(r.bottom + 6, innerHeight - m.offsetHeight - 8)) + "px";
    champ.focus();
    setTimeout(() => addEventListener("pointerdown", fermerSiDehors, true), 0);
  }
  let MENU_DE = null;  // le titre dont la liste vient d'être fermée par un appui dessus (le clic qui suit ne la rouvre pas)
  function fermerSiDehors(e){ if(e.target.closest(".fen-menu,.fen-aide")) return; const a = e.target.closest(".fen-choix"); fermerMenu(); MENU_DE = a && a === ANCRE ? a : null; ANCRE = null; }
  let ANCRE = null;
  function fermerMenu(){ document.querySelectorAll(".fen-menu,.fen-aide").forEach(x => x.remove()); removeEventListener("pointerdown", fermerSiDehors, true); }

  // séparations à glisser entre 2 ou 3 fenêtres en colonnes
  function poignees(){
    document.querySelectorAll(".fen-poignee").forEach(p => p.remove());
    const d = zone.dataset.d; if(!ouvert() || AGRANDIE || !(d === "cote" || (d === "colonnes" && ETAT.W.length === 3))) return;
    const fs = ETAT.W.map(section).filter(Boolean);
    fs.slice(0, -1).forEach((f, i) => {
      const p = document.createElement("div"); p.className = "fen-poignee"; document.body.appendChild(p);
      const pos = () => { const r = f.getBoundingClientRect(); p.style.left = r.right + 5 + "px"; p.style.top = r.top + "px"; p.style.height = r.height + "px"; };
      pos(); new ResizeObserver(pos).observe(f);
      p.onpointerdown = e => {
        e.preventDefault(); const larg = fs.map(x => x.getBoundingClientRect().width), x0 = e.clientX;
        document.documentElement.classList.add("fen-tire"); p.classList.add("tire");
        const bouge = ev => { const dx = ev.clientX - x0; larg.forEach((l, k) => zone.style.setProperty(`--c${k + 1}`, l + "fr"));
          zone.style.setProperty(`--c${i + 1}`, Math.max(320, larg[i] + dx) + "fr"); zone.style.setProperty(`--c${i + 2}`, Math.max(320, larg[i + 1] - dx) + "fr"); };
        const fin = () => { removeEventListener("pointermove", bouge); document.documentElement.classList.remove("fen-tire"); p.classList.remove("tire"); };
        addEventListener("pointermove", bouge); addEventListener("pointerup", fin, {once: true});
      };
    });
  }
  async function lireConvs(){
    try{ const d = await fetch("claude/conversations", {cache: "no-store"}).then(r => r.json()); CONVS = d.conversations || []; }catch(e){}
    Object.values(cadres).forEach(suivre); [...zone.children].forEach(titre); majActives();
  }
  function aide(ancre){
    fermerMenu();
    const r = ancre.getBoundingClientRect(), a = document.createElement("div"); a.className = "fen-aide";
    a.style.left = Math.max(8, r.right - 310) + "px"; a.style.top = r.bottom + 6 + "px";
    a.innerHTML = `<p><kbd>Glisser le titre</kbd>sur une autre fenêtre : elles échangent leur place</p><p><kbd>Double-clic</kbd>sur le titre, ou ⤢ : agrandir, puis remettre en place</p>
      <p><kbd>Échap</kbd>remet en place la fenêtre agrandie</p><p><kbd>⌥ 1 à ⌥ 8</kbd>aller à la fenêtre 1 à 8 (curseur dans sa zone de texte)</p>
      <p><kbd>Vague</kbd>verte : Claude travaille, elle monte à chaque étape · orange avec des ondes : il t'attend</p><p><kbd>En haut</kbd>une pastille par fenêtre : un toucher y amène</p>`;
    document.body.appendChild(a); setTimeout(() => addEventListener("pointerdown", fermerSiDehors, true), 0);
  }
  function ouvrir(){
    if(!ordi()) return;
    ETAT.actif = true; garder();
    if(!surClaude()){ location.hash = "claude"; rassembler(); return; }  // le hashchange les montre
    montrer(); rassembler();
  }
  function montrer(){
    document.documentElement.classList.add("fen-ouvert"); bouton.setAttribute("aria-pressed", "true");
    if(!zone.children.length) rendre(); else placer();
    lireConvs(); clearInterval(ouvrir.t); ouvrir.t = setInterval(lireConvs, 10000);
  }
  function cacher(){  // ailleurs dans le Cockpit : les fenêtres restent prêtes, juste cachées
    fermerMenu(); clearInterval(ouvrir.t); document.documentElement.classList.remove("fen-ouvert"); document.querySelectorAll(".fen-poignee").forEach(p => p.remove());
  }
  function quitter(){
    ETAT.actif = false; garder(); fermerMenu(); clearInterval(ouvrir.t); AGRANDIE = null;
    document.documentElement.classList.remove("fen-ouvert"); bouton.setAttribute("aria-pressed", "false"); document.querySelectorAll(".fen-poignee").forEach(p => p.remove());
    zone.replaceChildren(); for(const k of Object.keys(cadres)) delete cadres[k];
  }
  racine.querySelector("[data-fen-quitter]").onclick = quitter;
  racine.querySelector("[data-fen-zoom='-']").onclick = () => changerZoom(-0.05);
  racine.querySelector("[data-fen-zoom='+']").onclick = () => changerZoom(0.05);
  racine.querySelector("[data-fen-actives]").onclick = () => rassembler(true);
  racine.querySelector("[data-fen-aide]").onclick = e => { e.stopPropagation(); aide(e.currentTarget); };
  racine.querySelector("[data-fen-ajout]").onclick = () => {
    // 06/12 : une nouvelle conversation vide, sans ouvrir la liste ⌄
    ajouter("n:" + Date.now());
  };
  addEventListener("keydown", e => {
    if(!ouvert()) return;
    if(e.key === "Escape"){ if(document.querySelector(".fen-menu,.fen-aide")) fermerMenu(); else if(AGRANDIE) agrandir(AGRANDIE); }
    const m = /^Digit([1-8])$/.exec(e.code);  // ⌥1 à ⌥4 : aller à la fenêtre (e.code : ⌥ change la lettre tapée sur Mac)
    if(m && e.altKey && !e.metaKey && !e.ctrlKey){ const k = ETAT.W[+m[1] - 1]; if(!k) return; e.preventDefault();
      if(AGRANDIE && AGRANDIE !== k) agrandir(AGRANDIE);
      const f = cadres[k]; try{ const t = f.contentDocument.getElementById("cl-texte"); if(t) t.focus(); else f.contentWindow.focus(); }catch(x){} }
  });
  // l'adresse change (menu de gauche, ⌘1…) : sur Claude, les fenêtres réapparaissent (une conversation ouverte de
  // l'extérieur arrive dans une fenêtre) ; ailleurs, elles se cachent sans se fermer, la page demandée s'affiche normalement
  addEventListener("hashchange", async () => {
    if(!ETAT.actif || !ordi()) return;
    if(!surClaude()){ cacher(); return; }
    if(!ouvert()) montrer();
    const m = /^#claude:(.+)$/.exec(location.hash); if(!m) return;
    const k = "c:" + decodeURIComponent(m[1]); if(!conv(k.slice(2))) await lireConvs();
    if(!ETAT.W.includes(k)){ if(ETAT.W.length < MAX) ajouter(k); else changer(ETAT.W.includes("e:claude") ? "e:claude" : ETAT.W[ETAT.W.length - 1], k); }
  });
  addEventListener("resize", () => { if(ouvert()){ if(!ordi()) quitter(); else poignees(); } });

  // le bouton en haut du Cockpit, sur ordi seulement (classe « ordi » : masqué sur téléphone) ; un 2e toucher revient à une seule fenêtre
  const bouton = document.createElement("button");
  bouton.className = "rond verre ordi"; bouton.id = "btn-fenetres"; bouton.type = "button"; bouton.title = "Plusieurs fenêtres"; bouton.setAttribute("aria-label", "Plusieurs fenêtres"); bouton.setAttribute("aria-pressed", "false"); bouton.innerHTML = ICONE;
  bouton.onclick = () => ouvert() ? quitter() : ouvrir();
  document.getElementById("btn-chercher")?.before(bouton);
  CK_FENETRES = {ouvrir, quitter};
  if(ETAT.actif && ordi() && surClaude()) montrer();
})();
var CK_FENETRES;

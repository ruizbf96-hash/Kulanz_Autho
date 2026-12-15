/* =============================================================
   Commentaires techniciens — réception et impression
   Les commentaires arrivent de l'app mobile dans la Realtime
   Database, sous le nœud commentaires_tech_test en mode test et
   commentaires_tech en production. La clé de chaque enregistrement
   est le n° d'OR : un ré-envoi depuis l'atelier met à jour la même
   fiche au lieu d'en créer une seconde.
   ============================================================= */

function nomNoeudCommentaires() { return G.test ? 'commentaires_tech_test' : 'commentaires_tech'; }

var CT = { liste: [], courant: null, listening: false, filtre: '' };

/* ---------- écoute temps réel ------------------------------- */
function startListenerCommentaires() {
  if (CT.listening || !db) return;
  CT.listening = true;
  db.ref(nomNoeudCommentaires()).on('value', function(snap) {
    CT.liste = [];
    snap.forEach(function(c) {
      var v = c.val() || {};
      v._cle = c.key;
      CT.liste.push(v);
    });
    CT.liste.sort(function(a, b) {
      return String(b.envoyeLe || '') > String(a.envoyeLe || '') ? 1 : -1;
    });
    majPastilleCommentaires();
    if (ge('page-commentaires') && ge('page-commentaires').classList.contains('active')) renderCommentaires();
  }, function(err) {
    console.warn('Commentaires : lecture refusée', err);
  });
}

function majPastilleCommentaires() {
  var el = ge('tab-commentaires-cnt');
  if (el) el.textContent = CT.liste.length ? '(' + CT.liste.length + ')' : '';
}

/* ---------- liste ------------------------------------------- */
function filtreCommentaires() {
  CT.filtre = (ge('ct-search') ? ge('ct-search').value : '').trim().toLowerCase();
  renderCommentaires();
}

function commentairesFiltres() {
  if (!CT.filtre) return CT.liste;
  return CT.liste.filter(function(c) {
    return [c.or, c.vin, c.technicien, c.site, c.codeFab, c.cause]
      .join(' ').toLowerCase().indexOf(CT.filtre) >= 0;
  });
}

function renderCommentaires() {
  var box = ge('ct-liste');
  if (!box) return;
  var l = commentairesFiltres();
  if (!l.length) {
    box.innerHTML = '<div style="padding:40px 20px;text-align:center;color:var(--muted)">'
      + (CT.liste.length ? 'Aucun commentaire ne correspond à cette recherche.'
                         : 'Aucun commentaire technicien reçu pour le moment.')
      + '</div>';
    return;
  }
  box.innerHTML = l.map(function(c, i) {
    var d = c.envoyeLe ? new Date(c.envoyeLe) : null;
    return '<button class="ct-row" data-ct="' + i + '">'
      + '<div class="ct-or">' + esc(c.or || c._cle) + '</div>'
      + '<div class="ct-mid"><b>' + esc(c.vin || '—') + '</b>'
      + '<span>' + esc(c.technicien || '—') + (c.site ? ' · ' + esc(c.site) : '') + '</span></div>'
      + '<div class="ct-cause">' + esc((c.cause || '').slice(0, 90)) + '</div>'
      + '<div class="ct-date">' + (d ? d.toLocaleDateString('fr-FR') + '<br><span>'
          + d.toLocaleTimeString('fr-FR', {hour:'2-digit',minute:'2-digit'}) + '</span>' : '—') + '</div>'
      + '</button>';
  }).join('');
  [].forEach.call(box.querySelectorAll('[data-ct]'), function(b) {
    b.onclick = function() { ouvrirCommentaire(l[+b.dataset.ct]); };
  });
}

/* ---------- fiche détaillée --------------------------------- */
function ouvrirCommentaire(c) {
  CT.courant = c;
  var m = ge('ct-modal');
  ge('ct-modal-titre').textContent = 'OR ' + (c.or || c._cle);
  ge('ct-modal-corps').innerHTML = ficheHTML(c);
  m.style.display = 'flex';
}
function fermerCommentaire() { ge('ct-modal').style.display = 'none'; CT.courant = null; }

function ouiNon(v) {
  if (v === 'oui' || v === true)  return '<span class="ct-oui">OUI</span>';
  if (v === 'non' || v === false) return '<span class="ct-non">NON</span>';
  return '<span class="ct-vide">non renseigné</span>';
}
function ligne(lbl, val) {
  return '<div class="ct-l"><span class="ct-lb">' + lbl + '</span><span class="ct-lv">'
    + (val || '<span class="ct-vide">—</span>') + '</span></div>';
}
function bloc(txt) {
  return txt ? '<div class="ct-txt">' + esc(txt).replace(/\n/g, '<br>') + '</div>'
             : '<div class="ct-txt ct-vide">Non renseigné</div>';
}
function etape(n, titre, corps) {
  return '<div class="ct-etape"><div class="ct-eh"><span class="ct-en">' + n + '</span>'
    + titre + '</div>' + corps + '</div>';
}

function ficheHTML(c) {
  var codes = (c.codes || []).filter(function(x) { return x && (x.c || x.l); });
  var ops = ['adaptation','purge','codage','etalonnage'].filter(function(k) { return c[k]; })
    .map(function(k) { return k.charAt(0).toUpperCase() + k.slice(1) + (c[k+'Txt'] ? ' : ' + esc(c[k+'Txt']) : ''); });

  return '<div class="ct-head">'
      + ligne('N° OR', esc(c.or)) + ligne('N° de châssis', esc(c.vin))
      + ligne('Technicien', esc(c.technicien)) + ligne('Site', esc(c.site))
    + '</div>'

    + etape(1, 'Plainte client',
        bloc(c.plainte)
        + ligne('Défaut constaté et reproduit', ouiNon(c.reproduit))
        + ligne('Conditions d\'apparition',
            esc([(c.conditions || []).join(' · '), c.conditionsTxt].filter(Boolean).join(' — '))))

    + etape(2, 'Contrôles préalables à toute dépose',
        ligne('Vidéo du défaut réalisée', ouiNon(c.videoDefaut))
        + ligne('Protocole effectué', ouiNon(c.protocole))
        + ligne('Contrôle du TD1 via ODIS', ouiNon(c.td1))
        + ligne('Recherche TPI', c.tpi ? ouiNon(true) + ' &nbsp; n° ' + esc(c.tpiNum || '—') : ouiNon(false)))

    + etape(3, 'Relevé du système de diagnostic',
        (codes.length
          ? '<table class="ct-tab"><tr><th>Code</th><th>Description</th></tr>'
            + codes.map(function(x) { return '<tr><td>' + esc(x.c) + '</td><td>' + esc(x.l) + '</td></tr>'; }).join('')
            + '</table>'
          : '<div class="ct-txt ct-vide">Aucun défaut mémorisé</div>')
        + '<div class="ct-sl">Valeurs mesurées</div>' + bloc(c.valeurs))

    + etape(4, 'Recherche de panne et contrôles effectués',
        ligne('Plan de contrôle lancé', ouiNon(c.planLance))
        + ligne('Plan de contrôle abouti', ouiNon(c.planAbouti))
        + '<div class="ct-sl">Contrôles effectués</div>' + bloc(c.tests)
        + (c.causes ? '<div class="ct-sl">Causes écartées et motifs</div>' + bloc(c.causes) : ''))

    + etape(5, 'Cause du défaut retenue',
        bloc(c.cause)
        + ligne('Référence pièce', esc(c.refPiece))
        + ligne('Nature', esc((c.nature || []).join(', ')))
        + ligne('Constat visuel', esc((c.constat || []).join(', ')))
        + ligne('Vidéo de la pièce', ouiNon(c.videoPiece))
        + ligne('Contrôle DG Ideal', c.dgIdeal ? ouiNon(true) + ' &nbsp; n° ' + esc(c.dgIdealNum || '—') : ouiNon(false)))

    + etape(6, 'Travaux de réparation effectués',
        '<div class="ct-sl">Éléments déposés</div>' + bloc(c.deposes)
        + ligne('Opérations complémentaires', ops.length ? ops.join('<br>') : '')
        + '<div class="ct-sl">Description détaillée</div>' + bloc(c.travaux))

    + etape(7, 'Contrôles consécutifs à la réparation',
        ligne('Défaut non reproductible', ouiNon(c.ctrlDefaut))
        + ligne('Mémoire effacée puis relue', ouiNon(c.ctrlMemoire))
        + ligne('Essai routier', ouiNon(c.ctrlEssai))
        + ligne('Calibrage ADAS', c.adasSO ? '<span class="ct-vide">Sans objet</span>' : ouiNon(c.ctrlAdas)))

    + etape(8, 'Clôture du dossier',
        ligne('OR complet', ouiNon(c.cOr))
        + ligne('Protocole en statut « Terminé »', ouiNon(c.cProto))
        + ligne('TPI imprimée et jointe', ouiNon(c.cTpi))
        + ligne('Vidéo de la pièce', ouiNon(c.cVideoPiece))
        + ligne('Vidéos et CàD sur ServiceCam', ouiNon(c.cServiceCam))
        + ligne('Pièce restituée au magasin', ouiNon(c.cMagasin))
        + ligne('<b>Code fabricant</b>', '<b>' + esc(c.codeFab) + '</b>')
        + ligne('Technicien', esc(c.sigTechNom))
        + ligne('Chef d\'atelier', esc(c.sigChefNom)));
}

/* ---------- impression au format de la feuille papier -------- */
function imprimerCommentaire() {
  var c = CT.courant;
  if (!c) return;
  imprimerFeuille(c);
}
// Feuille A4 du commentaire technicien. w : fenêtre déjà ouverte (ouverte au clic pour éviter le blocage pop-up)
function imprimerFeuille(c, w) {
  w = w || window.open('', '_blank', 'width=900,height=1000');
  if (!w) { toast('⚠ Autorisez les fenêtres pop-up pour imprimer'); return; }
  w.document.open();
  w.document.write(feuilleA4(c));
  w.document.close();
  w.focus();
  setTimeout(function() { w.print(); }, 350);
}

function bx(on) { return '<span class="pbx">' + (on ? '✕' : '') + '</span>'; }
function pyn(v) { return bx(v === 'oui' || v === true) + '<span class="pl">OUI</span>'
                       + bx(v === 'non' || v === false) + '<span class="pl">NON</span>'; }
function psel(sel, all) {
  return all.map(function(o) { return bx((sel || []).indexOf(o) >= 0) + '<span class="pl">' + o + '</span>'; }).join('');
}
function pw(txt, n) {
  return '<div class="pw" style="min-height:' + (n * 24) + 'px">'
    + (txt ? esc(txt).replace(/\n/g, '<br>') : '') + '</div>';
}

function feuilleA4(c) {
  var codes = [0,1,2].map(function(i) { return (c.codes && c.codes[i]) || {c:'',l:''}; });
  var ops = [['Adaptation','adaptation'],['Purge','purge'],['Codage','codage'],['Étalonnage','etalonnage']]
    .map(function(o) {
      return '<div class="po">' + bx(c[o[1]]) + '<b>' + o[0] + '</b><span class="pv" style="flex:1">'
        + esc(c[o[1]+'Txt'] || '') + '</span></div>';
    }).join('');
  var sig = c.signatures || {};
  var dt = c.envoyeLe ? new Date(c.envoyeLe).toLocaleDateString('fr-FR') : '';

  return '<!doctype html><html lang="fr"><head><meta charset="utf-8">'
  + '<title>Commentaire technicien — OR ' + esc(c.or) + '</title><style>'
  + '@page{size:A4;margin:0}'
  + 'body{margin:0;font:12px/1.35 Inter,system-ui,-apple-system,sans-serif;color:#141413;background:#eee}'
  + '.pg{width:794px;height:1123px;padding:28px 40px 32px;background:#fff;display:flex;flex-direction:column;'
  + 'gap:8px;margin:0 auto 16px;overflow:hidden;page-break-after:always}'
  + '.pg:last-child{page-break-after:auto;margin-bottom:0}'
  + '@media print{body{background:#fff}.pg{margin:0}}'
  + '.ph1{display:flex;align-items:flex-end;gap:12px;border-bottom:3px solid #141413;padding-bottom:6px}'
  + '.psub{font-size:9.5px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#6B6558}'
  + 'h1{margin:1px 0;font-size:22px;font-weight:800;letter-spacing:-.015em}'
  + '.pul{border-bottom:1.5px solid #141413;min-height:16px;padding:0 3px;font-weight:700}'
  + '.pband{background:#141413;color:#fff;padding:4px 10px;font-size:10.5px;font-weight:700}'
  + '.pstp{display:flex;gap:11px}.prail{width:46px;display:flex;flex-direction:column;align-items:center;flex:none}'
  + '.pnum{width:34px;height:34px;border-radius:50%;background:#C2410C;color:#fff;display:flex;'
  + 'align-items:center;justify-content:center;font-size:17px;font-weight:800;flex:none}'
  + '.pnum.k{background:#141413}.ppipe{flex:1;width:3px;background:#C2410C;margin-top:4px}'
  + '.pbod{flex:1;min-width:0;display:flex;flex-direction:column}'
  + '.pti{font-size:14.5px;font-weight:800}'
  + '.plb{font-size:10px;font-weight:800;letter-spacing:.05em;margin:6px 0 2px}'
  + '.pw{border:1.5px solid #141413;padding:3px 7px;font-size:11.5px;line-height:24px;white-space:pre-wrap;'
  + 'word-break:break-word;background-image:repeating-linear-gradient(#fff 0 23px,#C4BFB4 23px 24px)}'
  + '.pbx{display:inline-block;width:15px;height:15px;border:2px solid #141413;margin-right:4px;'
  + 'vertical-align:-3px;text-align:center;font-size:12px;line-height:12px;font-weight:800}'
  + '.pl{font-size:10.5px;font-weight:700;margin-right:12px}'
  + '.prow{display:flex;align-items:center;gap:8px;min-height:26px;border-bottom:1px solid #D5D1C8;font-size:11px}'
  + '.pl5{font-size:10px;font-weight:800;letter-spacing:.05em;width:118px;flex:none}'
  + '.pv{border-bottom:1px dotted #8E897D;min-height:15px;font-weight:700;font-size:11px;padding:0 3px}'
  + '.pr{display:flex;align-items:center;gap:7px;height:26px;border-bottom:1px solid #C4BFB4}'
  + '.pn{width:14px;font-size:10px;font-weight:800;color:#55503F}'
  + '.pf{font-size:9.5px;font-weight:700;color:#55503F}'
  + '.po{display:flex;align-items:center;gap:8px;border:1.5px solid #141413;padding:4px 8px;margin-bottom:5px;font-size:11.5px}'
  + '.pchk{border:1.5px solid #141413;padding:5px 8px;margin-bottom:5px;font-size:11.5px;font-weight:700}'
  + '.psig{border:1.5px solid #141413;padding:5px 9px;flex:1}.psig.k{border-width:2.5px}'
  + '.psig img{height:38px;display:block}'
  + '</style></head><body>'

  + '<div class="pg"><div class="ph1"><div style="flex:1">'
  + '<div class="psub">Grand Est Automobiles</div><h1>COMMENTAIRE TECHNICIEN</h1>'
  + '<div style="font-size:9.5px;color:#55503F">Document à joindre à tout dossier Garantie · Kulanz · CCR</div></div>'
  + '<div style="width:338px;display:flex;flex-direction:column;gap:7px">'
  + '<div style="display:flex;align-items:flex-end;gap:8px"><span class="psub">N° OR</span>'
  + '<span class="pul" style="width:70px">' + esc(c.or) + '</span><span class="psub">N° de châssis</span>'
  + '<span class="pul" style="flex:1">' + esc(c.vin) + '</span></div>'
  + '<div style="display:flex;align-items:flex-end;gap:8px"><span class="psub">Technicien</span>'
  + '<span class="pul" style="flex:1">' + esc(c.technicien) + '</span></div></div></div>'
  + '<div class="pband">' + (dt ? 'Document renseigné dans l\'application atelier le ' + dt + '.'
      : 'Feuille à remplir à la main pendant l\'intervention · Date : ____ / ____ / ________') + '</div>'

  + '<div class="pstp"><div class="prail"><div class="pnum">1</div><div class="ppipe"></div></div><div class="pbod">'
  + '<div class="pti">Plainte client</div>' + pw(c.plainte, 2)
  + '<div class="prow" style="margin-top:4px"><span style="flex:1;font-weight:700">Défaut constaté et reproduit</span>'
  + pyn(c.reproduit) + '</div><div class="plb">CONDITIONS D\'APPARITION</div>'
  + pw([(c.conditions||[]).join(' · '), c.conditionsTxt].filter(Boolean).join(' — '), 1) + '</div></div>'

  + '<div class="pstp"><div class="prail"><div class="pnum">2</div><div class="ppipe"></div></div><div class="pbod">'
  + '<div class="pti">Contrôles préalables à toute dépose</div>'
  + '<div style="display:flex;gap:5px;margin-top:4px">'
  + '<div class="pchk" style="flex:1">' + bx(c.videoDefaut) + 'Vidéo du défaut réalisée</div>'
  + '<div class="pchk" style="flex:1">' + bx(c.protocole) + 'Protocole effectué</div></div>'
  + '<div style="display:flex;gap:5px">'
  + '<div class="pchk" style="flex:1">' + bx(c.td1) + 'Contrôle du TD1 via ODIS</div>'
  + '<div class="pchk" style="flex:1">' + bx(c.tpi) + 'Recherche TPI &nbsp;n° <span class="pv">' + esc(c.tpiNum||'') + '</span></div>'
  + '</div></div></div>'

  + '<div class="pstp"><div class="prail"><div class="pnum">3</div><div class="ppipe"></div></div><div class="pbod">'
  + '<div class="pti">Relevé du système de diagnostic</div><div class="plb">CODES DÉFAUT MÉMORISÉS</div>'
  + '<div style="border:1.5px solid #141413;padding:0 8px">'
  + codes.map(function(x, i) {
      return '<div class="pr"><span class="pn">' + (i+1) + '</span><span class="pf">Code</span>'
        + '<span class="pv" style="width:120px">' + esc(x.c) + '</span><span class="pf">Description</span>'
        + '<span class="pv" style="flex:1">' + esc(x.l) + '</span></div>'; }).join('')
  + '</div><div class="plb">VALEURS MESURÉES ET BLOCS DE VALEURS</div>' + pw(c.valeurs, 2) + '</div></div>'

  + '<div class="pstp" style="flex:1"><div class="prail"><div class="pnum">4</div><div class="ppipe"></div></div><div class="pbod">'
  + '<div class="pti">Recherche de panne et contrôles effectués</div>'
  + '<div class="prow" style="margin:3px 0"><span style="flex:none;font-weight:700;width:152px">Plan de contrôle lancé</span>'
  + pyn(c.planLance) + '<span style="flex:none;font-weight:700;width:152px">Plan de contrôle abouti</span>' + pyn(c.planAbouti) + '</div>'
  + pw(c.tests, 3)
  + '<div class="plb">SI LE PLAN DE CONTRÔLE N\'ABOUTIT PAS — CAUSES ENVISAGÉES ET MOTIFS D\'EXCLUSION</div>'
  + pw(c.causes, 2) + '</div></div>'

  + '<div class="pstp"><div class="prail"><div class="pnum">5</div></div><div class="pbod">'
  + '<div class="pti">Cause du défaut retenue</div>' + pw(c.cause, 3)
  + '<div class="prow" style="margin-top:4px"><span class="pl5">RÉFÉRENCE PIÈCE</span>'
  + '<span class="pv" style="flex:1">' + esc(c.refPiece) + '</span></div>'
  + '<div class="prow"><span class="pl5">NATURE</span><span style="flex:1">'
  + psel(c.nature, ['Électrique','Mécanique','Liée à l\'entretien']) + '</span>'
  + bx(c.videoPiece) + '<span class="pl">Vidéo de la pièce</span></div>'
  + '<div class="prow"><span class="pl5">CONSTAT VISUEL</span><span style="flex:1">'
  + psel(c.constat, ['Fuite','Écoulement','Rupture','Usure','Néant']) + '</span></div>'
  + '<div class="prow" style="border-bottom:none"><span class="pl5">CONTRÔLE DG IDEAL</span>' + bx(c.dgIdeal)
  + '<span class="pf">N°</span><span class="pv" style="flex:1">' + esc(c.dgIdealNum||'') + '</span></div>'
  + '</div></div></div>'

  + '<div class="pg"><div style="display:flex;align-items:center;gap:10px;border-bottom:3px solid #141413;padding-bottom:6px">'
  + '<h1 style="font-size:14px;letter-spacing:.04em">COMMENTAIRE TECHNICIEN — VERSO</h1>'
  + '<div style="margin-left:auto;display:flex;gap:7px;align-items:flex-end">'
  + '<span class="psub">N° OR</span><span class="pul" style="width:88px">' + esc(c.or) + '</span>'
  + '<span class="psub">Châssis</span><span class="pul" style="width:146px">' + esc(c.vin) + '</span></div></div>'

  + '<div class="pstp" style="flex:1"><div class="prail"><div class="pnum">6</div><div class="ppipe"></div></div><div class="pbod">'
  + '<div class="pti">Travaux de réparation effectués</div>'
  + '<div class="plb">ÉLÉMENTS DÉPOSÉS</div>' + pw(c.deposes, 2)
  + '<div class="plb">OPÉRATIONS COMPLÉMENTAIRES</div>' + ops
  + '<div class="plb">DESCRIPTION DÉTAILLÉE DES TRAVAUX</div>'
  + '<div class="pw" style="flex:1">' + (c.travaux ? esc(c.travaux).replace(/\n/g,'<br>') : '') + '</div></div></div>'

  + '<div class="pstp"><div class="prail"><div class="pnum">7</div><div class="ppipe"></div></div><div class="pbod">'
  + '<div class="pti">Contrôles consécutifs à la réparation</div><div style="margin-top:4px">'
  + '<div class="pchk">' + bx(c.ctrlDefaut) + 'Défaut non reproductible dans les conditions d\'apparition relevées à l\'étape 1</div>'
  + '<div class="pchk">' + bx(c.ctrlMemoire) + 'Mémoire de défauts effacée puis relue : aucun code présent</div>'
  + '<div class="pchk">' + bx(c.ctrlEssai) + 'Essai routier effectué</div>'
  + '<div class="pchk" style="border-width:2.5px">' + bx(c.ctrlAdas)
  + 'Calibrage ADAS et/ou géométrie au banc : rapport joint, comportant le n° de châssis &nbsp;&nbsp;'
  + bx(c.adasSO) + 'Sans objet</div></div></div></div>'

  + '<div class="pstp"><div class="prail"><div class="pnum k">8</div></div><div class="pbod">'
  + '<div style="display:flex;align-items:center;gap:10px;background:#141413;color:#fff;padding:6px 10px">'
  + '<span style="font-size:13px;font-weight:800;letter-spacing:.08em">CLÔTURE DU DOSSIER</span>'
  + '<span style="margin-left:auto;font-size:9px;font-weight:700">La clôture de l\'OR est subordonnée au visa du chef d\'atelier</span></div>'
  + '<div style="border:2px solid #141413;border-top:none;padding:7px 10px;display:flex;gap:14px"><div style="flex:1">'
  + '<div style="display:flex;gap:14px">'
  + '<div style="flex:1;font-size:11.5px;line-height:2"><div>' + bx(c.cOr) + 'OR complet</div>'
  + '<div>' + bx(c.cProto) + 'Protocole en statut « Terminé »</div>'
  + '<div>' + bx(c.cTpi) + 'TPI imprimée et jointe</div></div>'
  + '<div style="flex:1;font-size:11.5px;line-height:2"><div>' + bx(c.cVideoPiece) + 'Vidéo de la pièce</div>'
  + '<div>' + bx(c.cServiceCam) + 'Vidéos et CàD sur ServiceCam</div>'
  + '<div>' + bx(c.cMagasin) + 'Pièce restituée au magasin</div></div></div>'
  + '<div style="border-top:1px solid #D5D1C8;padding-top:7px;margin-top:7px;display:flex;align-items:center;gap:9px">'
  + '<span class="pl5">CODE FABRICANT</span><span class="pul" style="flex:1">' + esc(c.codeFab) + '</span></div></div>'
  + '<div style="width:108px;flex:none;border:1.5px dashed #141413;display:flex;align-items:center;'
  + 'justify-content:center;text-align:center;font-size:8.5px;font-weight:700;color:#55503F">TAMPON<br>MAGASIN</div>'
  + '</div></div></div>'

  + '<div style="display:flex;gap:7px;padding-left:57px">'
  + '<div class="psig"><div class="psub">Technicien</div>'
  + '<div style="font-size:11.5px;font-weight:700;margin:2px 0">' + (c.sigTechNom || dt ? esc(c.sigTechNom) + (c.sigTechNom && dt ? ' · ' : '') + dt : 'Nom :<span style="font-weight:400"> ______________________ </span> Date :<span style="font-weight:400"> ____ / ____ </span>') + '</div>'
  + (sig.technicien ? '<img src="' + sig.technicien + '" alt="">' : '<div style="height:38px"></div>') + '</div>'
  + '<div class="psig k"><div class="psub" style="color:#141413">Contrôle final — chef d\'atelier</div>'
  + '<div style="font-size:11.5px;font-weight:700;margin:2px 0">' + (c.sigChefNom || dt ? esc(c.sigChefNom) + (c.sigChefNom && dt ? ' · ' : '') + dt : 'Nom :<span style="font-weight:400"> ______________________ </span> Date :<span style="font-weight:400"> ____ / ____ </span>') + '</div>'
  + (sig.chefAtelier ? '<img src="' + sig.chefAtelier + '" alt="">' : '<div style="height:38px"></div>') + '</div>'
  + '</div></div></body></html>';
}

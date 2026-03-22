// ============================================
//  PROCON – Produktionssteuerung
//  JavaScript: Daten, Karten, Drag & Drop,
//              CSV-Upload, Material-Check
// ============================================

// --- DATEN ---
// Jedes Los hat diese Felder:
// { id, losNr, teil, start, ende, menge, status, materialStatus }

let lose = [];          // Alle Lose
let dragKarteId = null; // ID der Karte die gerade gezogen wird

// --- HILFSFUNKTIONEN ---

function genId() {
  return 'los_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
}

function zeigeDatum() {
  const jetzt = new Date();
  const optionen = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
  document.getElementById('aktuellesDatum').textContent =
    jetzt.toLocaleDateString('de-DE', optionen);
}

function zeigeToast(text, typ = 'info') {
  const toast = document.getElementById('toast');
  toast.textContent = text;
  toast.className = `toast toast-${typ}`;
  toast.classList.remove('versteckt');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.add('versteckt'), 3000);
}

// --- STATISTIK aktualisieren ---
function aktualisiereStats() {
  const geplant    = lose.filter(l => l.status === 'geplant').length;
  const produktion = lose.filter(l => l.status === 'produktion').length;
  const fertig     = lose.filter(l => l.status === 'fertig').length;

  document.getElementById('statGeplant').textContent    = geplant;
  document.getElementById('statProduktion').textContent = produktion;
  document.getElementById('statFertig').textContent     = fertig;

  document.getElementById('countGeplant').textContent    = geplant;
  document.getElementById('countProduktion').textContent = produktion;
  document.getElementById('countFertig').textContent     = fertig;
}

// --- KARTE RENDERN ---
function renderKarte(los) {
  const karte = document.createElement('div');
  karte.className = 'karte';
  karte.id = `karte-${los.id}`;
  karte.setAttribute('data-id', los.id);
  karte.setAttribute('data-status', los.status);
  karte.draggable = true;

  // Material-Bereich
  let materialHTML = '';
  if (los.materialStatus === null) {
    materialHTML = `
      <div class="karte-material">
        <span class="karte-material-label">Materialverfügbarkeit</span>
        <button class="btn-material-check" onclick="materialCheck('${los.id}')">
          Prüfen ▶
        </button>
      </div>`;
  } else if (los.materialStatus === 'pruefen') {
    materialHTML = `
      <div class="karte-material">
        <span class="material-status laden">⟳ Wird geprüft...</span>
      </div>`;
  } else if (los.materialStatus === 'ok') {
    materialHTML = `
      <div class="karte-material">
        <span class="material-status ok">✔ Material verfügbar</span>
      </div>`;
  } else if (los.materialStatus === 'fehlt') {
    materialHTML = `
      <div class="karte-material">
        <span class="material-status fehlt">✖ Material fehlt</span>
        <button class="btn-material-check" onclick="materialCheck('${los.id}')">
          Erneut ▶
        </button>
      </div>`;
  }

  const mengeHTML = los.menge
    ? `<span class="karte-menge">📦 ${parseInt(los.menge).toLocaleString('de-DE')} Stk.</span>`
    : '';

  karte.innerHTML = `
    <div class="karte-top">
      <span class="karte-los-nr">${los.losNr}</span>
      <button class="karte-menu-btn" onclick="losLoeschen('${los.id}')" title="Los löschen">✕</button>
    </div>
    <div class="karte-teil">${los.teil}</div>
    <div class="karte-meta">
      <span>🕐 ${los.start} – ${los.ende}</span>
      ${mengeHTML}
    </div>
    ${materialHTML}
  `;

  // Drag-Events
  karte.addEventListener('dragstart', (e) => {
    dragKarteId = los.id;
    karte.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });

  karte.addEventListener('dragend', () => {
    karte.classList.remove('dragging');
    dragKarteId = null;
    document.querySelectorAll('.drop-zone').forEach(z => z.classList.remove('drag-over'));
  });

  return karte;
}

// --- BOARD NEU AUFBAUEN ---
function renderBoard() {
  const zonen = {
    geplant:    document.getElementById('zoneGeplant'),
    produktion: document.getElementById('zoneProduktion'),
    fertig:     document.getElementById('zoneFertig'),
  };

  // Zonen leeren (aber drop-hint behalten)
  Object.values(zonen).forEach(z => {
    z.querySelectorAll('.karte').forEach(k => k.remove());
  });

  // Lose einsortieren
  lose.forEach(los => {
    const zone = zonen[los.status];
    if (zone) {
      zone.appendChild(renderKarte(los));
    }
  });

  // Leere-Klasse setzen für Drop-Hint
  Object.values(zonen).forEach(z => {
    const hatKarten = z.querySelectorAll('.karte').length > 0;
    z.classList.toggle('leer', !hatKarten);
  });

  aktualisiereStats();
}

// --- DRAG & DROP ZONEN ---
function initDropZonen() {
  document.querySelectorAll('.drop-zone').forEach(zone => {
    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      zone.classList.add('drag-over');
    });

    zone.addEventListener('dragleave', (e) => {
      if (!zone.contains(e.relatedTarget)) {
        zone.classList.remove('drag-over');
      }
    });

    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('drag-over');

      if (!dragKarteId) return;

      const neuerStatus = zone.getAttribute('data-zone');
      const los = lose.find(l => l.id === dragKarteId);
      if (!los) return;

      // Regel: von Geplant nach Produktion nur wenn Material OK
      if (los.status === 'geplant' && neuerStatus === 'produktion') {
        if (los.materialStatus !== 'ok') {
          zeigeToast('⚠ Materialverfügbarkeit muss zuerst geprüft sein!', 'fehlt');
          return;
        }
      }

      los.status = neuerStatus;
      renderBoard();

      const statusTexte = {
        geplant:    'in Geplant verschoben',
        produktion: 'In Produktion gestartet',
        fertig:     'Als Fertig markiert ✔',
      };
      zeigeToast(`Los ${los.losNr}: ${statusTexte[neuerStatus]}`, 'ok');
    });
  });
}

// --- MATERIAL CHECK ---
window.materialCheck = function(id) {
  const los = lose.find(l => l.id === id);
  if (!los) return;

  los.materialStatus = 'pruefen';
  renderBoard();

  // Simulation: nach 1.2 Sekunden zufällig OK oder Fehlt
  const verzoegerung = 1000 + Math.random() * 600;
  setTimeout(() => {
    // 75% Wahrscheinlichkeit OK, 25% Fehlt
    const istOk = Math.random() > 0.25;
    los.materialStatus = istOk ? 'ok' : 'fehlt';
    renderBoard();

    if (istOk) {
      zeigeToast(`✔ Los ${los.losNr}: Material verfügbar — bereit für Produktion`, 'ok');
    } else {
      zeigeToast(`✖ Los ${los.losNr}: Material nicht vollständig verfügbar`, 'fehlt');
    }
  }, verzoegerung);
};

// --- LOS LÖSCHEN ---
window.losLoeschen = function(id) {
  const los = lose.find(l => l.id === id);
  if (!los) return;
  if (!confirm(`Los "${los.losNr}" wirklich löschen?`)) return;
  lose = lose.filter(l => l.id !== id);
  renderBoard();
  zeigeToast(`Los ${los.losNr} gelöscht`, 'info');
};

// --- MODAL: Los manuell hinzufügen ---
function modalOeffnen() {
  document.getElementById('fLosNr').value  = '';
  document.getElementById('fTeil').value   = '';
  document.getElementById('fStart').value  = '';
  document.getElementById('fEnde').value   = '';
  document.getElementById('fMenge').value  = '';
  document.getElementById('formFehler').classList.add('versteckt');
  document.getElementById('modalOverlay').classList.remove('versteckt');
  document.getElementById('fLosNr').focus();
}

function modalSchliessen() {
  document.getElementById('modalOverlay').classList.add('versteckt');
}

function losHinzufuegen() {
  const losNr = document.getElementById('fLosNr').value.trim();
  const teil  = document.getElementById('fTeil').value.trim();
  const start = document.getElementById('fStart').value;
  const ende  = document.getElementById('fEnde').value;
  const menge = document.getElementById('fMenge').value;

  const fehler = document.getElementById('formFehler');

  if (!losNr || !teil || !start || !ende) {
    fehler.textContent = 'Bitte alle Pflichtfelder (*) ausfüllen.';
    fehler.classList.remove('versteckt');
    return;
  }

  if (start >= ende) {
    fehler.textContent = 'Die Startzeit muss vor der Endzeit liegen.';
    fehler.classList.remove('versteckt');
    return;
  }

  lose.push({
    id: genId(),
    losNr, teil, start, ende, menge,
    status: 'geplant',
    materialStatus: null,
  });

  renderBoard();
  modalSchliessen();
  zeigeToast(`Los ${losNr} wurde angelegt`, 'ok');
}

// --- CSV UPLOAD ---
function csvVerarbeiten(datei) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const text   = e.target.result;
    const zeilen = text.trim().split(/\r?\n/);

    if (zeilen.length < 2) {
      zeigeToast('CSV ist leer oder hat kein Format.', 'fehlt');
      return;
    }

    // Erste Zeile = Header (überspringen)
    let hinzugefuegt = 0;
    let fehler = 0;

    zeilen.slice(1).forEach((zeile, i) => {
      const teile = zeile.split(';').map(s => s.trim());
      // Format: LosNr;Teil;Start;Ende;Menge(optional)
      if (teile.length < 4 || !teile[0] || !teile[1] || !teile[2] || !teile[3]) {
        fehler++;
        return;
      }
      lose.push({
        id: genId(),
        losNr: teile[0],
        teil:  teile[1],
        start: teile[2],
        ende:  teile[3],
        menge: teile[4] || '',
        status: 'geplant',
        materialStatus: null,
      });
      hinzugefuegt++;
    });

    renderBoard();

    if (hinzugefuegt > 0) {
      zeigeToast(`${hinzugefuegt} Lose importiert${fehler > 0 ? ` (${fehler} übersprungen)` : ''}`, 'ok');
    } else {
      zeigeToast('Keine Lose importiert. Format prüfen.', 'fehlt');
    }
  };
  reader.readAsText(datei, 'UTF-8');
}

// --- CSV VORLAGE generieren ---
function csvVorlageErstellen() {
  const inhalt = 'LosNr;Teil;Start;Ende;Menge\nL-001;Halterung A3;08:00;10:00;500\nL-002;Gehäuse B2;10:00;12:00;300\nL-003;Klammer C1;13:00;15:30;750';
  const blob = new Blob([inhalt], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  document.getElementById('btnCsvVorlage').href = url;
}

// --- EVENT LISTENER ---
document.getElementById('btnNeuLos').addEventListener('click', modalOeffnen);
document.getElementById('modalClose').addEventListener('click', modalSchliessen);
document.getElementById('btnAbbrechen').addEventListener('click', modalSchliessen);
document.getElementById('btnSpeichern').addEventListener('click', losHinzufuegen);

document.getElementById('modalOverlay').addEventListener('click', (e) => {
  if (e.target === document.getElementById('modalOverlay')) modalSchliessen();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') modalSchliessen();
  if (e.key === 'Enter' && !document.getElementById('modalOverlay').classList.contains('versteckt')) {
    losHinzufuegen();
  }
});

document.getElementById('csvInput').addEventListener('change', (e) => {
  const datei = e.target.files[0];
  if (datei) {
    csvVerarbeiten(datei);
    e.target.value = ''; // Reset damit dieselbe Datei nochmal geladen werden kann
  }
});

// --- DEMO-DATEN laden ---
function demoDatenLaden() {
  const demo = [
    { losNr: 'L-001', teil: 'Halterung A3',    start: '06:00', ende: '08:00', menge: '500'  },
    { losNr: 'L-002', teil: 'Gehäuse B2',       start: '08:00', ende: '10:30', menge: '300'  },
    { losNr: 'L-003', teil: 'Klammer C1',       start: '10:30', ende: '12:00', menge: '750'  },
    { losNr: 'L-004', teil: 'Federblech D4',    start: '13:00', ende: '15:00', menge: '1200' },
    { losNr: 'L-005', teil: 'Dichtring E7',     start: '15:00', ende: '17:00', menge: '2000' },
  ];

  demo.forEach(d => lose.push({
    id: genId(),
    ...d,
    status: 'geplant',
    materialStatus: null,
  }));
}

// --- START ---
zeigeDatum();
initDropZonen();
csvVorlageErstellen();
demoDatenLaden();   // Beispiel-Lose beim Start
renderBoard();

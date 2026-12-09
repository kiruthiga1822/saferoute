/* SafeRoute - Student Safety Portal (Team 06) */

// ---------- Constants ----------
const AVG_SPEED_KMPH = 12, SAFE_LIMIT = 85, CAUTION_LIMIT = 70;
const SOS_SECONDS = 30, SOS_CONTACTS = 3;
const ADMIN = { id: 'ADMIN01', pass: 'admin123' };

const MODULES = [
  ['🔐 Registration & Login', 'Register with validated details and log in securely.', 'register'],
  ['🚨 SOS Emergency Alert', 'One-touch alert with your location to contacts and admin.', 'dashboard'],
  ['🗺️ Safe Route Selection', 'Pick routes checked against safety zones.', 'routes'],
  ['📍 Location Sharing', 'Share live location with parents or admin only.', 'dashboard'],
  ['🛑 Safety Zones', 'Safe, unsafe and restricted zone information.', 'zones'],
  ['👩‍💼 Admin Dashboard', 'View students, alerts and incident reports.', 'dashboard']
];

const ROUTES = [
  { id: 'SR-01', name: 'Campus Gate to Hostel',  km: 2.4, min: 12, safety: 92, info: 'Well-lit | Police booth' },
  { id: 'SR-02', name: 'Hostel to Library',      km: 0.9, min: 5,  safety: 95, info: 'Campus patrol | CCTV' },
  { id: 'SR-03', name: 'Campus Gate to Station', km: 4.2, min: 20, safety: 79, info: 'Busy area | Police booth' },
  { id: 'SR-04', name: 'Hostel to Main Road',    km: 1.2, min: 6,  safety: 58, info: 'Poor lighting after 8 PM' },
  { id: 'SR-05', name: 'Campus Gate to Bus Stand', km: 3.1, min: 15, safety: 88, info: 'Busy area | CCTV' },
  { id: 'SR-06', name: 'Library to Bus Stand',   km: 1.8, min: 9,  safety: 74, info: 'Moderate crowd' }
];

const DEFAULT_ZONES = [
  { id: 'ZONE-01', name: 'Main Campus', area: 'Main Gate to Academic Block', status: 'Safe', description: 'Well-lit campus area with CCTV coverage and regular security patrols.' },
  { id: 'ZONE-02', name: 'Student Hostel', area: 'Hostel premises and walkways', status: 'Safe', description: 'Restricted campus accommodation with warden supervision and controlled entry.' },
  { id: 'ZONE-03', name: 'Central Library', area: 'Library building and nearby path', status: 'Safe', description: 'Monitored public study area with campus patrol and emergency assistance nearby.' },
  { id: 'ZONE-04', name: 'Main Road Junction', area: 'Main Road near the bus stop', status: 'Caution', description: 'Busy traffic area. Use designated crossings and avoid walking alone late at night.' },
  { id: 'ZONE-05', name: 'Rear Parking Area', area: 'North rear parking and service road', status: 'Restricted', description: 'Limited lighting and restricted vehicle access. Entry requires campus security approval.' }
];

// ---------- Storage helpers ----------
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const level = s => s >= SAFE_LIMIT ? 'safe' : s >= CAUTION_LIMIT ? 'medium' : 'risky';

if (load('sr_zones', null) === null) save('sr_zones', DEFAULT_ZONES);

let user = load('sr_user', null);   // {name, reg, admin?}
const canManageZones = () => Boolean(user && user.admin);

function toast(msg) {
  $('toastMsg').textContent = msg;
  bootstrap.Toast.getOrCreateInstance($('toast'), { delay: 3000 }).show();
}
function addLog(event, location, status, badge) {
  const logs = load('sr_logs', []);
  logs.unshift({ reg: user ? user.reg : '-', time: new Date().toLocaleTimeString(), event, location, status, badge });
  save('sr_logs', logs.slice(0, 50));
}

// ---------- Router ----------
const PROTECTED = ['dashboard', 'report'];
let editingZoneId = null;

function show() {
  let page = location.hash.slice(1) || 'home';
  if (!$('page-' + page)) page = 'home';
  if (PROTECTED.includes(page) && !user) {
    toast('Please login first');
    page = 'login';
    if (location.hash !== '#login') location.hash = 'login';
  }
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  $('page-' + page).classList.add('active');
  document.querySelectorAll('.nav-link').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + page));
  if (page === 'dashboard') renderDashboard();
  if (page === 'zones') renderZones();
  const menu = $('menu'); if (menu.classList.contains('show')) bootstrap.Collapse.getOrCreateInstance(menu).hide();
  window.scrollTo(0, 0);
}
function renderNav() {
  $('navUser').innerHTML = user
    ? `<span class="text-white small">${esc(user.name)}</span><button class="btn btn-outline-light btn-sm" id="logoutBtn">Logout</button>`
    : `<a href="#login" class="btn btn-outline-light btn-sm">Login</a><a href="#register" class="btn btn-primary btn-sm">Register</a>`;
  if (user) $('logoutBtn').onclick = () => { user = null; localStorage.removeItem('sr_user'); renderNav(); location.hash = 'login'; };
}

// ---------- Home ----------
$('moduleCards').innerHTML = MODULES.map((m, i) => `
  <a class="col-md-6 col-lg-4 text-decoration-none text-reset home-module-link" href="#${m[2]}">
    <div class="card h-100 shadow-sm mod mod${i}"><div class="card-body">
      <h5>${m[0]}</h5><p class="text-muted mb-0">${m[1]}</p></div>
    </div>
  </a>`).join('');

// ---------- Register / Login ----------
$('regForm').onsubmit = e => {
  e.preventDefault();
  const users = load('sr_users', []), reg = $('rReg').value.trim().toUpperCase(), msg = $('regMsg');
  if ($('rPass').value !== $('rPass2').value) { msg.className = 'col-12 small text-danger'; msg.textContent = 'Passwords do not match.'; return; }
  if (users.some(u => u.reg === reg)) { msg.className = 'col-12 small text-danger'; msg.textContent = 'This register number is already registered.'; return; }
  users.push({ name: $('rName').value.trim(), reg, email: $('rEmail').value, phone: $('rPhone').value,
               dept: $('rDept').value, ec: $('rEc').value, pass: $('rPass').value });
  save('sr_users', users);
  e.target.reset(); msg.textContent = '';
  toast('Registration successful. Please login.');
  location.hash = 'login';
};

$('loginForm').onsubmit = e => {
  e.preventDefault();
  const id = $('loginId').value.trim().toUpperCase(), pass = $('loginPass').value, msg = $('loginMsg');
  if (id === ADMIN.id && pass === ADMIN.pass) user = { name: 'Admin', reg: ADMIN.id, admin: true };
  else {
    const u = load('sr_users', []).find(x => x.reg === id && x.pass === pass);
    if (!u) { msg.textContent = 'Invalid login details.'; return; }
    user = { name: u.name, reg: u.reg, dept: u.dept };
  }
  msg.textContent = ''; e.target.reset();
  save('sr_user', user); renderNav();
  location.hash = 'dashboard';
};

// ---------- Dashboard ----------
function renderDashboard() {
  const logs = load('sr_logs', []).filter(l => user.admin || l.reg === user.reg);
  const trip = load('sr_trip', null), done = load('sr_done_' + user.reg, 0);
  const users = load('sr_users', []);
  $('dashTitle').textContent = user.admin ? 'Admin Dashboard' : 'Welcome, ' + user.name;
  $('dashSub').textContent = user.admin ? 'All students and alerts' : `Register No: ${user.reg} | ${user.dept || ''}`;
  const stats = user.admin
    ? [
        ['Registered Students', users.length],
        ['Incident Reports', logs.filter(l => l.event === 'Incident Report').length],
        ['SOS Alerts', logs.filter(l => l.event === 'SOS Alert').length],
        ['Trips Completed', logs.filter(l => l.event === 'Trip Completed').length]
      ]
    : [
        ['Trips Completed', done], ['SOS Alerts Sent', logs.filter(l => l.event === 'SOS Alert').length],
        ['Incidents Reported', logs.filter(l => l.event === 'Incident Report').length], ['Emergency Contacts', SOS_CONTACTS]
      ];
  $('stats').innerHTML = stats.map(s => `<div class="col-6 col-lg-3"><div class="card stat-card shadow-sm"><div class="card-body py-2">
    <small class="text-muted">${s[0]}</small><div class="num">${s[1]}</div></div></div></div>`).join('');

  $('tripBox').innerHTML = trip
    ? `<h5>${esc(trip.name)}</h5><p class="text-muted mb-2">${trip.km} km | ${trip.min} min | ${esc(trip.info)}</p>
       <span class="badge bg-${level(trip.safety) === 'safe' ? 'success' : level(trip.safety) === 'medium' ? 'warning text-dark' : 'danger'}">Safety ${trip.safety}%</span>
       <span class="badge bg-danger">LIVE</span>
       <button class="btn btn-success btn-sm d-block mt-3" id="doneTrip">Complete Trip</button>`
    : `<p class="mb-0 text-muted">No trip started. Choose one from <a href="#routes">Safe Routes</a>.</p>`;
  if (trip) $('doneTrip').onclick = () => {
    save('sr_done_' + user.reg, done + 1); localStorage.removeItem('sr_trip');
    addLog('Trip Completed', trip.name, 'Completed', 'secondary'); renderDashboard(); toast('Trip completed');
  };

  $('logBody').innerHTML = logs.length
    ? logs.map(l => `<tr><td>${l.time}</td><td>${esc(l.event)}</td><td>${esc(l.location)}</td><td><span class="badge bg-${l.badge}">${esc(l.status)}</span></td></tr>`).join('')
    : '<tr><td colspan="4" class="text-center text-muted">No activity yet</td></tr>';

  $('adminBox').classList.toggle('d-none', !user.admin);
  if (user.admin) {
    $('studentBody').innerHTML = users.length
      ? users.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.reg)}</td><td>${esc(u.phone)}</td><td>${esc(u.dept)}</td></tr>`).join('')
      : '<tr><td colspan="4" class="text-center text-muted">No students registered</td></tr>';
    const reports = load('sr_reports', []);
    $('reportBody').innerHTML = reports.length
      ? reports.map(r => `<tr><td>${esc(r.time)}</td><td>${esc(r.reg)}</td><td>${esc(r.location)}</td><td>${esc(r.type)}</td><td>${esc(r.details)}</td></tr>`).join('')
      : '<tr><td colspan="5" class="text-center text-muted">No incident reports submitted</td></tr>';
    renderZones();
  }
}

function renderZones() {
  const zones = load('sr_zones', []);
  const statusClass = { Safe: 'success', Caution: 'warning text-dark', Restricted: 'danger' };
  $('zoneCards').innerHTML = zones.length
    ? zones.map(z => `<div class="col-md-6 col-lg-4"><div class="card h-100 shadow-sm"><div class="card-body">
        <div class="d-flex justify-content-between align-items-start gap-2"><h5>${esc(z.name)}</h5>
        <span class="badge bg-${statusClass[z.status] || 'secondary'}">${esc(z.status)}</span></div>
        <p class="mb-1"><strong>Area:</strong> ${esc(z.area)}</p><p class="text-muted mb-0">${esc(z.description)}</p>
      </div></div></div>`).join('')
    : '<div class="col-12"><p class="text-muted">No safety zones have been added yet.</p></div>';

  if (!$('adminZoneBody')) return;
  $('adminZoneBody').innerHTML = zones.length
    ? zones.map(z => `<tr><td>${esc(z.name)}</td><td>${esc(z.area)}</td><td><span class="badge bg-${statusClass[z.status] || 'secondary'}">${esc(z.status)}</span></td>
        <td>${esc(z.description)}</td><td class="text-nowrap">
        <button class="btn btn-sm btn-outline-primary me-1" data-zone-edit="${esc(z.id)}">Edit</button>
        <button class="btn btn-sm btn-outline-danger" data-zone-delete="${esc(z.id)}">Delete</button></td></tr>`).join('')
    : '<tr><td colspan="5" class="text-center text-muted">No safety zones added</td></tr>';

  $('adminZoneBody').querySelectorAll('[data-zone-edit]').forEach(button => {
    button.onclick = () => {
      if (!canManageZones()) { toast('Admin access required'); return; }
      const zone = zones.find(z => z.id === button.dataset.zoneEdit);
      if (!zone) return;
      editingZoneId = zone.id;
      $('zoneName').value = zone.name;
      $('zoneArea').value = zone.area;
      $('zoneStatus').value = zone.status;
      $('zoneDescription').value = zone.description;
      $('zoneSaveBtn').textContent = 'Save Changes';
      $('zoneCancelBtn').classList.remove('d-none');
      $('zoneName').focus();
    };
  });
  $('adminZoneBody').querySelectorAll('[data-zone-delete]').forEach(button => {
    button.onclick = () => {
      if (!canManageZones()) { toast('Admin access required'); return; }
      const remaining = load('sr_zones', []).filter(z => z.id !== button.dataset.zoneDelete);
      save('sr_zones', remaining);
      if (editingZoneId === button.dataset.zoneDelete) resetZoneForm();
      renderZones();
      toast('Safety zone deleted');
    };
  });
}

function resetZoneForm() {
  editingZoneId = null;
  $('zoneForm').reset();
  $('zoneSaveBtn').textContent = 'Add Zone';
  $('zoneCancelBtn').classList.add('d-none');
}

$('zoneForm').onsubmit = e => {
  e.preventDefault();
  if (!canManageZones()) { toast('Admin access required'); return; }
  const isEditing = Boolean(editingZoneId);
  const zones = load('sr_zones', []);
  const zone = {
    id: editingZoneId || String(Date.now()),
    name: $('zoneName').value.trim(),
    area: $('zoneArea').value.trim(),
    status: $('zoneStatus').value,
    description: $('zoneDescription').value.trim()
  };
  if (editingZoneId) {
    const index = zones.findIndex(z => z.id === editingZoneId);
    if (index === -1) { toast('Zone no longer exists. Refresh and try again.'); return; }
    zones[index] = zone;
  } else {
    zones.unshift(zone);
  }
  save('sr_zones', zones);
  resetZoneForm();
  renderZones();
  toast(isEditing ? 'Safety zone updated' : 'Safety zone added');
};
$('zoneCancelBtn').onclick = resetZoneForm;

$('sosConfirm').onclick = () => {
  const loc = $('sosLoc').value.trim() || 'Location unavailable (last known sent)';
  addLog('SOS Alert', loc, 'Delivered', 'success');
  bootstrap.Modal.getInstance($('sosModal')).hide();
  toast(`SOS sent to ${SOS_CONTACTS} contacts within ${SOS_SECONDS} seconds`);
  if ($('page-dashboard').classList.contains('active')) renderDashboard();
};
// SOS modal only works when logged in
$('sosModal').addEventListener('show.bs.modal', e => { if (!user) { e.preventDefault(); location.hash = 'login'; } });

// ---------- Routes ----------
function renderRoutes() {
  const minS = +$('minSafe').value, maxD = +$('maxDist').value;
  $('minSafeVal').textContent = minS; $('maxDistVal').textContent = maxD;
  const list = ROUTES.filter(r => r.safety >= minS && r.km <= maxD);
  $('routeGrid').innerHTML = list.length ? list.map(r => `
    <div class="col-md-6 col-lg-4"><div class="card h-100 shadow-sm">
      <div class="route-banner bg-${level(r.safety)}">${r.id}</div>
      <div class="card-body d-flex flex-column">
        <h5>${r.name}</h5>
        <p class="text-muted small">${r.km} km | ${r.min} min | ${r.info}</p>
        <div class="d-flex justify-content-between align-items-center mt-auto">
          <b class="${level(r.safety)}">Safety ${r.safety}%</b>
          <button class="btn btn-primary btn-sm" data-id="${r.id}">Select Route</button>
        </div></div></div></div>`).join('')
    : '<p class="text-muted">No routes match the filters.</p>';
  $('routeGrid').querySelectorAll('button').forEach(b => b.onclick = () => {
    if (!user) { toast('Please login first'); location.hash = 'login'; return; }
    const r = ROUTES.find(x => x.id === b.dataset.id);
    save('sr_trip', r); addLog('Trip Started', r.name, r.safety < CAUTION_LIMIT ? 'Unsafe' : 'Started', r.safety < CAUTION_LIMIT ? 'danger' : 'info');
    toast(r.safety < CAUTION_LIMIT ? 'Warning: unsafe route. Share live location!' : 'Trip started: ' + r.name);
    location.hash = 'dashboard';
  });
}
$('minSafe').oninput = $('maxDist').oninput = renderRoutes;

// ---------- Trip Planner (Exp 10) ----------
$('plannerBody').innerHTML = ROUTES.map((r, i) => `<tr><td>${r.id}</td><td>${r.name}</td><td>${r.km}</td><td>${r.safety}</td>
  <td><input type="number" min="0" value="0" class="form-control form-control-sm trips" id="trips${i}"></td><td id="rt${i}">0.00</td></tr>`).join('');

function calcTrip() {
  let totalDist = 0, weighted = 0;
  ROUTES.forEach((r, i) => {
    const inp = $('trips' + i);
    let n = parseInt(inp.value, 10);
    if (isNaN(n) || n < 0) { n = 0; inp.value = 0; }
    const d = r.km * n; totalDist += d; weighted += d * r.safety;
    $('rt' + i).textContent = d.toFixed(2);
  });
  const time = totalDist / AVG_SPEED_KMPH * 60, avg = totalDist > 0 ? weighted / totalDist : 0;
  let text = 'No trips selected', cls = '';
  if (totalDist > 0) {
    if (avg >= SAFE_LIMIT) { text = 'Safe'; cls = 'safe'; }
    else if (avg >= CAUTION_LIMIT) { text = 'Moderate - Use Caution'; cls = 'medium'; }
    else { text = 'Risky - Share Live Location'; cls = 'risky'; }
  }
  $('pDist').textContent = totalDist.toFixed(2); $('pTime').textContent = time.toFixed(1); $('pSafe').textContent = avg.toFixed(2);
  $('pStatus').textContent = text; $('pStatus').className = cls;
  $('pSos').textContent = `SOS alert will notify ${SOS_CONTACTS} contacts within ${SOS_SECONDS} seconds.`;
}
document.querySelectorAll('.trips').forEach(i => i.oninput = calcTrip);
$('pReset').onclick = () => { document.querySelectorAll('.trips').forEach(i => i.value = 0); calcTrip(); };

// ---------- Report incident ----------
$('reportForm').onsubmit = e => {
  e.preventDefault();
  const location = $('incLoc').value.trim(), type = $('incType').value, details = $('incMsg').value.trim();
  const reports = load('sr_reports', []);
  reports.unshift({ reg: user.reg, time: new Date().toLocaleString(), location, type, details });
  save('sr_reports', reports);
  addLog('Incident Report', location + ' (' + type + ')', 'Under Review', 'warning text-dark');
  e.target.reset(); toast('Incident report submitted');
  location.hash = 'dashboard';
};

// ---------- Start ----------
window.addEventListener('hashchange', show);
renderNav(); renderRoutes(); calcTrip(); show();

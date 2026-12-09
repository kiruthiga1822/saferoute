'use strict';
/* ---------- error catcher (shows JS errors on screen) ---------- */
window.addEventListener('error', e => {
  const a = document.getElementById('app');
  if (a) a.insertAdjacentHTML('afterbegin', '<div class="msg bad">JS error: ' + e.message + ' (line ' + e.lineno + ')</div>');
});

/* ---------- helpers & demo database (localStorage) ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const C0 = [10.9985, 77.027]; // map centre (Singanallur)
const save = d => { localStorage.sr = JSON.stringify(d); };
const DEMO_ADMINS = [
  { id: 'KIRUTHIGA', name: 'Kiruthiga', email: 'kiruthiga@saferoute.demo', pw: 'Admin@123', role: 'admin' },
  { id: 'HARSHAVARTHAN', name: 'Harshavarthan', email: 'harshavarthan@saferoute.demo', pw: 'Admin@123', role: 'admin' },
  { id: 'LAKSHMIMAYADEVI', name: 'Lakshmi Mayadevi', email: 'lakshmimayadevi@saferoute.demo', pw: 'Admin@123', role: 'admin' },
  { id: 'HARISIVAPRAKASH', name: 'Harisivaprakash', email: 'harisivaprakash@saferoute.demo', pw: 'Admin@123', role: 'admin' }
];
const DEFAULT_ADMIN = { id: 'ADMIN', name: 'Demo Admin', email: 'admin@saferoute.demo', pw: 'Admin@123', role: 'admin' };
function seed() {
  const d = {
    users: [
      DEFAULT_ADMIN, ...DEMO_ADMINS,
      { id: 'PARENT1', name: 'Demo Parent', email: 'parent@saferoute.demo', pw: 'Parent@123', role: 'parent' }
    ],
    alerts: [], incidents: [], trips: [], locs: {}, nid: 10,
    zones: [
      { id: 1, name: 'College Campus', type: 'safe', lat: 10.9985, lng: 77.027, r: 300, desc: 'Sample safe zone' },
      { id: 2, name: 'Poorly Lit Underpass', type: 'unsafe', lat: 11.003, lng: 77.034, r: 200, desc: 'Sample unsafe zone' },
      { id: 3, name: 'Construction Site', type: 'restricted', lat: 10.992, lng: 77.02, r: 150, desc: 'Sample restricted zone' }
    ]
  };
  save(d); return d;
}
const DB = () => {
  const d = JSON.parse(localStorage.sr || 'null') || seed();
  let changed = false;
  [DEFAULT_ADMIN, ...DEMO_ADMINS].forEach(admin => {
    const existing = d.users.find(u => u.id === admin.id && u.role === 'admin');
    if (!existing) {
      d.users.push(admin);
      changed = true;
    } else if (existing.pw !== admin.pw) {
      existing.pw = admin.pw;
      changed = true;
    }
  });
  if (changed) save(d);
  return d;
};
const me = () => DB().users.find(u => u.id === sessionStorage.me);
const ZC = { safe: '#16a34a', unsafe: '#dc2626', restricted: '#f97316' };
const level = s => s >= 85 ? 'Safe' : s >= 70 ? 'Moderate' : 'Risky';
const badge = s => `<span class="badge ${level(s)}">${level(s)} (${s})</span>`;
const now = () => new Date().toLocaleString();
const km = (a, b) => { // haversine distance
  const R = 6371, r = x => x * Math.PI / 180;
  const dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
function zoneWarn(p) {
  return DB().zones.filter(z => z.type !== 'safe' && km(p, [z.lat, z.lng]) * 1000 <= z.r + 100)
    .map(z => `⚠️ Near/inside ${z.type} zone: ${esc(z.name)}`);
}
function mkMap(id, click) {
  if (typeof L === 'undefined') {
    document.getElementById(id).innerHTML = '<div class="msg bad">Map could not load. Check your internet connection (Leaflet CDN).</div>';
    return { setView() {}, removeLayer() {}, on() {} };
  }
  const m = L.map(id).setView(C0, 14);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(m);
  DB().zones.forEach(z => L.circle([z.lat, z.lng], { radius: z.r, color: ZC[z.type] })
    .addTo(m).bindPopup(`<b>${esc(z.name)}</b><br>${z.type}<br>${esc(z.desc)}`));
  if (click) m.on('click', click);
  return m;
}
const $v = id => document.getElementById(id).value.trim();

/* ---------- router with role guards ---------- */
const need = { '/dash': ['student'], '/sos': ['student'], '/planner': ['student'], '/incidents': ['student', 'admin'],
  '/admin': ['admin'], '/parent': ['parent'], '/zones': ['student', 'admin', 'parent'] };
function nav() {
  const u = me(), l = (h, t) => `<a href="#${h}">${t}</a>`;
  let h = l('/', 'Home') + l('/calc', 'Trip Calculator');
  if (!u) h += l('/login', 'Student / Parent Login') + l('/register', 'Register') + l('/admin-login', 'Admin Login');
  else {
    if (u.role === 'student') h += l('/dash', 'Dashboard') + l('/sos', 'SOS') + l('/planner', 'Planner');
    if (u.role === 'admin') h += l('/admin', 'Admin');
    if (u.role === 'parent') h += l('/parent', 'Parent');
    if (u.role !== 'parent') h += l('/incidents', 'Incidents');
    h += l('/zones', 'Zones') + `<a href="#/" id="logout">Logout (${esc(u.name.split(' ')[0])})</a>`;
  }
  $('#nav').innerHTML = h;
  const o = $('#logout');
  if (o) o.onclick = () => { sessionStorage.removeItem('me'); setTimeout(render, 0); };
}
const R = { '/': home, '/login': login, '/admin-login': adminLogin, '/register': register, '/dash': dash, '/sos': sos, '/planner': planner,
  '/zones': zones, '/incidents': incidents, '/calc': calc, '/admin': admin, '/parent': parent };
function render() {
  const p = location.hash.slice(1) || '/', u = me();
  nav();
  if (need[p] && (!u || !need[p].includes(u.role))) {
    const loginPath = need[p].length === 1 && need[p][0] === 'admin' ? '/admin-login' : '/login';
    const loginLabel = loginPath === '/admin-login' ? 'Admin Login' : 'log in';
    $('#app').innerHTML = `<div class="msg bad">Access denied. Please <a href="#${loginPath}">${loginLabel}</a> with an authorised role.</div>`; return;
  }
  try { (R[p] || home)(); }
  catch (e) { $('#app').innerHTML = '<div class="msg bad">Page error: ' + esc(e.message) + '</div>'; console.error(e); }
}
window.onhashchange = render;
window.onload = () => { if (localStorage.dark) document.body.classList.add('dark'); render(); };
$('#theme').onclick = () => { document.body.classList.toggle('dark'); localStorage.dark = document.body.classList.contains('dark') ? 1 : ''; };

/* ---------- landing ---------- */
function home() {
  const mods = [
    ['🚨', 'SOS Alert', 'Confirm, countdown and GPS-tagged alert record.', '/sos'],
    ['🗺️', 'Safe Route Planner', 'Compare routes with demo safety scores.', '/planner'],
    ['📍', 'Live Tracking', 'Consent-based location sharing.', '/dash'],
    ['🛑', 'Safety Zones', 'Safe, unsafe and restricted areas.', '/zones'],
    ['📝', 'Incident Reports', 'Report and track status.', '/incidents'],
    ['🧮', 'Trip Calculator', 'JavaScript safety experiment.', '/calc']
  ];
  $('#app').innerHTML = `<section class="hero"><h1>Your Safety, Our Priority.</h1>
    <p>A student safety, emergency alert and safe travel portal.</p>
    <a class="btn" href="#/register">Get Started</a><a class="btn ghost" style="color:#fff;border-color:#fff" href="#/" id="ex">Explore Features</a></section>
    <section id="features"><h2>Core Modules</h2><div class="grid">${mods.map(m => `<a class="card" href="#${m[3]}" style="text-decoration:none;color:inherit" aria-label="Open ${m[1]}"><div class="big">${m[0]}</div><h3>${m[1]}</h3><p>${m[2]}</p></a>`).join('')}</div></section>
    <section class="card"><h2>Safety Tip of the Day</h2><p id="tip"></p></section>
    <section class="card"><h2>FAQ</h2><p><b>Does SOS really contact anyone?</b><br>No. In demo mode it only records the alert locally. Real delivery needs a configured backend.</p>
    <p><b>Is the route safety score real?</b><br>No, it is sample data, not live crime information.</p></section>`;
  const tips = ['Share your trip with a trusted contact.', 'Prefer well-lit, busy roads at night.', 'Keep your phone charged before travelling.', 'Know your nearest safe zone.'];
  $('#tip').textContent = tips[new Date().getDate() % tips.length];
  $('#ex').onclick = e => { e.preventDefault(); $('#features').scrollIntoView({ behavior: 'smooth' }); };
}

/* ---------- register / login ---------- */
const F = (id, label, type = 'text', x = '') => `<label for="${id}">${label}</label><input id="${id}" type="${type}" ${x}><div class="err" id="e_${id}"></div>`;
function register() {
  $('#app').innerHTML = `<div class="card" style="max-width:560px;margin:auto"><h2>Student Registration</h2><form id="f" novalidate>
    ${F('name', 'Full Name')}${F('reg', 'Register Number (e.g. 311523104001)')}${F('email', 'Institutional Email', 'email')}${F('mob', 'Mobile (10 digits)', 'tel')}
    ${F('dept', 'Department')}${F('dob', 'Date of Birth', 'date')}${F('pw', 'Password (min 8)', 'password')}${F('pw2', 'Confirm Password', 'password')}
    ${F('ecn', 'Emergency Contact Name')}${F('ecp', 'Emergency Contact Number', 'tel')}
    <label for="mode">Travel Mode</label><select id="mode"><option>Walk</option><option>Bike</option><option>Bus</option><option>Car</option></select>
    <label for="res">Residence</label><select id="res"><option>Hostel</option><option>Day Scholar</option></select>
    <label><input type="checkbox" id="cons" style="width:auto"> I consent to share my location with authorised guardians/admins</label>
    <button class="btn" type="submit">Register</button><div id="msgout"></div></form></div>`;
  $('#f').onsubmit = e => {
    e.preventDefault();
    const er = {}, d = DB();
    const v = {
      name: $v('name'), reg: $v('reg').toUpperCase().replace(/\s/g, ''), email: $v('email').toLowerCase(),
      mob: $v('mob').replace(/\D/g, '').slice(-10), dept: $v('dept'), dob: $v('dob'),
      pw: $('#pw').value, pw2: $('#pw2').value, ecn: $v('ecn'), ecp: $v('ecp').replace(/\D/g, '').slice(-10)
    };
    ['name', 'dept', 'dob', 'ecn'].forEach(k => { if (!v[k]) er[k] = 'Required'; });
    if (!/^[A-Z0-9]{6,15}$/.test(v.reg)) er.reg = 'Register number: 6-15 letters/digits, no spaces';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) er.email = 'Invalid email';
    if (!/^[6-9]\d{9}$/.test(v.mob)) er.mob = 'Must be a 10-digit Indian mobile number';
    if (!/^[6-9]\d{9}$/.test(v.ecp)) er.ecp = 'Must be a 10-digit number';
    if (v.pw.length < 8) er.pw = 'Minimum 8 characters';
    if (v.pw !== v.pw2) er.pw2 = 'Passwords do not match';
    if (d.users.some(u => u.id === v.reg || u.email === v.email)) er.email = 'Account already exists';
    document.querySelectorAll('.err').forEach(x => x.textContent = '');
    Object.keys(er).forEach(k => { const el = $('#e_' + k); if (el) el.textContent = er[k]; });
    if (Object.keys(er).length) {
      $('#msgout').innerHTML = '<div class="msg bad">Please fix the red errors: ' + Object.keys(er).join(', ') + '</div>';
      return;
    }
    d.users.push({ id: v.reg, name: v.name, email: v.email, mob: v.mob, dept: v.dept, dob: v.dob, pw: v.pw, role: 'student',
      ec: [{ name: v.ecn, phone: v.ecp }], mode: $v('mode'), res: $v('res'), consent: $('#cons').checked });
    save(d);
    $('#msgout').innerHTML = '<div class="msg ok">Registered successfully! <a href="#/login">Go to login</a></div>';
  };
}
function login() {
  $('#app').innerHTML = `<div class="card" style="max-width:420px;margin:auto"><h2>Student / Parent Login</h2><form id="f">
    ${F('id', 'Student ID or Email')}${F('pw', 'Password', 'password')}
    <label><input type="checkbox" id="show" style="width:auto"> Show password</label>
    <label><input type="checkbox" id="rem" style="width:auto"> Remember me</label>
    <button class="btn" type="submit">Login</button> <a href="#/login" id="fp">Forgot password?</a><div id="msgout"></div></form>
    <p><a href="#/admin-login">Admin? Sign in separately</a></p>
    <p class="err">Demo parent: parent@saferoute.demo / Parent@123</p></div>`;
  $('#show').onchange = e => { $('#pw').type = e.target.checked ? 'text' : 'password'; };
  $('#fp').onclick = e => { e.preventDefault(); $('#msgout').innerHTML = '<div class="msg warn">Password reset needs a configured backend (not available in demo mode).</div>'; };
  $('#f').onsubmit = e => {
    e.preventDefault();
    const id = $v('id').toLowerCase().replace(/\s/g, '');
    const u = DB().users.find(x =>
      (x.id.toLowerCase() === id || x.email === id) && x.pw === $('#pw').value);
    if (!u) { $('#msgout').innerHTML = '<div class="msg bad">Invalid credentials.</div>'; return; }
    if (u.role === 'admin') {
      $('#msgout').innerHTML = '<div class="msg warn">Admin accounts must sign in through <a href="#/admin-login">Admin Login</a>.</div>';
      return;
    }
    sessionStorage.me = u.id;
    const target = { admin: '/admin', parent: '/parent', student: '/dash' }[u.role];
    if (location.hash === '#' + target) render(); else location.hash = target;
  };
}
function adminLogin() {
  $('#app').innerHTML = `<div class="card" style="max-width:420px;margin:auto"><h2>Admin Login</h2>
    <p>Sign in with an administrator account to access student information and safety records.</p>
    <form id="adminF">${F('adminId', 'Admin ID or Email')}${F('adminPw', 'Password', 'password')}
      <button class="btn" type="submit">Sign in as Admin</button><div id="msgout"></div>
    </form><p class="err">Demo admin password for all accounts: Admin@123</p>
    <p><a href="#/login">Student / Parent Login</a></p></div>`;
  $('#adminF').onsubmit = e => {
    e.preventDefault();
    const id = $v('adminId').toLowerCase().replace(/\s/g, '');
    const u = DB().users.find(x => x.role === 'admin' &&
      (x.id.toLowerCase() === id || x.email === id) && x.pw === $('#adminPw').value);
    if (!u) {
      $('#msgout').innerHTML = '<div class="msg bad">Invalid admin credentials.</div>';
      return;
    }
    sessionStorage.me = u.id;
    if (location.hash === '#/admin') render(); else location.hash = '/admin';
  };
}

/* ---------- student dashboard + live tracking ---------- */
let watchId = null;
function dash() {
  const u = me(), d = DB(), al = d.alerts.filter(a => a.uid === u.id), tr = d.trips.filter(t => t.uid === u.id);
  const avg = tr.length ? Math.round(tr.reduce((s, t) => s + t.score, 0) / tr.length) : null;
  $('#app').innerHTML = `<h2>Welcome, ${esc(u.name)} 👋</h2><p>${esc(u.id)} · ${esc(u.dept)} · ${esc(u.mode)}</p>
  <div class="grid">
   <div class="card"><div>Safety Score (avg of trips)</div><div class="big">${avg ?? '—'}</div>${avg ? badge(avg) : 'No trips yet'}</div>
   <div class="card"><div>Trips</div><div class="big">${tr.length}</div></div>
   <div class="card"><div>Alerts</div><div class="big">${al.length}</div></div>
   <div class="card"><div>Location sharing</div><div class="big">${u.consent ? 'On' : 'Off'}</div><button class="btn ghost" id="cons">Toggle consent</button></div></div>
  <div class="grid">${[['/sos', '🚨 Send SOS'], ['/planner', '🗺️ Plan Safe Trip'], ['/zones', '🛑 Safety Zones'], ['/incidents', '📝 Report Incident']].map(q => `<a class="card btn" style="text-align:center" href="#${q[0]}">${q[1]}</a>`).join('')}</div>
  <div class="card"><h3>Live Location</h3><p id="gps">GPS: not tracking</p><div id="warn"></div>
   <button class="btn ok" id="st">Start Tracking</button><button class="btn bad" id="sp">Stop Tracking</button>
   <button class="btn sec" id="ci">✅ I reached safely (Check-in)</button><div id="ciout"></div></div>
  <div class="card"><h3>Emergency Contacts</h3>${(u.ec || []).map(c => `<p>${esc(c.name)} – ${esc(c.phone)}</p>`).join('')}</div>
  <div class="card"><h3>Recent Trips</h3>${tr.length ? tr.slice(-5).reverse().map(t => `<p>${esc(t.when)}: ${t.dist.toFixed(1)} km, ${esc(t.route)} ${badge(t.score)}</p>`).join('') : '<p>No trips yet.</p>'}</div>`;
  $('#cons').onclick = () => { const x = DB(); x.users.find(a => a.id === u.id).consent = !u.consent; save(x); dash(); };
  $('#ci').onclick = () => { $('#ciout').innerHTML = `<div class="msg ok">Check-in recorded locally at ${now()}.</div>`; };
  const g = $('#gps');
  $('#st').onclick = () => {
    if (!navigator.geolocation) { g.textContent = 'Geolocation unsupported'; return; }
    if (watchId !== null) return;
    g.textContent = 'GPS: searching…';
    watchId = navigator.geolocation.watchPosition(p => {
      const pt = [p.coords.latitude, p.coords.longitude], x = DB();
      x.locs[u.id] = { lat: pt[0], lng: pt[1], t: now(), live: true, share: !!u.consent }; save(x);
      g.textContent = `🟢 LIVE: ${pt[0].toFixed(5)}, ${pt[1].toFixed(5)} (${now()})`;
      $('#warn').innerHTML = zoneWarn(pt).map(w => `<div class="msg warn">${w}</div>`).join('');
    }, err => {
      const l = DB().locs[u.id];
      g.textContent = `🔴 GPS unavailable (${err.message}). ` + (l ? `Last known (NOT live): ${l.lat.toFixed(5)}, ${l.lng.toFixed(5)} at ${l.t}` : 'No last known location.');
    }, { enableHighAccuracy: true });
  };
  $('#sp').onclick = () => {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null; g.textContent = 'GPS: tracking stopped';
    const x = DB(); if (x.locs[u.id]) { x.locs[u.id].live = false; save(x); }
  };
}

/* ---------- SOS ---------- */
function sos() {
  const u = me();
  const draw = () => {
    const al = DB().alerts.filter(a => a.uid === u.id).reverse();
    $('#hist').innerHTML = al.length ? `<div class="tbl"><table><tr><th>ID</th><th>Type</th><th>Time</th><th>Location</th><th>Status</th><th></th></tr>${al.map(a => `<tr><td>${a.id}</td><td>${esc(a.type)}</td><td>${a.t}</td><td>${esc(a.loc)}</td><td>${esc(a.status)}</td><td>${a.status.startsWith('Active') ? `<button class="btn ghost" data-c="${a.id}">Cancel</button>` : ''}</td></tr>`).join('')}</table></div>` : '<p>No alerts yet.</p>';
    document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
      if (!confirm('Cancel this alert?')) return;
      const d = DB(); d.alerts.find(a => a.id === b.dataset.c).status = 'Cancelled by student'; save(d); draw();
    });
  };
  $('#app').innerHTML = `<div class="center"><h2>Emergency SOS</h2><button class="sos" id="b">SOS</button></div>
   <div id="step"></div><div class="card"><h3>Alert History</h3><div id="hist"></div></div>`;
  draw();
  $('#b').onclick = () => {
    $('#step').innerHTML = `<div class="card"><h3>Confirm emergency</h3><label for="ty">Type</label><select id="ty"><option>Medical</option><option>Harassment</option><option>Accident</option><option>Feeling unsafe</option></select>
      <label for="mg">Message (optional)</label><textarea id="mg"></textarea>
      <button class="btn bad" id="yes">Yes, trigger alert</button><button class="btn ghost" id="no">No, go back</button></div>`;
    $('#no').onclick = () => { $('#step').innerHTML = ''; };
    $('#yes').onclick = () => {
      const type = $v('ty'), msg = $v('mg');
      let n = 5;
      $('#step').innerHTML = `<div class="card"><div class="count" id="n">${n}</div><p class="center">Alert will be recorded… </p><div class="center"><button class="btn ghost" id="x">Cancel</button></div></div>`;
      const iv = setInterval(() => { n--; $('#n').textContent = n; if (n <= 0) { clearInterval(iv); fire(type, msg); } }, 1000);
      $('#x').onclick = () => { clearInterval(iv); $('#step').innerHTML = '<div class="msg ok">Countdown cancelled. No alert created.</div>'; };
    };
  };
  function fire(type, msg) {
    const make = loc => {
      const d = DB(), a = { id: 'SOS-' + (d.nid++), uid: u.id, name: u.name, type, msg, t: now(), loc, status: 'Active (DEMO – not delivered)' };
      d.alerts.push(a); save(d);
      $('#step').innerHTML = `<div class="card"><div class="msg warn"><b>${a.id}</b> recorded at ${a.t}. <b>DEMO ALERT – NO SMS, email or call was sent.</b> Location: ${esc(loc)}</div>
       <h4>Emergency contacts (call them yourself)</h4>${(u.ec || []).map(c => `<p>${esc(c.name)}: <a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></p>`).join('')}
       <h4>Response timeline</h4><p>✔ ${a.t} – Alert record created<br>⏳ Awaiting admin review<br>⬜ Resolution</p>
       <p>In a real emergency call <a href="tel:112">112</a>.</p></div>`;
      draw();
    };
    if (!navigator.geolocation) return make('GPS unsupported');
    navigator.geolocation.getCurrentPosition(p => {
      const d = DB(); d.locs[u.id] = { lat: p.coords.latitude, lng: p.coords.longitude, t: now(), live: true, share: !!u.consent }; save(d);
      make(`${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)} (live GPS)`);
    }, () => {
      const l = DB().locs[u.id];
      make(l ? `Last known ${l.lat.toFixed(5)}, ${l.lng.toFixed(5)} at ${l.t} (NOT live)` : 'Unavailable (GPS denied, no last known location)');
    }, { timeout: 8000 });
  }
}

/* ---------- safe route planner ---------- */
function planner() {
  let pts = [], layers = [], chosen = null;
  $('#app').innerHTML = `<h2>Safe Route Planner</h2><div class="msg warn">Safety scores are <b>sample/demo values</b>, not live crime or hazard data.</div>
   <p>Click the map to set <b>Start</b>, then <b>Destination</b>.</p>
   <label for="mode">Travel mode</label><select id="mode"><option value="5">Walk</option><option value="12">Bike</option><option value="25">Bus/Car</option></select>
   <label for="dep">Departure time</label><input id="dep" type="time" value="18:00">
   <button class="btn ghost" id="loc">📍 Use my location as start</button><button class="btn ghost" id="rs">Reset</button>
   <div id="map" class="map"></div><div id="routes"></div>`;
  const map = mkMap('map', e => add([e.latlng.lat, e.latlng.lng]));
  function add(p) {
    if (pts.length >= 2) return;
    pts.push(p); layers.push(L.marker(p).addTo(map).bindTooltip(pts.length === 1 ? 'Start' : 'Destination'));
    if (pts.length === 2) show();
  }
  $('#loc').onclick = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => {
    if (pts.length === 0) { add([p.coords.latitude, p.coords.longitude]); map.setView(pts[0], 15); }
  }, e => alert('GPS error: ' + e.message)) : alert('Unsupported');
  $('#rs').onclick = () => planner();
  function show() {
    const [a, b] = pts, dist = km(a, b) * 1.25, hr = +$v('dep').slice(0, 2), spd = +$v('mode');
    const night = hr >= 20 || hr < 5 ? -8 : 0, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const defs = [['Direct road', 1, 0, 0], ['Main-road detour', 1.15, 0.004, 6], ['Longer scenic route', 1.35, -0.005, 10]];
    window._rt = defs.map(r => {
      const via = [mx + r[2], my - r[2]], zp = zoneWarn(via).length;
      const score = Math.max(40, Math.min(98, 74 + r[3] + night - zp * 12));
      return { name: r[0], dist: dist * r[1], min: Math.round(dist * r[1] / spd * 60), score, pts: [a, via, b] };
    });
    $('#routes').innerHTML = `<div class="grid">${window._rt.map((r, i) => `<div class="card"><h3>${r.name}</h3><p>${r.dist.toFixed(2)} km · ~${r.min} min</p>${badge(r.score)} <small>(demo)</small><br><button class="btn" data-s="${i}">Select Route</button></div>`).join('')}</div><div id="tripmsg"></div>`;
    document.querySelectorAll('[data-s]').forEach(bt => bt.onclick = () => {
      chosen = window._rt[bt.dataset.s];
      layers.filter(l => l._isRoute).forEach(l => map.removeLayer(l));
      const pl = L.polyline(chosen.pts, { color: '#2563ff', weight: 6 }).addTo(map); pl._isRoute = true; layers.push(pl);
      const w = chosen.pts.flatMap(zoneWarn);
      $('#tripmsg').innerHTML = `<div class="msg ok">Selected: ${chosen.name}</div>${[...new Set(w)].map(x => `<div class="msg warn">${x}</div>`).join('')}<button class="btn ok" id="go">▶ Start Trip</button>`;
      $('#go').onclick = () => {
        const d = DB(); d.trips.push({ uid: me().id, when: now(), route: chosen.name, dist: chosen.dist, score: chosen.score, min: chosen.min }); save(d);
        $('#tripmsg').innerHTML = '<div class="msg ok">Trip saved to your history. Open the dashboard to track live location.</div>';
      };
    });
  }
}

/* ---------- safety zones ---------- */
function zones() {
  const u = me(), adm = u.role === 'admin';
  $('#app').innerHTML = `<h2>Safety Zones</h2><p>🟢 Safe · 🔴 Unsafe · 🟠 Restricted</p><div id="map" class="map"></div>
   ${adm ? `<div class="card"><h3>Add zone</h3><p>Click the map to fill coordinates.</p><form id="f" class="grid">
     <div>${F('zn', 'Zone name')}</div><div><label for="zt">Type</label><select id="zt"><option value="safe">Safe</option><option value="unsafe">Unsafe</option><option value="restricted">Restricted</option></select></div>
     <div>${F('la', 'Latitude', 'number', 'step="any"')}</div><div>${F('lo', 'Longitude', 'number', 'step="any"')}</div>
     <div>${F('rr', 'Radius (m)', 'number', 'value="200"')}</div><div>${F('ds', 'Description / warning')}</div>
     <div><button class="btn" type="submit">Add Zone</button></div></form></div>` : ''}
   <div class="tbl"><table id="zt2"></table></div>`;
  mkMap('map', e => { if (adm) { $('#la').value = e.latlng.lat.toFixed(5); $('#lo').value = e.latlng.lng.toFixed(5); } });
  const z = DB().zones;
  $('#zt2').innerHTML = `<tr><th>Name</th><th>Type</th><th>Description</th><th>Nearest other zone</th>${adm ? '<th></th>' : ''}</tr>` + z.map(a => {
    const o = z.filter(b => b.id !== a.id).map(b => [b, km([a.lat, a.lng], [b.lat, b.lng])]).sort((x, y) => x[1] - y[1])[0];
    return `<tr><td>${esc(a.name)}</td><td><span class="badge" style="background:${ZC[a.type]}">${a.type}</span></td><td>${esc(a.desc)}</td><td>${o ? esc(o[0].name) + ' (' + o[1].toFixed(2) + ' km)' : '—'}</td>${adm ? `<td><button class="btn ghost" data-e="${a.id}">Edit</button><button class="btn bad" data-d="${a.id}">Delete</button></td>` : ''}</tr>`;
  }).join('');
  document.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
    if (!confirm('Delete zone?')) return;
    const d = DB(); d.zones = d.zones.filter(x => x.id != b.dataset.d); save(d); zones();
  });
  document.querySelectorAll('[data-e]').forEach(b => b.onclick = () => {
    const d = DB(), x = d.zones.find(q => q.id == b.dataset.e), n = prompt('Zone name', x.name), t = prompt('Type (safe/unsafe/restricted)', x.type);
    if (n && ZC[t]) { x.name = n; x.type = t; save(d); zones(); }
  });
  if (adm) $('#f').onsubmit = e => {
    e.preventDefault();
    const la = parseFloat($v('la')), lo = parseFloat($v('lo')), r = parseFloat($v('rr'));
    if (!$v('zn') || isNaN(la) || isNaN(lo) || !(r > 0)) { alert('Fill name, valid coordinates and a positive radius.'); return; }
    const d = DB(); d.zones.push({ id: d.nid++, name: $v('zn'), type: $v('zt'), lat: la, lng: lo, r, desc: $v('ds') }); save(d); zones();
  };
}

/* ---------- incidents ---------- */
function incidents() {
  const u = me(), adm = u.role === 'admin';
  const list = () => {
    const d = DB(), rows = d.incidents.filter(i => adm || i.uid === u.id).reverse();
    $('#list').innerHTML = rows.length ? `<div class="tbl"><table><tr><th>ID</th><th>Type</th><th>Location</th><th>When</th><th>Status</th><th>Admin response</th></tr>${rows.map(i => `<tr><td>${i.id}</td><td>${esc(i.type)}</td><td>${esc(i.loc)}</td><td>${esc(i.when)}</td>
     <td>${adm ? `<select data-s="${i.id}">${['Pending', 'Under Review', 'Resolved'].map(s => `<option ${s === i.status ? 'selected' : ''}>${s}</option>`).join('')}</select>` : i.status}</td>
     <td>${adm ? `<input data-r="${i.id}" value="${esc(i.resp || '')}" placeholder="Response">` : esc(i.resp || '—')}</td></tr>`).join('')}</table></div>` : '<p>No incident reports yet.</p>';
    document.querySelectorAll('[data-s]').forEach(s => s.onchange = () => { const x = DB(); x.incidents.find(i => i.id === s.dataset.s).status = s.value; save(x); });
    document.querySelectorAll('[data-r]').forEach(s => s.onchange = () => { const x = DB(); x.incidents.find(i => i.id === s.dataset.r).resp = s.value; save(x); });
  };
  $('#app').innerHTML = `<h2>Incident Reporting</h2>${adm ? '' : `<div class="card"><form id="f">
    <label for="ty">Incident type</label><select id="ty"><option>Harassment</option><option>Theft</option><option>Unsafe area</option><option>Accident</option><option>Other</option></select>
    ${F('loc', 'Location')}${F('when', 'Date & time', 'datetime-local')}<label for="ds">Description</label><textarea id="ds"></textarea><div class="err" id="e_ds"></div>
    <label for="ev">Evidence (file name saved only)</label><input id="ev" type="file"><p>Reporter: ${esc(u.name)} (${esc(u.id)})</p>
    <button class="btn" type="submit">Submit Incident</button><div id="msgout"></div></form></div>`}
    <div class="card"><h3>${adm ? 'All reports' : 'My reports'}</h3><input id="q" placeholder="Search…"><div id="list"></div></div>`;
  list();
  $('#q').oninput = e => document.querySelectorAll('#list tr').forEach((r, i) => { if (i) r.style.display = r.textContent.toLowerCase().includes(e.target.value.toLowerCase()) ? '' : 'none'; });
  if (!adm) $('#f').onsubmit = e => {
    e.preventDefault();
    document.querySelectorAll('.err').forEach(x => x.textContent = '');
    if (!$v('loc')) $('#e_loc').textContent = 'Required';
    if (!$v('when')) $('#e_when').textContent = 'Required';
    if ($v('ds').length < 10) $('#e_ds').textContent = 'Min 10 characters';
    if (document.querySelector('.err:not(:empty)')) return;
    const d = DB(), id = 'INC-' + (d.nid++);
    d.incidents.push({ id, uid: u.id, type: $v('ty'), loc: $v('loc'), when: $v('when'), desc: $v('ds'), ev: $('#ev').files[0]?.name || '', status: 'Pending' }); save(d);
    $('#msgout').innerHTML = `<div class="msg ok">Submitted. Your incident ID is <b>${id}</b>.</div>`; list();
  };
}

/* ---------- parent dashboard ---------- */
function parent() {
  const d = DB(), kids = d.users.filter(x => x.role === 'student' && x.consent);
  $('#app').innerHTML = `<h2>Parent / Guardian Dashboard</h2><p>Only students who gave location-sharing consent are listed (demo: all consenting students are linked to this parent).</p>
   ${kids.length ? kids.map(k => {
     const l = d.locs[k.id], tr = d.trips.filter(t => t.uid === k.id).slice(-3), al = d.alerts.filter(a => a.uid === k.id);
     return `<div class="card"><h3>${esc(k.name)} (${esc(k.id)})</h3>
      <p>Location: ${l ? `${l.lat.toFixed(5)}, ${l.lng.toFixed(5)} · ${l.t} · ${l.live ? '🟢 live' : '🔴 last known (not live)'}` : 'No location shared yet'}</p>
      <p>Alerts: ${al.length ? al.map(a => `${a.id} ${esc(a.status)}`).join('; ') : 'none'}</p><p>Recent trips: ${tr.length ? tr.map(t => esc(t.when) + ' ' + esc(t.route)).join('; ') : 'none'}</p></div>`;
   }).join('') : '<div class="msg warn">No consenting students linked yet.</div>'}`;
}

/* ---------- admin dashboard ---------- */
function admin() {
  const d = DB(), st = d.users.filter(u => u.role === 'student');
  $('#app').innerHTML = `<h2>Admin Dashboard</h2><div class="grid">
   <div class="card">Students<div class="big">${st.length}</div></div><div class="card">Alerts<div class="big">${d.alerts.length}</div></div>
   <div class="card">Pending incidents<div class="big">${d.incidents.filter(i => i.status === 'Pending').length}</div></div><div class="card">Trips<div class="big">${d.trips.length}</div></div>
   <div class="card">Emergency contacts<div class="big">${st.reduce((s, u) => s + (u.ec || []).length, 0)}</div></div></div>
   <div class="card"><h3>SOS Alerts (demo records)</h3>${d.alerts.length ? `<div class="tbl"><table><tr><th>ID</th><th>Student</th><th>Type</th><th>Time</th><th>Location</th><th>Status</th></tr>${d.alerts.slice().reverse().map(a => `<tr><td>${a.id}</td><td>${esc(a.name)}</td><td>${esc(a.type)}</td><td>${a.t}</td><td>${esc(a.loc)}</td>
    <td><select data-a="${a.id}">${['Active (DEMO – not delivered)', 'Acknowledged', 'Resolved', 'Cancelled by student'].map(s => `<option ${s === a.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td></tr>`).join('')}</table></div>` : '<p>No alerts.</p>'}</div>
   <div class="card"><h3>Students</h3><input id="q" placeholder="Search name / ID / department"><div class="tbl"><table id="tt"><tr><th>ID</th><th>Name</th><th>Dept</th><th>Mobile</th><th>Sharing</th><th>Last location</th></tr>
   ${st.map(u => { const l = d.locs[u.id]; return `<tr><td>${esc(u.id)}</td><td>${esc(u.name)}</td><td>${esc(u.dept)}</td><td>${esc(u.mob)}</td><td>${u.consent ? 'Yes' : 'No'}</td><td>${l && u.consent ? `${l.lat.toFixed(4)}, ${l.lng.toFixed(4)} (${l.live ? 'live' : 'last known'})` : '—'}</td></tr>`; }).join('')}</table></div></div>
   <p><a class="btn" href="#/zones">Manage Zones</a><a class="btn sec" href="#/incidents">Manage Incidents</a><button class="btn ghost" id="pr">🖨 Print / Save report as PDF</button><button class="btn bad" id="rs">Reset demo data</button></p>`;
  document.querySelectorAll('[data-a]').forEach(s => s.onchange = () => { const x = DB(); x.alerts.find(a => a.id === s.dataset.a).status = s.value; save(x); });
  $('#q').oninput = e => document.querySelectorAll('#tt tr').forEach((r, i) => { if (i) r.style.display = r.textContent.toLowerCase().includes(e.target.value.toLowerCase()) ? '' : 'none'; });
  $('#pr').onclick = () => window.print();
  $('#rs').onclick = () => {
    if (confirm('Erase ALL demo data?')) { localStorage.removeItem('sr'); sessionStorage.removeItem('me'); location.hash = '/'; render(); }
  };
}

/* ---------- Safe Trip Calculator (JS experiment) ---------- */
function calc() {
  const AVG_SPEED_KMPH = 12, SAFE_LIMIT = 85, CAUTION_LIMIT = 70;
  let routes = [{ id: 'R1', name: 'Campus Gate → Bus Stand', dist: 3.2, score: 90, trips: 2 }, { id: 'R2', name: 'Bus Stand → Hostel', dist: 2.5, score: 78, trips: 1 }, { id: 'R3', name: 'Hostel → Market', dist: 4, score: 65, trips: 1 }];
  const row = () => routes.map((r, i) => `<tr><td>${r.id}</td><td><input data-i="${i}" data-k="name" value="${esc(r.name)}"></td><td><input type="number" data-i="${i}" data-k="dist" value="${r.dist}" step="any"></td>
    <td><input type="number" data-i="${i}" data-k="score" value="${r.score}"></td><td><input type="number" data-i="${i}" data-k="trips" value="${r.trips}"></td><td>${(r.dist * r.trips).toFixed(2)}</td></tr>`).join('');
  $('#app').innerHTML = `<h2>Safe Trip Calculator</h2><p>AVG_SPEED_KMPH = ${AVG_SPEED_KMPH}, SAFE_LIMIT = ${SAFE_LIMIT}, CAUTION_LIMIT = ${CAUTION_LIMIT}</p>
   <div class="tbl"><table><tr><th>Route ID</th><th>Route Name</th><th>Distance (km)</th><th>Safety Score</th><th>No. of Trips</th><th>Total Route Distance</th></tr><tbody id="tb">${row()}</tbody></table></div>
   <button class="btn" id="add">+ Add Route</button><button class="btn ok" id="go">Calculate Trip Safety</button><button class="btn ghost" id="rs">Reset</button><div id="res"></div>`;
  $('#tb').oninput = e => { const t = e.target; routes[t.dataset.i][t.dataset.k] = t.dataset.k === 'name' ? t.value : t.value === '' ? '' : +t.value; };
  $('#add').onclick = () => { routes.push({ id: 'R' + (routes.length + 1), name: 'New route', dist: 1, score: 80, trips: 1 }); $('#tb').innerHTML = row(); };
  $('#rs').onclick = () => calc();
  $('#go').onclick = () => {
    for (const r of routes) if (r.dist === '' || r.score === '' || r.trips === '' || r.dist < 0 || r.score < 0 || r.trips < 0 || r.score > 100) {
      $('#res').innerHTML = '<div class="msg bad">Enter valid, non-empty, non-negative values (score 0–100).</div>'; return;
    }
    let totalDist = 0, weighted = 0;
    routes.forEach(r => { const d = r.dist * r.trips; totalDist += d; weighted += r.score * d; });
    if (totalDist === 0) { $('#res').innerHTML = '<div class="msg bad">Total distance is 0.</div>'; return; }
    const time = totalDist / AVG_SPEED_KMPH * 60, avg = weighted / totalDist;
    const status = avg >= SAFE_LIMIT ? 'Safe' : avg >= CAUTION_LIMIT ? 'Moderate (Caution)' : 'Risky';
    $('#tb').innerHTML = row();
    $('#res').innerHTML = `<div class="grid"><div class="card">Total Distance<div class="big">${totalDist.toFixed(2)} km</div></div><div class="card">Estimated Time<div class="big">${time.toFixed(0)} min</div></div>
     <div class="card">Average Safety Score<div class="big">${avg.toFixed(1)}</div></div><div class="card">Status<div class="big">${status}</div></div></div>`;
  };
}
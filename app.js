import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-analytics.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, updateProfile, setPersistence, browserLocalPersistence, browserSessionPersistence } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, limit, writeBatch, increment } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* ================= CONFIG ================= */
const APP_NAME = "Tap My Menu CRM";
const CURRENCY = "€";
const firebaseConfig = {
  apiKey: "AIzaSyBPqlMt6_yKfgx8cqEdl5iFWVAjzISvq-I",
  authDomain: "crm-software-e3bb5.firebaseapp.com",
  projectId: "crm-software-e3bb5",
  storageBucket: "crm-software-e3bb5.firebasestorage.app",
  messagingSenderId: "17652808288",
  appId: "1:17652808288:web:d26382e3aceaa54614e105",
  measurementId: "G-TKF6ZB8B1B"
};
const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);
isSupported().then(ok => { if (ok) getAnalytics(fbApp); }).catch(() => {});

const STAGES = [
  { id: 'new',         name: 'New',                   color: '#64748b' },
  { id: 'callback',    name: 'No answer / Call back', color: '#d97706' },
  { id: 'called',      name: 'Called',                color: '#0284c7' },
  { id: 'demo_booked', name: 'Demo booked',           color: '#7c3aed' },
  { id: 'demo_done',   name: 'Demo done',             color: '#4f46e5' },
  { id: 'proposal',    name: 'Proposal sent',         color: '#db2777' },
  { id: 'won',         name: 'Won',                   color: '#16a34a' },
  { id: 'lost',        name: 'Lost',                  color: '#dc2626' },
];
const OUTCOMES = {
  no_answer:      { label: 'No answer',        color: '#d97706', key: '1' },
  callback:       { label: 'Call back later',  color: '#0891b2', key: '2' },
  interested:     { label: 'Interested',       color: '#0284c7', key: '3' },
  demo:           { label: 'Demo booked',      color: '#7c3aed', key: '4' },
  not_interested: { label: 'Not interested',   color: '#dc2626', key: '5' },
  wrong_number:   { label: 'Wrong number',     color: '#6b7280', key: '6' },
};
const LEAD_TYPES = ['Restaurant', 'Bar', 'Cafe', 'Hotel', 'Fast food', 'Bakery', 'Other'];
const LOST_REASONS = ['Not interested', 'Already has a solution', 'Too expensive', 'Not the decision maker', 'Closed / out of business', 'Wrong number', 'Other'];
const USER_COLORS = ['#ff5a36', '#2563eb', '#16a34a', '#9333ea', '#0891b2', '#ca8a04'];
const DEFAULT_SCRIPT = `OPENER
"Hi, is this the owner of {place}? My name is ___ from Tap My Menu."

REASON FOR THE CALL
"We put your menu on a tap: guests touch an NFC tag on the table and the menu opens on their phone, in any language."

VALUE
• Edit prices & dishes instantly, no reprinting
• Multi-language menu + AI assistant for guests
• Custom tags with your logo

ASK
"It takes 5 minutes to show you. Would tomorrow at 11:00 or Thursday afternoon work better?"

OBJECTIONS
"We already have a menu" → "Great, we keep it, and make it digital and multilingual."
"Send me an email" → "Sure. Can I show it in 5 minutes so you know if it's worth reading?"

(Edit this script in Settings or with the Edit button.)`;

/* ================= STATE ================= */
const S = {
  user: null, users: [], leads: [], tasks: [], acts: [], settings: {},
  loaded: {}, unsubs: [], charts: {}, page: 'dashboard', permErr: false,
  range: 30,
  q: { mode: 'due', source: '', city: '', area: '', owner: 'any', sort: 'order' },
  currentId: null, pinned: false, renderedCallId: undefined, callNote: '', skipped: new Set(),
  session: { calls: 0, demos: 0 },
  lf: { search: '', stage: '', owner: '', source: '', city: '', area: '' }, leadView: 'board', sort: { key: 'updatedAt', dir: -1 }, tableLimit: 200, selected: new Set(),
  tf: { search: '', assignee: '', due: '', priority: '' }, taskView: 'board',
  drawerId: null,
  members: [], bootstrapped: false, lastPerm: false, clients: [], payments: [], pf: { search: '', status: '', method: '' },
};

/* ================= HELPERS ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
const money = n => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' ' + CURRENCY;
const sum = (arr, k) => arr.reduce((s, x) => s + (Number(x[k]) || 0), 0);
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
const DAY = 864e5;
const startOfDay = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const endOfDay = (t = Date.now()) => startOfDay(t) + DAY - 1;
const p2 = n => String(n).padStart(2, '0');
const dateKey = t => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const todayKey = () => dateKey(Date.now());
const fmtDate = t => t ? new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '—';
const fmtDT = t => t ? new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const fmtTime = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const fmtDue = k => { if (!k) return ''; const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }); };
function rel(t) {
  if (!t) return '—';
  const d = t - Date.now(), a = Math.abs(d), f = d > 0;
  const s = a < 60e3 ? 'just now' : a < 3600e3 ? Math.round(a / 60e3) + 'm' : a < DAY ? Math.round(a / 3600e3) + 'h' : Math.round(a / DAY) + 'd';
  return s === 'just now' ? s : f ? 'in ' + s : s + ' ago';
}
const toLocalInput = t => { if (!t) return ''; const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const fromLocalInput = v => v ? new Date(v).getTime() : null;
const atTime = (daysAhead, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + daysAhead); d.setHours(h, m, 0, 0); return d.getTime(); };
const normPhone = p => String(p || '').replace(/\D/g, '').slice(-9);
const me = () => S.user?.email ? String(S.user.email).toLowerCase() : undefined;
const stageOf = id => STAGES.find(s => s.id === id) || STAGES[0];
const stagePill = id => { const s = stageOf(id); return `<span class="pill" style="background:${s.color}18;color:${s.color}"><i style="background:${s.color}"></i>${esc(s.name)}</span>`; };
const outcomePill = o => { const x = OUTCOMES[o]; return x ? `<span class="pill" style="background:${x.color}18;color:${x.color}">${esc(x.label)}</span>` : ''; };
const uniq = arr => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b));
const isOpen = l => !['won', 'lost'].includes(l.stage);
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const BG_DAYS = { нд: 'sun', не: 'sun', пн: 'mon', по: 'mon', вт: 'tue', ср: 'wed', чт: 'thu', че: 'thu', пт: 'fri', пе: 'fri', сб: 'sat', съ: 'sat' };
function closedToday(l) {
  if (!l.closedOn) return false;
  const t = DAY_KEYS[new Date().getDay()];
  return String(l.closedOn).toLowerCase().split(/[,;\/\s]+/).filter(Boolean).some(d => d.startsWith(t) || BG_DAYS[d.slice(0, 2)] === t);
}
const placeArea = l => l.area || l.city || '';
const ratingHtml = l => l.rating ? `<span class="rating">★ ${esc(l.rating)}</span>${l.reviews ? `<span class="muted"> (${Number(l.reviews).toLocaleString('en-US')})</span>` : ''}` : '';
const numOrNull = v => { const s2 = String(v ?? '').trim(); if (!s2) return null; const n = parseFloat(s2.replace(/\s/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.')); return isFinite(n) ? n : null; };

const lc = e => String(e || '').trim().toLowerCase();
/* every person who ever used the CRM (for names in history) */
function allUsers() {
  const map = new Map();
  S.users.forEach(u => u.email && map.set(lc(u.email), { ...u, email: lc(u.email) }));
  S.members.forEach(m => { if (!map.has(m.id)) map.set(m.id, { email: m.id, name: m.name || m.id.split('@')[0] }); });
  if (S.user && !map.has(lc(S.user.email))) map.set(lc(S.user.email), { email: lc(S.user.email), name: S.user.displayName || S.user.email.split('@')[0] });
  return [...map.values()].sort((a, b) => a.email.localeCompare(b.email));
}
/* current team members only (used for assigning) */
function userList() {
  const all = allUsers();
  if (!S.members.length) return all;
  const ids = new Set(S.members.map(m => m.id));
  return all.filter(u => ids.has(u.email));
}
function userName(email) {
  if (!email) return 'Unassigned';
  const u = allUsers().find(x => x.email === lc(email));
  return u?.name || String(email).split('@')[0];
}
function userColor(email) {
  const i = allUsers().findIndex(u => u.email === lc(email));
  return USER_COLORS[(i < 0 ? 5 : i) % USER_COLORS.length];
}
const myRole = () => S.members.find(m => m.id === lc(me()))?.role;
const isOwnerMe = () => myRole() === 'owner';
const initials = email => userName(email).split(/[\s._-]+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
const avatar = email => `<span class="avatar" title="${esc(userName(email))}" style="background:${email ? userColor(email) : '#cbd5e1'}">${email ? esc(initials(email)) : '–'}</span>`;
function userOptions(selected, { none = 'Unassigned', meLabel = true } = {}) {
  let h = none !== null ? `<option value="">${esc(none)}</option>` : '';
  userList().forEach(u => h += `<option value="${esc(u.email)}" ${u.email === selected ? 'selected' : ''}>${esc(u.name)}${meLabel && u.email === me() ? ' (me)' : ''}</option>`);
  return h;
}
const opts = (arr, sel, placeholder) => (placeholder !== undefined ? `<option value="">${esc(placeholder)}</option>` : '') + arr.map(v => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');

function toast(msg, kind = 'ok') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 2800);
}
function fail(e) { console.error(e); toast(e?.code === 'permission-denied' ? 'Not allowed: only an owner can do this, or your access was removed.' : 'Something went wrong: ' + (e?.message || e), 'bad'); }

function openModal({ title, body, foot = '', wide = false, onMount, onClose }) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}"><div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" data-close type="button">×</button></div><div class="modal-body">${body}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ''}</div>`;
  document.body.appendChild(wrap);
  const close = () => { if (!wrap.isConnected) return; wrap.remove(); onClose?.(); };
  wrap._close = close;
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) close(); });
  $$('[data-close]', wrap).forEach(b => b.onclick = close);
  onMount?.(wrap, close);
  setTimeout(() => { const f = $('[autofocus]', wrap) || $('input:not([type=checkbox]):not([type=file]),textarea', wrap); f?.focus(); }, 40);
  return close;
}
function confirmBox(title, text, okLabel = 'Delete') {
  return new Promise(res => {
    let ok = false;
    openModal({
      title, body: `<p style="margin:0 0 6px">${esc(text)}</p>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="cfOk">${esc(okLabel)}</button>`,
      onMount: (w, c) => { $('#cfOk', w).onclick = () => { ok = true; c(); }; },
      onClose: () => res(ok)
    });
  });
}
function download(name, text, type = 'text/csv') {
  const blob = new Blob(['﻿' + text], { type: type + ';charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const csvCell = v => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const toCSV = rows => rows.map(r => r.map(csvCell).join(',')).join('\n');

function act(data) { return { by: me(), at: Date.now(), ...data }; }

/* ================= AUTH ================= */
$('#loginBrand').textContent = APP_NAME;
document.title = APP_NAME;
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData(e.target), btn = $('#loginBtn'), err = $('#loginErr');
  err.classList.add('hidden'); btn.disabled = true; btn.textContent = 'Signing in…';
  try {
    await setPersistence(auth, f.get('remember') ? browserLocalPersistence : browserSessionPersistence);
    await signInWithEmailAndPassword(auth, f.get('email').trim(), f.get('password'));
  } catch (ex) {
    const map = { 'auth/invalid-credential': 'Wrong email or password.', 'auth/wrong-password': 'Wrong email or password.', 'auth/user-not-found': 'Wrong email or password.', 'auth/too-many-requests': 'Too many attempts. Try again in a few minutes.', 'auth/invalid-email': 'That email address looks wrong.', 'auth/user-disabled': 'This account is disabled.', 'auth/network-request-failed': 'No internet connection.' };
    err.textContent = map[ex.code] || ex.message; err.classList.remove('hidden');
  } finally { btn.disabled = false; btn.textContent = 'Sign in'; }
});
$('#forgotBtn').onclick = async () => {
  const email = $('#loginForm').email.value.trim(), err = $('#loginErr');
  if (!email) { err.textContent = 'Type your email above first, then click "Forgot password?".'; err.classList.remove('hidden'); return; }
  try { await sendPasswordResetEmail(auth, email); toast('Password reset email sent'); err.classList.add('hidden'); }
  catch (ex) { err.textContent = ex.message; err.classList.remove('hidden'); }
};

onAuthStateChanged(auth, async u => {
  $('#loading').classList.add('hidden');
  if (!u) {
    stopListeners(); S.user = null;
    $('#app').classList.add('hidden'); $('#login').classList.remove('hidden');
    closeDrawer();
    return;
  }
  S.user = u;
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  setDoc(doc(db, 'users', u.uid), { email: lc(u.email), removed: false, name: u.displayName || u.email.split('@')[0], lastSeen: Date.now() }, { merge: true }).catch(onErr);
  startListeners();
  renderSide();
  route();
});

/* ================= DATA ================= */
function onErr(e) {
  console.error(e);
  if (e?.code === 'permission-denied' && !S.permErr) { S.permErr = true; scheduleRefresh(true); }
}
function startListeners() {
  stopListeners();
  const L = (ref, key, map) => S.unsubs.push(onSnapshot(ref, snap => { S[key] = map ? map(snap) : snap.docs.map(d => ({ id: d.id, ...d.data() })); S.loaded[key] = true; S.permErr = false; scheduleRefresh(); }, onErr));
  L(collection(db, 'leads'), 'leads');
  L(collection(db, 'tasks'), 'tasks');
  L(query(collection(db, 'activities'), orderBy('at', 'desc'), limit(5000)), 'acts');
  L(collection(db, 'users'), 'users');
  L(collection(db, 'members'), 'members');
  L(collection(db, 'clients'), 'clients');
  L(collection(db, 'payments'), 'payments');
  S.unsubs.push(onSnapshot(doc(db, 'settings', 'general'), d => { S.settings = d.data() || {}; scheduleRefresh(); }, onErr));
}
function stopListeners() { S.unsubs.forEach(u => u()); S.unsubs = []; S.loaded = {}; S.members = []; S.bootstrapped = false; S.permErr = false; S.lastPerm = false; }
let rafPending = false;
function scheduleRefresh() {
  if (rafPending) return; rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false; if (!S.user) return;
    if (S.permErr !== S.lastPerm) { S.lastPerm = S.permErr; route(); return; }
    if (S.permErr) return;
    bootstrapTeam();
    updateBadges(); renderSideUser(); PAGES[S.page]?.refresh(); refreshDrawer();
  });
}

/* First time the owner (listed in the Firestore rules) opens the app, create the team list:
   the owner + everyone who has already logged in. */
async function bootstrapTeam() {
  if (S.bootstrapped || !S.loaded.members || !S.loaded.users) return;
  S.bootstrapped = true;
  const mine = lc(me());
  if (S.members.some(m => m.id === mine)) return;
  try {
    const b = writeBatch(db);
    b.set(doc(db, 'members', mine), { email: mine, role: 'owner', name: userName(mine), addedBy: mine, addedAt: Date.now() });
    if (!S.members.length) S.users.forEach(u => { const e = lc(u.email); if (e && e !== mine && !u.removed) b.set(doc(db, 'members', e), { email: e, role: 'member', name: u.name || e.split('@')[0], addedBy: mine, addedAt: Date.now() }); });
    await b.commit();
  } catch (e) { /* not the owner: nothing to do */ }
}

/* ================= NAV ================= */
const ICONS = {
  dashboard: '<svg viewBox="0 0 24 24"><path d="M3 13h8V3H3zm10 8h8V11h-8zM3 21h8v-6H3zm10-18v6h8V3z"/></svg>',
  calling: '<svg viewBox="0 0 24 24"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>',
  leads: '<svg viewBox="0 0 24 24"><path d="M16 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.3 0-7 1.2-7 3.5V19h7v-2.5c0-.9.4-1.8 1.1-2.5A10 10 0 0 0 8 13zm8 0c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4z"/></svg>',
  tasks: '<svg viewBox="0 0 24 24"><path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-9 14-5-5 1.4-1.4 3.6 3.6 7.6-7.6L19 8z"/></svg>',
  payments: '<svg viewBox="0 0 24 24"><path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 14H4v-6h16zm0-10H4V6h16z"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><path d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.9a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM12 15.5A3.5 3.5 0 1 1 15.5 12 3.5 3.5 0 0 1 12 15.5z"/></svg>',
};
const NAV = [['dashboard', 'Dashboard', 'Home'], ['calling', 'Cold calling', 'Calls'], ['leads', 'Leads', 'Leads'], ['tasks', 'Tasks', 'Tasks'], ['payments', 'Payments', 'Payments'], ['settings', 'Settings', 'Settings']];
function renderSide() {
  $('#side').innerHTML = `<div class="brand"><div class="logo">T</div>${esc(APP_NAME)}</div>
    ${NAV.map(([id, label, short]) => `<button class="nav" data-page="${id}">${ICONS[id]}<span class="lbl-full">${label}</span><span class="lbl-short">${short}</span><span class="badge" id="badge-${id}"></span></button>`).join('')}
    <div class="side-foot" id="sideFoot"></div>`;
  $$('.nav', $('#side')).forEach(b => b.onclick = () => go(b.dataset.page));
  renderSideUser();
}
function renderSideUser() {
  const f = $('#sideFoot'); if (!f || !S.user) return;
  f.innerHTML = `${avatar(me())}<div class="who"><b>${esc(userName(me()))}</b><span>${esc(me())}</span></div><button class="icon-btn" id="logoutBtn" title="Sign out">Sign out</button>`;
  $('#logoutBtn').onclick = doLogout;
}
async function doLogout() { await releaseClaim(); stopListeners(); await signOut(auth); location.hash = ''; }
function go(page) { if (location.hash !== '#' + page) location.hash = page; else route(); }
window.addEventListener('hashchange', route);
function route() {
  if (!S.user) return;
  const page = (location.hash || '#dashboard').slice(1);
  const p = PAGES[page] ? page : 'dashboard';
  if (S.page === 'calling' && p !== 'calling') releaseClaim();
  S.page = p;
  Object.values(S.charts).forEach(c => c.destroy()); S.charts = {};
  $$('.nav').forEach(b => b.classList.toggle('on', b.dataset.page === p));
  const m = $('#main');
  if (S.permErr) { m.innerHTML = noAccess(); $('#naLogout').onclick = doLogout; return; }
  m.innerHTML = PAGES[p].shell();
  PAGES[p].mount?.();
  PAGES[p].refresh();
  window.scrollTo(0, 0);
}
const noAccess = () => `<div class="card empty" style="max-width:520px;margin:60px auto;padding:40px 28px"><div style="font-size:40px">🔒</div><h3 style="font-size:18px;color:var(--ink);margin:10px 0 6px">You don't have access to this workspace</h3><p>You're signed in as <b>${esc(me())}</b>, but this account isn't on the team. Ask the owner to add you in <b>Settings → Team</b>.</p><p class="small">If you're the owner: check that your email is in the Firestore rules (Firestore → Rules) and that the rules are published.</p><button class="btn primary" id="naLogout">Sign out</button></div>`;
function updateBadges() {
  const b1 = $('#badge-calling'), b2 = $('#badge-tasks');
  if (b1) { const n = callQueue({ ignoreFilters: true }).length; b1.textContent = n ? (n > 999 ? '999+' : n) : ''; }
  if (b2) { const t = todayKey(); const n = S.tasks.filter(x => x.status !== 'done' && x.assignee === me() && x.due && x.due <= t).length; b2.textContent = n || ''; }
  const b3 = $('#badge-payments'); if (b3) b3.textContent = payBadgeCount() || '';
}

/* ================= LEAD OPERATIONS ================= */
function stageEffects(lead, ns) {
  const now = Date.now(), e = { stage: ns, updatedAt: now };
  if (ns === 'won') { e.wonAt = now; e.wonBy = lead.owner || me(); }
  if (ns === 'lost') e.lostAt = now;
  if (['won', 'lost', 'demo_booked', 'demo_done', 'proposal'].includes(ns)) e.nextCallAt = null;
  return e;
}
async function changeStage(lead, ns, extra = {}) {
  if (lead.stage === ns) return;
  if (ns === 'lost' && !extra.lostReason) return askLost(lead);
  if (ns === 'won' && !extra._confirmed) return askWon(lead);
  delete extra._confirmed;
  try {
    const b = writeBatch(db);
    b.update(doc(db, 'leads', lead.id), { ...stageEffects(lead, ns), ...extra });
    b.set(doc(collection(db, 'activities')), act({ type: 'stage', leadId: lead.id, leadName: lead.name, from: lead.stage, to: ns, note: extra.lostReason || '' }));
    const newClient = ns === 'won' && clientFromLead(b, lead, extra);
    await b.commit();
    toast(`${lead.name} → ${stageOf(ns).name}${newClient ? ' · added to Payments' : ''}`);
  } catch (e) { fail(e); }
}
function askLost(lead) {
  openModal({
    title: `Mark "${lead.name}" as lost`,
    body: `<label>Reason<select id="lrSel">${opts(LOST_REASONS, 'Not interested')}</select></label><label>Details (optional)<input id="lrTxt" placeholder="e.g. uses another provider until 2027"></label>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="lrOk">Mark lost</button>`,
    onMount: (w, close) => $('#lrOk', w).onclick = () => { const r = $('#lrSel', w).value + ($('#lrTxt', w).value.trim() ? ': ' + $('#lrTxt', w).value.trim() : ''); close(); changeStage(lead, 'lost', { lostReason: r }); }
  });
}
function askWon(lead) {
  openModal({
    title: `🎉 Won: ${lead.name}`,
    body: `<p class="muted" style="margin-top:0">Confirm the deal value so it shows in your revenue analytics.</p>
      <div class="fgrid"><label>One-time (tags) ${CURRENCY}<input type="number" id="wOne" min="0" step="1" value="${esc(lead.oneTime || '')}"></label>
      <label>Monthly subscription ${CURRENCY}<input type="number" id="wMon" min="0" step="1" value="${esc(lead.monthly || '')}"></label>
      <label>Tables<input type="number" id="wTab" min="0" value="${esc(lead.tables || '')}"></label>
      <label>Closed by<select id="wBy">${userOptions(lead.owner || me(), { none: null })}</select></label></div>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="wOk">Mark as won</button>`,
    onMount: (w, close) => $('#wOk', w).onclick = () => {
      close();
      changeStage(lead, 'won', { _confirmed: true, oneTime: num($('#wOne', w).value), monthly: num($('#wMon', w).value), tables: num($('#wTab', w).value), owner: $('#wBy', w).value, wonBy: $('#wBy', w).value });
    }
  });
}
async function runOps(ops) {
  for (let i = 0; i < ops.length; i += 400) { const b = writeBatch(db); ops.slice(i, i + 400).forEach(f => f(b)); await b.commit(); }
}
function deleteLead(lead) { deleteLeads([lead.id]); }
/* Deletes leads together with their calls/notes so they disappear from all analytics */
function deleteLeads(ids, onDone) {
  const set = new Set(ids);
  const leads = S.leads.filter(l => set.has(l.id));
  const acts = S.acts.filter(a => a.leadId && set.has(a.leadId));
  const calls = acts.filter(a => a.type === 'call').length;
  const tasks = S.tasks.filter(t => t.leadId && set.has(t.leadId));
  const title = leads.length === 1 ? `Delete "${leads[0].name}"?` : `Delete ${leads.length} leads?`;
  openModal({
    title,
    body: `<p style="margin-top:0">This also deletes <b>${calls} call${calls === 1 ? '' : 's'}</b> and ${acts.length - calls} other history item${acts.length - calls === 1 ? '' : 's'}, so ${leads.length === 1 ? 'it' : 'they'} disappear${leads.length === 1 ? 's' : ''} from all analytics. This cannot be undone.</p>
      ${tasks.length ? `<label class="check"><input type="checkbox" id="dlTasks" checked> Also delete ${tasks.length} linked task${tasks.length === 1 ? '' : 's'}</label>` : ''}
      ${leads.some(l => l.stage === 'won') ? '<p class="muted small" style="margin:6px 0 0">Clients and payments on the Payments page are kept.</p>' : ''}`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="dlOk" style="background:var(--bad);border-color:var(--bad)">Delete</button>`,
    onMount: (w, close) => $('#dlOk', w).onclick = async () => {
      const delTasks = $('#dlTasks', w)?.checked;
      $('#dlOk', w).disabled = true;
      try {
        await runOps([
          ...acts.map(a => b => b.delete(doc(db, 'activities', a.id))),
          ...tasks.map(t => b => delTasks ? b.delete(doc(db, 'tasks', t.id)) : b.update(doc(db, 'tasks', t.id), { leadId: null })),
          ...leads.map(l => b => b.delete(doc(db, 'leads', l.id))),
        ]);
        close(); if (set.has(S.drawerId)) closeDrawer();
        toast(leads.length === 1 ? 'Lead deleted' : `${leads.length} leads deleted`); onDone?.();
      } catch (e) { $('#dlOk', w).disabled = false; fail(e); }
    }
  });
}
/* Recalculate a lead's call counters from the calls that remain */
function leadCallFields(leadId, removed) {
  const calls = S.acts.filter(a => a.type === 'call' && a.leadId === leadId && !removed.has(a.id)).sort((a, b) => b.at - a.at);
  const last = calls[0];
  return { callCount: calls.length, lastCallAt: last?.at || null, lastOutcome: last?.outcome || null, lastCalledBy: last?.by || null };
}
async function deleteActivity(id) {
  const a = S.acts.find(x => x.id === id); if (!a) return;
  const what = a.type === 'call' ? `the ${OUTCOMES[a.outcome]?.label || ''} call from ${fmtDT(a.at)}` : `this ${a.type}`;
  if (!await confirmBox(a.type === 'call' ? 'Delete call?' : 'Delete note?', `Delete ${what}${a.type === 'call' ? '? It will be removed from all analytics.' : '?'}`)) return;
  try {
    const b = writeBatch(db);
    b.delete(doc(db, 'activities', id));
    if (a.type === 'call' && a.leadId && cur(a.leadId)) b.update(doc(db, 'leads', a.leadId), leadCallFields(a.leadId, new Set([id])));
    await b.commit(); toast('Deleted');
  } catch (e) { fail(e); }
}
document.addEventListener('click', e => { const x = e.target.closest('[data-delact]'); if (x) { e.preventDefault(); e.stopPropagation(); deleteActivity(x.dataset.delact); } });
const delActBtn = a => ['call', 'note'].includes(a.type) ? `<button class="icon-btn small" style="font-size:16px;align-self:flex-start" title="Delete" data-delact="${a.id}">×</button>` : '';
async function addNote(lead, text) {
  if (!text.trim()) return;
  try { await addDoc(collection(db, 'activities'), act({ type: 'note', leadId: lead.id, leadName: lead.name, note: text.trim() })); await updateDoc(doc(db, 'leads', lead.id), { updatedAt: Date.now() }); } catch (e) { fail(e); }
}

/* ================= LEAD DRAWER ================= */
$('#scrim').onclick = () => closeDrawer();
function closeDrawer() { $('#drawer').classList.remove('open'); $('#scrim').classList.remove('open'); S.drawerId = null; }
function openLead(id) {
  const isNew = !id;
  const l = isNew ? { stage: 'new', owner: me(), type: 'Restaurant' } : S.leads.find(x => x.id === id);
  if (!l) return;
  S.drawerId = id || '__new';
  const d = $('#drawer');
  const field = (name, label, type = 'text', extra = '') => `<label ${extra}>${label}<input type="${type}" name="${name}" value="${esc(type === 'datetime-local' ? toLocalInput(l[name]) : (l[name] ?? ''))}" ${type === 'number' ? 'min="0" step="any"' : ''}></label>`;
  d.innerHTML = `
    <div class="dr-head">
      <div class="row between" style="flex-wrap:nowrap">
        <div style="min-width:0"><div class="muted small">${isNew ? 'New lead' : 'Lead'}</div><h1 style="font-size:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l.name || 'New lead')}</h1></div>
        <button class="icon-btn" id="drClose">×</button>
      </div>
      ${isNew ? '' : `<div class="row" style="margin-top:10px">
        <span id="drPill">${stagePill(l.stage)}</span>
        ${l.phone ? `<a class="btn sm" href="tel:${esc(l.phone)}">📞 Call</a>` : ''}
        <button class="btn sm" id="drCallMode">Open in calling</button>
        <button class="btn sm" id="drTask">+ Task</button>
        ${l.stage !== 'won' ? `<button class="btn sm" id="drWon">Mark won</button>` : ''}
        <button class="btn sm danger" id="drDel">Delete</button>
      </div>`}
    </div>
    <div class="dr-body">
      <form id="leadForm" class="fgrid">
        <label class="full">Place / business name *<input name="name" required value="${esc(l.name || '')}" placeholder="e.g. Pizzeria Roma"></label>
        ${field('contact', 'Contact person')}${field('phone', 'Phone', 'tel')}
        ${field('email', 'Email', 'email')}${field('city', 'City')}
        ${field('address', 'Address', 'text', 'class="full"')}
        ${field('area', 'Area / district')}${field('cuisine', 'Cuisine')}
        <label>Rating<input type="number" name="rating" min="0" max="5" step="0.1" value="${esc(l.rating ?? '')}"></label>
        <label>Reviews<input type="number" name="reviews" min="0" step="1" value="${esc(l.reviews ?? '')}"></label>
        ${field('price', 'Price level')}${field('closedOn', 'Closed on')}
        <label>Type<select name="type">${opts(LEAD_TYPES, l.type)}</select></label>
        ${field('source', 'List / source')}
        <label>Owner<select name="owner">${userOptions(l.owner)}</select></label>
        <label>Stage<select name="stage">${STAGES.map(s => `<option value="${s.id}" ${s.id === l.stage ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>
        ${field('oneTime', `One-time value (${CURRENCY})`, 'number')}${field('monthly', `Monthly value (${CURRENCY})`, 'number')}
        ${field('tables', 'Tables', 'number')}${field('demoAt', 'Demo date', 'datetime-local')}
        ${field('nextCallAt', 'Next call', 'datetime-local')}
        <label>${l.lostReason ? 'Lost reason' : '&nbsp;'}${l.lostReason ? `<input name="lostReason" value="${esc(l.lostReason)}">` : ''}</label>
        <label class="full">Notes<textarea name="notes" rows="3" placeholder="General notes about this place">${esc(l.notes || '')}</textarea></label>
        <div class="full row" style="justify-content:flex-end"><button class="btn primary" type="submit">${isNew ? 'Create lead' : 'Save changes'}</button></div>
      </form>
      ${isNew ? '' : `
      <div class="section-t">Tasks</div><div id="drTasks"></div>
      <div class="section-t">Activity</div>
      <form id="noteForm" class="row" style="flex-wrap:nowrap;margin-bottom:6px"><input id="noteIn" placeholder="Add a note…"><button class="btn">Add</button></form>
      <div id="drTimeline"></div>
      <p class="muted small" style="margin-top:14px">Created ${fmtDT(l.createdAt)}${l.createdBy ? ' by ' + esc(userName(l.createdBy)) : ''} · ${l.callCount || 0} calls</p>`}
    </div>`;
  d.classList.add('open'); $('#scrim').classList.add('open');
  $('#drClose').onclick = closeDrawer;
  $('#leadForm').onsubmit = e => { e.preventDefault(); saveLeadForm(e.target, isNew ? null : l); };
  if (!isNew) {
    $('#drCallMode').onclick = () => { S.currentId = l.id; S.pinned = true; closeDrawer(); go('calling'); };
    $('#drTask').onclick = () => openTask(null, { leadId: l.id, leadName: l.name });
    $('#drDel').onclick = () => deleteLead(l);
    $('#drWon') && ($('#drWon').onclick = () => changeStage(cur(l.id), 'won'));
    $('#noteForm').onsubmit = e => { e.preventDefault(); const v = $('#noteIn').value; $('#noteIn').value = ''; addNote(cur(l.id), v); };
    refreshDrawer();
  }
  setTimeout(() => isNew && $('#leadForm').name.focus(), 50);
}
const cur = id => S.leads.find(x => x.id === id);
function refreshDrawer() {
  if (!S.drawerId || S.drawerId === '__new' || !$('#drawer').classList.contains('open')) return;
  const l = cur(S.drawerId);
  if (!l) { closeDrawer(); return; }
  const pill = $('#drPill'); if (pill) pill.innerHTML = stagePill(l.stage);
  const tl = $('#drTimeline');
  if (tl) {
    const items = S.acts.filter(a => a.leadId === l.id);
    tl.innerHTML = items.length ? items.map(a => `<div class="tl-item">${avatar(a.by)}<div class="grow"><div>${actText(a, false)}</div><div class="muted small">${fmtDT(a.at)}</div>${a.note && a.type !== 'stage' ? `<div class="tl-note">${esc(a.note)}</div>` : ''}${a.type === 'stage' && a.note ? `<div class="muted small">${esc(a.note)}</div>` : ''}</div>${delActBtn(a)}</div>`).join('') : '<div class="muted small">No activity yet.</div>';
  }
  const tt = $('#drTasks');
  if (tt) {
    const ts = S.tasks.filter(t => t.leadId === l.id).sort((a, b) => (a.status === 'done') - (b.status === 'done') || String(a.due || '9').localeCompare(String(b.due || '9')));
    tt.innerHTML = ts.length ? `<div class="tlist">${ts.map(taskCard).join('')}</div>` : '<div class="muted small">No tasks for this lead.</div>';
    bindTaskCards(tt);
  }
}
async function saveLeadForm(form, old) {
  const f = Object.fromEntries(new FormData(form));
  const now = Date.now();
  const data = {
    name: f.name.trim(), contact: f.contact.trim(), phone: f.phone.trim(), email: f.email.trim(), city: f.city.trim(), address: f.address.trim(),
    area: f.area.trim(), cuisine: f.cuisine.trim(), rating: numOrNull(f.rating), reviews: numOrNull(f.reviews), price: f.price.trim(), closedOn: f.closedOn.trim(),
    type: f.type, source: f.source.trim(), owner: f.owner || null, oneTime: num(f.oneTime), monthly: num(f.monthly), tables: num(f.tables),
    demoAt: fromLocalInput(f.demoAt), nextCallAt: fromLocalInput(f.nextCallAt), notes: f.notes, updatedAt: now,
  };
  if ('lostReason' in f) data.lostReason = f.lostReason;
  if (!data.name) return toast('Name is required', 'bad');
  try {
    if (old) {
      const b = writeBatch(db);
      if (f.stage !== old.stage) {
        Object.assign(data, stageEffects(old, f.stage));
        if (f.stage === 'won') data.wonBy = data.owner || me();
        if (data.demoAt === null && f.demoAt) delete data.demoAt;
        if (['callback', 'called', 'new'].includes(f.stage)) data.nextCallAt = fromLocalInput(f.nextCallAt);
        b.set(doc(collection(db, 'activities')), act({ type: 'stage', leadId: old.id, leadName: data.name, from: old.stage, to: f.stage }));
        if (f.stage === 'won') clientFromLead(b, { ...old, ...data }, data);
      }
      b.update(doc(db, 'leads', old.id), data);
      await b.commit();
      toast('Saved');
    } else {
      const dup = data.phone && S.leads.find(x => normPhone(x.phone) === normPhone(data.phone));
      if (dup && !await confirmBox('Possible duplicate', `"${dup.name}" already has this phone number. Create anyway?`, 'Create anyway')) return;
      Object.assign(data, stageEffects({}, f.stage), { createdAt: now, createdBy: me(), callCount: 0 });
      if (['callback', 'called', 'new'].includes(f.stage)) data.nextCallAt = fromLocalInput(f.nextCallAt);
      const ref = doc(collection(db, 'leads'));
      const b = writeBatch(db);
      b.set(ref, data);
      b.set(doc(collection(db, 'activities')), act({ type: 'created', leadId: ref.id, leadName: data.name }));
      await b.commit();
      toast('Lead created'); closeDrawer();
    }
  } catch (e) { fail(e); }
}

function actText(a, withLead = true) {
  const who = `<b>${esc(userName(a.by))}</b>`;
  const lead = withLead && a.leadName ? ` <a href="#" data-lead="${esc(a.leadId)}">${esc(a.leadName)}</a>` : '';
  switch (a.type) {
    case 'call': return `${who} called${lead} ${outcomePill(a.outcome)}`;
    case 'stage': return `${who} moved${lead} to ${stagePill(a.to)}`;
    case 'note': return `${who} added a note${withLead && a.leadName ? ' on' + lead : ''}`;
    case 'created': return `${who} added lead${lead}`;
    case 'import': return `${who} imported ${esc(a.note)}`;
    case 'payment': return `${who} recorded ${money(a.amount)} from <b>${esc(a.clientName || '')}</b>`;
    case 'task': return `${who} completed task “${esc(a.taskTitle || '')}”${withLead && a.leadName ? ' for' + lead : ''}`;
    default: return who;
  }
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-lead]');
  if (a) { e.preventDefault(); if (a.dataset.lead && cur(a.dataset.lead)) openLead(a.dataset.lead); }
});

/* Reads .xlsx/.xls/.csv; CSV text is decoded as UTF-8 (or Windows-1251 if that fails) so Cyrillic stays readable */
async function readBook(file) {
  const buf = await file.arrayBuffer();
  if (/\.(csv|txt)$/i.test(file.name)) {
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('\uFFFD')) { try { text = new TextDecoder('windows-1251').decode(buf); } catch (e) { } }
    return XLSX.read(text.replace(/^\uFEFF/, ''), { type: 'string', raw: true });
  }
  return XLSX.read(buf, { type: 'array', cellDates: true });
}

/* ================= IMPORT ================= */
const IMPORT_FIELDS = [
  { k: 'name', label: 'Place name *', re: /^(name|place|venue|restaurant|business|company|заведение|обект|ресторант|фирма|име на обекта|име на заведението|име)$|place|venue|restaurant|business|company|заведение|обект|ресторант|фирма/i },
  { k: 'contact', label: 'Contact person', re: /contact|owner|manager|person|собственик|управител|лице|контакт/i },
  { k: 'phone', label: 'Phone', re: /phone|tel|mobile|gsm|телефон|тел/i },
  { k: 'email', label: 'Email', re: /e-?mail|имейл|поща/i },
  { k: 'city', label: 'City', re: /city|town|град|населено/i },
  { k: 'address', label: 'Address', re: /address|street|адрес|улица/i },
  { k: 'area', label: 'Area / district', re: /area|district|neighbo|квартал|район/i },
  { k: 'cuisine', label: 'Cuisine', re: /cuisine|кухня/i },
  { k: 'rating', label: 'Rating', re: /rating|stars|рейтинг|оценка/i },
  { k: 'reviews', label: 'Reviews', re: /review|ревю|отзив|мнения/i },
  { k: 'price', label: 'Price level', re: /^price|price level|ценов|цена/i },
  { k: 'closedOn', label: 'Closed on', re: /closed|day off|почивен|затворен/i },
  { k: 'type', label: 'Type', re: /^type$|category|тип|категория|вид/i },
  { k: 'notes', label: 'Notes', re: /note|comment|бележ|коментар/i },
];
const KNOWN_CITIES = ['Sofia', 'Plovdiv', 'Varna', 'Burgas', 'Blagoevgrad', 'Bansko', 'Ruse', 'Stara Zagora', 'Pleven', 'Veliko Tarnovo', 'Sliven', 'Dobrich', 'Shumen', 'Pernik', 'Haskovo', 'Kyustendil', 'Sandanski', 'Razlog', 'Nesebar', 'Sunny Beach', 'Kiten', 'Sozopol', 'Pomorie', 'Dupnitsa', 'Petrich', 'Gotse Delchev'];
const IGNORE_COLS = /^(#|№|no\.?|nr\.?|id|n)$/i;
function inferType(type, cuisine) {
  const t = LEAD_TYPES.find(x => x.toLowerCase() === String(type || '').toLowerCase()); if (t) return t;
  if (type) return 'Other';
  const c = String(cuisine || '').toLowerCase();
  if (/bakery|пекарн|сладкарн/.test(c)) return 'Bakery';
  if (/restaurant|ресторант/.test(c)) return 'Restaurant';
  if (/caf[eé]|coffee|brunch|кафе/.test(c)) return 'Cafe';
  if (/doner|döner|gyros|fast|дюнер/.test(c)) return 'Fast food';
  if (/\bbar\b|\bpub\b|бар/.test(c)) return 'Bar';
  return 'Restaurant';
}
function openImport() {
  let rows = [], headers = [], fileName = '', wb = null;
  openModal({
    title: 'Import leads from Excel / CSV', wide: true,
    body: `<p class="muted" style="margin-top:0">Upload one of your prospect lists. The first row should contain column names (e.g. Name, Phone, City). Bulgarian headers work too.</p>
      <label>File (.xlsx, .xls, .csv)<input type="file" id="impFile" accept=".xlsx,.xls,.csv"></label>
      <div id="impStep2" class="hidden">
        <div class="row" id="impSheetRow"></div>
        <div class="section-t" style="margin-top:8px">Match your columns</div>
        <div class="map-grid" id="impMap"></div>
        <div class="fgrid">
          <label>List name (source)<input id="impSource"></label>
          <label>Assign to<select id="impOwner">${userOptions('', { none: 'Unassigned' })}</select></label>
          <label class="full">City for all rows <span class="muted" style="font-weight:400">(used when the file has no city)</span><input id="impCity" placeholder="e.g. Sofia"></label>
        </div>
        <label class="check"><input type="checkbox" id="impDedupe" checked> Skip places already in the CRM (same name + same phone, area or city)</label>
        <label class="check"><input type="checkbox" id="impExtra" checked> Save other columns (rating, website…) into notes</label>
        <div class="section-t">Preview</div>
        <div id="impPreview" class="table-wrap preview"></div>
        <p id="impSummary" class="muted"></p>
      </div>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="impGo" disabled>Import</button>`,
    onMount: (w, close) => {
      const loadSheet = name => {
        const aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: false });
        const start = aoa.findIndex(r => r.some(c => String(c).trim()));
        if (start < 0) { headers = []; rows = []; }
        else { headers = aoa[start].map((h, i) => String(h).trim() || `Column ${i + 1}`); rows = aoa.slice(start + 1).filter(r => r.some(c => String(c).trim())); }
        const used = new Set();
        $('#impMap', w).innerHTML = IMPORT_FIELDS.map(f => {
          let guess = headers.findIndex((h, i) => !used.has(i) && f.re.test(h));
          if (guess >= 0) used.add(guess);
          return `<label>${f.label}<select data-k="${f.k}"><option value="-1">— not in file —</option>${headers.map((h, i) => `<option value="${i}" ${i === guess ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`;
        }).join('');
        $$('#impMap select, #impDedupe, #impExtra', w).forEach(s => s.onchange = preview);
        $('#impCity', w).oninput = preview;
        preview();
      };
      const mapping = () => Object.fromEntries($$('#impMap select', w).map(s => [s.dataset.k, +s.value]));
      const build = () => {
        const m = mapping(), extra = $('#impExtra', w).checked, mapped = new Set(Object.values(m));
        return rows.map(r => {
          const g = k => m[k] >= 0 ? String(r[m[k]] ?? '').trim() : '';
          let notes = g('notes');
          if (extra) { const ex = headers.map((h, i) => !mapped.has(i) && !IGNORE_COLS.test(h) && String(r[i] ?? '').trim() ? `${h}: ${String(r[i]).trim()}` : '').filter(Boolean); if (ex.length) notes = [notes, ...ex].filter(Boolean).join('\n'); }
          const cuisine = g('cuisine'), rv = numOrNull(g('reviews'));
          return {
            name: g('name'), contact: g('contact'), phone: g('phone'), email: g('email'), city: g('city') || $('#impCity', w).value.trim(), address: g('address'),
            area: g('area'), cuisine, rating: numOrNull(g('rating')), reviews: rv === null ? null : Math.round(rv), price: g('price'), closedOn: g('closedOn'),
            type: inferType(g('type'), cuisine), notes
          };
        }).filter(x => x.name);
      };
      /* duplicate = same place name AND (same phone, or same area/city, or neither known).
         Branches of a chain (e.g. "Franco Di Roma (Mladost 4)") have different names, so they're kept. */
      const nn = v => String(v || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
      const dedupe = list => {
        if (!$('#impDedupe', w).checked) return { keep: list, skipped: 0 };
        const seen = [...S.leads];
        const isDup = x => seen.some(l => nn(l.name) === nn(x.name) && (
          (normPhone(l.phone).length >= 6 && normPhone(l.phone) === normPhone(x.phone)) ||
          (placeArea(l) && nn(placeArea(l)) === nn(placeArea(x))) ||
          (!normPhone(l.phone) && !placeArea(l)) || (!normPhone(x.phone) && !placeArea(x))));
        const keep = [];
        list.forEach(x => { if (isDup(x)) return; seen.push(x); keep.push(x); });
        return { keep, skipped: list.length - keep.length };
      };
      function preview() {
        const list = build(), { keep, skipped } = dedupe(list);
        const has = k => keep.some(x => x[k] !== '' && x[k] !== null && x[k] !== undefined);
        const cols = [['name', 'Name'], ['phone', 'Phone'], ['area', 'Area'], ['city', 'City'], ['cuisine', 'Cuisine'], ['type', 'Type'], ['rating', 'Rating'], ['reviews', 'Reviews'], ['price', 'Price'], ['closedOn', 'Closed'], ['contact', 'Contact'], ['address', 'Address']].filter(([k]) => k === 'name' || has(k)).slice(0, 8);
        $('#impPreview', w).innerHTML = keep.length ? `<table class="t"><thead><tr>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${keep.slice(0, 5).map(x => `<tr>${cols.map(([k]) => `<td>${esc(x[k] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<div class="empty">Nothing to import. Check that "Place name" is matched.</div>';
        $('#impSummary', w).innerHTML = `<b>${keep.length}</b> leads will be imported${skipped ? ` · ${skipped} duplicates skipped` : ''}${rows.length - list.length ? ` · ${rows.length - list.length} rows without a name ignored` : ''}.`;
        $('#impGo', w).disabled = !keep.length;
        $('#impGo', w).textContent = keep.length ? `Import ${keep.length} leads` : 'Import';
      }
      $('#impFile', w).onchange = async e => {
        const file = e.target.files[0]; if (!file) return;
        fileName = file.name.replace(/\.[^.]+$/, '');
        try {
          wb = await readBook(file);
        } catch (ex) { toast('Could not read this file', 'bad'); return; }
        $('#impStep2', w).classList.remove('hidden');
        $('#impSource', w).value = fileName;
        const fc = KNOWN_CITIES.find(c => fileName.toLowerCase().replace(/[_-]+/g, ' ').includes(c.toLowerCase()));
        if (fc && !$('#impCity', w).value) $('#impCity', w).value = fc;
        $('#impSheetRow', w).innerHTML = wb.SheetNames.length > 1 ? `<label style="min-width:240px">Sheet<select id="impSheet">${opts(wb.SheetNames, wb.SheetNames[0])}</select></label>` : '';
        if ($('#impSheet', w)) $('#impSheet', w).onchange = ev => loadSheet(ev.target.value);
        loadSheet(wb.SheetNames[0]);
      };
      $('#impGo', w).onclick = async () => {
        const { keep } = dedupe(build());
        const source = $('#impSource', w).value.trim() || fileName, owner = $('#impOwner', w).value || null;
        const btn = $('#impGo', w); btn.disabled = true;
        const base = Date.now();
        try {
          for (let i = 0; i < keep.length; i += 400) {
            const b = writeBatch(db);
            keep.slice(i, i + 400).forEach((x, j) => b.set(doc(collection(db, 'leads')), { ...x, source, owner, stage: 'new', callCount: 0, createdAt: base + i + j, createdBy: me(), updatedAt: base, oneTime: 0, monthly: 0, tables: 0, nextCallAt: null }));
            if (i + 400 >= keep.length) b.set(doc(collection(db, 'activities')), act({ type: 'import', note: `${keep.length} leads from “${source}”` }));
            await b.commit();
            btn.textContent = `Importing… ${Math.min(i + 400, keep.length)}/${keep.length}`;
          }
          close(); toast(`Imported ${keep.length} leads`);
        } catch (e) { fail(e); btn.disabled = false; btn.textContent = 'Retry import'; }
      };
    }
  });
}

/* ================= DASHBOARD ================= */
const myUserDoc = () => S.users.find(u => u.id === S.user?.uid);
async function setFeedCleared(t) {
  try { await setDoc(doc(db, 'users', S.user.uid), { feedClearedAt: t }, { merge: true }); toast(t ? 'Activity feed cleared' : 'Showing all activity'); }
  catch (e) { fail(e); }
}
function chart(id, cfg) {
  if (S.charts[id]) { S.charts[id].destroy(); cfg.options = { ...(cfg.options || {}), animation: false }; }
  const el = document.getElementById(id);
  if (!el || !window.Chart) return;
  S.charts[id] = new Chart(el, cfg);
}
if (window.Chart) {
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.color = '#6b7280';
  Chart.defaults.plugins.legend.labels.boxWidth = 10;
  Chart.defaults.plugins.legend.labels.boxHeight = 10;
  Chart.defaults.maintainAspectRatio = false;
}
const gridOpts = { grid: { color: '#f0f1f4' }, border: { display: false } };

const Dashboard = {
  shell: () => `
    <div class="page-head"><div><h1>Dashboard</h1><p class="sub">Hi ${esc(userName(me()))}, here's how sales are going.</p></div>
      <div class="seg" id="rangeSeg">${[[7, '7 days'], [30, '30 days'], [90, '90 days'], [0, 'All time']].map(([r, l]) => `<button data-r="${r}" class="${S.range === r ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="kpis" id="kpis"></div>
    <div class="grid2">
      <div class="card"><div class="row between"><h3 style="margin:0">Calls per day</h3><button class="btn sm" id="dReset">Reset calls…</button></div><div class="chart" style="margin-top:12px"><canvas id="chCalls"></canvas></div></div>
      <div class="card"><h3>Call outcomes</h3><div class="chart"><canvas id="chOut"></canvas></div></div>
    </div>
    <div class="grid2">
      <div class="card"><h3>Pipeline (all leads)</h3><div class="chart"><canvas id="chPipe"></canvas></div></div>
      <div class="card"><h3>Revenue won, last 6 months</h3><div class="chart"><canvas id="chRev"></canvas></div></div>
    </div>
    <div class="grid3">
      <div class="card"><h3>Team leaderboard</h3><div id="leader"></div></div>
      <div class="card"><h3>Today</h3><div id="agenda"></div></div>
      <div class="card"><div class="row between" style="margin-bottom:6px"><h3 style="margin:0">Recent activity</h3><button class="btn sm" id="feedClear">Clear</button></div><div id="feed"></div></div>
    </div>`,
  mount() { $('#dReset').onclick = () => openResetCalls(); $('#feedClear').onclick = () => setFeedCleared(Date.now()); $$('#rangeSeg button').forEach(b => b.onclick = () => { S.range = +b.dataset.r; $$('#rangeSeg button').forEach(x => x.classList.toggle('on', x === b)); Dashboard.refresh(); }); },
  refresh() {
    const r = S.range, now = Date.now();
    const from = r ? startOfDay(now - (r - 1) * DAY) : 0;
    const prevFrom = r ? from - r * DAY : 0;
    const allCalls = S.acts.filter(a => a.type === 'call');
    const calls = allCalls.filter(a => a.at >= from);
    const prevCalls = r ? allCalls.filter(a => a.at >= prevFrom && a.at < from) : [];
    const isConnect = a => !['no_answer', 'wrong_number'].includes(a.outcome);
    const connects = calls.filter(isConnect);
    const demos = calls.filter(a => a.outcome === 'demo');
    const prevDemos = prevCalls.filter(a => a.outcome === 'demo');
    const wonAll = S.leads.filter(l => l.stage === 'won');
    const won = wonAll.filter(l => (l.wonAt || 0) >= from);
    const prevWon = r ? wonAll.filter(l => (l.wonAt || 0) >= prevFrom && (l.wonAt || 0) < from) : [];
    const demoLeads = S.leads.filter(l => l.demoAt && ['won', 'lost'].includes(l.stage));
    const delta = (a, b) => { if (!r) return ''; if (!b) return a ? '<span class="up">▲ new</span> ' : ''; const d = Math.round((a - b) / b * 100); return d === 0 ? '<span>= </span>' : `<span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}%</span> `; };
    const period = r ? 'vs previous ' + r + 'd' : 'all time';
    const tile = (l, v, s = '') => `<div class="kpi"><div class="kpi-l">${l}</div><div class="kpi-v">${v}</div><div class="kpi-s">${s}</div></div>`;
    $('#kpis').innerHTML = [
      tile('Calls made', calls.length, delta(calls.length, prevCalls.length) + period),
      tile('Connect rate', pct(connects.length, calls.length), `${connects.length} conversations`),
      tile('Demos booked', demos.length, delta(demos.length, prevDemos.length) + period),
      tile('Call → demo', pct(demos.length, calls.length), 'of all calls'),
      tile('Deals won', won.length, delta(won.length, prevWon.length) + period),
      tile('Demo win rate', pct(demoLeads.filter(l => l.stage === 'won').length, demoLeads.length), 'closed leads that had a demo'),
      tile('New monthly revenue', money(sum(won, 'monthly')), `+ ${money(sum(won, 'oneTime'))} one-time`),
      S.clients.length
        ? tile('Total monthly revenue', money(sum(S.clients.filter(isActiveClient), 'monthly')), `${S.clients.filter(isActiveClient).length} active clients`)
        : tile('Total monthly revenue', money(sum(wonAll, 'monthly')), `${wonAll.length} active clients`),
      tile('Collected this month', money(sum(S.payments.filter(p => (p.date || p.from || '').startsWith(todayKey().slice(0, 7))), 'amount')), `${payBadgeCount()} clients overdue`),
      tile('Open leads', S.leads.filter(isOpen).length, `${S.leads.filter(l => l.stage === 'new').length} never called`),
    ].join('');

    // calls per day
    const days = Math.min(r || 30, 90);
    const labels = [], keys = [];
    for (let i = days - 1; i >= 0; i--) { const t = startOfDay(now) - i * DAY; keys.push(dateKey(t)); labels.push(new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })); }
    const callers = uniq([...userList().map(u => u.email), ...allCalls.map(a => a.by)]);
    const dayCalls = allCalls.filter(a => a.at >= startOfDay(now) - (days - 1) * DAY);
    chart('chCalls', {
      type: 'bar',
      data: { labels, datasets: callers.map(e => ({ label: userName(e), backgroundColor: userColor(e), borderRadius: 4, maxBarThickness: 28, data: keys.map(k => dayCalls.filter(a => a.by === e && dateKey(a.at) === k).length) })) },
      options: { scales: { x: { stacked: true, ...gridOpts, grid: { display: false } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 }, ...gridOpts } }, plugins: { legend: { position: 'bottom' } } }
    });
    // outcomes
    const oc = Object.keys(OUTCOMES).map(k => calls.filter(a => a.outcome === k).length);
    chart('chOut', {
      type: 'doughnut',
      data: { labels: Object.values(OUTCOMES).map(o => o.label), datasets: [{ data: oc, backgroundColor: Object.values(OUTCOMES).map(o => o.color), borderWidth: 2, borderColor: '#fff' }] },
      options: { cutout: '62%', plugins: { legend: { position: window.innerWidth < 820 ? 'bottom' : 'right' } } }
    });
    // pipeline
    chart('chPipe', {
      type: 'bar',
      data: { labels: STAGES.map(s => s.name), datasets: [{ data: STAGES.map(s => S.leads.filter(l => l.stage === s.id).length), backgroundColor: STAGES.map(s => s.color), borderRadius: 5, maxBarThickness: 22 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { precision: 0 }, ...gridOpts }, y: { grid: { display: false }, border: { display: false } } } }
    });
    // revenue
    const months = [];
    for (let i = 5; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push({ y: d.getFullYear(), m: d.getMonth(), label: d.toLocaleDateString('en-GB', { month: 'short' }) }); }
    const inMonth = (l, mo) => { if (!l.wonAt) return false; const d = new Date(l.wonAt); return d.getFullYear() === mo.y && d.getMonth() === mo.m; };
    chart('chRev', {
      type: 'bar',
      data: { labels: months.map(m => m.label), datasets: [
        { label: 'Monthly revenue added', backgroundColor: '#ff5a36', borderRadius: 4, maxBarThickness: 30, data: months.map(mo => sum(wonAll.filter(l => inMonth(l, mo)), 'monthly')) },
        { label: 'One-time (tags)', backgroundColor: '#fdba9f', borderRadius: 4, maxBarThickness: 30, data: months.map(mo => sum(wonAll.filter(l => inMonth(l, mo)), 'oneTime')) },
      ] },
      options: { plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${money(c.raw)}` } } }, scales: { x: { grid: { display: false }, border: { display: false } }, y: { beginAtZero: true, ...gridOpts, ticks: { callback: v => v + ' ' + CURRENCY } } } }
    });
    // leaderboard
    const rowsL = callers.map(e => {
      const c = calls.filter(a => a.by === e);
      const w = won.filter(l => (l.wonBy || l.owner) === e);
      return { e, calls: c.length, conn: c.filter(isConnect).length, demos: c.filter(a => a.outcome === 'demo').length, won: w.length, mrr: sum(w, 'monthly') };
    }).sort((a, b) => b.won - a.won || b.demos - a.demos || b.calls - a.calls);
    $('#leader').innerHTML = rowsL.length ? `<div style="overflow-x:auto"><table class="t"><thead><tr><th></th><th class="num">Calls</th><th class="num">Talks</th><th class="num">Demos</th><th class="num">Won</th><th class="num">MRR</th></tr></thead><tbody>${rowsL.map(x => `<tr><td><div class="row" style="flex-wrap:nowrap">${avatar(x.e)}<span>${esc(userName(x.e))}</span></div></td><td class="num">${x.calls}</td><td class="num">${x.conn}</td><td class="num">${x.demos}</td><td class="num"><b>${x.won}</b></td><td class="num">${money(x.mrr)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No data yet</div>';
    // agenda
    const eod = endOfDay(now), tk = todayKey();
    const cb = S.leads.filter(l => ['callback', 'called'].includes(l.stage) && l.nextCallAt && l.nextCallAt <= eod).sort((a, b) => a.nextCallAt - b.nextCallAt);
    const dm = S.leads.filter(l => l.stage === 'demo_booked' && l.demoAt && l.demoAt >= startOfDay(now)).sort((a, b) => a.demoAt - b.demoAt).slice(0, 5);
    const mt = S.tasks.filter(t => t.status !== 'done' && t.assignee === me() && t.due && t.due <= tk).sort((a, b) => a.due.localeCompare(b.due));
    const li = (main, sub, attr = '') => `<div class="list-item"><div class="grow"><div class="clickable" ${attr}>${main}</div><div class="muted small">${sub}</div></div></div>`;
    $('#agenda').innerHTML = `
      <div class="ag-h">Upcoming demos</div>${dm.length ? dm.map(l => li(esc(l.name), `${fmtDT(l.demoAt)} · ${esc(userName(l.owner))}`, `data-lead="${l.id}"`)).join('') : '<div class="muted small">None scheduled</div>'}
      <div class="ag-h">Callbacks due today (${cb.length})</div>${cb.slice(0, 5).map(l => li(esc(l.name), `${l.nextCallAt < now ? '<span class="due over">overdue</span> · ' : ''}${fmtTime(l.nextCallAt)} · ${esc(l.phone || '')}`, `data-lead="${l.id}"`)).join('') || '<div class="muted small">All clear</div>'}
      ${cb.length ? `<button class="btn sm" style="margin-top:8px" onclick="location.hash='calling'">Start calling →</button>` : ''}
      <div class="ag-h">My tasks due</div>${mt.slice(0, 5).map(t => li(esc(t.title), `<span class="due ${t.due < tk ? 'over' : 'today'}">${t.due < tk ? 'Overdue · ' + fmtDue(t.due) : 'Today'}</span>`, `data-task="${t.id}"`)).join('') || '<div class="muted small">Nothing due</div>'}`;
    $$('#agenda [data-task]').forEach(x => x.onclick = () => openTask(x.dataset.task));
    // feed
    const clearedAt = myUserDoc()?.feedClearedAt || 0;
    const feed = S.acts.filter(a => a.at > clearedAt).slice(0, 14);
    $('#feedClear').classList.toggle('hidden', !feed.length);
    $('#feed').innerHTML = feed.length
      ? feed.map(a => `<div class="list-item">${avatar(a.by)}<div class="grow"><div>${actText(a)}</div><div class="muted small">${rel(a.at)}</div></div></div>`).join('')
        + (clearedAt ? `<div class="muted small" style="padding-top:8px">Cleared ${rel(clearedAt)} · <button class="link small" id="feedShow">Show all</button></div>` : '')
      : clearedAt && S.acts.length
        ? `<div class="empty">Feed cleared ${rel(clearedAt)}. New activity will appear here.<br><button class="link small" id="feedShow" style="margin-top:6px">Show all activity</button></div>`
        : '<div class="empty">No activity yet. Import a list and start calling!</div>';
    $('#feedShow') && ($('#feedShow').onclick = () => setFeedCleared(null));
  }
};

/* ================= COLD CALLING ================= */
function callQueue({ ignoreFilters = false } = {}) {
  const now = Date.now(), m = ignoreFilters ? 'due' : S.q.mode, my = me();
  const L = S.leads.filter(l => {
    const isNew = l.stage === 'new';
    const due = ['callback', 'called'].includes(l.stage) && l.nextCallAt && l.nextCallAt <= now;
    if (m === 'due' && !(isNew || due)) return false;
    if (m === 'new' && !isNew) return false;
    if (m === 'callbacks' && !due) return false;
    if (m === 'all' && !isOpen(l)) return false;
    if (!ignoreFilters) {
      if (S.q.source && (l.source || '') !== S.q.source) return false;
      if (S.q.city && (l.city || '') !== S.q.city) return false;
      if (S.q.area && (l.area || '') !== S.q.area) return false;
      if (S.q.owner === 'me' && l.owner !== my) return false;
      if (S.q.owner === 'none' && l.owner) return false;
      if (S.skipped.has(l.id)) return false;
    }
    if (l.callingBy && l.callingBy !== my && now - (l.callingAt || 0) < 10 * 60e3) return false;
    return true;
  });
  const rank = l => (l.stage !== 'new' && l.nextCallAt) ? 0 : 1;
  const srt = ignoreFilters ? 'order' : S.q.sort;
  const order = (a, b) => srt === 'reviews' ? (b.reviews || 0) - (a.reviews || 0) || (b.rating || 0) - (a.rating || 0)
    : srt === 'rating' ? (b.rating || 0) - (a.rating || 0) || (b.reviews || 0) - (a.reviews || 0)
    : srt === 'least' ? (a.reviews ?? Infinity) - (b.reviews ?? Infinity)
    : 0;
  return L.sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? a.nextCallAt - b.nextCallAt : order(a, b) || (a.createdAt || 0) - (b.createdAt || 0)));
}
async function claim(id) {
  try { await updateDoc(doc(db, 'leads', id), { callingBy: me(), callingAt: Date.now() }); } catch (e) { /* ignore */ }
}
async function releaseClaim() {
  const id = S.currentId; const l = id && cur(id);
  if (l && l.callingBy === me()) { try { await updateDoc(doc(db, 'leads', id), { callingBy: null }); } catch (e) { } }
}
function nextNoAnswerTime() {
  let t = Date.now() + 3 * 3600e3; const h = new Date(t).getHours();
  if (h >= 19 || h < 9) { const d = new Date(t); if (h >= 19) d.setDate(d.getDate() + 1); d.setHours(11, 0, 0, 0); t = d.getTime(); }
  return t;
}

const Calling = {
  shell: () => `
    <div class="page-head"><div><h1>Cold calling</h1><p class="sub" id="callSub"></p></div>
      <div class="row"><button class="btn" id="cImport">Import list</button><button class="btn" id="cAdd">+ Lead</button></div></div>
    <div class="call-layout">
      <div id="callMain"></div>
      <aside style="display:flex;flex-direction:column;gap:14px">
        <div class="card">
          <h3>Queue</h3>
          <label>Show<select id="qMode">
            <option value="due">Due now (new + callbacks)</option><option value="new">New leads only</option>
            <option value="callbacks">Callbacks due</option><option value="all">All open leads</option></select></label>
          <div class="fgrid"><label>List<select id="qSource"></select></label><label>City<select id="qCity"></select></label>
          <label>Area<select id="qArea"></select></label><label>Assigned to<select id="qOwner"><option value="any">Anyone</option><option value="me">Me</option><option value="none">Unassigned</option></select></label></div>
          <label>Call order<select id="qSort"><option value="order">List order</option><option value="reviews">Most reviews first (busiest)</option><option value="rating">Highest rating first</option><option value="least">Fewest reviews first</option></select></label>
          <div class="row between small muted" style="margin:4px 0 6px"><span id="qCount"></span>${'<button class="link small" id="qReset">Reset skipped</button>'}</div>
          <div id="qList"></div>
        </div>
        <div class="card"><div class="row between"><h3 style="margin:0">Call script</h3><button class="link small" id="editScript">Edit</button></div><div class="script" id="scriptBox" style="margin-top:10px"></div></div>
      </aside>
    </div>`,
  mount() {
    $('#qMode').value = S.q.mode; $('#qOwner').value = S.q.owner; $('#qSort').value = S.q.sort;
    const onF = () => { S.q.mode = $('#qMode').value; S.q.source = $('#qSource').value; S.q.city = $('#qCity').value; S.q.area = $('#qArea').value; S.q.owner = $('#qOwner').value; S.q.sort = $('#qSort').value; if (!S.pinned) { releaseClaim(); S.currentId = null; } Calling.refresh(); };
    ['qMode', 'qSource', 'qCity', 'qArea', 'qOwner', 'qSort'].forEach(id => $('#' + id).onchange = onF);
    $('#qReset').onclick = () => { S.skipped.clear(); Calling.refresh(); };
    $('#cImport').onclick = openImport;
    $('#cAdd').onclick = () => openLead(null);
    $('#editScript').onclick = editScript;
    S.renderedCallId = undefined;
  },
  refresh() {
    if (!$('#callMain')) return;
    // filters options (keep selection)
    const srcSel = $('#qSource'), citySel = $('#qCity');
    const srcs = uniq(S.leads.filter(isOpen).map(l => l.source)), cities = uniq(S.leads.filter(isOpen).map(l => l.city));
    const sh = opts(srcs, S.q.source, 'All lists'), ch = opts(cities, S.q.city, 'All cities');
    if (srcSel.dataset.h !== sh) { srcSel.innerHTML = sh; srcSel.dataset.h = sh; }
    if (citySel.dataset.h !== ch) { citySel.innerHTML = ch; citySel.dataset.h = ch; }
    const areaSel = $('#qArea'), ah = opts(uniq(S.leads.filter(isOpen).filter(l => !S.q.city || l.city === S.q.city).map(l => l.area)), S.q.area, 'All areas');
    if (areaSel.dataset.h !== ah) { areaSel.innerHTML = ah; areaSel.dataset.h = ah; }
    $('#scriptBox').textContent = S.settings.script || DEFAULT_SCRIPT;
    const q = callQueue();
    let l = S.currentId && cur(S.currentId);
    if (l && !S.pinned && !q.find(x => x.id === l.id)) l = null;
    if (!l) { l = q[0] || null; S.pinned = false; }
    if (l && l.id !== S.currentId) { S.currentId = l.id; claim(l.id); }
    if (!l) S.currentId = null;
    $('#qCount').textContent = `${q.length} in queue${S.skipped.size ? ` · ${S.skipped.size} skipped` : ''}`;
    $('#qList').innerHTML = q.slice(0, 12).map(x => `<div class="q-item ${x.id === S.currentId ? 'on' : ''}" data-q="${x.id}"><b>${esc(x.name)}</b><span class="muted small" style="white-space:nowrap">${x.stage === 'new' ? (x.rating ? `★ ${esc(x.rating)} · ` : '') + esc(x.area || x.city || 'new') : 'callback ' + rel(x.nextCallAt)}</span></div>`).join('') + (q.length > 12 ? `<div class="muted small" style="padding:6px 8px">+ ${q.length - 12} more</div>` : '') || '<div class="muted small">Queue is empty.</div>';
    $$('#qList [data-q]').forEach(x => x.onclick = () => { releaseClaim(); S.currentId = x.dataset.q; S.pinned = true; S.callNote = ''; Calling.refresh(); });
    const todayCalls = S.acts.filter(a => a.type === 'call' && a.by === me() && a.at >= startOfDay()).length;
    $('#callSub').innerHTML = `Today: <b>${todayCalls}</b> calls · This session: <b>${S.session.calls}</b> calls, <b>${S.session.demos}</b> demos booked`;

    const main = $('#callMain');
    if (!l) {
      S.renderedCallId = null;
      main.innerHTML = `<div class="card empty" style="padding:50px 20px"><div style="font-size:38px">☎️</div><h3 style="margin:10px 0 4px;font-size:17px;color:var(--ink)">No one left to call right now</h3><p>${S.leads.length ? 'Change the queue filter, reset skipped leads, or import a new list.' : 'Import your first prospect list to start calling.'}</p><button class="btn primary" id="emptyImport">Import list</button></div>`;
      $('#emptyImport').onclick = openImport;
      return;
    }
    if (S.renderedCallId !== l.id) {
      S.renderedCallId = l.id;
      main.innerHTML = `<div class="card lead-card">
          <div id="leadInfo"></div>
          <label style="margin-top:14px">Call notes <span class="muted" style="font-weight:400">(saved with the outcome)</span><textarea id="callNote" rows="3" placeholder="Who did you talk to? What did they say?"></textarea></label>
          <div class="outcomes">${Object.entries(OUTCOMES).map(([k, o]) => `<button class="oc" data-oc="${k}" style="color:${o.color}"><span class="dot" style="background:${o.color}"></span><span style="color:var(--ink)">${o.label}</span><kbd>${o.key}</kbd></button>`).join('')}</div>
          <div class="row between" style="margin-top:12px">
            <span class="muted small hide-m">Shortcuts: 1–6 log outcome · S skip</span>
            <div class="row"><button class="btn" id="cEdit">Edit details</button><button class="btn" id="cSkip">Skip →</button></div>
          </div>
        </div>
        <div class="card" style="margin-top:14px"><h3>History</h3><div class="hist" id="leadHist"></div></div>`;
      $('#callNote').value = S.callNote;
      $('#callNote').oninput = e => S.callNote = e.target.value;
      $$('[data-oc]', main).forEach(b => b.onclick = () => outcome(b.dataset.oc));
      $('#cSkip').onclick = skipLead;
      $('#cEdit').onclick = () => openLead(S.currentId);
    }
    const tel = l.phone ? l.phone.replace(/[^\d+]/g, '') : '';
    $('#leadInfo').innerHTML = `
      <div class="lc-top"><div><p class="lc-name">${esc(l.name)}</p><div class="lc-meta">${esc([...new Set([l.cuisine || l.type, l.area, l.city].filter(Boolean))].join(' · '))}${l.source ? ' · list: ' + esc(l.source) : ''}</div>
        ${l.rating || l.price || l.closedOn ? `<div class="row small" style="margin-top:6px;gap:10px">${l.rating ? `<span class="rating">★ ${esc(l.rating)}</span>` : ''}${l.reviews ? `<span class="muted">${Number(l.reviews).toLocaleString('en-US')} reviews</span>` : ''}${l.price ? `<span class="pill" style="background:#eef0f3;color:var(--ink2)">${esc(l.price)}</span>` : ''}${closedToday(l) ? '<span class="pill" style="background:var(--bad-soft);color:var(--bad)">Closed today</span>' : ''}</div>` : ''}</div>
        <div class="row">${stagePill(l.stage)}<span class="pill" style="background:#eef0f3;color:var(--ink2)">Call #${(l.callCount || 0) + 1}</span></div></div>
      <div class="phone-box">
        <div class="phone-num">${l.phone ? esc(l.phone) : '<span class="muted" style="font-size:16px">No phone number</span>'}</div>
        ${tel ? `<a class="btn primary" href="tel:${esc(tel)}">📞 Call</a><button class="btn" id="cCopy">Copy</button>` : ''}
      </div>
      <div class="facts">
        <div class="fact"><small>Contact</small><div>${esc(l.contact || '—')}</div></div>
        <div class="fact"><small>Address</small><div>${l.address || l.city || l.area ? `<a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([l.name, l.address, l.area, l.city].filter(Boolean).join(' '))}">${esc(l.address || l.area || l.city)} ↗</a>` : '—'}</div></div>
        ${l.closedOn ? `<div class="fact"><small>Closed on</small><div>${esc(l.closedOn)}${closedToday(l) ? ' <span class="due over">· today!</span>' : ''}</div></div>` : ''}
        <div class="fact"><small>Last call</small><div>${l.lastCallAt ? `${rel(l.lastCallAt)} ${outcomePill(l.lastOutcome)}` : 'Never called'}</div></div>
        <div class="fact"><small>Owner</small><div>${esc(userName(l.owner))}</div></div>
        ${l.email ? `<div class="fact"><small>Email</small><div><a href="mailto:${esc(l.email)}">${esc(l.email)}</a></div></div>` : ''}
        ${l.nextCallAt ? `<div class="fact"><small>Scheduled call</small><div>${fmtDT(l.nextCallAt)}</div></div>` : ''}
      </div>
      ${l.notes ? `<div class="tl-note" style="margin-top:10px">${esc(l.notes)}</div>` : ''}`;
    $('#cCopy') && ($('#cCopy').onclick = () => { navigator.clipboard?.writeText(l.phone); toast('Phone copied'); });
    const h = S.acts.filter(a => a.leadId === l.id);
    $('#leadHist').innerHTML = h.length ? h.map(a => `<div class="tl-item">${avatar(a.by)}<div class="grow"><div>${actText(a, false)}</div><div class="muted small">${fmtDT(a.at)}</div>${a.note && a.type !== 'stage' ? `<div class="tl-note">${esc(a.note)}</div>` : ''}</div>${delActBtn(a)}</div>`).join('') : '<div class="muted small">First contact. Good luck!</div>';
  }
};
function skipLead() {
  if (!S.currentId) return;
  releaseClaim(); S.skipped.add(S.currentId); S.currentId = null; S.pinned = false; S.callNote = '';
  Calling.refresh();
}
function editScript() {
  openModal({
    title: 'Edit call script', wide: true,
    body: `<p class="muted" style="margin-top:0">Shared with your partner. Write it in any language.</p><textarea id="scrTxt" rows="18" style="font-size:13px">${esc(S.settings.script || DEFAULT_SCRIPT)}</textarea>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="scrSave">Save script</button>`,
    onMount: (w, close) => $('#scrSave', w).onclick = async () => { try { await setDoc(doc(db, 'settings', 'general'), { script: $('#scrTxt', w).value }, { merge: true }); close(); toast('Script saved'); } catch (e) { fail(e); } }
  });
}
function timePicker(title, { quick, defaultAt, extraHtml = '', okLabel = 'Save', required = true }, cb) {
  openModal({
    title,
    body: `<div class="quick-times">${quick.map(([l, t], i) => `<button type="button" class="btn sm" data-t="${t}" data-i="${i}">${l}</button>`).join('')}</div>
      <label>Date & time<input type="datetime-local" id="tpAt" value="${toLocalInput(defaultAt)}"></label>${extraHtml}`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="tpOk">${okLabel}</button>`,
    onMount: (w, close) => {
      $$('[data-t]', w).forEach(b => b.onclick = () => { $('#tpAt', w).value = toLocalInput(+b.dataset.t); $$('[data-t]', w).forEach(x => x.classList.toggle('on', x === b)); });
      $('#tpOk', w).onclick = () => { const at = fromLocalInput($('#tpAt', w).value); if (required && !at) return toast('Pick a date and time', 'bad'); close(); cb(at, w); };
    }
  });
}
function outcome(kind) {
  const l = cur(S.currentId); if (!l) return;
  if (kind === 'no_answer') return logCall(l, 'no_answer', { at: nextNoAnswerTime() });
  if (kind === 'wrong_number') return logCall(l, 'wrong_number', {});
  if (kind === 'callback') return timePicker('Call back when?', { quick: [['In 1 hour', Date.now() + 3600e3], ['Today 17:00', atTime(0, 17)], ['Tomorrow 10:00', atTime(1, 10)], ['Tomorrow 15:00', atTime(1, 15)], ['In 3 days', atTime(3, 11)], ['Next week', atTime(7, 11)]], defaultAt: atTime(1, 10), okLabel: 'Schedule callback' }, at => logCall(l, 'callback', { at }));
  if (kind === 'interested') return timePicker('Interested: when to follow up?', { quick: [['Tomorrow', atTime(1, 11)], ['In 2 days', atTime(2, 11)], ['In 1 week', atTime(7, 11)]], defaultAt: atTime(2, 11), required: false, okLabel: 'Save', extraHtml: '<p class="muted small" style="margin:0">Leave empty if you don\'t want a follow-up call.</p>' }, at => logCall(l, 'interested', { at }));
  if (kind === 'demo') return timePicker(`Demo with ${l.name}`, { quick: [['Today 16:00', atTime(0, 16)], ['Tomorrow 11:00', atTime(1, 11)], ['Tomorrow 15:00', atTime(1, 15)], ['In 2 days 11:00', atTime(2, 11)]], defaultAt: atTime(1, 11), okLabel: 'Book demo', extraHtml: `<label>Who does the demo?<select id="tpWho">${userOptions(me(), { none: null })}</select></label>` }, (at, w) => logCall(l, 'demo', { at, who: $('#tpWho', w).value }));
  if (kind === 'not_interested') return openModal({
    title: 'Not interested', body: `<label>Reason<select id="niR">${opts(LOST_REASONS.filter(r => r !== 'Wrong number'), 'Not interested')}</select></label>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="niOk">Save</button>`,
    onMount: (w, close) => $('#niOk', w).onclick = () => { const r = $('#niR', w).value; close(); logCall(l, 'not_interested', { reason: r }); }
  });
}
async function logCall(l, kind, x) {
  const now = Date.now(), note = S.callNote.trim(), my = me();
  const upd = { lastCallAt: now, lastOutcome: kind, lastCalledBy: my, callCount: increment(1), callingBy: null, updatedAt: now };
  if (!l.owner) upd.owner = my;
  if (kind === 'no_answer') Object.assign(upd, { stage: 'callback', nextCallAt: x.at });
  if (kind === 'callback') Object.assign(upd, { stage: 'callback', nextCallAt: x.at });
  if (kind === 'interested') Object.assign(upd, { stage: 'called', nextCallAt: x.at || null });
  if (kind === 'demo') Object.assign(upd, { stage: 'demo_booked', demoAt: x.at, nextCallAt: null, owner: x.who || l.owner || my });
  if (kind === 'not_interested') Object.assign(upd, { stage: 'lost', lostReason: x.reason, lostAt: now, nextCallAt: null });
  if (kind === 'wrong_number') Object.assign(upd, { stage: 'lost', lostReason: 'Wrong number', lostAt: now, nextCallAt: null });
  try {
    const b = writeBatch(db);
    b.update(doc(db, 'leads', l.id), upd);
    b.set(doc(collection(db, 'activities')), act({ type: 'call', outcome: kind, leadId: l.id, leadName: l.name, note }));
    if (kind === 'demo') b.set(doc(collection(db, 'tasks')), { title: `Demo: ${l.name} at ${fmtTime(x.at)}`, description: [l.address, l.city, l.contact && 'Contact: ' + l.contact, l.phone && 'Phone: ' + l.phone, note].filter(Boolean).join('\n'), assignee: x.who || my, due: dateKey(x.at), priority: 'high', status: 'todo', leadId: l.id, leadName: l.name, createdBy: my, createdAt: now });
    await b.commit();
    S.session.calls++; if (kind === 'demo') S.session.demos++;
    S.callNote = ''; S.currentId = null; S.pinned = false;
    toast(`${OUTCOMES[kind].label} logged${kind === 'demo' ? ' · demo task created 🎉' : ''}`);
    if (S.page === 'calling') Calling.refresh();
  } catch (e) { fail(e); }
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { const m = $$('.modal-wrap').pop(); if (m) m._close(); else closeDrawer(); return; }
  if (S.page !== 'calling' || !S.currentId || $('.modal-wrap') || $('#drawer').classList.contains('open')) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  const o = Object.entries(OUTCOMES).find(([, v]) => v.key === e.key);
  if (o) { e.preventDefault(); outcome(o[0]); }
  else if (e.key.toLowerCase() === 's') { e.preventDefault(); skipLead(); }
});
window.addEventListener('beforeunload', () => { releaseClaim(); });

/* ================= LEADS ================= */
function filteredLeads() {
  const f = S.lf, s = f.search.trim().toLowerCase(), sp = normPhone(s);
  return S.leads.filter(l => {
    if (f.stage && l.stage !== f.stage) return false;
    if (f.owner === '__none' ? l.owner : f.owner && l.owner !== f.owner) return false;
    if (f.source && (l.source || '') !== f.source) return false;
    if (f.city && (l.city || '') !== f.city) return false;
    if (f.area && (l.area || '') !== f.area) return false;
    if (s) { const hay = [l.name, l.contact, l.city, l.area, l.cuisine, l.address, l.email, l.phone, l.source].join(' ').toLowerCase(); if (!hay.includes(s) && !(sp.length >= 4 && normPhone(l.phone).includes(sp))) return false; }
    return true;
  });
}
const Leads = {
  shell: () => `
    <div class="page-head"><div><h1>Leads</h1><p class="sub" id="leadsSub"></p></div>
      <div class="row"><div class="seg" id="viewSeg"><button data-v="board">Board</button><button data-v="table">Table</button></div>
      <button class="btn" id="lExport">Export CSV</button><button class="btn" id="lImport">Import</button><button class="btn primary" id="lAdd">+ New lead</button></div></div>
    <div class="filters">
      <input id="lSearch" placeholder="Search name, phone, cuisine, area…" value="${esc(S.lf.search)}">
      <select id="lStage"></select><select id="lOwner"></select><select id="lSource"></select><select id="lCity"></select><select id="lArea"></select>
    </div>
    <div id="bulkBar" class="bulk hidden"></div>
    <div id="leadsBody"></div>`,
  mount() {
    $$('#viewSeg button').forEach(b => { b.classList.toggle('on', b.dataset.v === S.leadView); b.onclick = () => { S.leadView = b.dataset.v; S.selected.clear(); $$('#viewSeg button').forEach(x => x.classList.toggle('on', x === b)); Leads.refresh(); }; });
    $('#lSearch').oninput = e => { S.lf.search = e.target.value; S.tableLimit = 200; Leads.refresh(); };
    ['Stage', 'Owner', 'Source', 'City', 'Area'].forEach(k => $('#l' + k).onchange = e => { S.lf[k.toLowerCase()] = e.target.value; S.tableLimit = 200; Leads.refresh(); });
    $('#lAdd').onclick = () => openLead(null);
    $('#lImport').onclick = openImport;
    $('#lExport').onclick = exportLeads;
  },
  refresh() {
    if (!$('#leadsBody')) return;
    const setSel = (id, html) => { const el = $('#' + id); if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; } };
    setSel('lStage', `<option value="">All stages</option>` + STAGES.map(s => `<option value="${s.id}" ${S.lf.stage === s.id ? 'selected' : ''}>${s.name}</option>`).join(''));
    setSel('lOwner', `<option value="">Everyone</option><option value="__none" ${S.lf.owner === '__none' ? 'selected' : ''}>Unassigned</option>` + userList().map(u => `<option value="${esc(u.email)}" ${S.lf.owner === u.email ? 'selected' : ''}>${esc(u.name)}</option>`).join(''));
    setSel('lSource', opts(uniq(S.leads.map(l => l.source)), S.lf.source, 'All lists'));
    setSel('lCity', opts(uniq(S.leads.map(l => l.city)), S.lf.city, 'All cities'));
    setSel('lArea', opts(uniq(S.leads.filter(l => !S.lf.city || l.city === S.lf.city).map(l => l.area)), S.lf.area, 'All areas'));
    $('#lArea').classList.toggle('hidden', !S.leads.some(l => l.area));
    const L = filteredLeads();
    $('#leadsSub').textContent = `${L.length} of ${S.leads.length} leads · pipeline value ${money(sum(L.filter(l => isOpen(l) && l.stage !== 'new'), 'monthly'))}/mo`;
    S.leadView === 'board' ? renderBoard(L) : renderTable(L);
    renderBulk();
  }
};
function renderBoard(L) {
  const body = $('#leadsBody');
  const scroll = $('.board', body)?.scrollLeft || 0;
  body.innerHTML = `<div class="board">${STAGES.map(s => {
    const items = L.filter(l => l.stage === s.id).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const val = sum(items, 'monthly');
    return `<div class="col" data-stage="${s.id}"><div class="col-h"><span class="row" style="gap:6px"><i style="width:8px;height:8px;border-radius:50%;background:${s.color};display:inline-block"></i>${s.name}</span><span class="muted">${items.length}</span></div>
      ${val ? `<div class="col-sum">${money(val)}/mo</div>` : ''}
      <div class="col-body">${items.slice(0, 60).map(l => `<div class="lcard" draggable="true" data-id="${l.id}"><b>${esc(l.name)}</b><div class="m"><span>${esc(placeArea(l) || l.contact || '')}${l.rating ? ` · <span class="rating">★ ${esc(l.rating)}</span>` : ''}</span>${l.owner ? avatar(l.owner) : ''}</div>
        <div class="m"><span>${l.monthly ? money(l.monthly) + '/mo' : (l.phone ? esc(l.phone) : '')}</span><span>${s.id === 'demo_booked' && l.demoAt ? '📅 ' + fmtDT(l.demoAt) : (l.nextCallAt && ['callback', 'called'].includes(s.id) ? '⏰ ' + rel(l.nextCallAt) : '')}</span></div></div>`).join('')}
        ${items.length > 60 ? `<div class="more-note">+ ${items.length - 60} more. Use filters or the table view.</div>` : ''}</div></div>`;
  }).join('')}</div>`;
  $('.board', body).scrollLeft = scroll;
  $$('.lcard', body).forEach(c => {
    c.onclick = () => openLead(c.dataset.id);
    c.ondragstart = e => { e.dataTransfer.setData('text/plain', c.dataset.id); c.classList.add('dragging'); };
    c.ondragend = () => c.classList.remove('dragging');
  });
  $$('.col', body).forEach(col => {
    col.ondragover = e => { e.preventDefault(); col.classList.add('drop'); };
    col.ondragleave = e => { if (!col.contains(e.relatedTarget)) col.classList.remove('drop'); };
    col.ondrop = e => { e.preventDefault(); col.classList.remove('drop'); const l = cur(e.dataTransfer.getData('text/plain')); if (l) changeStage(l, col.dataset.stage); };
  });
}
const TABLE_COLS = [
  ['name', 'Place'], ['phone', 'Phone'], ['area', 'Area'], ['cuisine', 'Cuisine'], ['rating', 'Rating', 'num'], ['reviews', 'Reviews', 'num'], ['stage', 'Stage'], ['owner', 'Owner'],
  ['callCount', 'Calls', 'num'], ['lastCallAt', 'Last call'], ['nextCallAt', 'Next call'], ['monthly', 'Monthly', 'num'],
];
function renderTable(L) {
  const { key, dir } = S.sort;
  const stageIdx = id => STAGES.findIndex(s => s.id === id);
  const numeric = ['callCount', 'monthly', 'lastCallAt', 'nextCallAt', 'updatedAt', 'rating', 'reviews'];
  const val = l => key === 'stage' ? stageIdx(l.stage) : key === 'owner' ? userName(l.owner) : key === 'area' ? placeArea(l) : numeric.includes(key) ? (Number(l[key]) || 0) : (l[key] ?? '');
  const sorted = [...L].sort((a, b) => { const x = val(a), y = val(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * dir; });
  const rows = sorted.slice(0, S.tableLimit);
  const allSel = rows.length && rows.every(l => S.selected.has(l.id));
  $('#leadsBody').innerHTML = `<div class="table-wrap"><table class="t rtable leads-t"><thead><tr><th style="width:30px"><input type="checkbox" id="selAll" ${allSel ? 'checked' : ''}></th>${TABLE_COLS.map(([k, l, c]) => `<th class="sortable ${c || ''}" data-k="${k}">${l}${key === k ? (dir > 0 ? ' ↑' : ' ↓') : ''}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(l => `<tr data-id="${l.id}"><td class="c-sel"><input type="checkbox" class="sel" ${S.selected.has(l.id) ? 'checked' : ''}></td>
      <td class="c-name"><b>${esc(l.name)}</b>${l.rating ? `<span class="m-only small"> · <span class="rating">★ ${esc(l.rating)}</span></span>` : ''}</td><td class="c-phone" style="white-space:nowrap">${esc(l.phone || '')}</td><td class="c-city">${esc(placeArea(l))}</td>
      <td class="m-hide muted">${esc(l.cuisine || '')}</td><td class="num m-hide">${l.rating ? `<span class="rating">★ ${esc(l.rating)}</span>` : '—'}</td><td class="num m-hide">${l.reviews ? Number(l.reviews).toLocaleString('en-US') : '—'}</td><td class="c-stage">${stagePill(l.stage)}</td>
      <td class="m-hide">${l.owner ? `<div class="row" style="flex-wrap:nowrap;gap:6px">${avatar(l.owner)}<span>${esc(userName(l.owner))}</span></div>` : '<span class="muted">—</span>'}</td>
      <td class="num m-hide">${l.callCount || 0}</td><td class="m-hide" style="white-space:nowrap">${l.lastCallAt ? rel(l.lastCallAt) : '—'}</td><td class="${l.nextCallAt && isOpen(l) ? 'c-next' : 'm-hide'}" style="white-space:nowrap">${l.nextCallAt && isOpen(l) ? `<span class="${l.nextCallAt < Date.now() ? 'due over' : ''}">⏰ ${fmtDT(l.nextCallAt)}</span>` : '—'}</td>
      <td class="num m-hide">${l.monthly ? money(l.monthly) : '—'}</td></tr>`).join('')}</tbody></table>
    ${rows.length ? '' : '<div class="empty">No leads match these filters.</div>'}</div>
    ${sorted.length > rows.length ? `<div style="text-align:center;margin-top:12px"><button class="btn" id="moreRows">Show more (${sorted.length - rows.length} left)</button></div>` : ''}`;
  $$('th.sortable').forEach(th => th.onclick = () => { const k = th.dataset.k; S.sort = { key: k, dir: S.sort.key === k ? -S.sort.dir : (['name', 'contact', 'city', 'area', 'cuisine', 'owner', 'phone'].includes(k) ? 1 : -1) }; Leads.refresh(); });
  $$('#leadsBody tbody tr').forEach(tr => tr.onclick = e => {
    if (e.target.classList.contains('sel')) { e.target.checked ? S.selected.add(tr.dataset.id) : S.selected.delete(tr.dataset.id); renderBulk(); return; }
    openLead(tr.dataset.id);
  });
  $('#selAll') && ($('#selAll').onchange = e => { rows.forEach(l => e.target.checked ? S.selected.add(l.id) : S.selected.delete(l.id)); Leads.refresh(); });
  $('#moreRows') && ($('#moreRows').onclick = () => { S.tableLimit += 300; Leads.refresh(); });
}
function renderBulk() {
  const bar = $('#bulkBar'); if (!bar) return;
  [...S.selected].forEach(id => { if (!cur(id)) S.selected.delete(id); });
  if (!S.selected.size || S.leadView !== 'table') { bar.classList.add('hidden'); return; }
  bar.classList.remove('hidden');
  bar.innerHTML = `<b>${S.selected.size} selected</b>
    <select id="bAssign"><option value="">Assign to…</option><option value="__none">Unassigned</option>${userList().map(u => `<option value="${esc(u.email)}">${esc(u.name)}</option>`).join('')}</select>
    <select id="bStage"><option value="">Move to stage…</option>${STAGES.filter(s => s.id !== 'won').map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</select>
    <button class="btn sm danger" id="bDel">Delete</button><button class="btn sm" id="bClear">Clear</button>`;
  const run = async (fn, msg) => {
    const ids = [...S.selected];
    try { for (let i = 0; i < ids.length; i += 400) { const b = writeBatch(db); ids.slice(i, i + 400).forEach(id => fn(b, id)); await b.commit(); } S.selected.clear(); toast(msg(ids.length)); } catch (e) { fail(e); }
  };
  $('#bAssign').onchange = e => { const v = e.target.value; if (!v) return; run((b, id) => b.update(doc(db, 'leads', id), { owner: v === '__none' ? null : v, updatedAt: Date.now() }), n => `${n} leads assigned`); };
  $('#bStage').onchange = e => { const v = e.target.value; if (!v) return; run((b, id) => b.update(doc(db, 'leads', id), { ...stageEffects(cur(id) || {}, v), ...(v === 'lost' ? { lostReason: 'Bulk update' } : {}) }), n => `${n} leads moved to ${stageOf(v).name}`); };
  $('#bDel').onclick = () => deleteLeads([...S.selected], () => { S.selected.clear(); Leads.refresh(); });
  $('#bClear').onclick = () => { S.selected.clear(); Leads.refresh(); };
}
function exportLeads(list) {
  const L = Array.isArray(list) ? list : filteredLeads();
  const head = ['Name', 'Contact', 'Phone', 'Email', 'City', 'Area', 'Address', 'Cuisine', 'Rating', 'Reviews', 'Price', 'Closed on', 'Type', 'List', 'Stage', 'Owner', 'One-time', 'Monthly', 'Tables', 'Calls', 'Last call', 'Last outcome', 'Next call', 'Demo', 'Lost reason', 'Notes', 'Created'];
  const d = t => t ? new Date(t).toISOString().slice(0, 16).replace('T', ' ') : '';
  download(`leads-${todayKey()}.csv`, toCSV([head, ...L.map(l => [l.name, l.contact, l.phone, l.email, l.city, l.area, l.address, l.cuisine, l.rating ?? '', l.reviews ?? '', l.price, l.closedOn, l.type, l.source, stageOf(l.stage).name, userName(l.owner), l.oneTime, l.monthly, l.tables, l.callCount, d(l.lastCallAt), OUTCOMES[l.lastOutcome]?.label || '', d(l.nextCallAt), d(l.demoAt), l.lostReason, l.notes, d(l.createdAt)])]));
}

/* ================= TASKS ================= */
const TASK_COLS = [{ id: 'todo', name: 'To do' }, { id: 'doing', name: 'In progress' }, { id: 'done', name: 'Done' }];
const PRIOS = [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']];
function taskCard(t) {
  const tk = todayKey(), done = t.status === 'done';
  const dueCls = !done && t.due ? (t.due < tk ? 'over' : t.due === tk ? 'today' : '') : '';
  return `<div class="tcard p-${t.priority || 'medium'} ${done ? 'done' : ''}" draggable="true" data-task="${t.id}">
    <div class="ttop"><input type="checkbox" class="tchk" ${done ? 'checked' : ''} title="Mark done"><div class="ttitle">${esc(t.title)}</div></div>
    <div class="tmeta">${t.due ? `<span class="due ${dueCls}">${dueCls === 'over' ? 'Overdue · ' : dueCls === 'today' ? 'Today · ' : ''}${fmtDue(t.due)}</span>` : ''}
      ${t.status === 'doing' ? '<span class="chip" style="background:#e0f2fe;color:#0369a1">In progress</span>' : ''}
      ${t.leadName ? `<span class="chip" title="${esc(t.leadName)}">${esc(t.leadName)}</span>` : ''}${avatar(t.assignee)}</div></div>`;
}
function bindTaskCards(root) {
  $$('.tcard', root).forEach(c => {
    c.onclick = e => { if (e.target.classList.contains('tchk')) return; e.stopPropagation(); openTask(c.dataset.task); };
    const chk = $('.tchk', c); chk.onclick = e => { e.stopPropagation(); const t = S.tasks.find(x => x.id === c.dataset.task); if (t) setTaskStatus(t, chk.checked ? 'done' : 'todo'); };
    c.ondragstart = e => { e.dataTransfer.setData('text/task', c.dataset.task); c.classList.add('dragging'); };
    c.ondragend = () => c.classList.remove('dragging');
  });
}
async function setTaskStatus(t, status) {
  if (t.status === status) return;
  try {
    const b = writeBatch(db);
    b.update(doc(db, 'tasks', t.id), { status, doneAt: status === 'done' ? Date.now() : null, updatedAt: Date.now() });
    if (status === 'done') b.set(doc(collection(db, 'activities')), act({ type: 'task', taskTitle: t.title, leadId: t.leadId || null, leadName: t.leadName || null }));
    await b.commit();
    if (status === 'done') toast('Task done ✓');
  } catch (e) { fail(e); }
}
function filteredTasks() {
  const f = S.tf, s = f.search.trim().toLowerCase(), tk = todayKey(), wk = dateKey(Date.now() + 7 * DAY);
  return S.tasks.filter(t => {
    if (f.assignee === '__me' ? t.assignee !== me() : f.assignee === '__none' ? t.assignee : f.assignee && t.assignee !== f.assignee) return false;
    if (f.priority && (t.priority || 'medium') !== f.priority) return false;
    if (f.due) {
      if (f.due === 'none' && t.due) return false;
      if (f.due === 'overdue' && !(t.due && t.due < tk && t.status !== 'done')) return false;
      if (f.due === 'today' && t.due !== tk) return false;
      if (f.due === 'week' && !(t.due && t.due >= tk && t.due <= wk)) return false;
    }
    if (s && ![t.title, t.description, t.leadName].join(' ').toLowerCase().includes(s)) return false;
    return true;
  });
}
const prioRank = p => ({ high: 0, medium: 1, low: 2 }[p || 'medium']);
const taskSort = (a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999')) || prioRank(a.priority) - prioRank(b.priority) || (a.createdAt || 0) - (b.createdAt || 0);
const Tasks = {
  shell: () => `
    <div class="page-head"><div><h1>Tasks</h1><p class="sub" id="tasksSub"></p></div>
      <div class="row"><div class="seg" id="tView"><button data-v="board">Board</button><button data-v="list">List</button></div><button class="btn primary" id="tAdd">+ New task</button></div></div>
    <div class="filters">
      <input id="tSearch" placeholder="Search tasks…" value="${esc(S.tf.search)}">
      <select id="tAssignee"></select>
      <select id="tDue"><option value="">Any due date</option><option value="overdue">Overdue</option><option value="today">Due today</option><option value="week">Next 7 days</option><option value="none">No due date</option></select>
      <select id="tPriority"><option value="">Any priority</option>${PRIOS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
    </div>
    <form class="quick" id="quickTask"><input id="qtTitle" placeholder="Quick add: type a task and press Enter…"><select id="qtWho"></select><input type="date" id="qtDue" value="${todayKey()}"><select id="qtPrio">${PRIOS.map(([v, l]) => `<option value="${v}" ${v === 'medium' ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="btn">Add</button></form>
    <div id="tasksBody"></div>`,
  mount() {
    $$('#tView button').forEach(b => { b.classList.toggle('on', b.dataset.v === S.taskView); b.onclick = () => { S.taskView = b.dataset.v; $$('#tView button').forEach(x => x.classList.toggle('on', x === b)); Tasks.refresh(); }; });
    $('#tDue').value = S.tf.due; $('#tPriority').value = S.tf.priority;
    $('#tSearch').oninput = e => { S.tf.search = e.target.value; Tasks.refresh(); };
    $('#tAssignee').onchange = e => { S.tf.assignee = e.target.value; Tasks.refresh(); };
    $('#tDue').onchange = e => { S.tf.due = e.target.value; Tasks.refresh(); };
    $('#tPriority').onchange = e => { S.tf.priority = e.target.value; Tasks.refresh(); };
    $('#tAdd').onclick = () => openTask(null);
    $('#quickTask').onsubmit = async e => {
      e.preventDefault(); const title = $('#qtTitle').value.trim(); if (!title) return;
      try { await addDoc(collection(db, 'tasks'), { title, description: '', assignee: $('#qtWho').value || null, due: $('#qtDue').value || null, priority: $('#qtPrio').value, status: 'todo', leadId: null, leadName: null, createdBy: me(), createdAt: Date.now() }); $('#qtTitle').value = ''; toast('Task added'); } catch (ex) { fail(ex); }
    };
  },
  refresh() {
    if (!$('#tasksBody')) return;
    const aH = `<option value="">Everyone</option><option value="__me" ${S.tf.assignee === '__me' ? 'selected' : ''}>My tasks</option><option value="__none" ${S.tf.assignee === '__none' ? 'selected' : ''}>Unassigned</option>` + userList().map(u => `<option value="${esc(u.email)}" ${S.tf.assignee === u.email ? 'selected' : ''}>${esc(u.name)}</option>`).join('');
    const a = $('#tAssignee'); if (a.dataset.h !== aH) { a.innerHTML = aH; a.dataset.h = aH; }
    const qw = $('#qtWho'), qH = userOptions(qw.value || me(), { none: 'Unassigned' }); if (qw.dataset.h !== qH && document.activeElement !== qw) { const v = qw.value || me(); qw.innerHTML = qH; qw.value = v; qw.dataset.h = qH; }
    const T = filteredTasks(), tk = todayKey();
    const open = T.filter(t => t.status !== 'done');
    $('#tasksSub').textContent = `${open.length} open · ${open.filter(t => t.due && t.due < tk).length} overdue · ${open.filter(t => t.due === tk).length} due today`;
    const body = $('#tasksBody');
    if (S.taskView === 'board') {
      body.innerHTML = `<div class="board">${TASK_COLS.map(c => {
        let items = T.filter(t => (t.status || 'todo') === c.id);
        items = c.id === 'done' ? items.sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)) : items.sort(taskSort);
        const shown = c.id === 'done' ? items.slice(0, 40) : items;
        return `<div class="col tcol" data-tcol="${c.id}"><div class="col-h"><span>${c.name}</span><span class="muted">${items.length}</span></div><div class="col-body">${shown.map(taskCard).join('') || '<div class="more-note">Nothing here</div>'}${items.length > shown.length ? `<div class="more-note">+ ${items.length - shown.length} older</div>` : ''}</div></div>`;
      }).join('')}</div>`;
      $$('[data-tcol]', body).forEach(col => {
        col.ondragover = e => { e.preventDefault(); col.classList.add('drop'); };
        col.ondragleave = e => { if (!col.contains(e.relatedTarget)) col.classList.remove('drop'); };
        col.ondrop = e => { e.preventDefault(); col.classList.remove('drop'); const t = S.tasks.find(x => x.id === e.dataTransfer.getData('text/task')); if (t) setTaskStatus(t, col.dataset.tcol); };
      });
    } else {
      const wk = dateKey(Date.now() + 7 * DAY);
      const groups = [
        ['Overdue', open.filter(t => t.due && t.due < tk)], ['Today', open.filter(t => t.due === tk)],
        ['Next 7 days', open.filter(t => t.due && t.due > tk && t.due <= wk)], ['Later', open.filter(t => t.due && t.due > wk)],
        ['No due date', open.filter(t => !t.due)], ['Done recently', T.filter(t => t.status === 'done').sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 20)],
      ].filter(g => g[1].length);
      body.innerHTML = groups.length ? groups.map(([n, items]) => `<div class="tl-group"><h4>${n} · ${items.length}</h4><div class="tlist" style="max-width:760px">${(n === 'Done recently' ? items : items.sort(taskSort)).map(taskCard).join('')}</div></div>`).join('') : '<div class="card empty">No tasks. Add one above.</div>';
    }
    bindTaskCards(body);
  }
};
function openTask(id, preset = {}) {
  const t = id ? S.tasks.find(x => x.id === id) : { status: 'todo', priority: 'medium', assignee: me(), due: todayKey(), ...preset };
  if (!t) return;
  const leadLabel = l => `${l.name}${l.city ? ' — ' + l.city : ''}`;
  const linked = t.leadId ? cur(t.leadId) : null;
  openModal({
    title: id ? 'Edit task' : 'New task',
    body: `<form id="taskForm">
      <label>Title *<input name="title" required value="${esc(t.title || '')}" placeholder="e.g. Send price offer to Pizzeria Roma" autofocus></label>
      <label>Description<textarea name="description" rows="3">${esc(t.description || '')}</textarea></label>
      <div class="fgrid">
        <label>Assignee<select name="assignee">${userOptions(t.assignee)}</select></label>
        <label>Due date<input type="date" name="due" value="${esc(t.due || '')}"></label>
        <label>Priority<select name="priority">${PRIOS.map(([v, l]) => `<option value="${v}" ${v === (t.priority || 'medium') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>Status<select name="status">${TASK_COLS.map(c => `<option value="${c.id}" ${c.id === (t.status || 'todo') ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
      </div>
      <label>Linked lead (optional)<input name="lead" list="leadDl" value="${esc(linked ? leadLabel(linked) : (t.leadName || ''))}" placeholder="Start typing a place name…"></label>
      <datalist id="leadDl">${S.leads.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 1500).map(l => `<option value="${esc(leadLabel(l))}">`).join('')}</datalist>
      ${id ? `<p class="muted small" style="margin:0">Created ${fmtDT(t.createdAt)}${t.createdBy ? ' by ' + esc(userName(t.createdBy)) : ''}${linked ? ` · <a href="#" data-lead="${linked.id}">open lead</a>` : ''}</p>` : ''}
    </form>`,
    foot: `${id ? '<button class="btn danger" id="tDel" style="margin-right:auto">Delete</button>' : ''}<button class="btn" data-close>Cancel</button><button class="btn primary" id="tSave">${id ? 'Save' : 'Create task'}</button>`,
    onMount: (w, close) => {
      const save = async () => {
        const f = Object.fromEntries(new FormData($('#taskForm', w)));
        if (!f.title.trim()) return toast('Title is required', 'bad');
        const lv = f.lead.trim(); const lead = lv ? S.leads.find(l => leadLabel(l) === lv) || S.leads.find(l => l.name === lv) : null;
        const data = { title: f.title.trim(), description: f.description, assignee: f.assignee || null, due: f.due || null, priority: f.priority, status: f.status, leadId: lead ? lead.id : null, leadName: lead ? lead.name : (lv || null), updatedAt: Date.now() };
        try {
          if (id) {
            if (data.status !== t.status) { await setTaskStatus(t, data.status); }
            if (data.status === 'done' && t.status !== 'done') data.doneAt = Date.now(); else if (data.status !== 'done') data.doneAt = null; else delete data.doneAt;
            await updateDoc(doc(db, 'tasks', id), data);
          } else {
            await addDoc(collection(db, 'tasks'), { ...data, createdBy: me(), createdAt: Date.now(), doneAt: data.status === 'done' ? Date.now() : null });
          }
          close(); toast(id ? 'Task saved' : 'Task created');
        } catch (e) { fail(e); }
      };
      $('#tSave', w).onclick = save;
      $('#taskForm', w).onsubmit = e => { e.preventDefault(); save(); };
      $('#tDel', w) && ($('#tDel', w).onclick = async () => { close(); if (await confirmBox('Delete task?', `"${t.title}" will be deleted.`)) { try { await deleteDoc(doc(db, 'tasks', id)); toast('Task deleted'); } catch (e) { fail(e); } } });
    }
  });
}

/* ================= PAYMENTS ================= */
const PAY_METHODS = ['Cash', 'Revolut', 'Bank transfer', 'Card', 'Other'];
const CLIENT_STATUS = [['active', 'Active'], ['paused', 'Paused (seasonal)'], ['ended', 'Ended']];
const METHOD_COLORS = { Cash: '#16a34a', Revolut: '#2563eb', 'Bank transfer': '#9333ea', Card: '#0891b2', Other: '#94a3b8', '': '#cbd5e1' };
const keyToTime = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const daysBetween = (a, b) => Math.round((keyToTime(b) - keyToTime(a)) / DAY);
function addMonths(k, n) {
  const [y, m, d] = k.split('-').map(Number);
  const dt = new Date(y, m - 1 + n, 1);
  const last = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  dt.setDate(Math.min(d, last));
  return dateKey(dt.getTime());
}
function parseDate(v) {
  if (v instanceof Date) return isNaN(v) ? '' : dateKey(v.getTime() + 12 * 3600e3);
  const s = String(v ?? '').trim(); if (!s) return '';
  let m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
  if (m) { let y = +m[3]; if (y < 100) y += 2000; const d = new Date(y, +m[2] - 1, +m[1]); return isNaN(d) || d.getDate() !== +m[1] ? '' : dateKey(d.getTime()); }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  if (/^\d{5}(\.\d+)?$/.test(s)) return dateKey(Math.round((+s - 25569) * DAY) + 12 * 3600e3);
  return '';
}
function parseMoney(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').replace(/[^\d,.-]/g, ''); if (!s) return 0;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(',', '.');
  const n = parseFloat(s); return isFinite(n) ? n : 0;
}
const fmtKey = k => k ? fmtDue(k) + ' ' + k.slice(0, 4) : '—';
const periodText = p => p ? `${fmtDue(p.from)} – ${fmtDue(p.to)} ${p.to.slice(0, 4)}` : '—';
const isActiveClient = c => !c.status || c.status === 'active';

function clientInfo(c) {
  const pays = S.payments.filter(p => p.clientId === c.id).sort((a, b) => String(b.to || '').localeCompare(String(a.to || '')) || (b.createdAt || 0) - (a.createdAt || 0));
  const paidUntil = pays.reduce((m, p) => p.to && p.to > m ? p.to : m, '');
  const tk = todayKey(), soon = dateKey(Date.now() + 7 * DAY);
  let st;
  if (c.status === 'ended') st = { k: 'ended', label: 'Ended', color: '#6b7280', rank: 6 };
  else if (c.status === 'paused') st = { k: 'paused', label: 'Paused', color: '#64748b', rank: 5 };
  else if (!paidUntil) st = { k: 'unpaid', label: 'No payment yet', color: '#dc2626', rank: 1 };
  else if (paidUntil < tk) st = { k: 'overdue', label: `Overdue ${daysBetween(paidUntil, tk)}d`, color: '#dc2626', rank: 0 };
  else if (paidUntil <= soon) st = { k: 'soon', label: paidUntil === tk ? 'Due today' : `Due in ${daysBetween(tk, paidUntil)}d`, color: '#d97706', rank: 2 };
  else st = { k: 'paid', label: 'Paid', color: '#16a34a', rank: 3 };
  return { pays, paidUntil, total: sum(pays, 'amount'), last: pays[0], st };
}
const statusPillC = st => `<span class="pill" style="background:${st.color}18;color:${st.color}"><i style="background:${st.color}"></i>${esc(st.label)}</span>`;
const methodChip = m => m ? `<span class="pill" style="background:${(METHOD_COLORS[m] || '#94a3b8')}18;color:${METHOD_COLORS[m] || '#64748b'}">${esc(m)}</span>` : '<span class="muted">—</span>';
function clientFromLead(b, lead, extra = {}) {
  const nm = String(lead.name || '').trim().toLowerCase();
  if (!nm || S.clients.some(c => c.leadId === lead.id || String(c.name || '').trim().toLowerCase() === nm)) return false;
  b.set(doc(collection(db, 'clients')), { name: lead.name, monthly: num(extra.monthly ?? lead.monthly), method: '', status: 'active', installDate: todayKey(), notes: '', phone: lead.phone || '', city: lead.city || '', leadId: lead.id || null, createdAt: Date.now(), createdBy: me() });
  return true;
}
function payBadgeCount() { return S.clients.filter(c => isActiveClient(c) && ['overdue', 'unpaid'].includes(clientInfo(c).st.k)).length; }

const Payments = {
  shell: () => `
    <div class="page-head"><div><h1>Payments</h1><p class="sub" id="paySub"></p></div>
      <div class="row"><button class="btn" id="pImport">Import clients</button><button class="btn" id="pExport">Export CSV</button><button class="btn" id="pAdd">+ Client</button><button class="btn primary" id="pRecord">+ Record payment</button></div></div>
    <div class="kpis" id="payKpis"></div>
    <div class="filters">
      <input id="pSearch" placeholder="Search client, notes…" value="${esc(S.pf.search)}">
      <select id="pStatus"><option value="">All statuses</option><option value="attention">Needs attention</option><option value="overdue">Overdue</option><option value="unpaid">No payment yet</option><option value="soon">Due in 7 days</option><option value="paid">Paid</option><option value="paused">Paused</option><option value="ended">Ended</option></select>
      <select id="pMethod"></select>
    </div>
    <div id="payTable"></div>
    <div class="grid2" style="margin-top:14px">
      <div class="card"><h3>Collected per month</h3><div class="chart"><canvas id="chPay"></canvas></div></div>
      <div class="card"><h3>Recent payments</h3><div id="payRecent"></div></div>
    </div>`,
  mount() {
    $('#pStatus').value = S.pf.status;
    $('#pSearch').oninput = e => { S.pf.search = e.target.value; Payments.refresh(); };
    $('#pStatus').onchange = e => { S.pf.status = e.target.value; Payments.refresh(); };
    $('#pMethod').onchange = e => { S.pf.method = e.target.value; Payments.refresh(); };
    $('#pImport').onclick = importClients;
    $('#pExport').onclick = exportClients;
    $('#pAdd').onclick = () => openClient(null);
    $('#pRecord').onclick = () => recordPayment(null);
  },
  refresh() {
    if (!$('#payTable')) return;
    const rows = S.clients.map(c => ({ c, ...clientInfo(c) }));
    const active = rows.filter(r => isActiveClient(r.c));
    const tk = todayKey(), ym = tk.slice(0, 7);
    const lm = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return dateKey(d.getTime()).slice(0, 7); })();
    const pDate = p => p.date || p.from || '';
    const thisMonth = S.payments.filter(p => pDate(p).startsWith(ym));
    const lastMonth = S.payments.filter(p => pDate(p).startsWith(lm));
    const late = active.filter(r => ['overdue', 'unpaid'].includes(r.st.k));
    const soon = active.filter(r => r.st.k === 'soon');
    const byMethod = m => active.filter(r => (r.c.method || '') === m).length;
    const tile = (l, v, s = '', color = '') => `<div class="kpi"><div class="kpi-l">${l}</div><div class="kpi-v" ${color ? `style="color:${color}"` : ''}>${v}</div><div class="kpi-s">${s}</div></div>`;
    $('#payKpis').innerHTML = [
      tile('Expected per month', money(active.reduce((s, r) => s + (Number(r.c.monthly) || 0), 0)), `${active.length} active clients`),
      tile('Collected this month', money(sum(thisMonth, 'amount')), `last month ${money(sum(lastMonth, 'amount'))}`),
      tile('Overdue / unpaid', late.length, late.length ? `${money(late.reduce((s, r) => s + (Number(r.c.monthly) || 0), 0))} per month at risk` : 'Everyone is paid up 🎉', late.length ? 'var(--bad)' : ''),
      tile('Due in 7 days', soon.length, soon.length ? money(soon.reduce((s, r) => s + (Number(r.c.monthly) || 0), 0)) : 'Nothing due', soon.length ? 'var(--warn)' : ''),
      tile('Total collected', money(sum(S.payments, 'amount')), `${S.payments.length} payments recorded`),
      tile('Payment methods', `${byMethod('Cash')} / ${byMethod('Revolut')}`, 'Cash / Revolut (active)'),
    ].join('');
    const paused = rows.filter(r => r.c.status === 'paused').length;
    $('#paySub').textContent = `${rows.length} clients · ${active.length} active${paused ? ` · ${paused} paused` : ''}`;
    const mSel = $('#pMethod'), mH = opts(uniq([...PAY_METHODS, ...S.clients.map(c => c.method)]), S.pf.method, 'All methods');
    if (mSel.dataset.h !== mH) { mSel.innerHTML = mH; mSel.dataset.h = mH; }

    const f = S.pf, q = f.search.trim().toLowerCase();
    const list = rows.filter(r => {
      if (f.status === 'attention' ? !['overdue', 'unpaid', 'soon'].includes(r.st.k) : f.status && r.st.k !== f.status) return false;
      if (f.method && (r.c.method || '') !== f.method) return false;
      if (q && ![r.c.name, r.c.notes, r.c.city, r.c.phone].join(' ').toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => a.st.rank - b.st.rank || String(a.paidUntil || '').localeCompare(String(b.paidUntil || '')) || String(a.c.name).localeCompare(String(b.c.name)));
    $('#payTable').innerHTML = `<div class="table-wrap"><table class="t rtable pay-t"><thead><tr><th>Client</th><th class="num">Per month</th><th>Method</th><th>Current period</th><th>Status</th><th>Installed</th><th class="num">Total paid</th><th></th></tr></thead><tbody>
      ${list.map(r => `<tr data-client="${r.c.id}">
        <td class="p-name"><b>${esc(r.c.name)}</b>${r.c.notes ? `<div class="muted small" style="max-width:280px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(r.c.notes)}">${esc(r.c.notes)}</div>` : ''}</td>
        <td class="num p-mon"><b>${r.c.monthly ? money(r.c.monthly) : '<span class="muted">—</span>'}</b></td>
        <td class="p-method">${methodChip(r.c.method)}</td>
        <td class="p-period" style="white-space:nowrap">${periodText(r.last)}</td>
        <td class="p-status">${statusPillC(r.st)}</td>
        <td style="white-space:nowrap" class="muted m-hide">${r.c.installDate ? fmtKey(r.c.installDate) : '—'}</td>
        <td class="num m-hide">${money(r.total)}</td>
        <td class="p-act" style="text-align:right"><button class="btn sm" data-pay="${r.c.id}">+ Payment</button></td></tr>`).join('')}
      </tbody></table>${list.length ? '' : `<div class="empty">${S.clients.length ? 'No clients match these filters.' : 'No clients yet. Import your payments tracker or add a client.'}</div>`}</div>`;
    $$('#payTable tbody tr').forEach(tr => tr.onclick = e => { const b = e.target.closest('[data-pay]'); if (b) { e.stopPropagation(); recordPayment(b.dataset.pay); return; } openClient(tr.dataset.client); });

    // chart: last 12 months by method
    const months = [];
    for (let i = 11; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push({ k: dateKey(d.getTime()).slice(0, 7), label: d.toLocaleDateString('en-GB', { month: 'short' }) }); }
    const methods = uniq(S.payments.map(p => p.method || 'Other'));
    chart('chPay', {
      type: 'bar',
      data: { labels: months.map(m => m.label), datasets: (methods.length ? methods : ['Cash']).map(m => ({ label: m, backgroundColor: METHOD_COLORS[m] || '#94a3b8', borderRadius: 4, maxBarThickness: 28, data: months.map(mo => sum(S.payments.filter(p => (p.method || 'Other') === m && pDate(p).startsWith(mo.k)), 'amount')) })) },
      options: { plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${money(c.raw)}` } } }, scales: { x: { stacked: true, grid: { display: false }, border: { display: false } }, y: { stacked: true, beginAtZero: true, ...gridOpts, ticks: { callback: v => v + ' ' + CURRENCY } } } }
    });
    const recent = [...S.payments].sort((a, b) => String(pDate(b)).localeCompare(String(pDate(a))) || (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 8);
    $('#payRecent').innerHTML = recent.length ? recent.map(p => `<div class="list-item"><div class="grow"><div><b class="clickable" data-client-open="${esc(p.clientId)}">${esc(p.clientName)}</b> · ${money(p.amount)} ${methodChip(p.method)}</div><div class="muted small">${pDate(p) ? fmtKey(pDate(p)) : ''} · covers ${periodText(p)}${p.by ? ' · by ' + esc(userName(p.by)) : ''}</div></div></div>`).join('') : '<div class="empty">No payments recorded yet.</div>';
    $$('#payRecent [data-client-open]').forEach(x => x.onclick = () => openClient(x.dataset.clientOpen));
  }
};

function openClient(id) {
  const c = id ? S.clients.find(x => x.id === id) : { status: 'active', method: 'Cash', installDate: todayKey() };
  if (!c) return;
  const info = id ? clientInfo(c) : null;
  openModal({
    title: id ? c.name : 'New client', wide: true,
    body: `${id ? `<div class="row" style="margin-bottom:12px">${statusPillC(info.st)}<span class="muted">Paid until <b style="color:var(--ink)">${info.paidUntil ? fmtKey(info.paidUntil) : '—'}</b> · total paid <b style="color:var(--ink)">${money(info.total)}</b></span>${c.leadId && cur(c.leadId) ? `<a href="#" data-lead="${esc(c.leadId)}" class="small">open lead</a>` : ''}</div>` : ''}
      <form id="clientForm" class="fgrid">
        <label class="full">Client name *<input name="name" required value="${esc(c.name || '')}" placeholder="e.g. Havana"></label>
        <label>Payment per month (${CURRENCY})<input type="number" name="monthly" min="0" step="any" value="${esc(c.monthly ?? '')}"></label>
        <label>Payment method<select name="method">${opts(uniq([...PAY_METHODS, c.method]), c.method, '—')}</select></label>
        <label>Status<select name="status">${CLIENT_STATUS.map(([v, l]) => `<option value="${v}" ${v === (c.status || 'active') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>Install date<input type="date" name="installDate" value="${esc(c.installDate || '')}"></label>
        <label>Phone<input name="phone" value="${esc(c.phone || '')}"></label>
        <label>City<input name="city" value="${esc(c.city || '')}"></label>
        <label class="full">Notes<textarea name="notes" rows="2">${esc(c.notes || '')}</textarea></label>
      </form>
      ${id ? `<div class="row between" style="margin-top:6px"><div class="section-t" style="margin:10px 0">Payment history</div><button class="btn sm primary" id="cPay">+ Record payment</button></div>
      <div id="cHist">${info.pays.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Received</th><th>Period</th><th class="num">Amount</th><th>Method</th><th>Note</th><th></th></tr></thead><tbody>${info.pays.map(p => `<tr style="cursor:default"><td style="white-space:nowrap">${fmtKey(p.date || p.from)}</td><td style="white-space:nowrap">${periodText(p)}</td><td class="num">${money(p.amount)}</td><td>${methodChip(p.method)}</td><td class="muted small">${esc(p.note || '')}</td><td style="text-align:right"><button class="btn sm danger" data-delpay="${p.id}">×</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="muted small">No payments yet.</div>'}</div>` : ''}`,
    foot: `${id ? '<button class="btn danger" id="cDel" style="margin-right:auto">Delete client</button>' : ''}<button class="btn" data-close>Cancel</button><button class="btn primary" id="cSave">${id ? 'Save' : 'Create client'}</button>`,
    onMount: (w, close) => {
      const save = async () => {
        const f = Object.fromEntries(new FormData($('#clientForm', w)));
        if (!f.name.trim()) return toast('Name is required', 'bad');
        const data = { name: f.name.trim(), monthly: parseMoney(f.monthly), method: f.method, status: f.status, installDate: f.installDate || '', phone: f.phone.trim(), city: f.city.trim(), notes: f.notes, updatedAt: Date.now() };
        try {
          if (id) {
            const b = writeBatch(db);
            b.update(doc(db, 'clients', id), data);
            if (data.name !== c.name) info.pays.forEach(p => b.update(doc(db, 'payments', p.id), { clientName: data.name }));
            await b.commit();
          } else await addDoc(collection(db, 'clients'), { ...data, createdAt: Date.now(), createdBy: me() });
          close(); toast(id ? 'Client saved' : 'Client created');
        } catch (e) { fail(e); }
      };
      $('#cSave', w).onclick = save;
      $('#clientForm', w).onsubmit = e => { e.preventDefault(); save(); };
      if (id) {
        $('#cPay', w).onclick = () => { close(); recordPayment(id); };
        $$('[data-delpay]', w).forEach(b => b.onclick = async () => {
          const p = S.payments.find(x => x.id === b.dataset.delpay);
          close();
          if (p && await confirmBox('Delete payment?', `${money(p.amount)} for ${periodText(p)} will be removed.`)) { try { await deleteDoc(doc(db, 'payments', p.id)); toast('Payment deleted'); } catch (e) { fail(e); } }
          openClient(id);
        });
        $('#cDel', w).onclick = async () => {
          close();
          if (!await confirmBox('Delete client?', `"${c.name}" and all ${info.pays.length} of its payments will be deleted.`)) return;
          try { const b = writeBatch(db); info.pays.forEach(p => b.delete(doc(db, 'payments', p.id))); b.delete(doc(db, 'clients', id)); await b.commit(); toast('Client deleted'); } catch (e) { fail(e); }
        };
      }
    }
  });
}

function recordPayment(clientId) {
  const clients = [...S.clients].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  if (!clients.length) return toast('Add or import a client first', 'bad');
  openModal({
    title: 'Record payment',
    body: `<form id="payForm">
      <label>Client<select name="client" id="pfClient">${clients.map(c => `<option value="${c.id}" ${c.id === clientId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <div class="fgrid">
        <label>Amount (${CURRENCY})<input type="number" name="amount" id="pfAmount" min="0" step="any" required></label>
        <label>Months paid<select name="months" id="pfMonths">${[1, 2, 3, 4, 5, 6, 12].map(n => `<option value="${n}">${n} month${n > 1 ? 's' : ''}</option>`).join('')}</select></label>
        <label>Period from<input type="date" name="from" id="pfFrom" required></label>
        <label>Period to<input type="date" name="to" id="pfTo" required></label>
        <label>Date received<input type="date" name="date" value="${todayKey()}" required></label>
        <label>Method<select name="method" id="pfMethod">${opts(PAY_METHODS, 'Cash')}</select></label>
      </div>
      <label>Note (optional)<input name="note" placeholder="e.g. paid for 2 months in advance"></label>
      <p class="muted small" id="pfHint" style="margin:0"></p>
    </form>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="pfSave">Save payment</button>`,
    onMount: (w, close) => {
      const setClient = () => {
        const c = S.clients.find(x => x.id === $('#pfClient', w).value); if (!c) return;
        const info = clientInfo(c);
        const from = info.paidUntil || todayKey();
        $('#pfFrom', w).value = from;
        $('#pfMonths', w).value = '1';
        $('#pfAmount', w).value = c.monthly || '';
        if (c.method && PAY_METHODS.includes(c.method)) $('#pfMethod', w).value = c.method;
        $('#pfTo', w).value = addMonths(from, 1);
        $('#pfHint', w).textContent = info.paidUntil ? `Continues from the last period, which ended ${fmtKey(info.paidUntil)}.` : 'First payment for this client.';
      };
      const recalc = () => {
        const c = S.clients.find(x => x.id === $('#pfClient', w).value), n = +$('#pfMonths', w).value, from = $('#pfFrom', w).value;
        if (from) $('#pfTo', w).value = addMonths(from, n);
        if (c?.monthly) $('#pfAmount', w).value = Math.round(c.monthly * n * 100) / 100;
      };
      $('#pfClient', w).onchange = setClient;
      $('#pfMonths', w).onchange = recalc;
      $('#pfFrom', w).onchange = () => { const from = $('#pfFrom', w).value; if (from) $('#pfTo', w).value = addMonths(from, +$('#pfMonths', w).value); };
      setClient();
      const save = async () => {
        const f = Object.fromEntries(new FormData($('#payForm', w)));
        const c = S.clients.find(x => x.id === f.client);
        const amount = parseMoney(f.amount);
        if (!c || !amount || !f.from || !f.to) return toast('Fill in amount and period', 'bad');
        if (f.to <= f.from) return toast('"Period to" must be after "Period from"', 'bad');
        try {
          const b = writeBatch(db), ref = doc(collection(db, 'payments'));
          b.set(ref, { clientId: c.id, clientName: c.name, amount, from: f.from, to: f.to, date: f.date || todayKey(), method: f.method, note: f.note.trim(), by: me(), createdAt: Date.now() });
          const upd = { updatedAt: Date.now() };
          if (!c.method) upd.method = f.method;
          if (c.status === 'paused' && f.to >= todayKey()) upd.status = 'active';
          b.update(doc(db, 'clients', c.id), upd);
          b.set(doc(collection(db, 'activities')), act({ type: 'payment', clientId: c.id, clientName: c.name, amount, note: f.note.trim() }));
          await b.commit();
          close(); toast(`${money(amount)} from ${c.name} saved ✓`);
        } catch (e) { fail(e); }
      };
      $('#pfSave', w).onclick = save;
      $('#payForm', w).onsubmit = e => { e.preventDefault(); save(); };
    }
  });
}

const CLIENT_FIELDS = [
  { k: 'name', label: 'Client name *', re: /client|name|клиент|име|заведение|обект/i },
  { k: 'monthly', label: 'Payment per month', re: /per month|monthly|month|amount|price|сума|месеч|такса|цена/i },
  { k: 'from', label: 'Paid from', re: /from|^от|период от/i },
  { k: 'to', label: 'Paid until', re: /\/to\/|\bto\b|until|^до|период до/i },
  { k: 'method', label: 'Payment method', re: /method|метод|начин/i },
  { k: 'notes', label: 'Notes', re: /note|бележ|коментар/i },
  { k: 'installDate', label: 'Install date', re: /install|инстал|монтаж/i },
  { k: 'phone', label: 'Phone', re: /phone|tel|телефон/i },
];
function importClients() {
  let wb = null, headers = [], rows = [];
  openModal({
    title: 'Import clients & payments', wide: true,
    body: `<p class="muted" style="margin-top:0">Upload your payments tracker (.csv or .xlsx). Each row becomes a client, and its "from / to" dates become its current paid period. Dates like 13.11.2026 are understood.</p>
      <label>File<input type="file" id="ciFile" accept=".csv,.xlsx,.xls"></label>
      <div id="ciStep2" class="hidden">
        <div class="section-t" style="margin-top:6px">Match your columns</div>
        <div class="map-grid" id="ciMap"></div>
        <label class="check"><input type="checkbox" id="ciSkip" checked> Skip clients that already exist (same name)</label>
        <label class="check"><input type="checkbox" id="ciPause" checked> Mark seasonal clients whose period has ended as Paused (notes contain "seasonal" / "сезон")</label>
        <div class="section-t">Preview</div>
        <div id="ciPreview" class="table-wrap preview"></div>
        <p id="ciSummary" class="muted"></p>
      </div>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="ciGo" disabled>Import</button>`,
    onMount: (w, close) => {
      const mapping = () => Object.fromEntries($$('#ciMap select', w).map(s => [s.dataset.k, +s.value]));
      const build = () => {
        const m = mapping(), g = (r, k) => m[k] >= 0 ? r[m[k]] : '';
        const existing = new Set(S.clients.map(c => String(c.name || '').trim().toLowerCase()));
        const seen = new Set(); let skipped = 0;
        const list = [];
        rows.forEach(r => {
          const name = String(g(r, 'name') ?? '').trim(); if (!name) return;
          const key = name.toLowerCase();
          if ((($('#ciSkip', w).checked && existing.has(key)) || seen.has(key))) { skipped++; return; }
          seen.add(key);
          const from = parseDate(g(r, 'from')), to = parseDate(g(r, 'to'));
          const notes = String(g(r, 'notes') ?? '').trim();
          let method = String(g(r, 'method') ?? '').trim();
          const mm = PAY_METHODS.find(x => x.toLowerCase() === method.toLowerCase()); if (mm) method = mm;
          const seasonal = /seasonal|сезон/i.test(notes);
          const status = $('#ciPause', w).checked && seasonal && to && to < todayKey() ? 'paused' : 'active';
          list.push({ name, monthly: parseMoney(g(r, 'monthly')), method, notes, installDate: parseDate(g(r, 'installDate')), phone: String(g(r, 'phone') ?? '').trim(), from, to: to > from ? to : '', status });
        });
        return { list, skipped };
      };
      const preview = () => {
        const { list, skipped } = build();
        $('#ciPreview', w).innerHTML = list.length ? `<table class="t"><thead><tr><th>Client</th><th class="num">Per month</th><th>Method</th><th>Paid period</th><th>Installed</th><th>Status</th></tr></thead><tbody>${list.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${x.monthly ? money(x.monthly) : '—'}</td><td>${esc(x.method || '—')}</td><td>${x.from && x.to ? `${fmtKey(x.from)} – ${fmtKey(x.to)}` : '<span class="muted">no payment</span>'}</td><td>${x.installDate ? fmtKey(x.installDate) : '—'}</td><td>${x.status === 'paused' ? 'Paused' : 'Active'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nothing to import. Check that "Client name" is matched.</div>';
        const withPay = list.filter(x => x.from && x.to).length;
        $('#ciSummary', w).innerHTML = `<b>${list.length}</b> clients and <b>${withPay}</b> payments will be imported${skipped ? ` · ${skipped} skipped (already exist)` : ''}.`;
        $('#ciGo', w).disabled = !list.length;
        $('#ciGo', w).textContent = list.length ? `Import ${list.length} clients` : 'Import';
      };
      $('#ciFile', w).onchange = async e => {
        const file = e.target.files[0]; if (!file) return;
        try { wb = await readBook(file); }
        catch (ex) { toast('Could not read this file', 'bad'); return; }
        const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true });
        const start = aoa.findIndex(r => r.some(c => String(c).trim()));
        headers = start < 0 ? [] : aoa[start].map((h, i) => String(h).trim());
        rows = start < 0 ? [] : aoa.slice(start + 1);
        const used = new Set();
        $('#ciMap', w).innerHTML = CLIENT_FIELDS.map(f => {
          const guess = headers.findIndex((h, i) => h && !used.has(i) && f.re.test(h));
          if (guess >= 0) used.add(guess);
          return `<label>${f.label}<select data-k="${f.k}"><option value="-1">— not in file —</option>${headers.map((h, i) => h ? `<option value="${i}" ${i === guess ? 'selected' : ''}>${esc(h)}</option>` : '').join('')}</select></label>`;
        }).join('');
        $$('#ciMap select, #ciSkip, #ciPause', w).forEach(s => s.onchange = preview);
        $('#ciStep2', w).classList.remove('hidden');
        preview();
      };
      $('#ciGo', w).onclick = async () => {
        const { list } = build(), btn = $('#ciGo', w); btn.disabled = true; btn.textContent = 'Importing…';
        try {
          for (let i = 0; i < list.length; i += 200) {
            const b = writeBatch(db);
            list.slice(i, i + 200).forEach((x, j) => {
              const ref = doc(collection(db, 'clients'));
              const { from, to, ...c } = x;
              b.set(ref, { ...c, createdAt: Date.now() + i + j, createdBy: me() });
              if (from && to) b.set(doc(collection(db, 'payments')), { clientId: ref.id, clientName: x.name, amount: x.monthly, from, to, date: from, method: x.method, note: 'Imported', by: me(), createdAt: Date.now() });
            });
            await b.commit();
          }
          close(); toast(`Imported ${list.length} clients`);
        } catch (e) { fail(e); btn.disabled = false; btn.textContent = 'Retry import'; }
      };
    }
  });
}
function exportClients() {
  const rows = S.clients.map(c => ({ c, ...clientInfo(c) })).sort((a, b) => a.st.rank - b.st.rank);
  download(`clients-payments-${todayKey()}.csv`, toCSV([
    ['Client', 'Payment per month', 'Method', 'Current period from', 'Current period to', 'Status', 'Total paid', 'Install date', 'Phone', 'City', 'Notes'],
    ...rows.map(r => [r.c.name, r.c.monthly, r.c.method, r.last?.from || '', r.last?.to || '', r.st.label, r.total, r.c.installDate, r.c.phone, r.c.city, r.c.notes])
  ]));
}

/* ================= SETTINGS ================= */
const Settings = {
  shell: () => `
    <div class="page-head"><div><h1>Settings</h1><p class="sub">Your profile, team and data.</p></div></div>
    <div class="set-grid">
      <div class="card"><h3>Your profile</h3>
        <form id="profForm"><label>Display name<input name="name" value="${esc(userName(me()))}"></label><label>Email<input value="${esc(me())}" disabled></label>
        <div class="row"><button class="btn primary">Save name</button><button type="button" class="btn" id="pwReset">Send password reset email</button></div></form></div>
      <div class="card"><div class="row between"><h3 style="margin:0">Team</h3><button class="btn sm" id="addMember">+ Add member</button></div><div id="teamList" style="margin-top:8px"></div><p class="muted small" style="margin-bottom:0" id="teamHint"></p></div>
      <div class="card"><div class="row between"><h3 style="margin:0">Call script</h3><button class="btn sm" id="sEditScript">Edit</button></div><div class="script" id="sScript" style="margin-top:10px;max-height:220px"></div></div>
      <div class="card"><h3>Reset call statistics</h3><p class="muted" style="margin-top:0">Delete logged calls for a member and a day or period, e.g. after test calls. They are removed from all analytics.</p><button class="btn" id="sReset">Reset calls…</button></div>
      <div class="card"><h3>Data</h3><p class="muted" style="margin-top:0">Download a backup any time.</p>
        <div class="row"><button class="btn" id="expLeads">Export all leads (CSV)</button><button class="btn" id="expTasks">Export tasks (CSV)</button><button class="btn" id="expCalls">Export call log (CSV)</button><button class="btn" id="expPays">Export payments (CSV)</button></div>
        <div class="row" style="margin-top:16px"><button class="btn danger" id="sLogout">Sign out</button></div></div>
    </div>`,
  mount() {
    $('#profForm').onsubmit = async e => {
      e.preventDefault(); const name = e.target.name.value.trim(); if (!name) return;
      try { await updateProfile(auth.currentUser, { displayName: name }); await setDoc(doc(db, 'users', S.user.uid), { name }, { merge: true }); toast('Name saved'); } catch (ex) { fail(ex); }
    };
    $('#pwReset').onclick = async () => { try { await sendPasswordResetEmail(auth, me()); toast('Reset email sent to ' + me()); } catch (e) { fail(e); } };
    $('#sEditScript').onclick = editScript;
    $('#addMember').onclick = addMember;
    $('#sReset').onclick = () => openResetCalls();
    $('#expLeads').onclick = () => exportLeads(S.leads);
    $('#expTasks').onclick = () => download(`tasks-${todayKey()}.csv`, toCSV([['Title', 'Description', 'Assignee', 'Due', 'Priority', 'Status', 'Lead', 'Created'], ...S.tasks.map(t => [t.title, t.description, userName(t.assignee), t.due, t.priority, t.status, t.leadName, t.createdAt ? new Date(t.createdAt).toISOString().slice(0, 10) : ''])]));
    $('#expCalls').onclick = () => download(`calls-${todayKey()}.csv`, toCSV([['Date', 'By', 'Lead', 'Outcome', 'Note'], ...S.acts.filter(a => a.type === 'call').map(a => [new Date(a.at).toISOString().slice(0, 16).replace('T', ' '), userName(a.by), a.leadName, OUTCOMES[a.outcome]?.label, a.note])]));
    $('#expPays').onclick = () => download(`payments-${todayKey()}.csv`, toCSV([['Client', 'Amount', 'Period from', 'Period to', 'Date received', 'Method', 'Note', 'Recorded by'], ...S.payments.map(p => [p.clientName, p.amount, p.from, p.to, p.date, p.method, p.note, userName(p.by)])]));
    $('#sLogout').onclick = doLogout;
  },
  refresh() {
    if (!$('#teamList')) return;
    $('#sScript').textContent = S.settings.script || DEFAULT_SCRIPT;
    renderTeam();
  }
};

/* ================= TEAM ================= */
function renderTeam() {
  const el = $('#teamList'); if (!el) return;
  const owner = isOwnerMe();
  $('#addMember').classList.toggle('hidden', !owner);
  const all = allUsers();
  const rows = [...S.members].sort((a, b) => (a.role === 'owner' ? 0 : 1) - (b.role === 'owner' ? 0 : 1) || a.id.localeCompare(b.id));
  el.innerHTML = rows.map(m => {
    const u = all.find(x => x.email === m.id) || {};
    const isMe = m.id === lc(me());
    return `<div class="list-item">${avatar(m.id)}<div class="grow"><b>${esc(u.name || m.name || m.id.split('@')[0])}</b>${isMe ? ' <span class="muted small">(you)</span>' : ''}
      <span class="pill" style="margin-left:4px;background:${m.role === 'owner' ? 'var(--acc-soft);color:var(--acc-d)' : '#eef0f3;color:var(--ink2)'}">${m.role === 'owner' ? 'Owner' : 'Member'}</span>
      <div class="muted small">${esc(m.id)}${u.lastSeen ? ' · last seen ' + rel(u.lastSeen) : ' · hasn\'t logged in yet'}</div></div>
      ${owner && !isMe ? `<div class="row team-actions" style="flex-wrap:nowrap"><button class="btn sm" data-role="${esc(m.id)}">${m.role === 'owner' ? 'Make member' : 'Make owner'}</button><button class="btn sm danger" data-remove="${esc(m.id)}">Remove</button></div>` : ''}</div>`;
  }).join('') || '<div class="muted small">Loading team…</div>';
  $('#teamHint').innerHTML = owner
    ? 'Owners can add and remove members. A new member also needs a login: create it in Firebase console → Authentication → Users with the same email.'
    : 'Only owners can add or remove team members.';
  $$('[data-remove]', el).forEach(b => b.onclick = () => removeMember(b.dataset.remove));
  $$('[data-role]', el).forEach(b => b.onclick = async () => {
    const m = S.members.find(x => x.id === b.dataset.role); if (!m) return;
    try { await updateDoc(doc(db, 'members', m.id), { role: m.role === 'owner' ? 'member' : 'owner' }); toast('Role updated'); } catch (e) { fail(e); }
  });
}
function addMember() {
  openModal({
    title: 'Add team member',
    body: `<label>Email<input type="email" id="amEmail" placeholder="name@company.com"></label>
      <label>Name (optional)<input id="amName" placeholder="e.g. Maria"></label>
      <label>Role<select id="amRole"><option value="member">Member: full access to leads, tasks and payments</option><option value="owner">Owner: also manages the team</option></select></label>
      <p class="muted small" style="margin:0">Then create their login in Firebase console → Authentication → Users → Add user, with this same email.</p>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="amOk">Add member</button>`,
    onMount: (w, close) => $('#amOk', w).onclick = async () => {
      const email = lc($('#amEmail', w).value);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Enter a valid email', 'bad');
      if (S.members.some(m => m.id === email)) return toast('Already on the team', 'bad');
      try {
        await setDoc(doc(db, 'members', email), { email, role: $('#amRole', w).value, name: $('#amName', w).value.trim() || email.split('@')[0], addedBy: lc(me()), addedAt: Date.now() });
        close(); toast('Member added');
      } catch (e) { fail(e); }
    }
  });
}
function removeMember(email) {
  const m = S.members.find(x => x.id === email); if (!m) return;
  if (email === lc(me())) return toast("You can't remove yourself", 'bad');
  if (m.role === 'owner' && S.members.filter(x => x.role === 'owner').length <= 1) return toast('The team needs at least one owner', 'bad');
  const leads = S.leads.filter(l => lc(l.owner) === email && isOpen(l));
  const tasks = S.tasks.filter(t => lc(t.assignee) === email && t.status !== 'done');
  const others = userList().filter(u => u.email !== email);
  const sameName = others.find(u => lc(u.name) === lc(userName(email)));
  openModal({
    title: `Remove ${userName(email)} (${email})?`,
    body: `<p style="margin-top:0">${esc(email)} will lose access to the CRM <b>immediately</b>.</p>
      <label>Give their ${leads.length} open lead${leads.length === 1 ? '' : 's'} and ${tasks.length} open task${tasks.length === 1 ? '' : 's'} to<select id="rmTo"><option value="">Nobody (unassigned)</option>${others.map(u => `<option value="${esc(u.email)}" ${u.email === (sameName ? sameName.email : lc(me())) ? 'selected' : ''}>${esc(u.name)} (${esc(u.email)})</option>`).join('')}</select></label>
      <label class="check" style="align-items:flex-start"><input type="checkbox" id="rmMerge" ${sameName ? 'checked' : ''} style="margin-top:2px"> <span>Same person with a new email: move <b>all</b> their history (calls, wins, notes, payments) to the person above, so it counts as theirs</span></label>
      <p class="muted small" id="rmNote" style="margin:0">Without merging, their past calls, notes and payments stay in the history under their old name.</p>
      <p class="muted small" style="margin:8px 0 0">To delete the old login completely, also remove it in Firebase console → Authentication → Users.</p>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="rmOk" style="background:var(--bad);border-color:var(--bad)">Remove member</button>`,
    onMount: (w, close) => {
      const sync = () => { const mg = $('#rmMerge', w).checked && $('#rmTo', w).value; $('#rmOk', w).textContent = mg ? 'Merge & remove' : 'Remove member'; };
      $('#rmMerge', w).onchange = sync; $('#rmTo', w).onchange = sync; sync();
      $('#rmOk', w).onclick = async () => {
        const to = $('#rmTo', w).value || null, merge = $('#rmMerge', w).checked && !!to;
        const btn = $('#rmOk', w); btn.disabled = true; btn.textContent = 'Working…';
        try {
          const ops = [];
          const fix = (col, items, fields) => items.forEach(x => {
            const upd = {}; fields.forEach(f => { if (lc(x[f]) === email) upd[f] = to; });
            if (Object.keys(upd).length) ops.push(b => b.update(doc(db, col, x.id), upd));
          });
          if (merge) {
            fix('leads', S.leads, ['owner', 'wonBy', 'createdBy', 'lastCalledBy', 'callingBy']);
            fix('tasks', S.tasks, ['assignee', 'createdBy']);
            fix('activities', S.acts, ['by']);
            fix('payments', S.payments, ['by']);
            fix('clients', S.clients, ['createdBy']);
          } else {
            leads.forEach(l => ops.push(b => b.update(doc(db, 'leads', l.id), { owner: to, updatedAt: Date.now() })));
            tasks.forEach(t => ops.push(b => b.update(doc(db, 'tasks', t.id), { assignee: to, updatedAt: Date.now() })));
          }
          for (let i = 0; i < ops.length; i += 400) { const b = writeBatch(db); ops.slice(i, i + 400).forEach(f => f(b)); await b.commit(); }
          const b = writeBatch(db);
          S.users.filter(u => lc(u.email) === email).forEach(u => merge ? b.delete(doc(db, 'users', u.id)) : b.update(doc(db, 'users', u.id), { removed: true }));
          b.delete(doc(db, 'members', email));
          await b.commit();
          close(); toast(merge ? `Merged ${email} into ${to} (${ops.length} records moved)` : `${userName(email)} removed from the team`);
        } catch (e) { btn.disabled = false; sync(); fail(e); }
      };
    }
  });
}

/* ================= RESET CALLS ================= */
function openResetCalls() {
  const canAll = isOwnerMe() || !S.members.length;
  const people = canAll ? userList() : userList().filter(u => u.email === lc(me()));
  const callers = canAll ? uniq([...people.map(u => u.email), ...S.acts.filter(a => a.type === 'call').map(a => lc(a.by))]) : [lc(me())];
  openModal({
    title: 'Reset calls',
    body: `<label>Member<select id="rcWho">${canAll ? '<option value="">Everyone</option>' : ''}${callers.map(e => `<option value="${esc(e)}" ${!canAll && e === lc(me()) ? 'selected' : ''}>${esc(userName(e))}${e === lc(me()) ? ' (me)' : ''}</option>`).join('')}</select></label>
      ${canAll ? '' : '<p class="muted small" style="margin:-4px 0 10px">Only owners can reset other members\' calls.</p>'}
      <label>Period<select id="rcPeriod"><option value="today">Today</option><option value="yesterday">Yesterday</option><option value="day">Pick a day…</option><option value="range">Date range…</option><option value="all">All time</option></select></label>
      <div class="fgrid hidden" id="rcDates"><label id="rcFromL">Day<input type="date" id="rcFrom" value="${todayKey()}"></label><label id="rcToL" class="hidden">To<input type="date" id="rcTo" value="${todayKey()}"></label></div>
      <label class="check" style="align-items:flex-start"><input type="checkbox" id="rcUndo" style="margin-top:2px"> <span>Also put those leads back in the calling queue as <b>New</b> (only leads that have no other calls left and aren't in demo/proposal/won)</span></label>
      <div id="rcPreview" class="banner" style="margin:8px 0 0"></div>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="rcOk" style="background:var(--bad);border-color:var(--bad)">Reset</button>`,
    onMount: (w, close) => {
      const pick = () => {
        const who = $('#rcWho', w).value, per = $('#rcPeriod', w).value;
        let from = 0, to = Infinity;
        if (per === 'today') { from = startOfDay(); to = endOfDay(); }
        if (per === 'yesterday') { from = startOfDay(Date.now() - DAY); to = from + DAY - 1; }
        if (per === 'day') { const d = $('#rcFrom', w).value; if (d) { from = keyToTime(d); to = from + DAY - 1; } }
        if (per === 'range') { const a = $('#rcFrom', w).value, b2 = $('#rcTo', w).value; if (a && b2) { from = keyToTime(a); to = keyToTime(b2) + DAY - 1; } }
        return S.acts.filter(a => a.type === 'call' && a.at >= from && a.at <= to && (!who || lc(a.by) === who));
      };
      const upd = () => {
        const per = $('#rcPeriod', w).value;
        $('#rcDates', w).classList.toggle('hidden', !['day', 'range'].includes(per));
        $('#rcToL', w).classList.toggle('hidden', per !== 'range');
        $('#rcFromL', w).firstChild.textContent = per === 'range' ? 'From' : 'Day';
        const list = pick(), who = $('#rcWho', w).value;
        const leads = new Set(list.map(a => a.leadId).filter(Boolean)).size;
        $('#rcPreview', w).innerHTML = list.length ? `<b>${list.length} call${list.length === 1 ? '' : 's'}</b> by ${esc(who ? userName(who) : 'everyone')} on ${leads} lead${leads === 1 ? '' : 's'} will be deleted.` : 'No calls found for this member and period.';
        $('#rcOk', w).disabled = !list.length;
        $('#rcOk', w).textContent = list.length ? `Delete ${list.length} call${list.length === 1 ? '' : 's'}` : 'Reset';
      };
      ['rcWho', 'rcPeriod', 'rcFrom', 'rcTo'].forEach(id => $('#' + id, w).onchange = upd);
      upd();
      $('#rcOk', w).onclick = async () => {
        const list = pick(); if (!list.length) return;
        if (!await confirmBox('Are you sure?', `${list.length} calls will be permanently deleted from the history and analytics.`, 'Yes, delete')) return;
        const removed = new Set(list.map(a => a.id)), undo = $('#rcUndo', w).checked;
        const ops = list.map(a => b => b.delete(doc(db, 'activities', a.id)));
        let reverted = 0;
        new Set(list.map(a => a.leadId).filter(Boolean)).forEach(id => {
          const l = cur(id); if (!l) return;
          const f = leadCallFields(id, removed);
          if (undo && f.callCount === 0 && ['callback', 'called', 'lost'].includes(l.stage)) { Object.assign(f, { stage: 'new', nextCallAt: null, lostReason: null, lostAt: null, callingBy: null }); reverted++; }
          ops.push(b => b.update(doc(db, 'leads', id), f));
        });
        $('#rcOk', w).disabled = true; $('#rcOk', w).textContent = 'Deleting…';
        try { await runOps(ops); close(); toast(`${list.length} calls deleted${reverted ? ` · ${reverted} leads back to New` : ''}`); }
        catch (e) { fail(e); upd(); }
      };
    }
  });
}

const PAGES = { dashboard: Dashboard, calling: Calling, leads: Leads, tasks: Tasks, payments: Payments, settings: Settings };

/* home.js: the only script on the homepage. The page reads the same without it.
 *   reveal   fade each scene in as it scrolls into view
 *   timeline mark the dates that have passed
 *   menu     open and close the menu on small screens
 *   check    "Check this reading": fetch the reading from emem.dev and verify its ed25519 signature here
 *   release  this site's own content address, from /.well-known/site-manifest.json
 *   gtag     analytics after the page has loaded, never for a browser that asks not to be tracked
 */
/* global ememVerify, gtag */
(function () {
  'use strict';

  var EMEM = 'https://emem.dev';
  var KEY = '777er3yihgifqmv5hmc2wwmyszgddzderzhsx6rex4yoakwomvka'; // emem's published responder key

  /* reveal: scenes fade in as they arrive. Without this script, or with reduced motion, everything just shows. */
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if ('IntersectionObserver' in window && !calm) {
    document.documentElement.classList.add('js');
    var seen = new IntersectionObserver(function (list) {
      list.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.reveal').forEach(function (el) { seen.observe(el); });
  }

  /* timeline: dates already passed fill in, the next one is ringed. The page ships with 1 Dec filled. */
  var today = new Date().toISOString().slice(0, 10), nextSet = false;
  document.querySelectorAll('.timeline [data-d]').forEach(function (li) {
    var past = li.getAttribute('data-d') <= today;
    li.classList.toggle('past', past);
    if (!past && !nextSet) { li.classList.add('next'); nextSet = true; }
  });
  document.querySelectorAll('[data-after]').forEach(function (el) {
    if (el.getAttribute('data-after') <= today) el.textContent = el.getAttribute('data-then');
  });

  /* menu */
  var menu = document.querySelector('[data-menu]'), nav = document.getElementById('nav');
  if (menu && nav) {
    var close = function () { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); menu.textContent = 'Menu'; };
    menu.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      menu.setAttribute('aria-expanded', open ? 'true' : 'false');
      menu.textContent = open ? 'Close' : 'Menu';
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('open')) { close(); menu.focus(); } });
  }

  /* check: the verifier is loaded on the first click, not before */
  var core = null;
  function loadCore() {
    if (core) return core;
    core = new Promise(function (ok, no) {
      if (window.ememVerify) return ok();
      var s = document.createElement('script');
      s.src = '/vendor/emem-verify-core.js';
      s.onload = function () { window.ememVerify ? ok() : no(new Error('verifier did not load')); };
      s.onerror = function () { no(new Error('verifier did not load')); };
      document.head.appendChild(s);
    });
    core.catch(function () { core = null; });
    return core;
  }

  function say(out, cls, text) { out.classList.remove('ok', 'bad'); if (cls) out.classList.add(cls); out.textContent = text; }

  /* the answer goes in the frame's own line, or in the line right after the button's paragraph */
  function outFor(btn) {
    var frame = btn.closest('.frame');
    if (frame) return frame.querySelector('.check-out');
    var next = btn.closest('p').nextElementSibling;
    return next && next.classList.contains('check-out') ? next : null;
  }

  async function check(btn) {
    var out = outFor(btn);
    if (!out) return;
    var token = btn.getAttribute('data-token'), shown = btn.getAttribute('data-value');
    var cid = token.split(':').pop();
    btn.disabled = true;
    say(out, '', 'Fetching the signed reading from emem.dev…');
    try {
      await loadCore();
      var r = await fetch(EMEM + '/v1/memory_token/resolve', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: token })
      });
      if (!r.ok) throw new Error('emem.dev answered ' + r.status);
      var res = await r.json(), rc = res.receipt;
      var v = rc ? ememVerify.verifyReceipt(rc) : { ok: false, why: 'no receipt came back' };
      var signedByEmem = v.ok && rc.responder_pubkey_b32 === KEY && (rc.fact_cids || []).indexOf(cid) >= 0;
      var value = res.value_verbatim != null ? String(res.value_verbatim) : String(res.value);
      var same = value === shown;
      if (signedByEmem && same) {
        say(out, 'ok', 'Signature checked in your browser. Signed by emem. Exact value ' + value + '.');
      } else if (signedByEmem) {
        say(out, 'bad', 'The signature is good, but the signed value is ' + value + ', not the value this page shows.');
      } else if (v.ok && rc.responder_pubkey_b32 !== KEY) {
        say(out, 'bad', 'Not verified: the signature is valid, but not from emem\'s published key.');
      } else if (v.ok) {
        say(out, 'bad', 'Not verified: the receipt does not cover this reading.');
      } else {
        say(out, 'bad', 'Not verified: ' + (v.why || 'the signature did not match') + '.');
      }
    } catch (e) {
      say(out, 'bad', 'Could not check right now (' + (e && e.message || 'network error') + '). The reading is still at emem.dev.');
    }
    btn.disabled = false;
    btn.textContent = 'Check again';
  }

  document.querySelectorAll('.check[data-token]').forEach(function (btn) {
    btn.addEventListener('click', function () { check(btn); });
  });

  /* this site's release id */
  var rel = document.querySelector('[data-release]');
  if (rel && window.fetch) {
    fetch('/.well-known/site-manifest.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (m) {
      if (m && typeof m.cid === 'string' && m.cid.length >= 32) { rel.querySelector('code').textContent = m.cid; rel.hidden = false; }
    }).catch(function () {});
  }

  /* analytics: after load and idle, never with ad signals (see the consent defaults in <head>),
     never for a browser that sends Global Privacy Control or Do Not Track */
  var optout = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1';
  if (!optout) window.addEventListener('load', function () {
    var go = function () { var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=G-D71W1Q8YRZ'; document.head.appendChild(s); };
    if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 5000 }); else setTimeout(go, 3000);
  });
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-track]');
    if (a && typeof gtag === 'function') { try { gtag('event', a.getAttribute('data-track'), { link_location: a.getAttribute('data-where') || '' }); } catch (x) {} }
  });
})();

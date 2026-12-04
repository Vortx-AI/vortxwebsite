/* vortx.ai lab: the tasks open now on emem.dev, read as the page opens.
 * If emem.dev does not answer, the list says so and the links below it still work. */
(function () {
  'use strict';
  var list = document.querySelector('[data-open-tasks]');
  if (!list || !window.fetch) return;

  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function utc(iso) {
    // emem may send an ISO string or Unix seconds; a bare number is read as seconds.
    var d = new Date(typeof iso === 'number' && iso < 1e12 ? iso * 1000 : iso);
    if (isNaN(d)) return iso;
    var hh = String(d.getUTCHours()).padStart(2, '0'), mm = String(d.getUTCMinutes()).padStart(2, '0');
    return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ', ' + hh + ':' + mm + ' UTC';
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function say(text) { list.textContent = ''; list.appendChild(el('li', 'ot-wait', text)); }

  fetch('https://emem.dev/v1/rlvr/tasks?deck=era5-t2m-72h').then(function (r) {
    if (!r.ok) throw new Error('status ' + r.status);
    return r.json();
  }).then(function (j) {
    var tasks = (j.tasks || []).filter(function (t) { return t.open && t.place; })
      .sort(function (a, b) { return (a.lock_unix || 0) - (b.lock_unix || 0); }).slice(0, 8);
    if (!tasks.length) { say('No task is open this minute. The next ones appear on emem.dev/rlvr.'); return; }
    list.textContent = '';
    tasks.forEach(function (t) {
      var li = el('li', 'ot');
      var where = el('p', 'ot-place', t.place.name);
      if (t.place.group) where.appendChild(el('span', 'ot-group', t.place.group));
      li.appendChild(where);
      li.appendChild(el('p', 'ot-when', 'locks ' + utc(t.lock) + ' · target ' + utc(t.target)));
      list.appendChild(li);
    });
    var stamp = el('li', 'ot-stamp', tasks.length + ' open, read from emem.dev at ' + utc(j.now || new Date().toISOString()));
    list.appendChild(stamp);
  }).catch(function () {
    say('emem.dev did not answer just now. The open tasks are listed there live.');
  });
})();

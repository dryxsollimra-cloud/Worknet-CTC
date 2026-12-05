(function () {
  'use strict';
  var COLORS = ['#0b1f40', '#0f766e', '#1b3d73', '#047857', '#334155', '#155e75'];
  var CATEGORIES = [];
  var TYPES = [];

  var jobs = [];          // current result list from GET /api/jobs
  var saved = [];         // job ids saved by the logged-in user
  var currentUser = null; // set from GET /api/auth/me
  var authPending = null;
  var authLast = null;
  var activeJob = null;
  var appliedJobs = [];
  var lastFocus = null;
  var loadSeq = 0;

  // ---- API helper ----
  function api(path, opts) {
    opts = opts || {};
    var headers = {};
    var body = opts.body;
    if (body && !(body instanceof FormData)) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
    return fetch('/api' + path, { method: opts.method || 'GET', headers: headers, body: body, credentials: 'same-origin' })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) { var err = new Error(data.error || 'Something went wrong. Please try again.'); err.status = res.status; throw err; }
          return data;
        });
      });
  }

  var $ = function (id) { return document.getElementById(id); };
  var peso = function (n) { return '₱' + Number(n).toLocaleString('en-PH'); };
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function initials(name) {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
  }
  function colorFor(name) {
    var h = 0; for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
    return COLORS[Math.abs(h) % COLORS.length];
  }
  function posted(days) {
    if (days <= 0) return 'Posted today';
    if (days === 1) return 'Posted yesterday';
    if (days < 7) return 'Posted ' + days + ' days ago';
    var w = Math.floor(days / 7);
    return 'Posted ' + w + (w === 1 ? ' week ago' : ' weeks ago');
  }
  function isSaved(id) { return saved.indexOf(id) !== -1; }
  function onlySaved() { return $('savedOnly').checked; }

  function fillSelect(sel, first, items) {
    sel.innerHTML = '';
    if (first) { var o = document.createElement('option'); o.value = ''; o.textContent = first; sel.appendChild(o); }
    items.forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = v; sel.appendChild(o); });
  }

  function loadJobs() {
    var seq = ++loadSeq;
    var p = new URLSearchParams();
    if ($('qInput').value.trim()) p.set('q', $('qInput').value.trim());
    if ($('catSelect').value) p.set('category', $('catSelect').value);
    if ($('typeSelect').value) p.set('type', $('typeSelect').value);
    p.set('sort', $('sortSelect').value);
    return api('/jobs?' + p.toString()).then(function (d) {
      if (seq !== loadSeq) return; // a newer request superseded this one
      jobs = d.jobs;
      render();
    }).catch(function (e) { toast(e.message); });
  }
  var debounceT;
  function loadJobsSoon() { clearTimeout(debounceT); debounceT = setTimeout(loadJobs, 250); }

  function loadSaved() {
    if (!currentUser) { saved = []; return Promise.resolve(); }
    return api('/saved').then(function (d) { saved = d.ids; }).catch(function () { saved = []; });
  }

  function loadAppliedJobs() {
    if (!currentUser || currentUser.role !== 'seeker') {
      appliedJobs = [];
      return Promise.resolve();
    }
    return api('/applications/mine')
      .then(function (d) { appliedJobs = d.applications; })
      .catch(function (e) { toast(e.message); appliedJobs = []; });
  }

  function statusClass(status) {
    if (status === 'approved') return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
    if (status === 'denied') return 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300';
    return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
  }

  function statusLabel(status) {
    if (status === 'approved') return 'Approved';
    if (status === 'denied') return 'Denied';
    return 'Pending';
  }

  function renderAppliedJobs() {
    $('appliedCount').textContent = appliedJobs.length === 1
      ? '1 application'
      : appliedJobs.length + ' applications';
    var list = $('appliedList');
    list.innerHTML = '';
    if (!appliedJobs.length) {
      list.innerHTML =
        '<div class="text-center py-10 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">' +
          '<p class="font-display font-bold text-lg text-navy-900 dark:text-white">No applications yet</p>' +
          '<p class="mt-2 text-sm text-slate-600 dark:text-slate-400">Jobs you apply for will appear here.</p>' +
        '</div>';
      return;
    }
    appliedJobs.forEach(function (application) {
      var status = application.status || 'pending';
      var job = application.job;
      var card = document.createElement('article');
      card.className = 'rounded-xl border border-slate-200 dark:border-slate-700 p-4';
      card.innerHTML =
        '<div class="flex flex-wrap items-start justify-between gap-3">' +
          '<div>' +
            '<h3 class="font-display font-bold text-lg text-navy-900 dark:text-white">' + esc(job ? job.title : 'Job no longer available') + '</h3>' +
            '<p class="mt-1 text-sm text-slate-600 dark:text-slate-400">' + esc(job ? job.company : 'This listing was removed') + (job && job.location ? ' · ' + esc(job.location) : '') + '</p>' +
          '</div>' +
          '<span class="text-xs font-semibold rounded-full px-3 py-1.5 ' + statusClass(status) + '">' + statusLabel(status) + '</span>' +
        '</div>' +
        '<div class="mt-4 flex flex-wrap gap-2">' +
          (job ? '<button type="button" data-applied-job="' + esc(job.id) + '" class="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium">View job</button>' : '') +
          '<button type="button" data-delete-application="' + esc(application.id) + '" aria-label="Remove application for ' + esc(job ? job.title : 'this job') + '" class="h-9 px-4 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-900/30 text-sm font-medium">Remove</button>' +
        '</div>';
      list.appendChild(card);
    });
  }

  function openAppliedJobs() {
    if (!currentUser) {
      openAuth('login', 'Log in to view your applied jobs.');
      return;
    }
    if (currentUser.role !== 'seeker') {
      toast('Only job seeker accounts can view applied jobs.');
      return;
    }
    openModal($('appliedModal'));
    $('appliedList').innerHTML = '<p class="text-sm text-slate-500 dark:text-slate-400">Loading applications...</p>';
    loadAppliedJobs().then(renderAppliedJobs);
  }

  function buildChips() {
  ['Customer Service / BPO', 'Healthcare', 'Skilled Trades', 'Remote'].forEach(function (label) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.className = 'rounded-full border border-white/25 hover:bg-white/10 text-sm px-4 py-1.5 text-slate-100';
    b.addEventListener('click', function () {
      $('catSelect').value = CATEGORIES.indexOf(label) !== -1 ? label : '';
      $('typeSelect').value = TYPES.indexOf(label) !== -1 ? label : '';
      $('qInput').value = '';
      loadJobs().then(function () { $('jobs').scrollIntoView(); });
    });
    $('quickChips').appendChild(b);
  });
  }

  function typeClass(t) {
    if (t === 'Remote') return 'bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200';
    if (t === 'Part-time') return 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200';
    if (t === 'Contract') return 'bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-200';
    return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200';
  }

  function render() {
    var list = onlySaved() ? jobs.filter(function (j) { return isSaved(j.id); }) : jobs;
    var grid = $('jobGrid');
    grid.innerHTML = '';
    list.forEach(function (j) {
      var s = isSaved(j.id);
      var card = document.createElement('article');
      card.className = 'flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5 hover:border-emerald-500 dark:hover:border-emerald-500 transition-colors';
      card.innerHTML =
        '<div class="flex items-start gap-3">' +
          '<div class="w-12 h-12 rounded-xl grid place-items-center text-white font-display font-bold shrink-0" style="background:' + colorFor(j.company) + '">' + esc(initials(j.company)) + '</div>' +
          '<div class="min-w-0">' +
            '<h3 class="font-display font-bold text-lg leading-snug text-navy-900 dark:text-white"><button type="button" data-open="' + j.id + '" class="text-left hover:underline focus-visible:underline">' + esc(j.title) + '</button></h3>' +
            '<p class="text-sm text-slate-600 dark:text-slate-400">' + esc(j.company) + '</p>' +
          '</div>' +
        '</div>' +
        '<p class="mt-4 text-sm text-slate-700 dark:text-slate-300 flex items-center gap-1.5">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>' + esc(j.location) + '</p>' +
        '<p class="mt-2 font-semibold text-navy-900 dark:text-emerald-300">' + peso(j.min) + ' to ' + peso(j.max) + ' <span class="font-normal text-slate-500 dark:text-slate-400 text-sm">a month</span></p>' +
        '<div class="mt-3 flex flex-wrap items-center gap-2">' +
          '<span class="text-xs font-semibold rounded-full px-2.5 py-1 ' + typeClass(j.type) + '">' + esc(j.type) + '</span>' +
          '<span class="text-xs rounded-full px-2.5 py-1 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">' + esc(j.category) + '</span>' +
        '</div>' +
        '<p class="mt-3 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">' + esc(j.desc) + '</p>' +
        '<div class="mt-auto pt-4 flex items-center justify-between gap-2">' +
          '<span class="text-xs text-slate-500 dark:text-slate-400">' + posted(j.days) + '</span>' +
          '<div class="flex gap-2">' +
            '<button type="button" data-save="' + j.id + '" aria-pressed="' + s + '" class="h-10 px-3 rounded-lg border text-sm font-medium ' + (s ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30' : 'border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800') + '">' + (s ? 'Saved' : 'Save job') + '</button>' +
            '<button type="button" data-open="' + j.id + '" class="h-10 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-navy-950 text-sm font-semibold">Apply now</button>' +
          '</div>' +
        '</div>';
      grid.appendChild(card);
    });
    $('emptyState').classList.toggle('hidden', list.length > 0);
    $('resultCount').textContent = list.length + (list.length === 1 ? ' job found' : ' jobs found') + ' in Iriga City and nearby towns';
    var badge = $('savedBadge');
    badge.textContent = saved.length;
    badge.classList.toggle('hidden', saved.length === 0);
  }

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.add('hidden'); }, 3200);
  }

  function toggleSave(id) {
    if (!currentUser) { authPending = function () { toggleSave(id); }; openAuth('login', 'Log in to save jobs.'); return; }
    var wasSaved = isSaved(id);
    api('/saved/' + id, { method: wasSaved ? 'DELETE' : 'PUT' }).then(function () {
      if (wasSaved) { saved.splice(saved.indexOf(id), 1); toast('Job removed from saved'); }
      else { saved.push(id); toast('Job saved'); }
      render();
      if (activeJob) $('jmSave').textContent = isSaved(activeJob.id) ? 'Remove from saved' : 'Save job';
    }).catch(function (e) { toast(e.message); });
  }

  function openModal(el) {
    lastFocus = document.activeElement;
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    var f = el.querySelector('button[data-close], input, select, textarea');
    if (f) setTimeout(function () { f.focus(); }, 30);
  }
  function closeModals() {
    ['jobModal', 'postModal', 'appliedModal'].forEach(function (id) { $(id).classList.add('hidden'); });
    document.body.style.overflow = '';
    activeJob = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function closeAppliedJobs() {
    $('appliedModal').classList.add('hidden');
    var otherOpen = !$('jobModal').classList.contains('hidden') || !$('postModal').classList.contains('hidden') || !$('authModal').classList.contains('hidden');
    if (!otherOpen) document.body.style.overflow = '';
  }

  function openJob(id) {
    var j = jobs.filter(function (x) { return x.id === id; })[0];
    if (!j) return;
    activeJob = j;
    var logo = $('jmLogo');
    logo.textContent = initials(j.company);
    logo.style.background = colorFor(j.company);
    $('jobModalTitle').textContent = j.title;
    $('jmMeta').textContent = j.company + ' · ' + j.location;
    $('jmTags').innerHTML =
      '<span class="text-xs font-semibold rounded-full px-2.5 py-1 ' + typeClass(j.type) + '">' + esc(j.type) + '</span>' +
      '<span class="text-xs rounded-full px-2.5 py-1 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">' + esc(j.category) + '</span>' +
      '<span class="text-xs font-semibold rounded-full px-2.5 py-1 bg-navy-900 text-white dark:bg-slate-700">' + peso(j.min) + ' to ' + peso(j.max) + ' a month</span>' +
      '<span class="text-xs text-slate-500 dark:text-slate-400 py-1">' + posted(j.days) + '</span>';
    $('jmDesc').textContent = j.desc;
    $('jmResp').innerHTML = j.resp.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('');
    $('jmReq').innerHTML = j.req.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('');
    $('jmContact').textContent = 'Prefer to contact the employer directly? Email ' + j.email + ' or call ' + j.phone + '.';
    $('jmSave').textContent = isSaved(j.id) ? 'Remove from saved' : 'Save job';
    $('applyForm').reset();
    updateApplyGate();
    $('applyError').classList.add('hidden');
    openModal($('jobModal'));
    $('jobModal').firstElementChild.nextElementSibling.scrollTop = 0;
  }

  $('jobGrid').addEventListener('click', function (e) {
    var o = e.target.closest('[data-open]');
    var s = e.target.closest('[data-save]');
    if (o) openJob(o.getAttribute('data-open'));
    else if (s) toggleSave(s.getAttribute('data-save'));
  });

  $('appliedList').addEventListener('click', function (e) {
    var deleteButton = e.target.closest('[data-delete-application]');
    if (deleteButton) {
      var applicationId = deleteButton.getAttribute('data-delete-application');
      if (!window.confirm('Delete this job application?')) return;
      deleteButton.disabled = true;
      api('/applications/' + applicationId, { method: 'DELETE' }).then(function () {
        appliedJobs = appliedJobs.filter(function (application) { return application.id !== applicationId; });
        renderAppliedJobs();
        toast('Application deleted.');
      }).catch(function (ex) {
        deleteButton.disabled = false;
        toast(ex.message);
      });
      return;
    }

    var button = e.target.closest('[data-applied-job]');
    if (!button) return;
    var id = button.getAttribute('data-applied-job');
    api('/jobs/' + id).then(function (d) {
      var existing = jobs.findIndex(function (job) { return job.id === d.job.id; });
      if (existing === -1) jobs.push(d.job);
      else jobs[existing] = d.job;
      closeAppliedJobs();
      openJob(id);
    }).catch(function (ex) { toast(ex.message); });
  });

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) closeModals();
    if (e.target.closest('[data-close-applied]')) closeAppliedJobs();
    if (e.target.closest('[data-close-auth]')) { authPending = null; closeAuth(); }
    if (e.target.closest('[data-open-applied]')) openAppliedJobs();
    if (e.target.closest('[data-open-post]')) requestPost();
    var a = e.target.closest('[data-auth]');
    if (a) {
      var m = a.getAttribute('data-auth');
      if (m === 'logout') logout();
      else { authPending = null; openAuth(m); }
    }
    var t = e.target.closest('[data-auth-tab]');
    if (t) setAuthMode(t.getAttribute('data-auth-tab'));
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!$('authModal').classList.contains('hidden')) { authPending = null; closeAuth(); }
    else if (!$('appliedModal').classList.contains('hidden')) closeAppliedJobs();
    else closeModals();
  });

  $('jmSave').addEventListener('click', function () { if (activeJob) toggleSave(activeJob.id); });

  $('applyForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    var err = $('applyError');
    err.classList.add('hidden');
    if (!currentUser || currentUser.role !== 'seeker') { updateApplyGate(); return; }
    var name = f.elements.name.value.trim(), phone = f.elements.phone.value.trim(), email = f.elements.email.value.trim();
    var file = f.elements.cv.files[0];
    var msg = '';
    if (!name) msg = 'Enter your full name.';
    else if (!/^[0-9+\s()-]{7,}$/.test(phone)) msg = 'Enter a valid mobile number, like 0917 123 4567.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) msg = 'Enter a valid email address.';
    else if (!file) msg = 'Attach your resume or CV.';
    else if (!/\.(pdf|docx?)$/i.test(file.name)) msg = 'Resume must be a PDF or Word file.';
    else if (file.size > 5 * 1024 * 1024) msg = 'Resume is larger than 5 MB. Upload a smaller file.';
    if (msg) { err.textContent = msg; err.classList.remove('hidden'); return; }
    var title = activeJob ? activeJob.title : 'this job';
    var btn = f.querySelector('button[type="submit"]');
    btn.disabled = true;
    api('/applications/job/' + activeJob.id, { method: 'POST', body: new FormData(f) }).then(function () {
      closeModals();
      toast('Application for ' + title + ' sent. The employer will contact you.');
    }).catch(function (ex) {
      if (ex.status === 401) { checkSession(); }
      err.textContent = ex.message; err.classList.remove('hidden');
    }).then(function () { btn.disabled = false; });
  });

  $('postForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    var err = $('postError');
    err.classList.add('hidden');
    if (!currentUser || currentUser.role !== 'employer') { closeModals(); requestPost(); return; }
    var v = function (n) { return f.elements[n].value.trim(); };
    var min = Number(f.elements.min.value), max = Number(f.elements.max.value);
    var msg = '';
    if (!v('company') || !v('title') || !v('location') || !v('desc')) msg = 'Fill in the company, job title, location, and description.';
    else if (!(min >= 0) || !(max >= min) || !f.elements.min.value || !f.elements.max.value) msg = 'Enter a pay range where the maximum is not lower than the minimum.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('email'))) msg = 'Enter a valid contact email.';
    else if (!/^[0-9+\s()-]{7,}$/.test(v('phone'))) msg = 'Enter a valid contact mobile number.';
    if (msg) { err.textContent = msg; err.classList.remove('hidden'); return; }
    var btn = f.querySelector('button[type="submit"]');
    btn.disabled = true;
    api('/jobs', { method: 'POST', body: {
      company: v('company'), title: v('title'), category: f.elements.category.value, type: f.elements.type.value,
      location: v('location'), min: min, max: max, email: v('email'), phone: v('phone'), desc: v('desc')
    } }).then(function () {
      closeModals();
      $('qInput').value = ''; $('catSelect').value = ''; $('typeSelect').value = ''; $('savedOnly').checked = false; $('sortSelect').value = 'new';
      return loadJobs().then(function () {
        $('jobs').scrollIntoView();
        toast('Job published. It now appears at the top of the list.');
      });
    }).catch(function (ex) {
      if (ex.status === 401 || ex.status === 403) checkSession();
      err.textContent = ex.message; err.classList.remove('hidden');
    }).then(function () { btn.disabled = false; });
  });

  $('searchForm').addEventListener('submit', function (e) { e.preventDefault(); loadJobs().then(function () { $('jobs').scrollIntoView(); }); });
  $('qInput').addEventListener('input', loadJobsSoon);
  ['catSelect', 'typeSelect', 'sortSelect'].forEach(function (id) { $(id).addEventListener('change', loadJobs); });
  $('savedOnly').addEventListener('change', render);

  function clearAll() {
    $('qInput').value = ''; $('catSelect').value = ''; $('typeSelect').value = ''; $('savedOnly').checked = false; $('sortSelect').value = 'new';
    loadJobs();
  }
  $('clearFilters').addEventListener('click', clearAll);
  $('emptyClear').addEventListener('click', clearAll);

  $('savedToggleHeader').addEventListener('click', function () {
    if (!currentUser) { authPending = null; openAuth('login', 'Log in to see your saved jobs.'); return; }
    $('savedOnly').checked = !$('savedOnly').checked;
    render();
    $('jobs').scrollIntoView();
  });

  $('appliedJobsNav').addEventListener('click', openAppliedJobs);

  $('themeToggle').addEventListener('click', function () {
    var on = document.documentElement.classList.toggle('dark');
    try { localStorage.setItem('ljh-theme', on ? 'dark' : 'light'); } catch (e) {}
  });

  function requestPost() {
    if (!currentUser) {
      authPending = requestPost;
      openAuth('register', 'Create an employer account to post a job. Already have one? Use the Log in tab.', 'employer');
      return;
    }
    if (currentUser.role !== 'employer') {
      toast('Your account is a job seeker account. Create an employer account to post jobs.');
      return;
    }
    $('postForm').reset();
    $('postForm').elements.company.value = currentUser.name;
    $('postForm').elements.email.value = currentUser.email;
    $('postError').classList.add('hidden');
    openModal($('postModal'));
  }

  function updateApplyGate() {
    var gate = $('applyGate'), form = $('applyForm');
    if (currentUser && currentUser.role === 'seeker') {
      gate.classList.add('hidden');
      form.classList.remove('hidden');
      form.elements.name.value = currentUser.name;
      form.elements.email.value = currentUser.email;
      return;
    }
    form.classList.add('hidden');
    gate.classList.remove('hidden');
    if (currentUser) {
      $('applyGateTitle').textContent = 'Employer accounts can\'t apply';
      $('applyGateText').textContent = 'Log out and sign in with a job seeker account to apply for jobs.';
      $('applyGateBtns').classList.add('hidden');
    } else {
      $('applyGateTitle').textContent = 'Log in to apply';
      $('applyGateText').textContent = 'Create a free account or log in so employers know who is applying.';
      $('applyGateBtns').classList.remove('hidden');
    }
  }

  function renderAuth() {
    var box = $('authArea');
    var appliedNav = $('appliedJobsNav');
    appliedNav.classList.toggle('hidden', !currentUser || currentUser.role !== 'seeker');
    if (!currentUser) {
      box.innerHTML =
        '<button type="button" data-auth="login" class="h-10 px-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">Log in</button>' +
        '<button type="button" data-auth="register" class="h-10 px-3 rounded-lg text-sm font-semibold border border-navy-800 dark:border-emerald-400 text-navy-800 dark:text-emerald-300 hover:bg-slate-100 dark:hover:bg-slate-800">Sign up</button>';
    } else {
      box.innerHTML =
        (currentUser.role === 'seeker' ? '<button type="button" data-open-applied class="md:hidden h-10 px-3 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800">Applied jobs</button>' : '') +
        '<span class="hidden sm:flex items-center gap-2 mr-1">' +
          '<span class="w-8 h-8 rounded-full bg-emerald-500 text-navy-950 font-semibold grid place-items-center text-sm">' + esc(initials(currentUser.name) || 'U') + '</span>' +
          '<span class="leading-tight"><span class="block text-sm font-medium max-w-[120px] truncate">' + esc(currentUser.name) + '</span><span class="block text-xs text-slate-500 dark:text-slate-400">' + (currentUser.role === 'employer' ? 'Employer' : 'Job seeker') + '</span></span>' +
        '</span>' +
        '<button type="button" data-auth="logout" class="h-10 px-3 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800">Log out</button>';
    }
  }

  function setAuthMode(mode, msg) {
    var reg = mode === 'register';
    $('authForm').dataset.mode = mode;
    $('authTitle').textContent = reg ? 'Create your account' : 'Log in';
    $('authSubmit').textContent = reg ? 'Create account' : 'Log in';
    $('regFields').classList.toggle('hidden', !reg);
    $('passHint').classList.toggle('hidden', !reg);
    $('authPass').setAttribute('autocomplete', reg ? 'new-password' : 'current-password');
    var on = 'bg-white dark:bg-navy-900 shadow text-navy-900 dark:text-white';
    var off = 'text-slate-600 dark:text-slate-400';
    $('tabLogin').className = 'rounded-md py-2 ' + (reg ? off : on);
    $('tabRegister').className = 'rounded-md py-2 ' + (reg ? on : off);
    $('tabLogin').setAttribute('aria-selected', String(!reg));
    $('tabRegister').setAttribute('aria-selected', String(reg));
    var m = $('authMsg');
    if (typeof msg === 'string' && msg) { m.textContent = msg; m.classList.remove('hidden'); }
    else if (msg === undefined) { m.classList.add('hidden'); }
    $('authError').classList.add('hidden');
  }

  function openAuth(mode, msg, role) {
    authLast = document.activeElement;
    $('authForm').reset();
    setAuthMode(mode, msg || '');
    if (role) $('authForm').elements.role.value = role;
    $('authModal').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    setTimeout(function () { $('authForm').elements.email.focus(); }, 30);
  }

  function closeAuth() {
    $('authModal').classList.add('hidden');
    var otherOpen = !$('jobModal').classList.contains('hidden') || !$('postModal').classList.contains('hidden') || !$('appliedModal').classList.contains('hidden');
    if (!otherOpen) document.body.style.overflow = '';
    if (authLast && authLast.focus) authLast.focus();
  }

  function finishAuth(user, welcome) {
    currentUser = user;
    $('savedOnly').checked = false;
    loadSaved().then(function () {
      renderAuth();
      render();
      closeAuth();
      if (activeJob) { updateApplyGate(); $('jmSave').textContent = isSaved(activeJob.id) ? 'Remove from saved' : 'Save job'; }
      toast(welcome);
      var p = authPending; authPending = null;
      if (p) p();
    });
  }

  function logout() {
    api('/auth/logout', { method: 'POST' }).catch(function () {}).then(function () {
      currentUser = null;
      saved = [];
      authPending = null;
      $('savedOnly').checked = false;
      renderAuth();
      render();
      appliedJobs = [];
      closeAppliedJobs();
      if (activeJob) { updateApplyGate(); $('jmSave').textContent = 'Save job'; }
      closeModalsKeepJob();
      toast('You are logged out.');
    });
  }
  function closeModalsKeepJob() {
    $('postModal').classList.add('hidden');
    $('appliedModal').classList.add('hidden');
    if ($('jobModal').classList.contains('hidden')) document.body.style.overflow = '';
  }

  // Re-sync with the server if a request comes back 401/403 (e.g. the session expired).
  function checkSession() {
    return api('/auth/me').then(function (d) {
      currentUser = d.user;
      return loadSaved();
    }).then(function () { renderAuth(); render(); if (activeJob) updateApplyGate(); }).catch(function () {});
  }

  $('authForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, el = f.elements, err = $('authError');
    err.classList.add('hidden');
    var reg = f.dataset.mode === 'register';
    var email = el.email.value.trim().toLowerCase();
    var pw = el.password.value;
    var fail = function (m) { err.textContent = m; err.classList.remove('hidden'); };
    var btn = $('authSubmit');
    if (reg) {
      var name = el.fullname.value.trim();
      if (!name) return fail('Enter your full name or business name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter a valid email address.');
      if (pw.length < 8) return fail('Password must be at least 8 characters.');
      btn.disabled = true;
      api('/auth/register', { method: 'POST', body: { fullname: name, email: email, password: pw, role: el.role.value } })
        .then(function (d) { finishAuth(d.user, 'Welcome, ' + d.user.name + '. Your account is ready.'); })
        .catch(function (ex) { fail(ex.message); })
        .then(function () { btn.disabled = false; });
    } else {
      if (!email || !pw) return fail('Enter your email and password.');
      btn.disabled = true;
      api('/auth/login', { method: 'POST', body: { email: email, password: pw } })
        .then(function (d) { finishAuth(d.user, 'Welcome back, ' + d.user.name + '.'); })
        .catch(function (ex) { fail(ex.message); })
        .then(function () { btn.disabled = false; });
    }
  });

  // ---- Boot ----
  Promise.all([api('/meta'), api('/auth/me')]).then(function (r) {
    CATEGORIES = r[0].categories; TYPES = r[0].types;
    currentUser = r[1].user;
    fillSelect($('catSelect'), 'All categories', CATEGORIES);
    fillSelect($('typeSelect'), 'Any job type', TYPES);
    fillSelect($('postCat'), '', CATEGORIES);
    fillSelect($('postType'), '', TYPES);
    // Quick-chips need the lists above, so build them after the meta call
    buildChips();
    return loadSaved();
  }).then(function () {
    renderAuth();
    return loadJobs();
  }).catch(function () {
    $('resultCount').textContent = 'Could not reach the server. Please refresh the page.';
  });
})();

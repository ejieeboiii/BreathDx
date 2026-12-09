(function () {
  'use strict';
  var config = window.BREATHDX_LANDING || {};

  // Mobile menu
  var toggle = document.querySelector('.menu-toggle');
  var nav = document.getElementById('site-nav');
  toggle.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  nav.addEventListener('click', function (event) {
    if (event.target.tagName === 'A') {
      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    }
  });

  // Screenshot tabs
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  function select(tab) {
    tabs.forEach(function (t) {
      var active = t === tab;
      t.setAttribute('aria-selected', String(active));
      t.tabIndex = active ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !active;
    });
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { select(tab); });
    tab.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        var next = tabs[(i + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        select(next);
        next.focus();
      }
    });
  });

  // Screenshot lightbox
  var box = document.querySelector('.lightbox');
  var boxImg = box.querySelector('img');
  var closeBtn = box.querySelector('.lightbox-close');
  var lastFocus = null;
  function closeBox() { box.hidden = true; boxImg.src = ''; if (lastFocus) lastFocus.focus(); }
  document.querySelectorAll('.zoom').forEach(function (btn) {
    btn.addEventListener('click', function () {
      lastFocus = btn;
      boxImg.src = btn.getAttribute('data-full');
      boxImg.alt = btn.querySelector('img').alt;
      box.hidden = false;
      closeBtn.focus();
    });
  });
  closeBtn.addEventListener('click', closeBox);
  box.addEventListener('click', function (event) { if (event.target === box) closeBox(); });
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && !box.hidden) closeBox(); });

  // Demo video (from config.js)
  function embedUrl(url) {
    var yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);
    if (yt) return 'https://www.youtube-nocookie.com/embed/' + yt[1];
    var drive = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
    if (drive) return 'https://drive.google.com/file/d/' + drive[1] + '/preview';
    return null;
  }
  var demoSlot = document.getElementById('demo-slot');
  if (config.demoVideoUrl) {
    var src = embedUrl(config.demoVideoUrl);
    demoSlot.innerHTML = '';
    if (src) {
      var frame = document.createElement('iframe');
      frame.src = src;
      frame.title = 'BreathDx system demo video';
      frame.allow = 'accelerometer; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.loading = 'lazy';
      demoSlot.appendChild(frame);
    } else if (/\.mp4(\?|$)/i.test(config.demoVideoUrl)) {
      var video = document.createElement('video');
      video.src = config.demoVideoUrl;
      video.controls = true;
      video.preload = 'metadata';
      video.playsInline = true;
      video.poster = 'images/demo-poster.jpg';
      video.setAttribute('aria-label', 'BreathDx system demo video');
      demoSlot.appendChild(video);
      var credit = document.createElement('p');
      credit.className = 'video-credit';
      credit.textContent = 'Voiceover: ElevenLabs (elevenlabs.io)';
      demoSlot.appendChild(credit);
    }
    var link = document.createElement('a');
    link.className = 'btn ghost';
    link.style.width = 'auto';
    link.href = config.demoVideoUrl;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Open the demo video in a new tab';
    demoSlot.appendChild(link);
  }

  // User manual (from config.js)
  var manualSlot = document.getElementById('manual-slot');
  if (config.userManualUrl) {
    manualSlot.innerHTML = '';
    var manual = document.createElement('a');
    manual.className = 'btn primary';
    manual.href = config.userManualUrl;
    if (/^https?:/i.test(config.userManualUrl)) {
      // External link (e.g. Google Drive): open it in a new tab.
      manual.target = '_blank';
      manual.rel = 'noopener';
      manual.textContent = 'Open the User Manual (PDF)';
    } else {
      // File hosted with this page: download it.
      manual.setAttribute('download', 'BreathDx-User-Manual.pdf');
      manual.textContent = 'Download the User Manual (PDF)';
    }
    manualSlot.appendChild(manual);
  }
})();

/* Book reader: running head, threshold, contents, prev/next, resume. */
(function () {
  'use strict';

  var bar = document.getElementById('reader-bar');
  var turn = document.getElementById('reader-turn');
  var drawer = document.getElementById('reader-drawer');
  if (!bar) return;

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function chapterHref(file) {
    return 'page.html?path=' + encodeURIComponent(file);
  }

  function wordsOf(text) {
    return String(text || '').trim().split(/\s+/).filter(Boolean).length;
  }

  function minutes(words) {
    var m = Math.max(1, Math.round((words || 0) / 220));
    return m + ' min';
  }

  // Keep the four original stories distinct from unrelated texts in writings/.
  var originals = [
    ['Förlagsdeckaren', 'static-pages/writings/forlagsdeckaren-del-1.md'],
    ['En midsommarnattsdröm', 'static-pages/writings/forlagsdeckaren-del-2.md'],
    ['Att lära någon läsa surrealism', 'static-pages/writings/forlagsdeckaren-del-3.md'],
    ['Uppför berget', 'static-pages/writings/forlagsdeckaren-del-4.md']
  ].map(function (item) { return { title: item[0], file: item[1] }; });

  document.addEventListener('vm:chapter', function (event) {
    var detail = event.detail || {};
    var path = detail.path || '';
    var originalIndex = originals.findIndex(function (item) { return item.file === path; });
    if (originalIndex > -1) {
      mountOriginal(originalIndex);
      return;
    }
    var meta = detail.meta || {};
    var dir = path.indexOf('/') === -1 ? '' : path.slice(0, path.lastIndexOf('/') + 1);
    fetch(dir + 'manifest.json', { cache: 'no-store' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .catch(function () { return null; })
      .then(function (manifest) {
        mount(detail, manifest);
      });
  });

  function mountOriginal(index) {
    document.documentElement.lang = 'sv';
    var metaLine = document.getElementById('article-meta');
    if (metaLine && !metaLine.querySelector('a[data-reader-series]')) {
      var link = document.createElement('a');
      link.href = 'forlagsdeckaren.html';
      link.textContent = 'Alla originaldelar';
      link.setAttribute('data-reader-series', '');
      if (metaLine.textContent.trim()) metaLine.appendChild(document.createTextNode(' · '));
      metaLine.appendChild(link);
    }
    if (turn) turn.setAttribute('aria-label', 'Förlagsdeckarens originaldelar');
    fillTurn(originals, index, 'forlagsdeckaren.html');
    bar.hidden = true;
  }

  function mount(detail, manifest) {
    var path = detail.path;
    var meta = detail.meta || {};
    var bodyEl = document.getElementById('article-body');
    var chapters = (manifest && manifest.chapters) || [];
    var index = -1;
    chapters.forEach(function (ch, i) {
      if (ch.file === path) index = i;
    });
    var chapter = index > -1 ? chapters[index] : null;
    var book = (manifest && manifest.book) || meta.book || '';
    if (!book && !chapter) {
      fillTurn(chapters, index);
      bar.hidden = true;
      return;
    }
    document.body.classList.add('is-reader');
    bar.hidden = false;

    var total = chapters.length || '';
    var n = chapter ? chapter.n : (meta.chapter || '');
    var part = null;
    if (manifest && chapter) {
      (manifest.parts || []).forEach(function (p) {
        if ((p.chapters || []).indexOf(chapter.n) !== -1) part = p;
      });
    }
    var kicker = part ? part.label : (meta.part || '');
    var head = book;
    var place = (kicker ? kicker + ' · ' : '') + (n ? ('Kapitel ' + n) : '') + (total ? (' av ' + total) : '');
    bar.querySelector('[data-reader="book"]').textContent = head;
    bar.querySelector('[data-reader="place"]').textContent = place;
    var timeEl = document.getElementById('reader-time');
    var words = (chapter && chapter.words) || detail.words || 0;
    if (timeEl) timeEl.textContent = minutes(words);

    shapeProse(bodyEl, chapter);
    maybeThreshold(part, chapter);
    fillTurn(chapters, index);
    fillDrawer(manifest, chapters, path);
    resume(path);
    typeSize();
  }

  function shapeProse(bodyEl, chapter) {
    if (!bodyEl) return;
    var first = bodyEl.querySelector('p');
    if (first) {
      var em = first.querySelector('em');
      if (em && first.textContent.trim() === em.textContent.trim()) {
        var line = document.createElement('p');
        line.className = 'dateline';
        line.textContent = em.textContent.trim();
        first.replaceWith(line);
      }
    }
    var prose = bodyEl.querySelector('p:not(.dateline):not(.scene-break)');
    if (prose && !prose.classList.contains('drop')) prose.classList.add('drop');
    if (chapter && chapter.inline_image && !bodyEl.querySelector('.reader-plate')) {
      var fig = document.createElement('figure');
      fig.className = 'reader-plate';
      var src = chapter.inline_image;
      var small = src.replace(/\.webp$/, '-800.webp');
      fig.innerHTML = '<img src="' + esc(src) + '" srcset="' + esc(small) + ' 800w, ' + esc(src) + ' 1536w" alt="' + esc(chapter.title || '') + '" width="1536" height="1024" loading="eager" fetchpriority="high" decoding="async">';
      var title = document.getElementById('article-title');
      if (title && title.parentNode) title.parentNode.insertBefore(fig, title);
    }
  }

  function maybeThreshold(part, chapter) {
    var slot = document.getElementById('reader-threshold');
    if (!slot) return;
    slot.hidden = true;
    slot.innerHTML = '';
    if (!part || !chapter || !part.threshold_image) return;
    if (!part.chapters || part.chapters[0] !== chapter.n) return;
    var key = 'vm-threshold:' + (part.id || part.label) + ':' + chapter.file;
    if (sessionStorage.getItem(key)) return;
    var img = part.threshold_image;
    var small = img.replace(/\.webp$/, '-800.webp');
    var heading = part.title || chapter.title || '';
    slot.hidden = false;
    slot.innerHTML =
      '<figure><img src="' + esc(img) + '" srcset="' + esc(small) + ' 800w, ' + esc(img) + ' 1536w" alt="' + esc(heading || part.label || '') + '" width="1536" height="1024" loading="eager" fetchpriority="high" decoding="async"></figure>' +
      '<div class="threshold-copy"><p class="meta">' + esc(part.label || '') + '</p>' +
      (heading ? '<h2>' + esc(heading) + '</h2>' : '') +
      (part.kicker ? '<p>' + esc(part.kicker) + '</p>' : '') +
      (part.title && chapter.title ? '<p>' + esc(chapter.title) + '</p>' : '') +
      '<button type="button" class="btn" id="threshold-continue">Läs kapitlet</button></div>';
    document.getElementById('threshold-continue').addEventListener('click', function () {
      sessionStorage.setItem(key, '1');
      slot.hidden = true;
    });
  }

  function fillTurn(chapters, index, seriesHref) {
    if (!turn) return;
    if (index < 0) {
      turn.hidden = true;
      return;
    }
    turn.hidden = false;
    var prev = chapters[index - 1];
    var next = chapters[index + 1];
    turn.innerHTML =
      (prev ? '<a class="turn-prev" href="' + chapterHref(prev.file) + '"><span class="meta">Föregående</span><strong>' + esc(prev.title) + '</strong></a>' : '<span></span>') +
      (next ? '<a class="turn-next" href="' + chapterHref(next.file) + '"><span class="meta">Nästa</span><strong>' + esc(next.title) + '</strong></a>' :
        (seriesHref ? '<a class="turn-next" href="' + esc(seriesHref) + '"><span class="meta">Till seriesidan</span><strong>Förlagsdeckaren</strong></a>' : '<span></span>'));
  }

  function fillDrawer(manifest, chapters, path) {
    if (!drawer) return;
    var list = drawer.querySelector('ol');
    if (!list) return;
    list.innerHTML = chapters.map(function (ch) {
      var on = ch.file === path ? ' aria-current="page"' : '';
      return '<li><a href="' + chapterHref(ch.file) + '"' + on + '><span>' + esc(ch.n) + '</span> ' + esc(ch.title) + '</a></li>';
    }).join('');
    var btn = document.getElementById('reader-contents');
    if (btn && !btn.dataset.bound) {
      btn.dataset.bound = '1';
      btn.addEventListener('click', function () {
        var open = drawer.hasAttribute('hidden');
        if (open) drawer.removeAttribute('hidden');
        else drawer.setAttribute('hidden', '');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
  }

  function resume(path) {
    var key = 'vm-resume:' + path;
    var saved = localStorage.getItem(key);
    if (saved) {
      var y = parseInt(saved, 10);
      if (!isNaN(y) && y > 40) {
        requestAnimationFrame(function () { window.scrollTo(0, y); });
      }
    }
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        localStorage.setItem(key, String(window.scrollY));
        localStorage.setItem('vm-resume-last', path);
        ticking = false;
      });
    }, { passive: true });
  }

  function typeSize() {
    var btn = document.getElementById('reader-type');
    if (!btn || btn.dataset.bound) return;
    btn.dataset.bound = '1';
    var sizes = ['', 'reader-type-lg', 'reader-type-xl'];
    var current = 0;
    try {
      current = parseInt(localStorage.getItem('vm-type') || '0', 10) || 0;
    } catch (e) { current = 0; }
    function apply() {
      document.body.classList.remove('reader-type-lg', 'reader-type-xl');
      if (sizes[current]) document.body.classList.add(sizes[current]);
      localStorage.setItem('vm-type', String(current));
    }
    apply();
    btn.addEventListener('click', function () {
      current = (current + 1) % sizes.length;
      apply();
    });
  }
})();

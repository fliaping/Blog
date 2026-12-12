/* ==============================
 * Fliaping's Blog — interactions
 * 主题切换 / 导航 / TOC / 阅读进度 / 代码复制 / 表格包装 / 图注 / 原生灯箱
 * ============================== */

(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 主题切换 ---------- */
  function initTheme() {
    var toggle = document.querySelector('[data-theme-toggle]');
    if (!toggle) return;

    var root = document.documentElement;
    var systemDark = window.matchMedia('(prefers-color-scheme: dark)');

    function resolved() {
      var set = root.getAttribute('data-theme');
      if (set) return set;
      return systemDark.matches ? 'dark' : 'light';
    }

    function sync() {
      var mode = resolved();
      toggle.setAttribute('data-resolved', mode);
      toggle.setAttribute(
        'aria-label',
        mode === 'dark' ? '切换到浅色模式' : '切换到深色模式'
      );
    }

    toggle.addEventListener('click', function () {
      var next = resolved() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try {
        localStorage.setItem('theme', next);
      } catch (e) {}
      sync();
    });

    var onSystemChange = function () {
      var stored = null;
      try {
        stored = localStorage.getItem('theme');
      } catch (e) {}
      if (!stored) sync();
    };

    if (systemDark.addEventListener) {
      systemDark.addEventListener('change', onSystemChange);
    } else if (systemDark.addListener) {
      systemDark.addListener(onSystemChange);
    }

    sync();
  }

  /* ---------- 移动端导航 ---------- */
  function initNav() {
    var toggle = document.querySelector('[data-nav-toggle]');
    var nav = document.querySelector('[data-nav]');
    if (!toggle || !nav) return;

    function setOpen(open) {
      nav.setAttribute('data-open', open ? 'true' : 'false');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
    }

    toggle.addEventListener('click', function () {
      setOpen(nav.getAttribute('data-open') !== 'true');
    });

    document.addEventListener('click', function (e) {
      if (nav.getAttribute('data-open') !== 'true') return;
      if (nav.contains(e.target) || toggle.contains(e.target)) return;
      setOpen(false);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.getAttribute('data-open') === 'true') {
        setOpen(false);
        toggle.focus();
      }
    });

    window.matchMedia('(min-width: 861px)').addEventListener?.('change', function (e) {
      if (e.matches) setOpen(false);
    });
  }

  /* ---------- 头部滚动感应 ---------- */
  function initMasthead() {
    var head = document.querySelector('[data-masthead]');
    if (!head) return;

    var ticking = false;
    function update() {
      head.setAttribute('data-scrolled', window.scrollY > 8 ? 'true' : 'false');
      ticking = false;
    }

    window.addEventListener(
      'scroll',
      function () {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(update);
        }
      },
      { passive: true }
    );
    update();
  }

  /* ---------- 阅读进度 ---------- */
  function initProgress() {
    var bar = document.querySelector('[data-progress]');
    var article = document.querySelector('[data-article-body]');
    if (!bar || !article) return;

    var ticking = false;
    function update() {
      var rect = article.getBoundingClientRect();
      var total = rect.height - window.innerHeight;
      var scrolled = -rect.top;
      var pct = total > 0 ? Math.min(Math.max(scrolled / total, 0), 1) : 0;
      bar.style.width = (pct * 100).toFixed(2) + '%';
      ticking = false;
    }

    window.addEventListener(
      'scroll',
      function () {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(update);
        }
      },
      { passive: true }
    );
    window.addEventListener('resize', update, { passive: true });
    update();
  }

  /* ---------- TOC 高亮当前章节 ---------- */
  function initToc() {
    var toc = document.querySelector('[data-toc]');
    if (!toc) return;

    var links = Array.prototype.slice.call(toc.querySelectorAll('a[href^="#"]'));
    if (!links.length) return;

    var map = {};
    var targets = [];

    links.forEach(function (link) {
      var id = decodeURIComponent(link.getAttribute('href').slice(1));
      if (!id) return;
      var el = document.getElementById(id);
      if (!el) return;
      map[id] = link;
      targets.push(el);
    });

    if (!targets.length) return;

    var current = null;
    function setActive(link) {
      if (current === link) return;
      if (current) current.classList.remove('is-active');
      if (link) {
        link.classList.add('is-active');
        // 保持当前章节在 TOC 滚动容器内可见
        if (toc.scrollHeight > toc.clientHeight) {
          var linkTop = link.offsetTop;
          var tocTop = toc.scrollTop;
          var tocH = toc.clientHeight;
          if (linkTop < tocTop + 32 || linkTop > tocTop + tocH - 48) {
            toc.scrollTo({ top: Math.max(0, linkTop - tocH * 0.35), behavior: reduceMotion ? 'auto' : 'smooth' });
          }
        }
      }
      current = link;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        var visible = entries
          .filter(function (e) {
            return e.isIntersecting;
          })
          .sort(function (a, b) {
            return a.boundingClientRect.top - b.boundingClientRect.top;
          });

        if (visible.length) {
          setActive(map[visible[0].target.id]);
          return;
        }

        var passed = targets.filter(function (t) {
          return t.getBoundingClientRect().top < 120;
        });
        if (passed.length) setActive(map[passed[passed.length - 1].id]);
      },
      { rootMargin: '-96px 0px -68% 0px', threshold: 0 }
    );

    targets.forEach(function (t) {
      observer.observe(t);
    });
  }

  /* ---------- 文章排版增强：表格容器 + 图注识别 ---------- */
  function initArticleEnhancements() {
    var prose = document.querySelector('.prose');
    if (!prose) return;

    // 1. 宽表自动包一层圆角滚动容器（跳过 Chroma 代码行号表）
    var tables = prose.querySelectorAll('table');
    Array.prototype.forEach.call(tables, function (table) {
      if (table.closest('.highlight') || table.closest('.table-wrap')) return;
      var wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });

    // 2. 自动识别图片紧邻的斜体图注段落，加 .is-caption 兼容全浏览器
    var imgs = prose.querySelectorAll('p > img');
    Array.prototype.forEach.call(imgs, function (img) {
      var p = img.parentNode;
      var next = p && p.nextElementSibling;
      if (
        next &&
        next.tagName === 'P' &&
        next.children.length === 1 &&
        next.children[0].tagName === 'EM' &&
        next.textContent.trim() === next.children[0].textContent.trim()
      ) {
        next.classList.add('is-caption');
      }
    });
  }

  /* ---------- 原生无依赖图片灯箱 ---------- */
  function initLightbox() {
    var imgs = Array.prototype.slice.call(document.querySelectorAll('.prose img'));
    if (!imgs.length) return;

    var overlay = document.createElement('div');
    overlay.className = 'lightbox';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '图片预览');
    overlay.setAttribute('data-open', 'false');
    overlay.innerHTML =
      '<span class="lightbox__counter" data-lb-counter></span>' +
      '<button class="lightbox__close" type="button" aria-label="关闭预览" data-lb-close>' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>' +
      '</button>' +
      '<button class="lightbox__nav lightbox__nav--prev" type="button" aria-label="上一张" data-lb-prev>' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>' +
      '</button>' +
      '<div class="lightbox__stage"><img class="lightbox__img" data-lb-img alt=""></div>' +
      '<p class="lightbox__caption" data-lb-caption></p>' +
      '<button class="lightbox__nav lightbox__nav--next" type="button" aria-label="下一张" data-lb-next>' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>' +
      '</button>';
    document.body.appendChild(overlay);

    var lbImg = overlay.querySelector('[data-lb-img]');
    var lbCap = overlay.querySelector('[data-lb-caption]');
    var lbCounter = overlay.querySelector('[data-lb-counter]');
    var btnClose = overlay.querySelector('[data-lb-close]');
    var btnPrev = overlay.querySelector('[data-lb-prev]');
    var btnNext = overlay.querySelector('[data-lb-next]');

    var activeIndex = -1;
    var lastFocused = null;

    function getCaption(img) {
      var p = img.parentNode;
      var next = p && p.nextElementSibling;
      if (next && next.classList.contains('is-caption')) {
        return next.textContent.trim();
      }
      var fig = img.closest('figure');
      var figcap = fig && fig.querySelector('figcaption');
      if (figcap) return figcap.textContent.trim();
      return img.getAttribute('alt') || '';
    }

    function show(index) {
      activeIndex = (index + imgs.length) % imgs.length;
      var target = imgs[activeIndex];
      lbImg.src = target.currentSrc || target.src;
      lbImg.alt = target.alt || '';
      var cap = getCaption(target);
      lbCap.textContent = cap;
      lbCap.style.display = cap ? '' : 'none';
      lbCounter.textContent = imgs.length > 1 ? (activeIndex + 1) + ' / ' + imgs.length : '';
      btnPrev.style.display = imgs.length > 1 ? '' : 'none';
      btnNext.style.display = imgs.length > 1 ? '' : 'none';
    }

    function open(index) {
      lastFocused = document.activeElement;
      show(index);
      overlay.setAttribute('data-open', 'true');
      document.documentElement.style.overflow = 'hidden';
      btnClose.focus();
    }

    function close() {
      if (overlay.getAttribute('data-open') !== 'true') return;
      overlay.setAttribute('data-open', 'false');
      document.documentElement.style.overflow = '';
      if (lastFocused && typeof lastFocused.focus === 'function') {
        lastFocused.focus();
      }
    }

    imgs.forEach(function (img, idx) {
      if (img.closest('a')) return;
      img.addEventListener('click', function () {
        open(idx);
      });
    });

    btnClose.addEventListener('click', close);
    lbImg.addEventListener('click', close);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) close();
    });
    btnPrev.addEventListener('click', function () {
      show(activeIndex - 1);
    });
    btnNext.addEventListener('click', function () {
      show(activeIndex + 1);
    });

    document.addEventListener('keydown', function (e) {
      if (overlay.getAttribute('data-open') !== 'true') return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft' && imgs.length > 1) show(activeIndex - 1);
      else if (e.key === 'ArrowRight' && imgs.length > 1) show(activeIndex + 1);
    });
  }

  /* ---------- 代码块复制 ---------- */
  function initCopy() {
    var blocks = document.querySelectorAll('.prose pre, .prose .highlight');
    if (!blocks.length) return;

    Array.prototype.forEach.call(blocks, function (block) {
      if (block.tagName === 'PRE' && block.closest('.highlight')) return;
      if (block.parentNode.classList.contains('code-wrap')) return;

      var wrap = document.createElement('div');
      wrap.className = 'code-wrap';
      block.parentNode.insertBefore(wrap, block);
      wrap.appendChild(block);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'copy-btn';
      btn.textContent = '复制';
      btn.setAttribute('aria-label', '复制代码');
      wrap.appendChild(btn);

      btn.addEventListener('click', function () {
        var codeCell = block.querySelector('.lntd:last-child');
        var source = codeCell || block.querySelector('code') || block;
        var text = source.innerText.replace(/\n$/, '');

        var done = function (ok) {
          btn.textContent = ok ? '已复制 ✓' : '复制失败';
          setTimeout(function () {
            btn.textContent = '复制';
          }, 1800);
        };

        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(
            function () {
              done(true);
            },
            function () {
              done(false);
            }
          );
        } else {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          var ok = false;
          try {
            ok = document.execCommand('copy');
          } catch (e) {}
          document.body.removeChild(ta);
          done(ok);
        }
      });
    });
  }

  /* ---------- 回到顶部 ---------- */
  function initToTop() {
    var btn = document.querySelector('[data-to-top]');
    if (!btn) return;

    var ticking = false;
    function update() {
      btn.setAttribute(
        'data-visible',
        window.scrollY > window.innerHeight * 0.6 ? 'true' : 'false'
      );
      ticking = false;
    }

    window.addEventListener(
      'scroll',
      function () {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(update);
        }
      },
      { passive: true }
    );

    btn.addEventListener('click', function () {
      window.scrollTo({
        top: 0,
        behavior: reduceMotion ? 'auto' : 'smooth'
      });
    });

    update();
  }

  /* ---------- 入场动画（克制错峰，避免首屏闪烁不可见） ---------- */
  function initReveal() {
    if (reduceMotion) return;
    var items = document.querySelectorAll('[data-reveal]');
    if (!items.length) return;

    Array.prototype.forEach.call(items, function (el, i) {
      el.classList.add('rise');
      el.style.animationDelay = Math.min(i * 28, 160) + 'ms';
    });
  }

  /* ---------- 外部链接安全属性 ---------- */
  function initExternalLinks() {
    var links = document.querySelectorAll('.prose a[href^="http"]');
    Array.prototype.forEach.call(links, function (a) {
      if (a.hostname === window.location.hostname) return;
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    });
  }

  function boot() {
    initTheme();
    initNav();
    initMasthead();
    initProgress();
    initToc();
    initArticleEnhancements();
    initLightbox();
    initCopy();
    initToTop();
    initReveal();
    initExternalLinks();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

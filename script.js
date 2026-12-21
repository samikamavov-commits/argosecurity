/* ARGOSECURITY — интерактив многостраничного сайта. Без зависимостей.
   Каждый модуль сам проверяет, есть ли его элементы на странице. */
(() => {
  'use strict';

  const doc = document;
  const $ = (sel, ctx = doc) => ctx.querySelector(sel);
  const $$ = (sel, ctx = doc) => Array.from(ctx.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fineHover = window.matchMedia('(hover: hover) and (pointer: fine)');
  const scrollBehavior = () => (reduceMotion.matches ? 'auto' : 'smooth');

  const onMediaChange = (mq, handler) => {
    if (mq.addEventListener) mq.addEventListener('change', handler);
    else if (mq.addListener) mq.addListener(handler);
  };

  /* Направления: слаг в адресе ↔ название в форме */
  const SERVICES = {
    port: 'Морская и портовая безопасность',
    guard: 'Физическая охрана объектов',
    systems: 'Проектирование систем безопасности',
    monitoring: 'Мониторинг и реагирование 24/7',
    digital: 'Корпоративная и цифровая безопасность',
    audit: 'Аудит, обучение и комплаенс'
  };
  const slugByService = (name) => Object.keys(SERVICES).find((key) => SERVICES[key] === name) || '';

  /* ============================== Шапка ============================== */

  const header = $('#siteHeader');
  if (header) {
    const syncHeader = () => header.classList.toggle('is-scrolled', window.scrollY > 24);
    syncHeader();
    window.addEventListener('scroll', syncHeader, { passive: true });
  }

  /* ============================== Мобильное меню ============================== */

  const navToggle = $('.nav-toggle');
  const mobileMenu = $('#mobileMenu');
  let menuOpen = false;

  if (navToggle && mobileMenu) {
    const setMenu = (open) => {
      menuOpen = open;
      navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      navToggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
      mobileMenu.classList.toggle('is-open', open);
      mobileMenu.setAttribute('aria-hidden', open ? 'false' : 'true');
      mobileMenu.toggleAttribute('inert', !open);
      doc.body.classList.toggle('is-locked', open);
      if (open) {
        const firstLink = $('a', mobileMenu);
        if (firstLink) firstLink.focus();
      }
    };

    navToggle.addEventListener('click', () => setMenu(!menuOpen));
    mobileMenu.addEventListener('click', (e) => {
      if (e.target.closest('a')) setMenu(false);
    });
    doc.addEventListener('keydown', (e) => {
      if (!menuOpen) return;
      if (e.key === 'Escape') {
        setMenu(false);
        navToggle.focus();
        return;
      }
      if (e.key !== 'Tab') return;
      const focusables = [navToggle, ...$$('a', mobileMenu)];
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && doc.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && doc.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
    const desktopQuery = window.matchMedia('(min-width: 900px)');
    onMediaChange(desktopQuery, (e) => { if (e.matches && menuOpen) setMenu(false); });
  }

  /* ============================== Появление блоков при прокрутке ============================== */

  const revealEls = $$('[data-reveal]');
  if (!('IntersectionObserver' in window) || reduceMotion.matches) {
    revealEls.forEach((el) => el.classList.add('is-in'));
  } else {
    const revealer = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.06 });
    revealEls.forEach((el) => revealer.observe(el));
  }

  /* ============================== Счётчики цифр ============================== */

  const counterEls = $$('[data-count]');
  if (counterEls.length) {
    const paint = (el, value) => {
      const to = Number(el.dataset.to) || 0;
      if (to >= 1000) el.textContent = String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
      else el.textContent = String(value);
    };

    if (reduceMotion.matches || !('IntersectionObserver' in window)) {
      counterEls.forEach((el) => paint(el, Number(el.dataset.to) || 0));
    } else {
      const runCounter = (el) => {
        const to = Number(el.dataset.to) || 0;
        const from = Number(el.dataset.from) || 0;
        const duration = Number(el.dataset.dur) || 1300;
        const started = performance.now();
        const frame = (now) => {
          const t = Math.min(1, (now - started) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          paint(el, Math.round(from + (to - from) * eased));
          if (t < 1) window.requestAnimationFrame(frame);
        };
        window.requestAnimationFrame(frame);
      };
      const counterObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          runCounter(entry.target);
          observer.unobserve(entry.target);
        });
      }, { threshold: 0.55 });
      counterEls.forEach((el) => counterObserver.observe(el));
    }
  }

  /* ============================== Hero-слайдер главной ============================== */

  const hero = $('#hero');
  if (hero) {
    const slides = $$('.hero__slide', hero);
    const bgs = $$('.hero__bg', hero);
    const bars = $$('.hero-bar', hero);
    const barsWrap = $('.hero__bars', hero);
    const SLIDE_MS = 7500;
    let slideIndex = 0;
    let slideTimer = null;
    let slideRemaining = SLIDE_MS;
    let slideStartedAt = 0;
    const slidePauses = new Set();
    if (doc.hidden) slidePauses.add('hidden');

    const canAutoplay = () => !reduceMotion.matches && !doc.hidden;
    const slidesHeld = () => slidePauses.size > 0 || !canAutoplay();

    function startSlideTimer() {
      window.clearTimeout(slideTimer);
      slideTimer = null;
      if (slidesHeld()) return;
      slideStartedAt = Date.now();
      slideTimer = window.setTimeout(() => showSlide(slideIndex + 1), slideRemaining);
    }

    function holdSlides(reason) {
      if (slidePauses.has(reason)) return;
      if (slidePauses.size === 0 && slideTimer) {
        slideRemaining = Math.max(0, slideRemaining - (Date.now() - slideStartedAt));
        window.clearTimeout(slideTimer);
        slideTimer = null;
      }
      slidePauses.add(reason);
      hero.classList.add('is-paused');
    }

    function releaseSlides(reason) {
      if (!slidePauses.delete(reason)) return;
      if (slidePauses.size === 0) {
        hero.classList.remove('is-paused');
        if (slideRemaining <= 50) slideRemaining = SLIDE_MS;
        startSlideTimer();
      }
    }

    function showSlide(next) {
      slideIndex = (next + slides.length) % slides.length;
      hero.dataset.slide = String(slideIndex);
      slides.forEach((slide, i) => {
        const active = i === slideIndex;
        slide.classList.toggle('is-active', active);
        slide.toggleAttribute('inert', !active);
      });
      bgs.forEach((bg, i) => bg.classList.toggle('is-active', i === slideIndex));
      bars.forEach((bar, i) => {
        const active = i === slideIndex;
        bar.classList.toggle('is-active', active);
        if (active) bar.setAttribute('aria-current', 'true');
        else bar.removeAttribute('aria-current');
      });
      slideRemaining = SLIDE_MS;
      startSlideTimer();
    }

    bars.forEach((bar) => {
      bar.addEventListener('click', () => showSlide(Number(bar.dataset.slideTo)));
    });
    if (barsWrap) {
      barsWrap.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const step = e.key === 'ArrowRight' ? 1 : -1;
        showSlide(slideIndex + step);
        if (bars[slideIndex]) bars[slideIndex].focus();
      });
    }
    if (fineHover.matches) {
      hero.addEventListener('pointerenter', () => holdSlides('hover'));
      hero.addEventListener('pointerleave', () => releaseSlides('hover'));
    }
    hero.addEventListener('focusin', () => holdSlides('focus'));
    hero.addEventListener('focusout', (e) => {
      if (!hero.contains(e.relatedTarget)) releaseSlides('focus');
    });
    doc.addEventListener('visibilitychange', () => {
      if (doc.hidden) holdSlides('hidden');
      else releaseSlides('hidden');
    });

    let touchStart = null;
    hero.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      touchStart = { x: t.clientX, y: t.clientY };
    }, { passive: true });
    hero.addEventListener('touchend', (e) => {
      if (!touchStart) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - touchStart.x;
      const dy = t.clientY - touchStart.y;
      touchStart = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        showSlide(slideIndex + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });

    onMediaChange(reduceMotion, () => {
      if (reduceMotion.matches) {
        hero.classList.add('no-auto');
        window.clearTimeout(slideTimer);
        slideTimer = null;
      } else {
        hero.classList.remove('no-auto');
        slideRemaining = SLIDE_MS;
        startSlideTimer();
      }
    });
    if (reduceMotion.matches) hero.classList.add('no-auto');
    showSlide(0);
  }

  /* ============================== Решения: табы и якоря ============================== */

  const solTablist = $('.solutions__tabs');
  const solTabs = $$('.sol-tab');
  const solPanels = $$('.sol-panel');
  const solSection = $('.solutions');

  function initSolutions() {
    if (!solTablist || !solTabs.length || !solPanels.length) return;
    const solQuery = window.matchMedia('(max-width: 1180px)');

    const syncOrientation = () => {
      solTablist.setAttribute('aria-orientation', solQuery.matches ? 'horizontal' : 'vertical');
    };
    syncOrientation();
    onMediaChange(solQuery, syncOrientation);

    const indexBySlug = (slug) => solPanels.findIndex((panel) => panel.dataset.slug === slug || panel.id === slug);

    function keepTabVisible(tab) {
      if (solTablist.scrollWidth <= solTablist.clientWidth + 4) return;
      const left = tab.offsetLeft - solTablist.offsetLeft - 16;
      solTablist.scrollTo({ left: Math.max(0, left), behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    }

    function activateService(index, focusTab, updateHash = false) {
      if (index < 0 || index >= solPanels.length) return;
      solTabs.forEach((tab, i) => {
        const active = i === index;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.tabIndex = active ? 0 : -1;
        if (active && focusTab) tab.focus();
      });
      solPanels.forEach((panel, i) => { panel.hidden = i !== index; });
      const panel = solPanels[index];
      if (updateHash && history.replaceState) {
        const slug = panel.dataset.slug || panel.id;
        if (slug) history.replaceState(null, '', `#${slug}`);
      }
      keepTabVisible(solTabs[index]);
    }

    function scrollToSolutions() {
      if (!solSection) return;
      const top = solSection.getBoundingClientRect().top + window.scrollY - 84;
      window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
    }

    function openBySlug(slug, scroll) {
      const index = indexBySlug(slug);
      if (index === -1) return false;
      activateService(index, false);
      if (scroll) {
        window.requestAnimationFrame(scrollToSolutions);
        window.setTimeout(scrollToSolutions, 60);
      }
      return true;
    }

    solTabs.forEach((tab, i) => {
      tab.addEventListener('click', () => activateService(i, false, true));
      tab.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (i + 1) % solTabs.length;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (i - 1 + solTabs.length) % solTabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = solTabs.length - 1;
        if (next === null) return;
        e.preventDefault();
        activateService(next, true, true);
      });
    });

    const currentSlug = () => {
      try { return decodeURIComponent(location.hash.replace(/^#/, '')); }
      catch (err) { return location.hash.replace(/^#/, ''); }
    };

    if (indexBySlug(currentSlug()) !== -1) openBySlug(currentSlug(), true);
    window.addEventListener('hashchange', () => {
      if (indexBySlug(currentSlug()) !== -1) openBySlug(currentSlug(), true);
    });
  }
  initSolutions();

  /* ============================== Форма: подстановка направления ============================== */

  const form = $('#auditForm');
  const serviceSelect = $('#fService');

  function setFormService(name) {
    if (!serviceSelect || !name) return;
    const option = Array.from(serviceSelect.options).find((opt) => opt.value === name);
    if (!option) return;
    serviceSelect.value = name;
    const field = serviceSelect.closest('.field');
    if (field) {
      field.classList.remove('is-prefilled');
      void field.offsetWidth;
      field.classList.add('is-prefilled');
    }
  }

  doc.addEventListener('click', (e) => {
    const fill = e.target.closest('[data-service-fill]');
    if (fill) setFormService(fill.dataset.serviceFill);
  });

  if (serviceSelect) {
    const requested = new URLSearchParams(location.search).get('service');
    if (requested && SERVICES[requested]) setFormService(SERVICES[requested]);
  }

  /* ============================== Кейсы: данные ============================== */

  const CASES = {
    port: {
      cat: 'Порт и флот',
      img: 'assets/case-port.webp',
      imgAlt: 'Ночной контейнерный порт: краны и огни на горизонте',
      title: 'Балтийский портовый терминал',
      lead: 'Пересобрали охрану терминала в единый контур: от контроля допуска на въезде до наблюдения за акваторией и досмотра судов.',
      metrics: [
        { v: '−87%', l: 'нарушений периметра' },
        { v: '3 мин 40 с', l: 'средняя реакция на сигнал' },
        { v: '0', l: 'простоев терминала из-за охраны' }
      ],
      task: 'Терминал работал с четырьмя подрядчиками: посты, камеры и досмотр не были связаны между собой. Нарушения периметра фиксировались с задержкой, а простой транспорта на КПП доходил до 40 минут в пиковые смены.',
      solution: 'Провели аудит процессов и зон, объединили КПП, патрули и видеонаблюдение в одном регламенте. Внедрили электронный допуск и управление очередью транспорта, добавили пост наблюдения за акваторией и отработали совместные действия с портовыми службами.',
      result: 'За девять месяцев число несанкционированных проходов снизилось на 87%, средняя реакция на сигнал сократилась до 3 минут 40 секунд. Ни одна смена не останавливала работу терминала из-за охраны.',
      service: 'Морская и портовая безопасность'
    },
    fleet: {
      cat: 'Порт и флот',
      img: 'assets/case-fleet.webp',
      imgAlt: 'Два судна в штормовом море',
      title: 'Сухогрузный флот в сложных водах',
      lead: 'Связали суда и береговой офис в одну систему: судовые процедуры, связь со штабом и сопровождение в сложных районах.',
      metrics: [
        { v: '12', l: 'судов под единым регламентом' },
        { v: '0', l: 'потерь груза за 11 месяцев' },
        { v: '−64%', l: 'страховых инцидентов' }
      ],
      task: 'Суда ходили по разным маршрутам, и каждый капитан трактовал требования безопасности по-своему. Береговой офис узнавал о происшествиях постфактум, а страховщик фиксировал рост мелких инцидентов.',
      solution: 'Разработали единый судовой регламент и чек-листы для 12 судов, обучили экипажи и подключили капитанов к оперативному штабу. На сложных участках добавили сопровождение и предрейсовый контроль готовности.',
      result: 'За 11 месяцев — ни одной потери груза. Количество страховых инцидентов снизилось на 64%, а отчётность для страховщика и фрахтователей теперь собирается из данных штаба.',
      service: 'Морская и портовая безопасность'
    },
    clinics: {
      cat: 'Объекты',
      img: 'assets/case-bldg.webp',
      imgAlt: 'Ночной фасад медицинского центра с освещёнными окнами',
      title: 'Сеть клиник в трёх городах',
      lead: 'Собрали распределённую сеть клиник в один диспетчерский контур с едиными стандартами для всех городов.',
      metrics: [
        { v: '23', l: 'объекта в одном контуре' },
        { v: '5 мин', l: 'среднее прибытие группы' },
        { v: '−72%', l: 'ложных выездов' }
      ],
      task: 'У каждой клиники была своя охрана и своя реакция на тревоги. Пациенты и персонал жаловались на грубый пропускной режим, а служба безопасности не видела общей картины по сети.',
      solution: 'Внедрили единый стандарт постов и вежливого пропуска посетителей, подключили тревожные кнопки к штабу и настроили видеоаналитику, чтобы отсекать ложные срабатывания до выезда группы.',
      result: 'Среднее прибытие группы сократилось до 5 минут, количество ложных выездов упало на 72%. Сеть получила один ежемесячный отчёт по всем 23 объектам.',
      service: 'Физическая охрана объектов'
    },
    plant: {
      cat: 'Объекты',
      img: 'assets/case-plant.webp',
      imgAlt: 'Промышленная площадка с освещёнными технологическими установками',
      title: 'Промышленный холдинг: периметр без слепых зон',
      lead: 'Перестроили охрану промышленных площадок так, чтобы посты, доступ и аналитика работали на опережение.',
      metrics: [
        { v: '3', l: 'объекта в одном контуре' },
        { v: '−58%', l: 'нарушений регламента' },
        { v: '98,6%', l: 'подтверждённых тревог' }
      ],
      task: 'На двух заводах и складе действовали разные правила доступа. Подрядчики и транспорт оформлялись вручную, а обходы не покрывали удалённые участки периметра.',
      solution: 'Провели обследование территории, расставили посты и маршруты патрулирования, внедрили единый электронный допуск для сотрудников и подрядчиков. Видеоаналитика контролирует периметр и опасные зоны круглосуточно.',
      result: 'Нарушений регламента стало меньше на 58%, доля подтверждённых тревог выросла до 98,6%. Служба безопасности холдинга видит все объекты на одной панели.',
      service: 'Физическая охрана объектов'
    },
    truck: {
      cat: 'Логистика',
      img: 'assets/case-truck.webp',
      imgAlt: 'Магистральный грузовик с полуприцепом на трассе',
      title: 'Дальнемагистральные рейсы',
      lead: 'Взяли под контроль дальние рейсы: проверка водителей, трекинг, связь со штабом и сопровождение на рискованных участках.',
      metrics: [
        { v: '40', l: 'фур под сопровождением' },
        { v: '−41%', l: 'потерь при перевозке' },
        { v: '100%', l: 'рейсов с трекингом' }
      ],
      task: 'Перевозчик терял грузы на трассе и не мог быстро подтвердить, где и когда произошёл инцидент. Клиенты требовали прозрачности, а диспетчеры работали в мессенджерах.',
      solution: 'Внедрили чек-лист проверки водителей и транспорта перед рейсом, подключили трекинг и тревожную связь со штабом. На сложных участках маршрута организовали сопровождение экипажами.',
      result: 'Потери при перевозке снизились на 41%, каждый рейс подтверждён данными трекинга. Диспетчеры и клиенты видят статус груза в одном окне.',
      service: 'Мониторинг и реагирование 24/7'
    },
    digital: {
      cat: 'Цифра',
      img: 'assets/case-cyber.webp',
      imgAlt: 'Серверные стойки с синей подсветкой в дата-центре',
      title: 'Цифровой контур ритейлера',
      lead: 'Объединили корпоративную ИБ и физическую охрану в одном контуре: теперь штаб видит и сигнал турникета, и подозрительную активность в сети.',
      metrics: [
        { v: '1 800', l: 'рабочих мест' },
        { v: '46', l: 'инцидентов закрыто за год' },
        { v: '9 мин', l: 'среднее время реакции' }
      ],
      task: 'После серии фишинговых атак компания не понимала, какие учётные записи скомпрометированы и у кого есть избыточные права. Реакция на инциденты занимала часы, а отчётность собиралась вручную.',
      solution: 'Провели аудит доступов и сегментировали сеть, запустили мониторинг SOC 24/7 и сценарии реагирования. Сотрудников обучили распознавать фишинг, а события ИБ связали с физическим доступом в офисы и на склады.',
      result: 'За первый год закрыто 46 инцидентов, среднее время реакции сократилось до 9 минут. Ни одна успешная атака не привела к утечке данных.',
      service: 'Корпоративная и цифровая безопасность'
    }
  };

  /* ============================== Кейсы: фильтр и диалог ============================== */

  const casesGrid = $('#casesGrid');
  const caseDialog = $('#caseDialog');

  if (casesGrid) {
    const filterBtns = $$('.chip[data-filter]');
    const caseCards = $$('.case', casesGrid);
    const casesStatus = $('#casesStatus');
    const casesEmpty = $('#casesEmpty');

    const plural = (n, one, few, many) => {
      const mod10 = n % 10;
      const mod100 = n % 100;
      if (mod10 === 1 && mod100 !== 11) return one;
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
      return many;
    };

    const applyFilter = (filter) => {
      filterBtns.forEach((btn) => {
        const active = btn.dataset.filter === filter;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      let visible = 0;
      caseCards.forEach((card) => {
        const show = filter === 'all' || card.dataset.cat === filter;
        card.hidden = !show;
        if (show) {
          visible += 1;
          card.classList.add('is-in');
        }
      });
      if (casesEmpty) casesEmpty.hidden = visible !== 0;
      if (casesStatus) casesStatus.textContent = `Показано ${visible} ${plural(visible, 'кейс', 'кейса', 'кейсов')}`;
    };

    filterBtns.forEach((btn) => btn.addEventListener('click', () => applyFilter(btn.dataset.filter)));
    $$('[data-filter-reset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyFilter('all');
        if (filterBtns[0]) filterBtns[0].focus();
      });
    });

    if (caseDialog) {
      const dialogInner = $('.case-dialog__inner', caseDialog);
      const dialogCta = $('#caseDialogCta');
      let lastCaseOpener = null;

      const openCase = (id, opener) => {
        const data = CASES[id];
        if (!data) return;
        lastCaseOpener = opener || doc.activeElement;
        $('#caseDialogImg').src = data.img;
        $('#caseDialogImg').alt = data.imgAlt;
        $('#caseDialogCat').textContent = data.cat;
        $('#caseDialogTitle').textContent = data.title;
        $('#caseDialogLead').textContent = data.lead;
        $('#caseDialogTask').textContent = data.task;
        $('#caseDialogSolution').textContent = data.solution;
        $('#caseDialogResult').textContent = data.result;
        const metrics = $('#caseDialogMetrics');
        metrics.textContent = '';
        data.metrics.forEach((item) => {
          const row = doc.createElement('div');
          const dt = doc.createElement('dt');
          const dd = doc.createElement('dd');
          dd.textContent = item.v;
          dt.textContent = item.l;
          row.append(dt, dd);
          metrics.append(row);
        });
        if (dialogCta) {
          const slug = slugByService(data.service);
          dialogCta.setAttribute('href', `contacts.html${slug ? `?service=${slug}` : ''}#zayavka`);
          dialogCta.dataset.case = id;
        }
        if (typeof caseDialog.showModal === 'function') {
          if (dialogInner) dialogInner.scrollTop = 0;
          if (!caseDialog.open) caseDialog.showModal();
          doc.body.classList.add('is-locked');
        }
      };

      const closeCase = () => {
        if (typeof caseDialog.close === 'function' && caseDialog.open) caseDialog.close();
      };

      caseDialog.addEventListener('click', (e) => {
        if (e.target === caseDialog) closeCase();
      });
      const closeBtn = $('[data-dialog-close]', caseDialog);
      if (closeBtn) closeBtn.addEventListener('click', closeCase);
      caseDialog.addEventListener('close', () => {
        doc.body.classList.remove('is-locked');
        if (/^#case-/.test(location.hash) && history.replaceState) {
          history.replaceState(null, '', location.pathname + location.search);
        }
        if (lastCaseOpener && typeof lastCaseOpener.focus === 'function') {
          lastCaseOpener.focus({ preventScroll: true });
        }
      });

      caseCards.forEach((card) => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('button, a')) return;
          const btn = $('[data-case-open]', card);
          openCase(card.dataset.case, btn || card);
        });
      });
      $$('[data-case-open]').forEach((btn) => {
        btn.addEventListener('click', () => openCase(btn.dataset.caseOpen, btn));
      });

      const openFromHash = () => {
        const match = /^#case-([\w-]+)$/.exec(location.hash);
        if (match && CASES[match[1]]) {
          applyFilter('all');
          openCase(match[1], null);
        }
      };
      openFromHash();
      window.addEventListener('hashchange', openFromHash);
    }
  }

  /* ============================== Шкала обстановки ============================== */

  const consoleEl = $('#threatConsole') || $('#console');

  if (consoleEl) {
    const threatTabs = $$('.threat-tab', consoleEl);
    const threatPanel = $('#threatPanel');
    const seaLayers = [
      { el: $('#seaBack'), base: 176, amp: 36, freq: 0.8, phase: 0.0 },
      { el: $('#seaMid'), base: 196, amp: 30, freq: 1.05, phase: 2.1 },
      { el: $('#seaFront'), base: 216, amp: 27, freq: 1.3, phase: 4.2 }
    ];
    const THREATS = {
      calm: {
        name: 'Штиль', scale: '1 балл по Бофорту',
        desc: 'Плановое дежурство и профилактика. Штаб ведёт мониторинг, группы работают по графику, отчётность — раз в месяц.',
        reaction: 'до 15 минут', groups: 'по графику', mode: 'Штатный',
        wave: { amp: 0.22, freq: 1.05, skew: 0.06, phase: 0.0 }
      },
      swell: {
        name: 'Волнение', scale: '4 балла по Бофорту',
        desc: 'Усиленный контроль периметра: дополнительные обходы, проверка подрядчиков и готовность первой группы к выезду.',
        reaction: 'до 8 минут', groups: '1 группа в готовности', mode: 'Усиленный',
        wave: { amp: 0.5, freq: 1.28, skew: 0.22, phase: 0.6 }
      },
      storm: {
        name: 'Шторм', scale: '7 баллов по Бофорту',
        desc: 'Мобилизация смен, непрерывный видеоконтроль и приоритет флоту и порту. Штаб переходит на усиленную линию связи.',
        reaction: 'от 4 минут', groups: '2 группы на выезде', mode: 'Повышенный',
        wave: { amp: 0.86, freq: 1.6, skew: 0.46, phase: 1.1 }
      },
      hurricane: {
        name: 'Ураган', scale: '10 баллов по Бофорту',
        desc: 'Чрезвычайный протокол: штаб на прямой линии с объектом, резервные смены, эскалация решений за 60 секунд.',
        reaction: 'до 60 секунд', groups: 'Все группы + резерв', mode: 'Чрезвычайный',
        wave: { amp: 1.16, freq: 1.95, skew: 0.72, phase: 1.7 }
      }
    };

    let wave = { ...THREATS.storm.wave };
    let waveRaf = 0;

    const wavePoints = (layer, p) => {
      const pts = [];
      for (let x = -24; x <= 1030; x += 8) {
        const u = (x / 1000) * Math.PI * 2;
        const v = Math.sin(u * p.freq * layer.freq + layer.phase + p.phase) * 0.62
          + Math.sin(u * p.freq * layer.freq * 1.9 + layer.phase * 1.7 + p.phase * 1.6) * 0.24
          + Math.sin(u * p.freq * layer.freq * 0.52 + 0.6) * p.skew * 0.5;
        const amp = layer.amp * p.amp;
        pts.push(`${x} ${(layer.base - amp * (0.35 + v)).toFixed(1)}`);
      }
      return `M${pts.join(' L')} L1030 260 L-24 260 Z`;
    };

    const renderWave = () => {
      seaLayers.forEach((layer) => {
        if (layer.el) layer.el.setAttribute('d', wavePoints(layer, wave));
      });
    };

    const setWave = (target, animate) => {
      window.cancelAnimationFrame(waveRaf);
      if (!animate || reduceMotion.matches) {
        wave = { ...target };
        renderWave();
        return;
      }
      const from = { ...wave };
      const start = performance.now();
      const duration = 750;
      const frame = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const e = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
        wave = {
          amp: from.amp + (target.amp - from.amp) * e,
          freq: from.freq + (target.freq - from.freq) * e,
          skew: from.skew + (target.skew - from.skew) * e,
          phase: from.phase + (target.phase - from.phase) * e
        };
        renderWave();
        if (t < 1) waveRaf = window.requestAnimationFrame(frame);
      };
      waveRaf = window.requestAnimationFrame(frame);
    };

    const threatName = $('#threatName');
    const threatScale = $('#threatScale');
    const threatDesc = $('#threatDesc');
    const threatReaction = $('#threatReaction');
    const threatGroups = $('#threatGroups');
    const threatMode = $('#threatMode');

    const setThreat = (level, focusTab) => {
      const data = THREATS[level];
      if (!data) return;
      consoleEl.dataset.level = level;
      threatTabs.forEach((tab) => {
        const active = tab.dataset.level === level;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.tabIndex = active ? 0 : -1;
        if (active) {
          if (threatPanel) threatPanel.setAttribute('aria-labelledby', tab.id);
          if (focusTab) tab.focus();
        }
      });
      if (threatName) threatName.textContent = data.name;
      if (threatScale) threatScale.textContent = data.scale;
      if (threatDesc) threatDesc.textContent = data.desc;
      if (threatReaction) threatReaction.textContent = data.reaction;
      if (threatGroups) threatGroups.textContent = data.groups;
      if (threatMode) threatMode.textContent = data.mode;
      setWave(data.wave, true);
    };

    threatTabs.forEach((tab, i) => {
      tab.addEventListener('click', () => setThreat(tab.dataset.level, false));
      tab.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % threatTabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + threatTabs.length) % threatTabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = threatTabs.length - 1;
        if (next === null) return;
        e.preventDefault();
        setThreat(threatTabs[next].dataset.level, true);
      });
    });

    renderWave();

    /* Медленный «живой» дрейф волн, когда консоль видна на экране */
    if ('IntersectionObserver' in window) {
      const drift = $('.sea__drift', consoleEl);
      if (drift) {
        const toggleDrift = (playing) => {
          drift.style.animationPlayState = playing && !reduceMotion.matches ? 'running' : 'paused';
        };
        const consoleObserver = new IntersectionObserver((entries) => {
          entries.forEach((entry) => toggleDrift(entry.isIntersecting));
        }, { threshold: 0.15 });
        consoleObserver.observe(consoleEl);
      }
    }
  }

  /* ============================== Форма записи на аудит ============================== */

  if (form) {
    const successPanel = $('#formSuccess');
    const successText = $('#formSuccessText');
    const submitBtn = $('#formSubmit');
    const nameInput = $('#fName');
    const contactInput = $('#fContact');
    const consentInput = $('#fConsent');
    const resetBtn = $('#formReset');
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    const phoneCharsRe = /^[+\d\s()\-]+$/;
    let sending = false;

    function setFieldError(input, message) {
      const field = input.closest('.field');
      const errorEl = doc.getElementById(input.getAttribute('aria-describedby'));
      const valid = !message;
      if (field) field.classList.toggle('is-invalid', !valid);
      input.setAttribute('aria-invalid', valid ? 'false' : 'true');
      if (errorEl) {
        errorEl.hidden = valid;
        const textEl = errorEl.querySelector('span');
        if (textEl) textEl.textContent = message || '';
      }
      return valid;
    }

    const validateName = () => {
      const value = nameInput.value.trim();
      if (value.length < 2) return setFieldError(nameInput, 'Укажите имя — хотя бы две буквы, чтобы знать, как к вам обращаться.');
      if (value.length > 60) return setFieldError(nameInput, 'Слишком длинное имя — сократите до 60 символов.');
      return setFieldError(nameInput, '');
    };

    const validateContact = () => {
      const value = contactInput.value.trim();
      if (!value) return setFieldError(contactInput, 'Оставьте телефон или email — иначе мы не сможем ответить.');
      const digits = value.replace(/\D/g, '');
      const isEmail = emailRe.test(value);
      const isPhone = phoneCharsRe.test(value) && digits.length >= 10 && digits.length <= 15;
      if (!isEmail && !isPhone) {
        return setFieldError(contactInput, 'Проверьте формат: например, +7 900 000-00-00 или name@company.ru.');
      }
      return setFieldError(contactInput, '');
    };

    const validateConsent = () => {
      if (!consentInput.checked) {
        return setFieldError(consentInput, 'Нужно согласие на обработку данных — без него мы не можем принять заявку.');
      }
      return setFieldError(consentInput, '');
    };

    nameInput.addEventListener('input', () => {
      if (nameInput.getAttribute('aria-invalid') === 'true') validateName();
    });
    nameInput.addEventListener('blur', () => {
      if (nameInput.value.trim()) validateName();
    });
    contactInput.addEventListener('input', () => {
      if (contactInput.getAttribute('aria-invalid') === 'true') validateContact();
    });
    contactInput.addEventListener('blur', () => {
      if (contactInput.value.trim()) validateContact();
    });
    consentInput.addEventListener('change', () => {
      if (consentInput.getAttribute('aria-invalid') === 'true' || consentInput.checked) validateConsent();
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (sending) return;
      const checks = [validateName(), validateContact(), validateConsent()];
      const firstInvalid = checks.indexOf(false);
      if (firstInvalid !== -1) {
        [nameInput, contactInput, consentInput][firstInvalid].focus();
        return;
      }
      sending = true;
      form.classList.add('is-sending');
      submitBtn.disabled = true;
      submitBtn.setAttribute('aria-busy', 'true');
      const firstName = nameInput.value.trim().replace(/\s+/g, ' ').slice(0, 60);
      /* Демо-режим: данные никуда не отправляются. Здесь подключается ваш backend или CRM. */
      window.setTimeout(() => {
        sending = false;
        form.classList.remove('is-sending');
        submitBtn.disabled = false;
        submitBtn.removeAttribute('aria-busy');
        if (successText) successText.textContent = `Спасибо, ${firstName}! Свяжемся с вами в течение одного рабочего дня, чтобы уточнить детали и согласовать время экспресс-аудита.`;
        form.hidden = true;
        successPanel.hidden = false;
        successPanel.focus({ preventScroll: true });
      }, 900);
    });

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        form.reset();
        sending = false;
        form.classList.remove('is-sending');
        submitBtn.disabled = false;
        submitBtn.removeAttribute('aria-busy');
        setFieldError(nameInput, '');
        setFieldError(contactInput, '');
        setFieldError(consentInput, '');
        successPanel.hidden = true;
        form.hidden = false;
        nameInput.focus();
      });
    }
  }

  /* ============================== Год в подвале ============================== */

  $$('[data-year]').forEach((el) => { el.textContent = String(new Date().getFullYear()); });
})();

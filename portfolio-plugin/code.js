// Parth Gohel · Portfolio & Resume builder
// Run inside Figma: Plugins > Development > Import plugin from manifest...
// Builds a "Components" page (interactive variants) and a "Portfolio" page
// (1440 px one-page site wired up as a clickable prototype).

(async () => {
  try {
    // ------------------------------------------------------------ tokens
    const hex = (h) => ({
      r: parseInt(h.slice(0, 2), 16) / 255,
      g: parseInt(h.slice(2, 4), 16) / 255,
      b: parseInt(h.slice(4, 6), 16) / 255,
    });
    const C = {
      bg: hex('F4F1EA'),
      paper: hex('FBF9F4'),
      ink: hex('141414'),
      accent: hex('FF5B1F'),
      muted: hex('6B6760'),
      line: hex('DDD8CE'),
      white: hex('FFFFFF'),
      darkMuted: hex('A39E94'),
      darkLine: hex('34312D'),
    };
    const solid = (c, o) => [o == null ? { type: 'SOLID', color: c } : { type: 'SOLID', color: c, opacity: o }];

    async function pick(list) {
      for (const f of list) {
        try { await figma.loadFontAsync(f); return f; } catch (e) { /* try next */ }
      }
      throw new Error('None of these fonts are available: ' + list.map((f) => f.family).join(', '));
    }
    const F = {
      serif: await pick([{ family: 'Instrument Serif', style: 'Regular' }, { family: 'Playfair Display', style: 'Regular' }, { family: 'Inter', style: 'Regular' }]),
      serifIt: await pick([{ family: 'Instrument Serif', style: 'Italic' }, { family: 'Playfair Display', style: 'Italic' }, { family: 'Inter', style: 'Italic' }]),
      body: await pick([{ family: 'Inter', style: 'Regular' }]),
      med: await pick([{ family: 'Inter', style: 'Medium' }]),
      semi: await pick([{ family: 'Inter', style: 'Semi Bold' }, { family: 'Inter', style: 'Medium' }]),
      mono: await pick([{ family: 'Space Grotesk', style: 'Medium' }, { family: 'Inter', style: 'Medium' }]),
    };

    // ------------------------------------------------------------ helpers
    function T(str, font, size, color, o = {}) {
      const t = figma.createText();
      t.fontName = font;
      t.characters = str;
      t.fontSize = size;
      t.fills = solid(color);
      t.lineHeight = o.lh ? { unit: 'PERCENT', value: o.lh } : { unit: 'AUTO' };
      if (o.ls != null) t.letterSpacing = { unit: 'PERCENT', value: o.ls };
      if (o.upper) t.textCase = 'UPPER';
      if (o.align) t.textAlignHorizontal = o.align;
      if (o.w) { t.resize(o.w, t.height); t.textAutoResize = 'HEIGHT'; }
      if (o.opacity != null) t.opacity = o.opacity;
      t.name = o.name || str.replace(/\n/g, ' ').slice(0, 32);
      return t;
    }

    function AL(dir, o = {}) {
      const f = figma.createFrame();
      f.name = o.name || 'Group';
      f.layoutMode = dir;
      f.fills = o.fill ? solid(o.fill, o.fillOpacity) : [];
      f.clipsContent = !!o.clip;
      f.itemSpacing = o.gap || 0;
      const p = o.pad || [0, 0, 0, 0];
      f.paddingTop = p[0]; f.paddingRight = p[1]; f.paddingBottom = p[2]; f.paddingLeft = p[3];
      if (o.radius) f.cornerRadius = o.radius;
      if (o.stroke) { f.strokes = solid(o.stroke); f.strokeWeight = o.strokeW || 1; f.strokeAlign = 'INSIDE'; }
      if (o.w || o.h) f.resize(o.w || 10, o.h || 10);
      const fixW = !!o.w, fixH = !!o.h;
      f.primaryAxisSizingMode = (dir === 'HORIZONTAL' ? fixW : fixH) ? 'FIXED' : 'AUTO';
      f.counterAxisSizingMode = (dir === 'HORIZONTAL' ? fixH : fixW) ? 'FIXED' : 'AUTO';
      f.primaryAxisAlignItems = o.justify || 'MIN';
      f.counterAxisAlignItems = o.align || 'MIN';
      return f;
    }

    function add(parent, child, fill) {
      parent.appendChild(child);
      if (fill && fill.includes('H')) child.layoutSizingHorizontal = 'FILL';
      if (fill && fill.includes('V')) child.layoutSizingVertical = 'FILL';
      return child;
    }

    function border(f, side, color) {
      f.strokes = solid(color);
      f.strokeAlign = 'INSIDE';
      f.strokeTopWeight = side === 'top' ? 1 : 0;
      f.strokeBottomWeight = side === 'bottom' ? 1 : 0;
      f.strokeLeftWeight = 0;
      f.strokeRightWeight = 0;
    }

    function setText(inst, name, str) {
      const t = inst.findOne((n) => n.type === 'TEXT' && n.name === name);
      if (t) t.characters = str;
      return t;
    }

    const smart = (easing = 'EASE_OUT', d = 0.25) => ({ type: 'SMART_ANIMATE', easing: { type: easing }, duration: d });
    const hoverReaction = (to) => ({
      trigger: { type: 'ON_HOVER' },
      actions: [{ type: 'NODE', destinationId: to.id, navigation: 'CHANGE_TO', transition: smart() }],
    });
    const scrollReaction = (target) => ({
      trigger: { type: 'ON_CLICK' },
      actions: [{ type: 'NODE', destinationId: target.id, navigation: 'SCROLL_TO', transition: smart('EASE_IN_AND_OUT', 0.6) }],
    });
    const urlReaction = (url) => ({
      trigger: { type: 'ON_CLICK' },
      actions: [{ type: 'URL', url, openInNewTab: true }],
    });
    // Instance keeps its component hover and gains a click.
    async function hoverAndClick(inst, set, click) {
      const hover = set.children.find((c) => c.name.includes('State=Hover') && c.name.replace('State=Hover', '') === inst.mainComponent.name.replace('State=Default', ''));
      const list = [];
      if (hover) list.push(hoverReaction(hover));
      list.push(click);
      await inst.setReactionsAsync(list);
    }

    // ------------------------------------------------------------ pages
    const pageMain = figma.currentPage;
    pageMain.name = 'Portfolio';
    const pageComp = figma.createPage();
    pageComp.name = 'Components';
    let compY = 0;
    function placeSet(set, title) {
      set.name = title;
      set.layoutMode = 'HORIZONTAL';
      set.layoutWrap = 'WRAP';
      set.itemSpacing = 32;
      set.counterAxisSpacing = 32;
      set.paddingTop = set.paddingBottom = set.paddingLeft = set.paddingRight = 32;
      set.primaryAxisSizingMode = 'AUTO';
      set.counterAxisSizingMode = 'AUTO';
      set.counterAxisAlignItems = 'MIN';
      set.fills = solid(C.paper);
      set.cornerRadius = 16;
      set.x = 0;
      set.y = compY;
      compY += set.height + 80;
    }

    // ------------------------------------------------------------ component: Button
    function buildButton(style, state) {
      const hov = state === 'Hover';
      const c = figma.createComponent();
      c.name = `Style=${style}, State=${state}`;
      c.layoutMode = 'HORIZONTAL';
      c.primaryAxisSizingMode = 'AUTO';
      c.counterAxisSizingMode = 'AUTO';
      c.counterAxisAlignItems = 'CENTER';
      c.paddingTop = c.paddingBottom = 18;
      c.paddingLeft = 28;
      c.paddingRight = hov ? 24 : 28;
      c.itemSpacing = hov ? 14 : 10; // arrow nudges right on hover
      c.cornerRadius = 999;
      let bg = null, fg = C.ink, stroke = null;
      if (style === 'Primary') { bg = hov ? C.accent : C.ink; fg = hov ? C.ink : C.bg; }
      if (style === 'Secondary') { bg = hov ? C.ink : null; fg = hov ? C.bg : C.ink; stroke = C.ink; }
      if (style === 'Accent') { bg = hov ? C.bg : C.accent; fg = C.ink; }
      c.fills = bg ? solid(bg) : [];
      if (stroke) { c.strokes = solid(stroke); c.strokeWeight = 1.5; c.strokeAlign = 'INSIDE'; }
      c.appendChild(T('Button', F.med, 16, fg, { name: 'Label' }));
      c.appendChild(T('→', F.med, 16, fg, { name: 'Arrow' }));
      return c;
    }
    const btnVariants = [];
    for (const s of ['Primary', 'Secondary', 'Accent']) for (const st of ['Default', 'Hover']) btnVariants.push(buildButton(s, st));
    const btnSet = figma.combineAsVariants(btnVariants, pageComp);
    placeSet(btnSet, 'Button');
    const btn = (style) => btnSet.children.find((c) => c.name === `Style=${style}, State=Default`);
    for (const s of ['Primary', 'Secondary', 'Accent']) {
      const from = btnSet.children.find((c) => c.name === `Style=${s}, State=Default`);
      const to = btnSet.children.find((c) => c.name === `Style=${s}, State=Hover`);
      await from.setReactionsAsync([hoverReaction(to)]);
    }

    // ------------------------------------------------------------ component: Nav link
    function buildNav(state) {
      const hov = state === 'Hover';
      const c = figma.createComponent();
      c.name = `State=${state}`;
      c.layoutMode = 'VERTICAL';
      c.primaryAxisSizingMode = 'AUTO';
      c.counterAxisSizingMode = 'AUTO';
      c.itemSpacing = 4;
      c.fills = [];
      c.appendChild(T('Link', F.med, 15, hov ? C.accent : C.ink, { name: 'Label' }));
      const u = figma.createRectangle();
      u.name = 'Underline';
      u.resize(20, 1.5);
      u.fills = solid(C.accent);
      u.opacity = hov ? 1 : 0;
      add(c, u, 'H');
      return c;
    }
    const navSet = figma.combineAsVariants([buildNav('Default'), buildNav('Hover')], pageComp);
    placeSet(navSet, 'Nav link');
    await navSet.children[0].setReactionsAsync([hoverReaction(navSet.children[1])]);

    // ------------------------------------------------------------ component: Skill chip
    const chip = figma.createComponent();
    chip.name = 'Skill chip';
    chip.layoutMode = 'HORIZONTAL';
    chip.primaryAxisSizingMode = 'AUTO';
    chip.counterAxisSizingMode = 'AUTO';
    chip.paddingTop = chip.paddingBottom = 10;
    chip.paddingLeft = chip.paddingRight = 18;
    chip.cornerRadius = 999;
    chip.fills = [];
    chip.strokes = solid(C.line);
    chip.strokeWeight = 1;
    chip.strokeAlign = 'INSIDE';
    chip.appendChild(T('Skill', F.med, 15, C.ink, { name: 'Label' }));
    pageComp.appendChild(chip);
    chip.x = 0; chip.y = compY; compY += chip.height + 80;

    // ------------------------------------------------------------ component: Project card
    const CARD_W = 588, COVER_H = 420;
    function buildCard(state) {
      const hov = state === 'Hover';
      const c = figma.createComponent();
      c.name = `State=${state}`;
      c.layoutMode = 'VERTICAL';
      c.fills = [];
      c.itemSpacing = 22;
      c.resize(CARD_W, 10);
      c.primaryAxisSizingMode = 'AUTO';
      c.counterAxisSizingMode = 'FIXED';

      const cover = figma.createFrame();
      cover.name = 'Cover';
      cover.resize(CARD_W, COVER_H);
      cover.cornerRadius = 20;
      cover.clipsContent = true;
      cover.fills = solid(C.ink);
      add(c, cover, 'H');

      const mono = T('AB', F.serif, hov ? 220 : 200, C.bg, { name: 'Monogram', align: 'CENTER', w: CARD_W, lh: 100, ls: -4 });
      cover.appendChild(mono);
      mono.x = 0;
      mono.y = (COVER_H - mono.height) / 2 - (hov ? 10 : 0);
      mono.constraints = { horizontal: 'STRETCH', vertical: 'CENTER' };

      const overlay = figma.createRectangle();
      overlay.name = 'Overlay';
      overlay.resize(CARD_W, COVER_H);
      overlay.fills = solid(C.ink);
      overlay.opacity = hov ? 0.28 : 0;
      cover.appendChild(overlay);
      overlay.constraints = { horizontal: 'SCALE', vertical: 'SCALE' };

      const tag = AL('HORIZONTAL', { name: 'Tag', pad: [8, 14, 8, 14], radius: 999, fill: C.bg, fillOpacity: 0.92 });
      tag.appendChild(T('Category', F.mono, 12, C.ink, { name: 'Tag label', upper: true, ls: 8 }));
      cover.appendChild(tag);
      tag.x = 24; tag.y = 24;

      const view = AL('HORIZONTAL', { name: 'View', pad: [12, 18, 12, 18], radius: 999, fill: C.bg, gap: 8, align: 'CENTER' });
      view.appendChild(T('View project ↗', F.med, 14, C.ink, { name: 'View label' }));
      cover.appendChild(view);
      view.x = 24;
      view.y = COVER_H - 24 - view.height + (hov ? 0 : 12);
      view.opacity = hov ? 1 : 0;

      const info = AL('HORIZONTAL', { name: 'Info', justify: 'SPACE_BETWEEN', align: 'CENTER', gap: 24 });
      add(c, info, 'H');
      const text = AL('VERTICAL', { name: 'Text', gap: 6 });
      add(info, text, 'H');
      const title = T('Project title', F.serif, 34, hov ? C.accent : C.ink, { name: 'Title', ls: -1 });
      add(text, title, 'H');
      title.textAutoResize = 'HEIGHT';
      const meta = T('Client · Category', F.body, 15, C.muted, { name: 'Meta', lh: 150 });
      add(text, meta, 'H');
      meta.textAutoResize = 'HEIGHT';

      const arrowWrap = AL('HORIZONTAL', { name: 'Arrow', w: 52, h: 52, radius: 999, justify: 'CENTER', align: 'CENTER', stroke: hov ? C.accent : C.ink, fill: hov ? C.accent : null });
      arrowWrap.appendChild(T('↗', F.med, 20, hov ? C.white : C.ink, { name: 'Arrow glyph' }));
      info.appendChild(arrowWrap);
      return c;
    }
    const cardSet = figma.combineAsVariants([buildCard('Default'), buildCard('Hover')], pageComp);
    placeSet(cardSet, 'Project card');
    await cardSet.children[0].setReactionsAsync([hoverReaction(cardSet.children[1])]);

    // ------------------------------------------------------------ component: Service row
    const ROW_W = 1200;
    function buildService(state) {
      const hov = state === 'Hover';
      const c = figma.createComponent();
      c.name = `State=${state}`;
      c.layoutMode = 'HORIZONTAL';
      c.resize(ROW_W, 10);
      c.primaryAxisSizingMode = 'FIXED';
      c.counterAxisSizingMode = 'AUTO';
      c.primaryAxisAlignItems = 'SPACE_BETWEEN';
      c.counterAxisAlignItems = 'CENTER';
      c.paddingTop = c.paddingBottom = 34;
      c.paddingLeft = c.paddingRight = hov ? 28 : 0;
      c.fills = hov ? solid(C.paper) : [];
      border(c, 'bottom', C.line);
      c.appendChild(T('01', F.mono, 14, hov ? C.accent : C.muted, { name: 'Index', w: 80 }));
      c.appendChild(T('Service', F.serif, 44, hov ? C.accent : C.ink, { name: 'Name', w: 470, ls: -1 }));
      c.appendChild(T('Short description of the service.', F.body, 17, C.muted, { name: 'Description', w: 440, lh: 155 }));
      c.appendChild(T('→', F.med, 28, hov ? C.accent : C.ink, { name: 'Arrow' }));
      return c;
    }
    const serviceSet = figma.combineAsVariants([buildService('Default'), buildService('Hover')], pageComp);
    placeSet(serviceSet, 'Service row');
    await serviceSet.children[0].setReactionsAsync([hoverReaction(serviceSet.children[1])]);

    // ------------------------------------------------------------ component: Marquee (auto-playing loop)
    const MARQUEE_ITEMS = ['Brand identity', 'Packaging design', 'Pitch decks', 'Social media systems', 'Video production', 'Brand strategy', 'Campaigns'];
    function buildTrack() {
      const track = AL('HORIZONTAL', { name: 'Track', gap: 40, pad: [0, 40, 0, 0], align: 'CENTER' });
      for (const item of MARQUEE_ITEMS) {
        track.appendChild(T(item, F.serif, 36, C.bg, { name: item }));
        track.appendChild(T('✦', F.med, 22, C.accent, { name: 'Star' }));
      }
      return track;
    }
    function buildMarquee(pos) {
      const c = figma.createComponent();
      c.name = `Position=${pos}`;
      c.resize(1440, 88);
      c.fills = solid(C.ink);
      c.clipsContent = true;
      const row = AL('HORIZONTAL', { name: 'Row', align: 'CENTER' });
      row.appendChild(buildTrack());
      row.appendChild(buildTrack());
      c.appendChild(row);
      row.y = (88 - row.height) / 2;
      row.x = pos === 'End' ? -row.children[0].width : 0;
      return c;
    }
    const marqueeSet = figma.combineAsVariants([buildMarquee('Start'), buildMarquee('End')], pageComp);
    placeSet(marqueeSet, 'Marquee');
    {
      const [mStart, mEnd] = [marqueeSet.children[0], marqueeSet.children[1]];
      const loop = async (timeout) => {
        await mStart.setReactionsAsync([{ trigger: { type: 'AFTER_TIMEOUT', timeout }, actions: [{ type: 'NODE', destinationId: mEnd.id, navigation: 'CHANGE_TO', transition: smart('LINEAR', 10) }] }]);
        await mEnd.setReactionsAsync([{ trigger: { type: 'AFTER_TIMEOUT', timeout }, actions: [{ type: 'NODE', destinationId: mStart.id, navigation: 'CHANGE_TO', transition: null }] }]);
      };
      try { await loop(0.001); } catch (e) { await loop(1); }
    }

    // ------------------------------------------------------------ PAGE: wrapper
    const W = 1440, PX = 120;
    const wrap = AL('VERTICAL', { name: 'Parth Gohel · Portfolio (Desktop)', w: W, fill: C.bg });
    pageMain.appendChild(wrap);
    wrap.x = 0; wrap.y = 0;

    function sectionHeader(parent, index, title, aside) {
      const head = AL('HORIZONTAL', { name: 'Header', justify: 'SPACE_BETWEEN', align: 'MAX', gap: 48 });
      add(parent, head, 'H');
      const left = AL('VERTICAL', { name: 'Title', gap: 18 });
      left.appendChild(T(`(${index})  ${title}`, F.mono, 14, C.accent, { name: 'Eyebrow', upper: true, ls: 8 }));
      left.appendChild(T(aside.heading, F.serif, 96, aside.dark ? C.bg : C.ink, { name: 'Heading', lh: 100, ls: -3 }));
      head.appendChild(left);
      if (aside.text) head.appendChild(T(aside.text, F.body, 18, C.muted, { name: 'Intro', w: 420, lh: 155 }));
      return head;
    }

    // ---- Nav
    const nav = AL('HORIZONTAL', { name: 'Nav', pad: [28, PX, 28, PX], justify: 'SPACE_BETWEEN', align: 'CENTER' });
    add(wrap, nav, 'H');
    border(nav, 'bottom', C.line);
    const brand = AL('HORIZONTAL', { name: 'Brand', gap: 12, align: 'CENTER' });
    const mark = AL('HORIZONTAL', { name: 'Mark', w: 44, h: 44, radius: 999, fill: C.ink, justify: 'CENTER', align: 'CENTER' });
    mark.appendChild(T('PG', F.serif, 20, C.bg, { name: 'Initials' }));
    brand.appendChild(mark);
    brand.appendChild(T('Parth Gohel', F.semi, 17, C.ink, { name: 'Name' }));
    nav.appendChild(brand);
    const links = AL('HORIZONTAL', { name: 'Links', gap: 36, align: 'CENTER' });
    nav.appendChild(links);
    const navLinks = [];
    for (const l of ['Work', 'About', 'Services', 'Experience', 'Contact']) {
      const inst = navSet.children[0].createInstance();
      inst.name = `Link / ${l}`;
      setText(inst, 'Label', l);
      links.appendChild(inst);
      navLinks.push([inst, l]);
    }
    const status = AL('HORIZONTAL', { name: 'Status', gap: 10, align: 'CENTER', pad: [10, 16, 10, 16], radius: 999, stroke: C.line });
    const dot = figma.createEllipse();
    dot.name = 'Dot';
    dot.resize(8, 8);
    dot.fills = solid(hex('2BB673'));
    status.appendChild(dot);
    status.appendChild(T('Open to new projects', F.med, 14, C.ink, { name: 'Status label' }));
    nav.appendChild(status);

    // ---- Hero
    const hero = AL('VERTICAL', { name: 'Hero', pad: [112, PX, 96, PX], gap: 56 });
    add(wrap, hero, 'H');
    const eyebrow = AL('HORIZONTAL', { name: 'Eyebrow', gap: 14, align: 'CENTER' });
    const dash = figma.createRectangle();
    dash.resize(40, 1.5);
    dash.fills = solid(C.accent);
    eyebrow.appendChild(dash);
    eyebrow.appendChild(T('Graphic designer · Vadodara, Gujarat', F.mono, 14, C.ink, { upper: true, ls: 8 }));
    hero.appendChild(eyebrow);
    const h1Str = 'Brands, built\nend to end.';
    const h1 = T(h1Str, F.serif, 168, C.ink, { name: 'Headline', lh: 92, ls: -4, w: W - PX * 2 });
    const s = h1Str.indexOf('end to end');
    h1.setRangeFontName(s, h1Str.length, F.serifIt);
    h1.setRangeFills(s, s + 'end to end'.length, solid(C.accent));
    add(hero, h1, 'H');

    const heroRow = AL('HORIZONTAL', { name: 'Intro row', justify: 'SPACE_BETWEEN', align: 'MAX', gap: 48 });
    add(hero, heroRow, 'H');
    heroRow.appendChild(T("I'm Parth Gohel, a graphic designer and brand builder. I shape identities, packaging, pitch decks, social media systems and video for agencies, founders and growing brands.", F.body, 21, C.muted, { name: 'Intro', w: 600, lh: 150 }));
    const ctas = AL('HORIZONTAL', { name: 'CTAs', gap: 12, align: 'CENTER' });
    heroRow.appendChild(ctas);
    const ctaWork = btn('Primary').createInstance();
    setText(ctaWork, 'Label', 'See selected work');
    ctas.appendChild(ctaWork);
    const ctaTalk = btn('Secondary').createInstance();
    setText(ctaTalk, 'Label', 'Get in touch');
    ctas.appendChild(ctaTalk);

    const facts = AL('HORIZONTAL', { name: 'Facts', pad: [28, 0, 0, 0] });
    add(hero, facts, 'H');
    border(facts, 'top', C.line);
    for (const [k, v] of [['Focus', 'Brand identity & packaging'], ['Works as', 'Agency designer + independent'], ['Based in', 'Vadodara, India'], ['Portfolio', 'P-arth.com']]) {
      const col = AL('VERTICAL', { name: k, gap: 8 });
      add(facts, col, 'H');
      col.appendChild(T(k, F.mono, 12, C.muted, { upper: true, ls: 8 }));
      col.appendChild(T(v, F.body, 18, C.ink));
    }

    // ---- Marquee
    const marquee = marqueeSet.children[0].createInstance();
    marquee.name = 'Marquee';
    add(wrap, marquee, 'H');

    // ---- Work
    const work = AL('VERTICAL', { name: 'Work', pad: [128, PX, 128, PX], gap: 64 });
    add(wrap, work, 'H');
    sectionHeader(work, '01', 'Selected work', { heading: 'Selected work', text: 'A few projects across sport, beauty, fashion, media and events. Each one started with a system, not a single post.' });
    const grid = AL('HORIZONTAL', { name: 'Grid', gap: 24 });
    add(work, grid, 'H');
    grid.layoutWrap = 'WRAP';
    grid.counterAxisSpacing = 64;
    const PROJECTS = [
      { mono: 'GP', tag: 'Social system', title: 'Gujarat Panthers', meta: 'Tennis Premier League franchise · Instagram content system', cover: '0E2A47', ink: 'F2C14E' },
      { mono: 'Vx', tag: 'Brand & content', title: 'Velluxia', meta: 'Korean cosmetics brand · Brand, content and analytics', cover: 'F3D9D1', ink: '8A3B2E' },
      { mono: 'Sh', tag: 'Editorial', title: 'Shabdam Magazine', meta: 'Bilingual premium magazine · Full redesign', cover: 'E6DECB', ink: '141414' },
      { mono: 'SC', tag: 'Event identity', title: 'Shakti Circle', meta: 'Navratri 2026, Vadodara · Web, design and promotion', cover: '6E1B35', ink: 'FFB347' },
      { mono: '27', tag: 'Event campaign', title: 'UNLOCK 2027', meta: "New Year's Eve, Surat · Posters and campaign", cover: '141414', ink: 'FF5B1F' },
      { mono: 'TL', tag: 'Social calendar', title: 'Tayt London', meta: 'Ethnic fashion brand · Social media calendar and content', cover: 'CBB89B', ink: '3B2F25' },
    ];
    for (const p of PROJECTS) {
      const card = cardSet.children[0].createInstance();
      card.name = `Project / ${p.title}`;
      grid.appendChild(card);
      const cover = card.findOne((n) => n.name === 'Cover');
      if (cover) cover.fills = solid(hex(p.cover));
      const m = setText(card, 'Monogram', p.mono);
      if (m) m.fills = solid(hex(p.ink));
      setText(card, 'Tag label', p.tag);
      setText(card, 'Title', p.title);
      setText(card, 'Meta', p.meta);
    }

    // ---- About
    const about = AL('VERTICAL', { name: 'About', pad: [128, PX, 128, PX], gap: 64, fill: C.paper });
    add(wrap, about, 'H');
    border(about, 'top', C.line);
    const aboutTop = AL('HORIZONTAL', { name: 'About body', gap: 80 });
    add(about, aboutTop, 'H');
    aboutTop.appendChild(T('(02)  About', F.mono, 14, C.accent, { name: 'Eyebrow', upper: true, ls: 8, w: 240 }));
    const aboutCol = AL('VERTICAL', { name: 'Copy', gap: 40 });
    add(aboutTop, aboutCol, 'H');
    const statement = T('I treat every brief like a brand of its own. Research first, then a system, then the details that make people stop scrolling.', F.serif, 54, C.ink, { name: 'Statement', lh: 112, ls: -2, w: 880 });
    add(aboutCol, statement, 'H');
    const bio = T("By day I'm a graphic designer at KRESTA Softech in Vadodara, handling end to end creative for agency clients: pitch decks, social media systems, branded documents and video. Alongside that I take on independent work focused on packaging, brand identity and brand strategy.", F.body, 19, C.muted, { name: 'Bio', lh: 160, w: 680 });
    aboutCol.appendChild(bio);
    const approach = AL('HORIZONTAL', { name: 'Approach', gap: 24 });
    add(about, approach, 'H');
    for (const [n, h, d] of [
      ['01', 'Listen', 'Understand the business, the audience and what success looks like before opening a design tool.'],
      ['02', 'Systemise', 'Turn the idea into a system: type, colour, grids and templates a team can actually use.'],
      ['03', 'Craft', 'Sweat the details on every touchpoint, from packaging and decks to reels and print.'],
    ]) {
      const card = AL('VERTICAL', { name: `Step ${n}`, gap: 14, pad: [32, 32, 32, 32], radius: 20, fill: C.bg });
      add(approach, card, 'H');
      card.appendChild(T(n, F.mono, 14, C.accent, { ls: 8 }));
      card.appendChild(T(h, F.serif, 36, C.ink, { ls: -1 }));
      const dt = T(d, F.body, 16, C.muted, { lh: 155, w: 300 });
      add(card, dt, 'H');
    }

    // ---- Services
    const services = AL('VERTICAL', { name: 'Services', pad: [128, PX, 128, PX], gap: 56 });
    add(wrap, services, 'H');
    sectionHeader(services, '03', 'Services', { heading: 'What I do', text: 'Brand work from first sketch to final file. Hover a row to see it come alive in the prototype.' });
    const list = AL('VERTICAL', { name: 'List' });
    add(services, list, 'H');
    border(list, 'top', C.line);
    const SERVICES = [
      ['Brand identity', 'Logos, type, colour and guidelines that hold together on every touchpoint.'],
      ['Packaging design', 'Shelf-ready packaging that explains the product at a glance and looks good doing it.'],
      ['Pitch decks & documents', 'Decks, proposals, company profiles and branded documents that move conversations forward.'],
      ['Social media systems', 'Content pillars, templates and calendars that keep a feed consistent week after week.'],
      ['Video & motion', 'Reels, promos and motion graphics cut for the platform they live on.'],
      ['Brand strategy', 'Positioning, voice and messaging, so the design has something true to say.'],
    ];
    SERVICES.forEach(([name, desc], i) => {
      const row = serviceSet.children[0].createInstance();
      row.name = `Service / ${name}`;
      add(list, row, 'H');
      setText(row, 'Index', String(i + 1).padStart(2, '0'));
      setText(row, 'Name', name);
      setText(row, 'Description', desc);
    });

    // ---- Experience (resume)
    const exp = AL('VERTICAL', { name: 'Experience', pad: [128, PX, 128, PX], gap: 56, fill: C.paper });
    add(wrap, exp, 'H');
    border(exp, 'top', C.line);
    const expHead = sectionHeader(exp, '04', 'Experience', { heading: 'Résumé' });
    const dl = btn('Secondary').createInstance();
    setText(dl, 'Label', 'Download résumé (PDF)');
    expHead.appendChild(dl);
    const timeline = AL('VERTICAL', { name: 'Timeline' });
    add(exp, timeline, 'H');
    const JOBS = [
      ['Present', 'Graphic Designer', 'KRESTA Softech Pvt. Ltd. · Vadodara', 'End to end creative and digital work for agency clients across branding, content strategy, performance marketing and document production: pitch decks, social media systems, branded documents and video.'],
      ['Ongoing', 'Freelance Brand & Packaging Designer', 'Upwork · Remote', 'Packaging design, brand identity and brand strategy for independent clients.'],
      ['Ongoing', 'Entrepreneur', 'Independent ventures · Gujarat', 'Running my own business alongside design, which keeps my work grounded in real commercial goals.'],
    ];
    for (const [when, role, org, desc] of JOBS) {
      const row = AL('HORIZONTAL', { name: `Job / ${role}`, gap: 40, pad: [36, 0, 36, 0] });
      add(timeline, row, 'H');
      border(row, 'top', C.line);
      row.appendChild(T(when, F.mono, 14, C.accent, { upper: true, ls: 8, w: 160 }));
      const mid = AL('VERTICAL', { name: 'Role', gap: 8 });
      row.appendChild(mid);
      mid.appendChild(T(role, F.serif, 34, C.ink, { ls: -1, w: 480 }));
      mid.appendChild(T(org, F.body, 16, C.muted, { w: 480 }));
      const d = T(desc, F.body, 17, C.muted, { lh: 160, w: 440 });
      add(row, d, 'H');
    }
    const skills = AL('HORIZONTAL', { name: 'Capabilities', gap: 40, pad: [36, 0, 0, 0] });
    add(exp, skills, 'H');
    border(skills, 'top', C.line);
    skills.appendChild(T('Capabilities', F.mono, 14, C.accent, { upper: true, ls: 8, w: 160 }));
    const chips = AL('HORIZONTAL', { name: 'Chips', gap: 10 });
    add(skills, chips, 'H');
    chips.layoutWrap = 'WRAP';
    chips.counterAxisSpacing = 10;
    for (const sk of ['Brand identity', 'Packaging design', 'Brand strategy', 'Art direction', 'Pitch decks', 'Social media systems', 'Content strategy', 'Video production', 'Print & documents', 'Performance creative']) {
      const ci = chip.createInstance();
      setText(ci, 'Label', sk);
      chips.appendChild(ci);
    }

    // ---- Contact
    const contact = AL('VERTICAL', { name: 'Contact', pad: [140, PX, 56, PX], gap: 88, fill: C.ink });
    add(wrap, contact, 'H');
    contact.appendChild(T('(05)  Contact', F.mono, 14, C.accent, { name: 'Eyebrow', upper: true, ls: 8 }));
    const cStr = 'Have a brand\nto build?\nLet’s talk.';
    const big = T(cStr, F.serif, 150, C.bg, { name: 'Headline', lh: 92, ls: -4, w: W - PX * 2 });
    const ci0 = cStr.indexOf('Let’s talk.');
    big.setRangeFontName(ci0, cStr.length, F.serifIt);
    big.setRangeFills(ci0, cStr.length, solid(C.accent));
    add(contact, big, 'H');
    const cRow = AL('HORIZONTAL', { name: 'Details', align: 'MAX', gap: 48, justify: 'SPACE_BETWEEN' });
    add(contact, cRow, 'H');
    const start = btn('Accent').createInstance();
    setText(start, 'Label', 'Start a project');
    cRow.appendChild(start);
    const details = AL('HORIZONTAL', { name: 'Channels', gap: 64 });
    cRow.appendChild(details);
    const channels = {};
    for (const [k, v] of [['Email', 'your@email.com'], ['Website', 'P-arth.com'], ['Freelance', 'Upwork profile']]) {
      const col = AL('VERTICAL', { name: k, gap: 8 });
      col.appendChild(T(k, F.mono, 12, C.darkMuted, { upper: true, ls: 8 }));
      col.appendChild(T(v, F.body, 22, C.bg, { name: 'Value' }));
      details.appendChild(col);
      channels[k] = col;
    }
    const foot = AL('HORIZONTAL', { name: 'Footer', justify: 'SPACE_BETWEEN', align: 'CENTER', pad: [28, 0, 0, 0] });
    add(contact, foot, 'H');
    border(foot, 'top', C.darkLine);
    foot.appendChild(T('© 2026 Parth Gohel', F.body, 14, C.darkMuted));
    foot.appendChild(T('Designed in Figma', F.body, 14, C.darkMuted));
    const top = T('Back to top ↑', F.med, 14, C.bg, { name: 'Back to top' });
    foot.appendChild(top);

    // ------------------------------------------------------------ prototype wiring
    const SECTIONS = { Work: work, About: about, Services: services, Experience: exp, Contact: contact };
    for (const [inst, l] of navLinks) await hoverAndClick(inst, navSet, scrollReaction(SECTIONS[l]));
    await hoverAndClick(ctaWork, btnSet, scrollReaction(work));
    await hoverAndClick(ctaTalk, btnSet, scrollReaction(contact));
    await hoverAndClick(start, btnSet, scrollReaction(contact));
    await channels.Website.setReactionsAsync([urlReaction('https://p-arth.com')]);
    await top.setReactionsAsync([scrollReaction(nav)]);
    try { pageMain.flowStartingPoints = [{ nodeId: wrap.id, name: 'Portfolio' }]; } catch (e) { /* optional */ }

    figma.viewport.scrollAndZoomIntoView([wrap]);
    figma.closePlugin('Portfolio built. Press Present (▶) to try the prototype.');
  } catch (err) {
    figma.closePlugin('Portfolio builder error: ' + (err && err.message ? err.message : String(err)));
  }
})();

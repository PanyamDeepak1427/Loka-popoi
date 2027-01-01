import { Connection, Screen } from '@/types';

export function buildPreviewSrcDoc(rawHtml: string | undefined, isMobileMode: boolean): string {
  const raw = (rawHtml || '').replace(/<meta[^>]+http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, '');

  const fullDocStyles = `
      <style>
        ${isMobileMode ? 'html, body { height: 100%; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; }' : ''}
        button, a, [role="button"], [data-screen], [data-target], [onclick] {
          cursor: pointer !important;
        }
      </style>
    `;

  if (/<html[\s>]/i.test(raw)) {
    if (/<\/head>/i.test(raw)) {
      return raw.replace(/<\/head>/i, `${fullDocStyles}</head>`);
    }
    return raw.replace(/<body[^>]*>/i, (m) => `${fullDocStyles}${m}`);
  }

  const injectedStyles = `
      <style>
        *, *::before, *::after { box-sizing: border-box; }
        html, body {
          margin: 0;
          padding: 0;
          width: 100%;
          ${isMobileMode ? 'height: 100%; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch;' : 'min-height: 100vh; background: #0f0f0f;'}
        }
        body > * {
          width: 100%;
          ${isMobileMode ? 'min-height: 100%;' : 'min-height: 100vh;'}
        }
        button, a, [role="button"], [data-screen], [data-target], [onclick] {
          cursor: pointer !important;
        }
        ::-webkit-scrollbar { width: 5px; height: 5px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.2); border-radius: 4px; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.35); }
      </style>
    `;

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    ${/\bclass=/.test(raw) ? '<script src="https://cdn.tailwindcss.com"></script>' : ''}
    ${injectedStyles}
  </head>
  <body>
    ${raw || '<div style="display:flex;align-items:center;justify-content:center;height:100%;font-family:system-ui;color:#888;">No content</div>'}
  </body>
</html>`;
}

function findDropdownMenu(trigger: HTMLElement, doc: Document): HTMLElement | null {
  const controlledId = trigger.getAttribute('aria-controls') || trigger.getAttribute('data-target');
  if (controlledId) {
    const id = controlledId.replace(/^#/, '');
    const controlled = doc.getElementById(id);
    if (controlled) return controlled;
  }

  const parent = trigger.parentElement;
  if (!parent) return null;
  return parent.querySelector<HTMLElement>(
    ':scope > ul, :scope > [role="menu"], :scope > [class*="dropdown"], :scope > [class*="submenu"], :scope > [class*="mega"], :scope > div.hidden, :scope > div[class*="opacity-0"], :scope > div[class*="invisible"], :scope > div[class*="absolute"]'
  );
}

function togglePreviewDropdown(trigger: HTMLElement, menu: HTMLElement, win: Window): void {
  const isOpen = menu.dataset.popoiMenuOpen === 'true';
  const hiddenClasses = ['hidden', 'invisible', 'opacity-0', 'pointer-events-none'];

  if (isOpen) {
    menu.hidden = true;
    menu.dataset.popoiMenuOpen = 'false';
    trigger.setAttribute('aria-expanded', 'false');
    return;
  }

  menu.hidden = false;
  hiddenClasses.forEach((className) => menu.classList.remove(className));
  menu.dataset.popoiMenuOpen = 'true';
  trigger.setAttribute('aria-expanded', 'true');

  // Some generated menus use a literal display:none instead of a utility class.
  // Clear that inline value so the menu can use its existing layout styles.
  if (win.getComputedStyle(menu).display === 'none') {
    menu.style.display = 'block';
  }
}

export function bindPreviewIframeEvents(iframe: HTMLIFrameElement): void {
  try {
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc?.body) return;

    // Keep iframe at viewport height so it scrolls naturally and sticky/fixed navbars stay pinned
    iframe.style.height = '100%';

    // Capture-phase click listener so inner stopPropagation() cannot block Preview navigation
    doc.body.addEventListener(
      'click',
      (ev) => {
        const el = ev.target as HTMLElement | null;
        let interactiveEl: HTMLElement | null = null;
        let pointerEl: HTMLElement | null = null;

        let walk: HTMLElement | null = el;
        for (let i = 0; i < 8 && walk && walk !== doc.body; i++) {
          const tag = walk.tagName?.toLowerCase();
          const hasNavAttr =
            walk.hasAttribute('data-screen') ||
            walk.hasAttribute('data-target') ||
            walk.hasAttribute('data-page');
          const isSemanticInteractive =
            tag === 'button' ||
            tag === 'a' ||
            walk.getAttribute('role') === 'button' ||
            Boolean(walk.onclick);

          if (hasNavAttr || isSemanticInteractive) {
            interactiveEl = walk;
            break;
          }

          const style = iframe.contentWindow?.getComputedStyle(walk);
          if (style?.cursor === 'pointer') {
            pointerEl = walk;
          }
          walk = walk.parentElement;
        }

        const targetEl = interactiveEl || pointerEl;
        if (!targetEl) return;

        // Ignore clicks on text inputs/textareas/selects unless they are submit buttons
        const targetTag = targetEl.tagName?.toLowerCase();
        if (targetTag === 'input' && !['submit', 'button'].includes((targetEl as HTMLInputElement).type)) {
          return;
        }

        // Allow in-page dropdown triggers to open/close instead of hijacking them as page navigation
        const isDropdownTrigger =
          !targetEl.hasAttribute('data-screen') &&
          !targetEl.hasAttribute('data-target') &&
          !targetEl.hasAttribute('data-page') &&
          (targetEl.hasAttribute('aria-haspopup') ||
            targetEl.hasAttribute('aria-expanded') ||
            targetEl.hasAttribute('data-bs-toggle') ||
            targetEl.hasAttribute('data-toggle') ||
            Boolean(
              targetEl.closest('nav, header') &&
                targetEl.parentElement?.querySelector(
                  ':scope > ul, :scope > [role="menu"], :scope > [class*="dropdown"], :scope > [class*="submenu"], :scope > [class*="mega"], :scope > div.hidden, :scope > div[class*="opacity-0"], :scope > div[class*="invisible"], :scope > div[class*="absolute"]'
                )
            ));
        if (isDropdownTrigger) {
          const menu = findDropdownMenu(targetEl, doc);
          if (menu) {
            ev.preventDefault();
            ev.stopPropagation();
            togglePreviewDropdown(targetEl, menu, iframe.contentWindow || window);
          }
          return;
        }

        ev.preventDefault();

        const dataScreen =
          targetEl.getAttribute('data-screen') ||
          targetEl.getAttribute('data-target') ||
          targetEl.getAttribute('data-page') ||
          '';
        const dataBack = targetEl.hasAttribute('data-back');
        const ariaLabel = targetEl.getAttribute('aria-label') || '';
        const title = targetEl.getAttribute('title') || '';
        const href = targetEl.getAttribute('href') || '';
        const text = (targetEl.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);

        window.postMessage(
          {
            type: 'PROTOTYPE_CLICK',
            text,
            ariaLabel,
            title,
            href,
            dataScreen,
            dataBack,
            isClickable: true,
          },
          '*'
        );
      },
      true
    );

    // Prevent form submissions from reloading the iframe and route them as CTA clicks
    doc.body.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const form = ev.target as HTMLFormElement | null;
      const submitBtn = form?.querySelector(
        'button[type="submit"], button:not([type]), input[type="submit"]'
      ) as HTMLElement | null;
      const dataScreen = submitBtn?.getAttribute('data-screen') || form?.getAttribute('data-screen') || '';
      const text = (submitBtn?.textContent || 'submit').trim();
      window.postMessage(
        {
          type: 'PROTOTYPE_CLICK',
          text,
          ariaLabel: '',
          title: '',
          href: '',
          dataScreen,
          isClickable: true,
        },
        '*'
      );
    });
  } catch {
    /* cross-origin */
  }
}

export function resolvePrototypeClickTarget(params: {
  data: any;
  currentScreenId: string;
  screens: Screen[];
  connections: Connection[];
  historyLength: number;
}): { action: 'back' } | { action: 'navigate'; targetId: string } | null {
  const { data, currentScreenId, screens, connections, historyLength } = params;
  if (data?.type !== 'PROTOTYPE_CLICK') return null;

  const rawText = (data.text || '').trim();
  const ariaLabel = (data.ariaLabel || '').trim();
  const title = (data.title || '').trim();
  const href = (data.href || '').trim();
  const dataScreen = (data.dataScreen || '').trim();
  const isClickable = Boolean(data.isClickable);

  const clean = (str: string) =>
    str
      .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\u200d\uFE0F]/gu, ' ')
      .replace(/[^\w\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  let hrefPath = '';
  if (href && !href.startsWith('#') && !href.startsWith('javascript:')) {
    try {
      hrefPath = new URL(href, 'https://dummy.local').pathname.replace(/\/+$/, '');
    } catch {
      hrefPath = href.replace(/^[#/]+/, '');
    }
  }

  const candidateStrings = [
    dataScreen,
    ariaLabel,
    title,
    rawText,
    hrefPath,
    href.replace(/^[#/]+/, ''),
  ]
    .filter(Boolean)
    .map((s) => clean(s))
    .filter(Boolean);

  // 1. Explicit Back intent (returns to previous visited page, or parent/home if opened directly)
  const isPureBack =
    Boolean(data.dataBack) ||
    candidateStrings.some(
      (s) => s === 'back' || s === 'previous' || s === 'prev' || s === 'return' || s === 'go back'
    );
  if (isPureBack) {
    if (historyLength > 1) {
      return { action: 'back' };
    }
    const incomingParent = connections.find((c) => c.target === currentScreenId)?.source;
    if (incomingParent) {
      return { action: 'navigate', targetId: incomingParent };
    }
    if (!dataScreen && screens[0] && screens[0].id !== currentScreenId) {
      return { action: 'navigate', targetId: screens[0].id };
    }
  }

  let targetId: string | null = null;
  const currentIndex = screens.findIndex((s) => s.id === currentScreenId);
  const outgoingConns = connections.filter((c) => c.source === currentScreenId);
  const nextScreensFromConns = outgoingConns
    .map((c) => screens.find((s) => s.id === c.target))
    .filter(Boolean) as Screen[];

  // 1.5. Match explicit trigger button label on outgoing connections
  for (const conn of outgoingConns) {
    if (!conn.label?.trim()) continue;
    const lbl = clean(conn.label);
    if (lbl && candidateStrings.some((cand) => cand === lbl || cand.includes(lbl) || lbl.includes(cand))) {
      targetId = conn.target;
      break;
    }
  }

  // 2. Direct data-screen / ID / exact name / cloned URL path match
  if (!targetId && dataScreen) {
    const dsClean = clean(dataScreen);
    const matchById = screens.find(
      (s) =>
        s.id.toLowerCase() === dataScreen.toLowerCase() ||
        clean(s.name) === dsClean ||
        (dsClean.length >= 2 && (clean(s.name).includes(dsClean) || dsClean.includes(clean(s.name))))
    );
    if (matchById) targetId = matchById.id;
  }

  if (!targetId && hrefPath && hrefPath !== '/') {
    const cleanSlug = clean(hrefPath.replace(/\//g, ' '));
    const lastSeg = clean((hrefPath.split('/').filter(Boolean).pop() || '').replace(/[-_]+/g, ' '));
    const matchByUrl = screens.find(
      (s) =>
        s.id !== currentScreenId &&
        ((s.notes && s.notes.includes(hrefPath)) ||
          (cleanSlug.length >= 2 && (clean(s.name) === cleanSlug || clean(s.name).includes(cleanSlug))) ||
          (lastSeg.length >= 2 && (clean(s.name) === lastSeg || clean(s.name).includes(lastSeg))))
    );
    if (matchByUrl) targetId = matchByUrl.id;
  }

  // 3. Match against connected screens first
  if (!targetId) {
    for (const cand of candidateStrings) {
      if (cand.length < 2) continue;
      const matchConn = nextScreensFromConns.find((s) => {
        const sClean = clean(s.name);
        return cand === sClean || cand.includes(sClean) || sClean.includes(cand);
      });
      if (matchConn) {
        targetId = matchConn.id;
        break;
      }
    }
  }

  // 4. Global match against ALL screens
  if (!targetId) {
    for (const cand of candidateStrings) {
      if (cand.length < 2) continue;
      const exactAny = screens.find((s) => s.id !== currentScreenId && clean(s.name) === cand);
      if (exactAny) {
        targetId = exactAny.id;
        break;
      }
      const matchAny = screens.find((s) => {
        if (s.id === currentScreenId) return false;
        const sClean = clean(s.name);
        if (sClean.includes(cand) || cand.includes(sClean)) return true;
        const sWords = sClean.split(' ').filter((w) => w.length > 2);
        const cWords = cand.split(' ').filter((w) => w.length > 2);
        return cWords.some((cw) => sWords.includes(cw));
      });
      if (matchAny) {
        targetId = matchAny.id;
        break;
      }
    }
  }

  // 5. Common app keyword intent mapping
  if (!targetId) {
    const combined = candidateStrings.join(' ');
    const findByKeywords = (kws: string[]) =>
      screens.find((s) => s.id !== currentScreenId && kws.some((kw) => clean(s.name).includes(kw)));

    if (/\b(home|feed|discover|main)\b/.test(combined)) {
      targetId = findByKeywords(['home', 'feed', 'discover', 'dashboard'])?.id || null;
    } else if (/\b(search|explore|find|browse)\b/.test(combined)) {
      targetId = findByKeywords(['search', 'explore', 'browse'])?.id || null;
    } else if (/\b(add|create|new)\b/.test(combined)) {
      targetId = findByKeywords(['add', 'create', 'new'])?.id || null;
    } else if (/\b(history|transactions|activity)\b/.test(combined)) {
      targetId = findByKeywords(['history', 'transaction', 'activity'])?.id || null;
    } else if (/\b(budget|analytics|reports|stats)\b/.test(combined)) {
      targetId = findByKeywords(['budget', 'analytic', 'report'])?.id || null;
    } else if (/\b(library|playlist|collection|favorites)\b/.test(combined)) {
      targetId = findByKeywords(['library', 'playlist', 'collection'])?.id || null;
    } else if (/\b(player|now playing|playing|track)\b/.test(combined)) {
      targetId = findByKeywords(['player', 'playing'])?.id || null;
    } else if (/\b(profile|account|user|setting)\b/.test(combined)) {
      targetId = findByKeywords(['profile', 'account', 'setting'])?.id || null;
    } else if (
      /\b(login|log in|sign in|sign up|signup|register|continue|submit|get started|next|save|confirm|done|proceed|see all|view all)\b/.test(
        combined
      )
    ) {
      if (nextScreensFromConns.length > 0) {
        targetId = nextScreensFromConns[nextScreensFromConns.length - 1].id;
      } else if (currentIndex >= 0 && currentIndex < screens.length - 1) {
        targetId = screens[currentIndex + 1].id;
      }
    }
  }

  // 6. Fallback: if user clicked an interactive button and this screen has outgoing connections
  if (!targetId && nextScreensFromConns.length > 0 && isClickable) {
    targetId = nextScreensFromConns[nextScreensFromConns.length - 1].id;
  }

  return targetId ? { action: 'navigate', targetId } : null;
}

(() => {
  const nav = document.querySelector('.pp-bottom-nav');
  if (!nav) return;

  const mobile = window.matchMedia('(max-width: 749px)');
  const badge = nav.querySelector('.pp-nav-count');
  const accessibleCount = nav.querySelector('.pp-nav-cart-count');
  let requestVersion = 0;

  async function refreshCart() {
    if (!badge || !mobile.matches) return;

    const version = ++requestVersion;
    try {
      const root = window.Shopify?.routes?.root || '/';
      const response = await fetch(root + 'cart.js', { cache: 'no-store' });
      if (!response.ok) return;

      const { item_count: count } = await response.json();
      if (version !== requestVersion || !Number.isInteger(count) || count < 0) return;
      if (accessibleCount.textContent === String(count)) return;

      badge.textContent = count;
      badge.hidden = count === 0;
      accessibleCount.textContent = count;
    } catch {
      // Keep the last known cart count if Shopify is temporarily unreachable.
    }
  }

  if (badge) {
    subscribe(PUB_SUB_EVENTS.cartUpdate, refreshCart);
    window.addEventListener('pageshow', refreshCart);
    mobile.addEventListener('change', refreshCart);
  }

  const links = nav.querySelectorAll('a:not(.pp-nav-whatsapp)');
  const destinations = Array.from(links, (link) => ({ link, url: new URL(link.href) }));

  function updateCurrentLink() {
    const matching = destinations.filter(({ url }) => (
      url.origin === location.origin && url.pathname === location.pathname
    ));
    const current = matching.find(({ url }) => url.hash && url.hash === location.hash)
      || matching.find(({ url }) => !url.hash);

    for (const { link, url } of destinations) {
      if (link === current?.link) {
        link.setAttribute('aria-current', url.hash ? 'location' : 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    }
  }

  window.addEventListener('hashchange', updateCurrentLink);
  updateCurrentLink();
})();

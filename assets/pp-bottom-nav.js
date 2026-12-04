(() => {
 const nav = document.querySelector('.pp-bottom-nav');
 if (!nav) return;
 const badge = nav.querySelector('.pp-nav-count');
 let version = 0;
 async function refresh() {
  if (!badge) return;
  const id = ++version;
  try {
   const response = await fetch(window.Shopify.routes.root + 'cart.js', {credentials:'same-origin',cache:'no-store'});
   if (!response.ok) return;
   const cart = await response.json();
   if (id !== version || !Number.isInteger(cart.item_count)) return;
   badge.textContent = cart.item_count;
   badge.hidden = cart.item_count === 0;
  } catch (_) {}
 }
 if (typeof subscribe === 'function' && typeof PUB_SUB_EVENTS !== 'undefined') subscribe(PUB_SUB_EVENTS.cartUpdate, refresh);
 window.addEventListener('pageshow', refresh);
 function markOffers() {
  const link = nav.querySelector('.pp-nav-offers');
  if (!link) return;
  const target = new URL(link.href);
  if (target.pathname === location.pathname && target.hash && target.hash === location.hash) {
   nav.querySelectorAll('[aria-current]').forEach(el => el.removeAttribute('aria-current'));
   link.setAttribute('aria-current','location');
  } else if (link.getAttribute('aria-current') === 'location') {
   link.removeAttribute('aria-current');
   const home = nav.querySelector('.pp-nav-home');
   if (home && new URL(home.href).pathname === location.pathname) home.setAttribute('aria-current','page');
  }
 }
 window.addEventListener('hashchange', markOffers);
 markOffers();
})();
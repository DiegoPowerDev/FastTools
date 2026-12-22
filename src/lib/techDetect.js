// Detección de tecnologías de una página (estilo Wappalyzer, sin dependencias).
// Mira el HTML, las cabeceras, las cookies, las URLs de scripts/estilos (con
// versión cuando se puede) y, si hace falta, el código de sus bundles JS,
// donde React, Vue, Angular, etc. dejan su firma aunque el HTML no la tenga.

export const TECH_CATEGORIES = [
  { id: "cms", label: "CMS / Plataforma" },
  { id: "framework", label: "Framework frontend" },
  { id: "backend", label: "Backend / Lenguaje" },
  { id: "build", label: "Empaquetador" },
  { id: "css", label: "CSS / UI / Fuentes" },
  { id: "lib", label: "Librerías JS" },
  { id: "analytics", label: "Analítica y marketing" },
  { id: "services", label: "Servicios" },
  { id: "hosting", label: "Hosting / CDN" },
  { id: "server", label: "Servidor web" },
];

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Versión a partir de URLs típicas: lib@1.2.3, /lib/1.2.3/, lib-1.2.3.min.js, lib.js?ver=1.2.3
function versionFromUrls(urls, lib) {
  const l = esc(lib);
  const patterns = [
    new RegExp(`${l}@v?(\\d+(?:\\.\\d+){1,2})`, "i"),
    new RegExp(`/${l}/v?(\\d+(?:\\.\\d+){1,2})/`, "i"),
    new RegExp(`${l}[-.]v?(\\d+(?:\\.\\d+){1,2})(?:[-.](?:min|slim|bundle))*\\.(?:js|css)`, "i"),
    new RegExp(`${l}(?:[-.](?:min|slim|bundle))*\\.(?:js|css)\\?(?:ver|v)=(\\d+(?:\\.\\d+){1,2})`, "i"),
  ];
  for (const u of urls) {
    for (const re of patterns) {
      const m = u.match(re);
      if (m) return m[1];
    }
  }
  return null;
}

const urlHas = (urls, re) => urls.find((u) => re.test(u));

/**
 * Reglas: detect(ctx) => null | { version?, evidence }
 * ctx: { html, $, headers, cookies[{name,value}], scripts[], styles[], generator, bundles }
 */
const RULES = [
  /* ---------- CMS / plataformas ---------- */
  {
    name: "WordPress",
    cat: "cms",
    implies: ["PHP"],
    detect: ({ html, generator }) => {
      const g = generator.match(/WordPress\s*([\d.]+)?/i);
      if (g) return { version: g[1], evidence: "meta generator" };
      if (/\/wp-(?:content|includes)\//.test(html)) return { evidence: "rutas /wp-content/" };
      if (/\/wp-json\//.test(html)) return { evidence: "API /wp-json/" };
      return null;
    },
  },
  { name: "WooCommerce", cat: "cms", implies: ["WordPress"], detect: ({ html }) => (/\/plugins\/woocommerce\/|class="[^"]*\bwoocommerce\b|\bwc-block-/.test(html) ? { evidence: "plugin woocommerce" } : null) },
  { name: "Statamic", cat: "cms", implies: ["Laravel"], detect: ({ headers }) => (/Statamic/i.test(headers.get("x-powered-by") || "") ? { evidence: "x-powered-by" } : null) },
  {
    name: "Elementor",
    cat: "cms",
    implies: ["WordPress"],
    detect: ({ html, generator }) => {
      const g = generator.match(/Elementor\s*([\d.]+)/i);
      if (g) return { version: g[1], evidence: "meta generator" };
      return /elementor-/.test(html) ? { evidence: "clases elementor-" } : null;
    },
  },
  { name: "Divi", cat: "cms", implies: ["WordPress"], detect: ({ html }) => (/\bet_pb_|\/themes\/Divi\//.test(html) ? { evidence: "módulos et_pb_" } : null) },
  {
    name: "Drupal",
    cat: "cms",
    implies: ["PHP"],
    detect: ({ html, headers, generator }) => {
      const g = generator.match(/Drupal\s*([\d.]+)?/i);
      if (g) return { version: g[1], evidence: "meta generator" };
      if (headers.get("x-drupal-cache") || headers.get("x-drupal-dynamic-cache")) return { evidence: "cabecera x-drupal" };
      return /drupalSettings|\/sites\/default\/files\//.test(html) ? { evidence: "drupalSettings" } : null;
    },
  },
  {
    name: "Joomla",
    cat: "cms",
    implies: ["PHP"],
    detect: ({ html, generator }) => {
      if (/Joomla/i.test(generator)) return { evidence: "meta generator" };
      return /\/media\/(?:jui|system)\/js\//.test(html) ? { evidence: "rutas /media/jui/" } : null;
    },
  },
  { name: "Shopify", cat: "cms", detect: ({ html, headers }) => (headers.get("x-shopid") || /cdn\.shopify\.com|Shopify\.theme/.test(html) ? { evidence: "cdn.shopify.com" } : null) },
  { name: "Wix", cat: "cms", detect: ({ html, headers }) => (headers.get("x-wix-request-id") || /static\.wixstatic\.com|wix-bolt/.test(html) ? { evidence: "wixstatic.com" } : null) },
  { name: "Squarespace", cat: "cms", detect: ({ html }) => (/static1\.squarespace\.com|Static\.SQUARESPACE_CONTEXT/.test(html) ? { evidence: "squarespace.com" } : null) },
  { name: "Webflow", cat: "cms", detect: ({ html, generator }) => (/Webflow/i.test(generator) || /data-wf-page|webflow\.js/.test(html) ? { evidence: "data-wf-page" } : null) },
  { name: "Framer", cat: "cms", detect: ({ html, generator }) => (/Framer/i.test(generator) || /framerusercontent\.com/.test(html) ? { evidence: "framerusercontent.com" } : null) },
  { name: "Ghost", cat: "cms", detect: ({ generator }) => { const g = generator.match(/Ghost\s*([\d.]+)?/i); return g ? { version: g[1], evidence: "meta generator" } : null; } },
  { name: "Magento", cat: "cms", implies: ["PHP"], detect: ({ html, headers }) => (headers.get("x-magento-cache-debug") || /Magento_|mage\/cookies|requirejs-config/.test(html) ? { evidence: "módulos Magento_" } : null) },
  { name: "PrestaShop", cat: "cms", implies: ["PHP"], detect: ({ html, generator }) => (/PrestaShop/i.test(generator) || /prestashop/i.test(html) ? { evidence: "prestashop" } : null) },
  { name: "HubSpot CMS", cat: "cms", detect: ({ generator, html }) => (/HubSpot/i.test(generator) || /hs-sites\.com|hubspotusercontent/.test(html) ? { evidence: "hubspotusercontent" } : null) },
  { name: "Blogger", cat: "cms", detect: ({ generator }) => (/Blogger/i.test(generator) ? { evidence: "meta generator" } : null) },
  { name: "Hugo", cat: "cms", detect: ({ generator }) => { const g = generator.match(/Hugo\s*([\d.]+)?/i); return g ? { version: g[1], evidence: "meta generator" } : null; } },
  { name: "Jekyll", cat: "cms", detect: ({ generator }) => { const g = generator.match(/Jekyll\s*v?([\d.]+)?/i); return g ? { version: g[1], evidence: "meta generator" } : null; } },
  { name: "Docusaurus", cat: "cms", implies: ["React"], detect: ({ generator }) => { const g = generator.match(/Docusaurus\s*v?([\d.]+)?/i); return g ? { version: g[1], evidence: "meta generator" } : null; } },

  /* ---------- Frameworks frontend ---------- */
  {
    name: "Next.js",
    cat: "framework",
    implies: ["React"],
    detect: ({ html, $, headers }) => {
      if (/Next\.js/i.test(headers.get("x-powered-by") || "")) return { evidence: "x-powered-by" };
      if ($("#__NEXT_DATA__").length) return { evidence: "__NEXT_DATA__ (Pages Router)" };
      if (/self\.__next_f/.test(html)) return { evidence: "__next_f (App Router)" };
      return /\/_next\/static\//.test(html) ? { evidence: "rutas /_next/static/" } : null;
    },
  },
  { name: "Nuxt", cat: "framework", implies: ["Vue"], detect: ({ html }) => (/window\.__NUXT__|__NUXT_DATA__|\/_nuxt\//.test(html) ? { evidence: "__NUXT__ / _nuxt" } : null) },
  { name: "Gatsby", cat: "framework", implies: ["React"], detect: ({ html, generator }) => { const g = generator.match(/Gatsby\s*([\d.]+)?/i); if (g) return { version: g[1], evidence: "meta generator" }; return /id="___gatsby"/.test(html) ? { evidence: "#___gatsby" } : null; } },
  { name: "Remix", cat: "framework", implies: ["React"], detect: ({ html }) => (/__remixContext|__remixManifest/.test(html) ? { evidence: "__remixContext" } : null) },
  { name: "React Router", cat: "framework", implies: ["React"], detect: ({ html }) => (/__reactRouterContext|__reactRouterManifest/.test(html) ? { evidence: "__reactRouterContext" } : null) },
  { name: "Astro", cat: "framework", detect: ({ html, generator }) => { const g = generator.match(/Astro\s*v?([\d.]+)?/i); if (g) return { version: g[1], evidence: "meta generator" }; return /<astro-island|\/_astro\//.test(html) ? { evidence: "astro-island / _astro" } : null; } },
  { name: "SvelteKit", cat: "framework", implies: ["Svelte"], detect: ({ html }) => (/\/_app\/immutable\/|data-sveltekit-/.test(html) ? { evidence: "_app/immutable" } : null) },
  {
    name: "Angular",
    cat: "framework",
    detect: ({ html, bundles }) => {
      const m = html.match(/ng-version="([\d.]+)"/);
      if (m) return { version: m[1], evidence: "atributo ng-version" };
      return /ɵɵdefineComponent|ɵcmp|platformBrowser\(\)/.test(bundles) ? { evidence: "firma en el bundle" } : null;
    },
  },
  { name: "AngularJS", cat: "framework", detect: ({ html, scripts }) => (/\sng-app[=\s>]/.test(html) || urlHas(scripts, /angular(?:\.min)?\.js/) ? { version: versionFromUrls(scripts, "angular"), evidence: "ng-app" } : null) },
  {
    name: "React",
    cat: "framework",
    detect: ({ html, bundles, scripts }) => {
      if (/data-reactroot/.test(html)) return { evidence: "data-reactroot" };
      const v = versionFromUrls(scripts, "react-dom") || versionFromUrls(scripts, "react");
      if (v) return { version: v, evidence: "script de React" };
      if (/__reactFiber|__reactProps|__reactContainer|react\.dev\/errors|reactjs\.org\/docs\/error-decoder|react-dom\.production/.test(bundles))
        return { evidence: "firma en el bundle" };
      return null;
    },
  },
  {
    name: "Vue",
    cat: "framework",
    detect: ({ html, bundles, scripts }) => {
      const v = versionFromUrls(scripts, "vue");
      if (v) return { version: v, evidence: "script de Vue" };
      if (/\sdata-v-[0-9a-f]{8}[\s=>]/.test(html)) return { evidence: "atributos data-v-" };
      if (/__vue_app__|__VUE_OPTIONS_API__|createElementVNode|_createElementVNode|Vue\.version/.test(bundles)) return { evidence: "firma en el bundle" };
      return null;
    },
  },
  { name: "Svelte", cat: "framework", detect: ({ html, bundles }) => (/class="[^"]*\bsvelte-[a-z0-9]{5,}/.test(html) || /\$\$\.fragment|svelte-hmr|SvelteComponent/.test(bundles) ? { evidence: "clases svelte-" } : null) },
  { name: "Solid", cat: "framework", detect: ({ html }) => (/\sdata-hk="/.test(html) && /_\$HY/.test(html) ? { evidence: "hidratación _$HY" } : null) },
  { name: "Qwik", cat: "framework", detect: ({ html }) => (/q:container=/.test(html) ? { evidence: "q:container" } : null) },
  { name: "Preact", cat: "framework", detect: ({ bundles, scripts }) => (urlHas(scripts, /preact/) || /__PREACT_DEVTOOLS__|preact\/hooks/.test(bundles) ? { evidence: "preact" } : null) },
  { name: "Lit", cat: "framework", detect: ({ bundles }) => (/lit-html|LitElement|litElementVersions/.test(bundles) ? { evidence: "firma en el bundle" } : null) },
  { name: "Ember", cat: "framework", detect: ({ html }) => (/ember-application|\/assets\/vendor-[a-f0-9]+\.js.*ember/.test(html) ? { evidence: "ember-application" } : null) },
  { name: "Alpine.js", cat: "lib", detect: ({ html, scripts }) => (/\sx-data[=\s>]/.test(html) && (urlHas(scripts, /alpine/i) || /\sx-(?:show|bind|on):?/.test(html)) ? { version: versionFromUrls(scripts, "alpinejs"), evidence: "atributos x-data" } : null) },
  { name: "htmx", cat: "lib", detect: ({ html, scripts }) => (/\shx-(?:get|post|put|delete|target|swap)=/.test(html) || urlHas(scripts, /htmx/) ? { version: versionFromUrls(scripts, "htmx.org") || versionFromUrls(scripts, "htmx"), evidence: "atributos hx-" } : null) },

  /* ---------- Backend ---------- */
  {
    name: "Laravel",
    cat: "backend",
    implies: ["PHP"],
    detect: ({ cookies }) => {
      if (cookies.some((c) => c.name === "laravel_session")) return { evidence: "cookie laravel_session" };
      // Cookies cifradas de Laravel: base64 de {"iv":... => "eyJpdiI"
      const xsrf = cookies.find((c) => c.name === "XSRF-TOKEN" && c.value.startsWith("eyJpdiI"));
      const sess = cookies.find((c) => /_session$/.test(c.name) && c.value.startsWith("eyJpdiI"));
      if (xsrf && sess) return { evidence: `cookies XSRF-TOKEN + ${sess.name} cifradas` };
      return null;
    },
  },
  { name: "Livewire", cat: "backend", implies: ["Laravel"], detect: ({ html }) => (/\swire:(?:id|snapshot|model|click)=|livewire(?:\.min)?\.js/.test(html) ? { evidence: "atributos wire:" } : null) },
  { name: "Inertia.js", cat: "backend", detect: ({ html }) => (/<div id="app" data-page="/.test(html) ? { evidence: "data-page" } : null) },
  { name: "Django", cat: "backend", implies: ["Python"], detect: ({ html, cookies }) => (cookies.some((c) => c.name === "csrftoken" || c.name === "django_language") || /name="csrfmiddlewaretoken"/.test(html) ? { evidence: "csrftoken" } : null) },
  { name: "Ruby on Rails", cat: "backend", implies: ["Ruby"], detect: ({ html }) => (/<meta name="csrf-param" content="authenticity_token"/.test(html) ? { evidence: "authenticity_token" } : null) },
  { name: "ASP.NET", cat: "backend", detect: ({ html, headers, cookies }) => {
      const v = headers.get("x-aspnet-version") || headers.get("x-aspnetmvc-version");
      if (v) return { version: v, evidence: "cabecera x-aspnet-version" };
      if (/ASP\.NET/i.test(headers.get("x-powered-by") || "")) return { evidence: "x-powered-by" };
      if (cookies.some((c) => /^(ASP\.NET_SessionId|\.AspNetCore\.)/.test(c.name))) return { evidence: "cookie ASP.NET" };
      return /id="__VIEWSTATE"/.test(html) ? { evidence: "__VIEWSTATE" } : null;
    } },
  { name: "Express", cat: "backend", implies: ["Node.js"], detect: ({ headers }) => (/Express/i.test(headers.get("x-powered-by") || "") ? { evidence: "x-powered-by" } : null) },
  { name: "PHP", cat: "backend", detect: ({ headers, cookies }) => {
      const m = (headers.get("x-powered-by") || "").match(/PHP\/?([\d.]+)?/i);
      if (m) return { version: m[1], evidence: "x-powered-by" };
      return cookies.some((c) => c.name === "PHPSESSID") ? { evidence: "cookie PHPSESSID" } : null;
    } },
  { name: "Java", cat: "backend", detect: ({ cookies }) => (cookies.some((c) => c.name === "JSESSIONID") ? { evidence: "cookie JSESSIONID" } : null) },

  /* ---------- Empaquetadores ---------- */
  { name: "Vite", cat: "build", detect: ({ html }) => (/<script type="module"[^>]*src="[^"]*\/assets\/index-[\w-]{6,}\.js"/.test(html) || /\/@vite\/client/.test(html) ? { evidence: "/assets/index-[hash].js" } : null) },
  { name: "Webpack", cat: "build", detect: ({ bundles, html }) => (/webpackChunk|__webpack_require__/.test(bundles) || /webpackChunk/.test(html) ? { evidence: "webpackChunk" } : null) },
  { name: "Turbopack", cat: "build", detect: ({ html }) => (/turbopack/i.test(html) ? { evidence: "turbopack" } : null) },

  /* ---------- CSS / UI / fuentes ---------- */
  {
    name: "Tailwind CSS",
    cat: "css",
    detect: ({ html, styles }) => {
      if (urlHas(styles, /tailwind/i)) return { evidence: "hoja tailwind" };
      // Solo dentro de atributos class (no en ejemplos de código del texto)
      const classes = (html.match(/\sclass="[^"]*"/g) || []).join(" ");
      // Bootstrap 6 también usa prefijos md:/lg:, así que se exigen utilidades
      // que solo existen en Tailwind
      const only = new Set(
        classes.match(
          /\b(?:text-(?:xs|sm|base|lg|xl|[2-9]xl)|(?:bg|text|border|ring)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}|grid-cols-\d+|w-full|h-full|min-h-screen|max-w-(?:[2-7]xl|screen-\w+)|space-[xy]-\d+|rounded-(?:md|lg|xl|2xl|3xl|full)|inset-0|tracking-(?:tight|tighter|wide|wider|widest)|leading-(?:tight|snug|relaxed|loose|none))\b/g
        ) || []
      ).size;
      const prefixed = new Set(classes.match(/\b(?:sm|md|lg|xl|2xl|hover|dark):[a-z][\w-]*/g) || []).size;
      return only >= 4 || (only >= 2 && prefixed >= 5) ? { evidence: `${only} utilidades de Tailwind` } : null;
    },
  },
  {
    name: "Bootstrap",
    cat: "css",
    detect: ({ html, scripts, styles }) => {
      const urls = [...scripts, ...styles];
      if (urlHas(urls, /bootstrap/i)) return { version: versionFromUrls(urls, "bootstrap"), evidence: "archivo bootstrap" };
      return /class="[^"]*\bcol-(?:sm|md|lg)-\d/.test(html) && /\bnavbar-expand|\bbtn btn-/.test(html) ? { evidence: "clases col-md- / btn btn-" } : null;
    },
  },
  { name: "Bulma", cat: "css", detect: ({ styles }) => (urlHas(styles, /bulma/i) ? { version: versionFromUrls(styles, "bulma"), evidence: "hoja bulma" } : null) },
  { name: "Foundation", cat: "css", detect: ({ styles, scripts }) => (urlHas([...styles, ...scripts], /foundation(?:\.min)?\.(?:css|js)/i) ? { evidence: "archivo foundation" } : null) },
  { name: "Material UI", cat: "css", implies: ["React"], detect: ({ html }) => (/class="[^"]*\bMui[A-Z]\w+-root/.test(html) ? { evidence: "clases Mui…-root" } : null) },
  { name: "Chakra UI", cat: "css", implies: ["React"], detect: ({ html }) => (/\bchakra-/.test(html) ? { evidence: "clases chakra-" } : null) },
  { name: "Ant Design", cat: "css", detect: ({ html }) => (/class="[^"]*\bant-(?:btn|layout|menu)/.test(html) ? { evidence: "clases ant-" } : null) },
  { name: "styled-components", cat: "css", detect: ({ html }) => (/data-styled(?:-version)?=/.test(html) ? { evidence: "data-styled" } : null) },
  { name: "Emotion", cat: "css", detect: ({ html }) => (/data-emotion=/.test(html) ? { evidence: "data-emotion" } : null) },
  { name: "Google Fonts", cat: "css", detect: ({ html }) => (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(html) ? { evidence: "fonts.googleapis.com" } : null) },
  { name: "Adobe Fonts", cat: "css", detect: ({ html }) => (/use\.typekit\.net/.test(html) ? { evidence: "use.typekit.net" } : null) },
  { name: "Font Awesome", cat: "css", detect: ({ html, styles, scripts }) => (/font-?awesome|kit\.fontawesome\.com/i.test(html) ? { version: versionFromUrls([...styles, ...scripts], "font-awesome") || versionFromUrls([...styles, ...scripts], "fontawesome"), evidence: "font-awesome" } : null) },
  { name: "Animate.css", cat: "css", detect: ({ styles }) => (urlHas(styles, /animate(?:\.min)?\.css/) ? { evidence: "animate.css" } : null) },

  /* ---------- Librerías JS ---------- */
  {
    name: "jQuery",
    cat: "lib",
    detect: ({ scripts, bundles, html }) => {
      const src = urlHas(scripts, /\/jquery(?:[-.@/]\d[\d.]*)?(?:[-.](?:min|slim))*\.js|jquery@|\/jquery\/\d/i);
      if (src) return { version: versionFromUrls(scripts, "jquery"), evidence: "script jquery" };
      const m = (bundles + html).match(/jQuery v(\d+\.\d+\.\d+)/);
      return m ? { version: m[1], evidence: "cabecera de jQuery" } : null;
    },
  },
  { name: "jQuery UI", cat: "lib", detect: ({ scripts }) => (urlHas(scripts, /jquery-ui|jquery\.ui/i) ? { version: versionFromUrls(scripts, "jquery-ui"), evidence: "script jquery-ui" } : null) },
  { name: "Select2", cat: "lib", detect: ({ scripts, styles }) => (urlHas([...scripts, ...styles], /select2/i) ? { version: versionFromUrls([...scripts, ...styles], "select2"), evidence: "archivo select2" } : null) },
  { name: "Swiper", cat: "lib", detect: ({ scripts, styles, html }) => (urlHas([...scripts, ...styles], /swiper/i) || /class="[^"]*\bswiper-wrapper/.test(html) ? { version: versionFromUrls([...scripts, ...styles], "swiper"), evidence: "swiper" } : null) },
  { name: "Slick", cat: "lib", detect: ({ scripts, html }) => (urlHas(scripts, /slick/i) || /\bslick-slider\b/.test(html) ? { evidence: "slick" } : null) },
  { name: "Owl Carousel", cat: "lib", detect: ({ scripts, html }) => (urlHas(scripts, /owl\.carousel/i) || /\bowl-carousel\b/.test(html) ? { evidence: "owl-carousel" } : null) },
  { name: "GSAP", cat: "lib", detect: ({ scripts, bundles }) => (urlHas(scripts, /gsap|TweenMax/i) || /gsap\.registerPlugin|GreenSock/.test(bundles) ? { version: versionFromUrls(scripts, "gsap"), evidence: "gsap" } : null) },
  { name: "Three.js", cat: "lib", detect: ({ scripts, bundles }) => (urlHas(scripts, /three(?:\.module)?(?:\.min)?\.js/) || /WebGLRenderer/.test(bundles) ? { evidence: "three.js" } : null) },
  { name: "Chart.js", cat: "lib", detect: ({ scripts }) => (urlHas(scripts, /chart(?:\.umd)?(?:\.min)?\.js|chart\.js@/i) ? { version: versionFromUrls(scripts, "chart.js"), evidence: "chart.js" } : null) },
  { name: "Lottie", cat: "lib", detect: ({ scripts, html }) => (urlHas(scripts, /lottie/i) || /<lottie-player|<dotlottie-player/.test(html) ? { evidence: "lottie" } : null) },
  { name: "AOS", cat: "lib", detect: ({ scripts, html }) => (urlHas(scripts, /\/aos(?:\.min)?\.js|aos@/) || /\sdata-aos="/.test(html) ? { evidence: "data-aos" } : null) },
  { name: "Lodash", cat: "lib", detect: ({ scripts }) => (urlHas(scripts, /lodash/i) ? { version: versionFromUrls(scripts, "lodash"), evidence: "lodash" } : null) },
  { name: "Moment.js", cat: "lib", detect: ({ scripts }) => (urlHas(scripts, /moment(?:\.min)?\.js|moment@/i) ? { version: versionFromUrls(scripts, "moment"), evidence: "moment.js" } : null) },
  { name: "Fancybox", cat: "lib", detect: ({ scripts }) => (urlHas(scripts, /fancybox/i) ? { evidence: "fancybox" } : null) },
  { name: "Popper", cat: "lib", detect: ({ scripts }) => (urlHas(scripts, /popper/i) ? { version: versionFromUrls(scripts, "popper.js") || versionFromUrls(scripts, "@popperjs/core"), evidence: "popper" } : null) },

  /* ---------- Analítica y marketing ---------- */
  { name: "Google Tag Manager", cat: "analytics", detect: ({ html }) => { const m = html.match(/GTM-[A-Z0-9]{4,}/); return m || /googletagmanager\.com\/gtm\.js/.test(html) ? { version: m?.[0], evidence: "googletagmanager.com" } : null; } },
  { name: "Google Analytics", cat: "analytics", detect: ({ html }) => { const m = html.match(/\b(G-[A-Z0-9]{6,}|UA-\d{4,}-\d+)\b/); return m || /google-analytics\.com\/(?:analytics|ga)\.js/.test(html) ? { version: m?.[1], evidence: "gtag / analytics.js" } : null; } },
  { name: "Google Ads", cat: "analytics", detect: ({ html }) => { const m = html.match(/\bAW-\d{6,}\b/); return m || /googleadservices\.com/.test(html) ? { version: m?.[0], evidence: "googleadservices / AW-" } : null; } },
  { name: "Google Optimize", cat: "analytics", detect: ({ html }) => (/googleoptimize\.com/.test(html) ? { evidence: "googleoptimize.com" } : null) },
  { name: "Meta Pixel", cat: "analytics", detect: ({ html }) => (/connect\.facebook\.net\/[^"']*fbevents\.js|fbq\(\s*['"]init/.test(html) ? { evidence: "fbevents.js" } : null) },
  { name: "TikTok Pixel", cat: "analytics", detect: ({ html }) => (/analytics\.tiktok\.com/.test(html) ? { evidence: "analytics.tiktok.com" } : null) },
  { name: "LinkedIn Insight", cat: "analytics", detect: ({ html }) => (/snap\.licdn\.com/.test(html) ? { evidence: "snap.licdn.com" } : null) },
  { name: "Hotjar", cat: "analytics", detect: ({ html }) => (/static\.hotjar\.com|hotjar\.com\/c\/hotjar-/.test(html) ? { evidence: "hotjar.com" } : null) },
  { name: "Microsoft Clarity", cat: "analytics", detect: ({ html }) => (/clarity\.ms\/tag/.test(html) ? { evidence: "clarity.ms" } : null) },
  { name: "HubSpot", cat: "analytics", detect: ({ html }) => (/js\.hs-scripts\.com|js\.hs-analytics\.net|js\.hsforms\.net/.test(html) ? { evidence: "hs-scripts.com" } : null) },
  { name: "Segment", cat: "analytics", detect: ({ html }) => (/cdn\.segment\.com/.test(html) ? { evidence: "cdn.segment.com" } : null) },
  { name: "Mixpanel", cat: "analytics", detect: ({ html }) => (/cdn\.mxpnl\.com|mixpanel\.init/.test(html) ? { evidence: "mixpanel" } : null) },
  { name: "Plausible", cat: "analytics", detect: ({ html }) => (/plausible\.io\/js/.test(html) ? { evidence: "plausible.io" } : null) },
  { name: "Matomo", cat: "analytics", detect: ({ html }) => (/matomo\.js|piwik\.js|_paq\.push/.test(html) ? { evidence: "matomo" } : null) },
  { name: "Vercel Analytics", cat: "analytics", detect: ({ html }) => (/\/_vercel\/insights|\/_vercel\/speed-insights/.test(html) ? { evidence: "/_vercel/insights" } : null) },
  { name: "Cloudflare Web Analytics", cat: "analytics", detect: ({ html }) => (/static\.cloudflareinsights\.com/.test(html) ? { evidence: "cloudflareinsights.com" } : null) },
  { name: "Yandex Metrica", cat: "analytics", detect: ({ html }) => (/mc\.yandex\.ru\/metrika/.test(html) ? { evidence: "mc.yandex.ru" } : null) },

  /* ---------- Servicios ---------- */
  { name: "reCAPTCHA", cat: "services", detect: ({ html }) => (/google\.com\/recaptcha|recaptcha\.net/.test(html) ? { evidence: "google.com/recaptcha" } : null) },
  { name: "hCaptcha", cat: "services", detect: ({ html }) => (/hcaptcha\.com\/1\/api\.js/.test(html) ? { evidence: "hcaptcha.com" } : null) },
  { name: "Cloudflare Turnstile", cat: "services", detect: ({ html }) => (/challenges\.cloudflare\.com\/turnstile/.test(html) ? { evidence: "turnstile" } : null) },
  { name: "Stripe", cat: "services", detect: ({ html }) => (/js\.stripe\.com/.test(html) ? { evidence: "js.stripe.com" } : null) },
  { name: "PayPal", cat: "services", detect: ({ html }) => (/paypal\.com\/sdk\/js|paypalobjects\.com/.test(html) ? { evidence: "paypal sdk" } : null) },
  { name: "Mercado Pago", cat: "services", detect: ({ html }) => (/sdk\.mercadopago\.com|mercadopago\.js/.test(html) ? { evidence: "sdk.mercadopago.com" } : null) },
  { name: "Culqi", cat: "services", detect: ({ html }) => (/checkout\.culqi\.com|js\.culqi\.com/.test(html) ? { evidence: "culqi.com" } : null) },
  { name: "Intercom", cat: "services", detect: ({ html }) => (/widget\.intercom\.io|js\.intercomcdn\.com/.test(html) ? { evidence: "intercom" } : null) },
  { name: "Zendesk", cat: "services", detect: ({ html }) => (/static\.zdassets\.com/.test(html) ? { evidence: "zdassets.com" } : null) },
  { name: "Tawk.to", cat: "services", detect: ({ html }) => (/embed\.tawk\.to/.test(html) ? { evidence: "embed.tawk.to" } : null) },
  { name: "Crisp", cat: "services", detect: ({ html }) => (/client\.crisp\.chat/.test(html) ? { evidence: "crisp.chat" } : null) },
  { name: "Sentry", cat: "services", detect: ({ html, bundles }) => (/browser\.sentry-cdn\.com|sentry\.io\/api/.test(html) || /\bSentry\.init|sentry\.javascript/.test(bundles) ? { evidence: "sentry" } : null) },
  { name: "Firebase", cat: "services", detect: ({ html, bundles }) => (/gstatic\.com\/firebasejs|\.firebaseapp\.com/.test(html) || /firebaseapp\.com|@firebase\/app/.test(bundles) ? { evidence: "firebase" } : null) },
  { name: "Supabase", cat: "services", detect: ({ html, bundles }) => (/\.supabase\.co/.test(html + bundles) ? { evidence: "supabase.co" } : null) },
  { name: "Google Maps", cat: "services", detect: ({ html }) => (/maps\.googleapis\.com\/maps\/api|google\.com\/maps\/embed/.test(html) ? { evidence: "maps.googleapis.com" } : null) },
  { name: "YouTube", cat: "services", detect: ({ html }) => (/youtube(?:-nocookie)?\.com\/embed\//.test(html) ? { evidence: "video incrustado" } : null) },
  { name: "OneSignal", cat: "services", detect: ({ html }) => (/cdn\.onesignal\.com/.test(html) ? { evidence: "onesignal" } : null) },
  { name: "jsDelivr", cat: "hosting", detect: ({ scripts, styles }) => (urlHas([...scripts, ...styles], /cdn\.jsdelivr\.net/) ? { evidence: "librerías desde jsDelivr" } : null) },
  { name: "cdnjs", cat: "hosting", detect: ({ scripts, styles }) => (urlHas([...scripts, ...styles], /cdnjs\.cloudflare\.com/) ? { evidence: "librerías desde cdnjs" } : null) },

  /* ---------- Hosting / CDN ---------- */
  { name: "Cloudflare", cat: "hosting", detect: ({ headers }) => (headers.get("cf-ray") || /cloudflare/i.test(headers.get("server") || "") ? { evidence: "cabecera cf-ray" } : null) },
  { name: "Vercel", cat: "hosting", detect: ({ headers }) => (headers.get("x-vercel-id") || /Vercel/i.test(headers.get("server") || "") ? { evidence: "cabecera x-vercel-id" } : null) },
  { name: "Netlify", cat: "hosting", detect: ({ headers }) => (headers.get("x-nf-request-id") || /Netlify/i.test(headers.get("server") || "") ? { evidence: "cabecera x-nf-request-id" } : null) },
  {
    name: "AWS",
    cat: "hosting",
    detect: ({ headers, cookies }) => {
      if (headers.get("x-amz-cf-id")) return { version: "CloudFront", evidence: "cabecera x-amz-cf-id" };
      if (/AmazonS3/i.test(headers.get("server") || "")) return { version: "S3", evidence: "server AmazonS3" };
      if (cookies.some((c) => /^AWSALB/.test(c.name))) return { version: "balanceador ALB", evidence: "cookie AWSALB" };
      if (cookies.some((c) => /^AWSELB/.test(c.name))) return { version: "balanceador ELB", evidence: "cookie AWSELB" };
      return headers.get("x-amz-request-id") || headers.get("x-amzn-requestid") ? { evidence: "cabecera x-amz-" } : null;
    },
  },
  { name: "Google Cloud", cat: "hosting", detect: ({ headers }) => (/Google Frontend/i.test(headers.get("server") || "") || /google/i.test(headers.get("via") || "") ? { evidence: "Google Frontend" } : null) },
  { name: "Fastly", cat: "hosting", detect: ({ headers }) => (headers.get("x-fastly-request-id") || /^cache-/.test(headers.get("x-served-by") || "") ? { evidence: "cabecera x-served-by" } : null) },
  { name: "Akamai", cat: "hosting", detect: ({ headers }) => (/AkamaiGHost|AkamaiNetStorage/i.test(headers.get("server") || "") || headers.get("x-akamai-transformed") ? { evidence: "Akamai" } : null) },
  { name: "Azure", cat: "hosting", detect: ({ headers }) => (headers.get("x-azure-ref") || headers.get("x-ms-request-id") ? { evidence: "cabecera x-azure-ref" } : null) },
  { name: "Heroku", cat: "hosting", detect: ({ headers }) => (/vegur/i.test(headers.get("via") || "") ? { evidence: "via vegur" } : null) },
  { name: "Render", cat: "hosting", detect: ({ headers }) => (headers.get("x-render-origin-server") || headers.get("rndr-id") ? { evidence: "cabecera rndr-id" } : null) },
  { name: "Fly.io", cat: "hosting", detect: ({ headers }) => (headers.get("fly-request-id") ? { evidence: "fly-request-id" } : null) },
  { name: "GitHub Pages", cat: "hosting", detect: ({ headers }) => (/GitHub\.com/i.test(headers.get("server") || "") ? { evidence: "server GitHub.com" } : null) },
  { name: "Hostinger", cat: "hosting", detect: ({ headers }) => (/hostinger/i.test(headers.get("platform") || "") || headers.get("x-hcdn-request-id") ? { evidence: "Hostinger" } : null) },
  { name: "Kinsta", cat: "hosting", detect: ({ headers }) => (headers.get("x-kinsta-cache") ? { evidence: "x-kinsta-cache" } : null) },
  { name: "WP Engine", cat: "hosting", detect: ({ headers }) => (/WP Engine/i.test(headers.get("x-powered-by") || "") || headers.get("wpe-backend") ? { evidence: "WP Engine" } : null) },
  { name: "SiteGround", cat: "hosting", detect: ({ headers }) => (headers.get("x-sg-id") || /SiteGround/i.test(headers.get("host-header") || "") ? { evidence: "SiteGround" } : null) },
];

// Servidor web a partir de la cabecera Server (si no es un CDN ya detectado)
const SERVER_NAMES = [
  [/nginx\/?([\d.]+)?/i, "nginx"],
  [/openresty\/?([\d.]+)?/i, "OpenResty"],
  [/Apache\/?([\d.]+)?/i, "Apache"],
  [/LiteSpeed/i, "LiteSpeed"],
  [/Microsoft-IIS\/?([\d.]+)?/i, "IIS"],
  [/Caddy/i, "Caddy"],
  [/gunicorn\/?([\d.]+)?/i, "Gunicorn"],
  [/Kestrel/i, "Kestrel"],
  [/Jetty/i, "Jetty"],
  [/Tomcat/i, "Tomcat"],
];

// Implícitas (p. ej. Next.js usa React): sin evidencia propia
const IMPLIED_CAT = { React: "framework", Vue: "framework", Svelte: "framework", WordPress: "cms", Laravel: "backend", PHP: "backend", Python: "backend", Ruby: "backend", "Node.js": "backend" };

export function buildContext({ html, $, headers, bundles = "" }) {
  const cookies = (typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [headers.get("set-cookie") || ""])
    .filter(Boolean)
    .map((c) => {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      return { name: pair.slice(0, i).trim(), value: decodeURIComponent(pair.slice(i + 1).trim()) };
    });
  const scripts = $("script[src]").map((_, el) => $(el).attr("src")).get();
  const styles = $('link[rel="stylesheet"], link[as="style"]').map((_, el) => $(el).attr("href")).get();
  const generator = $('meta[name="generator"]').map((_, el) => $(el).attr("content")).get().join(" | ");
  return { html, $, headers, cookies, scripts, styles, generator, bundles };
}

/** @returns {{name, cat, version?, evidence?}[]} */
export function detectTech(ctx) {
  const found = new Map();
  for (const rule of RULES) {
    let r = null;
    try {
      r = rule.detect(ctx);
    } catch {
      r = null;
    }
    if (!r) continue;
    found.set(rule.name, { name: rule.name, cat: rule.cat, version: r.version || null, evidence: r.evidence || null });
    for (const imp of rule.implies || []) {
      if (!found.has(imp)) found.set(imp, { name: imp, cat: IMPLIED_CAT[imp] || rule.cat, version: null, evidence: `usado por ${rule.name}`, implied: true });
    }
  }
  // Una regla posterior puede confirmar una tecnología que antes era implícita
  for (const rule of RULES) {
    const f = found.get(rule.name);
    if (f?.implied) {
      const r = (() => {
        try {
          return rule.detect(ctx);
        } catch {
          return null;
        }
      })();
      if (r) found.set(rule.name, { name: rule.name, cat: rule.cat, version: r.version || null, evidence: r.evidence || null });
    }
  }

  const server = ctx.headers.get("server") || "";
  const cdnServer = /cloudflare|vercel|netlify|AmazonS3|Google Frontend|AkamaiGHost|GitHub\.com/i.test(server);
  if (server && !cdnServer) {
    const match = SERVER_NAMES.find(([re]) => re.test(server));
    if (match) {
      const v = server.match(match[0])?.[1];
      found.set(match[1], { name: match[1], cat: "server", version: v || null, evidence: "cabecera Server" });
    } else {
      found.set(server.split("/")[0], { name: server.split("/")[0], cat: "server", version: server.split("/")[1]?.split(" ")[0] || null, evidence: "cabecera Server" });
    }
  }
  // x-powered-by desconocidos
  (ctx.headers.get("x-powered-by") || "")
    .split(",")
    .map((x) => x.trim())
    .filter((x) => x && !/^(PHP|Express|Next\.js|ASP\.NET|WP Engine|Statamic)/i.test(x))
    .forEach((x) => {
      const [name, version] = x.split("/");
      if (!found.has(name)) found.set(name, { name, cat: "backend", version: version || null, evidence: "x-powered-by" });
    });

  const order = TECH_CATEGORIES.map((c) => c.id);
  return [...found.values()].sort((a, b) => order.indexOf(a.cat) - order.indexOf(b.cat));
}

export const hasAppTech = (list) => list.some((t) => ["cms", "framework"].includes(t.cat) && !t.implied);

// Scripts propios del sitio (no librerías conocidas ni terceros): candidatos
// a contener el framework dentro del bundle.
export function bundleCandidates($, pageUrl, max = 3) {
  const host = new URL(pageUrl).host;
  const skip = /jquery|bootstrap|select2|gtag|gtm|analytics|recaptcha|cdn-cgi|polyfill|swiper|slick|owl\.|popper|lodash|moment/i;
  const list = $("script[src]")
    .map((_, el) => ({ src: $(el).attr("src"), module: $(el).attr("type") === "module" }))
    .get()
    .map((s) => {
      try {
        return { ...s, url: new URL(s.src, pageUrl).href };
      } catch {
        return null;
      }
    })
    .filter((s) => s && new URL(s.url).host === host && !skip.test(s.url));
  // Primero los módulos y los que parecen el punto de entrada
  const score = (s) => (s.module ? 0 : 1) + (/main|index|app|entry|bundle|chunk|_next|_nuxt|_astro/i.test(s.url) ? 0 : 1);
  return list.sort((a, b) => score(a) - score(b)).slice(0, max).map((s) => s.url);
}

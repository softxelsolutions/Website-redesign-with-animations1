/* Texas Beauty Salon — effects engine.
   Self-contained custom elements (shadow DOM) so React re-renders never
   clobber animation state:
   <hair-field>  mouse-reactive flowing strand + particle canvas
   <fx-words>    word-by-word reveal of its text content on scroll
   <fx-reveal>   fade/rise reveal of slotted children on scroll
   <fx-parallax> scroll-linked translate of slotted children
   <fx-horizontal> pinned section that scrolls its slotted row horizontally
   <fx-count>    count-up number on scroll
   <fx-marquee>  infinite horizontal marquee
*/
(function () {
  "use strict";
  if (window.SalonFX) return;

  function define(name, ctor) {
    if (!customElements.get(name)) customElements.define(name, ctor);
  }

  var EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Visibility trigger with fallbacks: IntersectionObserver when it works,
     plus a scroll/resize rect check and a load-time sweep, since IO can be
     throttled or inert in embedded previews. */
  function io(el, cb, threshold) {
    var done = false;
    function fire() {
      if (done) return;
      done = true;
      cb();
      if (o) o.disconnect();
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    }
    function inView() {
      var r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return false;
      return r.top < window.innerHeight * 0.96 && r.bottom > 0;
    }
    function check() { if (!done && inView()) fire(); }
    var o = null;
    try {
      o = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) fire(); });
      }, { threshold: threshold || 0.18, rootMargin: "0px 0px -8% 0px" });
      o.observe(el);
    } catch (e) { /* no IO — fallback below covers it */ }
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    setTimeout(check, 150);
    setTimeout(check, 700);
    setTimeout(check, 1600);
  }

  /* ---------------- hair-field ---------------- */
  var HairField = function () { return Reflect.construct(HTMLElement, [], HairField); };
  HairField.prototype = Object.create(HTMLElement.prototype);
  HairField.prototype.connectedCallback = function () {
    if (this._init) return; this._init = true;
    var root = this.attachShadow({ mode: "open" });
    root.innerHTML = '<style>:host{display:block;position:relative;overflow:hidden}canvas{display:block;width:100%;height:100%}</style><canvas></canvas>';
    var canvas = root.querySelector("canvas");
    var ctx = canvas.getContext("2d");
    var self = this;
    var W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    var mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    var strands = [];
    var parts = [];
    var ink = this.getAttribute("ink") || "192,87,27";       /* vermilion */
    var ink2 = this.getAttribute("ink2") || "28,23,18";      /* espresso  */
    var running = true;

    function resize() {
      var r = self.getBoundingClientRect();
      W = Math.max(r.width, 1); H = Math.max(r.height, 1);
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
    }

    function build() {
      strands = [];
      var n = Math.round(Math.max(14, Math.min(26, W / 60)));
      for (var i = 0; i < n; i++) {
        strands.push({
          y0: (i / (n - 1)) * 1.15 - 0.075,
          amp: 22 + Math.random() * 46,
          freq: 0.7 + Math.random() * 1.3,
          speed: 0.12 + Math.random() * 0.25,
          phase: Math.random() * Math.PI * 2,
          w: 0.6 + Math.random() * 1.6,
          tone: Math.random(),
          alpha: 0.10 + Math.random() * 0.22
        });
      }
      parts = [];
      var pn = Math.round(Math.max(24, Math.min(70, (W * H) / 26000)));
      for (var j = 0; j < pn; j++) {
        parts.push({
          x: Math.random(), y: Math.random(),
          r: 0.6 + Math.random() * 1.8,
          vx: (Math.random() - 0.5) * 0.00022,
          vy: (Math.random() - 0.5) * 0.00016,
          tw: Math.random() * Math.PI * 2,
          tws: 0.4 + Math.random() * 1.2
        });
      }
    }

    var t0 = performance.now();
    function frame(now) {
      if (!running) return;
      var t = (now - t0) / 1000;
      mouse.x += (mouse.tx - mouse.x) * 0.06;
      mouse.y += (mouse.ty - mouse.y) * 0.06;
      ctx.clearRect(0, 0, W, H);

      /* strands */
      var seg = 26;
      for (var i = 0; i < strands.length; i++) {
        var s = strands[i];
        ctx.beginPath();
        for (var k = 0; k <= seg; k++) {
          var u = k / seg;
          var x = u * W;
          var base = s.y0 * H;
          var wave = Math.sin(u * Math.PI * 2 * s.freq + t * s.speed * 2 + s.phase) * s.amp
                   + Math.sin(u * Math.PI * 4.7 * s.freq + t * s.speed * 1.3 + s.phase * 2.1) * s.amp * 0.35;
          /* mouse influence: strands bow away from cursor */
          var dx = u - mouse.x, dy = s.y0 - mouse.y;
          var d2 = dx * dx * 2.2 + dy * dy;
          var push = Math.exp(-d2 * 18) * 60 * (dy >= 0 ? 1 : -1);
          var y = base + wave + push;
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        var col = s.tone < 0.72 ? ink2 : ink;
        ctx.strokeStyle = "rgba(" + col + "," + s.alpha + ")";
        ctx.lineWidth = s.w;
        ctx.stroke();
      }

      /* particles */
      for (var p = 0; p < parts.length; p++) {
        var q = parts[p];
        q.x += q.vx; q.y += q.vy;
        if (q.x < -0.02) q.x = 1.02; if (q.x > 1.02) q.x = -0.02;
        if (q.y < -0.02) q.y = 1.02; if (q.y > 1.02) q.y = -0.02;
        var a = (0.25 + 0.75 * Math.abs(Math.sin(t * q.tws + q.tw))) * 0.5;
        ctx.beginPath();
        ctx.arc(q.x * W, q.y * H, q.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + ink + "," + (a * 0.55) + ")";
        ctx.fill();
      }
      requestAnimationFrame(frame);
    }

    function onMove(e) {
      var r = self.getBoundingClientRect();
      mouse.tx = (e.clientX - r.left) / Math.max(r.width, 1);
      mouse.ty = (e.clientY - r.top) / Math.max(r.height, 1);
    }

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    this._cleanup = function () {
      running = false;
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
    };
    if (!reduced) requestAnimationFrame(frame);
    else { /* one static frame */ frame(t0); running = false; }
  };
  HairField.prototype.disconnectedCallback = function () { if (this._cleanup) this._cleanup(); };
  define("hair-field", HairField);

  /* ---------------- fx-words ---------------- */
  var FxWords = function () { return Reflect.construct(HTMLElement, [], FxWords); };
  FxWords.prototype = Object.create(HTMLElement.prototype);
  FxWords.prototype.connectedCallback = function () {
    var self = this;
    /* wait a tick so streamed text content is complete */
    if (this._init) return; this._init = true;
    setTimeout(function () { self._build(); }, 60);
  };
  FxWords.prototype._build = function () {
    var text = (this.textContent || "").trim();
    var root = this.attachShadow({ mode: "open" });
    var stagger = parseFloat(this.getAttribute("stagger") || "0.055");
    var delay = parseFloat(this.getAttribute("delay") || "0");
    var words = text.split(/\s+/);
    var html = '<style>:host{display:block}.w{display:inline-block;overflow:hidden;vertical-align:bottom;padding-bottom:0.08em;margin-bottom:-0.08em}.i{display:inline-block;transform:translateY(112%);opacity:0;transition:transform 0.9s ' + EASE + ', opacity 0.6s ease}.on .i{transform:translateY(0);opacity:1}</style><span class="wrap">';
    for (var i = 0; i < words.length; i++) {
      var d = (delay + i * stagger).toFixed(3);
      html += '<span class="w"><span class="i" style="transition-delay:' + d + 's">' + words[i] + '</span></span>' + (i < words.length - 1 ? " " : "");
    }
    html += "</span>";
    root.innerHTML = html;
    var wrap = root.querySelector(".wrap");
    if (reduced) { wrap.classList.add("on"); return; }
    io(this, function () { wrap.classList.add("on"); }, 0.1);
  };
  define("fx-words", FxWords);

  /* ---------------- fx-reveal ---------------- */
  var FxReveal = function () { return Reflect.construct(HTMLElement, [], FxReveal); };
  FxReveal.prototype = Object.create(HTMLElement.prototype);
  FxReveal.prototype.connectedCallback = function () {
    if (this._init) return; this._init = true;
    var y = this.getAttribute("y") || "34px";
    var delay = this.getAttribute("delay") || "0";
    var scale = this.getAttribute("scale") || "1";
    var dur = this.getAttribute("dur") || "1";
    var root = this.attachShadow({ mode: "open" });
    root.innerHTML = '<style>:host{display:block}.v{opacity:0;transform:translateY(' + y + ') scale(' + scale + ');transition:opacity ' + dur + 's ease, transform ' + dur + 's ' + EASE + ';transition-delay:' + delay + 's;will-change:transform,opacity}.v.on{opacity:1;transform:none}</style><div class="v"><slot></slot></div>';
    var v = root.querySelector(".v");
    if (reduced) { v.classList.add("on"); return; }
    io(this, function () { v.classList.add("on"); }, 0.12);
  };
  define("fx-reveal", FxReveal);

  /* ---------------- fx-parallax ---------------- */
  var FxParallax = function () { return Reflect.construct(HTMLElement, [], FxParallax); };
  FxParallax.prototype = Object.create(HTMLElement.prototype);
  FxParallax.prototype.connectedCallback = function () {
    if (this._init) return; this._init = true;
    var speed = parseFloat(this.getAttribute("speed") || "0.12");
    var root = this.attachShadow({ mode: "open" });
    root.innerHTML = '<style>:host{display:block}.p{will-change:transform}</style><div class="p"><slot></slot></div>';
    var p = root.querySelector(".p");
    var self = this, ticking = false;
    function update() {
      ticking = false;
      var r = self.getBoundingClientRect();
      var mid = r.top + r.height / 2 - window.innerHeight / 2;
      p.style.transform = "translateY(" + (-mid * speed).toFixed(1) + "px)";
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    if (!reduced) {
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll);
      update();
      this._cleanup = function () {
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onScroll);
      };
    }
  };
  FxParallax.prototype.disconnectedCallback = function () { if (this._cleanup) this._cleanup(); };
  define("fx-parallax", FxParallax);

  /* ---------------- fx-horizontal ---------------- */
  var FxHorizontal = function () { return Reflect.construct(HTMLElement, [], FxHorizontal); };
  FxHorizontal.prototype = Object.create(HTMLElement.prototype);
  FxHorizontal.prototype.connectedCallback = function () {
    if (this._init) return; this._init = true;
    var self = this;
    var root = this.attachShadow({ mode: "open" });
    root.innerHTML = '<style>:host{display:block}.pin{position:sticky;top:0;height:100vh;display:flex;align-items:center;overflow:hidden}.track{display:inline-flex;will-change:transform}</style><div class="pin"><div class="track"><slot></slot></div></div>';
    var track = root.querySelector(".track");
    var running = true;
    var cur = 0;
    function measure() {
      var extra = Math.max(track.scrollWidth - window.innerWidth, 0);
      self.style.height = (window.innerHeight + extra) + "px";
      return extra;
    }
    function target() {
      var extra = Math.max(track.scrollWidth - window.innerWidth, 0);
      var r = self.getBoundingClientRect();
      var total = self.offsetHeight - window.innerHeight;
      var prog = total > 0 ? Math.min(Math.max(-r.top / total, 0), 1) : 0;
      return -prog * extra;
    }
    function loop() {
      if (!running) return;
      var t = target();
      cur += (t - cur) * 0.14;
      if (Math.abs(t - cur) < 0.4) cur = t;
      track.style.transform = "translateX(" + cur.toFixed(2) + "px)";
      requestAnimationFrame(loop);
    }
    if (reduced) { root.querySelector(".pin").style.cssText = "position:static;height:auto;overflow-x:auto"; return; }
    /* re-measure as slotted images load / sizes settle */
    setTimeout(measure, 120);
    setTimeout(measure, 900);
    var imgs = self.querySelectorAll("img");
    for (var i = 0; i < imgs.length; i++) {
      if (!imgs[i].complete) imgs[i].addEventListener("load", measure, { once: true });
    }
    window.addEventListener("resize", measure);
    requestAnimationFrame(loop);
    this._cleanup = function () { running = false; window.removeEventListener("resize", measure); };
  };
  FxHorizontal.prototype.disconnectedCallback = function () { if (this._cleanup) this._cleanup(); };
  define("fx-horizontal", FxHorizontal);

  /* ---------------- fx-count ---------------- */
  var FxCount = function () { return Reflect.construct(HTMLElement, [], FxCount); };
  FxCount.prototype = Object.create(HTMLElement.prototype);
  FxCount.prototype.connectedCallback = function () {
    if (this._init) return; this._init = true;
    var self = this;
    var to = parseFloat(this.getAttribute("to") || "0");
    var decimals = parseInt(this.getAttribute("decimals") || "0", 10);
    var suffix = this.getAttribute("suffix") || "";
    var root = this.attachShadow({ mode: "open" });
    root.innerHTML = "<style>:host{display:inline}</style><span>0" + suffix + "</span>";
    var span = root.querySelector("span");
    function run() {
      var start = performance.now(), dur = 1400;
      function step(now) {
        var u = Math.min((now - start) / dur, 1);
        var e = 1 - Math.pow(1 - u, 3);
        span.textContent = (to * e).toFixed(decimals) + suffix;
        if (u < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }
    if (reduced) { span.textContent = to.toFixed(decimals) + suffix; return; }
    io(this, run, 0.5);
  };
  define("fx-count", FxCount);

  /* ---------------- fx-marquee ---------------- */
  var FxMarquee = function () { return Reflect.construct(HTMLElement, [], FxMarquee); };
  FxMarquee.prototype = Object.create(HTMLElement.prototype);
  FxMarquee.prototype.connectedCallback = function () {
    if (this._init) return; this._init = true;
    var dur = this.getAttribute("dur") || "26";
    var root = this.attachShadow({ mode: "open" });
    root.innerHTML = '<style>:host{display:block;overflow:hidden}.row{display:inline-flex;white-space:nowrap;will-change:transform;animation:m ' + dur + 's linear infinite}@keyframes m{from{transform:translateX(0)}to{transform:translateX(-50%)}}@media (prefers-reduced-motion: reduce){.row{animation:none}}</style><div class="row"><span class="a"><slot></slot></span><span class="b"></span></div>';
    var self = this;
    setTimeout(function () {
      /* duplicate content for seamless loop */
      var b = root.querySelector(".b");
      b.innerHTML = self.innerHTML;
    }, 100);
  };
  define("fx-marquee", FxMarquee);

  window.SalonFX = { version: 1 };
})();

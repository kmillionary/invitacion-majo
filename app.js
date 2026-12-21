const $ = (s) => document.querySelector(s),
  admin = document.body.classList.contains("admin"),
  root = $("#rsvp");
const local = location.hostname === "localhost";
const endpoint = local
  ? "http://localhost:8787"
  : "https://majo-xv-2027.kerp.workers.dev";
let token, email, expiryTimer;
const sessionKey = admin ? "mj-admin" : "mj-guest";
// A draft never authenticates a guest. A verified token is required for the pass.
const draftKey = "mj-rsvp-draft";
function draft(value) {
  if (admin) return;
  try {
    if (value === null) sessionStorage.removeItem(draftKey);
    else if (value) sessionStorage.setItem(draftKey, JSON.stringify(value));
    else return JSON.parse(sessionStorage.getItem(draftKey));
  } catch {}
}
function remember(value) {
  draft(null);
  token = value;
  try {
    if (value) localStorage.setItem(sessionKey, value);
    else localStorage.removeItem(sessionKey);
  } catch {}
}
window.addEventListener("storage", (event) => {
  if (
    (event.key === sessionKey &&
      event.newValue !== token &&
      (token || !admin)) ||
    (event.key === null && token)
  )
    location.reload();
});
async function call(path, data = {}) {
  const response = await fetch(endpoint + "/" + path, {
    method: "POST",
    keepalive: path === "event",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      admin,
      token: [
        "admin",
        "capacity",
        "access",
        "confirm",
        "logout",
        "session",
      ].includes(path)
        ? token
        : undefined,
      ...data,
    }),
  });
  const json = await response.json();
  if (
    [401, 403].includes(response.status) &&
    ["admin", "capacity", "access", "session", "confirm"].includes(path)
  ) {
    remember(null);
    if (document.body.classList.contains("ready")) location.reload();
    else {
      login();
      root.querySelector("[role=alert]").textContent =
        "Vuelve a verificar tu correo para consultar tu pase.";
    }
    throw new Error(json.error);
  }
  if (admin && path === "admin" && json.remainingMs) {
    clearTimeout(expiryTimer);
    expiryTimer = setTimeout(
      () => {
        remember(null);
        location.reload();
      },
      Math.max(0, json.remainingMs),
    );
  }
  if (!response.ok) throw new Error(json.error);
  return json;
}
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
function badge(icon) {
  return `<img class="pass-icon" width="26" height="26" alt="" src="correo/${icon}.png">`;
}
function form(content, submit, fn, restoring = false) {
  const code = content.includes('name="code"');
  const detailsStep = content.includes('name="phone"');
  const step = detailsStep ? 3 : code ? 2 : 1;
  const legend = admin
    ? ""
    : `<div class="step">${badge(detailsStep ? "grupo" : code ? "check" : "sobre")} Paso ${step} de 3 · ${detailsStep ? "Tus datos" : code ? "Verificación" : "Correo"}</div>`;
  root.innerHTML =
    "<form>" +
    legend +
    content +
    '<button class="button">' +
    submit +
    '</button><div role="alert"></div></form>';
  const el = root.querySelector("form"),
    btn = el.querySelector(".button");
  if (!admin && step > 1) {
    $(".paper h2").textContent = code ? "Revisa tu correo" : "¿Quiénes vienen?";
    $(".paper > p").hidden = true;
    if (!restoring) {
      el.querySelector("input").focus({ preventScroll: true });
      $(".paper").scrollIntoView({ block: "start" });
    }
  }
  el.onsubmit = async (ev) => {
    ev.preventDefault();
    btn.disabled = true;
    const msg = el.querySelector("[role=alert]");
    msg.textContent = "Un momento…";
    try {
      await fn(Object.fromEntries(new FormData(el)));
    } catch (e) {
      msg.textContent =
        e instanceof TypeError
          ? "No se pudo conectar. Intenta de nuevo."
          : e.message;
    } finally {
      btn.disabled = false;
    }
  };
}
function login() {
  if (!admin) {
    $(".paper h2").textContent = "¿Me acompañas?";
    $(".paper > p").hidden = false;
  }
  form(
    '<label>Correo electrónico<input name="email" type="email" autocomplete="email" placeholder="tu@correo.com" required maxlength="254"></label>' +
      (admin
        ? ""
        : "<p>Te enviaremos un código para confirmar o consultar tu invitación. Usaremos tus datos para organizar la fiesta y enviarte dos recordatorios.</p>"),
    "Enviar código",
    async (data) => {
      email = data.email;
      const until = Date.now() + 600000;
      const result = await call("code", { email });
      draft({ email, until });
      verification(result.code);
    },
  );
  if (!admin) {
    const field = root.querySelector("[name=email]");
    field.value = draft()?.email || "";
    field.oninput = () => draft({ email: field.value });
  }
}
function verification(testCode, restoring = false) {
  form(
    "<p>Escribe el código que enviamos a <b>" +
      esc(email) +
      '</b>. Tienes 10 minutos desde el envío para usarlo.</p><label>Código de acceso<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label><button type="button" id="back">Cambiar correo o reenviar</button>',
    "Verificar código",
    async (data) => {
      const r = await call("verify", { email, code: data.code });
      remember(r.token);
      if (admin) return dashboard();
      if (r.invite) return ticket(r.invite);
      details(false, r.companions);
    },
    restoring,
  );
  $("#back").onclick = () => {
    draft({ email });
    login();
  };
  if (local && testCode) $("input[name=code]").value = testCode;
}
const nameField = (label, key) =>
  "<label>" +
  label +
  '<input name="' +
  key +
  '" autocomplete="' +
  (key === "name" ? "name" : "off") +
  '" maxlength="90" minlength="2" required></label>';
function details(restoring = false, companions = false) {
  form(
    nameField("Tu nombre completo", "name") +
      '<label>WhatsApp<input type="tel" name="phone" autocomplete="tel" required maxlength="24" placeholder="+502 0000 0000"></label>' +
      (companions
        ? '<label>¿Quién viene contigo?<select id="count"><option value="0">Solo yo</option><option value="1">1 acompañante</option><option value="2">2 acompañantes</option></select></label><div id="others"></div>'
        : "") +
      "<p>Revisa tus datos antes de confirmar. Se guardará una sola invitación por correo.</p>",
    "Confirmar asistencia",
    async (data) =>
      ticket(
        (
          await call("confirm", {
            name: data.name,
            phone: data.phone,
            guests: companions
              ? [data.one, data.two].filter(Boolean)
              : undefined,
          })
        ).invite,
      ),
    restoring,
  );
  root.insertAdjacentHTML(
    "beforeend",
    '<button id="exit">Cerrar sesión</button>',
  );
  $("#exit").onclick = logout;
  if (!companions) return;
  $("#count").onchange = () => {
    const first = $("[name=one]")?.value || "",
      n = Number($("#count").value);
    $("#others").innerHTML =
      (n ? nameField("Nombre completo del acompañante 1", "one") : "") +
      (n > 1 ? nameField("Nombre completo del acompañante 2", "two") : "");
    if (n) $("[name=one]").value = first;
  };
}
function calendarMenu(source) {
  return `<details class="calendar-menu"><summary class="button">${badge("calendario")}Guardar en calendario</summary><div>${Object.entries(
    { google: "Google Calendar", apple: "Apple Calendar", outlook: "Outlook" },
  )
    .map(
      ([provider, label]) =>
        `<a href="${endpoint}/calendar/${source}/${provider}" target="_blank" rel="noopener noreferrer nofollow">${label}<span aria-hidden="true">↗</span></a>`,
    )
    .join("")}</div></details>`;
}
function ticket(r, restoring = false) {
  const names = [r.name, ...JSON.parse(r.guests)];
  $('a[href="#asistencia"]').textContent = "Ver mi pase";
  $(".paper").classList.add("confirmed");
  $(".paper h2").textContent = "¡Qué alegría verte pronto!";
  $(".paper > p").hidden = true;
  const places = [...document.querySelectorAll(".locations article")]
    .map(
      (article, i) =>
        `<div class="pass-place">${badge(i ? "brindis" : "iglesia")}<div><strong>${article.querySelector("small").textContent}</strong><br>${article.querySelector("h3").textContent}${article.querySelector(".routes").outerHTML}</div></div>`,
    )
    .join("");
  root.innerHTML = `<div class="ticket" tabindex="-1">
   <img class="pass-art" src="correo/majo.jpg?v=mj2" width="560" height="154" alt="MaríaJosé · Mis XV años">
   <div class="pass-body">
   <div class="step">${badge("check")} Asistencia confirmada</div>
   <h3>${esc(names[0])}</h3>
   ${names
     .slice(1)
     .map((n) => "<div>" + esc(n) + "</div>")
     .join("")}
   <p>6 de febrero de 2027</p>
   ${places}
   ${calendarMenu("ticket")}
   <p class="signoff">¡Gracias por acompañarme!</p>
   </div></div><button id="exit">Cerrar sesión</button>`;
  if (!restoring) {
    $(".ticket").focus({ preventScroll: true });
    $(".ticket").scrollIntoView({ block: "center" });
  }
  $("#exit").onclick = logout;
}
async function logout() {
  try {
    await call("logout");
  } finally {
    remember(null);
    location.reload();
  }
}
async function dashboard() {
  const { mount } = await import("./panel.js?v=cal1");
  await mount({ call, logout, root, esc });
}
async function init() {
  try {
    try {
      token = localStorage.getItem(sessionKey) || undefined;
    } catch {}
    if (token) {
      if (admin) return await dashboard();
      const { invite, companions } = await call("session");
      return invite ? ticket(invite, true) : details(true, companions);
    }
    const pending = draft();
    if (pending?.email && pending.until > Date.now()) {
      email = pending.email;
      return verification(undefined, true);
    }
    const { enabled } = await call("status");
    if (enabled) {
      login();
      if (pending?.until) {
        draft({ email: pending.email });
        root.querySelector("[role=alert]").textContent =
          "El código venció. Solicita uno nuevo para continuar.";
      }
      return;
    }
    root.textContent = admin
      ? "Acceso pendiente de configuración."
      : "Las confirmaciones se habilitarán pronto.";
  } catch {
    if (root.querySelector("form")) return;
    root.textContent =
      "No pudimos cargar el formulario. Actualiza la página para volver a intentar.";
  }
}
if (admin) init();
else start();
function start() {
  let id = crypto.randomUUID();
  try {
    id = localStorage.getItem("mj") || id;
    localStorage.setItem("mj", id);
  } catch {}
  const track = (kind) => call("event", { kind, id }).catch(() => {});
  track("cover");
  $("#clock").insertAdjacentHTML("afterend", calendarMenu("landing"));
  const reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const observer = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.remove("waiting");
          observer.unobserve(entry.target);
        }
      }),
    { threshold: 0.08 },
  );
  document.querySelectorAll(".reveal").forEach((el) => {
    el.classList.add("waiting");
    observer.observe(el);
  });
  const frame = $(".frame"),
    gal = $(".gallery"),
    pics = [...gal.children];
  if (!reduced)
    for (let i = 0; i < 34; i++) {
      const flake = document.createElement("i");
      flake.textContent = "✦";
      flake.style.cssText =
        "left:" +
        (i % 2 ? 72 + Math.random() * 27 : Math.random() * 28) +
        "%;top:" +
        Math.random() * 100 +
        "%;animation-delay:-" +
        Math.random() * 6 +
        "s;font-size:" +
        (6 + Math.random() * 13) +
        "px";
      $(".dust").append(flake);
    }
  $(".open").addEventListener(
    "click",
    () => {
      track("cta_open");
      $("#portada").hidden = true;
      $("#contenido").hidden = false;
      $("#invitacion").focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
      init();
      if (reduced || !frame.animate) return;
      const curtain = document.createElement("div");
      curtain.className = "curtain";
      curtain.innerHTML = "<div></div><div></div>";
      document.body.append(curtain);
      const portrait = innerHeight >= innerWidth;
      const panels = [...curtain.children];
      const split = panels.map((panel, i) => {
        const distance = (i ? 1 : -1) * 55;
        const translate = portrait
          ? "translateY(" + distance + "%)"
          : "translateX(" + distance + "%)";
        return panel.animate(
          [{ transform: "none" }, { transform: translate + " scale(1.08)" }],
          {
            duration: 1250,
            easing: "cubic-bezier(.72,0,.16,1)",
            fill: "forwards",
          },
        );
      });
      split[0].finished.then(
        () => curtain.remove(),
        () => curtain.remove(),
      );
    },
    { once: true },
  );
  let pos = 0;
  function select(n) {
    pos = n;
    pics.forEach((p, i) => p.classList.toggle("active", i === n));
    $("output").value = String(n + 1).padStart(2, "0") + " / 10";
  }
  const photos = new IntersectionObserver(
    (entries) => {
      for (const item of entries)
        if (item.isIntersecting) {
          const img = item.target;
          img.src = img.dataset.src;
          photos.unobserve(img);
        }
    },
    { rootMargin: "330px" },
  );
  pics.forEach((p) => photos.observe(p.firstElementChild));
  const step = () => pics[1].offsetLeft - pics[0].offsetLeft;
  gal.onscroll = () =>
    select(Math.max(0, Math.min(9, Math.round(gal.scrollLeft / step()))));
  document.querySelectorAll(".controls button").forEach(
    (btn, i) =>
      (btn.onclick = () =>
        gal.scrollTo({
          left: ((pos + (i ? 1 : 9)) % 10) * step(),
          behavior: reduced ? "instant" : "smooth",
        })),
  );
  select(0);
  function tick() {
    const sec = Math.max(
      0,
      Math.floor((Date.parse("2027-02-06T15:45:00-06:00") - Date.now()) / 1000),
    );
    $("#clock").innerHTML = [86400, 3600, 60, 1]
      .map(
        (v, i) =>
          "<span><strong>" +
          String(Math.floor(sec / v) % [1e6, 24, 60, 60][i]).padStart(2, "0") +
          "</strong>" +
          ["Días", "Horas", "Minutos", "Segundos"][i] +
          "</span>",
      )
      .join("");
  }
  tick();
  setInterval(tick, 1000);
  const sound = $(".sound");
  const status = $("#music-status");
  let context, source;
  sound.onclick = async () => {
    if (sound.disabled) return;
    sound.disabled = true;
    sound.setAttribute("aria-busy", "true");
    status.textContent = "";
    try {
      context ??= new AudioContext();
      if (source && context.state === "running") {
        await context.suspend();
      } else {
        await context.resume();
        if (!source) {
          status.textContent = "Cargando música…";
          const response = await fetch("te-vaka.mp3");
          if (!response.ok) throw new Error("Audio no disponible");
          const buffer = await context.decodeAudioData(
            await response.arrayBuffer(),
          );
          source = createLoop(context, buffer);
          status.textContent = "";
        }
      }
    } catch {
      status.textContent =
        "No se pudo reproducir la música. Toca la nota para reintentar.";
    } finally {
      const playing = !!source && context.state === "running";
      sound.setAttribute("aria-pressed", String(playing));
      sound.setAttribute(
        "aria-label",
        playing ? "Pausar música" : "Reproducir música de Te Vaka",
      );
      sound.removeAttribute("aria-busy");
      sound.disabled = false;
    }
  };
}

// The file fades out at 2:37. Mix its intro over that fade once, then
// loop from the next sample so the guitar continues without a timer or seek.
function createLoop(context, buffer) {
  const rate = buffer.sampleRate;
  const end = Math.min(buffer.length, 157 * rate);
  const overlap = 5 * rate;
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < overlap; i++) {
      const gain = Math.sin((Math.min(1, i / (2.1 * rate)) * Math.PI) / 2);
      samples[end - overlap + i] += samples[i] * gain;
    }
  }
  const node = context.createBufferSource();
  node.buffer = buffer;
  node.loop = true;
  node.loopStart = overlap / rate;
  node.loopEnd = end / rate;
  node.connect(context.destination);
  node.start(0, 1.65);
  return node;
}

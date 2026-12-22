import { companionFields, editCompanions } from "./companions.js?v=3";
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
        "companions",
        "access",
        "settings",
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
    ["admin", "capacity", "access", "settings", "session"].includes(path)
  ) {
    remember(null);
    if (admin) location.reload();
    else return { invite: null };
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
function form(content, submit, fn) {
  root.innerHTML =
    "<form>" +
    content +
    '<button class="button">' +
    submit +
    '</button><div role="alert"></div></form>';
  const el = root.querySelector("form"),
    btn = el.querySelector(".button");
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
const emailField =
  '<label>Correo electrónico<input name="email" type="email" autocomplete="email" placeholder="tu@correo.com" required maxlength="254"></label>';
function login() {
  form(emailField, "Enviar código", async (data) => {
    email = data.email;
    const result = await call("code", { email });
    form(
      "<p>Escribe el código que enviamos a <b>" +
        esc(email) +
        '</b>. Tienes 10 minutos desde el envío para usarlo.</p><label>Código de acceso<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label><button type="button" id="back">Cambiar correo o reenviar</button>',
      "Verificar código",
      async (data) => {
        const r = await call("verify", { email, code: data.code });
        remember(r.token);
        return dashboard();
      },
    );
    $("#back").onclick = login;
    if (local && result.code) $("input[name=code]").value = result.code;
  });
}
let scriptReady;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve();
  if (!scriptReady)
    scriptReady = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const fail = () => {
        scriptReady = undefined;
        script.remove();
        reject(
          new Error(
            "No se pudo cargar la verificación. Revisa tu conexión o desactiva el bloqueador e intenta de nuevo.",
          ),
        );
      };
      const timeout = setTimeout(fail, 15000);
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.onload = () => {
        clearTimeout(timeout);
        window.turnstile ? resolve() : fail();
      };
      script.onerror = () => {
        clearTimeout(timeout);
        fail();
      };
      document.head.append(script);
    });
  return scriptReady;
}
async function challenge(sitekey) {
  if (local && sitekey === null) return "local-test";
  await loadTurnstile();
  const box = $("#automatic-check");
  let widget, timer;
  try {
    return await new Promise((resolve, reject) => {
      const fail = () =>
        reject(
          new Error(
            "No se pudo completar la verificación automática. Intenta de nuevo.",
          ),
        );
      timer = setTimeout(fail, 35000);
      widget = window.turnstile.render(box, {
        sitekey,
        action: "rsvp",
        language: "es",
        theme: "light",
        size: box.clientWidth < 300 ? "compact" : "flexible",
        retry: "never",
        callback: resolve,
        "error-callback": () => {
          fail();
          return true;
        },
        "expired-callback": fail,
        "timeout-callback": fail,
      });
    });
  } finally {
    clearTimeout(timer);
    if (widget != null) window.turnstile.remove(widget);
  }
}
const nameField = (label, key) =>
  "<label>" +
  label +
  '<input name="' +
  key +
  '" autocomplete="' +
  (key === "name" ? "name" : "off") +
  '" maxlength="90" minlength="2" required></label>';
function details({ sitekey, companions, settings }) {
  // The legacy fallback keeps older deployments compatible until the API is updated.
  const config = settings ?? {
    email: "required",
    phone: "required",
    confirmed: true,
    week: true,
    eve: true,
  };
  const fields = [
    {
      key: "email",
      label: "Correo electrónico",
      type: "email",
      autocomplete: "email",
      placeholder: "tu@correo.com",
      maxlength: 254,
    },
    {
      key: "phone",
      label: "WhatsApp",
      type: "tel",
      autocomplete: "tel",
      placeholder: "+502 0000 0000",
      maxlength: 24,
    },
  ];
  const contacts = fields.filter(({ key }) => config[key] !== "hidden");
  const notifications = [
    config.confirmed && "tu pase",
    (config.week || config.eve) &&
      (config.week && config.eve ? "dos recordatorios" : "un recordatorio"),
  ].filter(Boolean);
  const mailNote =
    contacts.some(({ key }) => key === "email") && notifications.length
      ? `<p>${config.email === "optional" ? "Si proporcionas tu correo, te enviaremos" : "Te enviaremos"} ${notifications.join(" y ")} por correo.</p>`
      : "";
  const saved = draft();
  const attempt = saved?.attempt || crypto.randomUUID();
  form(
    nameField("Tu nombre completo", "name") +
      contacts
        .map(
          ({ key, label, type, autocomplete, placeholder, maxlength }) =>
            `<label>${label}${config[key] === "optional" ? " (opcional)" : ""}<input name="${key}" type="${type}" autocomplete="${autocomplete}" placeholder="${placeholder}" maxlength="${maxlength}" ${config[key] === "required" ? "required" : ""}></label>`,
        )
        .join("") +
      (companions ? '<div class="companion-fields"></div>' : "") +
      mailNote +
      '<div id="automatic-check"></div>',
    "Confirmar asistencia",
    async (data) => {
      const guests = readGuests?.();
      draft({ ...data, guests, attempt });
      const current = await call("status");
      if (!current.enabled)
        throw new Error("Confirmación temporalmente no disponible.");
      if (
        current.settings &&
        Object.keys(config).some((key) => current.settings[key] !== config[key])
      ) {
        details(current);
        root.querySelector("[role=alert]").textContent =
          "La configuración cambió. Revisa tus datos y vuelve a confirmar.";
        return;
      }
      const proof = await challenge(current.sitekey ?? sitekey);
      const r = await call("confirm", {
        ...data,
        challenge: proof,
        guests,
        attempt,
      });
      remember(r.token);
      ticket(r.invite);
    },
  );
  const el = root.querySelector("form");
  for (const field of ["name", ...contacts.map(({ key }) => key)])
    el.elements.namedItem(field).value = saved?.[field] || "";
  const readGuests = companions
    ? companionFields(
        el.querySelector(".companion-fields"),
        saved?.guests,
        4,
        () => el.oninput(),
      )
    : null;
  el.oninput = () => {
    const data = Object.fromEntries(new FormData(el));
    draft({ ...data, guests: readGuests?.(), attempt });
  };
  if (sitekey)
    el.addEventListener("focusin", () => loadTurnstile().catch(() => {}), {
      once: true,
    });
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
   <img class="pass-art" src="correo/majo.jpg?v=mj3" width="560" height="154" alt="Maríajosé · Mis XV años">
   <div class="pass-body">
   <div class="step">${badge("check")} Asistencia confirmada</div>
   <h3>${esc(names[0])}</h3>
   ${names
     .slice(1)
     .map((n) => "<div>" + esc(n) + "</div>")
     .join("")}
   <button type="button" class="edit-companions">${names.length > 1 ? "Editar acompañantes" : "Agregar acompañantes"}</button>
   <div role="status" class="guest-status"></div>
   <p>6 de febrero de 2027</p>
   ${places}
   ${calendarMenu("ticket")}
   <div class="pass-actions">
    <a class="save-pass"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>Guardar imagen</a>
    <button type="button" class="share-pass" disabled aria-controls="share-options"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10 6-4M9 14l6 4"/></svg>Compartir</button>
    <div class="share-options" id="share-options" hidden><button type="button" class="copy-image">Copiar imagen</button><button type="button" class="copy-link">Copiar enlace público</button></div>
    <div role="status">Preparando imagen…</div>
   </div>
   <p class="signoff">¡Gracias por acompañarme!</p>
   </div></div><button id="exit">Cerrar sesión</button>`;
  if (!restoring) {
    $(".ticket").focus({ preventScroll: true });
    $(".ticket").scrollIntoView({ block: "center" });
  }
  const pass = $(".ticket");
  const edit = pass.querySelector(".edit-companions");
  edit.onclick = async () => {
    edit.disabled = true;
    try {
      const { invite } = await call("session");
      if (!invite) return location.reload();
      const previous = JSON.parse(invite.guests);
      if (invite.guests !== r.guests) ticket(invite, true);
      editCompanions({
        name: invite.name,
        guests: previous,
        seats: invite.seats,
        save: async (guests) => {
          const saved = await call("companions", { previous, guests });
          ticket({ ...invite, guests: JSON.stringify(saved.guests) }, true);
          $(".guest-status").textContent = "Acompañantes actualizados";
        },
      });
    } catch (err) {
      pass.querySelector(".guest-status").textContent = err.message;
    } finally {
      edit.disabled = false;
    }
  };
  import("./pase.js?v=mj3")
    .then(({ enableSharing }) => enableSharing(pass, names))
    .catch(() => {
      pass.querySelector(".pass-actions").textContent =
        "No se pudo preparar la imagen. Recarga la página para volver a intentar.";
    });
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
  const { mount } = await import("./panel.js?v=rsvp1");
  await mount({ call, logout, root, esc });
}
async function init() {
  try {
    try {
      token = localStorage.getItem(sessionKey) || undefined;
    } catch {}
    if (token) {
      if (admin) return await dashboard();
      const { invite } = await call("session");
      if (invite) return ticket(invite, true);
      remember(null);
    }
    const status = await call("status");
    if (status.enabled) return admin ? login() : details(status);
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
function setupPhotoZoom(pics, reduced) {
  const desktop = matchMedia(
    "(min-width: 1000px) and (hover: hover) and (pointer: fine)",
  );
  let zoom = null;
  function open(photo) {
    if (!desktop.matches || zoom?.open) return;
    zoom?.remove();
    const original = photo.closest("figure");
    const start = original.getBoundingClientRect();
    const dialog = document.createElement("dialog");
    dialog.className = "photo-zoom";
    dialog.setAttribute("aria-label", photo.alt);
    dialog.innerHTML = `<div class="photo-zoom-stage"><figure class="photo-zoom-card"><img alt=""><figcaption></figcaption></figure></div><button type="button" class="photo-zoom-close" aria-label="Cerrar fotografía ampliada" autofocus>×</button>`;
    const stage = dialog.querySelector(".photo-zoom-stage");
    const card = dialog.querySelector(".photo-zoom-card");
    const image = card.querySelector("img");
    const width = Number(photo.getAttribute("width"));
    const height = Number(photo.getAttribute("height"));
    image.src = photo.currentSrc || photo.dataset.src;
    image.alt = photo.alt;
    image.width = width;
    image.height = height;
    card.querySelector("figcaption").textContent =
      original.querySelector("figcaption").textContent;
    dialog.style.setProperty("--zoom-shape", width / height);
    card.style.setProperty(
      "--tape",
      getComputedStyle(original).getPropertyValue("--tape"),
    );
    dialog.querySelector(".photo-zoom-close").onclick = () => dialog.close();
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener(
      "close",
      () => {
        dialog.remove();
        if (zoom !== dialog) return;
        zoom = null;
        if (desktop.matches) photo.focus({ preventScroll: true });
      },
      { once: true },
    );
    if (!reduced) {
      dialog.addEventListener("pointermove", (event) => {
        const x = (event.clientX / innerWidth) * 2 - 1;
        const y = (event.clientY / innerHeight) * 2 - 1;
        card.style.setProperty("--rotate-x", `${-y * 12}deg`);
        card.style.setProperty("--rotate-y", `${x * 14}deg`);
        card.style.setProperty("--shine-x", `${50 + x * 42}%`);
        card.style.setProperty("--shine-y", `${50 + y * 42}%`);
      });
      dialog.addEventListener("pointerleave", () => {
        card.style.setProperty("--rotate-x", "0deg");
        card.style.setProperty("--rotate-y", "0deg");
      });
    }
    document.body.append(dialog);
    zoom = dialog;
    dialog.showModal();
    if (!reduced && stage.animate) {
      const target = stage.getBoundingClientRect();
      const scale = Math.min(
        start.width / target.width,
        start.height / target.height,
      );
      const x = start.left + start.width / 2 - target.left - target.width / 2;
      const y = start.top + start.height / 2 - target.top - target.height / 2;
      stage.animate(
        [
          {
            transform: `translate(${x}px, ${y}px) scale(${scale})`,
            opacity: 0.8,
          },
          { transform: "none", opacity: 1 },
        ],
        { duration: 380, easing: "cubic-bezier(.2,.75,.25,1)" },
      );
    }
  }
  function update() {
    for (const photo of pics) {
      if (desktop.matches) {
        photo.setAttribute("role", "button");
        photo.setAttribute("tabindex", "0");
        photo.setAttribute("aria-label", `Ampliar fotografía: ${photo.alt}`);
      } else {
        photo.removeAttribute("role");
        photo.removeAttribute("tabindex");
        photo.removeAttribute("aria-label");
      }
    }
    if (!desktop.matches && zoom?.open) zoom.close();
  }
  for (const photo of pics) {
    photo.addEventListener("click", () => open(photo));
    photo.addEventListener("keydown", (event) => {
      if (desktop.matches && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        open(photo);
      }
    });
  }
  desktop.addEventListener("change", update);
  update();
}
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
    pics = [...document.querySelectorAll(".memory-photo")];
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
  pics.forEach((pic) => photos.observe(pic));
  setupPhotoZoom(pics, reduced);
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

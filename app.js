const $ = (s) => document.querySelector(s),
  admin = document.body.classList.contains("admin"),
  root = $("#rsvp");
const local = location.hostname === "localhost";
const endpoint = local
  ? "http://localhost:8787"
  : "https://majo-xv-2027.kerp.workers.dev";
let token, email;
async function call(path, data = {}) {
  const response = await fetch(endpoint + "/" + path, {
    method: "POST",
    keepalive: path === "event",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ admin, token, ...data }),
  });
  const json = await response.json();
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
  const code = content.includes('name="code"');
  const detailsStep = content.includes('name="phone"');
  const step = detailsStep ? 3 : code ? 2 : 1;
  const legend = admin
    ? ""
    : `<div class="step">${badge(detailsStep ? "grupo" : code ? "check" : "sobre")} Paso ${step} de 3 · ${detailsStep ? "Invitados" : code ? "Verificación" : "Correo"}</div>`;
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
    el.querySelector("input").focus({ preventScroll: true });
    $(".paper").scrollIntoView({ block: "start" });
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
      const result = await call("code", { email });
      form(
        "<p>Escribe el código que enviamos a <b>" +
          esc(email) +
          '</b>. Tienes 10 minutos para usarlo.</p><label>Código de acceso<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label><button type="button" id="back">Cambiar correo o reenviar</button>',
        "Verificar código",
        async (data) => {
          const r = await call("verify", { email, code: data.code });
          token = r.token;
          if (admin) return dashboard();
          if (r.invite) return ticket(r.invite);
          details();
        },
      );
      $("#back").onclick = login;
      if (local && result.code) $("input[name=code]").value = result.code;
    },
  );
}
const nameField = (label, key) =>
  "<label>" +
  label +
  '<input name="' +
  key +
  '" autocomplete="' +
  (key === "name" ? "name" : "off") +
  '" maxlength="90" minlength="2" required></label>';
function details() {
  form(
    nameField("Tu nombre completo", "name") +
      '<label>WhatsApp<input type="tel" name="phone" autocomplete="tel" required maxlength="24" placeholder="+502 0000 0000"></label><label>¿Quién viene contigo?<select id="count"><option value="0">Solo yo</option><option value="1">1 acompañante</option><option value="2">2 acompañantes</option></select></label><div id="others"></div><p>Revisa los nombres antes de confirmar. Se guardará una sola invitación por correo.</p>',
    "Confirmar asistencia",
    async (data) =>
      ticket(
        (
          await call("confirm", {
            name: data.name,
            phone: data.phone,
            guests: [data.one, data.two].filter(Boolean),
          })
        ).invite,
      ),
  );
  $("#count").onchange = () => {
    const first = $("[name=one]")?.value || "",
      n = Number($("#count").value);
    $("#others").innerHTML =
      (n ? nameField("Nombre completo del acompañante 1", "one") : "") +
      (n > 1 ? nameField("Nombre completo del acompañante 2", "two") : "");
    if (n) $("[name=one]").value = first;
  };
}
function ticket(r) {
  const names = [r.name, ...JSON.parse(r.guests)];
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
   <img class="pass-art" src="correo/majo.jpg" width="560" height="154" alt="María José · Mis XV años">
   <div class="pass-body">
   <div class="step">${badge("check")} Asistencia confirmada</div>
   <h3>${esc(names[0])}</h3>
   ${names
     .slice(1)
     .map((n) => "<div>" + esc(n) + "</div>")
     .join("")}
   <p>${names.length} de 3 lugares · 6 de febrero de 2027</p>
   ${places}
   <a href="majo.ics" class="button" download="XV-de-Majo.ics">${badge("calendario")}Guardar en calendario</a>
   <p class="signoff">¡Gracias por acompañarme!</p>
   </div></div><button id="exit">Cerrar sesión</button>`;
  $(".ticket").focus({ preventScroll: true });
  $(".ticket").scrollIntoView({ block: "center" });
  $("#exit").onclick = logout;
}
async function logout() {
  try {
    await call("logout");
  } finally {
    location.reload();
  }
}
async function dashboard() {
  const { stats, list, managers } = await call("admin");
  const rows = list.map((r) => [
    r.name,
    r.email,
    r.phone,
    ...[JSON.parse(r.guests).join(", "), JSON.parse(r.guests).length + 1],
    (r.mail || "")
      .replaceAll("confirmed", "Confirmación")
      .replaceAll("week", "Semana")
      .replaceAll("eve", "Víspera")
      .replaceAll("sent", "enviado")
      .replaceAll("sending", "en proceso")
      .replaceAll("failed", "fallido"),
  ]);
  const count = (kind) => stats.find((s) => s.kind === kind)?.total ?? 0;
  const covers = count("cover"),
    clicks = count("cta_open");
  const visitors = stats.find((s) => s.kind === "cover")?.visitors ?? 0;
  const rate = covers
    ? (clicks / covers).toLocaleString("es-GT", {
        style: "percent",
        maximumFractionDigits: 1,
      })
    : "—";
  const history = count("visit")
    ? `<details><summary>Medición anterior</summary><p>${count("visit")} visitas · ${count("open")} aperturas por clic o desplazamiento. Estas cifras se excluyen de la tasa actual.</p></details>`
    : "";
  root.innerHTML =
    `<p>Visitas a la portada: ${covers} · Navegadores estimados: ${visitors}</p>
    <p>Clics en «Abrir invitación»: ${clicks} · Tasa de apertura: ${rate}</p>${history}<p>` +
    rows.length +
    " invitaciones · " +
    rows.reduce((n, r) => n + r[4], 0) +
    ' asistentes</p><input type="search" aria-label="Buscar" placeholder="Buscar nombre o correo"><div class="table"><table><thead><tr><th>Titular</th><th>Correo</th><th>WhatsApp</th><th>Acompañantes</th><th>Total</th><th>Correos</th></tr></thead><tbody></tbody></table></div><button id="refresh">Actualizar</button> · <button id="exit">Cerrar sesión</button>';
  const show = () =>
    ($("tbody").innerHTML = rows
      .filter((row) =>
        row.join(" ").toLowerCase().includes($("input").value.toLowerCase()),
      )
      .map(
        (row) =>
          "<tr>" + row.map((s) => "<td>" + esc(s) + "</td>").join("") + "</tr>",
      )
      .join(""));
  show();
  $("input").oninput = show;
  $("#exit").onclick = logout;
  if (managers) {
    const access = document.createElement("form");
    access.innerHTML =
      '<label>Autorizar acceso al panel<input type="email" placeholder="Correo del administrador" required></label><button class="button">Autorizar</button><div role="alert"></div>';
    root.append(access);
    async function change(target, grant) {
      try {
        await call("access", { target, grant });
        await dashboard();
      } catch (err) {
        access.querySelector("[role=alert]").textContent = err.message;
      }
    }
    access.onsubmit = (event) => {
      event.preventDefault();
      change(access.querySelector("input").value, true);
    };
    for (const m of managers) {
      const item = document.createElement("p");
      item.textContent = m.email;
      const remove = document.createElement("button");
      remove.textContent = "Retirar acceso";
      remove.onclick = () => {
        if (confirm("¿Retirar acceso a " + m.email + "?"))
          change(m.email, false);
      };
      item.append(remove);
      root.append(item);
    }
  }
  $("#refresh").onclick = () => dashboard().catch(logout);
}
async function init() {
  try {
    const { enabled } = await call("status");
    if (enabled) return login();
    root.textContent = admin
      ? "Acceso pendiente de configuración."
      : "Las confirmaciones se habilitarán pronto.";
  } catch {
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

import { editCompanions } from "./companions.js?v=3";
const $ = (s) => document.querySelector(s);
const paths = {
  search: "M17 17l5 5 M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0",
  filter:
    "M3 7h3m4 0h11M3 17h11m4 0h3 M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  people:
    "M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2q0-5 8-5t8 5v2M18 5q5 3 0 6m2 4q3 1 3 5",
  chart: "M3 3v18h18M7 15l5-6 4 3 5-7",
  refresh: "M20 10a8.5 8.5 0 1 0-1 7M20 4v6h-6",
  exit: "M10 3H4v18h6M9 12h12m-5-5 5 5-5 5",
  close: "M6 6l12 12M18 6 6 18",
  next: "M9 6l6 6-6 6",
  prev: "M15 6l-6 6 6 6",
  key: "M12 11a5 5 0 1 0-2-2l-8 8v5h5v-4h4v-4z",
  mail: "M2 5h20v14H2zM2 5l10 8L22 5",
  settings: "M4 7h16M4 17h16M9 7v-3m0 3v3M15 17v-3m0 3v3",
  eye: "M1 12Q12-4 23 12 12 28 1 12 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  click: "M7 7l14 5-6 2-2 7zM4 1l1 3M1 8h2M10 4l2-2M5 12l-2 2",
  percent:
    "M5 19 19 5M9 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M20 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  browser: "M2 4h20v16H2zM2 9h20M6 6.5h.1M9 6.5h.1",
};
const icon = (k) =>
  `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const btn = (id, k, title) =>
  `<button id="${id}" title="${title}" aria-label="${title}">${icon(k)}</button>`;
const fold = (s) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const localDay = (t) => new Date(t - 21600000).toISOString().slice(0, 10);
const date = new Intl.DateTimeFormat("es-GT", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "America/Guatemala",
});
const states = {
  sent: "Enviado",
  failed: "Fallido",
  sending: "En proceso",
  pending: "Pendiente",
  disabled: "Desactivado",
  noEmail: "Sin correo",
};
const types = {
  confirmed: "Confirmación",
  week: "Semana previa",
  eve: "Víspera",
};
function prepare(r, settings) {
  const guests = JSON.parse(r.guests),
    mails = (r.mail || "")
      .split(",")
      .filter(Boolean)
      .map((pair) => pair.split(":"));
  const status = !r.email
    ? "noEmail"
    : settings && !["confirmed", "week", "eve"].some((key) => settings[key])
      ? "disabled"
      : ["failed", "sending", "sent"].find((s) =>
          mails.some(([, v]) => v === s),
        ) || "pending";
  return {
    ...r,
    guests,
    mails,
    status,
    size: guests.length + 1,
    search: fold(
      [
        r.name,
        r.email || "",
        r.phone || "",
        (r.phone || "").replace(/\D/g, ""),
        ...guests,
      ].join(" "),
    ),
  };
}
const calendars = {
  google: "Google Calendar",
  apple: "Apple Calendar",
  outlook: "Outlook",
};
const sources = {
  landing: "Invitación",
  ticket: "Pase",
  confirmed: "Correo de confirmación",
  week: "Una semana antes",
  eve: "Un día antes",
};
function trends({ history, today, list, calendar = [] }, days) {
  const buckets = new Map(
    history.map((h) => [h.day, { ...h, invites: 0, people: 0 }]),
  );
  for (const r of list) {
    const day = localDay(r.created);
    if (!buckets.has(day))
      buckets.set(day, {
        covers: 0,
        browsers: 0,
        clicks: 0,
        invites: 0,
        people: 0,
      });
    const b = buckets.get(day);
    b.invites++;
    b.people += r.size;
  }
  for (const { day, kind, total } of calendar) {
    const provider = kind.split("_")[1];
    const bucket = buckets.get(day) ?? {};
    bucket[provider] = (bucket[provider] ?? 0) + total;
    buckets.set(day, bucket);
  }
  const sum = {
    google: 0,
    apple: 0,
    outlook: 0,
    covers: 0,
    browsers: 0,
    clicks: 0,
    invites: 0,
    people: 0,
  };
  const entries = [...buckets].sort(([a], [b]) => a.localeCompare(b));
  let j = 0;
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(Date.parse(today) - (days - i - 1) * 86400000)
      .toISOString()
      .slice(0, 10);
    while (j < entries.length && entries[j][0] <= day) {
      const b = entries[j++][1];
      for (const k in sum) sum[k] += b[k] ?? 0;
    }
    return { ...sum, rate: sum.covers ? sum.clicks / sum.covers : null };
  });
}
function draw(data) {
  const days = Number($("#days").value),
    series = trends(data, days);
  $("#lines").innerHTML = [
    ["people", "Asistentes", "people"],
    ["invites", "Invitaciones confirmadas", "mail"],
    ["covers", "Visitas a la portada", "eye"],
    ["browsers", "Navegadores estimados", "browser"],
    ["clicks", "Clics en «Abrir invitación»", "click"],
    ["rate", "Tasa de apertura", "percent"],
    ...Object.entries(calendars).map(([k, label]) => [k, label, "chart"]),
  ]
    .map(([key, label, symbol]) => {
      const values = series.map((s) => s[key]),
        valid = values.filter((v) => v !== null);
      const low = Math.min(...valid),
        high = Math.max(...valid);
      const points = values
        .map((v, i) =>
          v === null
            ? ""
            : (i * 240) / (days - 1) +
              "," +
              (high === low ? 14 : 26 - (24 * (v - low)) / (high - low)),
        )
        .join(" ");
      const fmt = (v) =>
        v === null
          ? "—"
          : v.toLocaleString("es-GT", {
              style: key === "rate" ? "percent" : "decimal",
              maximumFractionDigits: 1,
            });
      const breakdown =
        key in calendars
          ? `<details><summary>Ver origen de los clics</summary>${Object.entries(
              sources,
            )
              .map(
                ([s, name]) =>
                  `<div class="source">${name}<b>${data.stats.find((r) => r.kind === "cal_" + key + "_" + s)?.total ?? 0}</b></div>`,
              )
              .join("")}</details>`
          : "";
      return `${key === "google" ? '<h3 class="cal-title">Clics en calendarios</h3>' : ""}<div class="metric"><div>${icon(symbol)}${label}</div><strong>${fmt(values.at(-1))}</strong><svg class="spark" role="img" aria-label="Hace ${days - 1} días, ${fmt(values[0])}. Hoy, ${fmt(values.at(-1))}" viewBox="0 0 240 28" preserveAspectRatio="none"><polyline points="${valid.length === 1 ? "232,14 240,14" : points}" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8" fill="none" vector-effect="non-scaling-stroke"/></svg>${breakdown}</div>`;
    })
    .join("");
}
export async function mount({ call, logout, root, esc }) {
  let data,
    page = 1;
  async function load() {
    const result = await call("admin");
    data = {
      ...result,
      list: result.list.map((row) => prepare(row, result.settings)),
    };
  }
  await load();
  document.body.classList.add("ready");
  root.innerHTML = `
 <nav><div class="brand"><img src="apple-touch-icon.png" alt="">Maríajosé</div>
 ${data.managers ? btn("access", "key", "Administrar accesos") : ""}${data.settings ? btn("settings", "settings", "Configurar confirmaciones") : ""}${btn("refresh", "refresh", "Actualizar")}${btn("exit", "exit", "Cerrar sesión")}</nav>
 <div class="layout"><div id="rail"></div><div class="content">
 <small>Mis XV años · 06 feb 2027</small>
 <div class="heading"><h1>Invitados</h1><button id="metrics">${icon("chart")}Métricas</button></div>
 <div id="summary"></div><div id="feedback" role="status"></div><div id="error" role="alert"></div>
 <div class="sheet">
 <div class="tools"><div class="search">${icon("search")}<input id="search" type="search" placeholder="Buscar invitados" aria-label="Buscar por nombre, acompañante, correo o teléfono"></div>
 <button id="filter" aria-expanded="false" aria-controls="filters">${icon("filter")}<span>Filtros</span></button></div>
 <div id="filters" hidden>
 <label>Grupo<select id="size"><option value="">Todos</option><option value="1">1 persona</option><option value="2">2 personas</option><option value="3">3 personas</option><option value="4">4 personas</option></select></label>
 <label>Correos<select id="state"><option value="">Todos</option>${Object.entries(
   states,
 )
   .map(([v, s]) => `<option value="${v}">${s}</option>`)
   .join("")}</select></label>
 <label>Orden<select id="sort"><option value="new">Más recientes</option><option value="old">Más antiguas</option><option value="az">Nombre A–Z</option><option value="za">Nombre Z–A</option></select></label>
 <button id="reset">Limpiar</button></div>
 <table aria-label="Invitaciones confirmadas"><thead><tr><th>Titular</th><th>WhatsApp</th><th>Asist. / cupo</th><th>Correos</th><th>Fecha</th><th></th></tr></thead><tbody></tbody></table>
 <div class="pages"><span id="range" aria-live="polite"></span><select id="limit" aria-label="Filas por página"><option>10</option><option>25</option><option>50</option></select>${btn("prev", "prev", "Página anterior")}<span id="page"></span>${btn("next", "next", "Página siguiente")}</div>
 </div></div></div>
 <dialog id="drawer" aria-label="Métricas"></dialog>
 <aside><div class="heading"><h2>Métricas</h2>${btn("closeStats", "close", "Cerrar métricas")}</div>
 <label>Tendencia acumulada<select id="days"><option value="7">Últimos 7 días</option><option value="30" selected>Últimos 30 días</option><option value="90">Últimos 90 días</option></select></label><div id="lines"></div></aside>
 <dialog id="accesses" aria-label="Administrar accesos" aria-describedby="access-help"><div class="heading"><h2>Accesos</h2>${btn("closeAccess", "close", "Cerrar accesos")}</div><p id="access-help">Ingresa el correo del nuevo administrador para darle acceso al panel.</p><form><label>Correo del administrador<input type="email" placeholder="nombre@correo.com" required></label><button class="button">Autorizar</button><div role="alert"></div></form><div id="managers"></div></dialog>
 <dialog id="rsvp-settings" aria-label="Configuración de confirmaciones"><div class="heading"><h2>Confirmaciones</h2>${btn("closeSettings", "close", "Cerrar configuración")}</div>
 <form class="settings-form"><p>El nombre y los acompañantes se solicitan siempre. Configura los datos de contacto de los invitados.</p>
 <fieldset><legend>Campos del formulario</legend>
 ${[
   ["email", "Correo electrónico"],
   ["phone", "WhatsApp"],
 ]
   .map(
     ([key, label]) =>
       `<label>${label}<select name="${key}"><option value="hidden">Oculto</option><option value="optional">Opcional</option><option value="required">Obligatorio</option></select></label>`,
   )
   .join("")}</fieldset>
 <fieldset><legend>Correos a invitados</legend><p>Solo se envían a personas con correo registrado, incluidos los pendientes anteriores.</p>
 ${[
   ["confirmed", "Correo de confirmación y pase"],
   ["week", "Recordatorio una semana antes"],
   ["eve", "Recordatorio el día anterior"],
 ]
   .map(
     ([key, label]) =>
       `<label class="settings-check"><input name="${key}" type="checkbox">${label}</label>`,
   )
   .join("")}</fieldset>
 <p>El acceso al panel por código de correo sigue habilitado para los administradores.</p><button class="button">Guardar configuración</button><div role="alert" aria-live="polite"></div></form></dialog>`;
  const wide = matchMedia("(min-width: 1040px)");
  function place() {
    $("#drawer").close();
    $(wide.matches ? "#rail" : "#drawer").append($("aside"));
  }
  place();
  wide.onchange = place;
  $("#metrics").onclick = () => $("#drawer").showModal();
  $("#drawer").onclick = (e) => {
    if (
      e.target === $("#drawer") &&
      e.clientX > $("#drawer").getBoundingClientRect().right
    )
      $("#drawer").close();
  };
  $("#closeStats").onclick = () => $("#drawer").close();
  $("#days").onchange = () => draw(data);
  $("#exit").onclick = logout;
  $("#filter").onclick = () => {
    const box = $("#filters");
    box.hidden = !box.hidden;
    $("#filter").setAttribute("aria-expanded", !box.hidden);
  };
  function show() {
    const query = fold($("#search").value),
      size = $("#size").value,
      state = $("#state").value,
      order = $("#sort").value;
    const filtered = data.list.filter(
      (r) =>
        (!size || +size === r.size) &&
        (!state || state === r.status) &&
        r.search.includes(query),
    );
    if (order === "old") filtered.reverse();
    if (["az", "za"].includes(order))
      filtered.sort(
        (a, b) =>
          a.name.localeCompare(b.name, "es") * (order === "az" ? 1 : -1),
      );
    const n = filtered.length,
      limit = +$("#limit").value,
      pages = Math.max(1, Math.ceil(n / limit));
    page = Math.min(page, pages);
    const start = (page - 1) * limit;
    const active = Number(!!size) + Number(!!state);
    $("#filter span").textContent = "Filtros" + (active ? " · " + active : "");
    const seats = filtered.reduce((s, r) => s + (r.seats ?? 4), 0);
    const total = filtered.reduce((s, r) => s + r.size, 0);
    $("#summary").textContent =
      `${n} ${n === 1 ? "invitación" : "invitaciones"} · ${total} ${total === 1 ? "asistente" : "asistentes"} · ${seats} ${seats === 1 ? "lugar" : "lugares"}`;
    $("#range").textContent = n
      ? `${start + 1}–${Math.min(start + limit, n)} de ${n}`
      : "0 resultados";
    $("#page").textContent = page + " / " + pages;
    $("#prev").disabled = page === 1;
    $("#next").disabled = page === pages;
    $("tbody").innerHTML =
      filtered
        .slice(start, start + limit)
        .map((r, i) => {
          const initials = r.name
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0])
            .join("")
            .toUpperCase();
          const when = date.format(r.created);
          return `<tr class="record"><td><div class="who"><span class="avatar">${esc(initials)}</span><div><b>${esc(r.name)}</b><div>${esc(r.email || "")}</div></div></div></td><td>${esc(r.phone || "—")}</td><td><span class="group">${icon("people")}${r.size}/${r.seats ?? 4}</span></td><td><span class="pill ${r.status}">${states[r.status]}</span></td><td>${when}</td>
 <td><button aria-controls="detail${i}" aria-label="Detalles de ${esc(r.name).replaceAll('"', "&quot;")}" aria-expanded="false">${icon("next")}</button></td></tr>
 <tr id="detail${i}" hidden><td colspan="6"><div class="detail"><div><b>Titular</b>${esc(r.name)}${r.email ? `<br>${esc(r.email)}` : ""}${r.phone ? `<br>${esc(r.phone)}` : ""}</div><div><b>Acompañantes</b>${r.guests.map(esc).join("<br>") || "Sin acompañantes"}<br><button type="button" class="edit-companions">Editar acompañantes</button></div><div><b>Correos</b>${r.mails.map(([kind, v]) => types[kind] + " · " + states[v]).join("<br>") || states[r.status]}</div><div><b>Confirmación</b>${when}</div><form class="capacity"><label>Cupo total, incluido el titular<input type="number" aria-label="Cupo total" required min="${r.size}" max="4" step="1" inputmode="numeric" value="${r.seats ?? 4}"></label><button class="button">Guardar cupo</button><span role="status"></span></form></div></td></tr>`;
        })
        .join("") ||
      `<tr><td class="empty" colspan="6">${data.list.length ? "Sin coincidencias. Prueba con otro nombre o cambia los filtros." : "Aún no hay invitaciones confirmadas."}</td></tr>`;
    document.querySelectorAll(".capacity").forEach((form, i) => {
      const r = filtered[start + i];
      form.closest(".detail").querySelector(".edit-companions").onclick =
        () => {
          editCompanions({
            name: r.name,
            guests: r.guests,
            seats: r.seats,
            save: async (guests) => {
              const updated = await call("companions", {
                target: r.id ?? r.email,
                guests,
                previous: r.guests,
              });
              Object.assign(
                r,
                prepare(
                  { ...r, guests: JSON.stringify(updated.guests) },
                  data.settings,
                ),
              );
              render();
              $("#feedback").textContent =
                "Acompañantes actualizados · " + r.name;
            },
          });
        };
      form.onsubmit = async (event) => {
        event.preventDefault();
        const button = form.querySelector("button"),
          field = form.querySelector("input"),
          msg = form.querySelector("[role=status]");
        button.disabled = true;
        field.disabled = true;
        msg.textContent = "Guardando…";
        try {
          const { seats } = await call("capacity", {
            target: r.id ?? r.email,
            seats: field.valueAsNumber,
          });
          r.seats = seats;
          if (!form.isConnected) return;
          show();
          const detail = $("#detail" + i);
          detail.previousElementSibling.querySelector("button").click();
          detail.querySelector("[role=status]").textContent = "Cupo guardado";
        } catch (error) {
          msg.textContent = error.message;
        } finally {
          button.disabled = false;
          field.disabled = false;
        }
      };
    });
  }
  $("tbody").onclick = (e) => {
    const row = e.target.closest(".record");
    if (!row) return;
    const detail = row.nextElementSibling;
    detail.hidden = !detail.hidden;
    row.querySelector("button").setAttribute("aria-expanded", !detail.hidden);
  };
  const first = () => {
    page = 1;
    show();
  };
  $("#search").oninput = first;
  for (const id of ["size", "state", "sort", "limit"])
    $("#" + id).onchange = first;
  $("#reset").onclick = () => {
    for (const id of ["size", "state", "sort"]) $("#" + id).selectedIndex = 0;
    $("#search").value = "";
    first();
  };
  for (const dir of ["next", "prev"])
    $("#" + dir).onclick = () => {
      page += dir === "next" ? 1 : -1;
      show();
      $(".tools").scrollIntoView({ block: "start" });
    };
  function render() {
    show();
    draw(data);
    if (data.managers)
      $("#managers").innerHTML = data.managers
        .map(
          (m, i) =>
            `<div>${esc(m.email)}<button data-index="${i}">Retirar acceso</button></div>`,
        )
        .join("");
  }
  render();
  if (data.settings) {
    const dialog = $("#rsvp-settings");
    const form = dialog.querySelector("form");
    const message = form.querySelector("[role=alert]");
    $("#settings").onclick = () => {
      for (const key of ["email", "phone"])
        form.elements[key].value = data.settings[key];
      for (const key of ["confirmed", "week", "eve"])
        form.elements[key].checked = data.settings[key];
      message.textContent = "";
      dialog.showModal();
    };
    $("#closeSettings").onclick = () => dialog.close();
    form.onsubmit = async (event) => {
      event.preventDefault();
      const button = form.querySelector(".button");
      button.disabled = true;
      message.textContent = "Guardando…";
      try {
        const settings = Object.fromEntries(
          ["email", "phone"].map((key) => [key, form.elements[key].value]),
        );
        for (const key of ["confirmed", "week", "eve"])
          settings[key] = form.elements[key].checked;
        const result = await call("settings", { settings });
        data.settings = result.settings;
        await load();
        render();
        dialog.close();
        $("#feedback").textContent = "Configuración de confirmaciones guardada";
      } catch (error) {
        message.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    };
  }
  $("#refresh").onclick = async () => {
    $("#refresh").disabled = true;
    try {
      await load();
      render();
      $("#error").textContent = "";
    } catch (e) {
      $("#error").textContent = e.message;
    } finally {
      $("#refresh").disabled = false;
    }
  };
  if (data.managers) {
    $("#access").onclick = () => $("#accesses").showModal();
    $("#closeAccess").onclick = () => $("#accesses").close();
    const form = $("#accesses form");
    async function change(target, grant) {
      const msg = form.querySelector("[role=alert]");
      msg.textContent = "";
      try {
        await call("access", { target, grant });
        await load();
        render();
        form.reset();
      } catch (e) {
        msg.textContent = e.message;
      }
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      change(form.querySelector("input").value, true);
    };
    $("#managers").onclick = (e) => {
      if (!e.target.matches("button")) return;
      const target = data.managers[e.target.dataset.index].email;
      if (confirm("¿Retirar acceso a " + target + "?")) change(target, false);
    };
  }
}

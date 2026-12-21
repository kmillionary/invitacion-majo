export function companionFields(
  container,
  initial,
  seats = 4,
  changed = () => {},
) {
  const limit = Math.min(3, (seats ?? 4) - 1);
  const values = initial?.slice() ?? [];
  container.innerHTML =
    '<label>¿Cuántos acompañantes llevarás?<select id="count" required><option value="" disabled>Elige una cantidad</option><option value="0">Ninguno</option></select></label><div id="others"></div>';
  const count = container.querySelector("select"),
    others = container.querySelector("#others");
  if (limit) count.options[0].textContent = `Elige de 0 a ${limit}`;
  for (let i = 1; i <= limit; i++)
    count.add(
      new Option(i + (i === 1 ? " acompañante" : " acompañantes"), String(i)),
    );
  count.value = initial ? String(initial.length) : limit ? "" : "0";
  function read() {
    return count.value === ""
      ? undefined
      : values.slice(0, +count.value).map((s) => s.trim());
  }
  function draw() {
    others.replaceChildren();
    for (let i = 0; i < Number(count.value); i++) {
      const row = document.createElement("div");
      row.className = "companion-row";
      row.innerHTML = `<label>Nombre del acompañante ${i + 1}<input name="guest${i}" placeholder="Nombre completo" required minlength="2" maxlength="90" autocomplete="off"></label><button type="button" aria-label="Quitar acompañante ${i + 1}">Quitar</button>`;
      const input = row.querySelector("input");
      input.value = values[i] ??= "";
      input.oninput = () => {
        values[i] = input.value;
        changed();
      };
      row.querySelector("button").onclick = () => {
        values.splice(i, 1);
        count.value = String(+count.value - 1);
        draw();
        changed();
        count.focus({ preventScroll: true });
      };
      others.append(row);
    }
  }
  count.onchange = () => {
    draw();
    changed();
  };
  draw();
  return read;
}
export function editCompanions({ name, guests, seats, save }) {
  const dialog = document.createElement("dialog");
  dialog.className = "companion-dialog";
  dialog.setAttribute("aria-label", "Editar acompañantes");
  dialog.innerHTML = `<h2>Acompañantes</h2><p></p><form><div class="companion-fields"></div><div role="alert"></div><button class="button">Guardar cambios</button><button type="button" class="cancel">Cancelar</button></form>`;
  dialog.querySelector("p").textContent = "Titular · " + name;
  const form = dialog.querySelector("form");
  const read = companionFields(
    form.querySelector(".companion-fields"),
    guests,
    seats,
  );
  form.querySelector(".cancel").onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.oncancel = (event) => {
    if (form.hasAttribute("aria-busy")) event.preventDefault();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const next = read();
    if (JSON.stringify(next) === JSON.stringify(guests)) return dialog.close();
    form.setAttribute("aria-busy", "true");
    for (const el of form.elements) el.disabled = true;
    try {
      await save(next);
      dialog.close();
    } catch (err) {
      form.querySelector("[role=alert]").textContent = err.message;
    } finally {
      form.removeAttribute("aria-busy");
      for (const el of form.elements) el.disabled = false;
    }
  };
  document.body.append(dialog);
  dialog.showModal();
}

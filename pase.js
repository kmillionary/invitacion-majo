// Only render the public event details and the names shown on this pass.
async function card(ticket, names) {
  const banner = ticket.querySelector(".pass-art");
  const icons = [...ticket.querySelectorAll(".pass-icon")].slice(0, 3);
  await Promise.all(
    [banner, ...icons].map((img) => img.decode().catch(() => null)),
  );
  await Promise.all(
    ["17px Sans", "36px SerifM", "34px Flor"].map((font) =>
      document.fonts.load(font).catch(() => null),
    ),
  );
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const sea = "#104e49",
    gold = "#915814";
  const lines = (text, font, width) => {
    ctx.font = font;
    const result = [];
    let line = "";
    for (const part of text.trim().split(/\s+/)) {
      if (line && ctx.measureText(line + " " + part).width > width) {
        result.push(line);
        line = "";
      }
      if (line) line += " ";
      for (const ch of part) {
        if (ctx.measureText(line + ch).width > width) {
          result.push(line);
          line = "";
        }
        line += ch;
      }
    }
    result.push(line);
    return result;
  };
  const headings = names.map((name, i) => {
    const font = i
      ? "22px Sans"
      : name.length > 32
        ? "32px SerifM"
        : "40px SerifM";
    return { font, rows: lines(name, font, 490), height: i ? 32 : 43 };
  });
  const locations = [...document.querySelectorAll(".locations article")].map(
    (article) => ({
      time: article.querySelector("small").textContent,
      title: lines(article.querySelector("h3").textContent, "26px SerifM", 425),
      address: lines(article.querySelector("p").textContent, "17px Sans", 425),
    }),
  );
  const height =
    154 +
    80 +
    headings.reduce((n, h) => n + h.rows.length * h.height, 0) +
    64 +
    locations.reduce(
      (n, l) => n + 73 + l.title.length * 32 + l.address.length * 24,
      0,
    ) +
    125;
  canvas.width = 1120;
  canvas.height = height * 2;
  ctx.scale(2, 2);
  ctx.fillStyle = "#fffaf0";
  ctx.fillRect(0, 0, 560, height);
  function text(value, y, font, color = sea, x = 280) {
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.textAlign = x === 280 ? "center" : "left";
    ctx.fillText(value, x, y);
  }
  function rule(y) {
    ctx.strokeStyle = "#dcb77a";
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(34, y);
    ctx.lineTo(526, y);
    ctx.stroke();
  }
  if (banner.naturalWidth) ctx.drawImage(banner, 0, 0, 560, 154);
  else {
    text("MIS XV AÑOS", 56, "16px Sans", gold);
    text("Maríajosé", 120, "60px Flor");
  }
  const label = "ASISTENCIA CONFIRMADA";
  ctx.font = "14px Sans";
  const start = (560 - ctx.measureText(label).width - 34) / 2;
  if (icons[0]?.naturalWidth) ctx.drawImage(icons[0], start, 181, 24, 24);
  text(label, 198, "14px Sans", gold, start + 34);
  let y = 234;
  for (const h of headings)
    for (const row of h.rows) {
      text(row, y + h.height * 0.55, h.font);
      y += h.height;
    }
  text("Sábado 6 de febrero de 2027", y + 24, "19px Sans");
  y += 64;
  for (const [i, l] of locations.entries()) {
    rule(y);
    if (icons[i + 1]?.naturalWidth)
      ctx.drawImage(icons[i + 1], 34, y + 26, 40, 40);
    text(l.time, y + 39, "17px Sans", gold, 90);
    y += 44;
    for (const row of l.title) {
      text(row, y + 27, "26px SerifM", sea, 90);
      y += 32;
    }
    y += 5;
    for (const row of l.address) {
      text(row, y + 19, "17px Sans", "#514431", 90);
      y += 24;
    }
    y += 24;
  }
  rule(y);
  text("¡Gracias por acompañarme!", y + 55, "36px Flor", gold);
  ctx.fillStyle = sea;
  ctx.fillRect(0, height - 48, 560, 48);
  text("xvdemajo.com", height - 18, "16px Sans", "#fff3d8");
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(
              new File([blob], "XV-de-Mariajose.png", { type: "image/png" }),
            )
          : reject(new Error("PNG")),
      "image/png",
    ),
  );
}

export async function enableSharing(ticket, names) {
  const area = ticket.querySelector(".pass-actions");
  const download = area.querySelector("a"),
    share = area.querySelector("button"),
    msg = area.querySelector("[role=status]");
  const url = "https://xvdemajo.com/";
  const file = await card(ticket, names);
  const blobURL = URL.createObjectURL(file);
  download.href = blobURL;
  download.download = file.name;
  share.disabled = false;
  msg.textContent = "";
  const fallback = area.querySelector(".share-options");
  const copyImage = fallback.querySelector(".copy-image");
  const copyLink = fallback.querySelector(".copy-link");
  copyImage.hidden = !(window.ClipboardItem && navigator.clipboard?.write);
  copyImage.onclick = async () => {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": file }),
      ]);
      msg.textContent = "Imagen copiada. Pégala en tu conversación.";
    } catch {
      msg.textContent =
        "Usa «Guardar imagen» para adjuntarla en tu conversación.";
    }
  };
  copyLink.onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      msg.textContent = "Enlace público copiado.";
    } catch {
      msg.textContent = url;
    }
  };
  share.onclick = async () => {
    msg.textContent = "";
    try {
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "XV de Maríajosé" });
        return;
      }
    } catch (err) {
      if (err.name === "AbortError") return;
    }
    fallback.hidden = !fallback.hidden;
    share.setAttribute("aria-expanded", String(!fallback.hidden));
    if (!fallback.hidden)
      msg.textContent =
        "También puedes guardar el pase y adjuntarlo en tu conversación.";
  };
}

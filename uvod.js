// Karta "Dnes ordinujeme" na úvodní stránce. Hodiny bere z tabulky na téže stránce.
(() => {
  const dnes = new Date();
  const rok = dnes.getFullYear();

  // Velikonoční neděle (Gaussův algoritmus), pohyblivé jsou jen Velký pátek a Velikonoční pondělí.
  function velikonoce(r) {
    const a = r % 19;
    const b = Math.floor(r / 100);
    const c = r % 100;
    const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const n = h + l - 7 * m + 114;
    return new Date(r, Math.floor(n / 31) - 1, (n % 31) + 1);
  }

  function jeSvatek(datum) {
    const pevne = ["1.1", "1.5", "8.5", "5.7", "6.7", "28.9", "28.10", "17.11", "24.12", "25.12", "26.12"];
    if (pevne.includes(`${datum.getDate()}.${datum.getMonth() + 1}`)) return true;
    const nedele = velikonoce(rok);
    return [-2, 1].some((posun) => {
      const den = new Date(nedele);
      den.setDate(den.getDate() + posun);
      return den.toDateString() === datum.toDateString();
    });
  }

  const nadpis = document.getElementById("dnes-nadpis");
  const seznam = document.getElementById("dnes-seznam");
  const denVTydnu = dnes.getDay();
  const nazevDne = dnes.toLocaleDateString("cs-CZ", { weekday: "long", day: "numeric", month: "numeric" });

  if (jeSvatek(dnes) || denVTydnu === 0 || denVTydnu === 6) {
    nadpis.textContent = "Dnes neordinujeme";
    document.getElementById("dnes-text").textContent =
      `Je ${nazevDne} O víkendech a svátcích máme zavřeno.`;
    return;
  }

  nadpis.textContent = "Dnes ordinujeme";
  document.getElementById("dnes-text").textContent = nazevDne;
  const tabulka = document.querySelector("#hodiny table");
  const ordinace = [...tabulka.tHead.rows[0].cells].slice(1);
  const hodiny = [...tabulka.tBodies[0].rows[denVTydnu - 1].cells].slice(1);
  const minuty = (cas) => cas.split(":").reduce((h, m) => Number(h) * 60 + Number(m));
  const ted = dnes.getHours() * 60 + dnes.getMinutes();

  seznam.replaceChildren(...hodiny.map((bunka, i) => {
    const [od, konec] = bunka.textContent.split("–").map(minuty);
    const radek = document.createElement("li");
    const nazev = document.createElement("span");
    nazev.textContent = ordinace[i].textContent;
    const cas = document.createElement("strong");
    cas.textContent = bunka.textContent;
    const stav = document.createElement("small");
    const otevreno = ted >= od && ted < konec;
    stav.textContent = otevreno ? "právě otevřeno" : ted < od ? "otevře se později" : "už zavřeno";
    stav.className = otevreno ? "otevreno" : "";
    radek.append(nazev, cas, stav);
    return radek;
  }));
})();

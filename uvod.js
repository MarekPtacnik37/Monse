// Karta "Dnes ordinujeme" na úvodní stránce. Hodiny bere z tabulky na téže stránce.
(() => {
  const dnes = new Date();

  const nadpis = document.getElementById("dnes-nadpis");
  const seznam = document.getElementById("dnes-seznam");
  const denVTydnu = dnes.getDay();
  const nazevDne = dnes.toLocaleDateString("cs-CZ", { weekday: "long", day: "numeric", month: "numeric" });

  if (!ordinujeSe(dnes)) {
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

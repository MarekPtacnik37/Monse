// Záložka Přehled: rozpis všech zaměstnanců na měsíc s filtry. Vidí ho každý zaměstnanec.
const prehled = (() => {
  const OBORY = { PL: "Praktický lékař", GE: "Gastroenterologie" };
  const SKUPINY = { lekari: "Lékaři", sestry: "Sestry", ostatni: "Ostatní" };
  let mesic = "";
  let smeny = [];

  const zprava = (text, jeChyba) => ukazZpravu("zprava-prehled", text, jeChyba);

  // "GE Hlavní budova 2" = obor GE, budova "Hlavní budova", místnost 2.
  function rozeber(smena) {
    const [, obor = "", budova, cislo = ""] = /^(?:(\p{Lu}{2,3})\s+)?(.*?)(?:\s+(\d+))?$/u.exec(smena.ordinace);
    return {
      ...smena, obor, budova, cislo, skupina: smena.skupina || "ostatni",
      nepritomnost: smena.ordinace === "Nepřítomnost",
    };
  }

  function naplnFiltr(id, vse, moznosti) {
    const vyber = prvek(id);
    const puvodni = vyber.value;
    vyber.replaceChildren(new Option(vse, ""), ...moznosti.map(([hodnota, nazev]) => new Option(nazev, hodnota)));
    vyber.value = moznosti.some(([hodnota]) => hodnota === puvodni) ? puvodni : "";
  }

  // V nabídkách je jen to, co v daném měsíci (a vybrané budově) opravdu je.
  function naplnFiltry() {
    const razene = (hodnoty) => [...new Set(hodnoty)].sort((a, b) => a.localeCompare(b, "cs"));
    const prace = smeny.filter((s) => !s.nepritomnost);
    naplnFiltr("filtr-budova", "Všechny budovy", razene(prace.map((s) => s.budova)).map((b) => [b, b]));
    const vBudove = prace.filter((s) => !prvek("filtr-budova").value || s.budova === prvek("filtr-budova").value);
    naplnFiltr("filtr-obor", "Všechny obory",
      razene(vBudove.map((s) => s.obor).filter(Boolean)).reverse().map((o) => [o, OBORY[o] || o]));
    naplnFiltr("filtr-skupina", "Lékaři i sestry",
      Object.entries(SKUPINY).filter(([skupina]) => smeny.some((s) => s.skupina === skupina)));
  }

  function vybrane() {
    const [budova, obor, skupina] = ["budova", "obor", "skupina"].map((f) => prvek(`filtr-${f}`).value);
    return smeny.filter((s) => (!budova || s.budova === budova) && (!obor || s.obor === obor)
      && (!skupina || s.skupina === skupina));
  }

  // Jeden sloupec je pracoviště a skupina, nepřítomnost je vždy na konci.
  function sestavSloupce(zobrazene) {
    const sloupce = new Map();
    for (const s of zobrazene) {
      const klic = `${s.ordinace}|${s.skupina}`;
      if (!sloupce.has(klic)) sloupce.set(klic, { ...s, klic });
    }
    const poradiOboru = (o) => (o === "PL" ? 0 : o ? 1 : 2);
    return [...sloupce.values()].sort((a, b) => a.nepritomnost - b.nepritomnost
      || a.budova.localeCompare(b.budova, "cs") || poradiOboru(a.obor) - poradiOboru(b.obor)
      || a.cislo.localeCompare(b.cislo) || a.skupina.localeCompare(b.skupina));
  }

  const popis = (s) => [s.jmeno || "Bez jména", casSmeny(s), s.poznamka].filter(Boolean).join(" ");

  function sestavTabulku() {
    const zobrazene = vybrane();
    const sloupce = sestavSloupce(zobrazene);
    const [rok, cisloMesice] = mesic.split("-").map(Number);
    const pocetDni = new Date(rok, cisloMesice, 0).getDate();
    const radky = Array.from({ length: pocetDni }, (_, i) => {
      const datum = `${mesic}-${String(i + 1).padStart(2, "0")}`;
      const denni = zobrazene.filter((s) => s.datum === datum);
      return { datum, bunky: sloupce.map((sl) => denni.filter((s) => `${s.ordinace}|${s.skupina}` === sl.klic)) };
    });
    return { sloupce, radky };
  }

  function vykresli() {
    naplnFiltry();
    const { sloupce, radky } = sestavTabulku();
    const nadpisy = sloupce.map((sl) => {
      const th = novyPrvek("th", sl.ordinace);
      th.scope = "col";
      th.append(novyPrvek("small", SKUPINY[sl.skupina]));
      return th;
    });
    const datumNadpis = novyPrvek("th", "Datum");
    datumNadpis.scope = "col";
    prvek("prehled-hlavicka").replaceChildren(datumNadpis, ...nadpisy);

    prvek("prehled-radky").replaceChildren(...radky.map(({ datum, bunky }) => {
      const radek = document.createElement("tr");
      const den = novyPrvek("th", ceskeDatum(datum, { weekday: "short", day: "numeric", month: "numeric" }));
      den.scope = "row";
      radek.append(den, ...bunky.map((zapisy) => {
        const td = document.createElement("td");
        td.append(...zapisy.map((s) => novyPrvek("div", popis(s))));
        return td;
      }));
      if (datum === dnesniDatum()) radek.className = "dnes";
      else if (bunky.every((b) => !b.length)) radek.className = "volno";
      return radek;
    }));
    const prazdne = sloupce.length === 0;
    prvek("prehled-tabulka").hidden = prvek("export-prehled").hidden = prazdne;
    prvek("prehled-filtry").hidden = smeny.length === 0;
    zprava(!prazdne ? "" : smeny.length ? "Tomuto výběru nic neodpovídá." : "V tomto měsíci není nahraný žádný rozpis.");
  }

  async function nacti() {
    mesic ||= dnesniDatum().slice(0, 7);
    const nacitany = mesic;
    prvek("prehled-mesic").textContent = ceskeDatum(`${mesic}-01`, { month: "long", year: "numeric" });
    zprava("Načítám přehled…");
    const { data, error } = await klient.rpc("smeny_mesice", { p_mesic: `${mesic}-01` });
    // Mezitím se mohl uživatel odhlásit nebo přepnout měsíc.
    if (prvek("rozhrani").hidden || nacitany !== mesic) return;
    smeny = error ? [] : data.map(rozeber);
    vykresli();
    if (error) zprava("Přehled se nepodařilo načíst. Zkuste to znovu.", true);
  }

  function posun(oKolik) {
    const [rok, cislo] = mesic.split("-").map(Number);
    const novy = new Date(rok, cislo - 1 + oKolik, 1);
    mesic = `${novy.getFullYear()}-${String(novy.getMonth() + 1).padStart(2, "0")}`;
    nacti();
  }

  function exportuj() {
    const { sloupce, radky } = sestavTabulku();
    const nadpisy = { datum: "Datum" };
    for (const sl of sloupce) nadpisy[sl.klic] = `${sl.ordinace} (${SKUPINY[sl.skupina].toLowerCase()})`;
    stahniCsv(`prehled-${mesic}`, nadpisy, radky.map(({ datum, bunky }) => ({
      datum, ...Object.fromEntries(bunky.map((b, i) => [sloupce[i].klic, b.map(popis).join(" / ")])),
    })));
  }

  function vymaz() {
    mesic = "";
    smeny = [];
    for (const id of ["prehled-hlavicka", "prehled-radky", "filtr-budova", "filtr-obor", "filtr-skupina"]) {
      prvek(id).replaceChildren();
    }
    prvek("prehled-tabulka").hidden = prvek("export-prehled").hidden = prvek("prehled-filtry").hidden = true;
  }

  for (const id of ["filtr-budova", "filtr-obor", "filtr-skupina"]) prvek(id).addEventListener("change", vykresli);
  prvek("prehled-zpet").addEventListener("click", () => posun(-1));
  prvek("prehled-dal").addEventListener("click", () => posun(1));
  prvek("export-prehled").addEventListener("click", exportuj);
  return { id: "prehled", pravo: "vidi_rozpis", nacti, vymaz };
})();
sekce.push(prehled);

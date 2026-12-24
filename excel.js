// Čtení rozpisu směn ze souboru .xlsx přímo v prohlížeči. Soubor se nikam neposílá.
// Očekávané rozložení: řádek s nadpisy "Datum", "Den" a pracoviště, pod ním jeden řádek na den.

// ---------- Obecné čtení .xlsx (je to zip s XML soubory) ----------

function prectiXlsx(data) {
  const soubory = fflate.unzipSync(new Uint8Array(data), {
    filter: (f) => /^xl\/(workbook|sharedStrings|worksheets\/[^/]+)\.xml$|^xl\/_rels\/workbook\.xml\.rels$/.test(f.name)
      && f.originalSize < 30_000_000,
  });
  const xml = (nazev) => soubory[nazev]
    && new DOMParser().parseFromString(new TextDecoder().decode(soubory[nazev]), "application/xml");
  const prvky = (uzel, znacka) => (uzel ? [...uzel.getElementsByTagNameNS("*", znacka)] : []);
  // Text může být rozdělený na víc barevných kousků, rPh je jen výslovnost.
  const text = (uzel) => prvky(uzel, "t")
    .filter((t) => t.parentNode.localName !== "rPh").map((t) => t.textContent).join("");

  const sesit = xml("xl/workbook.xml");
  if (!sesit) throw new Error("Soubor není sešit Excelu.");
  const texty = prvky(xml("xl/sharedStrings.xml"), "si").map(text);
  const odkazy = Object.fromEntries(prvky(xml("xl/_rels/workbook.xml.rels"), "Relationship")
    .map((r) => [r.getAttribute("Id"), r.getAttribute("Target").replace(/^\/?(xl\/)?/, "xl/")]));
  const od1904 = ["1", "true"].includes(prvky(sesit, "workbookPr")[0]?.getAttribute("date1904"));

  return prvky(sesit, "sheet").map((list) => {
    const vazba = [...list.attributes].find((a) => a.localName === "id" && a.name !== "sheetId");
    const radky = [];
    for (const bunka of prvky(xml(odkazy[vazba?.value]), "c")) {
      const [, pismena, cislo] = /^([A-Z]+)(\d+)$/.exec(bunka.getAttribute("r")) || [];
      if (!pismena) continue;
      const sloupec = [...pismena].reduce((n, z) => n * 26 + z.charCodeAt(0) - 64, 0) - 1;
      const typ = bunka.getAttribute("t");
      const v = prvky(bunka, "v")[0]?.textContent;
      let hodnota;
      if (typ === "s") hodnota = texty[Number(v)];
      else if (typ === "inlineStr") hodnota = text(bunka);
      else if (v !== undefined && (!typ || typ === "n")) hodnota = Number(v);
      else hodnota = v;
      if (hodnota === undefined || hodnota === "") continue;
      (radky[cislo - 1] ||= [])[sloupec] = hodnota;
    }
    return { nazev: list.getAttribute("name"), radky, od1904 };
  });
}

// ---------- Porozumění rozpisu ----------

const DNY = ["ne", "po", "út", "st", "čt", "pá", "so"];
const VZOR_JMENA = /^(\p{Lu}[\p{L}.'-]*(?:\s+\p{Lu}[\p{Ll}'-]\p{L}*)*)(?=\s|$)\s*(.*)$/u;
const VZOR_CASU = /(\d{1,2})(?:[,.:](\d{2}))?\s*[-–]\s*(\d{1,2})(?:[,.:](\d{2}))?(?![\d,.:])/;

const dvojcifri = (n) => String(n).padStart(2, "0");
// Úvodní slovo nadpisu ("Sestra PL…", "Lékař GE…") určuje skupinu.
const VZOR_SKUPINY = /^(sestr[ay]|lékař(?:i|ka|ky)?)\s+/i;

function urciSkupinu(nadpisy) {
  const slova = nadpisy.map((h) => VZOR_SKUPINY.exec(cistyText(h))?.[1].toLowerCase()).filter(Boolean);
  const sester = slova.filter((s) => s.startsWith("s")).length;
  if (!slova.length) return "ostatni";
  return sester > slova.length / 2 ? "sestry" : "lekari";
}

const cistyText = (hodnota) => String(hodnota ?? "").replace(/\s+/g, " ").trim();

function casText(hodiny, minuty = "00") {
  return Number(hodiny) < 24 && Number(minuty) < 60 ? `${dvojcifri(hodiny)}:${minuty}` : null;
}

// Excel ukládá datum jako počet dní, někdy ale bývá zapsané textem "30.11".
function prectiDatum(hodnota, od1904, mesic, rok) {
  if (typeof hodnota === "number" && hodnota > 20000) {
    return new Date(Date.UTC(1899, 11, 30 + Math.floor(hodnota) + (od1904 ? 1462 : 0)));
  }
  const shoda = /^(\d{1,2})\.\s*(\d{1,2})\.?\s*(\d{4})?$/.exec(cistyText(hodnota));
  if (!shoda || !(shoda[3] || rok)) return null;
  const [den, m] = [Number(shoda[1]), Number(shoda[2])];
  let r = Number(shoda[3] || rok);
  // Prosincový list může končit lednem a lednový začínat prosincem.
  if (!shoda[3] && mesic - m > 6) r += 1;
  if (!shoda[3] && m - mesic > 6) r -= 1;
  const datum = new Date(Date.UTC(r, m - 1, den));
  return datum.getUTCDate() === den ? datum : null;
}

// Jedna část buňky, např. "Vzorová 7,30-14 SD".
function prectiZapis(text) {
  const jmeno = VZOR_JMENA.exec(text);
  if (!jmeno) return null;
  const zapis = { jmeno: jmeno[1], od: null, do: null, poznamka: jmeno[2] || null, nejasne: false };
  const cas = VZOR_CASU.exec(jmeno[2]);
  if (cas) {
    zapis.od = casText(cas[1], cas[2]);
    zapis.do = casText(cas[3], cas[4]);
    zapis.poznamka = cistyText(jmeno[2].replace(cas[0], " ")) || null;
    zapis.nejasne = !zapis.od || !zapis.do || zapis.od >= zapis.do;
  }
  if (/\d/.test(zapis.poznamka || "")) zapis.nejasne = true;
  return zapis;
}

function prectiRozpis({ nazev, radky, od1904 }) {
  const jeDatum = (h) => cistyText(h).toLowerCase() === "datum";
  const iNadpisu = radky.findIndex((r) => r?.some(jeDatum));
  if (iNadpisu < 0) return null;
  const nadpisy = radky[iNadpisu];
  const sDatum = nadpisy.findIndex(jeDatum);
  const sDen = nadpisy.findIndex((h) => cistyText(h).toLowerCase() === "den");

  // Měsíc a rok nad tabulkou, např. "12" a "2026".
  const cisla = radky.slice(0, iNadpisu).flatMap((r) => [...(r || [])])
    .flatMap((h) => cistyText(h).match(/\d+/g) || []).map(Number);
  const rok = cisla.find((c) => c >= 2000 && c < 2100);
  const mesic = cisla.find((c) => c >= 1 && c <= 12);

  const dny = [];
  const upozorneni = [];
  for (let i = iNadpisu + 1; i < radky.length; i += 1) {
    const hodnota = radky[i]?.[sDatum];
    if (hodnota === undefined) continue;
    const datum = prectiDatum(hodnota, od1904, mesic, rok);
    if (datum) dny.push({ datum, radek: radky[i], cislo: i + 1 });
    else upozorneni.push(`Řádek ${i + 1}: nerozumím datu „${cistyText(hodnota)}“, řádek vynechávám.`);
  }
  if (!dny.length) return null;

  // List obsahuje i pár dní sousedních měsíců. Bereme jen ten hlavní.
  const pocty = {};
  for (const { datum } of dny) {
    const klic = datum.toISOString().slice(0, 7);
    pocty[klic] = (pocty[klic] || 0) + 1;
  }
  const hlavni = Object.entries(pocty).sort((a, b) => b[1] - a[1])[0][0];

  const zapisy = [];
  const preskocene = new Set();
  const videne = new Set();
  for (const { datum, radek, cislo } of dny) {
    const iso = datum.toISOString().slice(0, 10);
    if (!iso.startsWith(hlavni)) continue;
    const kde = `${datum.getUTCDate()}. ${datum.getUTCMonth() + 1}.`;
    if (videne.has(iso)) upozorneni.push(`${kde}: datum je v tabulce dvakrát (řádek ${cislo}).`);
    videne.add(iso);
    const den = sDen < 0 ? "" : cistyText(radek[sDen]).toLowerCase();
    if (den && den !== DNY[datum.getUTCDay()]) {
      upozorneni.push(`${kde}: v Excelu je „${den}“, ale ten den je ${DNY[datum.getUTCDay()]}.`);
    }

    let pracoviste = "";
    for (let s = 0; s < Math.max(radek.length, nadpisy.length); s += 1) {
      if (s === sDatum || s === sDen) continue;
      // Sloučený nadpis platí i pro další sloupce vpravo.
      pracoviste = cistyText(nadpisy[s]).replace(VZOR_SKUPINY, "") || pracoviste;
      const bunka = cistyText(radek[s]);
      if (!bunka || !pracoviste || /^[-–—\s]+$/.test(bunka)) continue;
      const nepritomnost = /dovolen/i.test(pracoviste);
      const casti = bunka.split("/").map(cistyText).filter(Boolean);
      const zapisyBunky = casti.map(prectiZapis);
      // "Vzorová/Testová 7-15": čas na konci platí pro oba.
      const posledni = zapisyBunky.at(-1);
      if (casti.length > 1 && posledni?.od && zapisyBunky.slice(0, -1).every((z) => z && !z.od && !z.poznamka)) {
        for (const z of zapisyBunky) [z.od, z.do, z.nejasne] = [posledni.od, posledni.do, posledni.nejasne];
        upozorneni.push(`${kde}: „${bunka}“ (${pracoviste}), čas beru pro oba.`);
      }
      for (const [c, cast] of casti.entries()) {
        const zapis = zapisyBunky[c];
        if (!zapis) {
          preskocene.add(cast);
          continue;
        }
        if (zapis.nejasne) {
          upozorneni.push(`${kde}: nerozumím „${cast}“ (${pracoviste}), tento zápis vynechávám.`);
          continue;
        }
        zapisy.push({
          jmeno: zapis.jmeno, datum: iso, od: zapis.od, do: zapis.do, nepritomnost,
          ordinace: nepritomnost ? "Nepřítomnost" : pracoviste, poznamka: zapis.poznamka,
        });
      }
    }
  }
  return {
    nazev, skupina: urciSkupinu([...nadpisy]), mesic: `${hlavni}-01`, zapisy, upozorneni, preskocene: [...preskocene],
  };
}

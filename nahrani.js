// Záložka Nahrát z Excelu: nahrání rozpisu z Excelu, náhled změn a uložení.
// Smí to jen ten, kdo má právo nahrávat směny. Hlídá to databáze (funkce nahraj_smeny).
const nahrani = (() => {
  const SKUPINY = { sestry: "sestry", lekari: "lékaři", ostatni: "zaměstnanci" };
  let rozpisy = [];
  let rozpis = null;
  let ucty = [];
  let puvodni = [];
  let vybrane = {};

  const zprava = (text, jeChyba) => ukazZpravu("zprava-nahrani", text, jeChyba);
  const kratkyCas = (cas) => (cas ? cas.slice(0, 5) : null);
  const klic = (s) => JSON.stringify(
    [s.jmeno, s.datum, kratkyCas(s.od), kratkyCas(s.do), s.ordinace, s.poznamka]
  );
  const nazevMesice = (iso) => ceskeDatum(iso, { month: "long", year: "numeric" });

  const nazevRozpisu = (r) => `${nazevMesice(r.mesic)}, ${SKUPINY[r.skupina]}`;

  function smenyKUlozeni() {
    return rozpis.zapisy.map((z) => ({
      user_id: vybrane[z.jmeno] || null, jmeno: z.jmeno, datum: z.datum, od: z.od, do: z.do,
      ordinace: z.ordinace, poznamka: z.poznamka,
    }));
  }

  function popis(smena) {
    const ucet = ucty.find((u) => u.user_id === smena.user_id);
    const jmeno = smena.jmeno || ucet?.email;
    return [ceskeDatum(smena.datum, { weekday: "short", day: "numeric", month: "numeric" }), jmeno,
      smena.ordinace, casSmeny(smena), smena.poznamka].filter(Boolean).join(", ");
  }

  function naplnSeznam(id, nadpis, polozky) {
    prvek(id).hidden = polozky.length === 0;
    prvek(id).replaceChildren(novyPrvek("summary", `${nadpis} (${polozky.length})`));
    const seznam = document.createElement("ul");
    seznam.append(...polozky.map((p) => novyPrvek("li", p)));
    prvek(id).append(seznam);
  }

  function vykresliZmeny() {
    const nove = smenyKUlozeni();
    const klicePuvodni = new Set(puvodni.map(klic));
    const kliceNove = new Set(nove.map(klic));
    const pribude = nove.filter((s) => !klicePuvodni.has(klic(s)));
    const zmizi = puvodni.filter((s) => !kliceNove.has(klic(s)));
    naplnSeznam("pribude", "Přibude", pribude.map(popis));
    naplnSeznam("zmizi", "Zmizí", zmizi.map(popis));

    // Změna účtu u jména není vidět v seznamech, ale uložit ji jde také.
    const klicUctu = (s) => `${s.user_id || ""}|${klic(s)}`;
    const uctyPuvodni = new Set(puvodni.map(klicUctu));
    const beze = !pribude.length && !zmizi.length && nove.every((s) => uctyPuvodni.has(klicUctu(s)));
    const pouzite = Object.values(vybrane).filter(Boolean);
    const dvakrat = new Set(pouzite).size !== pouzite.length;
    prvek("ulozit-smeny").disabled = dvakrat || beze;
    if (dvakrat) zprava("Jeden účet je přiřazený ke dvěma jménům. Opravte to prosím.", true);
    else if (beze) zprava("Na webu už je všechno stejné jako v Excelu.");
    else zprava("");
  }

  function radekJmena(jmeno) {
    const zapisy = rozpis.zapisy.filter((z) => z.jmeno === jmeno);
    const vyber = document.createElement("select");
    vyber.setAttribute("aria-label", `Účet pro ${jmeno}`);
    vyber.add(new Option("Bez účtu", ""));
    for (const ucet of ucty) vyber.add(new Option(ucet.email, ucet.user_id));
    vyber.value = vybrane[jmeno];
    vyber.addEventListener("change", () => {
      vybrane[jmeno] = vyber.value;
      vykresliZmeny();
    });
    const bunka = document.createElement("td");
    bunka.append(vyber);
    const radek = document.createElement("tr");
    const volno = zapisy.filter((z) => z.nepritomnost).length;
    radek.append(novyPrvek("td", jmeno), novyPrvek("td", zapisy.length - volno), novyPrvek("td", volno), bunka);
    return radek;
  }

  async function otevriRozpis(index) {
    const novy = rozpisy[index];
    rozpis = null;
    prvek("nahled").hidden = true;
    zprava("Připravuji náhled…");
    const [vysledekUctu, vysledekSmen] = await Promise.all([
      klient.rpc("seznam_uctu"), klient.rpc("smeny_mesice", { p_mesic: novy.mesic, p_skupina: novy.skupina }),
    ]);
    if (prvek("rozhrani").hidden || rozpisy[index] !== novy || prvek("list").value !== String(index)) return;
    if (vysledekUctu.error || vysledekSmen.error) {
      zprava("Náhled se nepodařilo připravit. Zkuste to znovu.", true);
      return;
    }
    rozpis = novy;
    ucty = vysledekUctu.data;
    puvodni = vysledekSmen.data;
    const jmena = [...new Set(rozpis.zapisy.map((z) => z.jmeno))].sort((a, b) => a.localeCompare(b, "cs"));
    vybrane = Object.fromEntries(jmena.map((j) => [j, ucty.find((u) => u.jmeno === j && u.skupina === rozpis.skupina)?.user_id || ""]));

    prvek("nahled-mesic").textContent = prvek("nahled-skupina").textContent = nazevRozpisu(rozpis);
    prvek("jmena").replaceChildren(...jmena.map(radekJmena));
    naplnSeznam("upozorneni", "Zkontrolujte v Excelu", rozpis.upozorneni);
    prvek("upozorneni").open = true;
    naplnSeznam("preskocene", "Texty, které nejsou směna", rozpis.preskocene);
    prvek("nahled").hidden = false;
    vykresliZmeny();
  }

  async function vyberSoubor() {
    const soubor = prvek("soubor").files[0];
    rozpisy = [];
    rozpis = null;
    prvek("nahled").hidden = prvek("vyber-listu").hidden = true;
    if (!soubor) return;
    if (!/\.xlsx$/i.test(soubor.name)) {
      zprava("Vyberte soubor Excelu s koncovkou .xlsx. PDF ani starší .xls načíst neumím.", true);
      return;
    }
    if (soubor.size > 5_000_000) {
      zprava("Soubor je příliš velký (nejvýš 5 MB).", true);
      return;
    }
    zprava("Čtu soubor…");
    let nactene = [];
    try {
      nactene = prectiXlsx(await soubor.arrayBuffer()).map(prectiRozpis).filter((r) => r?.zapisy.length);
    } catch (chyba) {
      zprava("Soubor se nepodařilo přečíst. Není zamčený heslem?", true);
      return;
    }
    if (prvek("soubor").files[0] !== soubor) return;
    if (!nactene.length) {
      zprava("V souboru jsem nenašel rozpis. Tabulka musí mít sloupec s nadpisem „Datum“.", true);
      return;
    }
    rozpisy = nactene;
    prvek("list").replaceChildren(...rozpisy.map((r, i) => new Option(`${r.nazev} (${nazevRozpisu(r)})`, i)));
    const letos = rozpisy.findIndex((r) => r.mesic.slice(0, 7) === dnesniDatum().slice(0, 7));
    const index = letos >= 0 ? letos : rozpisy.length - 1;
    prvek("list").value = index;
    prvek("vyber-listu").hidden = rozpisy.length < 2;
    await otevriRozpis(index);
  }

  async function uloz() {
    const smeny = smenyKUlozeni();
    const ulozeny = rozpis;
    prvek("ulozit-smeny").disabled = true;
    zprava("Ukládám…");
    const { data, error } = await klient.rpc("nahraj_smeny", {
      p_mesic: ulozeny.mesic, p_skupina: ulozeny.skupina, p_smeny: smeny,
      p_prirazeni: Object.entries(vybrane).map(([jmeno, id]) => ({ jmeno, user_id: id || null })),
    });
    if (prvek("rozhrani").hidden) return;
    if (error) {
      prvek("ulozit-smeny").disabled = false;
      zprava("Uložení se nepovedlo, na webu zůstal původní rozpis. Zkuste to znovu.", true);
      return;
    }
    vymaz();
    zprava(`Uloženo: ${nazevRozpisu(ulozeny)}, počet záznamů: ${data}.`);
    await Promise.all([nactiRozpis(), prehled.nacti()]);
  }

  function vymaz() {
    rozpisy = [];
    rozpis = null;
    ucty = [];
    puvodni = [];
    vybrane = {};
    prvek("soubor").value = "";
    prvek("nahled").hidden = prvek("vyber-listu").hidden = true;
    for (const id of ["jmena", "pribude", "zmizi", "upozorneni", "preskocene", "list"]) prvek(id).replaceChildren();
    zprava("");
  }

  prvek("soubor").addEventListener("change", vyberSoubor);
  prvek("list").addEventListener("change", () => otevriRozpis(Number(prvek("list").value)));
  prvek("ulozit-smeny").addEventListener("click", uloz);
  return { id: "nahrani", pravo: "nahrava_smeny", vymaz };
})();
sekce.push(nahrani);

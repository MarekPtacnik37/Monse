// Oddíl Kalendář: týden po půlhodinách, volné a obsazené termíny.
// Jména a vyšetření pošle databáze jen tomu, kdo má právo na pacienty.
const kalendar = (() => {
  const ORDINACE = ["Ordinace A", "Ordinace B", "Ordinace C"];
  const zprava = (text, jeChyba) => ukazZpravu("zprava-kalendar", text, jeChyba);
  let pondeli;
  let zabrane = [];
  let otevreny = null;
  let posledniDotaz = 0;

  const posun = (datum, dni) => new Date(datum.getFullYear(), datum.getMonth(), datum.getDate() + dni);
  const doTextu = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  const dny = () => [0, 1, 2, 3, 4].map((i) => posun(pondeli, i));
  const kratce = (d) => d.toLocaleDateString("cs-CZ", { weekday: "short", day: "numeric", month: "numeric" });

  function vyberDen(index) {
    prvek("kalendar-tabulka").dataset.den = index;
    [...prvek("kalendar-dny").children].forEach((t, i) => t.setAttribute("aria-pressed", String(i === index)));
  }

  // O víkendu se otevře rovnou následující týden.
  function naDnesek() {
    const dnes = new Date();
    const den = dnes.getDay();
    pondeli = posun(dnes, den === 6 ? 2 : 1 - den);
    prvek("kalendar-tabulka").dataset.den = den === 0 || den === 6 ? 0 : den - 1;
  }

  function policko(datum, cas, ordinace) {
    const z = zabrane.find((t) => t.den === datum && t.cas.slice(0, 5) === cas && t.ordinace === ordinace);
    if (!z) {
      const volno = novyPrvek("span", "volno");
      volno.className = "termin volny";
      return volno;
    }
    const nove = novyPrvek(z.id ? "button" : "span", z.id ? z.prijmeni : z.stav === "nova" ? "čeká" : "obsazeno");
    nove.className = `termin ${z.stav === "nova" ? "ceka" : "obsazeny"}`;
    if (z.id) {
      nove.type = "button";
      nove.title = `${z.jmeno} ${z.prijmeni}, ${z.vysetreni || "vyšetření neuvedeno"}`;
      if (prvek("kalendar-ordinace").value) nove.append(novyPrvek("small", z.vysetreni || ""));
      nove.addEventListener("click", () => otevri(z));
    }
    return nove;
  }

  function vykresli() {
    const tyden = dny();
    const vybrana = prvek("kalendar-ordinace").value;
    const ordinace = vybrana ? [vybrana] : ORDINACE;
    prvek("tyden").textContent = `${tyden[0].getDate()}. ${tyden[0].getMonth() + 1}. – ${ceskeDatum(doTextu(tyden[4]))}`;

    const hlavicka = document.createElement("tr");
    hlavicka.append(novyPrvek("th", "Čas"));
    for (const d of tyden) {
      const bunka = novyPrvek("th", kratce(d));
      bunka.scope = "col";
      if (!vybrana) {
        const popisky = document.createElement("div");
        popisky.className = "terminy";
        popisky.append(...ORDINACE.map((o) => novyPrvek("small", o.replace("Ordinace ", ""))));
        bunka.append(popisky);
      }
      hlavicka.append(bunka);
    }
    const hlava = document.createElement("thead");
    hlava.append(hlavicka);

    const telo = document.createElement("tbody");
    TERMINY.forEach((cas, i) => {
      const radek = document.createElement("tr");
      const popisek = novyPrvek("th", cas);
      popisek.scope = "row";
      radek.append(popisek);
      for (const d of tyden) {
        const bunka = document.createElement("td");
        if (!ordinujeSe(d)) {
          if (i) continue; // Místo zabírá sloučená buňka z prvního řádku.
          bunka.rowSpan = TERMINY.length;
          bunka.className = "zavreno";
          bunka.textContent = "Svátek, zavřeno";
        } else {
          const obal = document.createElement("div");
          obal.className = "terminy";
          obal.append(...ordinace.map((o) => policko(doTextu(d), cas, o)));
          bunka.append(obal);
        }
        bunka.dataset.den = (d.getDay() + 6) % 7;
        radek.append(bunka);
      }
      telo.append(radek);
    });
    [...hlavicka.children].slice(1).forEach((b, i) => { b.dataset.den = i; });
    prvek("kalendar-tabulka").replaceChildren(hlava, telo);

    prvek("kalendar-dny").replaceChildren(...tyden.map((d, i) => {
      const volba = novyPrvek("button", kratce(d));
      volba.type = "button";
      volba.addEventListener("click", () => vyberDen(i));
      return volba;
    }));
    vyberDen(Number(prvek("kalendar-tabulka").dataset.den || 0));

    const ceka = zabrane.filter((z) => z.stav === "nova").length;
    const bezPrava = zabrane.some((z) => !z.id);
    zprava([
      ceka ? `Na schválení v tomto týdnu čeká: ${ceka}.` : "",
      bezPrava ? "Tento účet nemá právo na pacienty, proto jména nevidí a termíny neschvaluje." : "",
    ].join(" ").trim());
  }

  async function nacti() {
    const dotaz = ++posledniDotaz;
    if (!pondeli) naDnesek();
    zprava("Načítám…");
    const { data, error } = await klient.rpc("kalendar", { p_od: doTextu(pondeli) });
    if (dotaz !== posledniDotaz || prvek("rozhrani").hidden) return;
    if (error) {
      prvek("kalendar-tabulka").replaceChildren();
      zprava("Kalendář se nepodařilo načíst. Zkuste to znovu.", true);
      return;
    }
    zabrane = data;
    vykresli();
  }

  function otevri(z) {
    otevreny = z;
    const ceka = z.stav === "nova";
    prvek("detail-jmeno").textContent = `${z.jmeno} ${z.prijmeni}`;
    prvek("detail-udaje").replaceChildren(...[
      ["Vyšetření", z.vysetreni || "neuvedeno"],
      ["Termín", `${ceskeDatum(z.den)} v ${z.cas.slice(0, 5)}`],
      ["Ordinace", z.ordinace],
      ["Telefon", z.telefon],
      ["E-mail", z.email],
      ["Stav", ceka ? "Čeká na schválení" : "Objednáno"],
    ].flatMap(([nazev, hodnota]) => [novyPrvek("dt", nazev), novyPrvek("dd", hodnota)]));
    prvek("detail-schvalit").hidden = !ceka;
    prvek("detail-zrusit").textContent = ceka ? "Odmítnout" : "Zrušit termín";
    ukazZpravu("zprava-detail", "");
    prvek("detail").showModal();
  }

  async function zmen(zmena) {
    const z = otevreny;
    const tlacitka = [prvek("detail-schvalit"), prvek("detail-zrusit")];
    tlacitka.forEach((t) => { t.disabled = true; });
    // Mění se jen žádost ve stavu, který je vidět. Když ji mezitím vyřídil kolega, nic se nepřepíše.
    const { data, error } = await klient.from("zadosti").update(zmena).eq("id", z.id).eq("stav", z.stav).select("id");
    tlacitka.forEach((t) => { t.disabled = false; });
    if (prvek("rozhrani").hidden) return;
    if (error || !data.length) {
      ukazZpravu("zprava-detail", "Změnu se nepodařilo uložit. Zavřete okno a obnovte stránku.", true);
      return;
    }
    prvek("detail").close();
    await nacti();
  }

  function vymaz() {
    posledniDotaz += 1;
    zabrane = [];
    otevreny = null;
    pondeli = null;
    prvek("detail").close();
    prvek("detail-jmeno").textContent = "";
    prvek("detail-udaje").replaceChildren();
    prvek("kalendar-tabulka").replaceChildren();
  }

  const posunTyden = (dni) => {
    pondeli = posun(pondeli, dni);
    nacti();
  };
  prvek("tyden-zpet").addEventListener("click", () => posunTyden(-7));
  prvek("tyden-dal").addEventListener("click", () => posunTyden(7));
  prvek("tyden-dnes").addEventListener("click", () => { naDnesek(); nacti(); });
  prvek("kalendar-ordinace").addEventListener("change", vykresli);
  prvek("detail-zavrit").addEventListener("click", () => prvek("detail").close());
  prvek("detail-schvalit").addEventListener("click", () =>
    zmen({ stav: "potvrzena", termin_den: otevreny.den, termin_cas: otevreny.cas }));
  prvek("detail-zrusit").addEventListener("click", () => {
    const potvrzeny = otevreny.stav === "potvrzena";
    if (potvrzeny && !confirm("Opravdu zrušit tento termín? Čas se uvolní pro jiného pacienta.")) return;
    zmen({ stav: "odmitnuta" });
  });

  return { id: "kalendar", pravo: "vidi_rozpis", nacti, vymaz };
})();
sekce.push(kalendar);

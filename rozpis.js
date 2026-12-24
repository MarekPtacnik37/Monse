// Záložka Můj rozpis: směny přihlášeného zaměstnance po měsících.
let smeny = [];
const SLOUPCE_ROZPISU = {
  datum: "Datum", od: "Od", do: "Do", ordinace: "Ordinace", poznamka: "Poznámka",
};

function radekSmeny(smena) {
  const radek = document.createElement("tr");
  const datum = ceskeDatum(smena.datum, {
    weekday: "short", day: "numeric", month: "numeric", year: "numeric",
  });
  radek.append(...[datum, casSmeny(smena) || "—", smena.ordinace, smena.poznamka || ""].map((t) => novyPrvek("td", t)));
  if (smena.datum === dnesniDatum()) radek.className = "dnes";
  return radek;
}

async function nactiRozpis() {
  ukazZpravu("zprava-rozpis", "Načítám rozpis…");
  const { data, error } = await klient
    .from("smeny").select("datum, od, do, ordinace, poznamka").order("datum").order("od");
  if (prvek("rozhrani").hidden) return;
  if (error) {
    ukazZpravu("zprava-rozpis", "Rozpis se nepodařilo načíst. Zkuste stránku obnovit.", true);
    return;
  }
  smeny = data;
  // Nabídneme měsíce, ve kterých jsou směny, a vždy i ten aktuální.
  const dnesni = dnesniDatum().slice(0, 7);
  const mesice = [...new Set([dnesni, ...smeny.map((s) => s.datum.slice(0, 7))])].sort();
  const vybrany = prvek("mesic").value;
  prvek("mesic").replaceChildren(...mesice.map((m) => new Option(
    ceskeDatum(`${m}-01`, { month: "long", year: "numeric" }), m
  )));
  prvek("mesic").value = mesice.includes(vybrany) ? vybrany : dnesni;
  prvek("mesice").hidden = false;
  vykresliRozpis();
}

const smenyMesice = () => smeny.filter((s) => s.datum.startsWith(prvek("mesic").value));

function vykresliRozpis() {
  const zobrazene = smenyMesice();
  const vyber = prvek("mesic");
  prvek("mesic-zpet").disabled = vyber.selectedIndex === 0;
  prvek("mesic-dal").disabled = vyber.selectedIndex === vyber.options.length - 1;
  prvek("smeny").replaceChildren(...zobrazene.map(radekSmeny));
  prvek("tabulka").hidden = prvek("export-rozpis").hidden = zobrazene.length === 0;
  ukazZpravu("zprava-rozpis", zobrazene.length ? "" : "V tomto měsíci nemáte žádné směny.");
}

function posunMesic(oKolik) {
  prvek("mesic").selectedIndex += oKolik;
  vykresliRozpis();
}

prvek("mesic").addEventListener("change", vykresliRozpis);
prvek("mesic-zpet").addEventListener("click", () => posunMesic(-1));
prvek("mesic-dal").addEventListener("click", () => posunMesic(1));
prvek("export-rozpis").addEventListener("click", () => stahniCsv(`rozpis-${prvek("mesic").value}`, SLOUPCE_ROZPISU,
  smenyMesice().map((s) => ({ ...s, od: s.od?.slice(0, 5), do: s.do?.slice(0, 5) }))));

sekce.push({
  id: "rozpis",
  nacti: nactiRozpis,
  vymaz() {
    smeny = [];
    prvek("smeny").replaceChildren();
    prvek("mesic").replaceChildren();
  },
});

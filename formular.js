// Společné odesílání zkušebních formulářů (registrace, žádost o termín).
// Do které tabulky se zapisuje, určuje data-tabulka u formuláře.
// Veřejnost smí jen zapisovat, číst smí jen přihlášený správce (hlídá to databáze).
const formular = document.querySelector("form[data-tabulka]");
const zprava = document.getElementById("zprava");
const tlacitko = formular.querySelector("[type=submit]");
const den = formular.elements.den;

function datumText(datum) {
  const dvemaCislicemi = (n) => String(n).padStart(2, "0");
  return `${datum.getFullYear()}-${dvemaCislicemi(datum.getMonth() + 1)}-${dvemaCislicemi(datum.getDate())}`;
}

function zaDni(pocet) {
  const datum = new Date();
  datum.setDate(datum.getDate() + pocet);
  return datum;
}

const jeVikend = (datum) => [0, 6].includes(datum.getDay());

function zkontrolujDen() {
  const vikend = den.value && jeVikend(new Date(`${den.value}T00:00:00`));
  den.setCustomValidity(vikend ? "O víkendu neordinujeme, vyberte pracovní den." : "");
}

if (formular.elements.datum_narozeni) formular.elements.datum_narozeni.max = datumText(new Date());
if (den) {
  den.min = datumText(zaDni(1));
  den.max = datumText(zaDni(60));
  den.addEventListener("input", zkontrolujDen);
}

document.getElementById("vyplnit").addEventListener("click", () => {
  for (const pole of formular.querySelectorAll("[data-vzor]")) pole.value = pole.dataset.vzor;
  if (den) {
    let pocet = 7;
    while (jeVikend(zaDni(pocet))) pocet += 1;
    den.value = datumText(zaDni(pocet));
    zkontrolujDen();
  }
});

formular.addEventListener("submit", async (udalost) => {
  udalost.preventDefault();
  const udaje = Object.fromEntries(
    [...new FormData(formular)].map(([nazev, hodnota]) => [nazev, hodnota.trim() || null])
  );
  udaje.smyslene_udaje = document.getElementById("smyslene_udaje").checked;

  tlacitko.disabled = true;
  zprava.className = "";
  zprava.textContent = "Odesílám…";
  try {
    const odpoved = await fetch(`${SUPABASE_URL}/rest/v1/${formular.dataset.tabulka}`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(udaje),
    });
    if (!odpoved.ok) throw new Error(`Chyba ${odpoved.status}`);
    formular.reset();
    zprava.className = "uspech";
    zprava.textContent = formular.dataset.uspech;
  } catch (chyba) {
    zprava.className = "chyba";
    zprava.textContent = "Odeslání se nepovedlo. Zkontrolujte údaje a zkuste to znovu.";
  } finally {
    tlacitko.disabled = false;
  }
});

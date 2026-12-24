// Odeslání zkušební registrace do databáze.
// Veřejnost smí jen zapisovat. Číst smí jen přihlášený správce (hlídá to databáze).
const formular = document.getElementById("registrace");
const zprava = document.getElementById("zprava");
const tlacitko = document.getElementById("odeslat");

formular.elements.datum_narozeni.max = new Date().toISOString().slice(0, 10);

document.getElementById("vyplnit").addEventListener("click", () => {
  const vzor = {
    titul: "Ing.", jmeno: "Jana", prijmeni: "Vzorová", email: "jana.vzorova@example.com",
    telefon: "600 000 000", bydliste: "Smyšlená 1, Ukázkov", datum_narozeni: "1990-01-01",
    pojistovna: "111", ordinace: "Ordinace A",
  };
  for (const [nazev, hodnota] of Object.entries(vzor)) formular.elements[nazev].value = hodnota;
});

formular.addEventListener("submit", async (udalost) => {
  udalost.preventDefault();
  const udaje = Object.fromEntries(
    [...new FormData(formular)].map(([nazev, hodnota]) => [nazev, hodnota.trim()])
  );
  udaje.titul = udaje.titul || null;
  udaje.smyslene_udaje = document.getElementById("smyslene_udaje").checked;

  tlacitko.disabled = true;
  zprava.className = "";
  zprava.textContent = "Odesílám…";
  try {
    const odpoved = await fetch(`${SUPABASE_URL}/rest/v1/registrace`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(udaje),
    });
    if (!odpoved.ok) throw new Error(`Chyba ${odpoved.status}`);
    formular.reset();
    zprava.className = "uspech";
    zprava.textContent = "Hotovo, zkušební registrace je uložená.";
  } catch (chyba) {
    zprava.className = "chyba";
    zprava.textContent = "Odeslání se nepovedlo. Zkontrolujte údaje a zkuste to znovu.";
  } finally {
    tlacitko.disabled = false;
  }
});

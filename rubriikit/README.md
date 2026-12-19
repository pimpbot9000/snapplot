# Rubriikkien muokkaaminen

Jokaisella työllä on oma YAML-tiedosto. Muokkaa sen pistekuvauksia ja palautteita suoraan. Valikon järjestys tulee tiedostosta `index.json`.

Kun lisäät työn, kopioi yksi YAML-tiedosto ja vaihda työn nimi `rubrics`-avaimen alla. Lisää uuden tiedoston nimi listaan `index.json`. Käytä tiedostonimessä kirjaimia a–z, numeroita, yhdysmerkkejä tai alaviivoja ja päätettä `.yaml`. Julkaise molemmat tiedostot yhdessä.

Käytä kahta välilyöntiä sisennystasoa kohti. Kirjoita kukin kuvaus yhdelle riville. Jos tekstissä on kaksoispiste ja välilyönti, käytä lainausmerkkejä.

- Pisteet alkavat nollasta. Esimerkiksi 0, 2 ja 4 käyvät.
- `feedback` antaa kehitysehdotuksen, kun täydet pisteet jäävät saamatta.
- `feedback_0` korvaa yleisen ehdotuksen nollalla pisteellä. Sama toimii muille vajaille pistetasoille.
- `guidance` ohjaa tekoälyn arviointia ja `observe` pyytää havaintoa ennen pisteytystä.
- `bonus: true` merkitsee lisäpistekriteeriä.

- `penalty: true` merkitsee valinnaista vähennystä. Käytä tasoa 0 ja yhtä tai useampaa tasoista −1, −2 ja −3. Kirjoita YAML-avaimet tavallisella miinusmerkillä, esimerkiksi `-2:`.

Kaikki tiedostot julkaistaan verkossa. Älä kirjoita niihin tunnuksia tai oppilastietoja.

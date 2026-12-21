# Rubriikkien muokkaaminen

Jokaisella työllä on oma YAML-tiedosto. Muokkaa sen pistekuvauksia ja palautteita suoraan. Valikon järjestys tulee tiedostosta `index.json`.

## Luokka-aste

Kirjoita työn nimen alle esimerkiksi `luokka_aste: yläkoulun 7. lk`. Graderi sovittaa selityksiltä vaaditun tarkkuuden ja palautteen kielen luokka-asteeseen. Ilman tätä riviä se käyttää yläkoulun yleistä tasoa. Pisteasteikko ei muutu.

## Rakenne ja yhteiset kriteerit

Sivu lisää jokaiseen työhön automaattisesti tiedostosta `yhteiset.yaml` kielen, rakenteen, otsikon ja nimen, ulkoasun sekä valinnaisen pistevähennyksen. Sanallinen selostaminen säilyy työkohtaisena.

Oletuksena vaaditaan tiivistelmä, mittauksen suoritus, mittaustulokset sekä johtopäätökset tai pohdinta. Jos tämä sopii, jätä `rakenne`-rivi pois. Muussa tapauksessa kirjoita vaaditut osiot työn nimen alle.

```yaml
rubrics:
  Putoava muffinivuoka:
    luokka_aste: yläkoulun 8. lk
    rakenne: Mittauksen suoritus, Mittaustulokset, Johtopäätökset
```

Pilkku erottaa pakolliset osiot. Sana ”tai” merkitsee vaihtoehtoja. Yhteisen tiedoston `{rakenne}` korvautuu osioluettelolla pistekuvauksessa, arviointiohjeessa ja palautteessa. Rivi vaikuttaa vain rakenteen arviointiin. Erilliset pisteet esimerkiksi teoriasta määritellään työn omissa kriteereissä.

Jos tarvitset kokonaan oman kriteerin, kirjoita se työn tiedostoon samalla osion ja kriteerin nimellä. Se korvaa kyseisen yhteisen kriteerin.

Verkkosivu hakee yhteiset kriteerit automaattisesti. Suoraan levyltä avattaessa valitse samalla kertaa `yhteiset.yaml` ja haluamasi työt.

## Uusi työ

Kun lisäät työn, kopioi yksi YAML-tiedosto ja vaihda työn nimi `rubrics`-avaimen alla. Lisää uuden tiedoston nimi listaan `index.json`. Käytä tiedostonimessä kirjaimia a–z, numeroita, yhdysmerkkejä tai alaviivoja ja päätettä `.yaml`. Julkaise molemmat tiedostot yhdessä.

Selain lataa js-yaml-kirjaston jsDelivristä, joten myös paikallisen HTML-tiedoston avaaminen vaatii verkkoyhteyden kirjaston lataamiseen. Arvot luetaan tekstinä. YAML-aliaksia ei tueta.

Käytä kahta välilyöntiä sisennystasoa kohti. Kirjoita kukin kuvaus yhdelle riville. Jos tekstissä on kaksoispiste ja välilyönti, käytä lainausmerkkejä.

- Pisteet alkavat nollasta. Esimerkiksi 0, 2 ja 4 käyvät.
- `feedback` antaa kehitysehdotuksen, kun täydet pisteet jäävät saamatta.
- `feedback_0` korvaa yleisen ehdotuksen nollalla pisteellä. Sama toimii muille vajaille pistetasoille.
- `guidance` ohjaa tekoälyn arviointia ja `observe` pyytää havaintoa ennen pisteytystä.
- `bonus: true` merkitsee lisäpistekriteeriä.

- `penalty: true` merkitsee valinnaista vähennystä. Käytä tasoa 0 ja vähintään yhtä tasoa väliltä −5…−1. Työselostuksen eheyttä ja johdonmukaisuutta arvioidaan tasoilla 0, −2, −3 ja −5 p. Kirjoita YAML-avaimet tavallisella miinusmerkillä, esimerkiksi `-2:`.

Kaikki tiedostot julkaistaan verkossa. Älä kirjoita niihin tunnuksia tai oppilastietoja.

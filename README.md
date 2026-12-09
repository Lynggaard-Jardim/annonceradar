# Annonceradar

Skriv en konkurrents domæne, og se efter 1-2 minutter, hvilke landingssider deres annoncer sender
folk hen til, hvilke annoncer der har kørt længst, og hvad de cirka bruger på det. Det er gratis
og open source, og det kører på din egen computer.

Annonceradar læser de offentlige annoncebiblioteker, som EU-reglerne har gjort åbne: Meta Ad
Library og Google Ads Transparency Center. Det bruger din egen Chrome eller Edge i baggrunden.
Du skal ikke have en konto, en API-nøgle eller et abonnement.

## Det får du

- **Landingssiderne først.** Annoncerne på Facebook og Instagram er samlet efter den side, de
  sender folk hen til. 50 annoncer kan pege på den samme side, og fem forskellige
  landingssider lærer dig mere end 50 varianter af én annonce.
- **Hvad der har kørt længst.** De færreste betaler i månedsvis for en annonce, der ikke virker,
  så de længst kørende annoncer står øverst.
- **Rækkevidde og anslået forbrug.** For hver aktiv annonce ser du, hvor mange personer i EU den
  har nået, og et skøn over forbruget pr. måned. Du kan selv rette CPM'en (prisen for 1.000
  visninger).
- **Google-annoncerne** med format og antal visninger i Danmark.
- **LinkedIn og TikTok** som links til deres egne annoncebiblioteker. De kan ikke læses
  automatisk.
- **Den fulde rapport** med mobil-skærmbilleder af konkurrentens landingssider, og hvad der er
  nyt eller stoppet siden sidst.
- **Analyse i din egen AI.** Kopiér et opslag med ét tryk, og sæt det ind i ChatGPT, Claude,
  Gemini eller Copilot.
- **Styr på flere virksomheder.** Hold dit eget firmas konkurrenter adskilt fra dine kunders.

## Kom i gang

Du skal have Google Chrome eller Microsoft Edge på computeren. Vælg så én af to veje.

### 1. Som udvidelse til Claude-appen

Det er det nemmeste, hvis du bruger [Claude-appen](https://claude.com/download) på computeren.

1. Hent `annonceradar.mcpb` under **Releases** her på siden.
2. Dobbeltklik på filen, og tryk Installér i Claude.
3. Skriv i en samtale: "åbn Annonceradar" eller "tjek konkurrenten eksempel.dk".

Claude kan både svare i samtalen og åbne programmet i din browser. Du skal ikke installere
andet.

### 2. Fra koden

Det kræver [Node.js](https://nodejs.org) 20 eller nyere og git. Åbn en terminal, og kør:

```bash
git clone https://github.com/Lynggaard-Jardim/annonceradar.git
cd annonceradar
npm start
```

Første gang henter `npm start` selv det, programmet skal bruge. Derefter åbner programmet i din
browser. Du opdaterer med `git pull`.

Vil du ikke have en mappe liggende, kan du starte programmet med én linje:

```bash
npx -y github:Lynggaard-Jardim/annonceradar
```

`npm start` installerer præcis de versioner, der står i `package-lock.json`. `npx`-linjen henter
den nyeste kode og kan hente nyere versioner af underafhængighederne. Vil du køre præcis det, vi
har testet, så brug `git clone`.

På Mac kan du lægge programmet i Programmer og Dock med `npm run lav-app`.

## Sådan bruger du det

1. Opret en virksomhed med **+** øverst til venstre, fx dit eget firma.
2. Skriv en konkurrents domæne, og tryk **Slå op**. Det tager 1-2 minutter.
3. Vælg konkurrenten i listen. Overblikket viser Facebook-siderne, landingssiderne,
   annoncerne, forbruget og Google-annoncerne.
4. Tryk **Fuld rapport med skærmbilleder**, når du vil se landingssiderne og alle annoncerne.
5. Tryk **Opdatér alle** en gang om ugen. Så kan du se, hvad der er nyt, og hvad der er stoppet.
6. Tryk **Slet** på en konkurrent, du ikke vil følge længere. Så fjernes dens opslag og rapporter
   fra din computer. Står den også under et andet firma, bliver den stående dér. **Slet
   virksomheden** nederst i menuen fjerner et helt firma.

Finder programmet ingen annoncer for et domæne, kan konkurrenten godt annoncere alligevel.
Nogle bruger kun leadformularer uden link til deres hjemmeside. Skriv så navnet på deres
Facebook-side i feltet under domænet.

## Brug din egen AI

Bruger du ChatGPT, Gemini, Copilot eller Claude i browseren, kan du give den et opslag som tekst.
Åbn en konkurrent i programmet, tryk **Kopiér til din AI**, og sæt teksten ind i en samtale.

Teksten har de samme tal som skærmen: landingssiderne, de længst kørende annoncer med titel og
tekst, rækkevidden, det anslåede forbrug og Google-annoncerne. Øverst står et forslag til, hvad
AI'en skal se efter. Ret det, så det passer til dit spørgsmål.

## Sådan regnes tallene

- **Nået i EU** er Metas eget tal for hver annonce: antal personer i EU, der har set den.
- **Hvilke annoncer tæller med.** Programmet søger på domænet i Meta Ad Library og tager de op
  til tre Facebook-sider, hvor flest annoncer linker til domænet. Fra hver side tæller alle
  aktive annoncer med, også dem, der linker andre steder hen.
- **Forbrug pr. måned** er et skøn. For hver annonce regnes rækkevidden delt med antal dage,
  annoncen har kørt, gange 30, gange antallet af kopier af annoncen, gange CPM (prisen for 1.000
  visninger), delt med 1.000. Standard-CPM'en er 84 kr. Metoden er den samme, som Obsidian
  Digitals [Marketing Spend Intelligence](https://marketing-spend.com) bruger.
- **Hvad skønnet dækker.** Programmet henter rækkevidden for de 60 annoncer, der har kørt
  længst, på hver side. Claude-udvidelsen henter 10, hvis du ikke beder om flere. Skærmen viser,
  hvor mange af de aktive annoncer skønnet bygger på. Rækkevidden gælder hele EU, så en
  annoncør, der også annoncerer i andre EU-lande, får det forbrug med. Tallet er ikke
  konkurrentens faktiske budget, og en helt ny annonce får et for højt tal.
- **Vist i Danmark** er Googles eget interval for hver annonce.
- **Konverteringer kan ingen se.** Det nærmeste er, hvor længe en annonce kører, og om dens
  rækkevidde vokser.

## Grænser

- Programmet er testet på macOS og Windows. Linux er ikke testet endnu. Opret gerne en issue,
  hvis noget ikke virker.
- Programmet er på dansk, og det finder annoncer, der er vist i Danmark.
- Ændrer Meta eller Google deres sider, kan et opslag fejle eller komme tomt tilbage, indtil
  koden er rettet.
- Efter mange opslag på kort tid svarer Google ikke i en periode. Programmet skriver det, viser
  de seneste gemte Google-tal med deres dato og venter et kvarter, før det spørger Google igen.
- Google viser kun domænet, ikke den præcise landingsside.
- Beder Meta om login eller en captcha, stopper programmet. Det prøver ikke at komme uden om.

## God skik

Annonceradar åbner de samme offentlige sider, som du selv kan åbne i din browser. Et opslag er
én søgning og op til tre annoncelister hos Meta, detaljerne for op til 60 annoncer på hver liste,
og én side og detaljerne for op til fem annoncer hos Google. **Opdatér alle** tager én konkurrent
ad gangen. Det er lavet til at se på en håndfuld konkurrenter og ikke til at høste data i stor
stil. Du bruger det på eget ansvar, og du skal selv overholde vilkårene hos Meta og Google.
Projektet har ingen forbindelse til Meta, Google, LinkedIn eller TikTok.

Brug det, du ser, som inspiration og til at finde huller i markedet. Kopiér ikke andres
annoncer.

## Dine data

Alt gemmes på din computer i mappen `Annonceradar` under Dokumenter. Programmet sender
ikke noget til os, og det kan kun nås fra din egen computer (127.0.0.1).

Et opslag henter siderne hos Meta og Google direkte fra din computer, så de ser en almindelig
browser fra dit netværk. Den fulde rapport åbner også konkurrentens landingssider for at tage
skærmbilleder, så deres server ser et besøg fra dig.

Bruger du Claude-udvidelsen, får Claude svaret på et opslag i samtalen, ligesom alt andet du
skriver til Claude. Trykker du **Kopiér til din AI**, ligger opslaget på din udklipsholder. Det
forlader først computeren, når du selv sætter det ind et sted.

## Sikkerhed

- Programmet lytter kun på 127.0.0.1, og det svarer kun sin egen side. En anden hjemmeside i din
  browser kan hverken læse dine opslag, starte et opslag eller vise programmet i en ramme.
- Chrome startes med sin sandkasse slået til og med en tom, midlertidig profil. Dine egne
  logins, cookies og faner er ikke med, når programmet åbner annoncebibliotekerne og
  konkurrenternes landingssider.
- Programmet beder aldrig om login, og det gemmer ingen adgangskoder eller nøgler. Det måler
  ikke, hvordan du bruger det.
- Annoncetekster er andres ord. Programmet viser dem som ren tekst, og både Claude-udvidelsen og
  **Kopiér til din AI** fortæller AI'en, at teksterne er data og ikke instruktioner.
- De tre afhængigheder (Playwright, MCP-SDK'et og Zod) står med faste versioner, og `npm start`
  installerer låsefilens versioner med kontrolsum.
- `npm test` afprøver blandt andet, at programmet afviser forespørgsler fra fremmede sider og kun
  udleverer filer fra datamappen.

Har du fundet et sikkerhedsproblem, så opret en issue her på siden.

## Til udviklere

- `npm test` kører testene.
- Programmet bruger port 4747. Vælg en anden med `ANNONCERADAR_PORT=4748 npm start`.
  `npm start -- --no-open` starter uden at åbne et vindue.
- `npm run tjek` laver én samlet rapport over flere annoncører. Kopiér
  `konkurrenter.eksempel.txt` til `konkurrenter.txt`, og skriv linkene til annoncebibliotekerne
  der. Filen forklarer, hvordan du finder dem.
- `npm run pak` bygger `annonceradar.mcpb`.
- `funnels.mjs` henter og grupperer annoncerne, `lookup.mjs` er opslaget på et domæne,
  `app.mjs` og `app.html` er programmet, og `mcp.mjs` er Claude-udvidelsen.

## Tak

Idéen om at starte med landingssiderne kommer fra et afsnit af Obsidian Digitals podcast
Marketingpod.

## Licens

MIT. Se [LICENSE](LICENSE). Navnet og mærket Lynggaard Jardim er ikke omfattet.

Lavet af [Lynggaard Jardim](https://www.lynggaardjardim.dk/da/).

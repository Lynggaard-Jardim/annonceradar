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
- **Forbrug pr. måned** er et skøn: rækkevidden pr. dag, annoncen har kørt, gange 30, gange CPM
  (prisen for 1.000 visninger), delt med 1.000. Standard-CPM'en er 84 kr. Metoden er den samme,
  som Obsidian Digitals [Marketing Spend Intelligence](https://marketing-spend.com) bruger.
  Tallet er ikke konkurrentens faktiske budget, og en helt ny annonce får et for højt tal.
- **Vist i Danmark** er Googles eget interval for hver annonce.
- **Konverteringer kan ingen se.** Det nærmeste er, hvor længe en annonce kører, og om dens
  rækkevidde vokser.

## Grænser

- Programmet er testet på macOS. Windows og Linux er ikke testet endnu. Opret gerne en issue,
  hvis noget ikke virker.
- Programmet er på dansk, og det finder annoncer, der er vist i Danmark.
- Ændrer Meta eller Google deres sider, kan et opslag komme tomt tilbage, indtil koden er
  rettet.
- Google viser kun domænet, ikke den præcise landingsside.
- Beder Meta om login eller en captcha, stopper programmet. Det prøver ikke at komme uden om.

## God skik

Annonceradar åbner de samme offentlige sider, som du selv kan åbne i din browser, og det gør
det i et roligt tempo. Det er lavet til at se på en håndfuld konkurrenter og ikke til at høste
data i stor stil. Du bruger det på eget ansvar, og du skal selv overholde vilkårene hos Meta og
Google. Projektet har ingen forbindelse til Meta, Google, LinkedIn eller TikTok.

Brug det, du ser, som inspiration og til at finde huller i markedet. Kopiér ikke andres
annoncer.

## Dine data

Alt gemmes på din computer i mappen `Annonceradar` under Dokumenter. Programmet sender
ikke noget til os eller til andre, og det kan kun nås fra din egen computer (127.0.0.1).

Bruger du Claude-udvidelsen, får Claude svaret på et opslag i samtalen, ligesom alt andet du
skriver til Claude. Trykker du **Kopiér til din AI**, ligger opslaget på din udklipsholder. Det
forlader først computeren, når du selv sætter det ind et sted.

## Til udviklere

- `npm test` kører testene.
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

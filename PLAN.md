# PLAN.md — GuessHive roadmap

Dit is het werkplan. Agents werken het **van boven naar beneden** af (zie `AGENTS.md` §5). De volgorde in dit document is leidend, niet de nummering.
Vink een taak af met `[x]` zodra hij aan de *definition of done* voldoet, inclusief de review gate met subagents (AGENTS.md §6).
Aan het eind van elke fase draait de *phase gate* (security- en code-review over de hele fase). Noteer de uitkomst onder de fase.
Elke fase eindigt met **acceptatiecriteria**: pas door naar de volgende fase als die allemaal kloppen.

Legenda: `[ ]` open · `[x]` klaar · `[~]` bezig · `[-]` geschrapt (met reden)

---

## Laatste stand (handoff)

Wordt bijgewerkt bij elke pauze (gebruikslimiet, einde sessie). Bij hervatten eerst dit lezen (zie AGENTS.md §5).

- **Status:** ▶ **Bouwen staat AAN** (eigenaar, 18-11-2026). Autonoom bouwen volgens AGENTS.md §5; de watchdog `guesshive-watchdog` staat aan.
- **Huidige taak:** — (geen niet-geblokkeerde taak meer in fase 2). **2.10 `[~]`** op `task/2.10-auth-rate-limits` (van `phase/2-auth`, gepusht, niet gemerged): gebouwd en door de review gate (08-12), wacht op de limietvragen. **2.12 `[~]`** op `task/2.12-me` (gepusht, niet gemerged): deel 1 (`GET/PATCH /me`) klaar en gereviewd, avatar en overige velden wachten op eigenaarsvragen (die vragen en de 2.12-notitie staan in PLAN.md op die branch). 2.2 en 2.4 wachten op eigenaarsvragen (niet gemerged), 2.5 op dezelfde vraag als 2.4, 2.3 op de merge van 2.2, 2.13 op 2.2, 2.14 op stemmen (fase 4/5).
- **Wacht op de eigenaar (Open vragen):** voor 2.10: "Limieten op inloggen en registreren" (incl. lockout per account en aparte magic-link-teller), "`/verify-password` van Better Auth"; voor verder bouwen: "Fase 3 vóór de rest van fase 2?"; voor 2.12 (op `task/2.12-me`): "Avatar-upload: pakketten voor opslag en beeldbewerking", "`PATCH /me`: welke velden en met welke regels?", "Rechtsgrond voor de regio"; voor 2.2: "Bevestigingslink: inloggen of alleen bevestigen?", "Onbevestigde accounts opruimen", "Tijdsverschil bij registreren" (en "Registreren met een adres dat al een account heeft", "Bevestigingslink verlopen"); voor 2.4 en 2.5: "Google-inloggen met een onbevestigd adres"; voor 2.6: "Automatisch koppelen met Google/Apple"; juridisch: "Juridische check Google-inloggen", "Juridische check Apple-inloggen". De 2.2-, 2.4-, 2.5- en 2.12-vragen staan in PLAN.md op hun eigen taakbranch.
- **Volgende niet-geblokkeerde taak:** geen binnen fase 2. Fase 3 (3.0b, 3.1, 3.2) hangt niet aan fase 2, maar wijkt af van de volgorde: wacht op "Fase 3 vóór de rest van fase 2?".
- **Klaar:** fase 0 en 1 (`phase-1-done`); uit fase 2 de taken 2.1, 2.7, 2.8, 2.9 en 2.11 (2.1, 2.8, 2.9 op 02-12 tussentijds naar `main`).
- **Niet-gecommitte bestanden:** — (lokaal `apps/api/.env` en root-`.env`, bewust gitignored)
- **Open punten:** `pnpm audit --prod` (security-review 2.11): cross-spawn < 7.1.1 (1 kritiek, 2 hoog, via Prisma-devtools, alleen Windows-spawnen) en minimatch (laag, via eslint-config): vóór de fase-gate oplossen met een `pnpm.overrides` of een Prisma-update (afhankelijkheidskeuze voor de eigenaar); mogelijk lost de Renovate-branch `renovate/npm-pnpm-vulnerability` het op.
- **Gepauzeerd:** — (08-12-2026 rond 22:00: wacht op de eigenaar, status `waiting_for_owner`)
- **Hervat op:** zodra de eigenaar antwoordt in de chat.

---

## Vastgelegde beslissingen

| Onderwerp | Beslissing |
|---|---|
| Naam / domeinen | GuessHive: `guesshive.com` (hoofd), `.net`, `.eu` en `.nl` als redirects (`.nl` → `/nl`) |
| Frontend | SvelteKit 3 + Svelte 5, Tailwind v4, shadcn-svelte |
| Backend | NestJS + Prisma + PostgreSQL + Redis/BullMQ |
| Monorepo | pnpm workspaces + Turborepo, gedeelde zod-schema's |
| Login | Google, Apple, e-mail magic link, e-mail + wachtwoord |
| Talen | NL + EN bij lancering, meertalig opgezet |
| Platform | Web eerst, als PWA. Native apps later |
| Geld | Nooit echt geld in het spel of tussen gebruikers: punten, XP en reputatie. Inkomsten alleen via premium, partners en sponsoring (zie Verdienmodel) |
| Privacy | EU-hosting, stemmen standaard privé, geen uitsplitsing bij < 10 stemmers (uitzondering: binnen privégroepen, met toestemming) |
| Vragen maken | Admins (startcontent) + **iedereen met een bevestigd e-mailadres** stelt direct een vraag, ook om vrienden te werven. Na een automatische AI-check staat hij meteen openbaar; politiek en Dark Corner gaan altijd eerst langs een moderator (zie "Vraag stellen"). Fase 9 blijft vóór lancering |
| Admin-paneel | Alle drempels en limieten zijn instelbaar in een admin-paneel (`AppSetting`): per instelling een standaardwaarde, uitleg en een **veilige onder- en bovengrens in de code**, en elke wijziging in de audit log. Wachtwoord: **standaard minimaal 12 tekens**, instelbaar van 8 tot 64. **Wettelijke en privacyregels staan vast in de code en zijn niet instelbaar**: minimumleeftijd 16, Dark Corner 18+, minimaal 10 stemmers voor uitsplitsingen en de AVG-bewaartermijnen |
| Git | Branch per fase + per taak (AGENTS.md §5). Agent commit, merget en pusht zelf. `main` alleen na een afgeronde fase |
| Webframework | **SvelteKit 3** (sinds 1-10-2026 de standaard; versie 2 krijgt alleen onderhoud) met Svelte 5 runes, config in `vite.config.ts` (eigenaar, 18-11-2026) |
| Shared-pakket | `packages/shared` wordt gebouwd met **tsup** (eigenaar, 18-11-2026). Omdat de api ook ESM is, is ESM met types genoeg; CommonJS-uitvoer is niet meer nodig |
| Lokale S3-opslag | **SeaweedFS** in docker compose, omdat MinIO geen Docker-images meer publiceert; productie blijft Cloudflare R2 (eigenaar, 19-11-2026) |
| Dependency-audit | CI draait een **volledige, blokkerende** `pnpm audit --audit-level high` (ook devDependencies, want de web-app bundelt die in de server). Uitzonderingen die alleen dev-tools raken komen met reden in `pnpm-workspace.yaml` (`auditConfig.ignoreGhsas`). Nieuwe pakketversies worden pas na 1 dag geïnstalleerd (`minimumReleaseAge`), ook beveiligingsupdates; Renovate wacht voor gewone updates 3 dagen. Een echt spoedeisende fix gaat via een eenmalige `minimumReleaseAgeExclude` (eigenaar, 19-11-2026) |
| tsup | Blijft voorlopig, ook al wordt het niet meer actief onderhouden (opvolger: tsdown). Herzien in fase 1 (eigenaar, 19-11-2026) |
| GitHub-bescherming | Ruleset op `main` en de `phase-*-done`-tags: geen force-push en niet verwijderen (eigenaar, 19-11-2026) |
| Node.js | **Node 26 LTS** lokaal en in CI (`.nvmrc`), in plaats van 24: winget biedt alleen nog 26 als LTS en NestJS 12 ondersteunt het (eigenaar, 19-11-2026) |
| ID-generatie | UUIDv7 wordt **in de database** gemaakt (`uuidv7()` als standaardwaarde); daarom **PostgreSQL 18+**, ook bij de productie-hosting (eigenaar, 19-11-2026; ADR in taak 1.2) |
| Validatie in de api | **Ingebouwde Standard Schema-validatie van NestJS 12** met de zod-schema's uit `packages/shared`, in plaats van `nestjs-zod` (dat officieel alleen Nest 10/11 ondersteunt). OpenAPI werkt daarmee: `@nestjs/swagger` 12 leest de zod-schema's zelf (bewezen in 1.6) (eigenaar, 19-11-2026; ADR 0003) |
| Validatiefouten | Een validatiefout geeft `issues: [{ location, path, code }]` terug: `location` is `body`, `query` of `params`, `path` de veldnaam (bij een route-parameter de naam, bv. `['id']`) en `code` de soort fout, **nooit de ingevulde waarde**, zodat formulieren serverfouten bij het juiste veld tonen (eigenaar, 19-11-2026; `location` eigenaar, 20-11-2026) |
| Redis-client | **ioredis** voor BullMQ, de health-check en de rate-limit-opslag; overstappen op node-redis kan later als ioredis stil komt te liggen (eigenaar, 19-11-2026) |
| Foutlogs (5xx) | Het serverlog bewaart bij onverwachte fouten **alleen het fouttype, de foutcode en de plek in de code**, nooit de foutmelding zelf (eigenaar, 19-11-2026) |
| Database-TLS | In productie start de api alleen als `DATABASE_URL` `sslmode=verify-full` heeft (behalve een lokale socket of localhost); bouwen in taak 11.6 (eigenaar, 19-11-2026) |
| Redis-TLS | `redis://` (onversleuteld) alleen voor Redis op dezelfde server of in een privénetwerk; anders `rediss://`. Vastleggen in de hosting-ADR zodra de hosting gekozen is (eigenaar, 24-11-2026) |
| `NODE_ENV` | Ontbreekt `NODE_ENV`, dan geldt **`production`** (veilig dicht); lokaal zet `.env` `development` (eigenaar, 24-11-2026) |
| Achtergrondtaken | BullMQ-workers draaien voorlopig **in het api-proces**, met env-schakelaar `WORKERS_ENABLED` (standaard aan), zodat ze later zonder codewijziging naar een apart proces kunnen. Afgeronde jobs: geslaagd **24 uur** (max. 1.000), mislukt **7 dagen**, daarna automatisch weg (eigenaar, 24-11-2026) |
| Rate limiting | Eigen kleine Redis-opslag voor `@nestjs/throttler` op de bestaande ioredis-verbinding (Lua-script, geen extra pakket). Standaard **120 verzoeken per minuut** per gebruiker (gasten per IP-hash). Ligt Redis plat: verzoeken doorlaten en loggen, behalve inloggen, registreren en magic link: die weigeren (eigenaar, 24-11-2026) |
| Account vóór de onboarding | Bij de eerste login (magic link, Google, Apple) vult de api **tijdelijke waarden** in: gebruikersnaam `bij_` + willekeurige code, land uit het IP-land (terugval NL), taal uit de UI-taal, tijdzone `Europe/Amsterdam`. De echte naam van de provider wordt altijd overschreven en nooit opgeslagen als gebruikersnaam. **De onboarding is verplicht**: tot die klaar is kan de gebruiker niets anders (eigenaar, 27-11-2026) |
| Profielfoto van de provider | **Niet overnemen**: een avatar komt alleen uit onze eigen gemodereerde upload of de eigen bij (eigenaar, 27-11-2026) |
| Sessies | Sessies en verificatiecodes staan **alleen in Postgres**; Redis blijft voor rate limits en jobs, zodat een Redis-storing het inloggen niet raakt (eigenaar, 27-11-2026) |
| Gast-IP achter de proxy | SvelteKit stuurt het client-IP mee in een header met een **gedeeld geheim**; de api vertrouwt die header alleen als het geheim klopt, anders het socket-IP. Bouwen vóór of in 3.4 (eigenaar, 27-11-2026) |
| E-mail bevestigen | Wie zich met e-mail + wachtwoord registreert, kan **pas inloggen na het klikken op de bevestigingslink** (zoals code- en security-review aanraden: geen accounts op andermans adres, registreren verraadt niet of een adres bestaat). Inloggen met Google/Apple heeft dit niet nodig (eigenaar, 03-12-2026) |
| E-mails | De concepten (bevestiging en wachtwoord-reset, nl + en, warm en kort met de bij) zijn **goedgekeurd**; afzender voorlopig `GuessHive <hallo@guesshive.com>` via `MAIL_FROM`. De bevestigingslink werkt **24 uur** en dat staat in de mail; de resetlink blijft 1 uur. Mailteksten staan in een **getypte nl/en-catalogus in de api** (`apps/api/src/mail/templates.ts`), een uitzondering op Paraglide (AGENTS.md §10), ook voor de magic link en latere meldingen (eigenaar, 03-12-2026) |
| Magic link | De link in de mail opent een **pagina met een knop "Inloggen"**; pas die knop logt in (mailscanners verbruiken de link niet, doorgestuurde links vragen een bewuste klik). Wist Better Auth in een zeldzaam geval een wachtwoord (onbevestigd adres + magic link), dan wordt dat **stil geaccepteerd** (via "wachtwoord vergeten" kies je een nieuw) (eigenaar, 03-12-2026) |
| Sessieduur | Een sessie verloopt na **30 dagen** zonder gebruik (schuift op bij gebruik), met een **maximum van 180 dagen** na aanmelden. "Rotatie" = bij elke aanmelding een nieuw willekeurig token plus de schuivende vervaldatum; geen dagelijkse nieuwe tokens (eigenaar, 03-12-2026) |
| Google/Apple-tokens | **Geen ID- en access-tokens bewaren**; alleen de refresh-token van Apple, **versleuteld**, om de koppeling bij accountverwijdering in te trekken (eigenaar, 03-12-2026) |
| Geschorst en verbannen | Beiden mogen **inloggen, maar alleen voor meldingen, bezwaar, export, account verwijderen en `/me`**. Wachtwoord wijzigen en resetten mag wel, een bevestigingsmail opvragen niet (eigenaar, 03-12-2026) |
| Turnstile | Ook op **"bevestigingsmail opnieuw sturen" en "wachtwoord vergeten"** (naast registreren en magic link aanvragen); niet bij inloggen met Google/Apple (eigenaar, 03-12-2026) |
| Referentiedata | Landen en regio's komen in een echte database via een **aparte, veilige stap bij elke deploy** (upsert, alleen referentiedata), niet via een migratie of handwerk (eigenaar, 03-12-2026) |
| Volgorde 2.2/2.3 | Eerst 2.2 afmaken en mergen, daarna 2.3 bijwerken op `phase/2-auth`, opnieuw reviewen en mergen (eigenaar, 03-12-2026) |
| Audit log | Bewaren **2 jaar**, daarna verwijderen; bij een definitieve accountverwijdering wordt het id van die gebruiker uit oudere regels gehaald (pseudonimiseren) (eigenaar, 24-11-2026) |
| Belgische regio's | De **10 provincies + Brussels Hoofdstedelijk Gewest** (`BE-BRU`), zodat elk adres in precies één regio valt (eigenaar, 24-11-2026) |
| Categorie-URL's | Voorlopig **één Engelse slug** per categorie (`/nl/c/food-drink`); opnieuw bekijken bij 4.14 (eigenaar, 24-11-2026) |
| Seed | Het seed-script vult **alleen een lokale database**; staging krijgt data via een apart importscript (12.6) en de eerste admin via een bewuste stap in fase 2 (eigenaar, 24-11-2026) |
| Web-hosting | De **web-app (SvelteKit) draait op Vercel** (`adapter-vercel`, EU-regio `fra1`), voorlopig op het **Hobby**-plan. Nu al gekoppeld met een preview-URL per branch; productie pas bij de lancering (fase 12). Hobby is alleen voor niet-commercieel gebruik: vóór de lancering met premium over naar **Pro**. De api, database en Redis draaien niet op Vercel maar bij een EU-host (zie open vraag "Productie-hosting") (eigenaar, 20-11-2026) |
| Vercel-productie | **Voorlopig is `main` de productie-branch** in Vercel: alleen afgeronde, gereviewde fases (zoals nu, per fase), op `*.vercel.app`, **alles achter de Vercel-login, ook `guesshive.vercel.app`** (beveiliging op "all" sinds 02-12), zodat de eigenaar kan meekijken. Agents starten zelf nooit een deploy; dat doet de Git-koppeling na een fase-merge. Vóór de lancering opnieuw inrichten (eigen domein, productie-branch, Pro-plan) (eigenaar, 27-11-2026; vervangt de `production`-branch van 24-11) Op verzoek van de eigenaar mag gereviewd werk van een fasebranch **tussentijds** naar `main` (zonder `phase-N-done`-tag); de eerste keer op 02-12-2026 met taken 2.1, 2.8 en 2.9 (eigenaar, 02-12-2026) |
| Analytics | **Vercel Web Analytics** (cookieloos) **vervangt Umami/Plausible**, maar meet **pas na toestemming** (opt-in-melding; eigenaar, 24-11-2026). Alleen openbare routes; profielpagina's alleen als route (`/[locale]/u/[username]`), nooit wiens. Alleen paginaweergaven en eigen events zonder persoonsgegevens; vóór productie een verwerkersovereenkomst met Vercel en een check op de doorgifte naar de VS (EU-VS-dataprivacykader) (eigenaar, 20-11 en 24-11-2026) |
| Api-tooling | De api volgt NestJS 12: **ESM-only**, tests met **Vitest** (zoals web en shared), linten met de **gedeelde ESLint-config** in plaats van oxlint (eigenaar, 19-11-2026; ADR 0002) |
| Dependency-updates | **Renovate** (eigenaar, 18-11-2026). De agent zet `renovate.json` klaar; de eigenaar heeft de Renovate GitHub-app op 19-11-2026 geïnstalleerd. Renovate-PR's gaan naar `main` en worden alleen door de eigenaar gemerged |
| ID's | **UUIDv7** als primaire sleutel (native Postgres-`uuid`, op tijd sorteerbaar); publieke URL's krijgen daarnaast een korte id (eigenaar, 18-11-2026; ADR in taak 1.2) |
| Korte publieke id | **6 tekens**, willekeurig, uit kleine letters en cijfers zonder verwarrende tekens (`0 o 1 i l`); de server zoekt alleen op de id, een oude of foute slug stuurt met 301 door naar de juiste URL (eigenaar, 20-11-2026; ADR 0004) |
| Account definitief verwijderen | **Anonimiseren**: na de 14 dagen bedenktijd wordt de koppeling naar de gebruiker leeg ("verwijderde gebruiker"), de tekst van diens reacties wordt gewist maar antwoorden van anderen blijven staan, en een groep gaat over naar het oudste lid (of verdwijnt als er niemand meer is). Zo ook bij stemmen en **voorspellingen** (blijven anoniem meetellen; persoonlijke scores verdwijnen) (eigenaar, 20-11-2026) |
| Gebruikersnamen | **Uniek zonder op hoofdletters te letten** ("Sam" en "sam" kunnen niet allebei), maar de eigen schrijfwijze blijft zichtbaar ("SamDeBij"); één extra kolom met de genormaliseerde naam. Alleen **letters A–Z, cijfers, `_` en `.`**, zodat kleine letters overal hetzelfde uitvallen en look-alikes niet kunnen; en een naam **begint altijd met een letter of cijfer** (dus nooit `.`, `..` of `_` vooraan); afgedwongen in zod (`USERNAME_PATTERN` = `^[A-Za-z0-9][A-Za-z0-9_.]*$`) en in de database (eigenaar, 20-11-2026) |

### UX-beslissingen

| Onderwerp | Beslissing |
|---|---|
| Account | **Eerst stemmen, dan account.** Gasten zien alle vragen en kunnen tikken. Een tik op een optie of op "overslaan" opent een aanmeldsheet (Google/Apple bovenaan). De keuze wordt bewaard en na aanmelden automatisch ingediend, daarna verschijnt de uitslag |
| Feed | **Kaartenlijst** op home (tabs Trending / Lokaal / Nieuw, stemmen direct in de kaart) + aparte **"⚡ Snel stemmen"**-modus: één vraag per scherm, swipen |
| Uitslag | Pas zichtbaar **na stemmen of "overslaan"**. Wie overslaat ziet de uitslag, maar kan daarna niet meer stemmen (server registreert de skip). Uitzondering: deelkaarten (OG-plaatjes) tonen de uitslag, omdat delen de groeimotor is |
| Voorspellen | **Ja/Nee + zekerheid**: tik Ja of Nee, kies dan "Beetje zeker" (60%), "Vrij zeker" (75%) of "Heel zeker" (90%). Precieze slider (1–99%) onder "⚙ Precies instellen". Meerkeuze: optie kiezen + zelfde zekerheidskeuze |
| Stem wijzigen | **Ja, zolang de vraag open is**, voor polls én voorspellingen (voorspellingen tellen tijdgewogen). Geen XP voor wijzigen |
| Stijl | **Speels & warm**: honinggeel als hoofdkleur, ronde vormen, zachte schaduwen, emoji, kleine animaties bij stemmen. Light + dark mode (standaard: systeem) |
| Mascotte | **Een bij**: juicht bij een goede voorspelling, troost bij een foute, verschijnt in lege schermen, onboarding en meldingen |
| Onboarding | **Kort**: alleen username + land (+ interesses). Geboortedatum, geslacht en regio worden **later op een slim moment** gevraagd, bijv. na 5 stemmen: "Wil je zien hoe jouw leeftijdsgroep stemt?" |
| Profiel | **Publiek, stemmen privé**: wat er op het profiel staat, zie "Publiek profiel" onder Extra functies. Een stem is alleen zichtbaar als de gebruiker hem zelf openbaar maakt |
| Reacties | Pas zichtbaar **na stemmen of overslaan** |
| Pushmeldingen | **Actief**: vraag van de dag, trending vragen, vrienden die stemmen, wekelijkse recap, voorspelling opgelost, reacties, streak in gevaar. Alles per type uit te zetten. Harde limiet: max 3 per dag, geen pushes tussen 22:00 en 08:00 lokale tijd |
| Pushmeldingen: groepen en vrienden | Nieuw type **groepsactiviteit** (nieuwe groepsvraag, uitkomst voorgesteld, bezwaar en stemming) met de hoogste prioriteit. Vriendenpushes alleen als aantal zonder namen ("3 vrienden stemden al"), nooit bij gevoelige of Dark Corner-vragen. Volgorde: groep > opgelost > reactie > streak > vraag van de dag > wekelijkse recap > vrienden > trending. Stille uren zijn alleen ruimer in te stellen dan 22:00–08:00 |
| Vegen in Snel stemmen | Omhoog vegen of de knop = "Volgende vraag" (geen skip). Alleen bij Dit-of-dat is links/rechts vegen een stem op A of B, altijd met knoppen als alternatief |
| Naam | Alleen een **username**. Geen weergavenaam of echte naam, ook niet in groepen |
| Voorspellen vanuit de feed | **In de kaart, 2 tikken**: tik Ja of Nee, dan verschijnen de drie zekerheidsknoppen. Een tik op een zekerheid plaatst de voorspelling meteen. Geen vooraf ingevulde zekerheid. Aanpassen kan daarna. De detailpagina werkt hetzelfde, plus de precieze slider met "Voorspelling plaatsen" |
| Overslaan bij voorspellingen | Ook voorspellingen kun je overslaan: je ziet wat de zwerm denkt, maar kunt daarna niet meer voorspellen. De gevolgen staan onder de knop |
| Wisselende banner | **Carrousel "Uitgelicht" bovenaan de home** (mobiel en desktop): eerste dia is de **vraag van de dag**, daarna de **nieuwste vragen** (mix lokaal en globaal, vragen waarop je al stemde worden overgeslagen). **Stemmen kan direct in de dia met één tik**, daarna kort de uitslag. Wisselt **automatisch elke 6 seconden** en pauzeert bij aanraken, hover, focus, na je stem, en bij "minder beweging". Zichtbare pauzeknop en puntjes (44px tikvlak) |
| Snel stemmen | Een compacte honingknop **"Snel stemmen" rechtsboven de carrousel**, op desktop een knop naast de feed-tabs. In de modus heet de knop **"Volgende vraag"**: die gaat door zonder uitslag en registreert géén skip (de vraag blijft stembaar). "Overslaan" betekent in de hele app hetzelfde |
| Woord voor alle stemmers | **"De zwerm"** (NL) / **"the hive"** (EN), overal hetzelfde: "Jij en 46% van de zwerm kozen Messi" |
| Honingraat-regel | **Zeshoek = iets van jou**: jouw avatar, het "jouw keuze"-vinkje, jouw voortgang en streak, het "of"-rondje in Snel stemmen. Niet voor andermans avatars, badges van anderen of decoratieve iconen |
| Aanmeldsheet | Sluitknop (X) + "Niet nu". Google en Apple even zwaar bovenaan (volgens hun huisstijlregels), e-mail als rustige derde optie: "Doorgaan met e-mail". Regel over voorwaarden, privacybeleid en 16+. Aparte tekst voor wie op "overslaan" tikte |
| Lettertypen | Fredoka (koppen en cijfers) + Nunito (tekst), **zelf gehost** (bijv. @fontsource). Nooit laden via fonts.googleapis.com: dat stuurt IP-adressen naar Google (AVG) |
| Designbron | Het design-canvas is de referentie voor alle UI (fase 3–13): https://claude.ai/artifact/27Jt9oFZeytMGGnwuu8XpU. Een lokale export staat in `docs/design/` (taak 3.0b) |

### Lancering & landen

| Onderwerp | Beslissing |
|---|---|
| Startlanden | **Wereld open, lokaal eerst NL + BE (Vlaanderen).** Iedereen kan meedoen met globale vragen (NL/EN-interface). De "Lokaal"-tab, landpagina's en lokale vragen starten met Nederland en België. Andere landen zien "Lokaal komt eraan: word ambassadeur!" |
| Uitbreiden | **Op basis van data**: een land krijgt lokale content zodra het ≥ 500 maandelijks actieve gebruikers heeft (drempel instelbaar) **en** minstens 1 actieve ambassadeur. Het admin-dashboard toont welke landen bijna klaar zijn. De eigenaar geeft het laatste akkoord (`localEnabled` aanzetten) |
| Lokale vragen | **Ambassadeurs + gebruikers via moderatie**, later aangevuld met **AI-suggesties uit het nieuws** (na lancering) |
| Ambassadeurs | **Aanmelden + goedkeuring door eigenaar/admin.** Voorwaarde: minimaal level 5 en een goede trust score (instelbaar). Eerst 30 dagen proeftijd (vragen voorstellen die direct bovenaan de moderatiewachtrij komen, meldingen afhandelen). Daarna volledig: lokale vragen direct publiceren (behalve politiek) en de lokale wachtrij modereren. Rechten gelden per land/regio, alles in de audit log, intrekken altijd mogelijk |
| AI-nieuwssuggesties | **Na lancering**, met de Claude API (Haiku). Alleen koppen en links uit openbare RSS-feeds (bijv. NOS, VRT), nooit artikeltekst overnemen. AI stelt vragen voor, een ambassadeur/admin keurt goed. Vereist een Anthropic API-account (eigenaar) |
| Categorieën | Sport ⚽ · Eten & drinken 🍽 · Entertainment (film/muziek/tv/games) 🎬 · Actualiteit 📰 · **Politiek & maatschappij 🏛** · Lifestyle & relaties 💛 · Tech 💻 · Weer & natuur 🌦 · Lokaal & je buurt 🏘 · Dit of dat 🎲 |
| Politiek | **Toegestaan, met regels**: (1) altijd via moderatie, ook voor vertrouwde gebruikers en ambassadeurs; (2) label "Geen representatieve peiling" op vraag, uitslag en deelkaart; (3) neutrale formulering verplicht (checklist voor moderatoren); (4) **verkiezingsstilte** per land: uitslagen van politieke vragen over dat land worden verborgen tijdens de periode die de lokale regels voorschrijven (admin-beheerde kalender); (5) stemmen van accounts jonger dan 7 dagen tellen niet mee in politieke uitslagen (ze mogen wel stemmen, en hun stem telt na 7 dagen alsnog mee); (6) geen vragen die privépersonen noemen |
| Startcontent | **De agent schrijft concepten, de eigenaar keurt.** ±100 vragen (±50 lokaal NL/BE, ±50 globaal) + 10 voorspellingen, NL + EN, als seed-bestand. De eigenaar loopt ze door vóór de lancering |

### Extra functies

| Onderwerp | Beslissing |
|---|---|
| Dark Corner | Een aparte hoek voor **gewaagdere vragen**, alleen voor 18+. **Wel**: seks en relaties, drugs en alcohol, zwarte humor, ongemakkelijke dilemma's, roddel over bekende mensen, **ook met afbeeldingen**. **Niet**: naakt of seksueel expliciete beelden, haat of discriminatie, verboden of moreel verwerpelijke symbolen en logo's (bijv. extremistische), illegale dingen, privépersonen, bedreigingen. Alles gemodereerd (ook afbeeldingen). Standaard uit en onzichtbaar, nooit voor gasten, niet in Google, niet in deelkaarten of pushmeldingen |
| Dark Corner: 18+ | **Nu**: geboortedatum in het profiel (18+), een eenmalige bevestiging en een schakelaar in de instellingen. **Later** (gepland, zie backlog): echte leeftijdsverificatie via ID of bank (bijv. iDIN) |
| Winning streak | **Alleen een winning streak** (vervangt de actief-streak). Elke dag minstens 1 voorspelling goed (uitkomst die dag) = streak +1. Niks goed of niet meegedaan = streak weg. Zodat iedereen elke dag kans heeft, zijn er elke dag **dagvoorspellingen** die binnen 24 uur uitkomen (weer, uitslagen van vandaag). Gerekend in de tijdzone van de gebruiker |
| Streak-bevriezer | Een bevriezer redt je streak op een dag zonder goede voorspelling. Je **verdient** er een per 7 dagen streak, maximaal 2 tegelijk. Wordt automatisch gebruikt |
| Spelstatistieken | **Groepsvragen** tellen alleen voor groepspunten en de groepsranglijst, nooit voor XP, voorspelpunten, ranglijsten, winning streak, badges, kalibratie of overeenkomst-%. **Dark Corner** telt alleen voor XP, niet voor overeenkomst-%, kalibratie, badges of ranglijsten |
| Winning streak: wat is goed | Goed = kans op de werkelijke uitkomst **> 50%** (precies 50% telt niet; meerkeuze: jouw gekozen optie won). De dag is die van `resolvesAt` in jouw tijdzone. De dagjob sluit een dag pas af als alle voorspellingen van die dag opgelost of `ANNULLED` zijn, zodat een late resolutie niemands streak breekt |
| Privégroepen | Groepen met vrienden (op uitnodiging) met eigen vragen en voorspellingen die alleen leden zien. **Wedden met groepspunten** plus een optioneel **vrij "inzet"-tekstveld** ("verliezer trakteert op friet"). **GuessHive regelt nooit echt geld**. De inzet-tekst is alleen een afspraak tussen vrienden, met een duidelijke melding (juridische check door de eigenaar, zie Open vragen) |
| Groepen: uitkomst | De **maker** van een groepsvraag kiest de uitkomst. Leden hebben **24 uur** om bezwaar te maken. Bij bezwaar volgt een **stemming** onder de leden (meerderheid beslist; bij gelijkspel wordt de vraag geannuleerd en gaan de punten terug) |
| Groepen: privacy | **Binnen een groep zien leden elkaars stemmen en voorspellingen**. Dat staat duidelijk bij het lid worden. Buiten de groep blijft alles privé. De 10-stemmersdrempel geldt niet binnen groepen (bewuste uitzondering met toestemming) |
| Groepen: grootte en seizoen | Maximaal **25 leden** (instelbaar door een admin). De **groepseigenaar kiest de seizoenslengte** bij het aanmaken (voorstel: 1, 3 of 6 maanden, standaard 3); groepspunten resetten aan het eind van elk seizoen |
| Beeldmoderatie | **Alle** beelden, ook van admins, gaan door de automatische scan en de hash-check op misbruikmateriaal. Schone beelden van gebruikers worden automatisch goedgekeurd, gemarkeerde gaan naar een mens. **Dark Corner-beelden altijd door een mens** |
| Geboortedatum | De Dark Corner-schakelaar verschijnt alleen bij een ingevulde geboortedatum van 18+. Je mag je geboortedatum **één keer zelf corrigeren**, daarna alleen via support. Een datum onder de 16 blokkeert het account met uitleg; na de bedenktijd volgt verwijdering |
| Fraudedetectie | Alleen een **gezouten hash van het IP-adres**, een grof apparaatkenmerk en het land per dag, **30 dagen** bewaard, vermeld in de privacyverklaring. Nooit ruwe IP-adressen opslaan |
| Instellingen | Account (naam, username, e-mail, inlogmethodes, wachtwoord), Profiel en privacy (publiek/privé, stemmen openbaar, land/regio, geboortedatum en geslacht optioneel, Dark Corner aan/uit), Meldingen (per type, stille uren), Weergave (taal NL/EN, thema licht/donker/systeem), Je gegevens (exporteren, account verwijderen), Hulp en juridisch. Mobiel: lijst → subpagina. Desktop: zijbalk met secties |
| Mobiel menu | Onderbalk: **Home, Ontdek, Voorspel, Groepen, Meldingen**. Profiel via je zeshoek-avatar rechtsboven. Dark Corner is een tegel bovenaan Ontdek, alleen zichtbaar voor 18+ die hem hebben aangezet (nooit in de onderbalk). Op desktop krijgen 18+-gebruikers die hem hebben aangezet ook een link in de zijbalk; anderen zien die nooit |
| Groepskaart | Een groepsvoorspelling met inzet heet **"Groepsweddenschap"**, met een zichtbare inzetregel. Een meningsvraag in een groep (zonder uitkomst of inzet) heet **"Groepsvraag"** |
| Account verwijderen | 14 dagen bedenktijd, daarna definitief |
| Reacties en privacy | Bij een reactie staat je keuze standaard **niet**. Optie "Laat mijn keuze zien bij deze reactie" per reactie |
| Publiek profiel | Alleen username, avatar, level, badges, voorspelscore, **kalibratie** en streak, plus zelf openbaar gemaakte stemmen. Geen echte naam of woonplaats |
| Stemmen openbaar | Per stem openbaar te maken, plus een instelling "nieuwe stemmen standaard openbaar" (standaard uit, nooit met terugwerkende kracht) |
| Uitslag "jouw vrienden" | Percentages van je vrienden pas vanaf 10 vrienden die stemden, plus de namen van vrienden die hun stem zelf openbaar maakten |
| Gesloten vragen | Na het sluiten ziet **iedereen** de uitslag, ook gasten en zoekmachines (stemmen kan dan toch niet meer). Open vragen blijven "eerst stemmen" |
| Vraag van de dag | Een admin plant vooruit. Staat er niets gepland, dan wordt automatisch de meest trending open vraag gekozen |
| Vraag stellen | **Iedereen met een account en een bevestigd e-mailadres** (Google en Apple tellen als bevestigd), zonder levelgrens. Gasten zien de knop, maar die opent eerst het aanmeldscherm. Na een **automatische AI-check** staat de vraag **direct openbaar** (feed, Ontdek, deellink). Twijfelt de check, dan beslist eerst een mens: de AI wijst nooit zelf definitief af. Politiek en Dark Corner altijd eerst langs een moderator. **Types**: Mening (1 antwoord), Dit of dat en Voorspelling ja/nee. **Daglimiet**: 3 vragen per dag in de eerste 7 dagen, daarna 10 (instelbaar). **Onbevestigd e-mailadres**: je schrijft je vraag, bij "Plaatsen" vragen we je e-mail te bevestigen; de vraag blijft **7 dagen** bewaard als concept en gaat na de bevestiging meteen live |
| Uitkomst gebruikersvoorspelling | De **steller stelt de uitkomst voor** met een bron, een **moderator of ambassadeur bevestigt** (of past aan). Pas daarna worden punten verdeeld |
| AI-check | De admin **kiest in het admin-paneel** welke check draait: **Claude Haiku** (Anthropic API), een **gratis moderatie-API** (bijv. OpenAI) of **alleen het woordfilter**. Het woordfilter draait altijd eerst. Een optie zonder ingestelde API-sleutel is niet te kiezen. Valt de dienst uit: de vraag gaat naar de wachtrij, nooit ongecontroleerd live |
| Knop "Vraag stellen" | Mobiel: een zwevende honinggele **zeshoek met +** rechtsonder boven de tabbalk, op Home en Ontdek. Desktop: de knop "Stel een vraag" in de kopbalk. De tabbalk blijft zoals besloten. De knop **verdwijnt bij omlaag scrollen** en komt terug bij omhoog scrollen of stilstaan (zonder animatie bij "minder beweging"); de feed krijgt onderaan extra ruimte, zodat "Overslaan" altijd bereikbaar blijft |
| Automatisch verbergen | **Vragen**: elke melding komt in de wachtrij. Zodra minstens **20 mensen** de vraag zagen en **20%** van hen hem meldde (meldingen van verschillende accounts ouder dan 7 dagen), wordt hij **preventief verborgen**. Een admin beslist: definitief verwijderen of terugzetten. Beide drempels instelbaar. **Wie meldde, krijgt altijd bericht** over de beslissing (verwijderd of blijft staan). **Reacties**: na 3 meldingen (Dark Corner: 2) verborgen tot een moderator kijkt. Wie meldde, krijgt altijd bericht over de beslissing. Een melding "mogelijk illegaal" vraagt verplicht om uitleg en een verklaring naar eer en geweten (DSA art. 16) |
| Wachtbijen (community-moderatie) | Gebruikers kunnen helpen modereren en daarmee punten verdienen. Naam: **Wachtbij**. Eisen: **18+**, account minstens **30 dagen** oud, minimaal **level 5** (instelbaar) en akkoord met de moderatorvoorwaarden (op te stellen door de eigenaar). Ze beoordelen gemelde en verborgen vragen; hun oordeel is advies, **admins beslissen definitief**. **Beloning**: XP per oordeel dat overeenkomt met de beslissing van de admin, met een **XP-plafond per dag** (daarna kunnen ze doorgaan met beoordelen, zonder XP). Komt minder dan **70%** van hun **laatste 20 oordelen** overeen, dan volgt een **pauze van 14 dagen** die daarna vanzelf eindigt; het scherm zegt wanneer (alles instelbaar). Hun Wachtbij-badge en -titel staan **alleen op hun profiel als ze dat zelf aanzetten** |
| Personaliseren | Gebruikers maken hun **eigen bij**, zoals een Mii: kleur, ogen, neus, oortjes, haar, baard, outfits en accessoires, plus een eigen naam. Je bij mag je **profielplaatje** zijn (geen foto nodig, dus geen beeldcontrole); de **naam van je bij ziet alleen jij**. Verder zelf in te stellen: **accentkleur** (vooraf geteste kleuren; kleurt alleen "jouw" dingen: de rand om je avatar, het vinkje bij jouw keuze, je streak en voortgang, en schakelaars. Honinggeel blijft de merk- en knopkleur), **profiel** (uitgelichte badges, verdiende titel), **startscherm** (standaardtab, categorieën verbergen), **weergave** (tekstgrootte, compacte kaarten) en **vieringen** (confetti, geluid, trillen) |
| Vrijspelen | De basis is gratis. Extra onderdelen en kleuren **speel je vrij** met levels en badges; ze zijn nooit te koop. Wachtbijen en premium-leden krijgen elk **eigen exclusieve badges** |
| Seizoensmascotte | De admin stelt de standaardbij in en **plant seizoensbijen** (periode, overal of per land, bijv. kerstmuts in december, oranje met Koningsdag). Wie zelf een bij heeft gemaakt, **houdt altijd zijn eigen bij**. **"Terug naar de standaardbij"** zet je eigen bij uit: je ziet weer de GuessHive-bij en seizoensbijen, en je ontwerp blijft bewaard (met één tik terug te zetten bij Personaliseren) |

### Verdienmodel

| Onderwerp | Beslissing |
|---|---|
| Inkomstenbronnen | **Premium-abonnement**, **inzichten en embeds voor media/merken**, en **gesponsorde vragen**. Geen advertenties |
| Wanneer | **Lancering volledig gratis**. De techniek wordt vóór de lancering voorbereid (feature-flags, datamodel), en de eigenaar zet het aan na groei (richtwaarde: 10.000 maandelijks actieve gebruikers) |
| Premium | **Alleen gemak, nooit voordeel in het spel**: uitgebreide statistieken (alle uitsplitsingen, kalibratie door de tijd), meer en grotere groepen, en **eigen premium-badges**. Bij-onderdelen en kleuren speel je vrij, die zijn niet te koop (zie "Vrijspelen"). Punten, ranglijsten, streaks en bevriezers zijn nooit te koop |
| Gratis vs premium statistieken | Alles uit fase 4–7 blijft **gratis** (uitsplitsingen, wereldkaart, kalibratie). Premium = kalibratie door de tijd, gecombineerde filters (bijv. leeftijd × land) en export |
| Embeds: stemmen | Bezoekers kunnen **in een embed stemmen**: een tik opent de GuessHive-aanmelding (zoals de gast-stem), en de uitslag verschijnt pas na de stem |
| Inzichten en embeds | Nieuwssites en merken betalen voor **geanonimiseerde trends** ("wat denkt Nederland") en **in te sluiten polls**. Alleen totalen boven de 10-stemmersdrempel, altijd met "Geen representatieve peiling", nooit individuele data. Nooit uit de Dark Corner of privégroepen |
| Gesponsorde vragen | Merken betalen om een vraag te plaatsen: duidelijk gelabeld **"Gesponsord door …"**, gemodereerd zoals elke vraag, **nooit politiek**, nooit in de Dark Corner of groepen. De sponsor ziet alleen geaggregeerde uitslagen. Maximaal 1 gesponsorde vraag per 10 in de feed |

## Open vragen

Beslissingen die nog genomen moeten worden. De eigenaar beslist; de agent zet ze hier neer.

- [ ] **Productie-hosting voor api, database en Redis** (de web-app gaat naar Vercel, zie "Web-hosting"): (a) Hetzner VPS + Coolify/Docker (goedkoop, EU, meer zelf beheren), (b) Railway/Render EU-regio (simpel, duurder), of (c) een beheerde Postgres (bijv. Neon/Supabase EU) plus een kleine api-server. Postgres 18+ is verplicht. Beslissen vóór fase 12 (of eerder, zodra de previews een werkende api nodig hebben). Tot die tijd blijft alles Docker-portable.
- [ ] **XP-voorstel** (fase 8): de agent schrijft een tabel met XP per actie, de levelcurve en het dagplafond (in `packages/shared`), bouwt die alvast, en de eigenaar keurt goed of stuurt bij.
- [ ] **Puntensysteem voorspellingen**: de agent schrijft in fase 5 een voorstel (tijdgewogen Brier-score t.o.v. de massa) en bouwt dat alvast. De eigenaar keurt het goed of stuurt bij.
- [ ] **Mascotte**: naam voor de bij? Later eventueel een illustrator voor de definitieve versie (de agent maakt een eerste SVG-versie).
- [ ] **Merknaam-check**: GuessHive in het EUIPO-register controleren vóór lancering (eigenaar).
- [ ] **Domeinen registreren**: `.com`, `.net`, `.eu` en `.nl` (eigenaar).
- [ ] **Groepspunten-mechaniek** (voorstel, in fase 7b ter goedkeuring): elk lid start per seizoen met 1.000 groepspunten, en zet per groepsvoorspelling 10–100 punten in. Wie goed zat, deelt de pot naar verhouding van de inzet. Eigenaar keurt goed of stuurt bij.
  - *Besloten (eigenaar, 20-11-2026):* verwijdert een lid zijn account terwijl de pot nog open staat, dan **vervalt zijn inzet** (en zijn bezwaarstem); dat is het huidige schema (`GroupStake` en `GroupDisputeVote` worden mee verwijderd).
- [ ] **Juridische check inzet-tekst** (eigenaar): mag een vrije "inzet"-afspraak tussen vrienden (zonder geld via GuessHive) onder de Wet op de kansspelen en de Belgische regels? Tot het antwoord er is, bouwt de agent het veld achter een feature-flag (standaard uit).
- [ ] **Dark Corner: beeldmoderatie** (eigenaar kiest dienst in fase 9b): automatische beeldscan (naakt, geweld, extremistische symbolen) + verplichte hash-check op misbruikmateriaal (bijv. Cloudflare CSAM-scan of PhotoDNA) + menselijke controle.
- [ ] **Premium-prijs en betaaldienst** (vóór fase 13): voorstel €2,99 per maand of €24,99 per jaar, betalen via Mollie (iDEAL, Bancontact, creditcard). De eigenaar beslist en regelt het account.
- [ ] **Betaalgegevens na accountverwijdering** (eigenaar 20-11: later uitzoeken, uiterlijk vóór 11.2 en fase 13; db-review 1.3): nu worden abonnementen (`Subscription`) mee verwijderd. De fiscale bewaarplicht (7 jaar) geldt mogelijk voor onze eigen administratie. **(A, aanbevolen, na juridische check)** bewaren met lege koppeling naar de gebruiker en alleen de minimale factuurgegevens; (B) verwijderen en vertrouwen op de administratie van de betaaldienst.
- [ ] **Tarieven voor embeds, inzichten en sponsoring** (vóór fase 13): de eigenaar bepaalt de prijzen. De agent bouwt een eenvoudig partnerbeheer.
- [ ] **Dagvoorspellingen: bron van uitslagen** (fase 8): handmatig door admins/ambassadeurs, of automatisch via een weer- of sport-API (kost mogelijk geld). Voorstel: eerst handmatig.
- [ ] **Bijzondere persoonsgegevens laten toetsen** (eigenaar, vóór fase 9 en 9b): stemmen op politieke vragen en Dark Corner-vragen over seks, gezondheid of drugs kunnen bijzondere persoonsgegevens zijn (AVG art. 9). Voorstel: uitdrukkelijke toestemming per categorie vóór de eerste stem, strengere toegang, nooit voor sponsors of partners behalve als totaal vanaf 10. Een jurist of privacy-adviseur bevestigt dit, of stuurt bij.
- [ ] **Moderatorvoorwaarden voor Wachtbijen** (eigenaar, vóór fase 9): de tekst waarmee community-moderatoren akkoord gaan (geheimhouding, neutraliteit, geen privégegevens delen, gevolgen van misbruik).
- [ ] **Vrijspeel-schema** (fase 8b): de agent stelt voor welke bij-onderdelen, kleuren en titels bij welk level of welke badge horen (de mockup "Jouw bij" toont een eerste idee), en de eigenaar keurt goed of stuurt bij.
- [ ] **Juridische check Cloudflare Turnstile** (taak 2.9; nodig vóór productie, blokkeert de bouw niet): de Turnstile-widget (fase 3) leest in de browser apparaat- en browsersignalen en het IP-adres om bots te herkennen; de api stuurt Cloudflare alleen het token. Te laten toetsen: (1) valt dit onder "strikt noodzakelijk" in de cookieregels (Telecommunicatiewet art. 11.7a, EDPB-richtsnoeren 2/2023), zodat er geen toestemming nodig is; (2) is Cloudflare voor Turnstile alleen verwerker, of deels zelf verwerkingsverantwoordelijke (het gebruikt de signalen ook om zijn botdetectie te verbeteren); (3) de verwerkersovereenkomst, bewaartermijn bij Cloudflare en het doorgiftemechanisme (EU-US Data Privacy Framework of SCC's); (4) een zin over Turnstile in de privacyverklaring. Zie verwerkingsregister rij 7. Daarnaast nodig van de eigenaar: een Cloudflare-account met een echte site key en secret key (`TURNSTILE_SECRET_KEY`), al genoemd onder "Externe accounts".
- [ ] **Regels voor gebruikersnamen** (taak 2.11, blokkeert niet; gebouwd met het voorstel): (1) lengte **3–20 tekens** (de kolom kan 32, dus later ruimer zonder migratie); (2) **gereserveerde namen** die niemand mag kiezen: admin, administrator, moderator, mod, support, help, staff, system, root, official, wachtbij, zwerm, hive, api, me, settings, deleted, anonymous, null, undefined, alles wat met "guesshive" begint en het voorvoegsel `bij_` (van de tijdelijke namen); punten en liggende streepjes tellen niet mee (`Ad.min` = `admin`). Een bezette en een gereserveerde naam geven hetzelfde antwoord ("niet beschikbaar"). **Aanbevolen: zo houden**; anders: (b) 3–24 of (c) een kortere/langere lijst. Een scheldwoordfilter volgt met het woordfilter in fase 9.
- [ ] **Interesses in de onboarding: minimum?** (taak 2.11, blokkeert niet): nu **0 tot 10** (alles optioneel, onboarding blijft kort). (a, aanbevolen) zo laten, (b) minstens 1, (c) minstens 3 (betere feed vanaf dag één, maar een extra drempel). Raakt ook het scherm in 3.8.
- [ ] **Juridische check: interesse "Politiek & maatschappij"** (taak 2.11; vóór productie, blokkeert de bouw niet): kan het kiezen van de categorie Politiek als interesse een bijzonder persoonsgegeven zijn (politieke voorkeur, AVG art. 9)? Nu mag iedereen hem kiezen, zonder aparte toestemming; hij wordt alleen gebruikt voor de eigen feed (6.2). Opties: (a) zo laten (interesse is geen mening), (b) Politiek niet als interesse aanbieden, (c) aparte uitdrukkelijke toestemming. Zie verwerkingsregister rij 8.
- [ ] **Geschorst/verbannen zonder afgeronde onboarding** (taak 2.11, blokkeert niets nu; relevant bij de bezwaar- en exportroutes in fase 11): de onboarding-guard geldt nu ook voor routes die geschorste/verbannen gebruikers mogen gebruiken. (a, aanbevolen) zo laten: elke route voor bezwaar, export of verwijderen krijgt expliciet `@SkipOnboarding()`; (b) de guard slaat zulke routes automatisch over; (c) geschorste/verbannen accounts slaan de onboarding-check overal over.
- [ ] **Limieten op inloggen en registreren** (taak 2.10, blokkeert het afvinken, niet de bouw; gebouwd met dit voorstel): bovenop de algemene 120 per minuut, per client (IP-hash; ook ingelogd, want op de auth-routes zet de api geen gebruiker) en per e-mailadres (hash). Voorstel: inloggen met wachtwoord **10 per 15 min per client en 10 per 15 min per account** (daarna 15 min geblokkeerd); registreren **5 per uur**; magic link aanvragen **5 per 15 min**; magic link openen **20 per 15 min**; wachtwoord-reset aanvragen en bevestigingsmail opnieuw **5 per uur**; nieuw wachtwoord instellen **10 per 15 min**; wachtwoord wijzigen en wachtwoord controleren (`/verify-password`) **5 per 15 min**; inloggen met Google/Apple **20 per 15 min**. Alle mails naar één adres (magic link, reset, bevestiging, registratie) samen **max. 5 per uur** (tegen mailbommen en het Resend-quotum). Ligt Redis plat, dan weigeren **alle** deze routes (503), ook reset en bevestigingsmail (het besluit van 24-11 noemde alleen inloggen, registreren en magic link). De limiet per adres telt pas ná de Turnstile-check (security-review 2.10), en voor mails per **inbox** (`a+1@x` en `a+2@x`, en bij Gmail punten, tellen als één). **Let op (code-review 2.10):** wachtwoord-reset en bevestigingsmail hebben geen Turnstile, dus vanaf één IP kan iemand met 6 verzoeken per uur de gedeelde mailteller van een ander vol maken; dan werkt ook diens **magic link** een uur niet. Keuze: (1, aanbevolen door de reviewer) een **aparte teller per adres voor de magic link** (5 per uur), los van reset en bevestiging (samen 5 per uur), zodat het inloggen niet te blokkeren is; (2) één gedeelde teller laten en de lockout accepteren; (3) Turnstile ook op reset en bevestigingsmail (open vraag "Turnstile ook op andere mail- en account-routes?"). Opties voor de waarden: (a, aanbevolen) dit voorstel, vaste waarden in de code; (b) dezelfde waarden, maar als `AppSetting` instelbaar in het admin-paneel (met grenzen); (c) andere waarden (graag noemen). **Tweede vraag, lockout per account** (security-review 2.10, blokkeert het mergen van 2.2, niet 2.10): de limiet per account op inloggen met wachtwoord telt elke poging vóór de wachtwoordcheck, dus vanaf één IP kan iemand met 10 foute pogingen per kwartier andermans wachtwoord-login eindeloos blokkeren (magic link en Google/Apple blijven werken). (A) zo laten; (B, aanbevolen door de reviewer) tellen per combinatie account + IP-hash met de lage limiet, plus een veel hogere limiet per account (bv. 50 per 15 min) tegen aanvallen vanaf veel IP's: blokkeren kost dan veel IP's; (C) na de limiet per account geen blokkade maar verplicht Turnstile (of een magic link) voor dat account: geen lockout, wel Turnstile ook op inloggen en meer werk.
- [ ] **`/verify-password` van Better Auth** (code-review 2.10, blokkeert niets nu; vóór 2.2 live gaat): dit endpoint is via HTTP bereikbaar en controleert het wachtwoord van wie een sessie heeft (een gestolen cookie kan zo wachtwoorden raden). De app gebruikt het niet. Nu begrensd op 5 per 15 min (voorstel). (A, aanbevolen) uitzetten in `DISABLED_AUTH_PATHS`, later weer aan met een eigen limiet als een functie het nodig heeft; (B) aan laten met de limiet.
- [ ] **Fase 3 vóór de rest van fase 2?** (08-12, blokkeert al het verdere bouwen): alle overige taken van fase 2 wachten op antwoorden hierboven (2.2–2.6, 2.10, 2.12, 2.13; 2.14 op fase 4/5). (A, aanbevolen) intussen beginnen aan fase 3 met de taken die niet aan fase 2 hangen (3.0b, 3.1, 3.2, eventueel 3.3), op `phase/3-web-shell` vanaf `phase/2-auth`; fase 2 wordt later afgemaakt; (B) wachten tot de fase-2-vragen beantwoord zijn.
- [ ] **Externe accounts** (eigenaar, nodig vanaf de genoemde fase, tot die tijd placeholders): Google Cloud OAuth (fase 2), Apple Developer Program, ±€99 per jaar en nodig voor Sign in with Apple (fase 2), Resend (fase 2/12), Cloudflare Turnstile (fase 2), Cloudflare R2 voor bestanden (fase 2, productie), Vercel (nu, Hobby; Pro vóór lancering; verwerkersovereenkomst voor Web Analytics), uptime-monitoring (fase 11), opslag voor back-ups (fase 11), Sentry (fase 11), Mollie of een andere betaaldienst (fase 13), Anthropic API voor de AI-check op nieuwe vragen (fase 9) en de AI-nieuwssuggesties (na lancering), en eventueel een moderatie-API (bijv. OpenAI) als tweede keuze voor de AI-check (fase 9). Elke dienst die vragen te zien krijgt, heeft een verwerkersovereenkomst nodig.

---

## Productoverzicht (wat de MVP moet kunnen)

**Vraagtypes**
1. **Poll (één keuze)**: "Wat is het lekkerste avondeten?"
2. **Poll (meerdere keuzes)**: "Welke 3 snacks zijn het best?" (max N)
3. **Dit of dat**: snel duel A vs B, swipebaar. Leuk, en levert veel stemmen op.
4. **Voorspelling ja/nee**: "Wint Ajax de Eredivisie?" Ja/Nee + zekerheid (60/75/90%), of precies via een slider (1–99%).
5. **Voorspelling meerkeuze**: "Wie wint het WK?" Optie kiezen + zekerheid (volledige kansverdeling: backlog).

**Bereik (scope)** van een vraag: `GLOBAL` (hele wereld), `COUNTRY` (één land), `REGION` (provincie/staat) of `GROUP` (alleen leden van een privégroep, fase 7b).

**Resultaten**: pas zichtbaar na je stem of na "overslaan". Totaal plus uitsplitsing per land (wereldkaart), regio, leeftijdsgroep en "jouw vrienden", altijd met de drempel van 10 stemmers (uitzondering: binnen privégroepen).

**Sociaal**: profielen, volgen, overeenkomst-% met anderen, reacties, emoji-reacties, deelkaarten met de uitslag als plaatje, meldingen.

**Gamification**: XP voor meedoen, voorspelpunten voor nauwkeurigheid (los van XP), levels, streaks, badges, vraag van de dag, ranglijsten (per land, vrienden, wereld, categorie).

---

## Fase 0 — Fundament (monorepo & tooling)

- [x] 0.1 `.gitignore` aanvullen, `.gitattributes` (`* text=auto eol=lf`, tegen CRLF-gedoe op Windows), `.editorconfig`, `.nvmrc` (Node 24 LTS; sinds 19-11-2026 Node 26) en `packageManager`-veld (pnpm) toevoegen
- [x] 0.2 pnpm workspace (`pnpm-workspace.yaml`) + Turborepo (`turbo.json`) met de taken `dev`, `build`, `lint`, `typecheck`, `test`
- [x] 0.3 `packages/config`: gedeelde `tsconfig.base.json` (strict), ESLint flat config en Prettier config
- [x] 0.4 `apps/web` aanmaken met `npx sv create` (SvelteKit, TypeScript, Tailwind v4, ESLint, Prettier, Vitest, Playwright)
- [x] 0.5 `apps/api` aanmaken met de Nest CLI (strict TS, ESM, Vitest), aangesloten op de gedeelde config
- [x] 0.6 `packages/shared` aanmaken (zod, build via tsup: ESM met types) en vanuit web en api importeren als smoke test
- [x] 0.7 `docker-compose.yml`: postgres, postgres-test, redis, mailpit en seaweedfs (S3, in plaats van MinIO), met healthchecks en named volumes
  - *Notitie (19-11):* Postgres 18 (heeft `uuidv7()` ingebouwd), op hostpoort **5440** (test: **5441**) zodat het naast andere lokale projecten op 5432 kan draaien. S3 op `localhost:8333`. Alle poorten alleen op 127.0.0.1; aan te passen via de root-`.env`.
- [x] 0.8 `.env.example` in de root en per app. Env-validatie met zod in api en web
  - *Notitie (19-11):* de api valideert met `parseEnv` uit `@guesshive/shared` (fouten noemen de variabele, nooit de waarde). De web-app gebruikt de ingebouwde env-validatie van SvelteKit 3 (`src/env.ts` met `defineEnvVars` en zod-schema's, uitlezen via `$app/env/private`). Let op: SvelteKit 3 heeft `$lib` vervangen door `#lib` (met extensie, bijv. `#lib/foo.js`) en `$env/*` door `$app/env/*`.
- [x] 0.9 husky + lint-staged (prettier + eslint op staged files). **Let op:** husky verandert `core.hooksPath`, waardoor de huidige lokale `.git/hooks/post-commit` (Drive-kopie van PLAN.md) stopt. Zet die daarom over naar een husky `post-commit` die `node scripts/sync-drive.mjs` draait: kopieert PLAN.md naar de map uit de env-variabele `GUESSHIVE_DRIVE_DIR`, en doet niets als die niet bestaat. Controleer daarna dat de Drive-kopie na een commit bijgewerkt is
  - *Notitie (19-11):* de Drive-map staat lokaal in de gitignored root-`.env` (`GUESSHIVE_DRIVE_DIR`, zie `.env.example`); de oude `.git/hooks/post-commit` draait niet meer. Getest: na een commit is de Drive-kopie gelijk aan PLAN.md.
- [x] 0.10 GitHub Actions CI: install (met cache) → lint → typecheck → test → build, op elke push/PR
- [x] 0.10b Security in CI vanaf dag 1: secret-scanning (gitleaks), CodeQL (JS/TS), `pnpm audit --prod` (faalt bij high/critical), Renovate (`renovate.json`)
  - *Notitie (19-11):* workflow `security.yml` draait ook wekelijks (maandag). Renovate-PR's richten zich op `main`; de agent merget die nooit zelf, dat doet de eigenaar.
  - *Notitie (19-11, phase gate):* gitleaks scant nu de **volledige geschiedenis** met de CLI (de action scande door onze `--no-ff`-merges 0 commits) en faalt als hij niets scant. Audit is nu volledig en blokkerend (zie "Dependency-audit"). Alle actions zijn op commit-SHA vastgezet.
- [x] 0.10c Subagents in `.claude/agents/` controleren tegen de echte scripts en paden. De review gate (AGENTS.md §6) geldt vanaf fase 1
- [x] 0.11 `README.md`: korte projectbeschrijving + "lokaal draaien in 5 stappen"
- [x] 0.12 ADR `docs/decisions/0001-stack.md`: waarom SvelteKit + NestJS + Prisma (samenvatting van de keuzes hierboven)
- [x] 0.13 `AGENTS.md` §4 (commands) controleren en bijwerken naar de echte scripts

**Acceptatie:** `pnpm install && docker compose up -d && pnpm dev` start web (localhost:5173) en api (localhost:3000). `pnpm lint typecheck test build` is groen, lokaal en in CI.

**Phase review (19-11-2026):** security-reviewer 1 🔴 (gitleaks scande 0 commits) en 3 🟡, code-reviewer 0 🔴 en 7 🟡; alles opgelost in `task/0-gate-fixes`, niets uitgesteld. Twee eigenaarsbeslissingen genomen (volledige audit, tsup houden) en een ruleset op `main` ingesteld. Acceptatie lokaal gecontroleerd: `pnpm dev` gaf web 200 op :5173 en api op :3000.

---

## Fase 1 — Database & API-skelet

- [x] 1.1 Prisma in `apps/api` opzetten, met een `PrismaService` als Nest-module en graceful shutdown
  - *Notitie (19-11):* Prisma 7.10.1 met pg-adapter. Review gate: code- en security-reviewer PASS; db-reviewer vond 1 🔴 (`db:generate` hing via `prisma.config.ts` af van de shared-build) en 1 🟡 (geen connect-timeout op de pg-pool), code-reviewer 1 🟡 (pool sloot vóór lopende requests klaar waren). Alle drie opgelost: `prisma.config.ts` is zelfstandig, pool met 5 s connect-timeout en max 10, `$disconnect` in `onApplicationShutdown`. Re-review PASS. Open 🔵-nits voor later: `db:deploy`-script (1.3/1.10), env één keer parsen via een Nest-provider, test op `enableShutdownHooks`, Sentry-scrubber voor pg-fouten (fase 11), schema-engine-binary cachen in CI. Twee eigenaarsvragen in "Open vragen" (UUIDv7-generatie, TLS in productie).
- [x] 1.2 ID-strategie vastleggen in een ADR: UUIDv7 (gekozen door de eigenaar, 18-11-2026), met een korte publieke id voor URL's (ADR 0004: `uuidv7()` in Postgres 18+, korte id van 6 tekens, eigenaar 20-11-2026)
- [x] 1.3 Kernschema modelleren (zie *Datamodel* onderaan) en de eerste migratie maken, inclusief de verdienmodel-velden en -tabellen (voorheen 13.1: `User.plan`, `premiumUntil`, `Subscription`, `Partner`, `EmbedKey`, `Sponsor`, `Question.sponsorId`), alles standaard uit
  - *Notitie (20-11):* volledig schema + eerste migratie (`20261119220000_init`, met handgeschreven CHECK's en full-text-indexen). Eigenaarsbesluiten verwerkt: anonimiseren bij definitieve verwijdering (vragen, reacties, meldingen, voorspellingen, uploads; CHECK's dwingen af dat reactietekst en avatars eerst weg zijn, `Group.ownerId` blokkeert tot overdracht), hoofdletterongevoelige gebruikersnamen (`username` = `lower(displayUsername)`, alleen `A–Z a–z 0–9 _ .`). Getest op een lege Postgres 18-db: migratie schoon, beide drift-checks zonder verschil, SQL-rooktest van alle nieuwe regels. Review gate: db-reviewer PASS (2 rondes, alle 🟡 opgelost); open punten geparkeerd (gebruikersnaam-regels, betaalgegevens, inzet in groepspot).
- [x] 1.4 Seed-script: alle landen (ISO), met `localEnabled` aan voor NL en BE en regio's voor NL en BE; de 10 categorieën uit "Lancering & landen" (NL+EN, Politiek met `sensitive = true`); 1 admin-gebruiker; ~20 voorbeeldvragen van alle types (development-data, niet de startcontent)
  - *Notitie (20-11):* `pnpm --filter api db:seed` (ook via `prisma db seed`). 249 landen (namen via `Intl.DisplayNames`, geen extra dependency; codes in `packages/shared`), NL en BE lokaal aan, 23 regio's (12 NL-provincies; BE: 10 provincies + Brussel, zie open vraag), 10 categorieën (Politiek `sensitive`), 1 admin zonder wachtwoord (`admin@guesshive.test`), 20 voorbeeldvragen over alle types, bereiken en de belangrijkste statussen (vaste korte id's, dus opnieuw draaien slaat ze over). `slugify` in `packages/shared`. De seed weigert alles behalve een db op localhost, een expliciete niet-productie `NODE_ENV` en een admin-mail op een gereserveerd domein. Getest op een lege Postgres 18-db (twee keer: tweede run maakt niets) en de dev-db is gemigreerd en geseed. Review gate: tests (seed-data + guard), code-reviewer PASS, security-reviewer PASS (2 rondes; de laatste 🟡, `?host=` in de URL, opgelost precies zoals voorgesteld, met test). Geparkeerd: Belgische regio's, categorie-slugs, seed op staging, `effect`-audit.
  - *Gebruikersnaam (20-11):* `USERNAME_PATTERN` = `^[A-Za-z0-9][A-Za-z0-9_.]*$` en de CHECK in de init-migratie gelijkgetrokken (aparte taakbranch, code- en db-review PASS).
- [x] 1.5 Globale Nest-setup: config-module (zod), validatie met de ingebouwde `StandardSchemaValidationPipe` van Nest 12 (fouten met `issues: [{ location, path, code }]`), exception filter met `{ code, message }`, request-logging (pino) zonder PII
  - *Notitie (19-11):* gebouwd en gemerged in `phase/1-database`, behalve de `ZodValidationPipe` (wacht op de eigenaarsvraag over nestjs-zod vs. Nest 12). `ConfigModule` levert de geparste env als `API_ENV`; `AllExceptionsFilter` geeft altijd `{ code, message }` met codes uit `@guesshive/shared` (`API_ERROR_CODES`, `apiErrorBodySchema`); domeinfouten via `ApiException`. Logging met nestjs-pino: alleen request-id, methode, route-sjabloon, status en duur; `X-Request-Id` in elke response; 5xx-logs zonder foutmelding. Review gate: code- en security-reviewer PASS; 4 🟡 opgelost (5xx-log zonder melding, headers-al-verstuurd, statussen buiten 400–599, niet-HTTP-contexten). 🔵 voor later: `NODE_ENV` verplicht maken of `LOG_PRETTY` in de deploytaak (opgelost 24-11: onbekend `NODE_ENV` = `production`); extra redact-paden bij `logger.error({ err })`.
  - *Notitie (20-11):* validatiepipe af: `ApiValidationPipe` (subklasse van Nest 12's `StandardSchemaValidationPipe`) geeft `issues: [{ location, path, code }]` (eigenaar 20-11, ADR 0003), nooit de ingevulde waarde; een test laat de build falen als een route-argument geen schema heeft. Review gate: code- en security-reviewer PASS, `location`-wijziging opnieuw gereviewd (PASS, 5 🔵 verwerkt).
- [x] 1.6 `@nestjs/swagger` met de zod-schema's (Nest 12 Standard Schema, zonder `nestjs-zod`; ADR 0003): OpenAPI op `/docs` (alleen in dev)
  - *Notitie (20-11):* `@nestjs/swagger` 12.1 leest de zod-schema's uit `@Body/@Query/@Param({ schema })` zelf (OpenAPI 3.0), zonder extra bibliotheek; de foutbody staat als globale 400/500-respons (via `z.toJSONSchema`, omdat globale responses geen Standard Schema aankunnen). `/docs` en `/docs-json` alleen als `NODE_ENV` echt `development` is (een lege waarde houdt ze dicht). Review gate: code-reviewer PASS, security-reviewer PASS (2 rondes). Geparkeerd: standaardwaarde van `NODE_ENV` (opgelost 24-11: onbekend = `production`).
- [x] 1.7 `health`-module: `/health` controleert db en redis
  - *Notitie (20-11):* `GET /health` geeft 200 of 503 met alleen up/down voor database en Redis (2 s per check, gelijktijdige verzoeken delen één check die 2 s hergebruikt wordt, `Cache-Control: no-store`). `ioredis` als globale, lui verbindende `RedisService` (de api start ook als Redis plat ligt); `REDIS_URL` (standaard `redis://127.0.0.1:6379`, verplicht in productie). Live getest: Redis stoppen geeft 503, herstart herstelt. Review gate: code-reviewer PASS, security-reviewer PASS; beide 🟡 (gedeelde check, test met echte Redis-instellingen) opgelost. Geparkeerd: Redis-TLS.
- [x] 1.8 Redis-module + BullMQ-basis (queue-registratie, eerste dummy-job)
  - *Notitie (24-11):* `bullmq` 6.7 + `@nestjs/bullmq` 12 (officiële Nest-koppeling). `QueueModule`: verbinding uit `REDIS_URL` (TLS met `rediss://` blijft werken), sleutelprefix `gh:bull`, bewaren volgens de eigenaar (geslaagd 24 u / max. 1.000, mislukt 7 dagen). Wachtrij `system` met een `ping`-job zonder bijwerkingen. Workers draaien in het api-proces; `WORKERS_ENABLED=false` (strikt `true`/`false`, standaard aan) sluit ze bij het opstarten, jobs toevoegen blijft werken. Processors erven van `SwitchableWorkerHost` met `@Processor(naam, { autorun: false })` (gecontroleerd bij het opstarten); wachtrijen registreren via `registerQueue()` zodat elke queue en worker vanaf de constructor een `error`-listener heeft (alleen de foutcode, max. 1× per minuut, nooit host of wachtwoord). Regel: in jobdata en jobfouten alleen id's, nooit e-mail, IP of andere persoonsgegevens. Integratietests op Redis db 15 met een nieuwe guard op `TEST_REDIS_URL` (loopback, db ≠ 0); e2e-tests draaien zonder workers. Review gate: code-reviewer PASS (1 🟡: listeners te laat gekoppeld, opgelost met eigen Queue/Worker-klassen; 🔵's verwerkt), security-reviewer PASS (🔵's verwerkt; `pnpm audit --prod` 0), re-review PASS (ESLint-regel tegen `BullModule.registerQueue` toegevoegd; 🔵 open: `backendFactory` wordt niet doorgegeven door de eigen Queue/Worker-klassen, pas nodig als iemand het instelt). **Voor later:** bij het splitsen van workers (hosting) een check op de leeftijd van wachtende jobs, omdat die zonder worker geen bewaartermijn hebben; `queue.add()` wacht als Redis plat ligt (geen timeout), meenemen bij de eerste echte producer.
- [x] 1.9 Rate-limiting (`@nestjs/throttler` met Redis-storage), standaardlimiet + per-route overrides
  - *Notitie (24-11):* `@nestjs/throttler` 6.8 met een eigen Redis-opslag (Lua-script, vast venster + blokkade, één round trip) op de gedeelde ioredis-verbinding. Twee throttlers: `global` = **120 verzoeken per minuut per client over de hele api** (één teller, zo gelezen uit "per gebruiker") en `route` = alleen op routes met `@RateLimit({ limit, ttlMs, blockMs?, failClosed? })`, per route geteld. Teller: `user:<id>` zodra auth `req.user` zet, anders een HMAC-SHA256 van het IP (IPv6 per /64) met de nieuwe `IP_HASH_SECRET` (min. 32 tekens, verplicht in productie, de publieke dev-waarde wordt daar geweigerd); nooit het ruwe IP. Redis plat of trager dan 300 ms: verzoek gaat door en er wordt gelogd (max. 1× per minuut), behalve op `failClosed`-routes: 503 `SERVICE_UNAVAILABLE`. 429 geeft `RATE_LIMITED` met `Retry-After`. e2e-tests draaien nu op Redis db 15 met schone tellers per bestand. Verwerkingsregister: regel 3. Review gate: code-reviewer PASS (5 🟡: time-out, e2e op dev-Redis, verwerkingsregister, proxy-IP en guard-volgorde → opgelost of als notitie bij 2.10/3.4 plus open vraag), security-reviewer PASS (2 🟡: time-out, proxy-IP → idem; `pnpm audit --prod` 0), re-reviews PASS, nits verwerkt. Niet gedaan (alleen performance): EVALSHA in plaats van `eval`.
- [x] 1.10 Testopzet: Vitest-integratietests tegen de `postgres-test`-container (reset per testbestand)
  - *Notitie (24-11):* `pnpm test:integration` (api, via turbo; ook in CI met Postgres- en Redis-services). Eén keer `prisma migrate deploy`, daarna per testbestand alle tabellen leeg (één `TRUNCATE`, migratiegeschiedenis blijft), bestanden na elkaar. Een guard weigert alles behalve een lokale db waarvan de naam op `_test` eindigt, zonder verbinding-wijzigende query-parameters; de api onder test gebruikt Redis db 15. Eerste tests: seed uitlezen (landen, categorieën, admin, vragen, idempotent), reset, en `/health` 200 tegen echte db en Redis. Review gate: code-reviewer PASS (3 🟡 opgelost: `db:generate` vóór de suite, env-passthrough in turbo, docs), security-reviewer PASS (🔵's verwerkt), re-review PASS. 🔵 voor 1.8/1.9: een guard op `TEST_REDIS_URL` (loopback, niet db 0) vóór de eerste test die Redis-data wist.
- [x] 1.11 Feature-flag-systeem (per omgeving en per gebruiker, tabel `FeatureFlag`), nodig voor 7b.6 en fase 13 (voorheen 13.2)
  - *Notitie (24-11):* register `FEATURE_FLAGS` in `packages/shared` (nu `groups.stakeNote` voor 7b.6 en `billing.premium` voor fase 13, overal standaard uit, per `NODE_ENV` instelbaar). "Per omgeving" = elke omgeving heeft een eigen db, een `FeatureFlag`-rij overschrijft daar de standaard; "per gebruiker" = `rules.userIds` (max. 1.000), die de functie al krijgen terwijl de vlag uit staat. `FeatureFlagsService` (globaal): één gecachte query (30 s; op de eigen instantie direct), bij een db-storing de laatst bekende waarden (max. 5 min, daarna uit), nooit "aan" als terugval; ongeldige regels = uit. Wijzigen via `update()` met zod-validatie, advisory lock en een `AuditLog`-regel met alleen de wijziging (aan/uit, gebruikers erbij/eraf). Nog geen endpoint (admin-routes na fase 2). Review gate: code-reviewer PASS (2 🟡: race tussen wijzigen en lezen, geen backoff bij storing), security-reviewer PASS (1 🟡: audit alleen de wijziging); alles opgelost, re-review PASS, nits verwerkt. **Voor 11.2:** bij definitief verwijderen het gebruikers-id uit alle `FeatureFlag.rules.userIds` halen. Nieuwe open vraag: bewaartermijn audit log.
- [x] 1.12 Instellingenregister (`AppSetting`) in `packages/shared`: per instelling een key, type, standaardwaarde, **harde min/max**, categorie en uitleg NL+EN, gevalideerd met zod. De api cachet waarden in Redis en ververst na een wijziging; elke wijziging gaat in de `AuditLog` (oud → nieuw). Wettelijke en privacyregels (16+, 18+, k = 10, bewaartermijnen) zijn constanten in de code, nooit een instelling. Latere taken registreren hun eigen instellingen hier
  - *Notitie (24-11):* register `APP_SETTINGS` in `packages/shared` (`defineSetting.integer/boolean`, zod-schema met harde grenzen, categorie, uitleg NL+EN); eerste instelling `auth.passwordMinLength` (12, 8–64). `SettingsService` (globaal): waarden uit `AppSetting`, altijd opnieuw gevalideerd (ook uit de cache), anders de standaard; Redis-cache per instelling (60 s, bij een wijziging direct gewist, met een wijzigingsteller en een atomaire Lua-check zodat een oude lezing niet terug in de cache komt); Redis plat → direct uit de db; db plat → fout (nooit gokken). `update`/`reset` met advisory lock en `AuditLog` oud → nieuw (`app_setting.update` / `app_setting.reset`). Nog geen endpoint (4.15b: `actorId` uit de sessie, `@Roles('ADMIN')`, body via het schema, tekst per actieve taal). Review gate: code-reviewer PASS (2 🟡: waarschuwing bij elke lezing, `SettingValue`-type; daarna 1 🟡: wissen overgeslagen in het Redis-wachtvenster), security-reviewer PASS (alleen 🔵); alles opgelost, re-reviews PASS.
- [x] 1.13 Vercel voor de web-app (eigenaar, 20-11-2026): `adapter-vercel` met regio `fra1` (ADR 0005 met de afweging en de Hobby → Pro-regel), Vercel Web Analytics in de web-app (`@vercel/analytics`, niet op privépagina's zoals Dark Corner, groepen, instellingen en admin, en nooit vraagtekst of id's van privé-inhoud in events), preview-deploy per branch, `main` pas bij lancering naar productie. AGENTS.md (stack-tabel) en `docs/privacy/processing-register.md` bijwerken. **Het project koppelen aan het Vercel-account gebeurt interactief met de eigenaar**, nooit in een autonome run; de code-kant kan wel autonoom
  - *Notitie (eigenaar 24-11):* analytics meet pas na toestemming. De opt-in-melding (tekst, plek, onthouden van de keuze) wordt ontworpen en gebouwd bij het eerste UI-werk in fase 3, met mockup en ux-review; tot dan blijft analytics uit.
  - *Notitie (24-11, code-kant):* `adapter-vercel` 7 (`nodejs26.x`, `fra1`; Kit 3-config in `vite.config.ts`), ADR 0005, `docs/privacy/processing-register.md` gestart. Vercel Web Analytics via de kern-API (de SvelteKit-helper gebruikt nog `$app/stores`, weg in Kit 3), fail-closed: **standaard uit** (`PUBLIC_ANALYTICS_ENABLED`, alleen in Vercel-productie na de juridische check), alleen routes op de allow-list `PUBLIC_ROUTES` (nu `/` en `/[locale]`; latere taken voegen hun pagina's bewust toe), opt-out per pagina via `analytics: false` in de load-data (voor Dark Corner- en groepsvragen op de gewone vraag-URL), `beforeSend` laat alleen eigen page views door zonder query/fragment, referrer `strict-origin`. Review gate: code-reviewer PASS (3 🟡), security-reviewer eerst CHANGES REQUIRED (4 🟡: denylist, profielnamen, referrer, register), ux-reviewer PASS; alles opgelost, re-reviews security en ux PASS. **Nog te doen met de eigenaar:** het project koppelen (Root Directory `apps/web`, build `turbo run build`, previews met Deployment Protection, keuze productie-branch: zie Open vragen) en bij de eerste deploy de referrer en eerste page view in het netwerkverkeer controleren.

**Acceptatie:** migraties draaien schoon op een lege db, de seed vult data, `/health` geeft 200, `/docs` toont de API en een integratietest leest seed-data uit.

**Phase review (24-11-2026):** security-reviewer PASS (0 blockers, 0 🟡, 7 🔵; `pnpm audit` en `pnpm audit --prod`: 0 kwetsbaarheden), code-reviewer PASS (0 blockers, 3 🟡 opgelost: analytics-toestemming afgedwongen in code (`setAnalyticsConsent`, tot de banner in fase 3 blijft alles uit) plus register-regel 2 en ADR 0005, register-regels 4 (AuditLog) en 5 (FeatureFlag-gebruikers), "Laatste stand" bijgewerkt; 10 🔵). Alle acceptatiecriteria zijn gedekt door tests (lint, typecheck, unit, e2e en integratie groen). Verwerkt: `X-Powered-By` uit, `db:deploy`-script, waarschuwing bij een flag-storing max. 1× per minuut, infrastructuurmodules in AGENTS.md §3. **Doorgeschoven 🔵's** (staan bij de taken of hier): guard-volgorde t.o.v. de AuthGuard en Better Auth-routes via Nest (2.1/2.8/2.10), echt client-IP achter de proxy (3.4, open vraag), TLS/wachtwoord voor Redis en Postgres in productie (hosting-ADR), snapshot-velden van geanonimiseerde stemmen in de DPIA (11.2/11.14, juridische check), één `withTimeout`-helper (health + rate-limit), één loopback/URL-guard voor seed en tests (allowlist), één strikt boolean-env-schema in `packages/shared` (api en web verschillen nu), CI-stap tegen drift tussen `schema.prisma` en migraties (`prisma migrate diff --exit-code`), test voor `enableShutdownHooks`, een `createTestApp()`-helper voor de e2e-tests, en de short-id-generator plus zod-schema uit ADR 0004 (fase 4).

---

## Fase 2 — Accounts & login

- [x] 2.1 Better Auth integreren in NestJS. **Eerst de huidige docs en de NestJS-integratie controleren.** Werkt dat niet goed: stoppen en de eigenaar een alternatief voorleggen (bijv. Passport) met voor- en nadelen; na akkoord een ADR (AGENTS.md §2)
  - *Notitie (24-11, onderzoek):* Better Auth 1.7 werkt met NestJS 12 (ESM), Prisma 7 en onze eigen client; ids kan Postgres zelf maken (`generateId: false`), `name`/`image` worden gekoppeld aan `displayUsername`/`avatarUrl`. De community-koppeling `@thallesp/nestjs-better-auth` hangt Better Auth als losse Express-middleware op, dus buiten onze guards (geen rate limits, geen Turnstile op de auth-routes); daarom een **eigen dunne koppeling** (Nest-controller op `/api/auth/*` die naar Better Auth doorgeeft, plus middleware die de sessie vóór alle guards op `req.user` zet), zonder extra pakket; ADR bij het bouwen. Wacht op drie eigenaarsvragen (zie Open vragen: gebruikersrij vóór de onboarding, profielfoto, sessies in Redis of Postgres).
  - *Notitie (27-11, gebouwd):* Better Auth 1.7.28 via een eigen dunne koppeling (ADR 0006): `AuthController` op `/api/auth/*` (Nest-guards en rate limits gelden), `SessionMiddleware` zet `req.user` vóór alle guards, Prisma-modellen `Session`/`Account`/`Verification` (migratie `auth_tables`, CHECK dat `Session.ipAddress` leeg blijft). Nieuw account krijgt het tijdelijke profiel (`bij_…`, NL, taal uit `Accept-Language`, `Europe/Amsterdam`); naam en foto van een provider worden nooit opgeslagen of later overschreven; `/update-user` en de sessie-, koppel- en tokenroutes staan uit; verificatiewaarden gehasht; origin- en CSRF-check expliciet aan; Nest-bodyparser (100 kb) ook op de auth-routes, andere bodies 415. Env: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (verplicht in productie). Nog geen inlogmethode aan (2.2–2.5). Review gate: tests (unit + 39 integratietests), db-reviewer PASS (2 rondes; 🔴 lege-string-IP opgelost met een hook), code-reviewer PASS (2 rondes; 2 🔴 opgelost: verplichte velden blokkeerden registratie, update-hook deed niets), security-reviewer PASS (3 rondes; 🟡 origin-check, bodylimiet, afgeschermde config opgelost). Geparkeerd: OAuth-tokens (open vraag, blokkeert 2.4/2.5), landen-referentiedata (open vraag).
- [~] 2.2 E-mail + wachtwoord: registreren, inloggen, e-mailverificatie, wachtwoord vergeten/resetten. Minimale wachtwoordlengte uit `AppSetting` (`auth.passwordMinLength`, standaard 12, grenzen 8–64), afgedwongen in de api
  - *Notitie (security-review 2.1):* zet `emailAndPassword.requireEmailVerification: true` en koppel alleen automatisch aan een bestaand account als diens e-mail bevestigd is (tegen overname vóór registratie, zie ook 2.6). Leid de `logger` van Better Auth door de pino-logger (niveau `warn`, codes in plaats van ruwe waarden), zodat callback-URL's en providerfouten niet ongefilterd in de logs belanden.
  - *Notitie (27-11, gebouwd op `task/2.2-email-password`, gepusht):* e-mail + wachtwoord aan via Better Auth; minimale lengte uit `auth.passwordMinLength` in een `hooks.before` (Better Auth zelf: 8–128); wachtwoord wijzigen meldt altijd alle andere apparaten af, resetten ook; e-mails (bevestigen, wachtwoord resetten) via `MailService` (Mailpit lokaal, Resend in productie, over HTTP, geen nieuwe dependency), op de achtergrond verstuurd, in de taal van de gebruiker; Better Auth-logs via pino op `warn`; koppelen met Google/Apple alleen aan een bevestigd adres. Review: ux-reviewer PASS (🟡's verwerkt), security-reviewer PASS (change-password-🟡 opgelost; twee 🟡's hangen aan de open vraag "E-mail bevestigen vóór inloggen?"), code-reviewer: 🔴 logger en 🟡's opgelost, wacht op de eigenaar voor de twee beslissingen ("E-mail bevestigen vóór inloggen?" en "E-mailteksten in de api"). Nog te doen na de antwoorden: eventueel `requireEmailVerification` omzetten, teksten bijwerken, her-review, afvinken.
- [~] 2.3 Magic link via e-mail (Mailpit lokaal, Resend in prod)
  - *Notitie (28-11, gebouwd op `task/2.3-magic-link`, afgetakt van `task/2.2-email-password`, gepusht):* Better Auth-plugin `magicLink` (`apps/api/src/auth/magic-link.ts`): link 15 minuten geldig, één keer bruikbaar, token gehasht opgeslagen; mail op de achtergrond in de taal van het profiel (onbekend adres: `Accept-Language`); zelfde antwoord voor bekende en onbekende adressen. Onbekend adres krijgt bij het openen van de link een bevestigd account met het tijdelijke profiel. Een eigen before-hook weigert `name`/`metadata` (400 `MAGIC_LINK_FIELD_NOT_ALLOWED`) en eist een `callbackURL` bij verify (400 `CALLBACK_URL_REQUIRED`, anders gaf Better Auth het sessietoken in JSON terug). Bug gevonden en opgelost: met `generateId: false` gaf het promoveren van een onbevestigd wachtwoord-account een 500 (lock-rij met niet-uuid-id); nu `generateId: 'uuid'`, dat met de Postgres-adapter alle ids aan `uuidv7()` laat (getest), behalve Better Auths eigen lock-rijen (UUIDv5; ADR 0004 en 0006 bijgewerkt). Mailtekst toegevoegd aan `templates.ts` (concept, valt onder de open vraag "Teksten van de e-mails", ook de 15 minuten). Review gate: tests (unit + 38 integratietests), ux-reviewer PASS (2 rondes, nits verwerkt), security-reviewer PASS, code-reviewer PASS (2 rondes), db-reviewer PASS (🟡's verwerkt: v7-test, notitie bij 2.7). Wacht op: merge van 2.2 en de open vragen "Volgorde 2.2 en 2.3 (git)", "Magic link: direct inloggen of via een bevestigingspagina?" en "Wachtwoord gewist na magic link?". Voor fase 3 (ux-review): de foutcodes `MAGIC_LINK_FIELD_NOT_ALLOWED` en `CALLBACK_URL_REQUIRED` krijgen geen eigen tekst, alleen de algemene foutmelding. Voor 2.8: ook magic link mag geen sessie geven aan `SUSPENDED`/`BANNED` (test toevoegen). Voor 2.9/2.10: Turnstile en limieten (per IP-hash en per e-mailhash) op `/sign-in/magic-link`, limiet per IP op `/magic-link/verify`.
- [ ] 2.4 Google OAuth
- [ ] 2.5 Apple Sign In
- [ ] 2.6 Accounts koppelen: zelfde geverifieerd e-mailadres = zelfde gebruiker
- [x] 2.7 Sessies: httpOnly cookie, `SameSite=Lax`, rotatie, uitloggen (ook "overal uitloggen"), plus een opruimjob (BullMQ) die verlopen `Session`- en `Verification`-rijen verwijdert (bewaartermijn in het verwerkingsregister; db-review 2.1)
  - *Notitie (28-11, gebouwd op `task/2.7-sessions`, van `phase/2-auth`, gepusht):* sessie 30 dagen met schuivende vervaldatum (alleen `get-session` ververst, hooguit 1× per dag; concept, open vraag "Hoe lang blijf je ingelogd?"), `freshAge` 1 dag vastgezet, cookies vast `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` + `__Secure-` in productie én op elke https-origin; nieuw willekeurig token bij elke aanmelding. Uitloggen (`/sign-out`), overal uitloggen (`/revoke-sessions`) en andere apparaten afmelden (`/revoke-other-sessions`) staan aan, `/revoke-session` uit. Opruimjob op de nieuwe BullMQ-queue `auth`: elk uur verlopen `Session`- en `Verification`-rijen weg (filter alleen op `expiresAt`); het inplannen wacht nooit op Redis, dus de api start ook als Redis plat ligt. Verwerkingsregister rij 6 bijgewerkt. Review gate: tests (unit + 26 integratietests), security-reviewer PASS (2 rondes; 🔴 opstarten bij Redis plat opgelost), code-reviewer PASS (2 rondes). Wachtwoord resetten/wijzigen beëindigt sessies: zit in 2.2; bij het mergen van 2.2 controleren dat dat naast het `session`-blok blijft staan, met een integratietest. Wacht op de open vragen "Hoe lang blijf je ingelogd?", "Wat betekent rotatie bij sessies?" en "Maximale levensduur van een sessie?" (die laatste blokkeert afvinken). Mergen in `phase/2-auth` kan pas daarna. Mogelijke opvolging: `WORKERS_ENABLED=false` als standaard in de integratietest-config, zodat de opruimjob niet meedraait in andere testbestanden (nu onschadelijk).
  - *Notitie (03-12, na de eigenaarsantwoorden):* `phase/2-auth` (2.8, 2.9) in de taakbranch gemerged. Sessieduur vastgelegd (30 dagen schuivend, eigenaar). **Maximum 180 dagen** na aanmelden: `cappedSessionExpiry` in de `session.update`-hook (de enige update is de schuivende verlenging in `get-session`, die de sessie eerst op de context zet); daarna is de sessie weg, hoe actief ook. Tests: unit (`session-policy.spec.ts`) en integratie (verlenging stopt bij 180 dagen; na 180 dagen geen sessie meer). Verwerkingsregister rij 6 bijgewerkt. Review gate: code-reviewer PASS (3 rondes: 🟡 elke `get-session` schreef in de laatste 29 dagen opnieuw: plugin `guesshive-session-max-age` slaat een verlenging over die niets verandert, en kost geen extra lookup bij `disableRefresh`), security-reviewer PASS (alleen 🔵: de cap faalt open als een toekomstige Better Auth-versie op een andere plek verlengt; voorwaarden staan nu in het commentaar). Niet gedaan (🔵): opruimjob ook op `createdAt` > 180 dagen, want dat vraagt een extra index en migratie. Bij het mergen van 2.2: controleren dat wachtwoord resetten/wijzigen naast het `session`-blok sessies blijft beëindigen (integratietest).
  - *Notitie (db-review 2.3):* de opruimjob filtert alleen op `expiresAt < now()` (geïndexeerd), nooit op id-bereik of `uuid_extract_timestamp(id)`: de lock-rijen van Better Auth in `Verification` hebben een UUIDv5-id, geen v7.
- [x] 2.8 Globale `AuthGuard` (default deny) + `@Public()` + `RolesGuard` met rollen `USER`, `MODERATOR` en `ADMIN`. `/health` wordt `@Public()` (uptime-monitor), met een test dat het zonder sessie werkt (review 1.7)
  - *Notitie (security-review 2.1):* `SessionMiddleware` zet `req.user` ook voor `SUSPENDED`/`BANNED`; de guard weigert alles behalve `ACTIVE` (behalve de routes die een geschorste gebruiker nodig heeft, zoals uitloggen).
  - *Notitie (28-11, gebouwd en gemerged in `phase/2-auth`):* `AuthGuard` (default deny: zonder sessie 401 `UNAUTHORIZED`, `SUSPENDED` 403 `ACCOUNT_SUSPENDED`, `BANNED` 403 `ACCOUNT_BANNED`), `@Public()`, `@Roles(...)` (expliciete lijst, geen hiërarchie; handler gaat voor controller) en `@AllowRestricted()` (nog door geen route gebruikt, wacht op de open vraag "Geschorste en verbannen gebruikers"). Andere transporten dan http worden geweigerd. Alle globale guards staan nu op één plek in `AppModule`, in de volgorde rate limit → auth → rollen (getest: een gast krijgt 429 vóór 401). `/health` en de Better Auth-routes zijn publiek; uitloggen werkt ook voor geschorste/verbannen gebruikers. Status en rol komen bij elk verzoek uit de database. Review gate: tests (unit + 34 integratietests; bestaande testcontrollers `@Public()` gemaakt), security-reviewer PASS (2 rondes), code-reviewer PASS (2 rondes). Twee eigenaarsvragen geparkeerd ("Geschorste en verbannen gebruikers", "Accountbeheer bij een beperkt account"); ze blokkeren 2.8 niet.
- [x] 2.9 Cloudflare Turnstile op registratie en magic-link-aanvraag (server-side verificatie)
  - *Notitie (28-11, gebouwd op `task/2.9-turnstile`):* eigen kleine Better Auth-plugin (`apps/api/src/auth/turnstile.ts`, ADR 0006), altijd de eerste plugin in `createAuth`: een `hooks.before` op Better Auths eigen endpointpad (`/sign-up/email`, `/sign-in/magic-link`), dus hoofdletters, `..` of `%2e` in het pad omzeilen hem niet. Token in de header `x-turnstile-token`; de api stuurt Cloudflare alleen het secret en het token (nooit het IP), controleert hostname (van `BETTER_AUTH_URL`; de widget moet op die host staan) en actie (`sign-up` / `magic-link`), time-out 5 s. Geen token: 400 `TURNSTILE_REQUIRED`; geweigerd of langer dan 2048 tekens: 403 `TURNSTILE_FAILED`; Cloudflare onbereikbaar of fout in de check: 503 `SERVICE_UNAVAILABLE` (dicht, net als de auth-limieten bij Redis plat). Log alleen actie en reden, nooit het token (ook in pino-redact). Env `TURNSTILE_SECRET_KEY`: lokaal Cloudflares altijd-goed-testsleutel, in productie verplicht en geen testsleutel. Geen nieuwe dependency. Verwerkingsregister rij 7. Review gate: test-writer (24 extra tests, ook magic link via Better Auths eigen plugin, zonder database), security-reviewer PASS (alleen 🔵's, verwerkt; open vraag "Turnstile ook op andere mail- en account-routes?"), code-reviewer PASS (🔵's verwerkt; 🟡 juridische check als open vraag). **Bij het mergen van 2.2/2.3 (🟡's code-review, verplicht):** (1) de `hooks.before` van 2.2 (wachtwoordbeleid) draait vóór alle plugin-hooks: laat de Turnstile-check daar als eerste draaien en test dat een te kort wachtwoord zonder token 400 `TURNSTILE_REQUIRED` geeft; (2) `createAuth` krijgt in 2.2/2.3 een `settings`-parameter: voeg de parameters samen (bv. één deps-object) zodat de `PASS_TURNSTILE`-aanroepen in de tests kloppen; (3) geef in de tests van 2.2/2.3 `TURNSTILE_OK` mee en voeg integratietests toe voor `/sign-in/magic-link` (geen token 400, geweigerd 403, actie `magic-link`, geen `Verification`-rij en geen mail); (4) leid de Better Auth-logger (in 2.2 al naar pino) ook voor deze waarschuwing. Voor fase 3: de widget na elk foutantwoord resetten (het token is dan al verbruikt). Voor 2.10: strakke limieten op deze routes, want elk token kost een uitgaande Cloudflare-call.
- [~] 2.10 Rate limits op login, registratie en magic link
  - *Notitie uit review 1.9:* gebruik `@RateLimit({ limit, ttlMs, failClosed: true })` (Redis plat → 503, eigenaarsbesluit). De sessie moet **vóór** de `RateLimitGuard` op `req.user` staan (middleware, niet een guard die later draait), anders tellen ingelogde gebruikers per IP; test dat een ingelogd verzoek de sleutel `global:user:<id>` gebruikt. Laat de Better Auth-routes via Nest-controllers lopen (of zet de eigen Redis-ratelimiter van Better Auth aan): als Better Auth als losse Express-middleware draait, lopen er geen Nest-guards en dus geen limieten. Overweeg ook een limiet per account (hash van het e-mailadres) tegen credential stuffing vanaf veel IP's.
  - *Notitie (security-review 2.1):* tel limieten per Better Auth-endpoint ná dezelfde normalisatie die Better Auth doet (`new URL()` haalt `..` en `%2e` weg; hoofdletters en een slash aan het eind tellen niet), anders omzeilt `/api/auth/x/../sign-in/email` of `/api/auth/Sign-In/email` de teller; test die varianten.
  - *Notitie (reviews 2.2):* ook `/request-password-reset`, `/send-verification-email`, `/reset-password` en `/change-password` begrenzen, en naast per IP ook **per e-mailadres (hash)**, tegen mailbommen op iemands adres en het opmaken van het Resend-quotum. Overweeg een vaste minimale responstijd op `/request-password-reset` (tijdsverschil bekend/onbekend adres).
  - *Notitie (08-12, gebouwd op `task/2.10-auth-rate-limits`, van `phase/2-auth`, gepusht, niet gemerged):* twee eigen Better Auth-plugins (`apps/api/src/auth/auth-rate-limit.ts`) die op Better Auths eigen endpointpad matchen (`..`/`%2e%2e` worden vóór de routing opgelost en tellen mee; hoofdletters en een slash aan het eind geven 404 en bereiken nooit een endpoint, getest). `guesshive-auth-rate-limit` (eerste plugin, vóór Turnstile, dus een begrensd verzoek kost geen Cloudflare-call) telt per IP-hash; `guesshive-auth-email-rate-limit` (ná Turnstile) telt per e-mailhash: inloggen per account, en alle mails (registratie, magic link, reset, bevestiging) samen per **inbox** (`mailboxKey`: NFKC, `+tag` weg, Gmail-punten weg). `AuthController` geeft het IP-hash via AsyncLocalStorage mee; server-side `auth.api`-aanroepen tellen niet (een Nest-endpoint dat ooit `auth.api.*` met gebruikersinvoer aanroept, heeft een eigen `@RateLimit()` nodig). Tellers op de bestaande Redis-opslag (`gh:rl:{auth:<bucket>:ip|email:<hmac>}`, nooit een ruw IP of adres); boven de limiet 429 `RATE_LIMITED` met `Retry-After`, Redis plat 503. Routes van 2.2–2.5 staan al in de tabel, ook `/verify-password`. `clientTracker`/`ipTracker` gedeeld met de `RateLimitGuard`. Geen nieuwe dependency, geen schemawijziging. Review gate: test-writer (unit + 10 integratietests), security-reviewer PASS (2e ronde; 🔴 e-mailteller vóór Turnstile opgelost), code-reviewer PASS (2e ronde; 🟡 lockout, per-gebruiker-teller en `/verify-password` opgelost of geparkeerd). **Wacht op de eigenaar** (open vragen "Limieten op inloggen en registreren", met daarin de lockout per account en een aparte magic-link-teller, en "`/verify-password` van Better Auth"). Niet gedaan (🔵): dicht falen als de AsyncLocalStorage-context ontbreekt (de controller is de enige ingang). **Bij het mergen van 2.2/2.3:** pluginvolgorde wordt `authRateLimitPlugin`, `turnstilePlugin`, `authEmailRateLimitPlugin`, wachtwoordbeleid, … (en de volgordetest in `auth.config.spec.ts` bijwerken); integratietests voor magic link en de gedeelde mailteller toevoegen; zet `emailVerification.sendOnSignIn` ooit aan, geef `/sign-in/email` dan ook de mailteller. Minimale responstijd op `/request-password-reset` valt onder de open vraag "Tijdsverschil bij registreren".
- [x] 2.11 Onboarding-gegevens (kort): unieke `username`, `countryCode` (voorstel via IP-geolocatie, gebruiker bevestigt), interesses, plus akkoord voorwaarden + 16+-bevestiging. Regio, geboortedatum en geslacht zijn optioneel en worden later via `PATCH /me` aangevuld (zie 6.9)
  - *Notitie (db-review 1.3, 20-11):* Better Auth maakt de `User`-rij al bij het inloggen via Google, Apple of magic link, vóór de onboarding een gebruikersnaam kiest. `username` en `displayUsername` zijn verplicht (NOT NULL); kies in fase 2 tussen een tijdelijke naam via `databaseHooks.user.create.before` of beide kolommen tijdelijk leeg laten tot de onboarding. De api leidt `username` altijd in één functie af van `displayUsername` en schrijft ze samen.
  - *Notitie (reviews 2.8):* de AuthGuard laat elke `ACTIVE` gebruiker door, ook met een onbevestigd e-mailadres of een nog niet afgeronde onboarding. De verplichte onboarding (eigenaarsbesluit 27-11) en eventuele "bevestigd e-mailadres vereist" worden hier afgedwongen, bijvoorbeeld met een eigen guard of decorator.
  - *Notitie (08-12, gebouwd op `task/2.11-onboarding`):* nieuwe `users`-module met `MeController` (`@SkipOnboarding()`): `GET /me/onboarding` (klaar?, voorgesteld land = huidig land van het account tot 3.4 het IP-land doorgeeft, voorwaardenversie, categorieën met `sensitive`), `GET /me/username-availability?username=` (30/min) en `POST /me/onboarding` (10/min, één keer: 409 `ONBOARDING_ALREADY_COMPLETED`). Schrijft in één transactie gebruikersnaam (beide kolommen), land, regio leeg, tijdzone (canoniek IANA, offsets geweigerd; zonder waarde blijft `Europe/Amsterdam`), `termsAcceptedAt`, `termsVersion` (`TERMS_VERSION`, placeholder tot de juridische teksten) en `ageConfirmedAt`, en vervangt de interesses. Bezet of gereserveerd: 409 `USERNAME_UNAVAILABLE`; onbekende categorie/land: 400 `UNKNOWN_CATEGORY`/`UNKNOWN_COUNTRY`. **Afgedwongen** met een globale `OnboardingGuard` (na de AuthGuard, vóór rollen): zonder `termsAcceptedAt` 403 `ONBOARDING_REQUIRED`, behalve publieke routes en `@SkipOnboarding()`; `termsAcceptedAt` is een Better Auth-veld met `input: false`, zodat `SessionMiddleware` `req.user.onboarded` zonder extra query zet (faalt dicht). Gebruikersnaamregels (3–20, gereserveerde namen) in `packages/shared`; geen schemawijziging, geen nieuwe dependency. Verwerkingsregister rij 8. Review gate: test-writer (shared + unit + 28 integratietests, ook races), code-reviewer PASS (🟡 tijdzones opgelost), security-reviewer PASS (🔵's grotendeels verwerkt). Niet gedaan (🔵): P2002 alleen op het username-doel mappen (de driver-adapter vult `meta.target` mogelijk niet), gedeelde zod-responsschema's (bij 3.8), query-string van `username-availability` uit logs en Sentry houden (bij 11.x; de huidige request-log bewaart alleen het route-sjabloon), gebruikersnamen van onbevestigde accounts vrijgeven (hangt aan de 2.2-vragen). Her-review van de fixes (08-12): code-reviewer PASS, 3 🔵 opgelost in `f4d7dde`. Open vragen geparkeerd: "Regels voor gebruikersnamen", "Interesses in de onboarding: minimum?", "Juridische check: interesse Politiek", "Geschorst/verbannen zonder afgeronde onboarding".
- [ ] 2.14 Gast-stem afronden: een "pending vote/skip" (vraag-id, optie(s), zekerheid) die vóór aanmelden is gekozen, wordt na aanmelden/onboarding één keer server-side ingediend (gevalideerd alsof de gebruiker het nu doet, de vraag moet nog open zijn)
- [ ] 2.12 `GET/PATCH /me`, avatar-upload naar S3 (lokaal SeaweedFS) als `MediaAsset` (status `PENDING`, resize, max-grootte, alleen JPG/PNG/WebP, EXIF eraf). Tot 9b.4 er is, worden geüploade avatars niet getoond (standaard-avatar)
- [ ] 2.13 Tests: registratie → verificatie → login, magic link, guard-gedrag en rate limits

**Acceptatie:** een nieuwe gebruiker kan zich op alle 4 manieren aanmelden, onboarding afronden en `/me` ophalen. Niet-ingelogd krijgt 401 op beschermde routes.

---

## Fase 3 — Web-shell (SvelteKit)

- [x] 3.0 **Designrichting goedgekeurd** door de eigenaar (12-10-2026). Ux-review: PASS na 6 rondes. Omvat: desktoppagina's (vraag, voorspel + ranglijsten, profiel, ontdek + land), instellingen (mobiel + desktop), Dark Corner, privégroepen en winning streak. Canvas: https://claude.ai/artifact/27Jt9oFZeytMGGnwuu8XpU. Inhoud: stijltegel + klikbare mockup als HTML-pagina met kleuren (honinggeel, warm), typografie, ronde vormen, eerste SVG-versie van de bij-mascotte, en de schermen home-feed, vraagkaart (voor/na stemmen), aanmeldsheet voor gasten, voorspelkaart (Ja/Nee + zekerheid) en Snel stemmen. Light + dark, mobiel + desktop
- [ ] 3.0b Kleurentabel, tokens en schermreferenties uit het canvas exporteren naar `docs/design/`, zodat agents en `ux-reviewer` ze lokaal kunnen lezen
- [ ] 3.1 Tailwind v4-thema volgens de goedgekeurde designrichting: kleuren (design tokens, de volledige kleurentabel van de stijltegel in licht en donker), zelf gehoste lettertypen (Fredoka + Nunito), typografie, radius, schaduwen, dark mode (systeem + toggle), animatie-tokens (respecteert `prefers-reduced-motion`)
- [ ] 3.2 shadcn-svelte initialiseren: basiscomponenten (button, card, input, dialog, sheet, tabs, toast, avatar, dropdown)
- [ ] 3.3 Paraglide: locales `nl` en `en`, routes `/[locale]/...`, taaldetectie (cookie → Accept-Language → `en`), taalwisselaar
- [ ] 3.4 `hooks.server.ts`: `/api/*` proxyen naar NestJS (cookies doorgeven, origin-check), sessie ophalen naar `event.locals.user`
  - *Notitie (reviews 2.7):* haal de sessie op via `/api/auth/get-session` en geef de `Set-Cookie` daarvan door aan de browser, anders schuift de vervaldatum nooit op (alleen `get-session` ververst een sessie). De proxy geeft elke `Set-Cookie` ongewijzigd door (`__Secure-`, `Secure`, `Max-Age`) en het `Origin` van de browser ook, zodat de origin-check blijft werken.
  - *Notitie uit review 1.9:* de api moet het echte client-IP van gasten krijgen op een manier die niet te vervalsen is (zie open vraag "Echt IP van gasten"), en de `RateLimitGuard` moet dat gebruiken; nu leest hij `req.ip` (socket-adres, geen `trust proxy`). Test: twee gasten met verschillende IP's via de proxy krijgen elk een eigen teller, en een vervalste header direct naar de api wordt genegeerd.
  - *Notitie (security-review 2.10, verplicht vóór productie):* de auth-limieten (2.10) tellen gasten per IP-hash. Zolang de api achter de SvelteKit-proxy alleen het proxy-IP ziet, delen **alle** gasten één teller: dan haalt de hele site samen maar 5 registraties per uur en kan één misbruiker inloggen en registreren voor iedereen blokkeren. `clientTracker`/`ipTracker` (`apps/api/src/rate-limit/client-tracker.ts`) moeten hier het echte client-IP gebruiken. Test: twee gasten met verschillende IP's via de proxy krijgen aparte `sign-up-email`-tellers.
- [ ] 3.5 Typed API-client: types genereren uit OpenAPI (`openapi-typescript` + `openapi-fetch`), plus een gedeelde helper voor server- en client-calls
- [ ] 3.6 App-layout mobile-first: bovenbalk (logo, zoeken, profiel), onderste tabbalk op mobiel (**Home, Ontdek, Voorspel, Groepen, Meldingen**). Tabs van functies die nog niet gebouwd zijn blijven verborgen tot ze bestaan (pas bij lancering zijn alle vijf er). Profiel via de zeshoek-avatar rechtsboven. Dark Corner als tegel bovenaan Ontdek, alleen voor 18+ met opt-in. Onder 768px gebruikt ook de desktopsite deze mobiele kop- en tabbalk, zijbalk op desktop
- [ ] 3.7 Auth-pagina's: inloggen, registreren, magic link verstuurd, wachtwoord vergeten/reset, e-mail geverifieerd
- [ ] 3.8 Onboarding-flow (kort, met de bij als gids): username → land → interesses (categorieën). Daarna direct terug naar de vraag waar de gast op tikte (pending vote indienen, uitslag tonen)
- [ ] 3.8b Aanmeldsheet voor gasten: bottom sheet "Laat je stem tellen!" met Google, Apple en e-mail. Gekozen optie blijft zichtbaar geselecteerd. Pending vote bewaren in sessionStorage + cookie, zodat hij een OAuth-redirect overleeft
- [ ] 3.9 Routebescherming: ingelogd-only pagina's redirecten naar login met `redirectTo`
- [ ] 3.10 Foutpagina's (404/500) vertaald, en API-foutcodes gemapt naar vertaalde meldingen
  - *Notitie (reviews 2.8):* de codes `ACCOUNT_SUSPENDED` en `ACCOUNT_BANNED` krijgen een nl- en en-tekst die verwijst naar de reden (DSA) en de bezwaarroute.
- [ ] 3.11 SEO-basis: `<SeoHead>`-component (title, description, canonical, hreflang, OG/Twitter), `robots.txt`
- [ ] 3.12 Playwright e2e: registreren → onboarding → op home landen

**Acceptatie:** volledige aanmeld- en onboardingflow werkt in de browser in NL en EN, op mobiel en desktop, in light en dark.

---

## Fase 4 — Polls (kern-MVP)

### API
- [ ] 4.1 `questions`-module: vraag aanmaken/bewerken (admin) met vertalingen, opties (+ optionele afbeelding), categorie, scope, open- en sluitdatum
- [ ] 4.2 Vraagstatussen + overgangen: `DRAFT → OPEN → CLOSED` (en `ARCHIVED`). Een scheduled job opent en sluit op tijd
- [ ] 4.3 Vraag ophalen via slug/id met vertaling in de gevraagde taal (fallback `defaultLocale`)
- [ ] 4.4 `votes`-module: stem uitbrengen (single/multi met `maxChoices`), DB-unique constraint, transactie, en stem wijzigen zolang de vraag open is (standaard aan, per vraag uit te zetten). Aggregaten worden bij wijzigen correct bijgewerkt (oude optie −1, nieuwe +1)
- [ ] 4.4b "Overslaan": `QuestionSkip` registreren. Wie overslaat krijgt de uitslag, maar stemmen daarna geeft `VOTE_AFTER_SKIP_NOT_ALLOWED`
- [ ] 4.5 Demografische snapshot bij de stem opslaan (land, regio, leeftijdsgroep, geslacht), zodat resultaten kloppen als iemand later verhuist
- [ ] 4.6 `results`-module: tellingen per optie, aggregaten bijwerken in dezelfde transactie (of via queue) met tabel `ResultAggregate`
- [ ] 4.7 Uitsplitsingen: per land, regio, leeftijdsgroep en geslacht, met **k-anonimiteit (≥ 10)** afgedwongen in de service + unit tests
- [ ] 4.8 Resultaten (en reacties) pas teruggeven als de gebruiker gestemd of overgeslagen heeft, of als de vraag gesloten is. Gasten krijgen geen resultaten van open vragen via de API; na het sluiten ziet iedereen de uitslag, ook gasten en zoekmachines
- [ ] 4.9 Feed-endpoints (cursor-paginatie): `trending` (stemmen laatste 24 u, tijdsverval), `nieuw`, `lokaal` (scope = jouw land/regio), `per categorie`. Standaard verbergen waar je al op stemde (optioneel tonen)
- [ ] 4.10 Zoeken op vraagtitel (Postgres full-text, per taal)

### Web
- [ ] 4.11 Vraagkaart-component: titel, opties, stemmen in één tap, "overslaan"-link, en na stemmen een speelse animatie naar resultaatbalken met percentages. Voor gasten opent een tik de aanmeldsheet (3.8b)
- [ ] 4.12 Home-feed met tabs Trending / Lokaal / Nieuw, infinite scroll, en een knop "⚡ Snel stemmen". Onderaan extra ruimte voor de zeshoek-knop van 9.1
- [ ] 4.12b **Snel stemmen**-modus: één vraag per scherm, omhoog vegen of tikken naar de volgende, uitslag kort tonen na elke stem. Knop "Volgende vraag" registreert geen skip. Werkt met toetsenbord en zonder swipe (toegankelijk)
- [ ] 4.12c **Carrousel "Uitgelicht"** bovenaan de home: vraag van de dag + nieuwste vragen (API: endpoint `featured` met de vraag van de dag + de nieuwste open vragen voor jouw land en globaal, zonder vragen waarop je al stemde). Stemmen in de dia, automatisch wisselen (6 s) met pauzeknop, pauzeren bij hover/focus/aanraken/na stemmen/"minder beweging", volgens het WAI-ARIA carrousel-patroon. Bewuste keuze: na aanraken of na een stem blijft de carrousel gepauzeerd tot de gebruiker zelf op afspelen of een puntje tikt. Tot 8.4 klaar is, is de eerste dia de meest trending open vraag
- [ ] 4.13 Vraagpagina `/[locale]/q/[slug]`: SSR, volledige resultaten, uitsplitsing-tabs, "wat stemde jouw land vs de wereld"
- [ ] 4.14 Categoriepagina's + Ontdek-pagina (categorieën, zoeken)
  - *Notitie (eigenaar 24-11):* categorie-URL's gebruiken nu één Engelse slug; hier opnieuw bekijken (slug per taal of uit de vertaalde naam).
- [ ] 4.15 Admin (minimaal): vragenlijst, vraag aanmaken/bewerken met vertalingen NL+EN, opties sorteren, statusbeheer
- [ ] 4.15b Admin-paneel: opzet met eigen zijbalk (Overzicht, Moderatie, Vragen, Gebruikers, Wachtbijen, Landen, Instellingen, Audit log; secties verschijnen zodra hun fase er is) en de pagina **Instellingen** (zie mockup "Admin: instellingen"): per categorie de huidige waarde, standaard, grenzen en uitleg, "terug naar standaard", bevestiging bij opslaan, en de laatste wijzigingen uit de audit log. Alleen voor `ADMIN`, `noindex`
- [ ] 4.16 SEO: vraagpagina's indexeerbaar, `sitemap.xml` (per taal, met hreflang), gestructureerde data waar zinvol
- [ ] 4.17 Tests: unit (aggregatie, k-anonimiteit, trending-score), integratie (stem → resultaten), e2e (stemmen → resultaat zien)

**Acceptatie:** een gebruiker opent de home-feed, stemt met één tap, ziet direct de uitslag met uitsplitsing per land, en kan niet twee keer stemmen. Een admin maakt een tweetalige vraag aan die op tijd opent en sluit.

---

## Fase 5 — Voorspellingen & scoring

- [ ] 5.1 `forecasts`-module: forecast plaatsen/aanpassen zolang de vraag open is. Opslag altijd als kans 1–99% (de zekerheidsknoppen zijn 60/75/90% op Ja of Nee, dus Nee + "Heel zeker" = 10% kans op Ja). Meerkeuze: optie + zekerheid. Elke wijziging in `ForecastHistory`
- [ ] 5.2 Crowd-forecast: gemiddelde/mediaan kans van de massa, als tijdreeks opgeslagen (uurlijkse snapshot-job) voor de grafiek
- [ ] 5.3 Resolutie door een admin: uitkomst kiezen of `ANNULLED` (bij onduidelijkheid), met verplichte bron-URL en notitie. Status `RESOLVED`
- [ ] 5.4 **Scoringvoorstel uitwerken** in een ADR, ter goedkeuring van de eigenaar: tijdgewogen Brier-score (je forecast telt voor elke dag dat de vraag open was, zodat last-minute instappen niet loont), punten t.o.v. de crowd (`punten = schaal × (crowdBrier − jouwBrier)`), en een kleine meedoe-bonus
- [ ] 5.5 `scoring`-module: scores berekenen in een BullMQ-job na resolutie, idempotent (opnieuw draaien geeft hetzelfde resultaat), met heldere unit tests op randgevallen
- [ ] 5.6 Ranglijsten via Redis sorted sets + periodieke persist: wereld, per land, per categorie, vrienden, deze maand en all-time
- [ ] 5.7 Kalibratie-statistiek per gebruiker ("als je 70% zegt, klopt het 68% van de keren")
- [ ] 5.8 Web: voorspelkaart met Ja/Nee → zekerheid ("Beetje" 60%, "Vrij zeker" 75%, "Heel zeker" 90%), "⚙ Precies instellen" klapt een slider (1–99%) uit, crowd-grafiek over tijd (na je eigen forecast), countdown tot sluiting. De bij reageert bij resolutie (juichen of troosten)
- [ ] 5.9 Web: "Voorspel"-tab met open voorspellingen, binnenkort sluitend, en jouw lopende voorspellingen
- [ ] 5.10 Web: resolutiescherm ("Je zat goed! +42 punten") + ranglijstpagina's
- [ ] 5.11 Admin: resolutie-wachtrij (vragen voorbij `resolvesAt`), resolutieformulier
- [ ] 5.12 Tests: Brier-berekening, tijdweging, idempotentie, e2e forecast → resolutie → punten

**Acceptatie:** gebruikers voorspellen met een kans, zien de crowd-voorspelling, en krijgen na resolutie correcte punten die op de ranglijsten verschijnen.

---

## Fase 6 — Lokale laag (elk land lokaal)

- [ ] 6.1 Landen- en regiodata compleet (ISO 3166-1/2) met namen in NL en EN, in `packages/shared`
- [ ] 6.9 Progressieve profielvragen: op slimme momenten (bijv. na 5 stemmen, of bij het openen van de uitsplitsing) een kaartje "Wil je zien hoe jouw leeftijdsgroep/provincie stemt?", met geboortedatum, geslacht of regio invullen in één tik. Wegklikbaar, maximaal 1× per week tonen
- [ ] 6.2 Feed-personalisatie: mix van lokaal (jouw land/regio, alleen als `localEnabled`), globaal en categorieën uit je interesses
- [ ] 6.2b Landen zonder lokale content: de "Lokaal"-tab toont de bij met "Lokaal komt eraan in <land>", hoeveel gebruikers er nog nodig zijn, en een knop "Word ambassadeur" (linkt naar het formulier van 9.10; tot dan een wachtlijstmelding)
- [ ] 6.3 Landpagina `/[locale]/land/[cc]`: "Wat denkt Nederland?" met top-vragen, recente uitslagen, lokale ranglijst. Alleen voor landen met `localEnabled`
- [ ] 6.10 Uitbreidingsdashboard (admin): per land maandelijks actieve gebruikers, aantal (kandidaat-)ambassadeurs, ingediende lokale vragen, en een "klaar voor lokaal"-indicator op basis van de drempels. De knop `localEnabled` aanzetten is alleen voor de eigenaar/admin. De ambassadeurkolom vult zich zodra 9.11 er is
- [ ] 6.4 Wereldkaart-component (d3-geo + world-atlas TopoJSON): kleur per land = meest gekozen optie of % voor optie X, met tooltip. Landen onder de drempel grijs
- [ ] 6.5 Landvergelijking op een vraagpagina: "Nederland vs België vs Duitsland"
- [ ] 6.6 Regio-uitsplitsing per land (provincies), zelfde drempel
- [ ] 6.7 Vragen per land in de lokale taal. Wordt een vraag getoond aan iemand met een andere UI-taal: tonen met taallabel (vertalen kan later met AI, zie backlog)
- [ ] 6.8 Land-detectie: mismatch tussen opgegeven land en IP-land over langere tijd markeren voor de trust score (niet blokkeren). Alleen het IP-land per dag bewaren, nooit het ruwe IP-adres (zie "Fraudedetectie")

**Acceptatie:** een Nederlandse gebruiker ziet vooral Nederlandse en globale vragen, kan per vraag de wereldkaart bekijken, en een landpagina laat zien wat dat land denkt.

---

## Fase 7 — Sociaal

- [ ] 7.1 Publieke profielpagina `/[locale]/u/[username]`: avatar, level, badges, voorspel-ranking, streak, kalibratie, publiek gemaakte stemmen
- [ ] 7.2 Privacy-instellingen: profiel publiek/privé, stemmen standaard privé, per stem "openbaar maken", plus de instelling "nieuwe stemmen standaard openbaar" (standaard uit, nooit met terugwerkende kracht)
- [ ] 7.3 Volgen/ontvolgen, volgers/volgend-lijsten, "vrienden" = wederzijds volgen
- [ ] 7.4 Overeenkomst-%: per gebruikerspaar berekenen over gedeelde vragen (job + cache), tonen op het profiel ("Je bent het 72% eens met Sam")
- [ ] 7.5 Resultaten-uitsplitsing "jouw vrienden": percentages pas vanaf 10 vrienden die stemden, plus de namen van vrienden met een openbare stem
- [ ] 7.6 Reacties onder vragen: threads (1 niveau diep), bewerken/verwijderen, sorteren op populair/nieuw, rate-limited. Pas zichtbaar na je stem (tegen beïnvloeding). Je keuze staat standaard niet bij je reactie; per reactie de optie "Laat mijn keuze zien bij deze reactie"
- [ ] 7.7 Emoji-reacties op vragen en reacties
- [ ] 7.8 Deelkaarten: dynamische OG-afbeelding per vraag met de actuele uitslag (satori + resvg in een SvelteKit-endpoint, gecachet) + native share-knop. Geen deelkaarten voor groeps- en Dark Corner-vragen; tijdens verkiezingsstilte zonder uitslag (9.17). Lettertypen uit de eigen @fontsource-bestanden, nooit van een font-CDN
- [ ] 7.9 In-app meldingen: iemand volgt je, reactie op jouw reactie, voorspelling opgelost, vraag van vrienden. Meldingenpagina + badge-teller
- [ ] 7.10 Vrienden uitnodigen: persoonlijke invite-link (meten wie wie aanbrengt, badge als beloning)

**Acceptatie:** gebruikers kunnen elkaar volgen, zien hun overeenkomst-%, reageren onder vragen, en een gedeelde link toont een preview-plaatje met de uitslag.

---

## Fase 7b — Privégroepen

- [ ] 7b.1 Groep aanmaken: naam, avatar, beschrijving. Rollen eigenaar/beheerder/lid. Maximaal 25 leden (instelbaar via `AppSetting`). De eigenaar kiest de seizoenslengte (1, 3 of 6 maanden, standaard 3)
- [ ] 7b.2 Uitnodigen via een link of code (verloopt na 7 dagen, intrekbaar). Lid worden toont expliciet "Binnen deze groep zien leden wat jij stemt en voorspelt" + akkoord
- [ ] 7b.3 Groepsvragen (polls en voorspellingen) met `scope = GROUP`: alleen zichtbaar voor leden, nooit in publieke feeds, zoekresultaten, Google of deelkaarten
- [ ] 7b.4 Binnen de groep: per lid zichtbaar wat hij/zij koos (uitzondering op privé-stemmen en de 10-stemmersdrempel, met toestemming uit 7b.2)
- [ ] 7b.5 Groepspunten en inzet volgens het goedgekeurde voorstel (zie Open vragen), plus de groepsranglijst per seizoen
- [ ] 7b.6 Optioneel inzet-tekstveld per groepsvoorspelling ("verliezer trakteert"), achter een feature-flag tot de juridische check rond is, met de melding "GuessHive regelt nooit geld. Dit is een afspraak tussen jullie"
- [ ] 7b.7 Uitkomst: de maker kiest, dan 24 uur bezwaartermijn. Bij bezwaar een stemming onder de leden (meerderheid; gelijkspel = annuleren, punten terug). Meldingen voor alle stappen
- [ ] 7b.8 Groep verlaten of verwijderd worden: je stemmen blijven in de groep als "oud-lid" (zonder naam). De eigenaar kan de groep opheffen (alles verwijderd na 30 dagen)
- [ ] 7b.9 Moderatie: groepsinhoud kan gemeld worden. Admins kunnen ingrijpen. Woordfilter en rate limits gelden ook hier
- [ ] 7b.10 Web: groepenoverzicht, groepspagina (feed, ranglijst, leden), groepsvraag maken, uitnodigen, bezwaar en stemming. De kaart van een groepsvoorspelling heet "Groepsweddenschap" met een inzetregel (ingezette groepspunten, plus de inzet-tekst als de vlag van 7b.6 aan staat)

**Acceptatie:** vrienden maken een groep, nodigen elkaar uit, wedden met groepspunten op een eigen vraag, de maker kiest de uitkomst, en een bezwaar leidt tot een eerlijke stemming. Niets uit de groep lekt naar publieke plekken.

---

## Fase 8 — Gamification

- [ ] 8.1 XP-regels (stemmen, voorspellen, dagelijkse login, reacties met likes) + levels (curve in `packages/shared`). XP staat los van voorspelpunten. Waarden: voorstel van de agent, ter goedkeuring van de eigenaar (zie Open vragen)
- [ ] 8.2 **Winning streak** (vervangt de actief-streak): job aan het eind van elke dag in de tijdzone van de gebruiker. Minstens 1 voorspelling met uitkomst die dag goed = +1. Anders: een bevriezer gebruiken als die er is, en anders streak naar 0. Bijhouden: huidige en langste streak. Unit tests op randgevallen (tijdzones, zomertijd, geannuleerde vragen tellen niet) Definitie van "goed" en de dag: zie "Extra functies".
- [ ] 8.2b **Streak-bevriezer**: 1 verdienen per 7 dagen streak, maximaal 2. Automatisch gebruikt, met melding "Je bevriezer heeft je streak gered!"
- [ ] 8.2c **Dagvoorspellingen**: elke dag 3–5 voorspellingen per land met `localEnabled` + globaal, die binnen 24 uur uitkomen (weer, uitslagen van vandaag). Gemaakt door admins/ambassadeurs (bron van uitslagen: zie Open vragen). Uitgelicht in de Voorspel-tab
- [ ] 8.2d Web: streak-teller met vlam op profiel, Voorspel-tab en na een goede voorspelling. "Streak in gevaar"-melding als je vandaag nog niets goed hebt en er nog dagvoorspellingen open staan
- [ ] 8.3 Badges: definities + automatische toekenning via events (eerste stem, 7 dagen winning streak, 10 goede voorspellingen, top 10 in je land, …)
- [ ] 8.4 Vraag van de dag: per land en globaal, een admin plant vooruit; zonder planning automatisch de meest trending open vraag. Uitgelicht als eerste dia van de carrousel
- [ ] 8.5 "Dit of dat"-duels in de Snel stemmen-modus (4.12b): A vs B, links/rechts vegen = stem (altijd met knoppen als alternatief), met reeksen ("10 snelle duels over eten")
- [ ] 8.9 De bij-mascotte overal inzetten: lege staten, onboarding, streak-mijlpalen, badges, resolutie (juichen of troosten), foutpagina's
- [ ] 8.6 Wekelijkse recap: "Deze week stemde je 34×, je zat 5× goed, je bent #120 in Nederland"
- [ ] 8.7 Anti-farming: XP-plafond per dag, geen XP voor stem wijzigen, alleen gelikete reacties tellen

**Acceptatie:** meedoen levert zichtbaar XP, levels en badges op, goede voorspellingen bouwen een winning streak op, er zijn elke dag dagvoorspellingen en een uitgelichte vraag, en de swipe-modus werkt soepel op mobiel.

---

## Fase 8b — Personaliseren

- [ ] 8b.1 Bij-onderdelen als SVG-lagen (zie mockups "Jouw bij" en de component `Bee`): kleur, ogen, neus, oortjes, haar, baard, outfits en accessoires. De agent tekent de eerste set (later eventueel een illustrator, zie Open vragen "Mascotte"). Een look wordt opgeslagen als JSON met alleen bekende onderdeel-id's (zod-validatie). Catalogus `MascotItem` met vrijspeelregel
- [ ] 8b.2 Bijenmaker (web): voorbeeld, onderdelen per categorie, vergrendelde onderdelen met "Level n", "Verras me", naam van je bij (max. 16 tekens, woordfilter) en "Terug naar de standaardbij". Je eigen bij vervangt de mascotte overal in de app, alleen voor jou. De naam van je bij ziet alleen jij. Optie "Gebruik je bij als profielplaatje". "Terug naar de standaardbij" zet je eigen bij uit maar bewaart het ontwerp (schakelaar "Mijn eigen bij gebruiken" bij Personaliseren)
- [ ] 8b.3 Vrijspelen: onderdelen, kleuren en titels komen vrij via levels en badges, server-side gecontroleerd (de client wordt nooit vertrouwd). Schema: voorstel van de agent (zie Open vragen). Nooit te koop. Exclusieve badges voor Wachtbijen (9.21) en premium (13.5)
- [ ] 8b.4 Personaliseren-scherm (zie mockup): accentkleur uit vooraf geteste paletten (AA-contrast in licht en donker; kleurt alleen avatar-rand, jouw-keuze-vinkje, streak/voortgang en schakelaars), profiel (3 uitgelichte badges, verdiende titel), startscherm (standaardtab, verborgen categorieën), tekstgrootte, compacte kaarten en vieringen (confetti, geluid, trillen; volgt altijd "minder beweging"). Bereikbaar via Instellingen › Personaliseren
- [ ] 8b.5 Admin: standaardbij en seizoensbijen (naam, periode, overal of per land, look) met voorbeeld (zie mockup "Admin: mascotte en seizoenen"). Een seizoensbij geldt alleen voor wie geen eigen bij heeft. Alles in de `AuditLog`
- [ ] 8b.6 Tests: vrijspeelregels, validatie van looks, keuze van de juiste seizoensbij (datum, tijdzone, land), en dat een eigen bij nooit wordt overschreven

**Acceptatie:** een gebruiker maakt een eigen bij met alleen vrijgespeelde onderdelen en ziet die overal in de app; personaliseer-instellingen blijven bewaard; een admin plant een seizoensbij die verschijnt voor iedereen zonder eigen bij.

---

## Fase 9 — Vragen van gebruikers & moderatie

- [ ] 9.1 **Vraag stellen** (zie "Vraag stellen" en de mockups): iedereen met een account en bevestigd e-mailadres, zonder levelgrens. Gasten: de knop opent eerst het aanmeldscherm. Onbevestigd e-mailadres: bij "Plaatsen" het scherm "Bevestig eerst je e-mailadres" met opnieuw versturen; de vraag blijft 7 dagen als concept (`DRAFT`) bewaard en wordt daarna verwijderd. Formulier met typekeuze (Mening, Dit of dat, Voorspelling ja/nee), opties, categorie, bereik, sluitdatum en preview, plus de melding dat een AI-check meekijkt. Daglimiet bereikt: uitleg wanneer je weer kunt. Daglimiet uit `AppSetting`. Mobiel: zwevende zeshoek-knop op Home en Ontdek; desktop: knop in de kopbalk. Na plaatsen: "Je vraag staat live" met delen; de deellink bevat je invite-code (7.10), zodat nieuwe leden via jouw vraag als jouw uitnodiging tellen
- [ ] 9.1c **Uitkomst van gebruikersvoorspellingen**: na `resolvesAt` stelt de steller de uitkomst voor met een bron-URL; een moderator of ambassadeur bevestigt of past aan (wachtrij in het admin-paneel). Reageert de steller niet binnen 3 dagen, dan komt de vraag direct in de resolutie-wachtrij (5.11)
- [ ] 9.1b **AI-check bij plaatsen** (dienst instelbaar in het admin-paneel: Claude Haiku, een moderatie-API of alleen het woordfilter; zie "AI-check"): controleert tekst en alt-teksten op haat, bedreiging, privépersonen, spam en illegale inhoud. Goed: direct openbaar. Twijfel: status `PENDING_REVIEW`, de steller ziet waarom, en een mens beslist. De AI wijst nooit zelf definitief af (AI Act en DSA). Politiek (`sensitive`) en Dark Corner gaan altijd naar de wachtrij. Valt de dienst uit: naar de wachtrij, nooit ongecontroleerd live
- [ ] 9.2 Duplicaatdetectie bij indienen: vergelijkbare bestaande vragen tonen (full-text/trigram)
- [ ] 9.3 Moderatiewachtrij (zie mockup "Admin: moderatie"): vragen die de AI-check niet haalden, preventief verborgen vragen, meldingen, politiek en Dark Corner. Per zaak de aanleiding (AI-check of meldingen, met kijkers en meldpercentage) en het advies van de Wachtbijen. Acties: goedkeuren, terugzetten, aanpassen of verwijderen, altijd met reden; de steller krijgt een motivering en kan bezwaar maken (DSA)
- [ ] 9.4 Melden: vragen, reacties en gebruikers, met reden (inclusief "illegale inhoud" voor de DSA). Elke melding komt in de wachtrij. **Vragen** worden preventief verborgen zodra minstens 20 unieke ingelogde kijkers ze zagen en 20% van hen meldde (meldingen van verschillende accounts ouder dan 7 dagen; beide drempels in `AppSetting`); een admin beslist definitief. Unieke kijkers tellen met een Redis HyperLogLog per vraag, dus zonder tabel van wie wat zag. **Reacties**: na 3 meldingen (Dark Corner: 2) verborgen tot een moderator kijkt. Wie meldde, krijgt altijd bericht over de beslissing. Een melding "mogelijk illegaal" vraagt verplicht om uitleg en een verklaring naar eer en geweten (DSA art. 16)
  - *Notitie (db-review 1.3, 20-11):* `Report.reporterId` mag leeg zijn (na accountverwijdering), dus de meldingsservice zet hem altijd uit de sessie; een test bewaakt "één melding per gebruiker per doel".
- [ ] 9.5 Woordfilter (NL+EN scheldwoorden/spam) op vragen, reacties en usernames
- [ ] 9.6 Trust score per gebruiker (accountleeftijd, geverifieerd, meldingen, gedrag), gebruikt voor rate limits
- [ ] 9.7 Moderatoracties: verbergen, verwijderen, gebruiker waarschuwen/schorsen/bannen. Alles in een `AuditLog`
- [ ] 9.8 Admin-paneel uitbreiden (opzet uit 4.15b): Overzicht met statistieken (nieuwe gebruikers, stemmen/dag, actieve vragen) en wachtrijen, Moderatie, Gebruikersbeheer en Wachtbijen. Nieuwe instellingen van fase 9 in het register (1.12): daglimieten, meld-drempels, Wachtbij-eisen
- [ ] 9.9 Verdachte stempatronen detecteren (veel nieuwe accounts die op één vraag stemmen, zelfde IP-hash of apparaatkenmerk; alleen gezouten hashes, 30 dagen bewaard) → markeren, niet automatisch verwijderen

### Wachtbijen (community-moderatie)
- [ ] 9.19 Wachtbij worden: eisen 18+ (geboortedatum), account minstens 30 dagen oud, minimaal level (`AppSetting`) en akkoord met de moderatorvoorwaarden (tekst: eigenaar, zie Open vragen). Toegang zodra aan alle eisen is voldaan; een admin kan altijd pauzeren of intrekken. Alles in de `AuditLog`
- [ ] 9.20 Wachtbij-wachtrij (zie mockup): gemelde en verborgen **openbare** vragen, nooit politiek, Dark Corner of groepen. Per vraag "Mag blijven", "Moet weg" of "Weet ik niet", met een reden. Stellers en melders blijven anoniem voor de Wachtbij. Het oordeel is advies voor de admin
- [ ] 9.21 Beloning en spelregels (zie "Wachtbijen"): XP per oordeel dat overeenkomt met de eindbeslissing (bedrag in het XP-voorstel), een XP-plafond per dag (daarna doorgaan zonder XP), trefzekerheid over de laatste 20 oordelen, onder 70% een pauze van 14 dagen die vanzelf eindigt (alle waarden in `AppSetting`). Exclusieve Wachtbij-badges; badge en titel alleen zichtbaar op het profiel als de Wachtbij dat aanzet

### Ambassadeurs
- [ ] 9.10 Ambassadeur-aanmelding: formulier (land/regio, motivatie), voorwaarden zichtbaar (level, trust), status in je profiel
- [ ] 9.11 Goedkeuren/afwijzen door eigenaar/admin. Status `APPLIED → PROBATION (30 dagen) → ACTIVE`, en `REVOKED` op elk moment. Rechten zijn gebonden aan land/regio via een guard (`@AmbassadorOf(countryCode)`)
- [ ] 9.12 Rechten per fase: proeftijd (voorstellen met voorrang in de wachtrij, meldingen afhandelen), actief (lokale niet-politieke vragen direct publiceren, lokale wachtrij modereren, dagvoorspellingen in hun land oplossen). Alles in de `AuditLog`
- [ ] 9.13 Ambassadeur-dashboard: lokale wachtrij, meldingen uit hun land, statistieken van hun vragen. Badge en rang "Ambassadeur 🇳🇱" op het profiel

### Politieke vragen
- [ ] 9.14 Categorieën met `sensitive = true` (Politiek): altijd via de moderatiewachtrij, ongeacht trust of rol (behalve admin). Stemmen op politieke vragen zijn bijzondere persoonsgegevens (AVG art. 9): vóór de eerste politieke stem een eenmalig scherm voor uitdrukkelijke toestemming, intrekbaar in de instellingen (zonder toestemming: alleen de uitslag bekijken). Moderatie-checklist "neutrale formulering, geen privépersonen"
- [ ] 9.15 Label "Geen representatieve peiling" op vraagkaart, uitslag en deelkaart van gevoelige vragen (NL+EN)
- [ ] 9.16 Nieuwe-accountregel: stemmen van accounts jonger dan 7 dagen worden opgeslagen, maar pas na 7 dagen meegeteld in de uitslag van gevoelige vragen. Aggregatie houdt hier rekening mee + tests
- [ ] 9.17 Verkiezingsstilte: tabel `ElectionBlackout` (land, start, eind, notitie), beheerd door een admin. Tijdens de periode zijn de uitslagen van politieke vragen over dat land verborgen (API én deelkaarten). Stemmen blijft mogelijk
- [ ] 9.18 Uitzoeken welke regels NL en BE hebben voor het publiceren van peilingen rond verkiezingen, met bronnen in `docs/legal/election-rules.md`. **De eigenaar laat dit juridisch bevestigen.** Geen aannames als feit opschrijven

**Acceptatie:** een gebruiker met bevestigd e-mailadres stelt een vraag die na de AI-check direct live staat en deelt hem; twijfelgevallen, politiek en Dark Corner wachten op een mens; bij 20 kijkers en 20% meldingen verdwijnt een vraag preventief; Wachtbijen geven advies en een admin beslist; alle moderatoracties en instellingswijzigingen staan in de audit log.

---

## Fase 9b — Dark Corner (18+)

- [ ] 9b.1 Leeftijdspoort (zie "Geboortedatum"): de schakelaar verschijnt alleen bij een geboortedatum van 18+; de datum is één keer zelf te corrigeren, daarna via support; onder de 16 wordt het account geblokkeerd. Verder: alleen met een geboortedatum (18+) in het profiel + eenmalige bevestiging + schakelaar "Dark Corner tonen" in de instellingen (standaard uit). Nooit voor gasten. Wie onder de 18 is of geen geboortedatum heeft, ziet de hoek niet eens. Bij intrekken van de schakelaar direct onzichtbaar
- [ ] 9b.2 Vragen met `darkCorner = true`: eigen feed/tab, nooit in publieke feeds, de carrousel, zoekresultaten van niet-ingeschakelde gebruikers, Google (`noindex`), deelkaarten of pushmeldingen
- [ ] 9b.3 Afbeeldingen bij vragen en opties (ook buiten de Dark Corner bruikbaar): upload met een **verplicht veld "Beschrijf de afbeelding"** (alt-tekst, gecontroleerd bij moderatie), verkleinen, EXIF verwijderen, alleen JPG/PNG/WebP, max-grootte. Status `PENDING → APPROVED/REJECTED`. Pas zichtbaar na goedkeuring
- [ ] 9b.4 Beeldmoderatie: automatische scan (naakt, geweld, extremistische symbolen) + verplichte hash-check op misbruikmateriaal + menselijke wachtrij (dienst: zie Open vragen). Geblokkeerde symbolen-lijst in `docs/moderation/`
- [ ] 9b.5 Uitdrukkelijke toestemming voor bijzondere persoonsgegevens (seks, gezondheid, drugs) bij het aanzetten van de Dark Corner, intrekbaar in de instellingen (AVG art. 9). Inhoudsregels Dark Corner (NL+EN), zichtbaar bij het aanzetten en het indienen. Moderatie altijd vooraf (geen direct publiceren, ook niet voor ambassadeurs). Strengere rate limits
- [ ] 9b.6 Melden met extra redenen (naakt, haat, minderjarig), na 2 meldingen automatisch verbergen. Ernstige overtredingen leiden tot een directe ban en, waar de wet dat vereist, een melding bij de autoriteiten (procedure in `docs/moderation/`)
- [ ] 9b.7 Web: Dark Corner-pagina via de tegel bovenaan Ontdek (en op desktop een zijbalklink, alleen voor wie hem aanzette), met een donkerder eigen accent (binnen de huisstijl), duidelijk 18+-label, bevestigingsscherm en de instellingsschakelaar
- [ ] 9b.8 Juridische check (eigenaar): voorwaarden, leeftijdsgrens, de DSA-regels voor minderjarigen en app-store-regels voor een latere native app

**Acceptatie:** alleen 18+-gebruikers die de hoek zelf aanzetten zien hem. Afbeeldingen zijn pas zichtbaar na moderatie. Niets uit de Dark Corner verschijnt op publieke plekken of in Google.

---

## Fase 10 — PWA & pushmeldingen

- [ ] 10.1 Web app manifest (naam, iconen in alle maten, themakleur, `display: standalone`)
- [ ] 10.2 Service worker (SvelteKit `service-worker.ts` of `@vite-pwa/sveltekit`): app-shell cachen, offline-pagina
- [ ] 10.3 Installatie-prompt op een slim moment (na 3 stemmen), met iOS-instructie ("Zet op beginscherm")
- [ ] 10.4 Web Push (VAPID): opt-in na een waardevol moment, abonnementen opslaan, versturen via BullMQ
- [ ] 10.5 Pushtypes (standaard **actief**) + instellingen per type: groepsactiviteit, vraag van de dag, trending vragen, vrienden die stemmen, wekelijkse recap, voorspelling opgelost, iemand reageert, streak in gevaar
- [ ] 10.5b Push-limieten: max 3 per dag per gebruiker (prioriteit: groep > opgelost > reactie > streak > vraag van de dag > wekelijkse recap > vrienden > trending), stille uren 22:00–08:00 in de tijdzone van de gebruiker, bundelen ("3 vrienden stemden op …")
- [ ] 10.6 Lighthouse-check: PWA installable, performance ≥ 90 op mobiel

**Acceptatie:** de site is installeerbaar op Android en iOS, opent standalone, en gebruikers krijgen pushmeldingen die ze per type kunnen uitzetten.

---

## Fase 11 — Privacy, juridisch & security-hardening

- [ ] 11.1 Data-export (`/me/export` → JSON-download met al je gegevens)
- [ ] 11.2 Account verwijderen: account direct onzichtbaar, **14 dagen bedenktijd** (opnieuw inloggen = terugzetten), daarna persoonsgegevens hard verwijderen en stemmen geanonimiseerd bewaren voor aggregaten. Duidelijk uitgelegd in de verwijderflow
  - *Notitie (db-review 2.1):* de cascade op `Session`/`Account` werkt pas bij het harde verwijderen; bij de start van de bedenktijd (`deletedAt`) moeten de sessies van de gebruiker expliciet worden ingetrokken.
  - *Notitie (fase-1-gate):* bij definitief verwijderen ook het gebruikers-id uit `AuditLog`-regels halen (pseudonimiseren, eigenaarsbesluit) en uit alle `FeatureFlag.rules.userIds` (register-regels 4 en 5).
- [ ] 11.3 Privacyverklaring, gebruiksvoorwaarden en community-richtlijnen (NL+EN). **Eigenaar laat juridisch checken**
- [ ] 11.4 Cookieloze analytics (Vercel Web Analytics (al gekoppeld in 1.13)) + overzicht van welke cookies er zijn (alleen functioneel, geen cookiebanner nodig)
- [ ] 11.5 Security headers + CSP afstemmen (ook voor OG-afbeeldingen en analytics)
  - *Notitie (1.13):* `Referrer-Policy: strict-origin` gelijk aan de meta-tag in `app.html` (of de meta-tag weghalen); CSP voor analytics: `script-src 'self'` en `connect-src 'self'` volstaan (`/_vercel/insights/*`), bij nonces `'self'` houden of `'strict-dynamic'`, nooit `va.vercel-scripts.com`.
- [ ] 11.6 Database-TLS afdwingen in productie (`sslmode=verify-full`, zie "Database-TLS"). Audit van alle endpoints: authZ, rate limits en input-validatie (checklist in `docs/security.md`), uitgevoerd door `security-reviewer` over de hele codebase
- [ ] 11.7 AuthZ-testmatrix: geautomatiseerde test die voor **elk** endpoint 401 (niet ingelogd), 403 (verkeerde rol/eigenaar) en 400 (ongeldige input) controleert, zodat een vergeten guard de CI laat falen
- [ ] 11.7b OWASP ZAP baseline-scan (passief) tegen de **eigen staging-omgeving** in CI, resultaten beoordelen en oplossen
- [ ] 11.7c Threat model (STRIDE, 1 pagina) in `docs/security.md`: stemfraude, nepaccounts, scraping, privacy-lekken via uitsplitsingen
- [ ] 11.8 Back-ups: dagelijkse Postgres-dump naar aparte opslag, restore-procedure getest en beschreven
- [ ] 11.9 Sentry in web en api (zonder PII), uptime-monitoring op `/health` (pino-http: geslaagde `/health`-verzoeken niet loggen; review 1.7)
- [ ] 11.10 Entitlements-laag in de api (bijv. `can(user, "premium.stats")`), alles achter vlaggen, standaard uit, zodat premium-functies later alleen een vlag zijn (voorheen 13.3)
- [ ] 11.11 Verwerkingsregister (`docs/privacy/processing-register.md`): per verwerking het doel, de grondslag, de categorieën gegevens, de bewaartermijn en de ontvangers (AVG art. 30)
- [ ] 11.12 DPIA (`docs/privacy/dpia.md`) voor bijzondere persoonsgegevens, Dark Corner, minderjarigen (16–17), demografische uitsplitsingen, fraudesignalen en AI-moderatie. **Eigenaar laat toetsen**
- [ ] 11.13 Overzicht van verwerkers (hosting, Resend, Cloudflare/R2, Sentry, analytics, Mollie, Anthropic) met de status van de verwerkersovereenkomst en de doorgifte buiten de EU. **Eigenaar sluit de overeenkomsten af**
- [ ] 11.14 Bewaartermijnen per tabel met persoonsgegevens + automatische opschoon- en anonimiseringsjobs (BullMQ), met tests
  - *Notitie (fase-1-gate):* `AuditLog`-regels na **2 jaar** verwijderen (eigenaarsbesluit, register-regel 4). Stemmen houden na anonimiseren `snap*`-velden en `createdAt`; in kleine groepen kan dat herleidbaar zijn: in de DPIA behandelen (bijv. `createdAt` afronden op de dag, stem-id's nooit tonen) en door de eigenaar juridisch laten checken.
  - *Notitie (db-review 1.3, 20-11):* ook een job voor geüploade bestanden zonder eigenaar waar geen `Question`, `Option` of `Sponsor` meer naar verwijst (verlaten concepten, afgewezen vragen), inclusief het bestand in de opslag. `Group.avatarUrl` is een losse URL, dus groepsavatars matchen op `url`.
- [ ] 11.15 Datalekprocedure (`docs/privacy/datalek.md`): herkennen, vastleggen, binnen 72 uur melden bij de Autoriteit Persoonsgegevens indien nodig, gebruikers informeren
- [ ] 11.16 DSA: melden van illegale inhoud (notice-and-action), motivering bij verwijderen of beperken, een bezwaarroute, een contactpunt, en transparantie over moderatie en gesponsorde inhoud
- [ ] 11.17 Rechten van betrokkenen: inzage, correctie, verwijderen, beperking, bezwaar en overdraagbaarheid in de app of via een gedocumenteerde supportroute; afhandeling binnen een maand
- [ ] 11.18 **Juridische AVG-toets** van het geheel vóór de lancering (eigenaar, met een jurist of privacy-adviseur)

**Acceptatie:** een gebruiker kan zijn data exporteren en zijn account verwijderen, juridische pagina's staan online, de security-checklist is volledig afgevinkt en een restore is aantoonbaar getest.

---

## Fase 12 — Lancering

- [ ] 12.1 Hosting-keuze maken (zie Open vragen) en uitwerken: Dockerfiles (multi-stage) voor web en api, productie-compose of platformconfig
- [ ] 12.2 Staging-omgeving (zelfde setup, aparte db) + deploy-pipeline: `main` → staging automatisch, productie via handmatige promote/tag
- [ ] 12.3 Domeinen: `guesshive.com` live (HTTPS), `.net`, `.eu` en `.nl` als 301-redirects (`.nl` → `/nl`)
- [ ] 12.4 Productie-mail: Resend met SPF/DKIM/DMARC op het eigen domein
- [ ] 12.5 OAuth-apps in productie: Google Cloud Console en Apple Developer (eigenaar regelt de accounts)
- [ ] 12.6 Startcontent (concept door de agent, mag al eerder klaargezet worden): ±100 vragen (±50 lokaal NL/BE, ±50 globaal, over alle 10 categorieën, NL+EN), 10 lopende voorspellingen, vraag van de dag voor 2 weken vooruit, als `seed/launch-content.json` + import-script
- [ ] 12.6b **Eigenaar keurt de startcontent** (goedkeuren / aanpassen / schrappen) vóór de import in productie
- [ ] 12.7 Loadtest (k6): 500 gelijktijdige stemmers, p95 < 300 ms op stemmen en feed
- [ ] 12.8 Deploy-checklist + rollback-procedure in `docs/deploy.md`
- [ ] 12.9 Soft launch: vrienden en familie, feedbackformulier in de app, bugs oplossen
- [ ] 12.10 Publieke lancering NL

**Acceptatie:** GuessHive draait in productie op `guesshive.com`, met monitoring, back-ups, een geteste rollback en startcontent.

---

## Fase 13 — Verdienmodel (voorbereiden vóór lancering, aanzetten na groei)

**Vóór lancering:** verplaatst naar fase 1 en 11, zodat het in volgorde wordt gebouwd (alles achter feature-flags, standaard uit):
- [-] 13.1 Datamodel voor het verdienmodel: verplaatst naar 1.3
- [-] 13.2 Feature-flag-systeem: verplaatst naar 1.11
- [-] 13.3 Entitlements-laag: verplaatst naar 11.10

**Na groei (eigenaar zet aan):**
- [ ] 13.4 Betalen via de gekozen dienst (zie Open vragen): abonnement afsluiten, opzeggen, factuur, webhooks, proefperiode. Volgens de securityregels (webhook-handtekening controleren, idempotent)
- [ ] 13.5 Premium-functies: uitgebreide statistieken, meer en grotere groepen, eigen premium-badges (geen bij-onderdelen of kleuren: die speel je vrij). **Nooit** punten, ranglijsten, streaks of bevriezers
- [ ] 13.6 Embeds: in te sluiten poll-widget (iframe/script) per vraag, met een partner-sleutel, alleen geaggregeerde uitslagen boven de drempel, label "Geen representatieve peiling", link terug naar GuessHive. Nooit voor Dark Corner-, groeps- of gevoelige vragen tijdens verkiezingsstilte Stemmen in de embed: een tik opent de GuessHive-aanmelding, uitslag pas na de stem.
- [ ] 13.7 Inzichten voor partners: dashboard of export met geanonimiseerde trends per land, categorie en periode. Alleen totalen boven de drempel, nooit data uit de Dark Corner of privégroepen. Afspraken in de verwerkersovereenkomst en de privacyverklaring
- [ ] 13.8 Gesponsorde vragen: sponsorbeheer (admin), label "Gesponsord door …", moderatie, nooit politiek, Dark Corner of groepen, max 1 per 10 feed-items, uitslagrapport voor de sponsor (geaggregeerd)
- [ ] 13.9 Juridisch (eigenaar): voorwaarden voor premium (opzegtermijn, herroepingsrecht), partnercontract, reclameregels voor gesponsorde content

**Acceptatie:** premium, embeds en sponsoring werken achter vlaggen, geven nooit spelvoordeel en delen nooit individuele data.

---

## Backlog (na lancering, niet beginnen zonder akkoord)

- Realtime live-uitslagen (SSE of WebSocket) bij populaire vragen
- **AI-nieuwssuggesties** (besloten, eerste item na lancering): dagelijkse job per land met `localEnabled` leest koppen en links uit openbare RSS-feeds (bijv. NOS, VRT), Claude Haiku stelt 5–10 neutrale vragen voor (NL+EN), en die komen in de wachtrij voor ambassadeurs/admins. Nooit artikeltekst overnemen. Vereist een Anthropic API-account (eigenaar) en een kostenlimiet
- AI-vertaling van vragen (zodat lokale vragen ook voor anderen leesbaar zijn) en AI-moderatie
- Meer talen: DE, FR, ES (alleen vertalen dankzij de i18n-opzet)
- **Echte leeftijdsverificatie voor de Dark Corner** (besloten, gepland): via ID of bank (bijv. iDIN of een ID-verificatiedienst), ter vervanging van alleen de geboortedatum. Eigenaar kiest de provider (kosten per check)
- Toernooien/seizoenen voor voorspellingen (bijv. "EK-voorspelcompetitie")
- Publieke data-API / datasets voor journalisten (geaggregeerd)
- Native apps (Capacitor-wrapper rond de PWA, of native)
- Meerkeuze-voorspellingen met volledige kansverdeling over de opties
- Optie-suggesties door gebruikers ("Staat jouw antwoord er niet bij?")

---

## Datamodel (startpunt voor fase 1)

Richtlijn, geen keurslijf: aanpassen mag, maar dan ook hier bijwerken.

```
User            id, email, emailVerified, username (uniek, kleine letters), displayUsername (eigen schrijfwijze), avatarUrl,
                countryCode, regionCode?, birthDate? (alleen voor leeftijdsgroep en 18+-check), birthDateCorrectedAt?, gender?, votesPublicByDefault (default false),
                locale, timezone, role (USER|MODERATOR|ADMIN), trustScore, xp, level,
                winStreak, longestWinStreak, streakFreezes (0-2), lastStreakDate,
                darkCornerEnabled, darkCornerConfirmedAt?,
                termsAcceptedAt, termsVersion, ageConfirmedAt (16+-bevestiging),
                status (ACTIVE|SUSPENDED|BANNED), suspendedUntil?, profilePromptedAt? (6.9),
                profileVisibility (PUBLIC|PRIVATE), plan (FREE|PREMIUM), premiumUntil?, createdAt,
                deletedAt? (= start van 14 dagen bedenktijd; hard delete op deletedAt + 14 d)
UserInterest    userId + categoryId (PK)
NotificationPreference userId + type (PK), push (bool), inApp (bool)
FeatureFlag     key (PK), enabled, rules (json), updatedAt
AppSetting      key (PK), value (json), updatedById, updatedAt     (waarden binnen de grenzen uit het register in packages/shared, 1.12)
CommunityModerator userId (PK), status (ACTIVE|PAUSED|REVOKED), termsVersion, termsAcceptedAt, reviewedCount, agreedCount, createdAt
ModerationCase  id, targetType, targetId, trigger (AI_CHECK|REPORTS|SENSITIVE|DARK_CORNER), status (OPEN|KEPT|REMOVED),
                viewerCount?, reportCount?, decidedById?, decidedAt?, reasonCode?, statement? (DSA-motivering), createdAt
ModerationReview caseId + userId (PK), verdict (KEEP|REMOVE|UNSURE), reason?, createdAt
Group           id, name, avatarUrl?, description?, ownerId, maxMembers (default 25), seasonLengthMonths (1|3|6), seasonStartsAt, createdAt, deletedAt?
FraudSignal     id, userId, ipHash (gezouten), deviceHint, ipCountry, day, createdAt   (na 30 dagen verwijderd)
GroupMember     groupId + userId (PK), role (OWNER|ADMIN|MEMBER), points, joinedAt, consentAt, leftAt?
GroupInvite     id, groupId, code, createdById, expiresAt, revokedAt?
GroupStake      questionId + userId (PK), optionId?, amount, stakeNote?
GroupResolution questionId (PK), proposedOptionId, proposedById?, proposedAt, disputeUntil, status (PROPOSED|DISPUTED|FINAL|ANNULLED)
GroupDisputeVote questionId + userId (PK), optionId?, createdAt
Subscription    id, userId, provider, status (TRIAL|ACTIVE|CANCELED|PAST_DUE), plan, periodEnd, createdAt
Partner         id, name, kind (MEDIA|BRAND), contactEmail, createdAt
EmbedKey        id, partnerId, keyHash, allowedOrigins, revokedAt?
Sponsor         id, partnerId, name, logoAssetId?
MediaAsset      id, ownerId?, url, kind (QUESTION|OPTION|AVATAR|GROUP_AVATAR|SPONSOR_LOGO), altText (json nl/en),
                status (PENDING|APPROVED|REJECTED), moderationLabels (json), hash, createdAt
Account/Session/Verification   (tabellen van Better Auth)

Country         code (PK), names (json nl/en), localEnabled, localEnabledAt?
Region          code (PK), countryCode, names (json)
Category        id, slug, names (json), icon, sortOrder, sensitive (bool)
Ambassador      id, userId, countryCode, regionCode?, status (APPLIED|PROBATION|ACTIVE|REJECTED|REVOKED),
                motivation, appliedAt, decidedById?, decidedAt?, probationEndsAt?
ElectionBlackout id, countryCode, startsAt, endsAt, note, createdById?

Question        id, shortId, slug, type (POLL_SINGLE|POLL_MULTI|THIS_OR_THAT|
                PREDICTION_BINARY|PREDICTION_CHOICE), status (DRAFT|PENDING_REVIEW|
                OPEN|CLOSED|RESOLVED|ANNULLED|REJECTED|ARCHIVED),
                scope (GLOBAL|COUNTRY|REGION|GROUP), countryCode?, regionCode?, groupId? (verplicht bij GROUP),
                darkCorner (bool, default false), isDaily (bool, dagvoorspelling, 8.2c), sponsorId?,
                defaultLocale, authorId?, categoryId, maxChoices, allowVoteChange,
                imageAssetId?, opensAt, closesAt, resolvesAt?, resolvedOptionId?,
                resolutionSource?, resolutionNote?, resolvedAt?, resolvedById?,
                proposedOptionId?, proposedSource?, proposedAt? (9.1c), draftExpiresAt? (concept, 7 dagen),
                aiCheck (PASSED|FLAGGED|SKIPPED)?, aiCheckLabels (json)?,
                hiddenAt? (9.4), voteCount (denormalized), createdAt
QuestionTranslation  questionId + locale (PK), title, description?
DailyQuestion   date + scopeKey (PK; 'GLOBAL' of landcode), questionId, chosenById?, createdAt
Option          id, questionId, position, imageAssetId?
OptionTranslation    optionId + locale (PK), label

Vote            id, questionId, userId? (null na definitieve verwijdering, 11.2), isPublic (default false),
                countsFrom (timestamptz, 9.16), createdAt, updatedAt,
                snapCountry, snapRegion?, snapAgeBucket?, snapGender?
                UNIQUE(questionId, userId)
VoteChoice      voteId + optionId (PK)      1 rij bij POLL_SINGLE/THIS_OR_THAT, max. maxChoices bij POLL_MULTI
QuestionSkip    questionId + userId (PK), createdAt
Forecast        id, questionId, userId? (null na definitieve verwijdering, 11.2), optionId?, probability (1-99), isPublic (default false), updatedAt
                UNIQUE(questionId, userId)
ForecastHistory id, forecastId, optionId?, probability, createdAt
CrowdSnapshot   questionId, optionId?, probability, forecasterCount, takenAt
PredictionScore questionId + userId (PK), brier, crowdBrier, points, computedAt

ResultAggregate questionId, optionId, dimension (ALL|COUNTRY|REGION|AGE|GENDER),
                dimensionValue, count       PK(questionId, optionId, dimension, dimensionValue)

Follow          followerId + followeeId (PK), createdAt
Agreement       userAId + userBId (PK), sharedCount, agreeCount, updatedAt
Comment         id, questionId, userId?, parentId?, body, showChoice (bool, default false), status, createdAt, editedAt?, deletedAt?
Reaction        id, userId, targetType (QUESTION|COMMENT), targetId, emoji
Notification    id, userId, type, payload (json), readAt?, createdAt
PushSubscription id, userId, endpoint, keys (json), createdAt

Badge           id, slug, names (json), descriptions (json), icon, title (json nl/en)?, exclusiveTo (NONE|WACHTBIJ|PREMIUM)
UserCustomization userId (PK), mascotLook (json)?, mascotName?, useOwnBee, useBeeAsAvatar, accent, startTab, hiddenCategoryIds,
                textSize, compactCards, celebrations (json), featuredBadgeIds, titleBadgeId?, updatedAt
MascotItem      id, slot (BODY|EYES|NOSE|EARS|HAIR|BEARD|OUTFIT|ACCESSORY|ACCENT), key, unlock (FREE|LEVEL|BADGE), unlockValue?, sortOrder
SeasonalMascot  id, name, look (json), countryCode?, startsAt, endsAt, createdById?, createdAt
UserBadge       userId + badgeId (PK), awardedAt
XpEvent         id, userId, type, amount, refId?, createdAt
Invite          id, inviterId, code, usedById?, usedAt?

Report          id, reporterId?, targetType, targetId, reason, status, handledById?, createdAt
AuditLog        id, actorId, action, targetType, targetId, meta (json), createdAt
```

Account definitief verwijderen (eigenaar, 20-11-2026): `authorId`, `userId` (Comment), `proposedById`, `reporterId`, `MediaAsset.ownerId` en `createdById` (ElectionBlackout, SeasonalMascot) worden leeg (`ON DELETE SET NULL`), net als `Vote.userId` en `Forecast.userId`. Taak 11.2 wist eerst de reactietekst (een CHECK dwingt dat af), verwijdert de eigen avatar-bestanden en zet elke groep (ook verwijderde) over naar het langstzittende lid (vroegste `joinedAt`, niet vertrokken en zelf niet in bedenktijd, rol `OWNER` in dezelfde transactie), of verwijdert de groep als er niemand meer is; `Group.ownerId` heeft geen ON DELETE-actie, dus een vergeten groep blokkeert het verwijderen. `username` is altijd `lower(displayUsername)`, en `displayUsername` bevat alleen `A–Z a–z 0–9 _ .` (beide CHECK in de migratie).

Belangrijke indexen: `Question(status, scope, countryCode, opensAt)`, `Question(categoryId, status)`, `Question(groupId)`, `Question(darkCorner, status)`, `Question(isDaily, resolvesAt)`, `Vote(questionId)`, `Vote(userId)`, `Forecast(questionId)`, `Comment(questionId, createdAt)`, `Notification(userId, readAt)`, plus full-text index op `QuestionTranslation(title)` per taal.

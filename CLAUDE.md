# Julklappskampen

Statisk webbapp (Vite + TypeScript, PeerJS). Spelledarens mobil är navet och äger speltillståndet.

## Inga spoilers (viktigast)

Ägaren till repot är spelledare men tävlar också.

- Skriv aldrig ut frågor eller svar i chatt, planer, commits, loggar, testutskrifter eller skärmdumpar. Hänvisa till id, till exempel `q07`.
- Frågebanken `src/questions/bank.data.ts` är base64 (`text|enhet|svar`, UTF-8). Lägg aldrig till klartext och avkoda den aldrig till skärmen. Skript som kontrollerar banken skriver bara ut id och OK/FEL.
- Använd bara låtsasfrågorna i `src/questions/practice.ts` (provläge) i tester, demos och skärmdumpar.
- Spelledarens skärm ritas från samma filtrerade vy som gästernas (`src/game/view.ts`). Svar och andras gissningar får inte finnas i vyn före fasen `reveal`. Det testas i `tests/unit/state.test.ts`.
- Det sparade speltillståndet innehåller bara fråge-id:n, aldrig text eller svar.
- Wifi-uppgifter ligger bara i spelledarens localStorage. De får aldrig hamna i vyer, meddelanden, URL:er eller loggar.

## Kommandon

- `npm run dev`, `npm run build`, `npm test`, `npm run test:e2e`
- `npx playwright test -c playwright.live.config.ts` provspelar den publicerade sidan (körs i CI efter publicering)
- Push till `main` publicerar via `.github/workflows/deploy.yml`.

## Var saker finns

- `src/game/` ren logik utan DOM: vinnare per omgång, utslagning, faser, vyer
- `src/net/` värd- och gästsession, protokoll, återanslutning. Direkt via PeerJS, annars krypterat via publika MQTT-servrar (`relay.ts`)
- `src/questions/` kodad bank, urval, låtsasfrågor
- `src/ui/` en modul per skärm
- `src/fx/` snö, konfetti, ljud, vibration

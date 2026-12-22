# Julklappskampen

En webbapp för mobilen som avgör turordningen i julklappsutlottningen. Alla gissar på en sifferfråga. Den som är närmast vinner omgången, hämtar en klapp och är ute. Resten kör vidare tills alla har fått en klapp.

**Spela:** https://johanpearson.github.io/julklappskampen/

## Så spelar ni

1. Spelledaren öppnar sidan, skriver sitt namn och trycker **Skapa spel**.
2. Övriga skannar QR-koden, skriver sitt namn och trycker **Gå med i spelet**.
3. Spelledaren trycker **Starta spelet**.
4. Vinnaren hämtar sin klapp och trycker **Jag har valt!** (spelledaren kan också gå vidare). Den sista som är kvar får den sista klappen utan fråga.

Mobildata eller wifi går lika bra. Strular det ena, byt till det andra och ladda om sidan.

Utan nätverk: lägg till alla under **Lägg till spelare utan mobil** och skicka runt en telefon.

Testa gärna först med **Prova i provläge**. Då används låtsasfrågor och de riktiga sparas.

## Utveckla

```
npm ci
npm run dev        # lokal server
npm test           # spellogik (Vitest)
npm run test:e2e   # hela spelet i fyra webbläsare mot lokal PeerServer (Playwright)
npm run build      # typkontroll och bygge
```

Varje push till `main` testas, byggs och publiceras på GitHub Pages.

Frågebanken är kodad med flit. Läs `CLAUDE.md` innan du rör den.

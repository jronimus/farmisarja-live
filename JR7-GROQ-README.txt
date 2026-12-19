JR7-Bot päivitys

Pura ZIP Farmisarja-projektin juureen ja korvaa mukana olevat tiedostot. Muut tiedostot säilyvät.
PowerShell projektin juuressa:
  npx wrangler secret put GROQ_API_KEY
  npm test
  npm run worker:check
  npx wrangler deploy

Luo avain https://console.groq.com/keys (Free-tili, ei maksutapaa). Älä lähetä avainta chattiin.
AI_PROVIDER=groq estää maksullisen Claude-fallbackin. Vanhan Anthropic-avaimen voi halutessaan poistaa Cloudflaresta erikseen.
Botin nykyinen Cloudflare-hostaus, komennot ja 40 kysymyksen päiväkatto säilyvät. Ei uusia käyttöliittymiä.
Muisti on edelleen käyttäjä- ja aihekohtainen, 24 h, enintään 8 kierrosta (merkkiraja voi lyhentää).
Ennakon hintaennuste käyttää samaa priceChanges-logiikkaa kuin sivusto. Muut vinkit perustuvat FPL:n dataan, eivät kaikkiin sivun ennakkokortteihin yksi yhteen. Julkaistut joukkueet eivät näytä salaisia tulevia siirtoja. Uutiset käyttävät nykyisiä lähteitä, ei Clauden maksullista verkkohakua.
Tarkistettu TypeScript-syntaksi; koko testisarjaa ja oikeaa API-kutsua ei ajettu tässä ympäristössä. Aja yllä olevat tarkistukset ennen julkaisua.

# Učimo zajedno: probni učenički portal
Ovo je priprema za testiranje s izmišljenim računima. Nije aktivirana i nije povezana s javnim indeksom GitHub Pagesa. Postojeće stranice i Firebase projekt Mezopotamije ne mijenjaju se.

## Što radi kada je postavljeno
- Nastavnik na /nastavnik.html otvara prijave pojedinom razredu na 90 minuta i izdaje jednokratni kod za prvu registraciju. Učenik unosi ime, prezime i bira razred (5.a – 8.b).
- Za kasniju prijavu učenik bira razred i upisuje svoj četveroznamenkasti PIN. Spremanje vježbe Digitalna avantura potvrđuje se tek nakon potvrde Firestorea. Sukob verzija ne prepisuje noviji napredak.
- Učenik može zatražiti novi PIN. Nastavnik provjeri identitet prije klika „Novi PIN”, a onda ga privatno prenese učeniku. Novi PIN zadržava račun i napredak, ali poništava stare prijave i PIN.
- PIN je predviđen samo za kratki otvoreni termin vježbe. Ovo nije rješenje za službeno ocjenjivanje ni trajni pristup od kuće.

## Odvojeni Firebase projekt za test
GitHub Pages poslužuje statičke datoteke. API i spremanje zahtijevaju odvojeni projekt s Firestoreom, Firebase Hostingom i Cloud Functions. Dopuštenje škole, odabrana regija i politika brisanja učeničkih podataka moraju biti riješeni prije uporabe stvarnih podataka. Najprije isključivo izmišljeni računi.

1. Napravi ili odaberi **odvojeni probni** Firebase projekt i Firestore bazu. Ne koristi postojeći projekt Mezopotamije: ovdje su pravila Firestorea namjerno zatvorena za sve klijentske pristupe.
2. Aktiviranje Cloud Functions zahtijeva Blaze. Ne aktivirati naplatu, mijenjati postojeće resurse ni primati stvarne podatke bez odobrenja vlasnika projekta.
3. U ovoj mapi pokreni `npm --prefix functions install`. Firebase CLI mora biti prijavljen kao ovlašteni vlasnik projekta.
4. Odredi dva zasebna, snažna i jedinstvena ključa; unesi ih privatno kroz upite `firebase functions:secrets:set PORTAL_SECRET --project ID_PROJEKTA` i `firebase functions:secrets:set PORTAL_TEACHER_KEY --project ID_PROJEKTA`. Ne objavljuj ih u GitHubu, konfiguraciji preglednika ni porukama. PORTAL_SECRET ne rotirati bez zasebne migracije PIN-ova.
5. Tek uz odobrenje koristi `firebase deploy --only firestore:rules,functions:portalApi,hosting --project ID_PROJEKTA`. Za testiranje prije javnog, dugotrajnog rada obavezno provjeriti izolaciju računa, ograničenja pokušaja, zahtjeve za novi PIN, nastavak nakon promjene uređaja i zatvaranje prijave. Postaviti proračunske alarme i pravila isteka/brisanja privremenih Firestore zapisa za pozivnice, sesije i ograničenja. Funkcije već programatski provjeravaju istjecanje.
6. Kad test prođe, iz postojeće naslovnice GitHub Pagesa dodati poveznicu za „Učenički portal” na provjerenu adresu Firebase Hostinga. Nemoj preusmjeravati postojeći listić Digitalna avantura dok se pilot ne potvrdi. Ostale listiće prilagođavati zasebno.

Napomena: zapisi spremljeni samo u starom pregledniku ili lokalnoj probi ne uvoze se automatski. Klijentski bodovi iz vježbe nisu službena ocjena.

# UsedParts

Διαχειριστικό για μεταχειρισμένα ανταλλακτικά: ένα όχημα μπαίνει με VIN (ή με επιλογή μάρκα → μοντέλο → τύπος), το API επιστρέφει κατηγορίες και γνήσιους κωδικούς, και ο χρήστης επιλέγει κατηγορίες για να «σπάσει» το όχημα σε καταχωρήσεις. Οι τίτλοι βγαίνουν από πρότυπα, και κάθε καταχώρηση έχει φωτογραφίες, τιμή και κατάσταση.

- **Server**: Node 20+ / Express / Mongoose (`server/`)
- **Client**: React 19 + Vite (`client/`), το build του σερβίρεται από τον ίδιο Node server
- **DB**: MongoDB (`usedparts`)

## Δομή

```
server/
  index.js            express app, σερβίρει api + client/dist + uploads
  env.js              chdir στη ρίζα + .env (φορτώνεται πρώτο)
  models/             Vehicle, Part, TitleTemplate, Counter (SKU)
  routes/             catalog, vehicles, parts, templates, export
  providers/          εξωτερικό API κατηγοριών/VIN (index.js = διεπαφή, mock.js = ψεύτικα δεδομένα, proparts.js = ProParts)
  lib/title.js        render προτύπων τίτλου {category} {make} ...
client/src/
  pages/              Vehicles, NewVehicle, VehicleDetail, Parts, PartEdit, Templates, Login
  components/         CategoryTree, PartsTable
uploads/              φωτογραφίες (εκτός git)
```

## Τοπικά

```powershell
copy .env.example .env      # και συμπλήρωσε τιμές
npm install
npm run build               # χτίζει το client
npm start                   # http://localhost:3000
```

Για ανάπτυξη με hot reload: `npm run dev` (server :3000) και `npm run dev:client` (Vite :5173, κάνει proxy το /api).

## Plesk (Node.js extension)

1. Domain → **Node.js**: Application root = φάκελος του project, Document root = `client/dist`, Application startup file = `server/index.js`, Node 20+.
2. Βάλε τις μεταβλητές του `.env.example` στα Custom environment variables (ή ανέβασε `.env` στη ρίζα).
3. **NPM install**, και μετά **Run script → `build`**.
4. Restart App.

Το `uploads/` πρέπει να είναι εγγράψιμο και να μένει μεταξύ των deploy.

## API (σύνοψη)

| Method | Path | |
|---|---|---|
| POST | `/api/auth/login` | `{username,password}` → JWT |
| GET | `/api/catalog/vin/:vin/check` | δωρεάν έλεγχος: μπορεί να ταυτοποιηθεί το VIN; (+ αν υπάρχει ήδη στη βάση) |
| GET | `/api/catalog/makes`, `/makes/:id/models`, `/models/:id/types` | επιλογή οχήματος χωρίς VIN |
| GET/POST | `/api/vehicles` | λίστα / δημιουργία (`{vin}` ή `{vehicleId}`) |
| GET | `/api/vehicles/:id/categories` | δέντρο κατηγοριών (cache στο όχημα, `?refresh=1`) |
| GET | `/api/vehicles/:id/catalog/:kind` | δέντρο `oe` ή `tecdoc` με κωδικούς (κατάσταση `none`/`loading`/`ready`/`error`) |
| POST | `/api/vehicles/:id/catalog/:kind/load` | φόρτωση στο παρασκήνιο από τον provider (`{refresh:true}` για νέα) |
| POST | `/api/vehicles/:id/parts` | μαζική δημιουργία από `{categories:[{id,name,path}], templateId, price, status}` |
| GET/PATCH/DELETE | `/api/parts/:id` | |
| PATCH | `/api/parts/bulk` | `{ids, set:{status,price,channels}}` |
| POST | `/api/parts/:id/photos` | multipart `photos[]` |
| GET | `/api/export/cargr.xml?key=EXPORT_KEY` | feed (ενδεικτική δομή μέχρι να έρθει το spec του Car.gr) |

## Σύνδεση πραγματικού API

Φτιάχνεις `server/providers/<name>.js` με τις μεθόδους που περιγράφει το `providers/index.js`, το δηλώνεις εκεί και ορίζεις `CATALOG_PROVIDER=<name>`.

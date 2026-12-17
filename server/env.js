// Φορτώνεται ΠΡΩΤΟ: σταθερό working dir (ρίζα project) και .env, ανεξάρτητα από το πού ξεκινά το Plesk/Passenger.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
dotenv.config({ path: path.join(ROOT, '.env') });

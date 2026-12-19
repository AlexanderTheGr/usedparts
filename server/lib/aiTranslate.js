// Μετάφραση με AI (Claude API) των νέων κειμένων «προς μετάφραση» (el κενό) ενός είδους.
// Τρέχει στο παρασκήνιο του server· ένα job τη φορά. Το αποτέλεσμα γράφεται ως πρόταση (aiEl + el, reviewed: false)
// και θέλει έγκριση για να εμφανιστεί στην εφαρμογή.
import Anthropic from '@anthropic-ai/sdk';
import Translation from '../models/Translation.js';
import { invalidateTranslations } from './i18n.js';

const MODEL = process.env.TRANSLATE_MODEL || 'claude-opus-5-5';
const EFFORT = process.env.TRANSLATE_EFFORT || 'medium';
const PRICE = { in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5 }; // $ ανά 1M tokens
const BATCH = 100;
const MAX_PER_RUN = 3000;

const CONTEXT = `Είσαι επαγγελματίας μεταφραστής τεχνικής ορολογίας αυτοκινήτου από τα γερμανικά στα ελληνικά.
Τα κείμενα προέρχονται από γερμανικό κατάλογο γνήσιων ανταλλακτικών (ProDevelop / CarKit24).
Η μετάφραση θα εμφανίζεται σε ελληνική εφαρμογή διαχείρισης μεταχειρισμένων ανταλλακτικών
(μάντρα / ανακύκλωση οχημάτων) και στους τίτλους αγγελιών πώλησης.

Κανόνες:
- Χρησιμοποίησε την ορολογία που χρησιμοποιεί η ελληνική αγορά ανταλλακτικών και τα συνεργεία,
  όχι κατά λέξη μετάφραση. Π.χ. «Stoßfänger» → «προφυλακτήρας», «Anlasser» → «μίζα».
- Σύντομο ύφος τίτλου καταλόγου, χωρίς άρθρα, με κεφαλαίο μόνο το πρώτο γράμμα.
- Πλευρές και θέσεις: links → αριστερό/ή, rechts → δεξί/ά, vorne → εμπρός, hinten → πίσω,
  oben → πάνω, unten → κάτω, innen → εσωτερικό/ή, außen → εξωτερικό/ή (με σωστό γένος).
- Κράτα αμετάφραστους κωδικούς, αριθμούς, μονάδες και συντομογραφίες (π.χ. ABS, ESP, LED, 12V, M8).
- Αν το κείμενο είναι ήδη αριθμός ή κωδικός, ή όνομα εμπορικής έκδοσης/χρώματος, επέστρεψέ το ως έχει.`;

const TASK = {
  article: 'Τα κείμενα είναι ονόματα ειδών ανταλλακτικών και κατηγοριών καταλόγου. Μετάφρασε κάθε de σε φυσικό ελληνικό τίτλο ανταλλακτικού. Οι γερμανικές σύνθετες λέξεις αναλύονται στα μέρη τους (π.χ. «Hinterachsträger» → «Γέφυρα πίσω άξονα»).',
  group: 'Τα κείμενα είναι ονόματα σχεδιαγραμμάτων / ομάδων καταλόγου (π.χ. «Vorderwagen außen», «Armaturenbrett»). Μετάφρασε σε σύντομο ελληνικό τίτλο ενότητας.',
  equipment: 'Τα κείμενα είναι στοιχεία εξοπλισμού οχήματος και οι κατηγορίες τους (π.χ. «Klimaanlage» → «Κλιματισμός», «Sicherheit» → «Ασφάλεια», «Lackfarbe» → «Χρώμα βαφής»), όπως εμφανίζονται στην καρτέλα εξοπλισμού ενός αυτοκινήτου. Μετάφρασε με τους όρους που χρησιμοποιούν οι ελληνικές αγγελίες αυτοκινήτων.',
};
export const AI_KINDS = Object.keys(TASK);

let job = null; // { kind, running, done, total, cost, error, startedAt, finishedAt }
export const jobStatus = () => job;

export function startAiTranslate(kind) {
  if (!TASK[kind]) throw Object.assign(new Error(`Δεν υποστηρίζεται μετάφραση με AI για «${kind}»`), { status: 400 });
  if (!process.env.ANTHROPIC_API_KEY) throw Object.assign(new Error('Λείπει το ANTHROPIC_API_KEY από το .env'), { status: 501 });
  if (job?.running) throw Object.assign(new Error('Τρέχει ήδη μετάφραση· περίμενε να τελειώσει.'), { status: 409 });
  job = { kind, running: true, done: 0, total: 0, cost: 0, error: null, startedAt: new Date() };
  run(job).catch((e) => { job.error = e.message; }).finally(() => { job.running = false; job.finishedAt = new Date(); invalidateTranslations(); });
  return job;
}

async function run(j) {
  const todo = await Translation.find({ kind: j.kind, el: { $in: ['', null] } }, { de: 1, count: 1 }).sort({ count: -1 }).limit(MAX_PER_RUN).lean();
  j.total = todo.length;
  if (!todo.length) return;
  const gl = await Translation.find({ kind: 'term', el: { $nin: ['', null] } }, { _id: 0, de: 1, el: 1 }).sort({ count: -1 }).lean();
  const system = `${CONTEXT}

Γλωσσάρι που ΠΡΕΠΕΙ να ακολουθείς για συνέπεια (γερμανικός όρος = ελληνική απόδοση):
${gl.map((g) => `${g.de} = ${g.el}`).join('\n')}

Εργασία: θα λάβεις JSON με λίστα { i, de }. ${TASK[j.kind]}
Επέστρεψε ένα στοιχείο για κάθε i.`;
  const schema = {
    type: 'object',
    properties: { items: { type: 'array', items: { type: 'object', properties: { i: { type: 'integer' }, el: { type: 'string' } }, required: ['i', 'el'], additionalProperties: false } } },
    required: ['items'],
    additionalProperties: false,
  };
  const client = new Anthropic();
  for (let s = 0; s < todo.length; s += BATCH) {
    const chunk = todo.slice(s, s + BATCH);
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: EFFORT, format: { type: 'json_schema', schema } },
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: JSON.stringify({ names: chunk.map((c, k) => ({ i: k, de: c.de })) }) }],
    });
    const u = res.usage || {};
    j.cost += ((u.input_tokens || 0) * PRICE.in + (u.output_tokens || 0) * PRICE.out
      + (u.cache_read_input_tokens || 0) * PRICE.cacheRead + (u.cache_creation_input_tokens || 0) * PRICE.cacheWrite) / 1e6;
    if (res.stop_reason === 'refusal') throw new Error('Το μοντέλο αρνήθηκε την παρτίδα.');
    if (res.stop_reason === 'max_tokens') throw new Error('Η απάντηση κόπηκε (max_tokens).');
    const { items } = JSON.parse(res.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
    const byI = new Map(items.map((x) => [x.i, String(x.el || '').trim().slice(0, 300)]));
    const ops = chunk.map((c, k) => byI.get(k) && ({
      updateOne: {
        // μόνο αν είναι ακόμα αμετάφραστο (ο χρήστης μπορεί να έγραψε δική του στο μεταξύ)
        filter: { _id: c._id, el: { $in: ['', null] } },
        update: { $set: { el: byI.get(k), aiEl: byI.get(k), source: 'ai', model: MODEL } },
      },
    })).filter(Boolean);
    if (ops.length) await Translation.bulkWrite(ops, { ordered: false });
    j.done = Math.min(s + BATCH, todo.length);
  }
}

import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

const KINDS = [
  { key: 'term', label: 'Γλωσσάρι' },
  { key: 'article', label: 'Ονόματα ειδών' },
  { key: 'group', label: 'Ομάδες / σχέδια' },
  { key: 'equipment', label: 'Εξοπλισμός' },
];
const STATUSES = [
  { key: 'all', label: 'Όλες' },
  { key: 'new', label: 'Νέες (χωρίς μετάφραση)' },
  { key: 'pending', label: 'Προς έλεγχο' },
  { key: 'reviewed', label: 'Ελεγμένες' },
  { key: 'manual', label: 'Διορθωμένες' },
];

function Copy({ text }) {
  const [ok, setOk] = useState(false);
  const copy = async (e) => {
    e.stopPropagation();
    try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1200); } catch { /* ignore */ }
  };
  return <button className="tr-copy" title="Αντιγραφή" onClick={copy}>{ok ? '✓' : '⧉'}</button>;
}

function Row({ t, onSaved }) {
  const [val, setVal] = useState(t.el);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { setVal(t.el); }, [t.el]);

  const save = async (el, reviewed = true) => {
    setBusy(true); setErr('');
    try { onSaved(await api(`/translations/${t._id}`, { method: 'PATCH', body: { el, reviewed } })); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const choose = (s) => { setVal(s); save(s); };
  const dirty = val.trim() !== t.el;
  const options = [t.aiEl, ...(t.alt || [])].filter((s, i, a) => s && a.indexOf(s) === i);

  return (
    <tr className={t.reviewed ? 'tr-ok' : !t.el ? 'tr-newrow' : ''}>
      <td>
        <div className="tr-de">{t.de} <Copy text={t.de} /></div>
        {t.example && t.example !== t.de && <div className="muted tr-ex">π.χ. {t.example}</div>}
      </td>
      <td>
        <div className="tr-opts">
          {options.map((s, i) => (
            <span key={s} className={`tr-chip${s === t.el ? ' on' : ''}${i === 0 ? ' ai' : ''}`} title={i === 0 ? 'Πρόταση AI — κλικ για επιλογή' : 'Εναλλακτική — κλικ για επιλογή'} onClick={() => choose(s)}>
              {s}<Copy text={s} />
            </span>
          ))}
        </div>
        {t.note && <div className="muted tr-ex">{t.note}</div>}
      </td>
      <td>
        <input
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && val.trim()) save(val.trim()); if (e.key === 'Escape') setVal(t.el); }}
          className={dirty ? 'tr-dirty' : ''}
        />
        {err && <div className="tr-err">{err}</div>}
        {t.source === 'manual' && <div className="muted tr-ex">διορθωμένη (AI: {t.aiEl})</div>}
      </td>
      <td className="tr-act">
        {dirty
          ? <button className="btn primary" disabled={busy || !val.trim()} onClick={() => save(val.trim())}>Αποθήκευση</button>
          : t.reviewed
            ? <button className="btn" disabled={busy} onClick={() => save(t.el, false)} title="Επαναφορά σε «προς έλεγχο»">✓ Ελεγμένη</button>
            : !t.el
              ? <span className="muted small">νέα — γράψε μετάφραση<br />ή «Μετάφραση με AI»</span>
              : <button className="btn primary" disabled={busy} onClick={() => save(t.el)}>Έγκριση</button>}
      </td>
    </tr>
  );
}

export default function Translations() {
  const [kind, setKind] = useState('term');
  const [status, setStatus] = useState('pending');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, limit: 50, kinds: {} });
  const [loading, setLoading] = useState(false);
  const [bulk, setBulk] = useState(null); // { ids, approved } τελευταίας μαζικής έγκρισης, για αναίρεση
  const [bulkBusy, setBulkBusy] = useState(false);
  const [job, setJob] = useState(null);
  const top = useRef(null);

  const load = () => {
    setLoading(true);
    const p = new URLSearchParams({ kind, status, q, page, limit: 50 });
    api(`/translations?${p}`).then((d) => { setData(d); setJob(d.job); }).finally(() => setLoading(false));
  };
  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [kind, status, q, page]);
  useEffect(() => { setPage(1); }, [kind, status, q]);

  const onSaved = (t) => setData((d) => {
    const prev = d.items.find((x) => x._id === t._id);
    const delta = Number(t.reviewed) - Number(Boolean(prev?.reviewed));
    const kk = d.kinds[t.kind] || { total: 0, reviewed: 0 };
    return {
      ...d,
      items: d.items.map((x) => (x._id === t._id ? t : x)),
      approvable: Math.max(0, (d.approvable || 0) - delta),
      kinds: { ...d.kinds, [t.kind]: { ...kk, reviewed: kk.reviewed + delta } },
    };
  });

  const approveAll = async () => {
    const n = data.approvable || 0;
    if (!n || !confirm(`Έγκριση ${n} μεταφράσεων${q ? ` που ταιριάζουν στο «${q}»` : ''}, σε όλες τις σελίδες, με την τελική μετάφραση όπως είναι;`)) return;
    setBulkBusy(true);
    try { setBulk(await api('/translations/approve-all', { method: 'POST', body: { kind, status, q } })); load(); }
    catch (e) { alert(e.message); }
    setBulkBusy(false);
  };
  const undoBulk = async () => {
    setBulkBusy(true);
    try { await api('/translations/unapprove', { method: 'POST', body: { ids: bulk.ids } }); setBulk(null); load(); }
    catch (e) { alert(e.message); }
    setBulkBusy(false);
  };

  // Μετάφραση με AI των νέων λέξεων του είδους· ανανέωση κατάστασης όσο τρέχει
  useEffect(() => {
    if (!job?.running) return undefined;
    const t = setInterval(() => api('/translations/ai-translate').then((r) => {
      setJob(r.job);
      if (!r.job?.running) load();
    }), 3000);
    return () => clearInterval(t);
  }, [job?.running]);
  const aiTranslate = async () => {
    const n = data.kinds[kind]?.untranslated || 0;
    const label = KINDS.find((x) => x.key === kind)?.label;
    const est = Math.max(0.05, n * 0.001).toFixed(2);
    if (!n || !confirm('Μετάφραση με AI ' + n + ' νέων λέξεων («' + label + '»);\n\nΚόστος περίπου $' + est + ' (Claude API). Οι μεταφράσεις μπαίνουν «προς έλεγχο» και θέλουν έγκριση.')) return;
    try { setJob((await api('/translations/ai-translate', { method: 'POST', body: { kind } })).job); } catch (e) { alert(e.message); }
  };
  const money = (x) => '$' + Number(x || 0).toFixed(2);

  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  const k = data.kinds[kind] || { total: 0, reviewed: 0, untranslated: 0 };
  const go = (n) => { setPage(n); top.current?.scrollIntoView({ behavior: 'smooth' }); };

  return (
    <>
      <h1 ref={top}>Μεταφράσεις</h1>
      <p className="muted">Κάντε κλικ σε πρόταση ή εναλλακτική για να την επιλέξετε, ή γράψτε δική σας και πατήστε Enter. Το ⧉ αντιγράφει το κείμενο.</p>
      <div className="tabs">
        {KINDS.map((x) => (
          <button key={x.key} className={kind === x.key ? 'on' : ''} onClick={() => setKind(x.key)}>
            {x.label}<span className="cnt">{data.kinds[x.key]?.total || 0}</span>
            {data.kinds[x.key]?.untranslated > 0 && <span className="tr-tab-new" title="Νέες χωρίς μετάφραση">{data.kinds[x.key].untranslated} νέες</span>}
          </button>
        ))}
      </div>
      <div className="row tr-bar">
        <input placeholder="Αναζήτηση (γερμανικά ή ελληνικά)…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <span className="muted">Ελεγμένες: <b>{k.reviewed}</b> / {k.total}</span>
        <div className="tr-prog"><div style={{ width: `${k.total ? (100 * k.reviewed) / k.total : 0}%` }} /></div>
        <button className="btn primary" disabled={bulkBusy || !data.approvable} onClick={approveAll} title="Εγκρίνει όλες τις μη ελεγμένες που ταιριάζουν στα φίλτρα, σε όλες τις σελίδες">
          ✓ Έγκριση όλων{data.approvable ? ` (${data.approvable})` : ''}
        </button>
      </div>
      {(k.untranslated > 0 || (job && job.kind === kind)) && (data.aiKinds || []).includes(kind) && (
        <div className="tr-ai">
          {job?.running && job.kind === kind
            ? <span>Μετάφραση με AI… <b>{job.done}</b> / {job.total} · κόστος ≈ {money(job.cost)}</span>
            : <>
                {k.untranslated > 0 && <span><b>{k.untranslated}</b> νέες λέξεις χωρίς μετάφραση.</span>}
                {job && job.kind === kind && !job.running && (job.error
                  ? <span className="error">Σφάλμα: {job.error}</span>
                  : <span className="muted">Τελευταία μετάφραση: {job.done} λέξεις · {money(job.cost)}</span>)}
                {k.untranslated > 0 && <button className="btn primary" disabled={job?.running} onClick={aiTranslate}>Μετάφραση με AI</button>}
                {k.untranslated > 0 && status !== 'new' && <button className="link" onClick={() => setStatus('new')}>Προβολή νέων</button>}
              </>}
          {job?.running && job.kind !== kind && <span className="muted">Τρέχει μετάφραση σε άλλη καρτέλα…</span>}
        </div>
      )}
      {bulk && (
        <div className="notice row">
          Εγκρίθηκαν {bulk.approved} μεταφράσεις.
          {bulk.approved > 0 && <button className="link" disabled={bulkBusy} onClick={undoBulk}>Αναίρεση</button>}
          <button className="link" style={{ marginLeft: 'auto' }} onClick={() => setBulk(null)}>✕</button>
        </div>
      )}

      {!loading && !data.items.length
        ? <div className="card muted">{k.total ? 'Δεν βρέθηκαν εγγραφές με αυτά τα φίλτρα.' : 'Δεν υπάρχουν ακόμα μεταφράσεις σε αυτή την κατηγορία.'}</div>
        : (
          <table className="tr-table">
            <thead><tr><th style={{ width: '24%' }}>Γερμανικά</th><th>Πρόταση AI / εναλλακτικές</th><th style={{ width: '28%' }}>Τελική μετάφραση</th><th style={{ width: 130 }}></th></tr></thead>
            <tbody>{data.items.map((t) => <Row key={t._id} t={t} onSaved={onSaved} />)}</tbody>
          </table>
        )}

      {pages > 1 && (
        <div className="row tr-pager">
          <button className="btn" disabled={page <= 1} onClick={() => go(page - 1)}>‹ Προηγούμενη</button>
          <span className="muted">Σελίδα {page} / {pages} · {data.total} εγγραφές</span>
          <button className="btn" disabled={page >= pages} onClick={() => go(page + 1)}>Επόμενη ›</button>
        </div>
      )}
    </>
  );
}

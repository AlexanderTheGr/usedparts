import { Router } from 'express';
import Part from '../models/Part.js';
import { ah } from '../lib/async.js';

const r = Router();
const esc = (s) => String(s ?? '').replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));

/**
 * Feed XML για Car.gr.
 * ΠΡΟΣΟΧΗ: η δομή εδώ είναι ενδεικτική. Θα την προσαρμόσουμε στο επίσημο
 * spec του Car.gr (πεδία, κατηγορίες, κωδικοί μάρκας/μοντέλου) όταν το έχουμε.
 */
r.get('/cargr.xml', ah(async (req, res) => {
  if (!process.env.EXPORT_KEY || req.query.key !== process.env.EXPORT_KEY) return res.status(403).send('Forbidden');
  const base = (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
  const parts = await Part.find({ status: 'active', 'channels.cargr': true }).populate('vehicle').lean();
  const items = parts.map((p) => {
    const v = p.vehicle || {};
    const photos = (p.photos || []).sort((a, b) => a.order - b.order).map((ph) => `      <image>${esc(`${base}/uploads/${ph.file}`)}</image>`).join('\n');
    return `  <ad>
    <id>${esc(p.sku)}</id>
    <title>${esc(p.title)}</title>
    <description>${esc(p.description)}</description>
    <category>${esc(p.categoryName)}</category>
    <price>${p.price ?? ''}</price>
    <condition>${esc(p.condition)}</condition>
    <part_number>${esc((p.oemCodes || []).join(','))}</part_number>
    <make>${esc(v.make)}</make>
    <model>${esc(v.model)}</model>
    <year>${esc(v.year || v.yearFrom)}</year>
    <engine>${esc(v.engine)}</engine>
    <images>
${photos}
    </images>
  </ad>`;
  });
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<ads>\n${items.join('\n')}\n</ads>\n`);
}));

export default r;

import { Router } from 'express';
import TitleTemplate from '../models/TitleTemplate.js';
import { buildContext, renderPattern } from '../lib/title.js';
import { ah } from '../lib/async.js';

const r = Router();

r.get('/', ah(async (req, res) => res.json(await TitleTemplate.find().sort({ isDefault: -1, name: 1 }))));

r.post('/', ah(async (req, res) => {
  const t = await TitleTemplate.create(req.body);
  if (t.isDefault) await TitleTemplate.updateMany({ _id: { $ne: t._id } }, { isDefault: false });
  res.status(201).json(t);
}));

r.patch('/:id', ah(async (req, res) => {
  const t = await TitleTemplate.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (t?.isDefault) await TitleTemplate.updateMany({ _id: { $ne: t._id } }, { isDefault: false });
  res.json(t);
}));

r.delete('/:id', ah(async (req, res) => {
  await TitleTemplate.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));

// Προεπισκόπηση με δείγμα
r.post('/preview', ah(async (req, res) => {
  const sample = {
    vehicle: { make: 'VOLKSWAGEN', model: 'GOLF VII (5G1)', variant: '1.6 TDI', year: 2015, yearFrom: 2012, yearTo: 2020, engine: '1.6 TDI', engineCode: 'CLHA', fuel: 'Diesel', kw: 77, hp: 105, ccm: 1598, vin: 'WVWZZZAUZFW000001' },
    part: { categoryName: 'Φανάρι εμπρός αριστερό', categoryPath: ['Φωτισμός'], oemCodes: ['5G1941005', '5G1941005A'], sku: 'P000123' },
  };
  const ctx = buildContext(sample);
  res.json({ title: renderPattern(req.body.pattern, ctx), description: renderPattern(req.body.descriptionPattern || '', ctx) });
}));

export default r;

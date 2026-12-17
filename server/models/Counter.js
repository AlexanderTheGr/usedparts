import mongoose from 'mongoose';

const CounterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });
const Counter = mongoose.model('Counter', CounterSchema);

export async function nextSeq(name, inc = 1) {
  const c = await Counter.findByIdAndUpdate(name, { $inc: { seq: inc } }, { new: true, upsert: true });
  return c.seq;
}

export default Counter;

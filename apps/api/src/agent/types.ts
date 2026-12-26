import { Slot } from '../common/clock';
export type Lang = 'en' | 'hi' | 'hinglish' | 'ta';
export const LANGS: Lang[] = ['en', 'hi', 'hinglish', 'ta'];
export type Intent =
  | 'opt_out' | 'abuse' | 'promise' | 'human' | 'already_paid' | 'already_received' | 'wrong_person'
  | 'rto' | 'prepaid' | 'address' | 'want' | 'affirm' | 'deny' | 'off_topic' | 'greeting' | 'thanks' | 'injection';

export interface Understanding {
  lang: Lang | null; // null: too little evidence, keep the current one
  intents: Set<Intent>;
  date?: string; // ISO, unvalidated
  dateAmbiguous?: boolean;
  slot?: Slot;
  anySlot?: boolean;
  line1?: string;
  landmark?: string;
  noLandmark?: boolean;
  pincode?: string; // exactly as typed, digits only, may be malformed
  neverOrdered?: boolean;
  callBefore?: boolean;
  source: 'rules' | 'llm';
}
/** What the agent asked last. Lets a bare "SBI ATM" be read as a landmark. */
export type Asked = 'opening' | 'when' | 'slot' | 'date' | 'address' | 'line1' | 'landmark' | 'pincode' | 'choice' | 'confirm' | 'change' | null;

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseVcards } from './vcard.ts';

const VCF = [
  'BEGIN:VCARD', 'VERSION:2.1',
  // "سارا" as Android QUOTED-PRINTABLE with a soft line break
  'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=D8=B3=D8=A7=',
  '=D8=B1=D8=A7',
  'TEL;CELL:0912 123-4567', 'BDAY:1993-08-05',
  'X-ANDROID-CUSTOM:vnd.android.cursor.item/contact_event;2016-12-07;1;;;;;;;;;;;;;',
  'END:VCARD',
  'BEGIN:VCARD', 'VERSION:3.0', 'N:Smith;John;;;', 'EMAIL:John@Example.com', 'BDAY:--1225', 'END:VCARD',
  'BEGIN:VCARD', 'VERSION:3.0', 'FN:No Birthday', 'TEL:+989121112233', 'END:VCARD',
].join('\r\n');

test('parseVcards: QP names, Android events, no-year dates, Jalali conversion', () => {
  const [sara, john, none] = parseVcards(VCF, 'jalali');
  assert.equal(sara.name, 'سارا');
  assert.equal(sara.contact?.phone, '09121234567');
  // 1993-08-05 = 14 Mordad 1372
  assert.deepEqual([sara.contact?.birth_calendar, sara.contact?.birth_year, sara.contact?.birth_month, sara.contact?.birth_day], ['jalali', 1372, 5, 14]);
  assert.deepEqual(sara.anniversary, { calendar: 'jalali', year: 1395, month: 9, day: 17 });
  // no year: stays Gregorian, never reinterpreted as a Jalali month/day
  assert.equal(john.name, 'John Smith');
  assert.deepEqual([john.contact?.birth_calendar, john.contact?.birth_year, john.contact?.birth_month, john.contact?.birth_day], ['gregorian', null, 12, 25]);
  assert.equal(john.contact?.email, 'john@example.com');
  assert.equal(none.contact, null);
});

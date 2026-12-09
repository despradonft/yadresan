// Occupations a contact can have. Each one has a day in the official Iranian calendar (checked against
// bahesab.ir for 1404–1406); occupations with no such day are left out on purpose.
export const OCCUPATIONS = [
  'teacher', 'university_student', 'doctor', 'nurse', 'midwife', 'pharmacist', 'health_worker', 'lab_worker', 'nutritionist',
  'psychologist', 'veterinarian', 'engineer', 'architect', 'journalist', 'editor', 'librarian', 'accountant', 'statistician',
  'insurance', 'employee', 'worker', 'farmer', 'driver', 'pilot', 'firefighter', 'police', 'army', 'filmmaker', 'athlete',
  'hairdresser', 'realtor', 'salesperson', 'optician', 'confectioner', 'tailor', 'ranger', 'public_relations',
] as const;
export type Occupation = (typeof OCCUPATIONS)[number];

export const isOccupation = (v: unknown): v is Occupation => typeof v === 'string' && (OCCUPATIONS as readonly string[]).includes(v);

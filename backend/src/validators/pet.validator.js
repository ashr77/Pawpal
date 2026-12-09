const { z } = require('zod');
const { isValidCalendarDate, todayInBusinessZone } = require('../utils/dates');

const DATE_MSG = 'must be a real calendar date in YYYY-MM-DD format';

/** Required calendar date (YYYY-MM-DD, real day, leap years respected). */
const requiredDate = (label) =>
  z
    .string({ required_error: `${label} is required`, invalid_type_error: `${label} ${DATE_MSG}` })
    .trim()
    .min(1, `${label} is required`)
    .refine(isValidCalendarDate, { message: `${label} ${DATE_MSG}` });

/** Optional calendar date: undefined = not sent, '' or null = cleared (stored as NULL). */
const optionalDate = (label) =>
  z
    .union([z.string(), z.null()], { invalid_type_error: `${label} ${DATE_MSG}` })
    .optional()
    .transform((v) => (v === undefined ? undefined : v === null || v.trim() === '' ? null : v.trim()))
    .refine((v) => v === undefined || v === null || isValidCalendarDate(v), { message: `${label} ${DATE_MSG}` });

const notInFuture = (label) => (v) => v === undefined || v === null || v <= todayInBusinessZone();

const birthDate = optionalDate('Date of birth').refine(notInFuture('Date of birth'), {
  message: 'Date of birth cannot be in the future',
});

const createPetSchema = z.object({
  name: z.string().trim().min(1, 'Pet name is required'),
  animal_type: z.string().trim().min(1, 'Animal type is required'),
  breed: z.string().trim().optional().default(''),
  date_of_birth: birthDate,
  gender: z.string().trim().optional().default(''),
  image_url: z.string().optional().default(''),
  additional_information: z.string().optional().default(''),
});

const updatePetSchema = z.object({
  name: z.string().trim().min(1, 'Pet name cannot be empty').optional(),
  animal_type: z.string().trim().min(1, 'Animal type cannot be empty').optional(),
  breed: z.string().trim().optional(),
  date_of_birth: birthDate,
  gender: z.string().trim().optional(),
  image_url: z.string().optional(),
  additional_information: z.string().optional(),
});

const CATEGORY_MSG = 'Record category must be Vaccination, Medication, or Deworming';

const createHealthRecordSchema = z
  .object({
    record_category: z.enum(['Vaccination', 'Medication', 'Deworming'], {
      errorMap: () => ({ message: CATEGORY_MSG }),
    }),
    item_name: z.string().trim().min(1, 'Item name is required (e.g. Rabies Vaccine, NexGard)'),
    administered_date: requiredDate('Date given'),
    next_due_date: optionalDate('Next due date'),
    notes: z.string().optional().default(''),
  })
  .refine((r) => !r.next_due_date || r.next_due_date >= r.administered_date, {
    message: 'Next due date cannot be earlier than the date given',
    path: ['next_due_date'],
  });

const updateHealthRecordSchema = z.object({
  record_category: z
    .enum(['Vaccination', 'Medication', 'Deworming'], { errorMap: () => ({ message: CATEGORY_MSG }) })
    .optional(),
  item_name: z.string().trim().min(1, 'Item name cannot be empty').optional(),
  administered_date: requiredDate('Date given').optional(),
  next_due_date: optionalDate('Next due date'),
  notes: z.string().optional(),
});

module.exports = {
  createPetSchema,
  updatePetSchema,
  createHealthRecordSchema,
  updateHealthRecordSchema,
};

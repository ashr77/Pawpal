const { z } = require('zod');

const createPetSchema = z.object({
  name: z.string().trim().min(1, 'Pet name is required'),
  animal_type: z.string().trim().min(1, 'Animal type is required'),
  breed: z.string().trim().optional().default(''),
  date_of_birth: z.string().optional().nullable(),
  gender: z.string().trim().optional().default(''),
  image_url: z.string().optional().default(''),
  additional_information: z.string().optional().default(''),
});

const updatePetSchema = z.object({
  name: z.string().trim().min(1, 'Pet name cannot be empty').optional(),
  animal_type: z.string().trim().min(1, 'Animal type cannot be empty').optional(),
  breed: z.string().trim().optional(),
  date_of_birth: z.string().optional().nullable(),
  gender: z.string().trim().optional(),
  image_url: z.string().optional(),
  additional_information: z.string().optional(),
});

const createHealthRecordSchema = z.object({
  record_category: z.enum(['Vaccination', 'Medication', 'Deworming'], {
    errorMap: () => ({ message: 'Record category must be Vaccination, Medication, or Deworming' }),
  }),
  item_name: z.string().trim().min(1, 'Item name is required (e.g. Rabies Vaccine, NexGard)'),
  administered_date: z.string().trim().min(4, 'Valid administration date is required'),
  next_due_date: z.string().optional().nullable(),
  notes: z.string().optional().default(''),
});

const updateHealthRecordSchema = z.object({
  record_category: z.enum(['Vaccination', 'Medication', 'Deworming'], {
    errorMap: () => ({ message: 'Record category must be Vaccination, Medication, or Deworming' }),
  }).optional(),
  item_name: z.string().trim().min(1, 'Item name cannot be empty').optional(),
  administered_date: z.string().trim().min(4).optional(),
  next_due_date: z.string().optional().nullable(),
  notes: z.string().optional(),
});

module.exports = {
  createPetSchema,
  updatePetSchema,
  createHealthRecordSchema,
  updateHealthRecordSchema,
};

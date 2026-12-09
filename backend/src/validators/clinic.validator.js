const { z } = require('zod');

const clinicQuerySchema = z.object({
  search: z.string().optional(),
  area: z.string().optional(),
  emergency: z.union([z.boolean(), z.string()]).optional(),
});

/** Optional text: '' or whitespace becomes null, so missing values display as "Not available". */
const optionalText = (max) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === null || v.trim() === '' ? null : v.trim()))
    .refine((v) => v == null || v.length <= max, { message: `Must be ${max} characters or fewer` });

const requiredText = (label, max) =>
  z
    .string({ required_error: `${label} is required`, invalid_type_error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be ${max} characters or fewer`);

// FR-19: required fields match the FR-13 details page (name, area/address, contact, services).
const clinicFields = {
  name: requiredText('Clinic name', 255),
  address: requiredText('Address', 500),
  area: requiredText('Area', 100),
  phone: requiredText('Contact phone', 50),
  services: requiredText('Available services', 2000),
  opening_hours: optionalText(255),
  approximate_cost: optionalText(100),
  emergency_available: z.boolean({ invalid_type_error: 'Emergency availability must be true or false' }).optional(),
};

const createClinicSchema = z.object(clinicFields).strict();

const updateClinicSchema = z
  .object(Object.fromEntries(Object.entries(clinicFields).map(([k, v]) => [k, v.optional()])))
  .strict()
  .refine((o) => Object.keys(o).length > 0, { message: 'Provide at least one field to update' });

module.exports = {
  clinicQuerySchema,
  createClinicSchema,
  updateClinicSchema,
};

const { z } = require('zod');

const createReportSchema = z.object({
  report_type: z.enum(['Injured', 'Abandoned', 'Stray', 'Lost', 'Found'], {
    errorMap: () => ({ message: 'Report type must be Injured, Abandoned, Stray, Lost, or Found' }),
  }),
  animal_type: z.string().trim().min(2, 'Animal type is required'),
  location: z.string().trim().min(2, 'Location is required'),
  description: z.string().trim().min(5, 'Please provide a clear description (at least 5 characters)'),
  // FR-04: condition is one of the fields every report is created with.
  animal_condition: z
    .string({ required_error: "Please describe the animal's observed condition" })
    .trim()
    .min(2, "Please describe the animal's observed condition"),
  contact_information: z.string().trim().min(3, 'Contact information is required for coordination'),
  urgency: z.enum(['Critical', 'Urgent', 'Normal']).default('Normal'),
  image_url: z.string().optional().default(''),
});

const updateReportSchema = z.object({
  report_type: z.enum(['Injured', 'Abandoned', 'Stray', 'Lost', 'Found']).optional(),
  animal_type: z.string().trim().min(2, 'Animal type is required').optional(),
  location: z.string().trim().min(2, 'Location is required').optional(),
  description: z.string().trim().min(5, 'Please provide a clear description (at least 5 characters)').optional(),
  animal_condition: z.string().trim().min(2, "Please describe the animal's observed condition").optional(),
  contact_information: z.string().trim().min(3, 'Contact information is required for coordination').optional(),
  urgency: z.enum(['Critical', 'Urgent', 'Normal']).optional(),
  image_url: z.string().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['Active', 'In Progress', 'Resolved'], {
    errorMap: () => ({ message: "Status must be 'Active', 'In Progress', or 'Resolved'" }),
  }),
});

const createTimelineUpdateSchema = z.object({
  event_type: z.string().trim().min(2, 'Event type is required (e.g. Animal Picked Up, Under Treatment)'),
  description: z.string().trim().min(3, 'Description must be at least 3 characters'),
});

const createHelpOfferSchema = z.object({
  help_type: z.enum(['Rescue', 'Transportation', 'Temporary Shelter', 'Veterinary Help', 'Financial Help'], {
    errorMap: () => ({ message: 'Please select a valid help category' }),
  }),
  // FR-10: a short assistance message is part of every offer.
  message: z
    .string({ required_error: 'Please write a short message describing how you can help' })
    .trim()
    .min(3, 'Please write a short message describing how you can help')
    .max(1000, 'Message must be 1000 characters or fewer'),
  // FR-10: optional contact number, shared only with the reporter. '' / null = not shared.
  contact_phone: z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (v == null || v.trim() === '' ? null : v.trim()))
    .refine((v) => v === null || /^\+?[0-9][0-9\s-]{5,18}[0-9]$/.test(v), {
      message: 'Contact number may contain only digits, spaces, dashes and a leading + (7-20 characters)',
    }),
});

const updateOfferStatusSchema = z.object({
  status: z.enum(['Pending', 'Accepted', 'Declined', 'Completed', 'Cancelled'], {
    errorMap: () => ({ message: 'Invalid offer status' }),
  }),
});

module.exports = {
  createReportSchema,
  updateReportSchema,
  updateStatusSchema,
  createTimelineUpdateSchema,
  createHelpOfferSchema,
  updateOfferStatusSchema,
};



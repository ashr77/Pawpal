const { z } = require('zod');

const clinicQuerySchema = z.object({
  search: z.string().optional(),
  area: z.string().optional(),
  emergency: z.union([z.boolean(), z.string()]).optional(),
});

module.exports = {
  clinicQuerySchema,
};

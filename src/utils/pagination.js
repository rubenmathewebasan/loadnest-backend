const { z } = require('zod');
const pageSchema = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
};
const toSkipTake = ({ page, limit }) => ({ skip: (page - 1) * limit, take: limit });
module.exports = { pageSchema, toSkipTake };

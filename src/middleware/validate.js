// Zod validation. Bodies use .strict() so unknown fields are rejected.
module.exports = (schemas) => (req, res, next) => {
  try {
    req.valid = {};
    for (const key of ['params', 'query', 'body']) {
      if (schemas[key]) req.valid[key] = schemas[key].parse(req[key] ?? {});
    }
    next();
  } catch (e) {
    next(e);
  }
};

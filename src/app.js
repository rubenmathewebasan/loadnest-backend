const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const env = require('./config/env');
const fs = require('fs');
const path = require('path');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yaml');
const requestId = require('./middleware/requestId');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
require('./patterns/events/listeners');

const app = express();
app.set('trust proxy', 1); // behind Render's proxy
app.use(requestId);
app.use(helmet());
app.use(cors({
  origin: (origin, cb) => (!origin || env.corsOrigins.includes(origin) ? cb(null, true) : cb(null, false)),
}));
if (env.NODE_ENV !== 'test') app.use(morgan(':method :url :status :response-time ms'));

// Live API documentation (T-10, T-11). The OpenAPI file is the contract.
const openapiDoc = YAML.parse(fs.readFileSync(path.join(__dirname, '..', 'openapi.yaml'), 'utf8'));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapiDoc));

// Webhooks first: they need the raw body, before express.json().
app.use('/api/v1/webhooks', require('./routes/webhooks'));
app.use(express.json({ limit: '100kb' }));
app.use('/api/v1', require('./routes'));

app.use(notFoundHandler);
app.use(errorHandler);
module.exports = app;

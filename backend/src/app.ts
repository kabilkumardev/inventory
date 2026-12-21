import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { openApiSpec } from './docs/openapi';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler';
import routes from './routes';

export const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1); // behind Nginx

app.use(helmet());
app.use(
  cors({
    origin: env.corsOrigins.length ? env.corsOrigins : true,
    credentials: true,
  }),
);
app.use(express.json({ limit: '1mb' }));
app.use(morgan(env.isProd ? 'combined' : 'dev'));

// API docs: Swagger UI at /api/docs, raw OpenAPI JSON at /api/docs.json
app.get('/api/docs.json', (_req, res) => {
  res.json(openApiSpec);
});
app.use(
  '/api/docs',
  // Swagger UI over plain http (e.g. a LAN IP) breaks if the browser is told to upgrade to https
  helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }),
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec, {
    customSiteTitle: 'Vallalar Fast Fashion API docs',
    swaggerOptions: { persistAuthorization: true, docExpansion: 'none' },
  }),
);

app.use('/api/v1', routes);

app.use(notFoundHandler);
app.use(errorHandler);

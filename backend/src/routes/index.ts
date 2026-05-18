import { Router } from 'express';
import authRoutes from './auth.routes';
import userRoutes from './user.routes';
import instrumentRoutes from './instrument.routes';
import orderRoutes from './order.routes';
import accountRoutes from './account.routes';
import marketDataRoutes from './marketData.routes';
import watchlistRoutes from './watchlist.routes';

const router = Router();

// API version prefix
const API_VERSION = '/v1';

// Mount routes
router.use(`${API_VERSION}/auth`, authRoutes);
router.use(`${API_VERSION}/users`, userRoutes);
router.use(`${API_VERSION}/instruments`, instrumentRoutes);
router.use(`${API_VERSION}/orders`, orderRoutes);
router.use(`${API_VERSION}/accounts`, accountRoutes);
router.use(`${API_VERSION}/market-data`, marketDataRoutes);
router.use(`${API_VERSION}/watchlists`, watchlistRoutes);

// API info endpoint
router.get('/', (req, res) => {
  res.json({
    name: 'Trading Terminal API',
    version: '1.0.0',
    endpoints: {
      auth: `${API_VERSION}/auth`,
      users: `${API_VERSION}/users`,
      instruments: `${API_VERSION}/instruments`,
      orders: `${API_VERSION}/orders`,
      accounts: `${API_VERSION}/accounts`,
      marketData: `${API_VERSION}/market-data`,
      watchlists: `${API_VERSION}/watchlists`
    }
  });
});

export default router;

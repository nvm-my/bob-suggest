import { useQuery } from '@tanstack/react-query';
import { accountsApi, marketDataApi } from '../lib/api';
import { useAuthStore } from '../store/authStore';

export default function Dashboard() {
  const { user } = useAuthStore();

  const { data: accounts } = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => {
      const response = await accountsApi.getAccounts();
      return response.data.data;
    },
  });

  const { data: movers } = useQuery({
    queryKey: ['movers'],
    queryFn: async () => {
      const response = await marketDataApi.getTopMovers('gainers', 5);
      return response.data.data;
    },
  });

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">
          Welcome back, {user?.firstName || user?.username}!
        </h1>
        <p className="text-gray-600 mt-1">
          Here's what's happening with your portfolio today.
        </p>
      </div>

      {/* Account Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        {accounts?.map((account: any) => (
          <div key={account.id} className="bg-white rounded-lg shadow p-6">
            <h3 className="text-sm font-medium text-gray-500 mb-2">
              {account.accountNumber}
            </h3>
            <p className="text-2xl font-bold text-gray-900">
              ${account.balance.toLocaleString()}
            </p>
            <p className="text-sm text-gray-600 mt-1">
              Available: ${account.availableBalance.toLocaleString()}
            </p>
          </div>
        ))}
      </div>

      {/* Top Movers */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Top Gainers</h2>
        </div>
        <div className="p-6">
          <div className="space-y-4">
            {movers?.map((mover: any) => (
              <div
                key={mover.symbol}
                className="flex items-center justify-between"
              >
                <div>
                  <p className="font-medium text-gray-900">{mover.symbol}</p>
                  <p className="text-sm text-gray-500">{mover.name}</p>
                </div>
                <div className="text-right">
                  <p className="font-medium text-gray-900">
                    ${mover.last_price?.toFixed(2)}
                  </p>
                  <p className="text-sm text-green-600">
                    +{mover.change_percent?.toFixed(2)}%
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

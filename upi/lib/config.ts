// API Configuration for UPI Frontend
// Simplified for same-machine deployment

interface ApiConfig {
  npciUrl: string;
  sbiUrl: string;
  iciciUrl: string;
}

// Simple configuration for same-machine deployment
const API_CONFIG: ApiConfig = {
  npciUrl: 'http://192.168.1.103:3000',
  sbiUrl: 'http://192.168.1.103:3001',
  iciciUrl: 'http://192.168.1.103:3002'
};

// Helper function to get the correct API URL
export const getApiUrl = (endpoint: string): string => {
  return `${API_CONFIG.npciUrl}${endpoint}`;
};

// Export configuration
export const getApiConfig = (): ApiConfig => {
  return API_CONFIG;
};

// Log configuration for debugging (only once)
if (typeof window !== 'undefined') {
  console.log('🔧 UPI API Configuration (Same-Machine):', {
    npciUrl: API_CONFIG.npciUrl,
    sbiUrl: API_CONFIG.sbiUrl,
    iciciUrl: API_CONFIG.iciciUrl
  });
}

export default API_CONFIG;
'use client';

import { useState, useEffect } from 'react';
import { getApiUrl } from '../lib/config';

interface UserAccount {
  upi: string;
  balance: number;
  bankName: string;
}

export default function Home() {
  const [currentView, setCurrentView] = useState<'login' | 'home' | 'register'>('login');
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');

  const [sendAmount, setSendAmount] = useState('');
  const [recipientUPI, setRecipientUPI] = useState('');
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  const [transactions, setTransactions] = useState([]);
  const [showTransactions, setShowTransactions] = useState(false);
  const [notifications, setNotifications] = useState<Array<{id: string, message: string, type: 'success' | 'error', timestamp: Date}>>([]);

  // Load user session on component mount
  useEffect(() => {
    const loadUserSession = async () => {
      const savedPhone = localStorage.getItem('upi_phone');
      const savedAccount = localStorage.getItem('upi_account');
      
      if (savedPhone && savedAccount) {
        try {
          const accountData = JSON.parse(savedAccount);
          // Validate session and refresh balance
          const response = await fetch(getApiUrl(`/validate-session/${savedPhone}`));
          const data = await response.json();
          
          if (response.ok) {
            setUserAccount({
              upi: data.upi,
              balance: data.balance,
              bankName: data.bankName
            });
            setPhone(savedPhone);
            setCurrentView('home');
          } else {
            // Clear invalid session
            localStorage.removeItem('upi_phone');
            localStorage.removeItem('upi_account');
            setCurrentView('login');
          }
        } catch (error) {
          console.error('Error loading session:', error);
          localStorage.removeItem('upi_phone');
          localStorage.removeItem('upi_account');
          setCurrentView('login');
        }
      } else {
        setCurrentView('login');
      }
      setLoading(false);
    };

    loadUserSession();
  }, []);

  // Check for received money periodically
  useEffect(() => {
    if (!userAccount) return;

    const checkForNewTransactions = async () => {
      try {
        const response = await fetch(getApiUrl(`/recent-transactions/${userAccount.upi}?limit=5&type=credit`));
        const data = await response.json();
        
        if (response.ok && data.data.transactions) {
          const lastCheck = localStorage.getItem('last_transaction_check');
          const lastCheckTime = lastCheck ? new Date(lastCheck) : new Date(Date.now() - 5 * 60 * 1000); // 5 minutes ago
          
          const newTransactions = data.data.transactions.filter((tx: any) => 
            new Date(tx.timestamp) > lastCheckTime
          );
          
          newTransactions.forEach((tx: any) => {
            const notification = {
              id: tx.transactionId,
              message: `Received ₹${tx.amount.toFixed(2)} from ${tx.fromUpi}`,
              type: 'success' as const,
              timestamp: new Date()
            };
            
            setNotifications(prev => {
              // Check if notification already exists
              if (prev.find(n => n.id === notification.id)) return prev;
              return [notification, ...prev].slice(0, 5); // Keep only last 5
            });
          });
          
          localStorage.setItem('last_transaction_check', new Date().toISOString());
        }
      } catch (error) {
        console.error('Error checking for new transactions:', error);
      }
    };

    // Check immediately and then every 30 seconds
    checkForNewTransactions();
    const interval = setInterval(checkForNewTransactions, 30000);
    
    return () => clearInterval(interval);
  }, [userAccount]);

  const registerUPI = async () => {
    if (!phone || phone.length < 10) {
      setError('Please enter a valid phone number');
      return;
    }

    setActionLoading(true);
    setError('');

    try {
      const response = await fetch(getApiUrl('/create-upi-account'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ phone }),
      });

      const data = await response.json();

      if (response.ok) {
        const accountData = {
          upi: data.upiId,
          balance: data.accountDetails.balance,
          bankName: data.bankName
        };
        setUserAccount(accountData);
        setCurrentView('home');
        
        // Save session to localStorage
        localStorage.setItem('upi_phone', phone);
        localStorage.setItem('upi_account', JSON.stringify(accountData));
      } else {
        if (response.status === 409) {
          setError('Account already exists! Try logging in instead.');
        } else {
          setError(data.error || 'Registration failed');
        }
      }
    } catch (error) {
      setError('Network error. Please check if services are running.');
    } finally {
      setActionLoading(false);
    }
  };

  const login = async () => {
    if (!phone || phone.length < 10) {
      setError('Please enter a valid phone number');
      return;
    }

    setActionLoading(true);
    setError('');

    try {
      const response = await fetch(getApiUrl(`/account-balance/${phone}`));
      const data = await response.json();

      if (response.ok) {
        const accountData = {
          upi: data.upi,
          balance: data.balance,
          bankName: data.bankName
        };
        setUserAccount(accountData);
        setCurrentView('home');
        
        // Save session to localStorage
        localStorage.setItem('upi_phone', phone);
        localStorage.setItem('upi_account', JSON.stringify(accountData));
      } else {
        setError(data.error || 'Account not found');
      }
    } catch (error) {
      setError('Network error. Please check if services are running.');
    } finally {
      setActionLoading(false);
    }
  };

  const refreshBalance = async () => {
    if (!phone) return;

    try {
      const response = await fetch(getApiUrl(`/account-balance/${phone}`));
      const data = await response.json();

      if (response.ok) {
        setUserAccount(prev => prev ? { ...prev, balance: data.balance } : null);
      }
    } catch (error) {
      console.error('Failed to refresh balance');
    }
  };

  const sendMoney = async () => {
    if (!sendAmount || !recipientUPI || !userAccount) {
      setError('Please fill all fields');
      return;
    }

    const amount = parseFloat(sendAmount);
    if (amount <= 0 || amount > userAccount.balance) {
      setError('Invalid amount or insufficient balance');
      return;
    }

    setPaymentLoading(true);
    setError('');

    try {
      const response = await fetch(getApiUrl('/payment'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: userAccount.upi,
          to: recipientUPI,
          amount: amount
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setPaymentSuccess(true);
        setSendAmount('');
        setRecipientUPI('');
        await refreshBalance();
        setTimeout(() => setPaymentSuccess(false), 3000);
      } else {
        setError(data.error || 'Payment failed');
      }
    } catch (error) {
      setError('Network error during payment');
    } finally {
      setPaymentLoading(false);
    }
  };

  const loadTransactions = async () => {
    if (!userAccount) return;

    try {
      const response = await fetch(getApiUrl(`/transaction-history?upi=${userAccount.upi}&limit=20`));
      const data = await response.json();

      if (response.ok) {
        setTransactions(data.data.transactions || []);
      }
    } catch (error) {
      console.error('Failed to load transactions');
    }
  };

  useEffect(() => {
    if (userAccount && showTransactions) {
      loadTransactions();
    }
  }, [userAccount, showTransactions]);

  const dismissNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  // Auto-dismiss notifications after 5 seconds
  useEffect(() => {
    notifications.forEach(notification => {
      setTimeout(() => {
        dismissNotification(notification.id);
      }, 5000);
    });
  }, [notifications]);

  // Show loading screen while checking session
  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <div className="bg-white rounded-2xl shadow-xl p-8 text-center">
            <div className="w-20 h-20 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-2xl font-bold text-white">₹</span>
            </div>
            <h1 className="text-2xl font-bold text-gray-800 mb-2">UPI Wallet</h1>
            <p className="text-gray-600 mb-4">Loading...</p>
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          </div>
        </div>
      </div>
    );
  }

  if (currentView === 'login') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <div className="bg-white rounded-2xl shadow-xl p-8">
            <div className="text-center mb-8">
              <div className="w-20 h-20 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-white">₹</span>
              </div>
              <h1 className="text-2xl font-bold text-gray-800 mb-2">UPI Wallet</h1>
              <p className="text-gray-600">Digital payments made easy</p>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                <p className="text-red-700 text-sm">{error}</p>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter your phone number"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  maxLength={10}
                />
              </div>

              <div className="space-y-3">
                <button
                  onClick={login}
                  disabled={actionLoading}
                  className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {actionLoading ? 'Loading...' : 'Login'}
                </button>

                <button
                  onClick={() => setCurrentView('register')}
                  className="w-full bg-gray-100 text-gray-800 py-3 rounded-lg font-medium hover:bg-gray-200 transition-colors"
                >
                  Create New Account
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (currentView === 'register') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-emerald-100 flex items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <div className="bg-white rounded-2xl shadow-xl p-8">
            <div className="text-center mb-8">
              <div className="w-20 h-20 bg-gradient-to-r from-green-500 to-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-white">+</span>
              </div>
              <h1 className="text-2xl font-bold text-gray-800 mb-2">Create UPI Account</h1>
              <p className="text-gray-600">Link your bank account to UPI</p>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                <p className="text-red-700 text-sm">{error}</p>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter your phone number"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  maxLength={10}
                />
                <p className="text-xs text-gray-500 mt-1">Must match your bank account phone</p>
              </div>

              <div className="space-y-3">
                <button
                  onClick={registerUPI}
                  disabled={actionLoading}
                  className="w-full bg-green-600 text-white py-3 rounded-lg font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {actionLoading ? 'Creating Account...' : 'Create UPI Account'}
                </button>

                <button
                  onClick={() => setCurrentView('login')}
                  className="w-full bg-gray-100 text-gray-800 py-3 rounded-lg font-medium hover:bg-gray-200 transition-colors"
                >
                  Back to Login
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-md mx-auto bg-white shadow-lg">
        <div className="sticky top-0 bg-gradient-to-r from-blue-600 to-indigo-700 text-white p-6 rounded-b-3xl">
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-xl font-bold">UPI Wallet</h1>
              <p className="text-blue-100 text-sm">{userAccount?.upi}</p>
            </div>
            <button
              onClick={() => {
                setCurrentView('login');
                setUserAccount(null);
                setPhone('');
                setNotifications([]);
                // Clear session from localStorage
                localStorage.removeItem('upi_phone');
                localStorage.removeItem('upi_account');
                localStorage.removeItem('last_transaction_check');
              }}
              className="text-blue-100 hover:text-white"
            >
              Logout
            </button>
          </div>
          
          <div className="mt-6">
            <p className="text-blue-100 text-sm">Available Balance</p>
            <div className="flex items-center justify-between">
              <p className="text-3xl font-bold">₹{userAccount?.balance?.toFixed(2) || '0.00'}</p>
              <button
                onClick={refreshBalance}
                className="bg-blue-500/30 hover:bg-blue-500/50 px-3 py-1 rounded-lg text-sm transition-colors"
              >
                Refresh
              </button>
            </div>
            <p className="text-blue-200 text-xs mt-1">{userAccount?.bankName} Bank</p>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Notifications */}
          {notifications.length > 0 && (
            <div className="space-y-2">
              {notifications.map(notification => (
                <div key={notification.id} className="bg-green-50 border border-green-200 rounded-lg p-4 flex justify-between items-center animate-slide-in">
                  <div className="flex items-center space-x-3">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                    <div>
                      <p className="text-green-800 font-medium">{notification.message}</p>
                      <p className="text-green-600 text-xs">{notification.timestamp.toLocaleTimeString()}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => dismissNotification(notification.id)}
                    className="text-green-600 hover:text-green-800"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}

          {paymentSuccess && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
              <div className="text-green-600 font-medium">Payment Successful! ✓</div>
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}

          <div className="bg-gray-50 rounded-2xl p-6">
            <h2 className="text-lg font-semibold mb-4 text-gray-800">Send Money</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Recipient UPI ID</label>
                <input
                  type="text"
                  value={recipientUPI}
                  onChange={(e) => setRecipientUPI(e.target.value)}
                  placeholder="recipient@bank"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Amount (₹)</label>
                <input
                  type="number"
                  value={sendAmount}
                  onChange={(e) => setSendAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  step="0.01"
                  min="0.01"
                />
              </div>

              <button
                onClick={sendMoney}
                disabled={paymentLoading || !sendAmount || !recipientUPI}
                className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {paymentLoading ? 'Sending...' : 'Send Money'}
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <button
              onClick={() => {
                setShowTransactions(!showTransactions);
                if (!showTransactions) loadTransactions();
              }}
              className="w-full bg-gray-100 text-gray-800 py-3 rounded-lg font-medium hover:bg-gray-200 transition-colors"
            >
              {showTransactions ? 'Hide' : 'Show'} Transaction History
            </button>

            {showTransactions && (
              <div className="bg-gray-50 rounded-2xl p-4">
                <h3 className="font-semibold mb-3 text-gray-800">Recent Transactions</h3>
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {transactions.length === 0 ? (
                    <p className="text-gray-500 text-center py-4">No transactions yet</p>
                  ) : (
                    transactions.map((tx: any) => (
                      <div key={tx.transactionId} className="bg-white rounded-lg p-3 border">
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full ${
                                tx.type === 'credit' ? 'bg-green-500' : 'bg-red-500'
                              }`}></span>
                              <span className="text-sm font-medium text-gray-800">
                                {tx.type === 'credit' ? 'Received from' : 'Sent to'}
                              </span>
                            </div>
                            <p className="text-sm text-gray-600 mt-1">
                              {tx.type === 'credit' ? tx.fromUpi : tx.toUpi}
                            </p>
                            <p className="text-xs text-gray-500">
                              {new Date(tx.timestamp).toLocaleDateString()} {new Date(tx.timestamp).toLocaleTimeString()}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className={`font-semibold ${
                              tx.type === 'credit' ? 'text-green-600' : 'text-red-600'
                            }`}>
                              {tx.type === 'credit' ? '+' : '-'}₹{tx.amount.toFixed(2)}
                            </p>
                            <span className={`text-xs px-2 py-1 rounded-full ${
                              tx.status === 'completed' 
                                ? 'bg-green-100 text-green-700' 
                                : 'bg-red-100 text-red-700'
                            }`}>
                              {tx.status}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

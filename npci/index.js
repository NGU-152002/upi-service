const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { MongoClient, ObjectId } = require('mongodb');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;

const MONGODB_URI = "YOUR_MONGO_DB_URL";
const NPCI_DATABASE_NAME = "NPCI";
const ACCOUNT_DETAILS_COLLECTION = "AccountDetails";

const BANK_SERVICE_URLS = {
  'SBI': 'http://localhost:3001',
  'ICICI': 'http://localhost:3002',
};

const SUPPORTED_BANKS = ['SBI', 'ICICI'];

app.use(cors());
app.use(bodyParser.json());

let client;

async function getBankBalance(bankName, accountId) {
  try {
    const bankServiceUrl = BANK_SERVICE_URLS[bankName.toUpperCase()];
    if (!bankServiceUrl) {
      throw new Error(`No service URL configured for bank: ${bankName}`);
    }

    const response = await axios.get(`${bankServiceUrl}/getAccountBalance/${accountId}`, {
      timeout: 10000 // 10 second timeout
    });
    return response.data;
  } catch (error) {
    if (error.code === 'ECONNREFUSED') {
      throw new Error(`${bankName} bank service is not available. Please try again later.`);
    }
    if (error.code === 'ECONNABORTED') {
      throw new Error(`${bankName} bank service request timed out. Please try again.`);
    }
    console.error(`Error calling ${bankName} getAccountBalance API:`, error.response?.data || error.message);
    throw new Error(`Failed to get balance from ${bankName} API: ${error.response?.data?.error || error.message}`);
  }
}

async function updateBankBalance(bankName, accountId, newBalance) {
  try {
    const bankServiceUrl = BANK_SERVICE_URLS[bankName.toUpperCase()];
    if (!bankServiceUrl) {
      throw new Error(`No service URL configured for bank: ${bankName}`);
    }

    const response = await axios.post(`${bankServiceUrl}/balanceUpdate`, {
      accountId: accountId,
      newBalance: newBalance
    }, {
      timeout: 10000 // 10 second timeout
    });
    return response.data;
  } catch (error) {
    if (error.code === 'ECONNREFUSED') {
      throw new Error(`${bankName} bank service is not available. Please try again later.`);
    }
    if (error.code === 'ECONNABORTED') {
      throw new Error(`${bankName} bank service request timed out. Please try again.`);
    }
    console.error(`Error calling ${bankName} balanceUpdate API:`, error.response?.data || error.message);
    throw new Error(`Failed to update balance via ${bankName} API: ${error.response?.data?.error || error.message}`);
  }
}

async function checkAccountStatus(bankName, accountId) {
  try {
    const bankServiceUrl = BANK_SERVICE_URLS[bankName.toUpperCase()];
    if (!bankServiceUrl) {
      console.log(`No service URL configured for bank: ${bankName}, assuming account is active`);
      return { isActive: true, status: 'active' };
    }

    const response = await axios.get(`${bankServiceUrl}/checkAccountStatus/${accountId}`);
    return response.data;
  } catch (error) {
    console.error(`Error calling ${bankName} checkAccountStatus API:`, error.response?.data || error.message);
    return { isActive: true, status: 'unknown' };
  }
}

async function saveBankTransaction(bankName, transactionData) {
  try {
    const bankServiceUrl = BANK_SERVICE_URLS[bankName.toUpperCase()];
    if (!bankServiceUrl) {
      console.log(`No service URL configured for bank: ${bankName}, skipping bank transaction save`);
      return null;
    }

    const response = await axios.post(`${bankServiceUrl}/saveTransaction`, transactionData);
    return response.data;
  } catch (error) {
    console.error(`Error calling ${bankName} saveTransaction API:`, error.response?.data || error.message);
    throw new Error(`Failed to save transaction via ${bankName} API: ${error.response?.data?.error || error.message}`);
  }
}

async function saveFailedTransaction(transactionId, fromUpi, toUpi, fromAccountDetails, toAccountDetails, amount, status, failureReason, timestamp) {
  const npciDb = client.db(NPCI_DATABASE_NAME);
  const paymentHistoryCollection = npciDb.collection('PaymentHistory');
  
  await paymentHistoryCollection.insertOne({
    transactionId: transactionId,
    fromUpi: fromUpi,
    toUpi: toUpi,
    fromAccountId: fromAccountDetails ? new ObjectId(fromAccountDetails.accountId) : null,
    toAccountId: toAccountDetails ? new ObjectId(toAccountDetails.accountId) : null,
    amount: amount,
    status: status,
    failureReason: failureReason,
    timestamp: timestamp,
    fromBankName: fromAccountDetails ? fromAccountDetails.bankName : null,
    toBankName: toAccountDetails ? toAccountDetails.bankName : null
  });

  if (fromAccountDetails) {
    try {
      await saveBankTransaction(fromAccountDetails.bankName, {
        accountId: fromAccountDetails.accountId,
        transactionId: transactionId.toString(),
        type: 'debit',
        amount: amount,
        fromUpi: fromUpi,
        toUpi: toUpi,
        fromBankName: fromAccountDetails.bankName,
        toBankName: toAccountDetails ? toAccountDetails.bankName : 'unknown',
        timestamp: timestamp.toISOString(),
        previousBalance: null,
        newBalance: null,
        status: status,
        failureReason: failureReason
      });
    } catch (error) {
      console.warn('Failed to save failed sender transaction to bank:', error.message);
    }
  }

  if (toAccountDetails) {
    try {
      await saveBankTransaction(toAccountDetails.bankName, {
        accountId: toAccountDetails.accountId,
        transactionId: transactionId.toString(),
        type: 'credit',
        amount: amount,
        fromUpi: fromUpi,
        toUpi: toUpi,
        fromBankName: fromAccountDetails ? fromAccountDetails.bankName : 'unknown',
        toBankName: toAccountDetails.bankName,
        timestamp: timestamp.toISOString(),
        previousBalance: null,
        newBalance: null,
        status: status,
        failureReason: failureReason
      });
    } catch (error) {
      console.warn('Failed to save failed recipient transaction to bank:', error.message);
    }
  }
}

async function findAccountByPhone(phone) {
  const serviceErrors = [];
  
  for (const bankName of SUPPORTED_BANKS) {
    try {
      const bankServiceUrl = BANK_SERVICE_URLS[bankName];
      if (bankServiceUrl) {
        const response = await axios.get(`${bankServiceUrl}/findAccountByPhone/${phone}`, {
          timeout: 8000 // 8 second timeout
        });
        return {
          ...response.data,
          bankName: bankName
        };
      }
    } catch (error) {
      if (error.response?.status === 404) {
        // Account not found in this bank, continue to next bank
        continue;
      } else if (error.code === 'ECONNREFUSED') {
        serviceErrors.push(`${bankName} service unavailable`);
        console.error(`${bankName} service is not running`);
      } else if (error.code === 'ECONNABORTED') {
        serviceErrors.push(`${bankName} service timeout`);
        console.error(`${bankName} service request timed out`);
      } else {
        serviceErrors.push(`${bankName} service error`);
        console.error(`Error checking ${bankName} for phone ${phone}:`, error.response?.data || error.message);
      }
    }
  }
  
  // If no account found and there were service errors, log them
  if (serviceErrors.length > 0) {
    console.warn(`Service connectivity issues while searching for phone ${phone}:`, serviceErrors.join(', '));
  }
  
  return null;
}

MongoClient.connect(MONGODB_URI)
  .then(mongoClient => {
    console.log('Connected to MongoDB');
    client = mongoClient;
  })
  .catch(error => {
    console.error('Error connecting to MongoDB:', error);
    process.exit(1);
  });

app.post('/create-upi-account', async (req, res) => {
  try {
    const { phone, preferredBank } = req.body;

    if (!phone) {
      return res.status(400).json({
        error: 'Phone number is required'
      });
    }

    const npciDb = client.db(NPCI_DATABASE_NAME);
    const accountDetailsCollection = npciDb.collection(ACCOUNT_DETAILS_COLLECTION);

    const existingUpiAccount = await accountDetailsCollection.findOne({ phone: phone });
    if (existingUpiAccount) {
      return res.status(409).json({
        error: 'UPI account already exists for this phone number',
        upi: existingUpiAccount.upi
      });
    }

    const bankAccount = await findAccountByPhone(phone);
    if (!bankAccount) {
      return res.status(404).json({
        error: 'No bank account found for this phone number. Please ensure you have an account with a supported bank (SBI, ICICI).'
      });
    }

    const upiId = `${phone}@${bankAccount.bankName.toLowerCase()}`;

    const upiAccountData = {
      accountId: bankAccount.accountId,
      upi: upiId,
      bankName: bankAccount.bankName,
      phone: phone
    };

    await accountDetailsCollection.insertOne(upiAccountData);

    res.status(201).json({
      success: true,
      message: 'UPI account created successfully',
      upiId: upiId,
      bankName: bankAccount.bankName,
      accountDetails: {
        firstName: bankAccount.profile.firstName,
        lastName: bankAccount.profile.lastName,
        balance: bankAccount.balance
      }
    });

  } catch (error) {
    console.error('Error creating UPI account:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
});

app.get('/account-balance/:phone', async (req, res) => {
  try {
    const { phone } = req.params;

    if (!phone) {
      return res.status(400).json({
        error: 'Phone number is required'
      });
    }

    const npciDb = client.db(NPCI_DATABASE_NAME);
    const accountDetailsCollection = npciDb.collection(ACCOUNT_DETAILS_COLLECTION);

    const upiAccount = await accountDetailsCollection.findOne({ phone: phone });
    if (!upiAccount) {
      return res.status(404).json({
        error: 'UPI account not found for this phone number'
      });
    }

    try {
      const balanceResponse = await getBankBalance(upiAccount.bankName, upiAccount.accountId);
      
      res.status(200).json({
        success: true,
        upi: upiAccount.upi,
        balance: balanceResponse.balance,
        bankName: upiAccount.bankName
      });

    } catch (error) {
      console.error('Error fetching balance:', error);
      res.status(500).json({
        error: 'Failed to fetch account balance'
      });
    }

  } catch (error) {
    console.error('Error getting account balance:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
});

app.post('/payment', async (req, res) => {
  try {
    const { from, to, amount } = req.body;

    if (!from || !to || !amount) {
      return res.status(400).json({
        error: 'Missing required fields: from, to, amount'
      });
    }

    const npciDb = client.db(NPCI_DATABASE_NAME);
    const accountDetailsCollection = npciDb.collection(ACCOUNT_DETAILS_COLLECTION);
    
    const transactionId = new ObjectId();
    const timestamp = new Date();

    const accountDetails = await accountDetailsCollection.findOne({ upi: from });

    if (!accountDetails) {
      await saveFailedTransaction(
        transactionId, from, to, null, null, amount, 
        'failed', 'Sender account not found for the given UPI ID', timestamp
      );
      return res.status(404).json({
        error: 'Account not found for the given UPI ID'
      });
    }

    const toAccountDetails = await accountDetailsCollection.findOne({ upi: to });
    if (!toAccountDetails) {
      await saveFailedTransaction(
        transactionId, from, to, accountDetails, null, amount, 
        'failed', 'Recipient account not found', timestamp
      );
      return res.status(404).json({
        error: 'Recipient account not found'
      });
    }

    const senderAccountStatus = await checkAccountStatus(accountDetails.bankName, accountDetails.accountId);
    if (!senderAccountStatus.isActive) {
      await saveFailedTransaction(
        transactionId, from, to, accountDetails, toAccountDetails, amount, 
        'account_inactive', 'Sender account is inactive', timestamp
      );
      return res.status(400).json({
        error: 'Sender account is inactive',
        accountStatus: senderAccountStatus.status
      });
    }

    const recipientAccountStatus = await checkAccountStatus(toAccountDetails.bankName, toAccountDetails.accountId);
    if (!recipientAccountStatus.isActive) {
      await saveFailedTransaction(
        transactionId, from, to, accountDetails, toAccountDetails, amount, 
        'recipient_account_inactive', 'Recipient account is inactive', timestamp
      );
      return res.status(400).json({
        error: 'Recipient account is inactive',
        recipientAccountStatus: recipientAccountStatus.status
      });
    }

    let balanceDetails, toBalanceDetails;

    try {
      const senderBankServiceUrl = BANK_SERVICE_URLS[accountDetails.bankName.toUpperCase()];
      if (senderBankServiceUrl) {
        const senderBalanceResponse = await getBankBalance(accountDetails.bankName, accountDetails.accountId);
        balanceDetails = { balance: senderBalanceResponse.balance };
      } else {
        const bankDb = client.db(accountDetails.bankName.toUpperCase());
        const accountBalanceCollection = bankDb.collection('AccountBalance');
        balanceDetails = await accountBalanceCollection.findOne({ 
          accountId: new ObjectId(accountDetails.accountId) 
        });
      }

      if (!balanceDetails) {
        return res.status(404).json({
          error: 'Balance details not found for the sender account'
        });
      }

      const recipientBankServiceUrl = BANK_SERVICE_URLS[toAccountDetails.bankName.toUpperCase()];
      if (recipientBankServiceUrl) {
        const recipientBalanceResponse = await getBankBalance(toAccountDetails.bankName, toAccountDetails.accountId);
        toBalanceDetails = { balance: recipientBalanceResponse.balance };
      } else {
        const toBankDb = client.db(toAccountDetails.bankName.toUpperCase());
        const toAccountBalanceCollection = toBankDb.collection('AccountBalance');
        toBalanceDetails = await toAccountBalanceCollection.findOne({ 
          accountId: new ObjectId(toAccountDetails.accountId) 
        });
      }

      if (!toBalanceDetails) {
        return res.status(404).json({
          error: 'Recipient balance details not found'
        });
      }

    } catch (apiError) {
      console.error('Error fetching balance via API:', apiError);
      return res.status(500).json({
        error: 'Failed to fetch account balance',
        message: apiError.message
      });
    }

    if (balanceDetails.balance < amount) {
      await saveFailedTransaction(
        transactionId, from, to, accountDetails, toAccountDetails, amount, 
        'insufficient_balance', `Insufficient balance. Current: ${balanceDetails.balance}, Requested: ${amount}`, timestamp
      );
      return res.status(400).json({
        error: 'Insufficient balance',
        currentBalance: balanceDetails.balance,
        requestedAmount: amount
      });
    }

    try {
      const newFromBalance = balanceDetails.balance - amount;
      const newToBalance = toBalanceDetails.balance + amount;

      const senderBankServiceUrl = BANK_SERVICE_URLS[accountDetails.bankName.toUpperCase()];
      if (senderBankServiceUrl) {
        await updateBankBalance(accountDetails.bankName, accountDetails.accountId, newFromBalance);
      } else {
        const bankDb = client.db(accountDetails.bankName.toUpperCase());
        const accountBalanceCollection = bankDb.collection('AccountBalance');
        await accountBalanceCollection.updateOne(
          { accountId: new ObjectId(accountDetails.accountId) },
          { $set: { balance: newFromBalance } }
        );
      }

      const recipientBankServiceUrl = BANK_SERVICE_URLS[toAccountDetails.bankName.toUpperCase()];
      if (recipientBankServiceUrl) {
        await updateBankBalance(toAccountDetails.bankName, toAccountDetails.accountId, newToBalance);
      } else {
        const toBankDb = client.db(toAccountDetails.bankName.toUpperCase());
        const toAccountBalanceCollection = toBankDb.collection('AccountBalance');
        await toAccountBalanceCollection.updateOne(
          { accountId: new ObjectId(toAccountDetails.accountId) },
          { $set: { balance: newToBalance } }
        );
      }

      const paymentHistoryCollection = npciDb.collection('PaymentHistory');
      await paymentHistoryCollection.insertOne({
        transactionId: transactionId,
        fromUpi: from,
        toUpi: to,
        fromAccountId: new ObjectId(accountDetails.accountId),
        toAccountId: new ObjectId(toAccountDetails.accountId),
        amount: amount,
        status: 'completed',
        timestamp: timestamp,
        fromBankName: accountDetails.bankName,
        toBankName: toAccountDetails.bankName
      });

      try {
        await saveBankTransaction(accountDetails.bankName, {
          accountId: accountDetails.accountId,
          transactionId: transactionId.toString(),
          type: 'debit',
          amount: amount,
          fromUpi: from,
          toUpi: to,
          fromBankName: accountDetails.bankName,
          toBankName: toAccountDetails.bankName,
          timestamp: timestamp.toISOString(),
          previousBalance: balanceDetails.balance,
          newBalance: newFromBalance,
          status: 'completed'
        });
      } catch (senderTransactionError) {
        console.warn('Failed to save sender transaction to bank:', senderTransactionError.message);
      }

      try {
        await saveBankTransaction(toAccountDetails.bankName, {
          accountId: toAccountDetails.accountId,
          transactionId: transactionId.toString(),
          type: 'credit',
          amount: amount,
          fromUpi: from,
          toUpi: to,
          fromBankName: accountDetails.bankName,
          toBankName: toAccountDetails.bankName,
          timestamp: timestamp.toISOString(),
          previousBalance: toBalanceDetails.balance,
          newBalance: newToBalance,
          status: 'completed'
        });
      } catch (recipientTransactionError) {
        console.warn('Failed to save recipient transaction to bank:', recipientTransactionError.message);
      }

      res.status(200).json({
        success: true,
        message: 'Payment processed successfully',
        transaction: {
          from,
          to,
          amount,
          previousBalance: balanceDetails.balance,
          newBalance: newFromBalance,
          recipientNewBalance: newToBalance,
          timestamp: timestamp
        }
      });

    } catch (transactionError) {
      console.error('Transaction failed:', transactionError);
      res.status(500).json({
        error: 'Payment processing failed',
        message: transactionError.message
      });
    }

  } catch (error) {
    console.error('Error processing payment:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
});

app.get('/transaction-history', async (req, res) => {
  try {
    const { upi, limit = 10, page = 1, since } = req.query;

    if (!upi) {
      return res.status(400).json({
        error: 'UPI ID is required'
      });
    }

    const npciDb = client.db(NPCI_DATABASE_NAME);
    const paymentHistoryCollection = npciDb.collection('PaymentHistory');

    const skip = (page - 1) * parseInt(limit);
    
    // Build query - optionally filter by timestamp for notifications
    let query = {
      $or: [
        { fromUpi: upi },
        { toUpi: upi }
      ]
    };

    // Add timestamp filter if 'since' parameter is provided (for notification polling)
    if (since) {
      const sinceDate = new Date(since);
      query.timestamp = { $gt: sinceDate };
    }
    
    const transactions = await paymentHistoryCollection
      .find(query)
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .toArray();

    const totalCount = await paymentHistoryCollection.countDocuments({
      $or: [
        { fromUpi: upi },
        { toUpi: upi }
      ]
    });

    const formattedTransactions = transactions.map(transaction => ({
      transactionId: transaction.transactionId,
      type: transaction.fromUpi === upi ? 'debit' : 'credit',
      fromUpi: transaction.fromUpi,
      toUpi: transaction.toUpi,
      amount: transaction.amount,
      status: transaction.status,
      timestamp: transaction.timestamp,
      fromBankName: transaction.fromBankName,
      toBankName: transaction.toBankName
    }));

    res.status(200).json({
      success: true,
      data: {
        transactions: formattedTransactions,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(totalCount / parseInt(limit)),
          totalTransactions: totalCount,
          limit: parseInt(limit)
        }
      }
    });

  } catch (error) {
    console.error('Error fetching transaction history:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
});

app.get('/recent-transactions/:upi', async (req, res) => {
  try {
    const { upi } = req.params;
    const { limit = 5, type } = req.query; // type: 'credit', 'debit', or undefined for all

    if (!upi) {
      return res.status(400).json({
        error: 'UPI ID is required'
      });
    }

    const npciDb = client.db(NPCI_DATABASE_NAME);
    const paymentHistoryCollection = npciDb.collection('PaymentHistory');

    // Build query based on transaction type
    let query = {
      $or: [
        { fromUpi: upi },
        { toUpi: upi }
      ]
    };

    const transactions = await paymentHistoryCollection
      .find(query)
      .sort({ timestamp: -1 })
      .limit(parseInt(limit))
      .toArray();

    // Format and filter transactions based on type
    const formattedTransactions = transactions
      .map(transaction => ({
        transactionId: transaction.transactionId,
        type: transaction.fromUpi === upi ? 'debit' : 'credit',
        fromUpi: transaction.fromUpi,
        toUpi: transaction.toUpi,
        amount: transaction.amount,
        status: transaction.status,
        timestamp: transaction.timestamp,
        fromBankName: transaction.fromBankName,
        toBankName: transaction.toBankName
      }))
      .filter(tx => !type || tx.type === type);

    res.status(200).json({
      success: true,
      data: {
        transactions: formattedTransactions,
        count: formattedTransactions.length
      }
    });

  } catch (error) {
    console.error('Error fetching recent transactions:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
});

app.get('/validate-session/:phone', async (req, res) => {
  try {
    const { phone } = req.params;

    if (!phone) {
      return res.status(400).json({
        error: 'Phone number is required'
      });
    }

    const npciDb = client.db(NPCI_DATABASE_NAME);
    const accountDetailsCollection = npciDb.collection(ACCOUNT_DETAILS_COLLECTION);

    const upiAccount = await accountDetailsCollection.findOne({ phone: phone });
    if (!upiAccount) {
      return res.status(404).json({
        error: 'UPI account not found'
      });
    }

    // Validate that the linked bank account is still active
    try {
      const accountStatus = await checkAccountStatus(upiAccount.bankName, upiAccount.accountId);
      if (!accountStatus.isActive) {
        return res.status(403).json({
          error: 'Bank account is no longer active'
        });
      }

      // Return fresh account data
      const balanceResponse = await getBankBalance(upiAccount.bankName, upiAccount.accountId);
      
      res.status(200).json({
        success: true,
        valid: true,
        upi: upiAccount.upi,
        balance: balanceResponse.balance,
        bankName: upiAccount.bankName,
        accountStatus: accountStatus.status
      });

    } catch (error) {
      console.error('Error validating session:', error);
      res.status(500).json({
        error: 'Failed to validate session'
      });
    }

  } catch (error) {
    console.error('Error in session validation:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
});

app.get('/health', (req, res) => {
  res.status(200).json({ 
    status: 'NPCI Service is running',
    timestamp: new Date().toISOString(),
    connected_banks: SUPPORTED_BANKS
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`NPCI Server is running on port ${PORT}`);
  console.log(`Access from other machines: http://YOUR_IP:${PORT}`);
  console.log(`Local access: http://localhost:${PORT}`);
});

module.exports = app;
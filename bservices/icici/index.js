const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { MongoClient, ObjectId } = require('mongodb');

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(bodyParser.json());

const MONGO_URL = 'YOUR_MONGO_DB_URL';
const DB_NAME = 'ICICI';

let db;

async function connectToDatabase() {
  try {
    const client = new MongoClient(MONGO_URL);
    await client.connect();
    db = client.db(DB_NAME);
    console.log('Connected to MongoDB');
  } catch (error) {
    console.error('Database connection failed:', error);
    process.exit(1);
  }
}

app.post('/createAccount', async (req, res) => {
  try {
    const { firstName, lastName, balance,phone } = req.body;

    if (!firstName || !lastName || balance === undefined || !phone) {
      return res.status(400).json({ 
        error: 'Missing required fields: firstName, lastName, balance' 
      });
    }

    if (typeof balance !== 'number' || balance < 0) {
      return res.status(400).json({ 
        error: 'Balance must be a positive number' 
      });
    }

    const accountData = {
      status: 'active',
      profile: {
        firstName,
        lastName
      },
      phone
    };

    const accountResult = await db.collection('Accounts').insertOne(accountData);
    const accountId = accountResult.insertedId;

    const balanceData = {
      accountId: accountId,
      balance: parseFloat(balance)
    };

    await db.collection('AccountBalance').insertOne(balanceData);

    res.status(201).json({
      success: true,
      accountId: accountId,
      message: 'Account created successfully'
    });

  } catch (error) {
    console.error('Error creating account:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/checkAccountStatus/:accountId', async (req, res) => {
  try {
    const { accountId } = req.params;

    if (!accountId) {
      return res.status(400).json({ 
        error: 'Missing required parameter: accountId' 
      });
    }

    let objectId;
    try {
      objectId = new ObjectId(accountId);
    } catch (error) {
      return res.status(400).json({ error: 'Invalid accountId format' });
    }

    const account = await db.collection('Accounts').findOne({ _id: objectId });
    if (!account) {
      return res.status(404).json({ error: 'Account not found' });
    }

    res.status(200).json({
      success: true,
      accountId: accountId,
      status: account.status,
      isActive: account.status === 'active'
    });

  } catch (error) {
    console.error('Error checking account status:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/getAccountBalance/:accountId', async (req, res) => {
  try {
    const { accountId } = req.params;

    if (!accountId) {
      return res.status(400).json({ 
        error: 'Missing required parameter: accountId' 
      });
    }

    let objectId;
    try {
      objectId = new ObjectId(accountId);
    } catch (error) {
      return res.status(400).json({ error: 'Invalid accountId format' });
    }

    const account = await db.collection('Accounts').findOne({ _id: objectId });
    if (!account) {
      return res.status(404).json({ error: 'Account not found' });
    }

    const balanceRecord = await db.collection('AccountBalance').findOne({ accountId: objectId });
    if (!balanceRecord) {
      return res.status(404).json({ error: 'Account balance record not found' });
    }

    res.status(200).json({
      success: true,
      accountId: accountId,
      balance: balanceRecord.balance,
      accountDetails: {
        firstName: account.profile.firstName,
        lastName: account.profile.lastName,
        status: account.status
      }
    });

  } catch (error) {
    console.error('Error fetching account balance:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/balanceUpdate', async (req, res) => {
  try {
    const { accountId, newBalance } = req.body;

    if (!accountId || newBalance === undefined) {
      return res.status(400).json({ 
        error: 'Missing required fields: accountId, newBalance' 
      });
    }

    if (typeof newBalance !== 'number' || newBalance < 0) {
      return res.status(400).json({ 
        error: 'New balance must be a positive number' 
      });
    }

    let objectId;
    try {
      objectId = new ObjectId(accountId);
    } catch (error) {
      return res.status(400).json({ error: 'Invalid accountId format' });
    }

    const account = await db.collection('Accounts').findOne({ _id: objectId });
    if (!account) {
      return res.status(404).json({ error: 'Account not found' });
    }

    const updateResult = await db.collection('AccountBalance').updateOne(
      { accountId: objectId },
      { $set: { balance: parseFloat(newBalance) } }
    );

    if (updateResult.matchedCount === 0) {
      return res.status(404).json({ error: 'Account balance record not found' });
    }

    res.status(200).json({
      success: true,
      message: 'Balance updated successfully'
    });

  } catch (error) {
    console.error('Error updating balance:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/saveTransaction', async (req, res) => {
  try {
    const { 
      accountId, 
      transactionId, 
      type, 
      amount, 
      fromUpi, 
      toUpi, 
      fromBankName, 
      toBankName, 
      timestamp,
      previousBalance,
      newBalance,
      status,
      failureReason
    } = req.body;

    if (!accountId || !transactionId || !type || !amount || !fromUpi || !toUpi || !status) {
      return res.status(400).json({ 
        error: 'Missing required fields: accountId, transactionId, type, amount, fromUpi, toUpi, status' 
      });
    }

    if (!['credit', 'debit'].includes(type)) {
      return res.status(400).json({ 
        error: 'Transaction type must be either "credit" or "debit"' 
      });
    }

    if (!['completed', 'failed', 'insufficient_balance', 'account_inactive', 'recipient_account_inactive'].includes(status)) {
      return res.status(400).json({ 
        error: 'Invalid status. Must be one of: completed, failed, insufficient_balance, account_inactive, recipient_account_inactive' 
      });
    }

    let objectId;
    try {
      objectId = new ObjectId(accountId);
    } catch (error) {
      return res.status(400).json({ error: 'Invalid accountId format' });
    }

    const account = await db.collection('Accounts').findOne({ _id: objectId });
    if (!account) {
      return res.status(404).json({ error: 'Account not found' });
    }

    const transactionData = {
      transactionId: new ObjectId(transactionId),
      accountId: objectId,
      type: type,
      amount: parseFloat(amount),
      fromUpi,
      toUpi,
      fromBankName,
      toBankName,
      timestamp: timestamp ? new Date(timestamp) : new Date(),
      previousBalance: previousBalance ? parseFloat(previousBalance) : null,
      newBalance: newBalance ? parseFloat(newBalance) : null,
      status: status,
      failureReason: failureReason || null
    };

    await db.collection('Transactions').insertOne(transactionData);

    res.status(201).json({
      success: true,
      message: 'Transaction saved successfully'
    });

  } catch (error) {
    console.error('Error saving transaction:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/getTransactionHistory/:accountId', async (req, res) => {
  try {
    const { accountId } = req.params;
    const { limit = 10, page = 1 } = req.query;

    if (!accountId) {
      return res.status(400).json({ 
        error: 'Missing required parameter: accountId' 
      });
    }

    let objectId;
    try {
      objectId = new ObjectId(accountId);
    } catch (error) {
      return res.status(400).json({ error: 'Invalid accountId format' });
    }

    const account = await db.collection('Accounts').findOne({ _id: objectId });
    if (!account) {
      return res.status(404).json({ error: 'Account not found' });
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const transactions = await db.collection('Transactions')
      .find({ accountId: objectId })
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .toArray();

    const totalCount = await db.collection('Transactions').countDocuments({ accountId: objectId });

    res.status(200).json({
      success: true,
      data: {
        transactions,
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
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/findAccountByPhone/:phone', async (req, res) => {
  try {
    const { phone } = req.params;

    if (!phone) {
      return res.status(400).json({ 
        error: 'Missing required parameter: phone' 
      });
    }

    const account = await db.collection('Accounts').findOne({ phone: phone });
    if (!account) {
      return res.status(404).json({ error: 'Account not found for this phone number' });
    }

    const balanceRecord = await db.collection('AccountBalance').findOne({ accountId: account._id });
    
    res.status(200).json({
      success: true,
      accountId: account._id,
      phone: account.phone,
      profile: account.profile,
      status: account.status,
      balance: balanceRecord ? balanceRecord.balance : 0
    });

  } catch (error) {
    console.error('Error finding account by phone:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'Server is running' });
});

connectToDatabase().then(() => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ICICI Banking API running on port ${PORT}`);
    console.log(`Access from other machines: http://YOUR_IP:${PORT}`);
    console.log(`Local access: http://localhost:${PORT}`);
  });
});
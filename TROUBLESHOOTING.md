# UPI Service Troubleshooting Guide

## Common Issues and Solutions

### 1. "Network error. Please check if services are running."

This error occurs when the UPI frontend can't connect to the NPCI service.

**Solutions:**

#### Check if NPCI service is running:
```bash
curl http://localhost:3000/health
```

Expected response:
```json
{
  "status": "NPCI Service is running",
  "timestamp": "2025-01-XX...",
  "connected_banks": ["SBI", "ICICI"]
}
```

#### Check all service ports:
```bash
# Linux/Mac
lsof -i :3000  # NPCI
lsof -i :3001  # SBI
lsof -i :3002  # ICICI  
lsof -i :3003  # UPI Frontend

# Windows
netstat -an | findstr :3000
netstat -an | findstr :3001
netstat -an | findstr :3002
netstat -an | findstr :3003
```

#### Manual service startup:
If automated script fails, start services manually:

```bash
# Terminal 1: NPCI Service
cd npci
npm install
node index.js

# Terminal 2: SBI Bank Service
cd bservices/sbi
npm install
npm start

# Terminal 3: ICICI Bank Service  
cd bservices/icici
npm install
npm start

# Terminal 4: UPI Frontend
cd upi
npm install
PORT=3003 npm run dev
```

### 2. "Account not found for this phone number"

**Cause:** No bank account exists for the phone number.

**Solution:**
1. Create bank accounts first using the test data script:
   ```bash
   ./create-test-data.sh  # Linux/Mac
   create-test-data.bat   # Windows
   ```

2. Or manually create accounts:
   ```bash
   # SBI Account
   curl -X POST http://localhost:3001/createAccount \
     -H "Content-Type: application/json" \
     -d '{"firstName": "John", "lastName": "Doe", "phone": "9876543210", "balance": 10000}'
   
   # ICICI Account  
   curl -X POST http://localhost:3002/createAccount \
     -H "Content-Type: application/json" \
     -d '{"firstName": "Jane", "lastName": "Smith", "phone": "9876543211", "balance": 5000}'
   ```

3. Verify account creation:
   ```bash
   curl http://localhost:3001/findAccountByPhone/9876543210
   curl http://localhost:3002/findAccountByPhone/9876543211
   ```

### 3. MongoDB Connection Issues

**Error:** "Error connecting to MongoDB"

**Solutions:**

#### Check MongoDB URI:
The system uses: `mongodb+srv://asdf:123@cluster0.yiknjct.mongodb.net/`

#### Test connection:
```bash
# Using MongoDB Compass or mongo shell
mongosh "mongodb+srv://asdf:123@cluster0.yiknjct.mongodb.net/"
```

#### Alternative: Use local MongoDB:
1. Install MongoDB locally
2. Update connection strings in:
   - `npci/index.js`
   - `bservices/sbi/index.js` 
   - `bservices/icici/index.js`

Change to: `mongodb://localhost:27017`

### 4. Port Already in Use

**Error:** "Port 3000 is already in use"

**Solutions:**

#### Kill processes on ports:
```bash
# Linux/Mac
kill -9 $(lsof -t -i:3000)
kill -9 $(lsof -t -i:3001)
kill -9 $(lsof -t -i:3002)
kill -9 $(lsof -t -i:3003)

# Windows  
for /f "tokens=5" %a in ('netstat -aon ^| findstr :3000') do taskkill /PID %a /F
for /f "tokens=5" %a in ('netstat -aon ^| findstr :3001') do taskkill /PID %a /F
for /f "tokens=5" %a in ('netstat -aon ^| findstr :3002') do taskkill /PID %a /F
for /f "tokens=5" %a in ('netstat -aon ^| findstr :3003') do taskkill /PID %a /F
```

#### Use different ports:
```bash
# Start with different ports
PORT=4000 node npci/index.js
PORT=4001 node bservices/sbi/index.js
PORT=4002 node bservices/icici/index.js
PORT=4003 npm run dev --prefix upi
```

### 5. "UPI account already exists"

This is not an error - it means you already created a UPI account for this phone number.

**Solution:** Use the login option instead of registration.

### 6. Dependencies Installation Issues

**Error:** npm install failures

**Solutions:**

#### Clear cache and reinstall:
```bash
npm run clean  # Cleans all node_modules
npm run install-all  # Reinstalls everything
```

#### Manual cleanup:
```bash
# Remove all node_modules
rm -rf */node_modules
rm -rf */package-lock.json

# Reinstall for each service
cd bservices/sbi && npm install && cd ../..
cd bservices/icici && npm install && cd ../..  
cd npci && npm install && cd ..
cd upi && npm install && cd ..
```

### 7. Frontend Build Issues

**Error:** Next.js compilation errors

**Solutions:**

#### Check Node.js version:
```bash
node --version  # Should be >= 18.0.0
npm --version   # Should be >= 8.0.0
```

#### Clear Next.js cache:
```bash
cd upi
rm -rf .next
npm install
npm run build
```

### 8. Cross-Bank Transactions Fail

**Cause:** Bank services not responding

**Solutions:**

#### Test bank services individually:
```bash
# Test SBI
curl http://localhost:3001/health

# Test ICICI
curl http://localhost:3002/health

# Test account lookup
curl http://localhost:3001/findAccountByPhone/9876543210
curl http://localhost:3002/findAccountByPhone/9876543213
```

#### Check logs:
```bash
# View service logs
tail -f logs/sbi.log
tail -f logs/icici.log  
tail -f logs/npci.log
tail -f logs/upi.log
```

## Service Health Check Commands

### Quick Status Check:
```bash
echo "=== UPI Service Status ==="
echo "NPCI (3000): $(curl -s http://localhost:3000/health | grep -o '"status":"[^"]*"' || echo "Not running")"
echo "SBI (3001): $(curl -s http://localhost:3001/health | grep -o '"status":"[^"]*"' || echo "Not running")"
echo "ICICI (3002): $(curl -s http://localhost:3002/health | grep -o '"status":"[^"]*"' || echo "Not running")"
echo "UPI Frontend (3003): $(curl -s -o /dev/null -w "%{http_code}" http://localhost:3003)"
```

### Test Complete Flow:
```bash
# 1. Create bank account
curl -X POST http://localhost:3001/createAccount \
  -H "Content-Type: application/json" \
  -d '{"firstName": "Test", "lastName": "User", "phone": "9999999999", "balance": 1000}'

# 2. Create UPI account
curl -X POST http://localhost:3000/create-upi-account \
  -H "Content-Type: application/json" \
  -d '{"phone": "9999999999"}'

# 3. Check balance  
curl http://localhost:3000/account-balance/9999999999
```

## Log Locations

All logs are stored in the `logs/` directory:
- `logs/sbi.log` - SBI Bank Service
- `logs/icici.log` - ICICI Bank Service  
- `logs/npci.log` - NPCI Service
- `logs/upi.log` - UPI Frontend
- `logs/sbi-install.log` - SBI npm install logs
- `logs/icici-install.log` - ICICI npm install logs
- `logs/npci-install.log` - NPCI npm install logs
- `logs/upi-install.log` - UPI npm install logs

## Getting Help

If issues persist:

1. Check logs for specific error messages
2. Ensure all dependencies are installed
3. Verify MongoDB connection
4. Test each service individually
5. Use the manual startup method
6. Check firewall/antivirus blocking ports

For additional support, check the service logs and ensure your system meets the requirements:
- Node.js >= 18.0.0
- npm >= 8.0.0
- Internet connection for MongoDB Atlas
- Available ports: 3000, 3001, 3002, 3003
# 🏦 UPI Service Architecture

A complete **Unified Payments Interface (UPI)** implementation featuring a mobile web application, NPCI gateway service, and multiple bank service APIs. This project demonstrates a full-stack UPI ecosystem with real-time transactions, cross-bank transfers, and modern mobile UI.

## 🌟 Features

### 🔥 Core UPI Functionality
- **Cross-Bank Transactions**: Transfer money between different banks (SBI ↔ ICICI)
- **Real-time Balance Updates**: Instant balance synchronization across services
- **UPI Account Management**: Create and manage UPI accounts linked to bank accounts
- **Transaction History**: Complete audit trail of all transactions
- **Phone-based Account Lookup**: Find accounts using mobile numbers

### 📱 Mobile Web Application
- **Responsive Design**: Mobile-first UI built with Next.js and Tailwind CSS
- **Session Persistence**: Login state survives page refreshes
- **Real-time Notifications**: Instant alerts for received payments
- **Intuitive UX**: Modern, banking-grade user interface
- **Secure Authentication**: Phone number-based authentication system

### 🏛️ Banking Services
- **SBI Bank Service**: Complete banking API with account management
- **ICICI Bank Service**: Full-featured banking service with transaction support
- **NPCI Gateway**: Central coordination service for inter-bank transactions
- **MongoDB Integration**: Persistent data storage for all services

## 🏗️ Architecture Overview

```
┌─────────────────┐
│   UPI Mobile    │
│   Application   │  ← Frontend (Next.js + Tailwind CSS)
│  Port: 3003     │
└─────────┬───────┘
          │
          ▼
┌─────────────────┐
│  NPCI Gateway   │  ← Central Service (Express.js + MongoDB)
│   Port: 3000    │
└─────────┬───────┘
          │
     ┌────┴────┐
     ▼         ▼
┌─────────┐ ┌─────────┐
│   SBI   │ │  ICICI  │  ← Bank Services (Express.js + MongoDB)
│Port:3001│ │Port:3002│
└─────────┘ └─────────┘
```

## 📁 Project Structure

```
jaiupi/
├── 📱 upi/                    # Frontend Application (Next.js)
│   ├── app/                   # Next.js App Router
│   ├── lib/                   # Configuration & Utilities
│   └── package.json           # Frontend dependencies
│
├── 🏛️ bservices/             # Banking Services
│   ├── sbi/                   # State Bank of India API
│   │   ├── index.js           # SBI service implementation
│   │   └── package.json       # SBI dependencies
│   └── icici/                 # ICICI Bank API
│       ├── index.js           # ICICI service implementation
│       └── package.json       # ICICI dependencies
│
├── 🔄 npci/                  # NPCI Gateway Service
│   ├── index.js              # NPCI service implementation
│   └── package.json          # NPCI dependencies
│
├── 🚀 start-all.sh           # Linux/Mac startup script
├── 🚀 start-all.bat          # Windows startup script
└── 📋 README.md              # This file
```

## 🚀 Quick Start

### Prerequisites
- **Node.js** (v16 or higher)
- **MongoDB** (running on default port)
- **Git** (for cloning)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd jaiupi
   ```

2. **Start all services**
   
   **Linux/Mac:**
   ```bash
   chmod +x start-all.sh
   ./start-all.sh
   ```
   
   **Windows:**
   ```bash
   start-all.bat
   ```

3. **Access the application**
   ```
   🌐 UPI Mobile App: http://localhost:3003
   ```

### Service URLs
- **UPI Frontend**: `http://localhost:3003` - Main mobile application
- **NPCI Gateway**: `http://localhost:3000` - Central coordination service
- **SBI Bank**: `http://localhost:3001` - SBI banking API
- **ICICI Bank**: `http://localhost:3002` - ICICI banking API

## 📖 API Documentation

### 🔄 NPCI Gateway Service (Port 3000)

#### Authentication & UPI Management
```http
POST /create-upi-account
Content-Type: application/json
{
  "phone": "9876543210",
  "pin": "1234",
  "bankName": "sbi"
}
```

```http
POST /login
Content-Type: application/json
{
  "phone": "9876543210",
  "pin": "1234"
}
```

#### Balance & Transactions
```http
GET /account-balance/:phone
Response: { "balance": 5000, "accountNumber": "123456789" }
```

```http
POST /transfer
Content-Type: application/json
{
  "fromPhone": "9876543210",
  "toPhone": "9876543211",
  "amount": 100,
  "description": "Payment for coffee"
}
```

```http
GET /transaction-history/:phone
Response: [
  {
    "type": "debit",
    "amount": 100,
    "description": "Payment for coffee",
    "timestamp": "2023-..."
  }
]
```

### 🏦 Bank Services (SBI: 3001, ICICI: 3002)

#### Account Management
```http
GET /accounts
Response: [{ "accountNumber": "123456789", "balance": 5000 }]
```

```http
POST /create-account
Content-Type: application/json
{
  "accountNumber": "123456789",
  "accountHolderName": "John Doe",
  "phone": "9876543210",
  "initialBalance": 5000
}
```

#### Transactions
```http
POST /credit
Content-Type: application/json
{
  "accountNumber": "123456789",
  "amount": 100,
  "description": "UPI Credit"
}
```

```http
POST /debit
Content-Type: application/json
{
  "accountNumber": "123456789",
  "amount": 100,
  "description": "UPI Debit"
}
```

## 🔧 Configuration

### Environment Configuration
The system is configured for network deployment with configurable IP addresses.

**API Configuration (`upi/lib/config.ts`):**
```typescript
const API_CONFIG = {
  npciUrl: 'http://192.168.1.103:3000',
  sbiUrl: 'http://192.168.1.103:3001',
  iciciUrl: 'http://192.168.1.103:3002'
};
```

### Database Configuration
Each service uses its own MongoDB database:
- **NPCI**: `upi_npci` database
- **SBI**: `upi_sbi` database  
- **ICICI**: `upi_icici` database

## 🧪 Testing the System

### 1. Create Bank Accounts
```bash
# Create SBI Account
curl -X POST http://192.168.1.103:3001/create-account \
  -H "Content-Type: application/json" \
  -d '{
    "accountNumber": "123456789",
    "accountHolderName": "John Doe",
    "phone": "9876543210",
    "initialBalance": 10000
  }'

# Create ICICI Account  
curl -X POST http://192.168.1.103:3002/create-account \
  -H "Content-Type: application/json" \
  -d '{
    "accountNumber": "987654321",
    "accountHolderName": "Jane Smith", 
    "phone": "9876543211",
    "initialBalance": 8000
  }'
```

### 2. Create UPI Accounts
```bash
# Create UPI account for John (SBI)
curl -X POST http://192.168.1.103:3000/create-upi-account \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "9876543210",
    "pin": "1234",
    "bankName": "sbi"
  }'

# Create UPI account for Jane (ICICI)
curl -X POST http://192.168.1.103:3000/create-upi-account \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "9876543211", 
    "pin": "5678",
    "bankName": "icici"
  }'
```

### 3. Perform Cross-Bank Transfer
```bash
# Transfer ₹500 from John (SBI) to Jane (ICICI)
curl -X POST http://192.168.1.103:3000/transfer \
  -H "Content-Type: application/json" \
  -d '{
    "fromPhone": "9876543210",
    "toPhone": "9876543211",
    "amount": 500,
    "description": "Cross-bank transfer test"
  }'
```

## 🔍 Monitoring & Logs

### Log Files
All service logs are stored in the `logs/` directory:
```
logs/
├── sbi.log           # SBI Bank Service logs
├── icici.log         # ICICI Bank Service logs  
├── npci.log          # NPCI Gateway logs
└── upi.log           # Frontend application logs
```

### Health Checks
```bash
# Check service health
curl http://192.168.1.103:3001/health  # SBI
curl http://192.168.1.103:3002/health  # ICICI
curl http://192.168.1.103:3000/        # NPCI
curl http://192.168.1.103:3003/        # UPI App
```

## 🛑 Stopping Services

**Linux/Mac:**
```bash
./stop-all.sh
```

**Windows:**
```bash
stop-all.bat
```

**Manual Cleanup:**
```bash
# Kill services by port
kill -9 $(lsof -t -i:3000)  # NPCI
kill -9 $(lsof -t -i:3001)  # SBI  
kill -9 $(lsof -t -i:3002)  # ICICI
kill -9 $(lsof -t -i:3003)  # UPI App
```

## 🔐 Security Features

- **PIN-based Authentication**: Secure 4-digit PIN system
- **Session Management**: Secure session handling with automatic cleanup
- **Input Validation**: Comprehensive validation on all API endpoints
- **CORS Protection**: Configured CORS policies for secure communication
- **Transaction Validation**: Amount and account validation for all transfers

## 🚧 Development

### Adding a New Bank Service

1. **Create service directory**:
   ```bash
   mkdir bservices/newbank
   cd bservices/newbank
   ```

2. **Initialize package.json**:
   ```json
   {
     "name": "newbank-service",
     "version": "1.0.0",
     "dependencies": {
       "express": "^4.18.2",
       "mongodb": "^6.0.0",
       "cors": "^2.8.5"
     }
   }
   ```

3. **Update NPCI configuration** to include the new bank
4. **Update startup scripts** to launch the new service

### Development Commands

```bash
# Run individual services for development
cd bservices/sbi && npm run dev
cd bservices/icici && npm run dev  
cd npci && npm run dev
cd upi && npm run dev
```

## 💻 Technology Stack

- **Backend**: Node.js, Express.js
- **Database**: MongoDB Atlas
- **Frontend**: Next.js 15, React 19, TypeScript
- **Styling**: Tailwind CSS v4
- **HTTP Client**: Fetch API
- **Development Tools**: Turbopack, ESLint

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🙋‍♂️ Support

For support and questions:
- Create an issue in the repository
- Check the logs in the `logs/` directory for troubleshooting
- Review the API documentation above

## 🔄 Updates & Roadmap

### Current Version: v1.0.0
- ✅ Complete UPI functionality
- ✅ Cross-bank transfers  
- ✅ Mobile-responsive UI
- ✅ Real-time notifications
- ✅ Session persistence

### Planned Features
- 🔄 QR code payments
- 🔄 Merchant payment integration
- 🔄 Transaction limits and controls
- 🔄 Multi-language support
- 🔄 Enhanced security features

---

**⚡ Built with Node.js, Express.js, Next.js, MongoDB, and ❤️**
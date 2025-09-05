#!/bin/bash

# UPI Service Startup Script
# This script starts all services required for the UPI system

echo "🚀 Starting UPI Service Architecture..."
echo "=====================================\n"

# Function to check if a port is available
check_port() {
    local port=$1
    local service=$2
    if lsof -i :$port > /dev/null 2>&1; then
        echo "⚠️  Port $port is already in use. Please stop the service running on port $port first."
        echo "   You can kill it with: kill -9 \$(lsof -t -i:$port)"
        exit 1
    fi
}

# Check if all required ports are available
echo "📋 Checking port availability..."
check_port 3000 "NPCI Service"
check_port 3001 "SBI Bank Service"  
check_port 3002 "ICICI Bank Service"
check_port 3003 "UPI Frontend"

echo "✅ All ports are available\n"

# Create logs directory
mkdir -p logs

# Start SBI Bank Service
echo "🏦 Starting SBI Bank Service (Port 3001)..."
cd bservices/sbi
npm install > ../../logs/sbi-install.log 2>&1
node index.js > ../../logs/sbi.log 2>&1 &
SBI_PID=$!
echo "   SBI Service PID: $SBI_PID"
cd ../..

# Wait a moment
sleep 2

# Start ICICI Bank Service  
echo "🏦 Starting ICICI Bank Service (Port 3002)..."
cd bservices/icici
npm install > ../../logs/icici-install.log 2>&1
node index.js > ../../logs/icici.log 2>&1 &
ICICI_PID=$!
echo "   ICICI Service PID: $ICICI_PID"
cd ../..

# Wait a moment
sleep 2

# Start NPCI Service
echo "🔄 Starting NPCI Service (Port 3000)..."
cd npci
npm install > ../logs/npci-install.log 2>&1
node index.js > ../logs/npci.log 2>&1 &
NPCI_PID=$!
echo "   NPCI Service PID: $NPCI_PID"
cd ..

# Wait a moment
sleep 3

# Start UPI Frontend
echo "💻 Starting UPI Frontend (Port 3003)..."
cd upi
npm install > ../logs/upi-install.log 2>&1
npm run dev > ../logs/upi.log 2>&1 &
UPI_PID=$!
echo "   UPI Frontend PID: $UPI_PID"
cd ..

# Save PIDs for cleanup
echo "$SBI_PID" > logs/sbi.pid
echo "$ICICI_PID" > logs/icici.pid  
echo "$NPCI_PID" > logs/npci.pid
echo "$UPI_PID" > logs/upi.pid

echo "\n🎉 All services started successfully!"
echo "=====================================\n"

echo "📱 Service URLs:"
echo "   • UPI Mobile App: http://localhost:3003"
echo "   • NPCI Service: http://localhost:3000" 
echo "   • SBI Bank API: http://localhost:3001"
echo "   • ICICI Bank API: http://localhost:3002"

echo "\n📊 Service Status:"
echo "   • SBI Bank Service (PID: $SBI_PID)"
echo "   • ICICI Bank Service (PID: $ICICI_PID)"  
echo "   • NPCI Service (PID: $NPCI_PID)"
echo "   • UPI Frontend (PID: $UPI_PID)"

echo "\n📄 Logs are available in the 'logs/' directory"
echo "   • logs/sbi.log - SBI Bank Service logs"
echo "   • logs/icici.log - ICICI Bank Service logs"
echo "   • logs/npci.log - NPCI Service logs" 
echo "   • logs/upi.log - UPI Frontend logs"

echo "\n🛑 To stop all services, run: ./stop-all.sh"
echo "   Or press Ctrl+C and run the stop script"

echo "\n⏳ Waiting for services to fully start (10 seconds)..."
sleep 10

# Check if services are responding
echo "🔍 Checking service health..."

# Check SBI
if curl -s http://localhost:3001/health > /dev/null; then
    echo "   ✅ SBI Bank Service is responding"
else
    echo "   ❌ SBI Bank Service is not responding"
fi

# Check ICICI  
if curl -s http://localhost:3002/health > /dev/null; then
    echo "   ✅ ICICI Bank Service is responding"
else
    echo "   ❌ ICICI Bank Service is not responding"
fi

# Check NPCI (no health endpoint, try a simple request)
if curl -s -f http://localhost:3000 > /dev/null 2>&1; then
    echo "   ✅ NPCI Service is responding"
else
    echo "   ⚠️  NPCI Service may still be starting up"
fi

# Check UPI Frontend
if curl -s -f http://localhost:3003 > /dev/null 2>&1; then
    echo "   ✅ UPI Frontend is responding"  
else
    echo "   ⚠️  UPI Frontend may still be starting up"
fi

echo "\n🚀 UPI System is ready!"
echo "   Visit http://localhost:3003 to access the UPI Mobile App"
echo "\n   To test the system:"
echo "   1. Create bank accounts using the API endpoints"
echo "   2. Register UPI accounts via the mobile app"
echo "   3. Perform transactions between accounts"

# Keep script running to show logs
echo "\n📄 Live logs (Press Ctrl+C to exit):"
echo "=====================================\n"

# Trap SIGINT to cleanup on Ctrl+C
trap 'echo "\n🛑 Stopping all services..."; ./stop-all.sh; exit' INT

# Show live logs from all services
tail -f logs/sbi.log logs/icici.log logs/npci.log logs/upi.log
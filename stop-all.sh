#!/bin/bash

# UPI Service Shutdown Script
# This script stops all UPI services

echo "🛑 Stopping UPI Service Architecture..."
echo "======================================"

# Function to stop a service by PID file
stop_service() {
    local service_name=$1
    local pid_file="logs/${service_name}.pid"
    
    if [ -f "$pid_file" ]; then
        local pid=$(cat "$pid_file")
        if ps -p $pid > /dev/null 2>&1; then
            echo "🔴 Stopping $service_name (PID: $pid)..."
            kill -TERM $pid
            sleep 2
            
            # Force kill if still running
            if ps -p $pid > /dev/null 2>&1; then
                echo "   Force killing $service_name..."
                kill -9 $pid
            fi
            
            echo "   ✅ $service_name stopped"
        else
            echo "   ⚠️  $service_name was not running (PID: $pid not found)"
        fi
        rm -f "$pid_file"
    else
        echo "   ⚠️  No PID file found for $service_name"
    fi
}

# Stop all services
stop_service "SBI Bank Service"
stop_service "ICICI Bank Service" 
stop_service "NPCI Service"
stop_service "UPI Frontend"

# Also kill any remaining processes on the known ports
echo "\n🧹 Cleaning up any remaining processes..."

# Kill processes on UPI ports
for port in 3000 3001 3002 3003; do
    local pids=$(lsof -t -i:$port 2>/dev/null)
    if [ -n "$pids" ]; then
        echo "   🔪 Killing processes on port $port: $pids"
        kill -9 $pids 2>/dev/null
    fi
done

# Clean up log files (optional)
echo "\n🗑️  Log cleanup:"
echo "   Log files are preserved in logs/ directory"
echo "   To clear logs, run: rm -f logs/*.log"

echo "\n✅ All UPI services have been stopped!"
echo "   You can restart the system with: ./start-all.sh"
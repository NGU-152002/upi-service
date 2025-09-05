# Cross-Machine Setup Guide

This guide explains how to run the UPI frontend on a different machine than the backend services.

## Quick Setup

### Step 1: Find Your Backend Server IP

On the machine running the backend services, find the IP address:

**Windows:**
```cmd
ipconfig
```
Look for "IPv4 Address" (e.g., `192.168.1.100`)

**Linux/Mac:**
```bash
ip addr show
# or
ifconfig
```
Look for your network interface IP (e.g., `192.168.1.100`)

### Step 2: Configure Frontend

On the machine where you want to run the frontend:

1. **Edit the environment file:**
   ```bash
   cd upi
   cp .env.example .env.local
   nano .env.local  # or any text editor
   ```

2. **Update the backend host:**
   ```env
   NEXT_PUBLIC_BACKEND_HOST=192.168.1.100
   ```
   Replace `192.168.1.100` with your actual backend server IP.

### Step 3: Start Services

1. **On Backend Machine:**
   ```bash
   ./start-all.sh
   ```
   The services will now accept connections from other machines.

2. **On Frontend Machine:**
   ```bash
   cd upi
   npm install
   npm run dev
   ```

### Step 4: Access the App

Visit `http://localhost:3003` on the frontend machine.

## Detailed Configuration

### Environment Variables

The frontend supports these environment variables in `.env.local`:

```env
# Backend server IP or hostname
NEXT_PUBLIC_BACKEND_HOST=192.168.1.100

# Alternative examples:
# NEXT_PUBLIC_BACKEND_HOST=localhost        (same machine)
# NEXT_PUBLIC_BACKEND_HOST=myserver.com     (remote server)
# NEXT_PUBLIC_BACKEND_HOST=10.0.0.100       (different subnet)
```

### Backend Service URLs

The frontend automatically constructs URLs based on the backend host:

- NPCI Service: `http://{BACKEND_HOST}:3000`
- SBI Bank: `http://{BACKEND_HOST}:3001`
- ICICI Bank: `http://{BACKEND_HOST}:3002`
- UPI Frontend: `http://localhost:3003` (or your chosen port)

### Network Configuration

#### Backend Services Binding

All backend services now bind to `0.0.0.0` (all interfaces) instead of just `localhost`, allowing external connections.

#### Firewall Configuration

**Windows (Backend Machine):**
```cmd
# Allow ports through Windows Firewall
netsh advfirewall firewall add rule name="UPI NPCI" dir=in action=allow protocol=TCP localport=3000
netsh advfirewall firewall add rule name="UPI SBI" dir=in action=allow protocol=TCP localport=3001
netsh advfirewall firewall add rule name="UPI ICICI" dir=in action=allow protocol=TCP localport=3002
```

**Linux (Backend Machine):**
```bash
# Using ufw
sudo ufw allow 3000
sudo ufw allow 3001
sudo ufw allow 3002

# Using iptables
sudo iptables -A INPUT -p tcp --dport 3000 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 3001 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 3002 -j ACCEPT
```

## Troubleshooting

### Connection Refused Errors

1. **Check if backend services are running:**
   ```bash
   # On backend machine
   curl http://localhost:3000/health
   curl http://localhost:3001/health
   curl http://localhost:3002/health
   ```

2. **Test from frontend machine:**
   ```bash
   # Replace 192.168.1.100 with your backend IP
   curl http://192.168.1.100:3000/health
   ```

3. **Check firewall settings:**
   - Ensure ports 3000, 3001, 3002 are open on backend machine
   - Check antivirus/security software blocking connections

### DNS Resolution Issues

If using hostnames instead of IP addresses:

1. **Add to hosts file (Frontend Machine):**
   
   **Windows:** `C:\Windows\System32\drivers\etc\hosts`
   **Linux/Mac:** `/etc/hosts`
   
   ```
   192.168.1.100  backend-server
   ```

2. **Use hostname in config:**
   ```env
   NEXT_PUBLIC_BACKEND_HOST=backend-server
   ```

### CORS Issues

All backend services now include CORS headers. If you still face issues:

1. **Check browser console** for CORS errors
2. **Restart backend services** after making changes
3. **Clear browser cache** and reload

### Performance Optimization

For better performance across networks:

1. **Use wired connections** when possible
2. **Ensure both machines are on same subnet** for best performance
3. **Consider using a reverse proxy** (nginx) on backend machine for production

## Testing Cross-Machine Setup

Use this quick test:

```bash
# On frontend machine, replace IP with your backend IP
curl http://192.168.1.100:3000/health

# Expected response:
{"status":"NPCI Service is running","timestamp":"2025-01-...","connected_banks":["SBI","ICICI"]}
```

## Production Considerations

For production deployment:

1. **Use HTTPS** instead of HTTP
2. **Set up proper DNS** instead of IP addresses
3. **Configure load balancer** if scaling
4. **Use environment-specific configs** for different environments
5. **Implement API authentication** and rate limiting

## Example Network Topologies

### Same Network (Recommended)
```
Backend Server (192.168.1.100)    Frontend Machine (192.168.1.101)
├── NPCI :3000                    └── Next.js :3000
├── SBI :3001                         │
└── ICICI :3002                       └── Connects to → 192.168.1.100
```

### Different Networks (VPN/Internet)
```
Backend Server (Remote IP)        Frontend Machine (Local)
├── NPCI :3000                   └── Next.js :3000
├── SBI :3001                         │  
└── ICICI :3002                       └── Connects to → remote-ip:ports
```

This setup enables you to run the UPI system across multiple machines while maintaining full functionality!
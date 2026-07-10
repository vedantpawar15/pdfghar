#!/bin/bash

echo "=========================================="
echo "Connection Troubleshooting Script"
echo "=========================================="
echo ""

# Step 1: Check if containers are running
echo "1. Checking container status..."
docker compose ps
echo ""

# Step 2: Check if nginx is listening inside container
echo "2. Checking if nginx is listening on port 80..."
docker compose exec nginx netstat -tlnp 2>/dev/null | grep :80 || docker compose exec nginx ss -tlnp 2>/dev/null | grep :80
echo ""

# Step 3: Test internal connectivity
echo "3. Testing internal service connectivity..."
echo "   - LibreOffice API (from host):"
curl -s http://localhost:3000/health 2>/dev/null || echo "   ❌ Cannot reach LibreOffice API on port 3000"
echo ""

echo "   - LibreOffice API (from nginx container):"
docker compose exec nginx wget -q -O- http://libreoffice-api:3000/health 2>/dev/null || echo "   ❌ Nginx cannot reach LibreOffice API"
echo ""

echo "   - Python API (from host):"
curl -s http://localhost:3001/health 2>/dev/null || echo "   ❌ Cannot reach Python API on port 3001"
echo ""

echo "   - Nginx (from host):"
curl -s http://localhost/health 2>/dev/null || echo "   ❌ Cannot reach Nginx on port 80"
echo ""

# Step 4: Check nginx logs
echo "4. Recent nginx logs:"
docker compose logs --tail=20 nginx
echo ""

# Step 5: Check if port 80 is bound to host
echo "5. Checking if port 80 is bound on host:"
sudo netstat -tlnp | grep :80 || sudo ss -tlnp | grep :80 || echo "   ⚠️  Port 80 not bound (check firewall)"
echo ""

# Step 6: Test from inside nginx container
echo "6. Testing nginx configuration:"
docker compose exec nginx nginx -t
echo ""

echo "=========================================="
echo "AWS Lightsail Firewall Configuration"
echo "=========================================="
echo ""
echo "⚠️  IMPORTANT: AWS Lightsail blocks ports by default!"
echo ""
echo "To fix connection refused errors, you MUST configure firewall:"
echo ""
echo "Option 1: Via AWS Console (Recommended)"
echo "  1. Go to: https://lightsail.aws.amazon.com"
echo "  2. Click your instance: libreoffice-api"
echo "  3. Go to 'Networking' tab"
echo "  4. Click 'Add rule' and add:"
echo "     - Application: HTTP"
echo "     - Port: 80"
echo "     - Source: Anywhere (0.0.0.0/0)"
echo "  5. Click 'Add rule' again and add:"
echo "     - Application: HTTPS"
echo "     - Port: 443"
echo "     - Source: Anywhere (0.0.0.0/0)"
echo "  6. Click 'Save'"
echo ""
echo "Option 2: Via AWS CLI (if installed)"
echo "  aws lightsail open-instance-public-ports \\"
echo "    --instance-name libreoffice-api \\"
echo "    --port-info fromPort=80,toPort=80,protocol=tcp \\"
echo "    --port-info fromPort=443,toPort=443,protocol=tcp"
echo ""
echo "=========================================="
echo "After configuring firewall, test again:"
echo "  curl http://13.202.143.159/health"
echo "=========================================="


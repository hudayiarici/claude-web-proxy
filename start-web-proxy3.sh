#!/bin/bash

# Script'in bulunduğu dizine git
cd "$(dirname "$0")"

# Start the Node.js server
echo "🚀 Claude Web Proxy başlatılıyor..."
echo "💡 İlk açılışta bir Chrome penceresi açılacak. Lütfen Claude.ai hesabına giriş yapın."
echo "💡 Giriş yaptıktan sonra terminale dönüp bekleyebilirsiniz."
echo "----------------------------------------------------------------"

CLAUDE_PROFILE=claude_user_data3 node server.js
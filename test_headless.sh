#!/bin/bash
# Headless browser smoke test using Chrome
CHROME="/Users/adam/.cache/puppeteer/chrome/mac_arm-158.0.8127.91/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
PAGES=("index.html" "tourism.html" "biodiversity.html" "environment.html" "investment.html")
MODES=("mock" "real")

# Start HTTP server
python3 -m http.server 8765 &>/dev/null &
SERVER_PID=$!
sleep 2

for mode in "${MODES[@]}"; do
  for page in "${PAGES[@]}"; do
    url="http://localhost:8765/${page}?data=${mode}"
    output=$("$CHROME" --headless=new --disable-gpu --no-sandbox --run-all-compositor-stages-before-draw --virtual-time-budget=5000 "$url" 2>&1 | head -50)
    # Check for "Data unavailable" in console
    if echo "$output" | grep -q "Data unavailable"; then
      echo "FAIL: $page?data=$mode - 'Data unavailable' detected"
    else
      echo "PASS: $page?data=$mode"
    fi
  done
done

kill $SERVER_PID 2>/dev/null

#!/bin/sh
# Rebuilds show/app.js after changing anything in show/src. Needs Node: npm i three@0.187 esbuild
cd "$(dirname "$0")/.." && npx esbuild show/src/main.js --bundle --minify --format=iife --target=es2022 --outfile=show/app.js

#!/bin/sh

cd /azure-trial
npm run build
npm run package
npm run package-dev
mkdir -p /vsix-output
mv ./*.vsix /vsix-output/

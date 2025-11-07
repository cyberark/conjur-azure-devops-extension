#!/bin/sh

cd secretBatchRetrievalConnector
npm install
cd ..
tfx extension create --override "{\"version\": \"$BUILD_NUMBER\"}" --manifest-globs vss-extension.json
tfx extension create --override "{\"version\": \"$BUILD_NUMBER\"}" --manifest-globs vss-extension-dev.json
#!/bin/sh

cd secretBatchRetrievalConnector
npm install
cd ..

tfx extension create --override "{\"version\": \"$COLLECTION_VERSION\"}" --manifest-globs vss-extension.json
tfx extension create --override "{\"version\": \"$COLLECTION_VERSION\"}" --manifest-globs vss-extension-dev.json
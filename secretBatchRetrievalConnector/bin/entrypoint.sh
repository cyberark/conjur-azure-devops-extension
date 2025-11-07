#!/bin/sh

cd secretBatchRetrievalConnector
npm install
cd ..

export COLLECTION_VERSION="$(cat "$REPO/VERSION" | cut -d'-' -f1)"

tfx extension create --override "{\"version\": \"$COLLECTION_VERSION\"}" --manifest-globs vss-extension.json
tfx extension create --override "{\"version\": \"$COLLECTION_VERSION\"}" --manifest-globs vss-extension-dev.json
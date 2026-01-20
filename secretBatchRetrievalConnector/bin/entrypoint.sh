#!/bin/sh

tfx extension create --override "{\"version\": \"$COLLECTION_VERSION\"}" --manifest-globs vss-extension.json

tfx extension create --override "{\"version\": \"$COLLECTION_VERSION\"}" --manifest-globs vss-extension-dev.json

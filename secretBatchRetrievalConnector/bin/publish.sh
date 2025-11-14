#!/bin/bash -e

az login --service-principal --username "$AZURE_USERNAME" --password "$AZURE_PASSWORD" --tenant "$AZURE_TENANT"

PAT="$(az account get-access-token --resource 499b84ac-1321-427f-aa17-267ca6975798 --query 'accessToken' -o tsv)"

tfx extension publish --vsix "CyberArk.cyberark-conjur-credentials-$TARGET_VERSION.vsix" --auth_type pat --token "$PAT"
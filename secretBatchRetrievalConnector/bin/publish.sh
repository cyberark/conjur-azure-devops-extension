#!/bin/bash -e

set -euo pipefail
: "${AZURE_USERNAME:?AZURE_USERNAME is required}"
: "${AZURE_PASSWORD:?AZURE_PASSWORD is required}"
: "${AZURE_TENANT:?AZURE_TENANT is required}"
: "${TARGET_VERSION:?TARGET_VERSION is required}"

echo "Starting Azure DevOps extension publish for version $TARGET_VERSION"

response=$(curl -s -w "\n%{http_code}" --max-time 30 --retry 3 --retry-delay 2 -X POST \
  -d "grant_type=client_credentials&client_id=$AZURE_USERNAME&client_secret=$AZURE_PASSWORD&scope=499b84ac-1321-427f-aa17-267ca6975798/.default" \
  "https://login.microsoftonline.com/$AZURE_TENANT/oauth2/v2.0/token")

http_code=$(echo "$response" | tail -n1)
body=$(echo "$response" | sed '$d')

if [ "$http_code" != "200" ]; then
  echo "Failed to authenticate with Azure (HTTP $http_code)" >&2
  # Log error without exposing sensitive data
  echo "$body" | jq -r '.error_description // .error // "Unknown error"' >&2
  exit 1
fi

PAT=$(echo "$body" | jq -r .access_token)

if [ -z "$PAT" ] || [ "$PAT" = "null" ]; then
  echo "Failed to extract access token from response" >&2
  exit 1
fi
echo "Successfully authenticated with Azure"

echo "Publishing extension..."
tfx extension publish --vsix "./CyberArk.cyberark-conjur-credentials-$TARGET_VERSION.vsix" --auth_type pat --token "$PAT"
echo "Extension published successfully"
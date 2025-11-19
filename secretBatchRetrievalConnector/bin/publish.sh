#!/bin/bash -e

set -euo pipefail
: "${AZURE_USERNAME:?AZURE_USERNAME is required}"
: "${AZURE_PASSWORD:?AZURE_PASSWORD is required}"
: "${AZURE_TENANT:?AZURE_TENANT is required}"
: "${TARGET_VERSION:?TARGET_VERSION is required}"

echo "Starting Azure DevOps extension publish for version $TARGET_VERSION"
PAT=$(timeout 120 docker run --rm \
  -e AZURE_USERNAME="$AZURE_USERNAME" \
  -e AZURE_PASSWORD="$AZURE_PASSWORD" \
  -e AZURE_TENANT="$AZURE_TENANT" \
  mcr.microsoft.com/azure-cli:2.80.0-azurelinux3.0 \
  bash -c "az login \
    --service-principal \
    --username \"\$AZURE_USERNAME\" \
    --password \"\$AZURE_PASSWORD\" \
    --tenant \"\$AZURE_TENANT\" && \
  az account get-access-token \
    --query accessToken \
    --output tsv \
    --resource 499b84ac-1321-427f-aa17-267ca6975798")

if [ -z "$PAT" ] || [ "$PAT" = "null" ]; then
  echo "Failed to extract Entra access token" >&2
  exit 1
fi
echo "Successfully authenticated with Azure"

echo "Publishing extension..."
docker run --rm \
  -e TARGET_VERSION="$TARGET_VERSION" \
  -v "$PWD/CyberArk.cyberark-conjur-credentials-$TARGET_VERSION.vsix:/extension.vsix" \
  node:18-alpine \
  sh -c 'npx --yes tfx-cli extension publish --vsix "/extension.vsix" --auth-type pat --token "$1"' -- "$PAT"
echo "Extension published successfully"
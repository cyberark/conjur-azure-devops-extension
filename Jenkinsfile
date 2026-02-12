#!/usr/bin/env groovy

// This is a template Jenkinsfile for builds and the automated release project

// Automated release, promotion and dependencies
properties([
  // Include the automated release parameters for the build
  release.addParams(),
])

// Performs release promotion.  No other stages will be run
if (params.MODE == "PROMOTE") {

  release.promote(params.VERSION_TO_PROMOTE) { infrapool, sourceVersion, targetVersion, assetDirectory ->
    // Any assets from sourceVersion Github release are available in assetDirectory
    // Any version number updates from sourceVersion to targetVersion occur here
    // Any publishing of targetVersion artifacts occur here
    // Anything added to assetDirectory will be attached to the Github Release
    infrapool.agentSh """
      ls "${assetDirectory}"
      cp "${assetDirectory}/CyberArk.cyberark-conjur-credentials-${targetVersion}.vsix" "./CyberArk.cyberark-conjur-credentials-${targetVersion}.vsix"
      
      export TARGET_VERSION="${targetVersion}"
      summon -f ./secrets_publish.yml ./secretBatchRetrievalConnector/bin/publish.sh
    """
  }
  // here we copy the release from github enterprise to github.com
  release.copyEnterpriseRelease(params.VERSION_TO_PROMOTE)
  return
}

pipeline {
  agent { label 'conjur-enterprise-common-agent' }

  options {
    timestamps()
    buildDiscarder(logRotator(numToKeepStr: '30'))
  }

  triggers {
    cron(getDailyCronString())
  }

  environment {
    // Sets the MODE to the specified or autocalculated value as appropriate
    MODE = release.canonicalizeMode()
  }

  stages {
    // Aborts any builds triggered by another project that wouldn't include any changes
    stage ("Skip build if triggering job didn't create a release") {
      when {
        expression {
          MODE == "SKIP"
        }
      }
      steps {
        script {
          currentBuild.result = 'ABORTED'
          error("Aborting build because this build was triggered from upstream, but no release was built")
        }
      }
    }

    stage('Get InfraPool ExecutorV2 Agent') {
      steps {
        script {
          // Request ExecutorV2 agents for 1 hour(s)
          INFRAPOOL_EXECUTORV2_AGENT_0 = getInfraPoolAgent.connected(type: "ExecutorV2", quantity: 1, duration: 1)[0]
        }
      }
    }

    // Generates a VERSION file based on the current build number and latest version in CHANGELOG.md
    stage('Validate Changelog and set version') {
      steps {
        script {
          updateVersion(INFRAPOOL_EXECUTORV2_AGENT_0, "CHANGELOG.md", "${BUILD_NUMBER}")
        }
      }
    }

    stage('Build') {
      steps {
        script {
          sourceServer = "cyberark.jfrog.io"
          sourceRegistry = "${sourceServer}/artifactory/api/npm/conjur-npm-virtual"
          sourceDockerRegistry = "${sourceServer}"

          // For non-main branches
          artifactoryCreds = artifactoryManagement.getCredentials("reader", "cloud")

          // For main branch
          // artifactoryCreds = artifactoryManagement.getCredentials("prodDeployer", "cloud")

          withCredentials(artifactoryCreds) {
            // Write credentials to local tmp files
            def userpass = "${ARTIFACTORY_USERNAME}:${ARTIFACTORY_PASSWORD}"
            def auth = userpass.bytes.encodeBase64().toString()
            npmrcContent = """registry=https://${sourceRegistry}
            //${sourceRegistry}/:_auth=${auth}
            always-auth=true
            """
            writeFile file: '/tmp/npmrc', text: npmrcContent

            // Copy credential files to agent
            INFRAPOOL_EXECUTORV2_AGENT_0.agentPut from: '/tmp/npmrc', to: '/tmp/npmrc'

            // Building extension with infrapool agent
            INFRAPOOL_EXECUTORV2_AGENT_0.agentSh './secretBatchRetrievalConnector/bin/build'
            INFRAPOOL_EXECUTORV2_AGENT_0.agentArchiveArtifacts artifacts: "*.vsix", fingerprint: true

          }
        }
      }
    }

    stage('Run Tests (OSS)') {
      steps {
        script {
          INFRAPOOL_EXECUTORV2_AGENT_0.agentSh './secretBatchRetrievalConnector/bin/test oss'
        }
      }
    }

    stage('Run Tests (Enterprise)') {
      steps {
        script {
          INFRAPOOL_EXECUTORV2_AGENT_0.agentSh './secretBatchRetrievalConnector/bin/test enterprise'
        }
      }
    }

    stage('Run Conjur Cloud tests') {
      stages {
        stage('Create a Tenant') {
          steps {
            script {
              TENANT = getConjurCloudTenant()
            }
          }
        }
        stage('Authenticate') {
          steps {
            script {
              def id_token = getConjurCloudTenant.tokens(
                infrapool: INFRAPOOL_EXECUTORV2_AGENT_0,
                identity_url: "${TENANT.identity_information.idaptive_tenant_fqdn}",
                username: "${TENANT.login_name}"
              )

              def conj_token = getConjurCloudTenant.tokens(
                infrapool: INFRAPOOL_EXECUTORV2_AGENT_0,
                conjur_url: "${TENANT.conjur_cloud_url}",
                identity_token: "${id_token}"
              )

              env.conj_token = conj_token
            }
          }
        }
        stage('Run tests against Tenant') {
          environment {
            INFRAPOOL_CONJUR_APPLIANCE_URL="${TENANT.conjur_cloud_url}"
            INFRAPOOL_CONJUR_AUTHN_LOGIN="${TENANT.login_name}"
            INFRAPOOL_CONJUR_AUTHN_TOKEN="${env.conj_token}"
          }
          steps {
            script {
              INFRAPOOL_EXECUTORV2_AGENT_0.agentSh "./secretBatchRetrievalConnector/bin/test cloud"
            }
          }
        }
      }

      post {
        always {
          script {
            deleteConjurCloudTenant("${TENANT.id}")
          }
        }
      }
    }

    stage('Cleanup') {
      steps {
        script {
          INFRAPOOL_EXECUTORV2_AGENT_0.agentSh 'rm -rf /tmp/npmrc'
        }
      }
    }

    stage('Cleanup') {
      steps {
        script {
          INFRAPOOL_EXECUTORV2_AGENT_0.agentSh 'rm -rf /tmp/npmrc'
        }
      }
    }


    stage('Release') {
      when {
        expression {
          MODE == "RELEASE"
        }
      }

      steps {
        script {
          release(INFRAPOOL_EXECUTORV2_AGENT_0) { billOfMaterialsDirectory, assetDirectory ->
            // Publish release artifacts to all the appropriate locations
            // Copy any artifacts to assetDirectory to attach them to the Github release
            INFRAPOOL_EXECUTORV2_AGENT_0.agentSh "cp *.vsix ${assetDirectory}/."
          }
        }
      }
    }
  }

  post {
    always {
      script {
        releaseInfraPoolAgent(".infrapool/release_agents")
      }
    }
  }
}

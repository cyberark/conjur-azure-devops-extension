import tl = require('azure-pipelines-task-lib/task');
import https = require('https');
import * as fs from 'fs';
const readline = require('readline');
const file_type_supported: string[] = ['.yml', '.yaml'];
var HttpsProxyAgent = require('https-proxy-agent');
import { getFederatedWorkloadIdentityAccessToken } from "./token-generator";
import * as querystring from 'querystring';
// @ts-ignore
import * as forge from 'node-forge';

let integrationName: string = "Azure DevOps Extension";
let integrationType: string = "cybr-secretsmanager";
let integrationVersion: string = "1.3.1";
let vendorName: string = "Microsoft";
let vendorVersion: string | null = null;

// Telemetry header changes 
function buildTelemetryHeader() {
    let telemetryHeader: string | null = '';
    telemetryHeader += "in=" + integrationName;
    telemetryHeader += "&iv=" + integrationVersion;
    telemetryHeader += "&it=" + integrationType;

    telemetryHeader += "&vn=" + vendorName;
    if (vendorVersion !== null) {
        telemetryHeader += "&vv=" + vendorVersion;
    }
    return Buffer.from(telemetryHeader).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// utility functions
function trimRight(input: string, trimStr: string): string {
    if (input?.endsWith(trimStr)) {
        input = input.substring(0, input.length - 1)
        return trimRight(input, trimStr);
    }
    return input;
}

function removeHttps(input: string): string {
    return input.replace("https://", "").replace("http://", "")
}

function base64(input: string): string {
    return Buffer.from(input).toString('base64')
}

function removeApi(input: string) {
    if (input.endsWith('/api')) {
        return [input.replace("/api", ""), "/api"]
    } else {
        return [input, ""]
    }
}

function normalizeCertificate(certContent: string): string {
    certContent = certContent.replace('%0A', '\n').replace(/\r\n|\r/g, '\n').trim();
    return certContent.replace(/^[ \t]+/gm, '').replace(/[ \t]+$/gm, '').replace(/\n+/g, '\n');
}

// Function to handle the common certificate validation
function validateCertificate(cert: forge.pki.Certificate, caStore: forge.pki.CaStore): boolean {
    try {
        forge.pki.verifyCertificateChain(caStore, [cert]);
        tl.debug('Certificate chain is valid and trusted');
        const currentDate = new Date();
        if (cert.validity.notBefore <= currentDate && cert.validity.notAfter >= currentDate) {
            tl.debug("Certificate is valid.");
            return true;
        } else {
            tl.setResult(tl.TaskResult.Failed, `Certificate is expired.`);
            return false;
        }
    } catch (err: any) {
        tl.setResult(tl.TaskResult.Failed, `Certificate validation failed: ${err.message}`);
        return false;
    }
}

function validatePemCertificate(certContent: string) {
    certContent = normalizeCertificate(certContent);
    const certs = certContent.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g);

    if (!certs || certs.length === 0) {
        tl.setResult(tl.TaskResult.Failed, `Invalid PEM file. No certificates found.`);
        return;
    }

    const parsedCerts = certs.map(cert => forge.pki.certificateFromPem(cert));
    const caStore = forge.pki.createCaStore();

    if (parsedCerts.length >= 2) {
        const endEntityCert = parsedCerts[0];
        const chainCerts = parsedCerts.slice(1);

        try {
            // Add all intermediate certificates to CA store
            chainCerts.forEach(cert => caStore.addCertificate(cert));

            // Validate the certificate chain
            if (validateCertificate(endEntityCert, caStore)) {
                return certContent;
            }
        } catch (err: any) {
            tl.setResult(tl.TaskResult.Failed, `Certificate chain validation failed: ${err.message}`);
        }
    } else {
        tl.setResult(tl.TaskResult.Failed, `Please provide complete certificate chain.`);
    }
}

async function getValidCertificate(certContent: string | undefined) {
    if (certContent) {
        try {
            tl.debug("Validating provided certificate content...");
            return validatePemCertificate(certContent);
        } catch (error: any) {
            tl.warning(`Invalid certificate content: ${error.message}. `);
        }
    }
}

function getTokenHeader(token: string) {
    return `Token token="${base64(token)}"`;
}

function getHttpOptions(hostname: string, endpoint: string, method: 'GET' | 'POST', dataLength: number, authorization: string, proxyAgent: typeof HttpsProxyAgent | null): https.RequestOptions {
    return {
        agent: proxyAgent,
        hostname: hostname,
        port: 443,
        path: endpoint,
        method: method,
        headers: {
            "Content-Type": "application/json",
            "Content-Length": dataLength,
            "Authorization": authorization,
            "x-cybr-telemetry": buildTelemetryHeader()
        },
    };
}

function sendHttpRequest(hostname: string, endpoint: string, method: 'GET' | 'POST', authorization: string, data: string | null, certContent?: string): Promise<string> {
    const dataLength = data ? data.length : 0;
    let proxyAgent: typeof HttpsProxyAgent | null = null;

    if (tl.getVariable('Agent.proxyUrl') !== undefined) {
        const proxyUrl = getProxyUrl();
        proxyAgent = new HttpsProxyAgent(proxyUrl);
    }

    const options = getHttpOptions(hostname, endpoint, method, dataLength, authorization, proxyAgent);

    if (certContent && certContent !== "undefined" && certContent !== undefined) {
        try {
            const validatedCertContent = validatePemCertificate(certContent);
            if (validatedCertContent === undefined) {
                return Promise.reject(new Error('Invalid CA certificate'));
            }
            options.ca = [validatedCertContent]; // Add certificate to the options
        } catch (error: any) {
            tl.setResult(tl.TaskResult.Failed, `Invalid CA certificate: ${error?.message || 'Unknown error'}`);
            return Promise.reject(error);  // Reject the promise if the certificate is invalid
        }
    }

    return new Promise((resolve, reject) => {
        const responseBody: any[] = [];

        const req = https.request(options, (res) => {
            res.on('data', (chunk) => responseBody.push(chunk));
            res.on('end', () => resolve(responseBody.join('')));

            if (res.statusCode !== 200) {
                tl.setResult(tl.TaskResult.Failed, `Received status code '${res.statusCode}': ${responseBody.join('')}`);
            }
        });

        req.on('error', (error) => {
            tl.setResult(tl.TaskResult.Failed, `${error}`);
        });

        if (data) req.write(data);
        req.end();
    });
}

function getProxyUrl(): string | undefined {
    const proxyUrl = tl.getVariable('Agent.proxyUrl');
    const proxyUsername = tl.getVariable('Agent.proxyUsername');
    if (proxyUrl !== undefined && proxyUsername !== undefined) {
        return `${proxyUrl.split("://")[0]}://` + `${proxyUsername}:${tl.getVariable('Agent.proxyPassword')}@` + `${proxyUrl.split("://")[1]}`;
    }
    return proxyUrl;
}

function sendHttpRequestJWT(hostname: string, endpoint: string, accessToken: string, certContent?: string): Promise<string> {
    const encodedData = accessToken ? querystring.stringify({ jwt: accessToken }) : '';
    const dataLength = encodedData.length;
    const proxyAgent = tl.getVariable('Agent.proxyUrl') ? new HttpsProxyAgent(getProxyUrl()) : null;

    const options = getHttpOptions(hostname, endpoint, 'POST', dataLength, '', proxyAgent);
    options.headers = {
        ...options.headers,
        "content-type": "application/x-www-form-urlencoded"
    };

    if (certContent && certContent !== "undefined" && certContent !== undefined) {
        try {
            const validatedCertContent = validatePemCertificate(certContent);
            if (validatedCertContent === undefined) {
                return Promise.reject(new Error('Invalid CA certificate'));
            }
            options.ca = [validatedCertContent]; // Add certificate to the options
        } catch (error: any) {
            tl.setResult(tl.TaskResult.Failed, `Invalid CA certificate: ${error.message}`);
            return Promise.reject(error);  // Reject the promise if the certificate is invalid
        }
    }

    return new Promise((resolve, reject) => {
        const responseBody: any[] = [];

        const req = https.request(options, (res) => {
            res.on('data', (chunk) => responseBody.push(chunk));
            res.on('end', () => resolve(responseBody.join('')));

            if (res.statusCode !== 200) {
                tl.setResult(tl.TaskResult.Failed, `Received status code '${res.statusCode}': ${responseBody.join('')}`);
            }
        });

        req.on('error', (error) => {
            tl.setResult(tl.TaskResult.Failed, `${error}`);
        });

        if (encodedData) req.write(encodedData);
        req.end();
    });
}

function sendHttpRequestCert(hostname: string, endpoint: string, clientCert: string, clientKey: string, caCert?: string): Promise<string> {
    const proxyAgent = tl.getVariable('Agent.proxyUrl') ? new HttpsProxyAgent(getProxyUrl()) : null;

    const options: https.RequestOptions = {
        agent: proxyAgent,
        hostname: hostname,
        port: 443,
        path: endpoint,
        method: 'POST',
        headers: {
            "Content-Type": "text/plain",
            "Content-Length": 0,
            "x-cybr-telemetry": buildTelemetryHeader()
        },
        cert: normalizeCertificate(clientCert),
        key: normalizeCertificate(clientKey),
    };

    if (caCert && caCert !== "undefined") {
        try {
            const validatedCaCert = validatePemCertificate(caCert);
            if (validatedCaCert === undefined) {
                return Promise.reject(new Error('Invalid CA certificate'));
            }
            options.ca = [validatedCaCert];
        } catch (error: any) {
            tl.setResult(tl.TaskResult.Failed, `Invalid CA certificate: ${error?.message || 'Unknown error'}`);
            return Promise.reject(error);
        }
    }

    return new Promise((resolve, reject) => {
        const responseBody: any[] = [];

        try {
            const req = https.request(options, (res) => {
                res.on('data', (chunk) => responseBody.push(chunk));
                res.on('end', () => resolve(responseBody.join('')));

                if (res.statusCode !== 200) {
                    tl.setResult(tl.TaskResult.Failed, `Received status code '${res.statusCode}': ${responseBody.join('')}`);
                }
            });

            req.on('error', (error: any) => {
                tl.setResult(tl.TaskResult.Failed, `${error}`);
                reject(error);
            });

            req.end();
        } catch (error: any) {
            tl.setResult(tl.TaskResult.Failed, `TLS configuration error: ${error?.message || 'Unknown TLS error'}`);
            reject(error);
        }
    });
}

// conjur api functions
function authenticate(hostname: string, account: string, username: string, apiKey: string, type: string, hostId: string, serviceId: string, accesstoken: string, certContent?: string, clientCert?: string, clientKey?: string) {
    var [hname, api] = removeApi(hostname);
    switch (type) {
        case "api":
            username = encodeURIComponent(username);
            var endpoint = `${api}/authn/${account}/${username}/authenticate`;
            return sendHttpRequest(hname, endpoint, 'POST', "", apiKey, certContent);
        case "jwt":
            var endpoint = `${api}/authn-jwt/${serviceId}/${account}/`;
            if (hostId) endpoint += `${encodeURIComponent(hostId)}/`
            endpoint += `authenticate`
            return sendHttpRequestJWT(hname, endpoint, accesstoken, certContent);
        case "cert":
            if (!clientCert || !clientKey) {
                tl.setResult(tl.TaskResult.Failed, 'Client certificate and key are required for cert authentication');
                return Promise.reject(new Error('Client certificate and key are required for cert authentication'));
            }
            var endpoint = `${api}/authn-cert/${serviceId}/${account}/`;
            if (hostId) endpoint += `${encodeURIComponent(hostId)}/`;
            endpoint += `authenticate`;
            return sendHttpRequestCert(hname, endpoint, clientCert, clientKey, certContent);
        default:
            tl.setResult(tl.TaskResult.Failed, `Invalid authentication type '${type}'. Valid types are 'api', 'jwt', 'cert'`)
            return Promise.reject(new Error(`Invalid authentication type '${type}'. Valid types are 'api', 'jwt', 'cert'`));
    }
}

function getSecretsPath(hostname: string, token: string, secretPath: any[], certContent?: string) {
    var [hname, api] = removeApi(hostname);
    var endpoint = `${api}/secrets?variable_ids=${secretPath}`;
    token = getTokenHeader(token);
    return sendHttpRequest(hname, endpoint, 'GET', token, null, certContent)
}

/**
 * Creates a JSON reviver function that masks secrets during parsing.
 * This ensures all string values (including nested JSON) are masked before being used.
 * @param shouldParseNested - If true, attempts to parse string values as JSON to mask nested secrets
 */
const createMaskReviver = (shouldParseNested: boolean = false) => (key: string, value: any) => {
    if (typeof value === "string") {
        if (shouldParseNested) {
            try {
                // Recursively parse and mask nested JSON secrets (side-effect only)
                JSON.parse(value, createMaskReviver(false));
            } catch (e) {
                // Not valid JSON, will mask as plain string value
            }
        }
        // Mask the secret value to prevent it from appearing in logs
        tl.setSecret(value);
    }
    return value;
};

async function fetchSecretsWithFallback(hostname: string, account: string, token: string, secretPaths: string[], secretMapping: ISecret, certContent?: string): Promise<{ [key: string]: string }> {
    // Try batch retrieval first
    try {
        const secretsResponse = await getSecretsPath(hostname, token, secretPaths, certContent);

        const conjurSecret = JSON.parse(secretsResponse, createMaskReviver(true));

        // Check if batch retrieval returned an error
        if ('error' in conjurSecret) {
            tl.warning("Batch retrieval failed, falling back to single secret fetch at a time");
            return await fetchSecretsIndividually(hostname, account, token, secretMapping, certContent);
        }

        tl.debug("Batch retrieval successful");
        return conjurSecret;
    } catch (e: any) {
        tl.setResult(tl.TaskResult.Failed, `Failed to parse JSON response: ${e?.message || 'Unknown parsing error'}`);
        throw e;
    }
}

async function fetchSecretsIndividually(hostname: string, account: string, token: string, secretMapping: ISecret, certContent?: string): Promise<{ [key: string]: string }> {
    const results: { [key: string]: string } = {};

    for (let secretPath in secretMapping) {
        try {
            const data = await getASecret(hostname, account, token, secretPath, certContent);
            try {
                // Attempt to parse as JSON to mask nested secrets
                JSON.parse(data, createMaskReviver(false));
            } catch (e) {
                // Not valid JSON, proceed with raw value (already masked by createMaskReviver if needed)
            }
            results[secretPath] = data.toString();
        } catch (err: any) {
            tl.setResult(tl.TaskResult.Failed, err?.message || `Failed to retrieve secret: ${secretPath}`);
            throw err;
        }
    }
    tl.debug("Individual secret retrieval successful ");
    return results;
}

function setAzureSecrets(secretValues: { [key: string]: string }, secretPaths: ISecret, debug_mode: boolean) {
    for (let key in secretValues) {
        var items: string[] = key.split(":");
        var ele: string = items[items.length - 1];
        tl.setVariable(secretPaths[ele], secretValues[key], true);
        if (debug_mode === true)
            tl.debug(`Set conjur secret '${ele}' to azure variable '${secretPaths[ele]}'`);
    }
}

function getASecret(hostname: string, account: string, token: string, secretId: string, certContent?: string) {
    var [hname, api] = removeApi(hostname);
    secretId = encodeURIComponent(secretId);
    var endpoint = `${api}/secrets/${account}/variable/${secretId}`;
    token = getTokenHeader(token);
    return sendHttpRequest(hname, endpoint, 'GET', token, null, certContent);
}

function batchSecretRetrieval(hostname: string, account: string, token: string, secretYml: string, debug_mode: boolean, certContent?: string) {
    var secretsPath: string[] = [];
    var secret: ISecret = {}

    const readInterface = readline.createInterface({
        input: fs.createReadStream(secretYml),
        output: process.stdout,
        console: false
    });
    readInterface.on('line', function (line: string) {
        const trimmedLine = line.toString().trim();
        if (trimmedLine === '' || trimmedLine.startsWith('#') || trimmedLine === '---') {
            return;
        }
        if (trimmedLine.includes(': !var')) {
            createISecret(line, secret);
        } else {
            tl.setResult(tl.TaskResult.Failed, `Secret path not found in required format at line '${line}'. Format required eg: "SECRET_VAR: !var /secret/path"`);
        }
    }).on('close', function () {
        // Wrap async logic to properly handle promise rejections in event handler
        void (async () => {
            for (let key in secret) {
                secretsPath.push(account + ":variable:" + encodeURIComponent(key));
            }
            if (secretsPath.length > 0) {
                const secretValues = await fetchSecretsWithFallback(hostname, account, token, secretsPath, secret, certContent);
                setAzureSecrets(secretValues, secret, debug_mode);
                token = "";
            } else {
                tl.setResult(tl.TaskResult.Failed, 'No data or secret path not found in required format');
            }
        })().catch((err: any) => {
            tl.setResult(tl.TaskResult.Failed, err?.message || 'Unknown error during secret retrieval');
        });
    }).on('error', function (err: Error) {
        tl.setResult(tl.TaskResult.Failed, err.message);
    });
}

// task extension functions
type ISecret = {
    [key: string]: string
}

function createISecret(line: string, secret: ISecret): ISecret {
    var secretSections = line.split(": !var ");
    if (secretSections.length !== 2) {
        tl.setResult(tl.TaskResult.Failed, `Failed to retrieve secret name and path from '${line}'`)
    }
    var secretName = secretSections[0].trim();
    // Strip inline YAML comments (space + # signals a comment per the YAML spec)
    var secretPath = secretSections[1].split(' #')[0].trim();
    secret[secretPath] = secretName;
    return secret;
}

async function run() {
    try {
        //input from service connector
        var authnType = tl.getInput('authntype', false);
        var debug_mode: boolean;
        var ep: string = "";
        var connectedServiceName: string = "";
        let accessToken: string = "";
        let serviceId: string = "";
        let hostId: string = "";
        let username: string = "";
        let apiKey: string = "";
        let certContent: string = "";
        let clientCert: string = "";
        let clientKey: string = "";

        if (authnType === "jwt") {
            ep = tl.getInput('ConjurJWTService', true) || "";
            connectedServiceName = tl.getInput('serviceNameAzureRM', false) || "";
            accessToken = await getFederatedWorkloadIdentityAccessToken(connectedServiceName) || "";
            serviceId = tl.getEndpointDataParameter(ep, 'conjurserviceid', false) || "";
            hostId = tl.getEndpointDataParameter(ep, 'conjurhostid', true) || "";
        } else if (authnType === "cert") {
            ep = tl.getInput('ConjurCertService', true) || "";
            serviceId = tl.getEndpointDataParameter(ep, 'conjurserviceid', false) || "";
            hostId = tl.getEndpointDataParameter(ep, 'conjurhostid', true) || "";
            clientCert = tl.getEndpointDataParameter(ep, 'clientcert', true) || "";
            clientKey = tl.getEndpointDataParameter(ep, 'clientkey', true) || "";
        } else {
            authnType = "api"
            ep = tl.getInput('ConjurService', true) || "";
            username = tl.getEndpointDataParameter(ep, 'conjurusername', false) || "";
            apiKey = tl.getEndpointDataParameter(ep, 'conjurapikey', false) || "";
        }
        var hostname = tl.getEndpointUrlRequired(ep) || "";
        var account = tl.getEndpointDataParameter(ep, 'conjuraccount', false) || "";

        if (tl.getVariable('System.Debug') === 'true')
            debug_mode = true;
        else
            debug_mode = false;

        try {
            certContent = tl.getEndpointDataParameter(ep, 'cacert', true) || "";
            if (certContent && certContent !== "undefined" && certContent !== undefined) {
                await getValidCertificate(certContent);
            }
        } catch (err: any) {
            tl.setResult(tl.TaskResult.Failed, err?.message || 'Certificate validation error');
        }

        var path = require('path');
        let secretYml: string = tl.getInput('secretsyml', false) || './secrets.yml';
        if (!file_type_supported.includes(path.extname(secretYml).toLowerCase())) {
            return tl.setResult(tl.TaskResult.Failed, "Only .yml, .yaml extension file supported");
        }
        // sanitize
        hostname = trimRight(hostname, '/');
        hostname = removeHttps(hostname);

        // fetch the secrets
        if (authnType === "api") {
            authenticate(hostname, account, username, apiKey, authnType, "", "", "", certContent)
                .then((data) => batchSecretRetrieval(hostname, account, data.toString(), secretYml, debug_mode, certContent))
                .catch((err) => tl.setResult(tl.TaskResult.Failed, err.message))
        } else if (authnType === "cert") {
            authenticate(hostname, account, "", "", authnType, hostId, serviceId, "", certContent, clientCert, clientKey)
                .then((data) => batchSecretRetrieval(hostname, account, data.toString(), secretYml, debug_mode, certContent))
                .catch((err) => tl.setResult(tl.TaskResult.Failed, err.message))
        } else {
            authenticate(hostname, account, "", "", authnType, hostId, serviceId, accessToken, certContent)
                .then((data) => batchSecretRetrieval(hostname, account, data.toString(), secretYml, debug_mode, certContent))
                .catch((err) => tl.setResult(tl.TaskResult.Failed, err.message))
        }
    }
    catch (err: any) {
        tl.setResult(tl.TaskResult.Failed, err.message);
    }
}

run();
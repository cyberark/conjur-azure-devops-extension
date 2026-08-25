import tmrm = require('azure-pipelines-task-lib/mock-run');
import path = require('path');

let taskPath = path.join(__dirname, '..', 'index.js');
let tmr: tmrm.TaskMockRunner = new tmrm.TaskMockRunner(taskPath);

const endpointId = "ConjurCertService";
tmr.setInput(endpointId, endpointId);
tmr.setInput('authntype', 'cert');
process.env['ENDPOINT_URL_' + endpointId] = 'https://localhost';
process.env[`ENDPOINT_DATA_${endpointId}_${'conjuraccount'.toUpperCase()}`] = 'myConjurAccount';
process.env[`ENDPOINT_DATA_${endpointId}_${'conjurserviceid'.toUpperCase()}`] = 'my-cert-auth';
process.env[`ENDPOINT_DATA_${endpointId}_${'conjurhostid'.toUpperCase()}`] = 'host/data/vm-workloads/vm-01';
process.env[`ENDPOINT_DATA_${endpointId}_${'clientcert'.toUpperCase()}`] = 'not-a-real-certificate';
process.env[`ENDPOINT_DATA_${endpointId}_${'clientkey'.toUpperCase()}`] = 'not-a-real-key';
process.env[`ENDPOINT_DATA_${endpointId}_${'cacert'.toUpperCase()}`] = '';
tmr.setInput('secretsyml', path.join(__dirname, '..', 'test/test-secrets.yml'));

tmr.run();

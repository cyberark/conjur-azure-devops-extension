import tmrm = require("azure-pipelines-task-lib/mock-run");
import path = require('path');
import { EventEmitter } from 'events';

const taskPath = path.join(__dirname, '..', 'index.js');
const endpointId = 'ConjurService';
const account = 'myAccount';
const secretsYmlPath = path.join(__dirname, '..', 'test/masking-secrets.yml');
const plainSecretPath = 'data/secret/plain';
const nestedSecretPath = 'data/secret/json';

class MockRequest extends EventEmitter {
    write(_data: any): void { /* intentionally empty */ }
    end(): void { /* intentionally empty */ }
}

const createMockHttpsModule = () => {
    return {
        request: (options: any, callback: (res: any) => void) => {
            const pathValue: string = options?.path || '';
            let body = '';

            if (options?.method === 'POST' && pathValue.includes('/authenticate')) {
                body = 'mock-token';
            }
            else if (options?.method === 'GET' && pathValue.includes('/secrets')) {
                const secretsPayload: Record<string, string> = {
                    [`${account}:variable:${plainSecretPath}`]: 'plain-secret-value',
                    [`${account}:variable:${nestedSecretPath}`]: JSON.stringify({ nested: 'nested-secret-value' })
                };
                body = JSON.stringify(secretsPayload);
            }

            const res = new EventEmitter() as any;
            res.statusCode = 200;
            if (callback) {
                callback(res);
            }
            process.nextTick(() => {
                res.emit('data', Buffer.from(body));
                res.emit('end');
            });

            return new MockRequest();
        }
    };
};

let tmr: tmrm.TaskMockRunner = new tmrm.TaskMockRunner(taskPath);
tmr.registerMock('https', createMockHttpsModule());

tmr.setInput(endpointId, endpointId);
tmr.setInput('authntype', 'api');
tmr.setInput('secretsyml', secretsYmlPath);
process.env[`ENDPOINT_URL_${endpointId}`] = 'https://mock.conjur.local/api';
process.env[`ENDPOINT_DATA_${endpointId}_${'conjuraccount'.toUpperCase()}`] = account;
process.env[`ENDPOINT_DATA_${endpointId}_${'conjurusername'.toUpperCase()}`] = 'host/app';
process.env[`ENDPOINT_DATA_${endpointId}_${'conjurapikey'.toUpperCase()}`] = 'mock-api-key';
process.env[`ENDPOINT_DATA_${endpointId}_${'cacert'.toUpperCase()}`] = '';

tmr.run();

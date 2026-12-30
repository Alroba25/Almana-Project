const dns = require('node:dns');
const mongoose = require('mongoose');
const {
  connectDatabase,
  sanitizeDatabaseErrorMessage,
} = require('../src/config/database');
const { EnvValidationError, parseEnv } = require('../src/config/env');
const { createLogger } = require('../src/config/logger');
const {
  ensureDatabaseIndexes,
  getRegisteredIndexableModels,
} = require('../src/scripts/sync-indexes');

const BASE_ENV = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/smartmed_qr_unit',
  JWT_ACCESS_SECRET: 'unit_test_access_secret_value_minimum_32_chars_001',
};

describe('Environment & Database Infrastructure', () => {
  it('parses minimal development config with safe defaults and PUBLIC_APP_URL fallback', () => {
    const config = parseEnv(BASE_ENV);

    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(5000);
    expect(config.API_PREFIX).toBe('/api/v1');
    expect(config.ALLOWED_ORIGINS).toEqual(['http://localhost:3000']);
    expect(config.PUBLIC_APP_URL).toBe('http://localhost:3000');
    expect(config.MONGODB_DNS_SERVERS).toBeUndefined();
  });

  it('validates optional MONGODB_DNS_SERVERS for IPv4/IPv6 and rejects invalid or empty entries', () => {
    const valid = parseEnv({
      ...BASE_ENV,
      MONGODB_DNS_SERVERS: ' 8.8.8.8 , 2001:4860:4860::8888, 8.8.8.8 ',
    });
    expect(valid.MONGODB_DNS_SERVERS).toEqual([
      '8.8.8.8',
      '2001:4860:4860::8888',
    ]);

    for (const bad of ['invalid', '8.8.8.8,,8.8.4.4', '8.8.8.8:53', ',']) {
      expect(() =>
        parseEnv({ ...BASE_ENV, MONGODB_DNS_SERVERS: bad }),
      ).toThrowError(EnvValidationError);
    }
  });

  it('calls dns.setServers before mongoose.connect only when configured and redacts SRV hostnames', async () => {
    const order = [];
    const dnsSpy = vi.spyOn(dns, 'setServers').mockImplementation(() => {
      order.push('dns.setServers');
    });
    const connectSpy = vi
      .spyOn(mongoose, 'connect')
      .mockImplementation(async () => {
        order.push('mongoose.connect');
        return mongoose;
      });
    const logger = createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });

    await connectDatabase('mongodb://127.0.0.1:27017/test', logger);
    expect(dnsSpy).not.toHaveBeenCalled();

    await connectDatabase('mongodb+srv://placeholder/test', logger, {
      dnsServers: ['8.8.8.8'],
    });
    expect(dnsSpy).toHaveBeenCalledWith(['8.8.8.8']);
    expect(connectSpy).toHaveBeenCalledTimes(2);
    expect(order).toEqual(['mongoose.connect', 'dns.setServers', 'mongoose.connect']);

    expect(
      sanitizeDatabaseErrorMessage(
        'querySrv ECONNREFUSED _mongodb._tcp.demo.abc12.mongodb.net',
      ),
    ).toBe('querySrv ECONNREFUSED [REDACTED_MONGODB_SRV_HOST]');
  });

  it('registers Admin, Medicine, ScanEvent, and Feedback for non-destructive index creation', async () => {
    const models = getRegisteredIndexableModels();
    expect(models.map((m) => m.modelName)).toEqual([
      'Admin',
      'Medicine',
      'ScanEvent',
      'Feedback',
    ]);

    const spy = vi.fn().mockResolvedValue(undefined);
    const logger = createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
    const synced = await ensureDatabaseIndexes(logger, [
      { modelName: 'Admin', createIndexes: spy },
      { modelName: 'Medicine', createIndexes: spy },
      { modelName: 'ScanEvent', createIndexes: spy },
      { modelName: 'Feedback', createIndexes: spy },
    ]);
    expect(spy).toHaveBeenCalledTimes(4);
    expect(synced).toEqual(['Admin', 'Medicine', 'ScanEvent', 'Feedback']);
  });
});

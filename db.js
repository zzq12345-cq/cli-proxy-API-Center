const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'usage.db');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new Database(DB_FILE);

db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS usage_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id TEXT UNIQUE,
    instance_id TEXT DEFAULT 'default',
    instance_name TEXT DEFAULT '默认实例',
    instance_base_url TEXT DEFAULT '',
    api_path TEXT NOT NULL,
    model TEXT NOT NULL,
    source TEXT,
    auth_index TEXT,
    input_tokens INTEGER DEFAULT 0,
    output_tokens INTEGER DEFAULT 0,
    total_tokens INTEGER DEFAULT 0,
    success INTEGER DEFAULT 1,
    request_time TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_usage_model ON usage_records(model);
  CREATE INDEX IF NOT EXISTS idx_usage_time ON usage_records(request_time);
  CREATE INDEX IF NOT EXISTS idx_usage_api ON usage_records(api_path);
  CREATE INDEX IF NOT EXISTS idx_usage_auth ON usage_records(auth_index);
  CREATE INDEX IF NOT EXISTS idx_usage_date ON usage_records(date(request_time));

  CREATE TABLE IF NOT EXISTS sync_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    last_sync TEXT,
    last_export_at TEXT
  );

  INSERT OR IGNORE INTO sync_state (id) VALUES (1);

  CREATE TABLE IF NOT EXISTS key_provider_cache (
    cache_key TEXT PRIMARY KEY,
    provider TEXT,
    channel TEXT,
    email TEXT,
    source TEXT,
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS model_pricing (
    model TEXT PRIMARY KEY,
    input_price REAL DEFAULT 0,
    output_price REAL DEFAULT 0,
    updated_at TEXT DEFAULT (datetime('now'))
  );
`);

function ensureUsageColumn(columnName, definition) {
  try {
    db.exec(`ALTER TABLE usage_records ADD COLUMN ${columnName} ${definition}`);
  } catch (e) {
    // 列已存在时忽略
  }
}

ensureUsageColumn('cached_tokens', 'INTEGER DEFAULT 0');
ensureUsageColumn('reasoning_tokens', 'INTEGER DEFAULT 0');
ensureUsageColumn('instance_id', "TEXT DEFAULT 'default'");
ensureUsageColumn('instance_name', "TEXT DEFAULT '默认实例'");
ensureUsageColumn('instance_base_url', "TEXT DEFAULT ''");

db.exec(`
  UPDATE usage_records
  SET
    instance_id = COALESCE(NULLIF(instance_id, ''), 'default'),
    instance_name = COALESCE(NULLIF(instance_name, ''), '默认实例'),
    instance_base_url = COALESCE(instance_base_url, '')
`);

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_usage_instance ON usage_records(instance_id);
  CREATE INDEX IF NOT EXISTS idx_usage_instance_time ON usage_records(instance_id, request_time);
`);

const stmts = {
  insertUsage: db.prepare(`
    INSERT OR IGNORE INTO usage_records 
    (
      request_id,
      instance_id,
      instance_name,
      instance_base_url,
      api_path,
      model,
      source,
      auth_index,
      input_tokens,
      output_tokens,
      total_tokens,
      cached_tokens,
      reasoning_tokens,
      success,
      request_time
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),

  getSyncState: db.prepare('SELECT * FROM sync_state WHERE id = 1'),
  updateSyncState: db.prepare('UPDATE sync_state SET last_sync = ?, last_export_at = ? WHERE id = 1'),

  getKeyProviderCache: db.prepare('SELECT * FROM key_provider_cache'),
  upsertKeyProvider: db.prepare(`
    INSERT OR REPLACE INTO key_provider_cache (cache_key, provider, channel, email, source, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
  `),

  getModelPricing: db.prepare('SELECT * FROM model_pricing'),
  upsertModelPricing: db.prepare(`
    INSERT OR REPLACE INTO model_pricing (model, input_price, output_price, updated_at)
    VALUES (?, ?, ?, datetime('now'))
  `),
  deleteModelPricing: db.prepare('DELETE FROM model_pricing WHERE model = ?'),
};

const insertUsageBatch = db.transaction((records) => {
  let inserted = 0;
  for (const record of records) {
    const result = stmts.insertUsage.run(
      record.request_id,
      record.instance_id || 'default',
      record.instance_name || '默认实例',
      record.instance_base_url || '',
      record.api_path,
      record.model,
      record.source,
      record.auth_index,
      record.input_tokens || 0,
      record.output_tokens || 0,
      record.total_tokens || 0,
      record.cached_tokens || 0,
      record.reasoning_tokens || 0,
      record.success ? 1 : 0,
      record.request_time
    );
    if (result.changes > 0) inserted++;
  }
  return inserted;
});

function buildWhereClause(instanceId, extraConditions = []) {
  const conditions = [];
  const params = [];

  if (instanceId && instanceId !== 'all') {
    conditions.push('instance_id = ?');
    params.push(instanceId);
  }

  extraConditions.forEach((condition) => {
    conditions.push(condition.clause);
    if (condition.params) {
      params.push(...condition.params);
    }
  });

  return {
    whereClause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

function getOverview(instanceId = 'all') {
  const { whereClause, params } = buildWhereClause(instanceId);
  return db.prepare(`
    SELECT 
      COUNT(*) as total_requests,
      SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as success_count,
      SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) as failure_count,
      SUM(total_tokens) as total_tokens,
      SUM(input_tokens) as total_input_tokens,
      SUM(output_tokens) as total_output_tokens
    FROM usage_records
    ${whereClause}
  `).get(...params);
}

function getByApi(instanceId = 'all') {
  const { whereClause, params } = buildWhereClause(instanceId);
  return db.prepare(`
    SELECT 
      api_path,
      model,
      COUNT(*) as requests,
      SUM(total_tokens) as total_tokens,
      SUM(input_tokens) as input_tokens,
      SUM(output_tokens) as output_tokens
    FROM usage_records
    ${whereClause}
    GROUP BY api_path, model
    ORDER BY requests DESC
  `).all(...params);
}

function getModelDetails(apiPath, model, instanceId = 'all') {
  const { whereClause, params } = buildWhereClause(instanceId, [
    { clause: 'api_path = ?', params: [apiPath] },
    { clause: 'model = ?', params: [model] },
  ]);

  return db.prepare(`
    SELECT 
      id,
      instance_id,
      instance_name,
      instance_base_url,
      request_time as timestamp,
      auth_index,
      source,
      input_tokens,
      output_tokens,
      total_tokens,
      cached_tokens,
      reasoning_tokens,
      success
    FROM usage_records
    ${whereClause}
    ORDER BY request_time DESC
    LIMIT 1000
  `).all(...params);
}

function getRequestsByDay(instanceId = 'all') {
  const { whereClause, params } = buildWhereClause(instanceId, [
    { clause: 'request_time IS NOT NULL' },
  ]);

  return db.prepare(`
    SELECT 
      substr(request_time, 1, 10) as day,
      COUNT(*) as count
    FROM usage_records
    ${whereClause}
    GROUP BY substr(request_time, 1, 10)
    ORDER BY day
  `).all(...params);
}

function getRequestsByHour(instanceId = 'all') {
  const { whereClause, params } = buildWhereClause(instanceId, [
    { clause: 'request_time IS NOT NULL' },
    { clause: "substr(request_time, 1, 10) = date('now', 'localtime')" },
  ]);

  return db.prepare(`
    SELECT 
      substr(request_time, 12, 2) as hour,
      COUNT(*) as count
    FROM usage_records
    ${whereClause}
    GROUP BY substr(request_time, 12, 2)
    ORDER BY hour
  `).all(...params);
}

function getTokensByDay(instanceId = 'all') {
  const { whereClause, params } = buildWhereClause(instanceId, [
    { clause: 'request_time IS NOT NULL' },
  ]);

  return db.prepare(`
    SELECT 
      substr(request_time, 1, 10) as day,
      SUM(total_tokens) as tokens
    FROM usage_records
    ${whereClause}
    GROUP BY substr(request_time, 1, 10)
    ORDER BY day
  `).all(...params);
}

function getTokensByHour(instanceId = 'all') {
  const { whereClause, params } = buildWhereClause(instanceId, [
    { clause: 'request_time IS NOT NULL' },
    { clause: "substr(request_time, 1, 10) = date('now', 'localtime')" },
  ]);

  return db.prepare(`
    SELECT 
      substr(request_time, 12, 2) as hour,
      SUM(total_tokens) as tokens
    FROM usage_records
    ${whereClause}
    GROUP BY substr(request_time, 12, 2)
    ORDER BY hour
  `).all(...params);
}

function getRecordedInstances() {
  const rows = db.prepare(`
    SELECT
      COALESCE(NULLIF(instance_id, ''), 'default') as instance_id,
      COALESCE(MAX(NULLIF(instance_name, '')), COALESCE(NULLIF(instance_id, ''), 'default')) as instance_name,
      COALESCE(MAX(instance_base_url), '') as instance_base_url,
      COUNT(*) as total_requests,
      SUM(total_tokens) as total_tokens,
      MAX(request_time) as last_used
    FROM usage_records
    GROUP BY COALESCE(NULLIF(instance_id, ''), 'default')
    ORDER BY instance_name
  `).all();

  return rows.map((row) => ({
    instanceId: row.instance_id,
    instanceName: row.instance_name,
    instanceBaseUrl: row.instance_base_url,
    totalRequests: row.total_requests || 0,
    totalTokens: row.total_tokens || 0,
    lastUsed: row.last_used || null,
  }));
}

module.exports = {
  db,
  stmts,
  insertUsageBatch,

  getUsageStats(instanceId = 'all') {
    const overview = getOverview(instanceId);
    const requestsByDay = getRequestsByDay(instanceId);
    const requestsByHour = getRequestsByHour(instanceId);
    const tokensByDay = getTokensByDay(instanceId);
    const tokensByHour = getTokensByHour(instanceId);
    const byApi = getByApi(instanceId);

    const apis = {};
    byApi.forEach((row) => {
      if (!apis[row.api_path]) {
        apis[row.api_path] = { models: {} };
      }

      const rawDetails = getModelDetails(row.api_path, row.model, instanceId);
      const details = rawDetails.map((detail) => ({
        timestamp: detail.timestamp,
        auth_index: detail.auth_index,
        source: detail.source,
        instance_id: detail.instance_id,
        instance_name: detail.instance_name,
        instance_base_url: detail.instance_base_url,
        tokens: {
          input_tokens: detail.input_tokens,
          output_tokens: detail.output_tokens,
          total_tokens: detail.total_tokens,
          cached_tokens: detail.cached_tokens || 0,
          reasoning_tokens: detail.reasoning_tokens || 0,
        },
        failed: detail.success === 0,
      }));

      apis[row.api_path].models[row.model] = {
        requests: row.requests,
        total_tokens: row.total_tokens,
        input_tokens: row.input_tokens,
        output_tokens: row.output_tokens,
        details,
      };
    });

    return {
      total_requests: overview?.total_requests || 0,
      success_count: overview?.success_count || 0,
      failure_count: overview?.failure_count || 0,
      total_tokens: overview?.total_tokens || 0,
      total_input_tokens: overview?.total_input_tokens || 0,
      total_output_tokens: overview?.total_output_tokens || 0,
      apis,
      requests_by_day: Object.fromEntries(requestsByDay.map((row) => [row.day, row.count])),
      requests_by_hour: Object.fromEntries(requestsByHour.map((row) => [row.hour, row.count])),
      tokens_by_day: Object.fromEntries(tokensByDay.map((row) => [row.day, row.tokens])),
      tokens_by_hour: Object.fromEntries(tokensByHour.map((row) => [row.hour, row.tokens])),
    };
  },

  getRecordedInstances,

  getSyncState() {
    return stmts.getSyncState.get();
  },

  updateSyncState(lastSync, lastExportAt) {
    stmts.updateSyncState.run(lastSync, lastExportAt);
  },

  getKeyProviderCache() {
    const rows = stmts.getKeyProviderCache.all();
    return Object.fromEntries(rows.map((row) => [row.cache_key, {
      provider: row.provider,
      channel: row.channel,
      email: row.email,
      source: row.source,
    }]));
  },

  upsertKeyProvider(cacheKey, data) {
    stmts.upsertKeyProvider.run(cacheKey, data.provider, data.channel, data.email, data.source);
  },

  getModelPricing() {
    const rows = stmts.getModelPricing.all();
    return Object.fromEntries(rows.map((row) => [row.model, {
      inputPrice: row.input_price,
      outputPrice: row.output_price,
      updatedAt: row.updated_at,
    }]));
  },

  upsertModelPricing(model, inputPrice, outputPrice) {
    stmts.upsertModelPricing.run(model, inputPrice, outputPrice);
  },

  deleteModelPricing(model) {
    stmts.deleteModelPricing.run(model);
  },

  close() {
    db.close();
  },
};

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const yaml = require('yaml');
const { createProxyMiddleware } = require('http-proxy-middleware');
const usageDb = require('./db');

const app = express();
const PORT = 7940;
const DEV_MODE = process.env.NODE_ENV !== 'production' && !fs.existsSync(path.join(__dirname, 'dist', 'index.html'));

// usage 实时更新推送（SSE）
const usageStreamClients = new Set();

function broadcastUsageUpdate(payload = {}) {
  const message = `data: ${JSON.stringify({ type: 'usage-updated', timestamp: new Date().toISOString(), ...payload })}\n\n`;
  for (const client of usageStreamClients) {
    try {
      client.write(message);
    } catch (e) {
      usageStreamClients.delete(client);
    }
  }
}

const DATA_DIR = path.join(__dirname, 'data');
const STATUS_FILE = path.join(DATA_DIR, 'checkin-status.json');
const SITES_FILE = path.join(DATA_DIR, 'managed-sites.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

// 加载/保存设置
function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf-8'));
    }
  } catch (e) {
    console.error('加载设置失败:', e);
  }
  return null;
}

function saveSettings(settings) {
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf-8');
}

// 获取CLI-Proxy配置（动态）
const DEFAULT_CLI_PROXY_INSTANCES = [
  {
    id: 'local',
    name: '本地 CPA',
    baseUrl: 'http://localhost:8317',
    apiKey: '',
    configPath: '',
    enabled: true,
  },
  {
    id: 'server',
    name: '服务器 CPA',
    baseUrl: '',
    apiKey: '',
    configPath: '',
    enabled: false,
  },
];

function normalizeBaseUrl(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

function normalizeCliProxyInstance(raw = {}, fallback = {}) {
  return {
    id: String(raw.id || fallback.id || '').trim() || `instance-${Date.now()}`,
    name: String(raw.name || fallback.name || '').trim() || '未命名 CPA',
    baseUrl: normalizeBaseUrl(raw.baseUrl ?? raw.cliProxyUrl ?? fallback.baseUrl ?? ''),
    apiKey: String(raw.apiKey ?? raw.cliProxyKey ?? fallback.apiKey ?? '').trim(),
    configPath: String(raw.configPath ?? raw.cliProxyConfigPath ?? fallback.configPath ?? '').trim(),
    enabled: raw.enabled !== undefined
      ? parseBoolean(raw.enabled, fallback.enabled ?? true)
      : (fallback.enabled ?? true),
  };
}

function getCliProxyInstances(settings = loadSettings()) {
  if (!settings) return [];

  const incomingList = Array.isArray(settings.cliProxies) ? settings.cliProxies : [];
  const incomingMap = new Map(
    incomingList.map((item, index) => [
      item.id || DEFAULT_CLI_PROXY_INSTANCES[index]?.id || `instance-${index + 1}`,
      item,
    ])
  );

  return DEFAULT_CLI_PROXY_INSTANCES.map((defaultItem, index) => {
    const legacySource = index === 0 && (settings.cliProxyUrl || settings.cliProxyKey || settings.cliProxyConfigPath)
      ? {
          id: defaultItem.id,
          name: defaultItem.name,
          baseUrl: settings.cliProxyUrl,
          apiKey: settings.cliProxyKey,
          configPath: settings.cliProxyConfigPath,
          enabled: true,
        }
      : null;

    return normalizeCliProxyInstance(
      incomingMap.get(defaultItem.id) || legacySource || {},
      defaultItem
    );
  });
}

function getEnabledCliProxyConfigs(settings = loadSettings()) {
  return getCliProxyInstances(settings).filter((instance) => (
    instance.enabled && instance.baseUrl && instance.apiKey
  ));
}

function getCliProxyConfig() {
  return getEnabledCliProxyConfigs()[0] || null;
}

function getCliProxyManagementBase(instanceConfig) {
  return `${normalizeBaseUrl(instanceConfig?.baseUrl)}/v0/management`;
}

function getCliProxyHeaders(instanceConfig) {
  return {
    Authorization: `Bearer ${instanceConfig?.apiKey || ''}`,
  };
}

function serializeCliProxyForClient(instance) {
  return {
    id: instance.id,
    name: instance.name,
    baseUrl: instance.baseUrl,
    configPath: instance.configPath,
    enabled: instance.enabled,
    hasApiKey: Boolean(instance.apiKey),
  };
}

function buildSettingsResponse(settings = loadSettings()) {
  const cliProxies = getCliProxyInstances(settings);
  const activeInstances = cliProxies.filter((instance) => instance.enabled && instance.baseUrl && instance.apiKey);
  const primaryInstance = activeInstances[0] || cliProxies.find((instance) => instance.baseUrl) || cliProxies[0];
  const syncSettings = normalizeSyncSettings(settings || {});

  return {
    configured: activeInstances.length > 0,
    cliProxyUrl: primaryInstance?.baseUrl || '',
    cliProxyConfigPath: primaryInstance?.configPath || settings?.cliProxyConfigPath || '',
    openCodeConfigPath: settings?.openCodeConfigPath || '',
    syncInterval: syncSettings.syncInterval,
    realtimeSync: syncSettings.realtimeSync,
    realtimeIntervalSeconds: syncSettings.realtimeIntervalSeconds,
    cliProxies: cliProxies.map(serializeCliProxyForClient),
  };
}

function buildCliProxySettingsFromRequest(body = {}, existingSettings = {}) {
  const currentInstances = getCliProxyInstances(existingSettings);
  const currentInstanceMap = new Map(currentInstances.map((instance) => [instance.id, instance]));

  let incomingList = Array.isArray(body.cliProxies) && body.cliProxies.length > 0
    ? body.cliProxies
    : null;

  if (!incomingList) {
    incomingList = [
      {
        id: 'local',
        name: currentInstanceMap.get('local')?.name || DEFAULT_CLI_PROXY_INSTANCES[0].name,
        baseUrl: body.cliProxyUrl !== undefined
          ? body.cliProxyUrl
          : currentInstanceMap.get('local')?.baseUrl,
        apiKey: body.cliProxyKey !== undefined
          ? body.cliProxyKey
          : currentInstanceMap.get('local')?.apiKey,
        configPath: body.cliProxyConfigPath !== undefined
          ? body.cliProxyConfigPath
          : currentInstanceMap.get('local')?.configPath,
        enabled: true,
      },
      currentInstanceMap.get('server') || DEFAULT_CLI_PROXY_INSTANCES[1],
    ];
  }

  const mergedInstances = getCliProxyInstances({
    ...existingSettings,
    cliProxies: incomingList,
    cliProxyUrl: '',
    cliProxyKey: '',
    cliProxyConfigPath: '',
  }).map((instance) => {
    const current = currentInstanceMap.get(instance.id);
    return {
      ...instance,
      apiKey: instance.apiKey || current?.apiKey || '',
    };
  });

  const primaryInstance = mergedInstances.find((instance) => instance.enabled && instance.baseUrl && instance.apiKey)
    || mergedInstances[0]
    || null;

  return {
    cliProxies: mergedInstances,
    cliProxyUrl: primaryInstance?.baseUrl || '',
    cliProxyKey: primaryInstance?.apiKey || '',
    cliProxyConfigPath: primaryInstance?.configPath || existingSettings.cliProxyConfigPath || '',
  };
}

function validateCliProxySettings(cliProxies = []) {
  const enabledInstances = cliProxies.filter((instance) => instance.enabled);
  if (enabledInstances.length === 0) {
    return '至少启用一个 CPA 实例';
  }

  const invalidInstance = enabledInstances.find((instance) => !instance.baseUrl || !instance.apiKey);
  if (invalidInstance) {
    return `${invalidInstance.name} 的地址和管理密码不能为空`;
  }

  return null;
}

// CLI-Proxy API 配置（动态）
let CLI_PROXY_API = '';
let CLI_PROXY_KEY = '';

const DEFAULT_SYNC_INTERVAL_MINUTES = 5;
const DEFAULT_REALTIME_INTERVAL_SECONDS = 5;
const MIN_REALTIME_INTERVAL_SECONDS = 2;
const MAX_REALTIME_INTERVAL_SECONDS = 60;
const MIN_SYNC_GAP_MS_NORMAL = 10000;
const MIN_SYNC_GAP_MS_REALTIME = 1500;

let usageSyncInFlight = null;
let lastUsageSyncAt = 0;
let usageSchedulerTimer = null;

function updateCliProxyVars() {
  const config = getCliProxyConfig();
  if (config) {
    CLI_PROXY_API = getCliProxyManagementBase(config);
    CLI_PROXY_KEY = config.apiKey;
  } else {
    CLI_PROXY_API = '';
    CLI_PROXY_KEY = '';
  }
}
updateCliProxyVars();
function parsePositiveNumber(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

function parseBoolean(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
    if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  }
  return fallback;
}

function normalizeSyncSettings(raw = {}) {
  const syncInterval = parsePositiveNumber(raw.syncInterval, DEFAULT_SYNC_INTERVAL_MINUTES);
  const realtimeSync = parseBoolean(raw.realtimeSync, false);
  const realtimeIntervalSeconds = Math.max(
    MIN_REALTIME_INTERVAL_SECONDS,
    Math.min(
      MAX_REALTIME_INTERVAL_SECONDS,
      parsePositiveNumber(raw.realtimeIntervalSeconds, DEFAULT_REALTIME_INTERVAL_SECONDS)
    )
  );
  return { syncInterval, realtimeSync, realtimeIntervalSeconds };
}

function getCurrentSyncSettings() {
  return normalizeSyncSettings(loadSettings() || {});
}

// 动态获取同步间隔
function getSyncInterval() {
  const syncSettings = getCurrentSyncSettings();
  if (syncSettings.realtimeSync) {
    return syncSettings.realtimeIntervalSeconds * 1000;
  }
  return syncSettings.syncInterval * 60 * 1000;
}

function getSyncModeLabel() {
  const syncSettings = getCurrentSyncSettings();
  if (syncSettings.realtimeSync) {
    return `实时模式 (${syncSettings.realtimeIntervalSeconds}秒)`;
  }
  return `普通模式 (${syncSettings.syncInterval}分钟)`;
}

function getMinSyncGapMs() {
  const syncSettings = getCurrentSyncSettings();
  return syncSettings.realtimeSync ? MIN_SYNC_GAP_MS_REALTIME : MIN_SYNC_GAP_MS_NORMAL;
}

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'dist')));

app.get('/api/usage/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  usageStreamClients.add(res);
  res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch (e) {
      clearInterval(heartbeat);
      usageStreamClients.delete(res);
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(heartbeat);
    usageStreamClients.delete(res);
  });
});

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// 设置相关 API
app.get('/api/settings', (req, res) => {
  const settings = loadSettings();
  if (!settings) {
    return res.json({ configured: false, cliProxies: [] });
  }

  res.json(buildSettingsResponse(settings));
});

app.post('/api/settings', (req, res) => {
  const currentSettings = loadSettings() || {};
  const cliProxySettings = buildCliProxySettingsFromRequest(req.body, currentSettings);
  const validationError = validateCliProxySettings(cliProxySettings.cliProxies);

  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const settings = {
    ...currentSettings,
    ...cliProxySettings,
  };

  if (req.body.openCodeConfigPath !== undefined) {
    settings.openCodeConfigPath = req.body.openCodeConfigPath;
  }

  const mergedSyncSettings = normalizeSyncSettings({
    syncInterval: req.body.syncInterval !== undefined ? req.body.syncInterval : settings.syncInterval,
    realtimeSync: req.body.realtimeSync !== undefined ? req.body.realtimeSync : settings.realtimeSync,
    realtimeIntervalSeconds: req.body.realtimeIntervalSeconds !== undefined
      ? req.body.realtimeIntervalSeconds
      : settings.realtimeIntervalSeconds,
  });

  settings.syncInterval = mergedSyncSettings.syncInterval;
  settings.realtimeSync = mergedSyncSettings.realtimeSync;
  settings.realtimeIntervalSeconds = mergedSyncSettings.realtimeIntervalSeconds;
  settings.cliProxies = cliProxySettings.cliProxies;

  saveSettings(settings);
  updateCliProxyVars();
  resetUsageExportScheduler({ reason: 'settings-save' });

  res.json({
    success: true,
    cliProxies: settings.cliProxies.map(serializeCliProxyForClient),
  });
});
app.patch('/api/settings/sync', (req, res) => {
  const settings = loadSettings();
  if (!settings) {
    return res.status(400).json({ error: '请先完成基础设置' });
  }

  const mergedSyncSettings = normalizeSyncSettings({
    syncInterval: req.body.syncInterval !== undefined ? req.body.syncInterval : settings.syncInterval,
    realtimeSync: req.body.realtimeSync !== undefined ? req.body.realtimeSync : settings.realtimeSync,
    realtimeIntervalSeconds: req.body.realtimeIntervalSeconds !== undefined
      ? req.body.realtimeIntervalSeconds
      : settings.realtimeIntervalSeconds
  });

  settings.syncInterval = mergedSyncSettings.syncInterval;
  settings.realtimeSync = mergedSyncSettings.realtimeSync;
  settings.realtimeIntervalSeconds = mergedSyncSettings.realtimeIntervalSeconds;

  saveSettings(settings);
  resetUsageExportScheduler({ reason: 'sync-settings-update' });

  res.json({
    success: true,
    syncInterval: settings.syncInterval,
    realtimeSync: settings.realtimeSync,
    realtimeIntervalSeconds: settings.realtimeIntervalSeconds
  });
});

function getTodayDate() {
  return new Date().toISOString().split('T')[0];
}

function loadStatus() {
  try {
    if (fs.existsSync(STATUS_FILE)) {
      const data = JSON.parse(fs.readFileSync(STATUS_FILE, 'utf-8'));
      if (data.date !== getTodayDate()) {
        return { date: getTodayDate(), checkins: {} };
      }
      return data;
    }
  } catch (e) {
    console.error('Error loading status:', e);
  }
  return { date: getTodayDate(), checkins: {} };
}

function saveStatus(status) {
  fs.writeFileSync(STATUS_FILE, JSON.stringify(status, null, 2));
}

function loadManagedSites() {
  try {
    if (fs.existsSync(SITES_FILE)) {
      return JSON.parse(fs.readFileSync(SITES_FILE, 'utf-8'));
    }
  } catch (e) {
    console.error('Error loading managed sites:', e);
  }
  return [];
}

function saveManagedSites(sites) {
  fs.writeFileSync(SITES_FILE, JSON.stringify(sites, null, 2));
}

// 从API构建 source -> provider 映射（仅API Key）
function buildInstanceCacheKey(instanceId, rawKey) {
  return rawKey ? `${instanceId}:${rawKey}` : '';
}

async function buildSourceProviderMap(instanceConfig = getCliProxyConfig()) {
  const map = {};
  if (!instanceConfig?.baseUrl || !instanceConfig?.apiKey) return map;

  try {
    const response = await fetch(`${getCliProxyManagementBase(instanceConfig)}/openai-compatibility`, {
      headers: getCliProxyHeaders(instanceConfig),
    });
    if (!response.ok) {
      console.error(`Failed to fetch openai-compatibility for ${instanceConfig.name}:`, response.status);
      return map;
    }

    const data = await response.json();
    const sites = data['openai-compatibility'] || data.items || data.data || data || [];

    (Array.isArray(sites) ? sites : []).forEach((site) => {
      const providerName = site.name;
      if (site['api-key-entries']) {
        site['api-key-entries'].forEach((entry) => {
          if (entry['api-key']) {
            map[entry['api-key']] = { provider: providerName, channel: 'api-key' };
          }
        });
      }
    });
  } catch (e) {
    console.error(`Error building source-provider map for ${instanceConfig.name}:`, e);
  }

  return map;
}

async function fetchAuthIndexMap(instanceConfig = getCliProxyConfig()) {
  if (!instanceConfig?.baseUrl || !instanceConfig?.apiKey) return {};

  try {
    const response = await fetch(`${getCliProxyManagementBase(instanceConfig)}/auth-files`, {
      headers: getCliProxyHeaders(instanceConfig),
    });

    if (!response.ok) {
      console.error(`Failed to fetch auth-files for ${instanceConfig.name}:`, response.status);
      return {};
    }

    const data = await response.json();
    const files = data.files || data || [];
    const map = {};

    files.forEach((file) => {
      if (file.auth_index) {
        map[file.auth_index] = {
          email: file.email || file.account,
          type: file.type || file.provider,
          name: file.name || file.id,
          label: file.label,
        };
      }
    });

    return map;
  } catch (e) {
    console.error(`Error fetching auth-files for ${instanceConfig.name}:`, e);
    return {};
  }
}

async function updateKeyProviderCacheFromUsage(usage, instanceConfig = getCliProxyConfig()) {
  if (!usage?.apis || !instanceConfig?.id) return;

  const cache = usageDb.getKeyProviderCache();
  const configMap = await buildSourceProviderMap(instanceConfig);
  const authIndexMap = await fetchAuthIndexMap(instanceConfig);
  let updated = false;

  Object.values(usage.apis).forEach((api) => {
    if (api.models) {
      Object.values(api.models).forEach((modelData) => {
        if (modelData.details) {
          modelData.details.forEach((detail) => {
            const source = detail.source;
            const authIndex = detail.auth_index;
            const rawCacheKey = authIndex || source;
            if (!rawCacheKey) return;

            const cacheKey = buildInstanceCacheKey(instanceConfig.id, rawCacheKey);
            if (cache[cacheKey] && cache[cacheKey].provider && cache[cacheKey].channel) {
              return;
            }

            if (authIndex && authIndexMap[authIndex]) {
              const authInfo = authIndexMap[authIndex];
              usageDb.upsertKeyProvider(cacheKey, {
                provider: authInfo.type ? authInfo.type.toUpperCase() : 'UNKNOWN',
                channel: authInfo.type || 'unknown',
                email: authInfo.email,
                source: source,
              });
              updated = true;
              return;
            }

            if (source && configMap[source]) {
              usageDb.upsertKeyProvider(cacheKey, {
                ...configMap[source],
                source,
              });
              updated = true;
            }
          });
        }
      });
    }
  });

  if (updated) {
    console.log(`[Cache] ${instanceConfig.name} 的 Key-Provider 缓存已更新`);
  }
}

async function exportUsageFromCliProxy(instanceConfig = getCliProxyConfig()) {
  if (!instanceConfig?.baseUrl || !instanceConfig?.apiKey) {
    return null;
  }

  try {
    const response = await fetch(`${getCliProxyManagementBase(instanceConfig)}/usage/export`, {
      headers: getCliProxyHeaders(instanceConfig),
    });

    if (!response.ok) {
      console.error(`Failed to export usage for ${instanceConfig.name}:`, response.status);
      return null;
    }

    return await response.json();
  } catch (e) {
    console.error(`Error exporting usage from cli-proxy for ${instanceConfig.name}:`, e);
    return null;
  }
}

// 从 CLI-Proxy 数据中提取记录并转换为数据库格式
function extractUsageRecords(usage, instanceConfig = {}) {
  const records = [];
  if (!usage?.apis) return records;

  const instanceId = instanceConfig.id || 'default';
  const instanceName = instanceConfig.name || '默认实例';
  const instanceBaseUrl = instanceConfig.baseUrl || '';

  Object.entries(usage.apis).forEach(([apiPath, apiData]) => {
    if (apiData.models) {
      Object.entries(apiData.models).forEach(([model, modelData]) => {
        if (modelData.details) {
          modelData.details.forEach((detail) => {
            const tokens = detail.tokens || {};
            const inputTokens = tokens.input_tokens || 0;
            const outputTokens = tokens.output_tokens || 0;
            const totalTokens = tokens.total_tokens || (inputTokens + outputTokens);
            const timestamp = detail.timestamp || '';
            const requestId = `${instanceId}:${apiPath}:${model}:${detail.auth_index || detail.source || 'unknown'}:${timestamp}:${inputTokens}:${outputTokens}`;

            records.push({
              request_id: requestId,
              instance_id: instanceId,
              instance_name: instanceName,
              instance_base_url: instanceBaseUrl,
              api_path: apiPath,
              model,
              source: detail.source,
              auth_index: detail.auth_index,
              input_tokens: inputTokens,
              output_tokens: outputTokens,
              total_tokens: totalTokens,
              cached_tokens: tokens.cached_tokens || 0,
              reasoning_tokens: tokens.reasoning_tokens || 0,
              success: !detail.failed,
              request_time: timestamp || null,
            });
          });
        }
      });
    }
  });

  return records;
}

async function autoExportUsage({ force = false, trigger = 'scheduler' } = {}) {
  const now = Date.now();
  if (!force && now - lastUsageSyncAt < getMinSyncGapMs()) {
    return { success: false, skipped: true, reason: 'throttled' };
  }

  if (usageSyncInFlight) {
    return usageSyncInFlight;
  }

  usageSyncInFlight = (async () => {
    try {
      const instances = getEnabledCliProxyConfigs();
      if (instances.length === 0) {
        console.log('[Usage] 未配置可用的 CPA 实例，跳过同步');
        return { success: false, inserted: 0, total: 0, reason: 'not-configured', instances: [] };
      }

      console.log(`[Usage] 开始同步使用记录（触发源: ${trigger}，实例数: ${instances.length}）`);

      const syncResults = [];
      let totalInserted = 0;
      let totalRecords = 0;
      let latestExportAt = null;

      for (const instance of instances) {
        const exportData = await exportUsageFromCliProxy(instance);
        if (!exportData) {
          syncResults.push({
            id: instance.id,
            name: instance.name,
            success: false,
            inserted: 0,
            total: 0,
            reason: 'fetch-failed',
          });
          continue;
        }

        const records = extractUsageRecords(exportData.usage || {}, instance);
        let inserted = 0;
        if (records.length > 0) {
          inserted = usageDb.insertUsageBatch(records);
          console.log(`[Usage] ${instance.name} 插入 ${inserted} 条新记录（总共 ${records.length} 条）`);
        }

        await updateKeyProviderCacheFromUsage(exportData.usage, instance);

        if (exportData.exported_at && (!latestExportAt || exportData.exported_at > latestExportAt)) {
          latestExportAt = exportData.exported_at;
        }

        syncResults.push({
          id: instance.id,
          name: instance.name,
          success: true,
          inserted,
          total: records.length,
        });
        totalInserted += inserted;
        totalRecords += records.length;
      }

      const successCount = syncResults.filter((item) => item.success).length;
      if (successCount > 0) {
        usageDb.updateSyncState(new Date().toISOString(), latestExportAt);
        broadcastUsageUpdate({
          inserted: totalInserted,
          total: totalRecords,
          trigger,
          instances: syncResults.map(({ id, name, success, inserted, total }) => ({
            id,
            name,
            success,
            inserted,
            total,
          })),
        });
      }

      console.log(`[Usage] 同步完成（触发源: ${trigger}），成功 ${successCount}/${instances.length}`);
      return {
        success: successCount > 0,
        inserted: totalInserted,
        total: totalRecords,
        instances: syncResults,
      };
    } catch (e) {
      console.error(`[Usage] 同步失败（触发源: ${trigger}）`, e);
      return { success: false, inserted: 0, total: 0, error: e.message };
    }
  })();

  try {
    return await usageSyncInFlight;
  } finally {
    lastUsageSyncAt = Date.now();
    usageSyncInFlight = null;
  }
}
// 启动定时同步
function startUsageExportScheduler() {
  // 启动时立即同步一次
  autoExportUsage({ force: true, trigger: 'startup' });

  scheduleNextUsageSync();

  const interval = getSyncInterval();
  console.log(`[Usage] 定时同步已启动，模式: ${getSyncModeLabel()}，间隔: ${Math.round(interval / 1000)}秒`);
}

function scheduleNextUsageSync() {
  const interval = getSyncInterval();
  usageSchedulerTimer = setTimeout(async () => {
    usageSchedulerTimer = null;
    await autoExportUsage({ trigger: 'scheduler' });
    scheduleNextUsageSync();
  }, interval);
}

function resetUsageExportScheduler({ reason = 'settings-update' } = {}) {
  if (usageSchedulerTimer) {
    clearTimeout(usageSchedulerTimer);
    usageSchedulerTimer = null;
  }
  scheduleNextUsageSync();
  const interval = getSyncInterval();
  console.log(`[Usage] 定时同步已重置（${reason}），模式: ${getSyncModeLabel()}，间隔: ${Math.round(interval / 1000)}秒`);
}

async function loadConfigSites() {
  try {
    const response = await fetch(`${CLI_PROXY_API}/openai-compatibility`, {
      headers: { 'Authorization': `Bearer ${CLI_PROXY_KEY}` }
    });
    if (!response.ok) {
      console.error('Failed to fetch config sites:', response.status);
      return [];
    }
    const data = await response.json();
    const sites = data['openai-compatibility'] || data.items || data.data || data || [];
    return (Array.isArray(sites) ? sites : []).map(site => ({
      name: site.name,
      baseUrl: site['base-url']
    }));
  } catch (e) {
    console.error('Error loading sites from API:', e);
    return [];
  }
}

app.get('/api/sites', (req, res) => {
  const sites = loadManagedSites();
  const status = loadStatus();
  const result = sites.map(site => ({
    ...site,
    checkedIn: !!status.checkins[site.name]
  }));
  res.json(result);
});

app.get('/api/config-sites', async (req, res) => {
  const configSites = await loadConfigSites();
  const managedSites = loadManagedSites();
  const managedNames = new Set(managedSites.map(s => s.name));
  const result = configSites.map(site => ({
    ...site,
    added: managedNames.has(site.name)
  }));
  res.json(result);
});

app.post('/api/sites', async (req, res) => {
  const { name, directUrl } = req.body;
  if (!name) {
    return res.status(400).json({ error: '站点名称不能为空' });
  }
  const configSites = await loadConfigSites();
  const configSite = configSites.find(s => s.name === name);
  if (!configSite) {
    return res.status(400).json({ error: '站点不在配置文件中' });
  }
  const sites = loadManagedSites();
  if (sites.some(s => s.name === name)) {
    return res.status(400).json({ error: '站点已存在' });
  }
  sites.push({ name, baseUrl: configSite.baseUrl, directUrl: directUrl || '' });
  saveManagedSites(sites);
  res.json({ success: true, site: { name, baseUrl: configSite.baseUrl, directUrl } });
});

app.patch('/api/sites/:siteName', (req, res) => {
  const { siteName } = req.params;
  const { directUrl } = req.body;
  const sites = loadManagedSites();
  const site = sites.find(s => s.name === siteName);
  if (!site) {
    return res.status(404).json({ error: '站点不存在' });
  }
  site.directUrl = directUrl || '';
  saveManagedSites(sites);
  res.json({ success: true, site });
});

app.delete('/api/sites/:siteName', (req, res) => {
  const { siteName } = req.params;
  let sites = loadManagedSites();
  sites = sites.filter(s => s.name !== siteName);
  saveManagedSites(sites);
  const status = loadStatus();
  delete status.checkins[siteName];
  saveStatus(status);
  res.json({ success: true });
});

app.get('/api/status', (req, res) => {
  const status = loadStatus();
  res.json(status);
});

app.post('/api/checkin/:siteName', (req, res) => {
  const { siteName } = req.params;
  const status = loadStatus();
  status.checkins[siteName] = {
    time: new Date().toISOString(),
    done: true
  };
  saveStatus(status);
  res.json({ success: true, siteName, checkedIn: true });
});

app.delete('/api/checkin/:siteName', (req, res) => {
  const { siteName } = req.params;
  const status = loadStatus();
  delete status.checkins[siteName];
  saveStatus(status);
  res.json({ success: true, siteName, checkedIn: false });
});

// 站点配置管理 API（通过 CLI-Proxy API 方式，实时生效无需重启）
app.get('/api/config/sites', async (req, res) => {
  try {
    const response = await fetch(`${CLI_PROXY_API}/openai-compatibility`, {
      headers: { 'Authorization': `Bearer ${CLI_PROXY_KEY}` }
    });
    if (!response.ok) {
      return res.status(response.status).json({ error: '获取站点列表失败' });
    }
    const data = await response.json();
    const sites = data['openai-compatibility'] || data.items || data.data || data || [];
    res.json(Array.isArray(sites) ? sites : []);
  } catch (e) {
    console.error('Error reading config via API:', e);
    res.status(500).json({ error: '读取配置失败: ' + e.message });
  }
});

app.post('/api/config/sites', async (req, res) => {
  try {
    const newSite = req.body;
    if (!newSite.name || !newSite['base-url']) {
      return res.status(400).json({ error: '站点名称和地址不能为空' });
    }
    
    // 先获取现有列表
    const getRes = await fetch(`${CLI_PROXY_API}/openai-compatibility`, {
      headers: { 'Authorization': `Bearer ${CLI_PROXY_KEY}` }
    });
    if (!getRes.ok) {
      return res.status(getRes.status).json({ error: '获取站点列表失败' });
    }
    const data = await getRes.json();
    const sites = data['openai-compatibility'] || data.items || data.data || data || [];
    const siteList = Array.isArray(sites) ? sites : [];
    
    if (siteList.some(s => s.name === newSite.name)) {
      return res.status(400).json({ error: '站点名称已存在' });
    }
    
    const siteEntry = {
      name: newSite.name,
      'base-url': newSite['base-url'],
      'api-key-entries': newSite['api-key-entries'] || [{ 'api-key': '' }],
      models: newSite.models || []
    };
    
    siteList.push(siteEntry);
    
    // 保存整个列表
    const putRes = await fetch(`${CLI_PROXY_API}/openai-compatibility`, {
      method: 'PUT',
      headers: { 
        'Authorization': `Bearer ${CLI_PROXY_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(siteList)
    });
    
    if (!putRes.ok) {
      const text = await putRes.text();
      return res.status(putRes.status).json({ error: text || '添加站点失败' });
    }
    
    res.json({ success: true, site: siteEntry });
  } catch (e) {
    console.error('Error adding site via API:', e);
    res.status(500).json({ error: '添加站点失败: ' + e.message });
  }
});

app.put('/api/config/sites/:siteName', async (req, res) => {
  try {
    const { siteName } = req.params;
    const updates = req.body;
    
    // 先获取现有列表
    const getRes = await fetch(`${CLI_PROXY_API}/openai-compatibility`, {
      headers: { 'Authorization': `Bearer ${CLI_PROXY_KEY}` }
    });
    if (!getRes.ok) {
      return res.status(getRes.status).json({ error: '获取站点列表失败' });
    }
    const data = await getRes.json();
    const sites = data['openai-compatibility'] || data.items || data.data || data || [];
    const siteList = Array.isArray(sites) ? sites : [];
    
    const siteIndex = siteList.findIndex(s => s.name === siteName);
    if (siteIndex === -1) {
      return res.status(404).json({ error: '站点不存在' });
    }
    
    const site = siteList[siteIndex];
    
    if (updates.name !== undefined) site.name = updates.name;
    if (updates['base-url'] !== undefined) site['base-url'] = updates['base-url'];
    if (updates['api-key-entries'] !== undefined) site['api-key-entries'] = updates['api-key-entries'];
    if (updates.models !== undefined) site.models = updates.models;
    
    // 保存整个列表
    const putRes = await fetch(`${CLI_PROXY_API}/openai-compatibility`, {
      method: 'PUT',
      headers: { 
        'Authorization': `Bearer ${CLI_PROXY_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(siteList)
    });
    
    if (!putRes.ok) {
      const text = await putRes.text();
      return res.status(putRes.status).json({ error: text || '更新站点失败' });
    }
    
    res.json({ success: true, site });
  } catch (e) {
    console.error('Error updating site via API:', e);
    res.status(500).json({ error: '更新站点失败: ' + e.message });
  }
});

app.delete('/api/config/sites/:siteName', async (req, res) => {
  try {
    const { siteName } = req.params;
    
    // 使用 CLI-Proxy 的删除 API
    const delRes = await fetch(`${CLI_PROXY_API}/openai-compatibility?name=${encodeURIComponent(siteName)}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${CLI_PROXY_KEY}` }
    });
    
    if (!delRes.ok) {
      const text = await delRes.text();
      return res.status(delRes.status).json({ error: text || '删除站点失败' });
    }
    
    res.json({ success: true });
  } catch (e) {
    console.error('Error deleting site via API:', e);
    res.status(500).json({ error: '删除站点失败: ' + e.message });
  }
});

// 模型计费 API
app.get('/api/pricing', (req, res) => {
  const pricing = usageDb.getModelPricing();
  res.json(pricing);
});

app.post('/api/pricing', (req, res) => {
  const { model, inputPrice, outputPrice } = req.body;
  if (!model) {
    return res.status(400).json({ error: '模型名称不能为空' });
  }
  usageDb.upsertModelPricing(model, parseFloat(inputPrice) || 0, parseFloat(outputPrice) || 0);
  const pricing = usageDb.getModelPricing();
  res.json({ success: true, pricing });
});

app.delete('/api/pricing/:model', (req, res) => {
  const { model } = req.params;
  usageDb.deleteModelPricing(model);
  res.json({ success: true });
});

// 使用记录 API
function buildUsageInstanceOptions() {
  const configuredInstances = getCliProxyInstances();
  const recordedInstances = usageDb.getRecordedInstances();
  const recordedMap = new Map(recordedInstances.map((item) => [item.instanceId, item]));

  const mergedInstances = configuredInstances.map((instance) => {
    const recorded = recordedMap.get(instance.id);
    if (recorded) {
      recordedMap.delete(instance.id);
    }

    return {
      id: instance.id,
      name: instance.name,
      baseUrl: instance.baseUrl,
      enabled: instance.enabled,
      totalRequests: recorded?.totalRequests || 0,
      totalTokens: recorded?.totalTokens || 0,
      lastUsed: recorded?.lastUsed || null,
    };
  });

  recordedMap.forEach((recorded, instanceId) => {
    mergedInstances.push({
      id: instanceId,
      name: recorded.instanceName || instanceId,
      baseUrl: recorded.instanceBaseUrl || '',
      enabled: false,
      totalRequests: recorded.totalRequests || 0,
      totalTokens: recorded.totalTokens || 0,
      lastUsed: recorded.lastUsed || null,
    });
  });

  const visibleInstances = mergedInstances.filter((instance) => instance.enabled || instance.totalRequests > 0);
  const totalRequests = visibleInstances.reduce((sum, instance) => sum + (instance.totalRequests || 0), 0);
  const totalTokens = visibleInstances.reduce((sum, instance) => sum + (instance.totalTokens || 0), 0);

  return [
    {
      id: 'all',
      name: '全部实例',
      enabled: true,
      totalRequests,
      totalTokens,
    },
    ...visibleInstances,
  ];
}

app.get('/api/usage', async (req, res) => {
  if (req.query.sync === '1') {
    await autoExportUsage({ trigger: 'usage-api' });
  }

  const instances = buildUsageInstanceOptions();
  const validInstanceIds = new Set(instances.map((item) => item.id));
  const requestedInstance = typeof req.query.instance === 'string' ? req.query.instance.trim() : 'all';
  const selectedInstance = validInstanceIds.has(requestedInstance) ? requestedInstance : 'all';
  const syncState = usageDb.getSyncState();
  const usage = usageDb.getUsageStats(selectedInstance);
  const keyProviderCache = usageDb.getKeyProviderCache();
  const modelPricing = usageDb.getModelPricing();

  res.json({
    lastExport: syncState?.last_sync,
    usage,
    keyProviderCache,
    modelPricing,
    instances,
    selectedInstance,
  });
});
app.get('/api/usage/history', (req, res) => {
  const syncState = usageDb.getSyncState();
  // 数据库模式下不再保存历史快照，返回空数组
  res.json({ exports: [], lastExport: syncState?.last_sync });
});

app.post('/api/usage/export-now', async (req, res) => {
  const result = await autoExportUsage({ force: true, trigger: 'manual' });
  const instances = buildUsageInstanceOptions();
  const validInstanceIds = new Set(instances.map((item) => item.id));
  const requestedInstance = typeof req.query.instance === 'string' ? req.query.instance.trim() : 'all';
  const selectedInstance = validInstanceIds.has(requestedInstance) ? requestedInstance : 'all';
  const syncState = usageDb.getSyncState();
  const usage = usageDb.getUsageStats(selectedInstance);

  broadcastUsageUpdate({ manual: true, instances: result.instances || [] });
  res.json({
    success: result.success,
    lastExport: syncState?.last_sync,
    usage,
    instances,
    selectedInstance,
  });
});
// OpenAI 兼容提供商管理 API（代理到 CLI-Proxy）
app.get('/api/openai-providers', async (req, res) => {
  try {
    const response = await fetch(`${CLI_PROXY_API}/openai-compatibility`, {
      headers: { 'Authorization': `Bearer ${CLI_PROXY_KEY}` }
    });
    if (!response.ok) {
      return res.status(response.status).json({ error: '获取提供商列表失败' });
    }
    const data = await response.json();
    const list = data['openai-compatibility'] || data.items || data.data || data || [];
    res.json(Array.isArray(list) ? list : []);
  } catch (e) {
    console.error('获取OpenAI提供商失败:', e);
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/openai-providers', async (req, res) => {
  try {
    const response = await fetch(`${CLI_PROXY_API}/openai-compatibility`, {
      method: 'PUT',
      headers: { 
        'Authorization': `Bearer ${CLI_PROXY_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(req.body)
    });
    if (!response.ok) {
      const text = await response.text();
      return res.status(response.status).json({ error: text || '保存失败' });
    }
    res.json({ success: true });
  } catch (e) {
    console.error('保存OpenAI提供商失败:', e);
    res.status(500).json({ error: e.message });
  }
});

app.patch('/api/openai-providers', async (req, res) => {
  try {
    const { index, value } = req.body;
    const response = await fetch(`${CLI_PROXY_API}/openai-compatibility`, {
      method: 'PATCH',
      headers: { 
        'Authorization': `Bearer ${CLI_PROXY_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ index, value })
    });
    if (!response.ok) {
      const text = await response.text();
      return res.status(response.status).json({ error: text || '更新失败' });
    }
    res.json({ success: true });
  } catch (e) {
    console.error('更新OpenAI提供商失败:', e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/openai-providers/:name', async (req, res) => {
  try {
    const { name } = req.params;
    const response = await fetch(`${CLI_PROXY_API}/openai-compatibility?name=${encodeURIComponent(name)}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${CLI_PROXY_KEY}` }
    });
    if (!response.ok) {
      const text = await response.text();
      return res.status(response.status).json({ error: text || '删除失败' });
    }
    res.json({ success: true });
  } catch (e) {
    console.error('删除OpenAI提供商失败:', e);
    res.status(500).json({ error: e.message });
  }
});

// CodeX 账号管理 API（从 auth-files 中获取 type=codex 的账号）
app.get('/api/codex/accounts', async (req, res) => {
  try {
    const response = await fetch(`${CLI_PROXY_API}/auth-files`, {
      headers: { 'Authorization': `Bearer ${CLI_PROXY_KEY}` }
    });
    if (!response.ok) {
      return res.status(response.status).json({ error: '获取CodeX账号失败' });
    }
    const data = await response.json();
    const files = data.files || data || [];
    // 过滤出 type=codex 的账号
    const codexAccounts = (Array.isArray(files) ? files : [])
      .filter(f => f.type === 'codex' || f.provider === 'codex')
      .map(a => ({
        email: a.email || a.account,
        authIndex: a.auth_index,
        status: a.status,
        disabled: a.disabled,
        planType: a.id_token?.plan_type,
        label: a.label
      }));
    res.json(codexAccounts);
  } catch (e) {
    console.error('获取CodeX账号失败:', e);
    res.status(500).json({ error: e.message });
  }
});

// 检查单个CodeX账号有效性
async function probeCodexAccount(authIndex, chatgptAccountId) {
  const userAgent = 'codex_cli_rs/0.76.0 (Debian 13.0.0; x86_64) WindowsTerminal';
  const payload = {
    authIndex,
    method: 'GET',
    url: 'https://chatgpt.com/backend-api/wham/usage',
    header: {
      'Authorization': 'Bearer $TOKEN$',
      'Content-Type': 'application/json',
      'User-Agent': userAgent,
      ...(chatgptAccountId ? { 'Chatgpt-Account-Id': chatgptAccountId } : {})
    }
  };

  try {
    const response = await fetch(`${CLI_PROXY_API}/api-call`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${CLI_PROXY_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      return { valid: false, error: `HTTP ${response.status}` };
    }

    const data = await response.json();
    const statusCode = data.status_code || data.statusCode;
    
    if (statusCode === 401) {
      return { valid: false, statusCode, error: 'unauthorized' };
    }
    if (statusCode >= 200 && statusCode < 300) {
      return { valid: true, statusCode };
    }
    return { valid: false, statusCode, error: `status ${statusCode}` };
  } catch (e) {
    return { valid: false, error: e.message };
  }
}

app.post('/api/codex/check', async (req, res) => {
  try {
    // 获取所有CodeX账号
    const getRes = await fetch(`${CLI_PROXY_API}/auth-files`, {
      headers: { 'Authorization': `Bearer ${CLI_PROXY_KEY}` }
    });
    if (!getRes.ok) {
      return res.status(getRes.status).json({ error: '获取账号失败' });
    }
    const data = await getRes.json();
    const files = data.files || data || [];
    
    // 过滤出CodeX账号
    const codexAccounts = (Array.isArray(files) ? files : [])
      .filter(f => f.type === 'codex' || f.provider === 'codex');
    
    let valid = 0;
    let invalid = 0;
    const invalidAccounts = [];
    
    // 并发检查（限制并发数）
    const concurrency = 20;
    for (let i = 0; i < codexAccounts.length; i += concurrency) {
      const batch = codexAccounts.slice(i, i + concurrency);
      const results = await Promise.all(
        batch.map(async (account) => {
          const authIndex = account.auth_index;
          const chatgptAccountId = account.id_token?.chatgpt_account_id;
          if (!authIndex) return { account, result: { valid: false, error: 'no auth_index' } };
          
          const result = await probeCodexAccount(authIndex, chatgptAccountId);
          return { account, result };
        })
      );
      
      for (const { account, result } of results) {
        if (result.valid) {
          valid++;
        } else {
          invalid++;
          invalidAccounts.push({
            email: account.email || account.account,
            name: account.name || account.id,
            error: result.error
          });
        }
      }
    }
    
    res.json({ valid, invalid, total: codexAccounts.length, invalidAccounts });
  } catch (e) {
    console.error('检查CodeX账号失败:', e);
    res.status(500).json({ error: e.message });
  }
});

// 检查单个CodeX账号配额
async function probeCodexQuota(authIndex, chatgptAccountId) {
  const userAgent = 'codex_cli_rs/0.76.0 (Debian 13.0.0; x86_64) WindowsTerminal';
  const payload = {
    auth_index: authIndex,
    method: 'GET',
    url: 'https://chatgpt.com/backend-api/wham/usage',
    header: {
      'Authorization': 'Bearer $TOKEN$',
      'Content-Type': 'application/json',
      'User-Agent': userAgent,
      ...(chatgptAccountId ? { 'Chatgpt-Account-Id': chatgptAccountId } : {})
    }
  };

  try {
    const response = await fetch(`${CLI_PROXY_API}/api-call`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${CLI_PROXY_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      return { error: `HTTP ${response.status}` };
    }

    const data = await response.json();
    const statusCode = data.status_code || data.statusCode;
    
    if (statusCode === 401) {
      return { error: 'unauthorized', statusCode };
    }
    
    // 解析响应体中的配额信息
    const body = data.body || data.response_body;
    if (body) {
      try {
        const usageData = typeof body === 'string' ? JSON.parse(body) : body;
        // rate_limit = 代码补全配额
        const rateLimit = usageData.rate_limit;
        if (rateLimit?.primary_window) {
          const usedPercent = rateLimit.primary_window.used_percent || 0;
          const remainingPercent = 100 - usedPercent;
          const resetAt = rateLimit.primary_window.reset_at;
          return { 
            completionQuota: Math.max(0, Math.min(100, remainingPercent)),
            usedPercent,
            resetAt,
            statusCode 
          };
        }
      } catch (e) {
        // 解析失败
      }
    }
    
    return { statusCode, error: 'no quota data' };
  } catch (e) {
    return { error: e.message };
  }
}

app.post('/api/codex/quota', async (req, res) => {
  try {
    const { authIndexes } = req.body || {};
    
    // 获取所有CodeX账号
    const getRes = await fetch(`${CLI_PROXY_API}/auth-files`, {
      headers: { 'Authorization': `Bearer ${CLI_PROXY_KEY}` }
    });
    if (!getRes.ok) {
      return res.status(getRes.status).json({ error: '获取账号失败' });
    }
    const data = await getRes.json();
    const files = data.files || data || [];
    
    // 过滤出CodeX账号
    let codexAccounts = (Array.isArray(files) ? files : [])
      .filter(f => f.type === 'codex' || f.provider === 'codex');
    
    // 如果指定了 authIndexes，只检查这些账号
    if (authIndexes && Array.isArray(authIndexes) && authIndexes.length > 0) {
      const indexSet = new Set(authIndexes);
      codexAccounts = codexAccounts.filter(a => indexSet.has(a.auth_index));
    }
    
    const quotas = [];
    
    // 并发检查配额（限制并发数）
    const concurrency = 20;
    for (let i = 0; i < codexAccounts.length; i += concurrency) {
      const batch = codexAccounts.slice(i, i + concurrency);
      const results = await Promise.all(
        batch.map(async (account) => {
          const authIndex = account.auth_index;
          const chatgptAccountId = account.id_token?.chatgpt_account_id;
          if (!authIndex) return null;
          
          const result = await probeCodexQuota(authIndex, chatgptAccountId);
          if (result.completionQuota !== undefined) {
            return {
              authIndex,
              email: account.email || account.account,
              completionQuota: result.completionQuota,
              usedPercent: result.usedPercent,
              resetAt: result.resetAt
            };
          }
          return null;
        })
      );
      
      quotas.push(...results.filter(Boolean));
    }
    
    res.json({ total: codexAccounts.length, checked: quotas.length, quotas });
  } catch (e) {
    console.error('检查CodeX配额失败:', e);
    res.status(500).json({ error: e.message });
  }
});

// 通过authIndex删除CodeX账号
app.post('/api/codex/delete-by-auth', async (req, res) => {
  try {
    const { authIndexes } = req.body || {};
    if (!authIndexes || !Array.isArray(authIndexes) || authIndexes.length === 0) {
      return res.status(400).json({ error: '没有要删除的账号' });
    }
    
    // 先获取所有账号，找到对应的name
    const getRes = await fetch(`${CLI_PROXY_API}/auth-files`, {
      headers: { 'Authorization': `Bearer ${CLI_PROXY_KEY}` }
    });
    if (!getRes.ok) {
      return res.status(getRes.status).json({ error: '获取账号失败' });
    }
    const data = await getRes.json();
    const files = data.files || data || [];
    
    const indexSet = new Set(authIndexes);
    const toDelete = (Array.isArray(files) ? files : [])
      .filter(f => indexSet.has(f.auth_index))
      .map(f => f.name || f.id);
    
    let deleted = 0;
    let failed = 0;
    
    for (const name of toDelete) {
      if (!name) { failed++; continue; }
      try {
        const encodedName = encodeURIComponent(name);
        const response = await fetch(`${CLI_PROXY_API}/auth-files?name=${encodedName}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${CLI_PROXY_KEY}` }
        });
        
        if (response.ok) {
          deleted++;
        } else {
          failed++;
        }
      } catch (e) {
        failed++;
      }
    }
    
    res.json({ deleted, failed, total: toDelete.length });
  } catch (e) {
    console.error('删除CodeX账号失败:', e);
    res.status(500).json({ error: e.message });
  }
});

// 删除CodeX账号
app.post('/api/codex/delete', async (req, res) => {
  try {
    const { names } = req.body || {};
    if (!names || !Array.isArray(names) || names.length === 0) {
      return res.status(400).json({ error: '没有要删除的账号' });
    }
    
    let deleted = 0;
    let failed = 0;
    
    for (const name of names) {
      try {
        const encodedName = encodeURIComponent(name);
        const response = await fetch(`${CLI_PROXY_API}/auth-files?name=${encodedName}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${CLI_PROXY_KEY}` }
        });
        
        if (response.ok) {
          deleted++;
        } else {
          failed++;
        }
      } catch (e) {
        failed++;
      }
    }
    
    res.json({ deleted, failed, total: names.length });
  } catch (e) {
    console.error('删除CodeX账号失败:', e);
    res.status(500).json({ error: e.message });
  }
});

// OpenCode 配置管理 API
app.get('/api/opencode/config', (req, res) => {
  const settings = loadSettings();
  const configPath = settings?.openCodeConfigPath;
  if (!configPath) {
    return res.status(400).json({ error: '未配置 OpenCode 路径' });
  }
  const filePath = path.join(configPath, 'opencode.json');
  try {
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: '配置文件不存在: ' + filePath });
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    res.json(JSON.parse(content));
  } catch (e) {
    res.status(500).json({ error: '读取配置失败: ' + e.message });
  }
});

app.put('/api/opencode/config', (req, res) => {
  const settings = loadSettings();
  const configPath = settings?.openCodeConfigPath;
  if (!configPath) {
    return res.status(400).json({ error: '未配置 OpenCode 路径' });
  }
  const filePath = path.join(configPath, 'opencode.json');
  try {
    fs.writeFileSync(filePath, JSON.stringify(req.body, null, 2), 'utf-8');
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: '保存配置失败: ' + e.message });
  }
});

// Oh My OpenCode 配置管理 API
app.get('/api/opencode/oh-my', (req, res) => {
  const settings = loadSettings();
  const configPath = settings?.openCodeConfigPath;
  if (!configPath) {
    return res.status(400).json({ error: '未配置 OpenCode 路径' });
  }
  const filePath = path.join(configPath, 'oh-my-opencode.json');
  try {
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: '配置文件不存在: ' + filePath });
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    res.json(JSON.parse(content));
  } catch (e) {
    res.status(500).json({ error: '读取配置失败: ' + e.message });
  }
});

app.put('/api/opencode/oh-my', (req, res) => {
  const settings = loadSettings();
  const configPath = settings?.openCodeConfigPath;
  if (!configPath) {
    return res.status(400).json({ error: '未配置 OpenCode 路径' });
  }
  const filePath = path.join(configPath, 'oh-my-opencode.json');
  try {
    fs.writeFileSync(filePath, JSON.stringify(req.body, null, 2), 'utf-8');
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: '保存配置失败: ' + e.message });
  }
});

// ==================== 自动签到 ====================
const AUTO_CHECKIN_FILE = path.join(DATA_DIR, 'auto-checkin-config.json');
let autoCheckinTimer = null;

function loadAutoCheckinConfig() {
  try {
    if (fs.existsSync(AUTO_CHECKIN_FILE)) {
      return JSON.parse(fs.readFileSync(AUTO_CHECKIN_FILE, 'utf-8'));
    }
  } catch (e) {
    console.error('加载自动签到配置失败:', e);
  }
  return {
    enabled: false,
    scheduleTime: '09:00',
    siteEnabled: {},
    lastRun: null
  };
}

function saveAutoCheckinConfig(config) {
  fs.writeFileSync(AUTO_CHECKIN_FILE, JSON.stringify(config, null, 2), 'utf-8');
}

async function executeAutoCheckin() {
  const config = loadAutoCheckinConfig();
  const sites = loadManagedSites();
  const status = loadStatus();

  const enabledSites = sites.filter(site => config.siteEnabled[site.name]);
  let checkedCount = 0;

  for (const site of enabledSites) {
    if (!status.checkins[site.name]) {
      status.checkins[site.name] = {
        time: new Date().toISOString(),
        done: true
      };
      checkedCount++;
    }
  }

  saveStatus(status);

  config.lastRun = new Date().toISOString();
  saveAutoCheckinConfig(config);

  console.log(`[AutoCheckin] 自动签到完成，共签到 ${checkedCount} 个站点`);
  return { checkedCount, totalSites: enabledSites.length };
}

function scheduleNextAutoCheckin() {
  if (autoCheckinTimer) {
    clearTimeout(autoCheckinTimer);
    autoCheckinTimer = null;
  }

  const config = loadAutoCheckinConfig();
  if (!config.enabled) return;

  const [hours, minutes] = config.scheduleTime.split(':').map(Number);
  const now = new Date();
  const scheduled = new Date(now);
  scheduled.setHours(hours, minutes, 0, 0);

  if (scheduled <= now) {
    scheduled.setDate(scheduled.getDate() + 1);
  }

  const delay = scheduled - now;
  console.log(`[AutoCheckin] 下次签到时间: ${scheduled.toLocaleString()} (${Math.round(delay / 60000)} 分钟后)`);

  autoCheckinTimer = setTimeout(async () => {
    autoCheckinTimer = null;
    await executeAutoCheckin();
    scheduleNextAutoCheckin();
  }, delay);
}

function startAutoCheckinScheduler() {
  const config = loadAutoCheckinConfig();
  if (config.enabled) {
    scheduleNextAutoCheckin();
  }
}

app.get('/api/auto-checkin/config', (req, res) => {
  const config = loadAutoCheckinConfig();
  res.json(config);
});

app.post('/api/auto-checkin/config', (req, res) => {
  const config = { ...loadAutoCheckinConfig(), ...req.body };
  saveAutoCheckinConfig(config);

  if (config.enabled) {
    scheduleNextAutoCheckin();
  } else if (autoCheckinTimer) {
    clearTimeout(autoCheckinTimer);
    autoCheckinTimer = null;
  }

  res.json({ success: true, config });
});

app.post('/api/auto-checkin/trigger', async (req, res) => {
  try {
    const result = await executeAutoCheckin();
    res.json({ success: true, ...result });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== 自动清理 ====================
const CLEANUP_FILE = path.join(DATA_DIR, 'cleanup-config.json');
let cleanupTimer = null;

function loadCleanupConfig() {
  try {
    if (fs.existsSync(CLEANUP_FILE)) {
      return JSON.parse(fs.readFileSync(CLEANUP_FILE, 'utf-8'));
    }
  } catch (e) {
    console.error('加载清理配置失败:', e);
  }
  return {
    enabled: false,
    scheduleTime: '03:00',
    tasks: {
      logs: { enabled: true, maxAgeDays: 30 },
      usageRecords: { enabled: false, maxAgeDays: 90 },
      checkinHistory: { enabled: true, maxAgeDays: 30 }
    },
    lastRun: null,
    lastResult: null
  };
}

function saveCleanupConfig(config) {
  fs.writeFileSync(CLEANUP_FILE, JSON.stringify(config, null, 2), 'utf-8');
}

async function executeCleanup() {
  const config = loadCleanupConfig();
  const result = { logs: 0, usageRecords: 0, checkinHistory: 0, errors: [] };

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - 30);

  // 清理日志文件
  if (config.tasks.logs?.enabled) {
    const maxDays = config.tasks.logs.maxAgeDays || 30;
    const logCutoff = new Date();
    logCutoff.setDate(logCutoff.getDate() - maxDays);

    try {
      const logFiles = ['server.log', 'server-error.log'];
      for (const logFile of logFiles) {
        const logPath = path.join(DATA_DIR, logFile);
        if (fs.existsSync(logPath)) {
          const stat = fs.statSync(logPath);
          if (stat.mtime < logCutoff) {
            // 不删除日志文件，只清空内容
            fs.writeFileSync(logPath, '');
            result.logs++;
          }
        }
      }
    } catch (e) {
      result.errors.push(`日志清理失败: ${e.message}`);
    }
  }

  // 清理使用记录
  if (config.tasks.usageRecords?.enabled) {
    const maxDays = config.tasks.usageRecords.maxAgeDays || 90;
    try {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - maxDays);
      const cutoffStr = cutoff.toISOString();

      const deleteResult = usageDb.db.prepare(
        'DELETE FROM usage_records WHERE created_at < ?'
      ).run(cutoffStr);
      result.usageRecords = deleteResult.changes;
    } catch (e) {
      result.errors.push(`使用记录清理失败: ${e.message}`);
    }
  }

  // 清理签到历史（超过 maxDays 天的签到记录）
  if (config.tasks.checkinHistory?.enabled) {
    const maxDays = config.tasks.checkinHistory.maxAgeDays || 30;
    try {
      const status = loadStatus();
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - maxDays);
      const cutoffStr = cutoff.toISOString();

      let cleaned = 0;
      for (const [siteName, checkinData] of Object.entries(status.checkins)) {
        if (checkinData.time && new Date(checkinData.time) < cutoff) {
          delete status.checkins[siteName];
          cleaned++;
        }
      }
      if (cleaned > 0) {
        saveStatus(status);
      }
      result.checkinHistory = cleaned;
    } catch (e) {
      result.errors.push(`签到历史清理失败: ${e.message}`);
    }
  }

  config.lastRun = new Date().toISOString();
  config.lastResult = result;
  saveCleanupConfig(config);

  console.log('[Cleanup] 自动清理完成:', result);
  return result;
}

function scheduleNextCleanup() {
  if (cleanupTimer) {
    clearTimeout(cleanupTimer);
    cleanupTimer = null;
  }

  const config = loadCleanupConfig();
  if (!config.enabled) return;

  const [hours, minutes] = config.scheduleTime.split(':').map(Number);
  const now = new Date();
  const scheduled = new Date(now);
  scheduled.setHours(hours, minutes, 0, 0);

  if (scheduled <= now) {
    scheduled.setDate(scheduled.getDate() + 1);
  }

  const delay = scheduled - now;
  console.log(`[Cleanup] 下次清理时间: ${scheduled.toLocaleString()} (${Math.round(delay / 60000)} 分钟后)`);

  cleanupTimer = setTimeout(async () => {
    cleanupTimer = null;
    await executeCleanup();
    scheduleNextCleanup();
  }, delay);
}

function startCleanupScheduler() {
  const config = loadCleanupConfig();
  if (config.enabled) {
    scheduleNextCleanup();
  }
}

app.get('/api/cleanup/config', (req, res) => {
  const config = loadCleanupConfig();
  res.json(config);
});

app.post('/api/cleanup/config', (req, res) => {
  const config = { ...loadCleanupConfig(), ...req.body };
  saveCleanupConfig(config);

  if (config.enabled) {
    scheduleNextCleanup();
  } else if (cleanupTimer) {
    clearTimeout(cleanupTimer);
    cleanupTimer = null;
  }

  res.json({ success: true, config });
});

app.post('/api/cleanup/execute', async (req, res) => {
  try {
    const result = await executeCleanup();
    res.json({ success: true, result });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== 备份/恢复 ====================
const BACKUP_DIR = path.join(DATA_DIR, 'backups');

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

function generateBackupChecksum(data) {
  const crypto = require('crypto');
  return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

function createBackup() {
  ensureBackupDir();

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `backup-${timestamp}.json`;

  const backupData = {
    version: '1.0',
    createdAt: new Date().toISOString(),
    data: {
      settings: loadSettings() || {},
      managedSites: loadManagedSites(),
      autoCheckinConfig: loadAutoCheckinConfig(),
      cleanupConfig: loadCleanupConfig(),
      modelPricing: usageDb.getModelPricing(),
      checkinStatus: loadStatus()
    }
  };

  backupData.checksum = generateBackupChecksum(backupData.data);

  const filePath = path.join(BACKUP_DIR, filename);
  fs.writeFileSync(filePath, JSON.stringify(backupData, null, 2), 'utf-8');

  return { filename, path: filePath, size: fs.statSync(filePath).size };
}

function listBackups() {
  ensureBackupDir();

  const files = fs.readdirSync(BACKUP_DIR)
    .filter(f => f.startsWith('backup-') && f.endsWith('.json'))
    .map(f => {
      const filePath = path.join(BACKUP_DIR, f);
      const stat = fs.statSync(filePath);
      return {
        filename: f,
        size: stat.size,
        createdAt: stat.birthtime.toISOString()
      };
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  return files;
}

function restoreBackup(filename) {
  const filePath = path.join(BACKUP_DIR, filename);
  if (!fs.existsSync(filePath)) {
    throw new Error('备份文件不存在');
  }

  const backupData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

  // 验证校验和
  const checksum = generateBackupChecksum(backupData.data);
  if (checksum !== backupData.checksum) {
    throw new Error('备份文件校验失败，文件可能已损坏');
  }

  // 恢复数据
  if (backupData.data.settings && Object.keys(backupData.data.settings).length > 0) {
    saveSettings(backupData.data.settings);
  }

  if (backupData.data.managedSites) {
    saveManagedSites(backupData.data.managedSites);
  }

  if (backupData.data.autoCheckinConfig) {
    saveAutoCheckinConfig(backupData.data.autoCheckinConfig);
  }

  if (backupData.data.cleanupConfig) {
    saveCleanupConfig(backupData.data.cleanupConfig);
  }

  if (backupData.data.modelPricing) {
    for (const [model, pricing] of Object.entries(backupData.data.modelPricing)) {
      usageDb.upsertModelPricing(model, pricing.inputPrice || 0, pricing.outputPrice || 0);
    }
  }

  if (backupData.data.checkinStatus) {
    saveStatus(backupData.data.checkinStatus);
  }

  return { success: true, restoredAt: new Date().toISOString() };
}

app.post('/api/backup/create', (req, res) => {
  try {
    const result = createBackup();
    res.json({ success: true, ...result });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/backup/list', (req, res) => {
  try {
    const backups = listBackups();
    res.json(backups);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/backup/download/:filename', (req, res) => {
  try {
    const { filename } = req.params;
    const filePath = path.join(BACKUP_DIR, filename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: '备份文件不存在' });
    }

    res.download(filePath);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/backup/restore', (req, res) => {
  try {
    const { filename } = req.body;
    if (!filename) {
      return res.status(400).json({ error: '未指定备份文件名' });
    }
    const result = restoreBackup(filename);
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/backup/:filename', (req, res) => {
  try {
    const { filename } = req.params;
    const filePath = path.join(BACKUP_DIR, filename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: '备份文件不存在' });
    }

    fs.unlinkSync(filePath);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== 预算与成本统计 ====================
const BUDGET_FILE = path.join(DATA_DIR, 'budget-config.json');

function loadBudgetConfig() {
  try {
    if (fs.existsSync(BUDGET_FILE)) {
      return JSON.parse(fs.readFileSync(BUDGET_FILE, 'utf-8'));
    }
  } catch (e) {
    console.error('加载预算配置失败:', e);
  }
  return {
    monthlyBudget: 0, // 月度预算上限（美元）
    alertThreshold: 80, // 警告阈值（百分比）
    enabled: false
  };
}

function saveBudgetConfig(config) {
  fs.writeFileSync(BUDGET_FILE, JSON.stringify(config, null, 2), 'utf-8');
}

// 计算费用（基于模型定价）
function calculateCost(tokens, pricing) {
  if (!pricing) return 0;
  const inputCost = (tokens.input_tokens || 0) / 1000000 * (pricing.inputPrice || 0);
  const outputCost = (tokens.output_tokens || 0) / 1000000 * (pricing.outputPrice || 0);
  return inputCost + outputCost;
}

app.get('/api/budget/config', (req, res) => {
  res.json(loadBudgetConfig());
});

app.post('/api/budget/config', (req, res) => {
  const config = { ...loadBudgetConfig(), ...req.body };
  saveBudgetConfig(config);
  res.json({ success: true, config });
});

// 获取成本统计
app.get('/api/analytics/cost', (req, res) => {
  try {
    const { range = '7d', instanceId = 'all' } = req.query;
    const pricing = usageDb.getModelPricing();

    // 计算日期范围
    const now = new Date();
    const days = range === '30d' ? 30 : range === '7d' ? 7 : 1;
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - days);

    // 从数据库获取记录
    let whereClause = 'WHERE request_time >= ?';
    const params = [startDate.toISOString()];

    if (instanceId && instanceId !== 'all') {
      whereClause += ' AND instance_id = ?';
      params.push(instanceId);
    }

    const records = usageDb.db.prepare(`
      SELECT
        model,
        instance_id,
        instance_name,
        input_tokens,
        output_tokens,
        cached_tokens,
        request_time,
        substr(request_time, 1, 10) as date
      FROM usage_records
      ${whereClause}
      ORDER BY request_time DESC
    `).all(...params);

    // 按天统计
    const byDay = {};
    // 按模型统计
    const byModel = {};
    // 按实例统计
    const byInstance = {};
    // 本月费用
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    let monthlyCost = 0;

    records.forEach(record => {
      const modelPricing = pricing[record.model] || { inputPrice: 0, outputPrice: 0 };
      const cost = calculateCost(
        { input_tokens: record.input_tokens, output_tokens: record.output_tokens },
        modelPricing
      );

      // 按天
      if (record.date) {
        if (!byDay[record.date]) {
          byDay[record.date] = { cost: 0, requests: 0, tokens: 0 };
        }
        byDay[record.date].cost += cost;
        byDay[record.date].requests += 1;
        byDay[record.date].tokens += (record.input_tokens || 0) + (record.output_tokens || 0);
      }

      // 按模型
      if (!byModel[record.model]) {
        byModel[record.model] = { cost: 0, requests: 0, tokens: 0 };
      }
      byModel[record.model].cost += cost;
      byModel[record.model].requests += 1;
      byModel[record.model].tokens += (record.input_tokens || 0) + (record.output_tokens || 0);

      // 按实例
      const instKey = record.instance_name || record.instance_id;
      if (!byInstance[instKey]) {
        byInstance[instKey] = { cost: 0, requests: 0, tokens: 0 };
      }
      byInstance[instKey].cost += cost;
      byInstance[instKey].requests += 1;
      byInstance[instKey].tokens += (record.input_tokens || 0) + (record.output_tokens || 0);

      // 本月费用
      if (new Date(record.request_time) >= monthStart) {
        monthlyCost += cost;
      }
    });

    // 转换为数组格式
    const dailyData = Object.entries(byDay)
      .map(([date, data]) => ({ date, ...data }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const modelData = Object.entries(byModel)
      .map(([model, data]) => ({ model, ...data }))
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 20);

    const instanceData = Object.entries(byInstance)
      .map(([instance, data]) => ({ instance, ...data }))
      .sort((a, b) => b.cost - a.cost);

    // 总计
    const totalCost = Object.values(byModel).reduce((sum, m) => sum + m.cost, 0);
    const totalTokens = Object.values(byModel).reduce((sum, m) => sum + m.tokens, 0);

    const budget = loadBudgetConfig();

    res.json({
      range,
      dailyData,
      modelData,
      instanceData,
      summary: {
        totalCost,
        totalTokens,
        totalRequests: records.length,
        monthlyCost,
        budget: budget.monthlyBudget,
        budgetUsedPercent: budget.monthlyBudget > 0 ? (monthlyCost / budget.monthlyBudget) * 100 : 0
      }
    });
  } catch (e) {
    console.error('获取成本统计失败:', e);
    res.status(500).json({ error: e.message });
  }
});

// 获取使用热力图数据
app.get('/api/analytics/heatmap', (req, res) => {
  try {
    const { weeks = 1, instanceId = 'all' } = req.query;

    const now = new Date();
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - (weeks * 7));

    let whereClause = 'WHERE request_time >= ?';
    const params = [startDate.toISOString()];

    if (instanceId && instanceId !== 'all') {
      whereClause += ' AND instance_id = ?';
      params.push(instanceId);
    }

    const records = usageDb.db.prepare(`
      SELECT
        request_time,
        strftime('%w', request_time) as day_of_week,
        strftime('%H', request_time) as hour
      FROM usage_records
      ${whereClause}
    `).all(...params);

    // 初始化热力图数据 [7天 x 24小时]
    const heatmap = [];
    for (let day = 0; day < 7; day++) {
      heatmap[day] = [];
      for (let hour = 0; hour < 24; hour++) {
        heatmap[day][hour] = 0;
      }
    }

    // 统计每小时的请求数
    records.forEach(record => {
      const day = parseInt(record.day_of_week) || 0;
      const hour = parseInt(record.hour) || 0;
      if (day >= 0 && day < 7 && hour >= 0 && hour < 24) {
        heatmap[day][hour]++;
      }
    });

    // 计算最大值用于归一化
    let maxCount = 0;
    heatmap.forEach(day => {
      day.forEach(count => {
        if (count > maxCount) maxCount = count;
      });
    });

    // 一周数据按天分组
    const weekData = [];
    const dayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

    for (let day = 0; day < 7; day++) {
      const dayData = {
        day: dayNames[day],
        hours: []
      };
      for (let hour = 0; hour < 24; hour++) {
        dayData.hours.push({
          hour,
          count: heatmap[day][hour],
          intensity: maxCount > 0 ? heatmap[day][hour] / maxCount : 0
        });
      }
      weekData.push(dayData);
    }

    // 按小时汇总（用于柱状图）
    const hourlySummary = [];
    for (let hour = 0; hour < 24; hour++) {
      let total = 0;
      for (let day = 0; day < 7; day++) {
        total += heatmap[day][hour];
      }
      hourlySummary.push({ hour: `${hour}:00`, count: total });
    }

    res.json({
      heatmap: weekData,
      hourlySummary,
      maxCount,
      totalRequests: records.length,
      weeks: parseInt(weeks)
    });
  } catch (e) {
    console.error('获取热力图数据失败:', e);
    res.status(500).json({ error: e.message });
  }
});

// 获取 Token 消耗统计
app.get('/api/analytics/tokens', (req, res) => {
  try {
    const { range = '7d', instanceId = 'all' } = req.query;

    const now = new Date();
    const days = range === '30d' ? 30 : range === '7d' ? 7 : 1;
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - days);

    let whereClause = 'WHERE request_time >= ?';
    const params = [startDate.toISOString()];

    if (instanceId && instanceId !== 'all') {
      whereClause += ' AND instance_id = ?';
      params.push(instanceId);
    }

    const result = usageDb.db.prepare(`
      SELECT
        SUM(input_tokens) as total_input,
        SUM(output_tokens) as total_output,
        SUM(cached_tokens) as total_cached,
        SUM(reasoning_tokens) as total_reasoning,
        COUNT(*) as total_requests
      FROM usage_records
      ${whereClause}
    `).get(...params);

    // 按模型分组
    const byModel = usageDb.db.prepare(`
      SELECT
        model,
        SUM(input_tokens) as input_tokens,
        SUM(output_tokens) as output_tokens,
        SUM(cached_tokens) as cached_tokens,
        COUNT(*) as requests
      FROM usage_records
      ${whereClause}
      GROUP BY model
      ORDER BY (SUM(input_tokens) + SUM(output_tokens)) DESC
      LIMIT 15
    `).all(...params);

    const totalInput = result.total_input || 0;
    const totalOutput = result.total_output || 0;
    const totalCached = result.total_cached || 0;
    const totalReasoning = result.total_reasoning || 0;
    const totalTokens = totalInput + totalOutput;

    // 缓存命中率
    const cacheHitRate = totalInput > 0 ? (totalCached / totalInput) * 100 : 0;

    // Token 分布
    const tokenDistribution = [
      { name: '输入 Token', value: totalInput, color: '#3b82f6' },
      { name: '输出 Token', value: totalOutput, color: '#10a37f' }
    ];

    // 如果有缓存，添加缓存分布
    const cacheDistribution = totalCached > 0 ? [
      { name: '缓存命中', value: totalCached, color: '#f59e0b' },
      { name: '新请求', value: totalInput - totalCached, color: '#6b7280' }
    ] : [];

    // 按模型的 Token 分布
    const modelTokenData = byModel.map(m => ({
      model: m.model,
      input: m.input_tokens || 0,
      output: m.output_tokens || 0,
      cached: m.cached_tokens || 0,
      total: (m.input_tokens || 0) + (m.output_tokens || 0),
      requests: m.requests
    }));

    res.json({
      summary: {
        totalInput,
        totalOutput,
        totalCached,
        totalReasoning,
        totalTokens,
        totalRequests: result.total_requests || 0,
        cacheHitRate
      },
      tokenDistribution,
      cacheDistribution,
      modelTokenData
    });
  } catch (e) {
    console.error('获取Token统计失败:', e);
    res.status(500).json({ error: e.message });
  }
});

// 开发模式：代理到 Vite 开发服务器
if (DEV_MODE) {
  console.log('开发模式：代理前端请求到 Vite (localhost:5173)');
  app.use('/', createProxyMiddleware({
    target: 'http://localhost:5173',
    changeOrigin: true,
    ws: true, // 支持 WebSocket (HMR)
    filter: (req) => !req.path.startsWith('/api')
  }));
} else {
  // 生产模式：提供静态文件
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`API站点签到管理服务运行在 http://localhost:${PORT}`);
  if (DEV_MODE) {
    console.log('开发模式：请先运行 npm run dev 启动 Vite，然后访问 http://localhost:7940');
  }
  const settings = loadSettings();
  if (settings) {
    console.log(`CLI-Proxy API: ${settings.cliProxyUrl}`);
  } else {
    console.log('未配置 CLI-Proxy，请访问页面进行初始设置');
  }

  // 启动使用记录定时导出
  startUsageExportScheduler();

  // 启动自动签到调度器
  startAutoCheckinScheduler();

  // 启动自动清理调度器
  startCleanupScheduler();
});
